/**
 * Sonora Unified Audio Engine
 * - On Android APK: delegates to Native Foreground MusicService via window.SonoraAndroid
 * - In Browser Preview: uses HTML5 Audio + Web Audio API 5-Band Equalizer + BassBoost + Analyser
 */
class SonoraAudioEngine {
  constructor() {
    this.isAndroid = typeof window.SonoraAndroid !== "undefined";
    this.listeners = new Set();

    this.queue = [];
    this.currentIndex = -1;
    this.playing = false;
    this.positionMs = 0;
    this.durationMs = 0;
    this.repeatMode = "all"; // 'off' | 'all' | 'one'
    this.restartOnPrev = true;
    this.speed = 1.0;
    this.volume = 1.0;
    this.extendedVolValue = 100; // -100 .. 0 .. 100 .. 200 (+100 boost)
    this.skipStepSec = 15;
    this.trackGapMs = 1500; // 1.5s natural silence transition between tracks
    this._gapTimer = null;
    this._inGap = false;

    this.eqEnabled = false;
    this.eqBands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // 10 studio bands (-100 .. +100 -> -12 .. +12 dB)
    this.preampDb = 0; // -12 .. +12 dB
    this.bassBoost = 0; // 0 .. 100%
    this.stereoWidth = 100; // 50 .. 200%
    this.crossfeed = 0; // 0 .. 100%
    this.limiterEnabled = true;
    this.rustWasm = null;
    this.rustProcNode = null;
    this.lastBassEnergy = 0;
    this.lastPeakLevel = 0;

    this.sleepDeadlineMs = 0;
    this.stopAtTrackEnd = false;
    this.abStartMs = -1;
    this.abEndMs = -1;
    this._seekLockUntil = 0;
    this._seekLockTargetMs = 0;
    this.audioOutput = null;
    this.headphonePrefs = {
      autoPause: true,
      autoResume: false,
      buttonsEnabled: true,
      multiClick: true
    };

    // Web Audio fallback objects
    this.audioEl = null;
    this.audioCtx = null;
    this.analyser = null;
    this.freqData = null;
    this.bassNode = null;
    this.filterNodes = [];
    this.gainNode = null;

    if (this.isAndroid) {
      this._initAndroidBridge();
      this.refreshAudioOutputState();
    } else {
      this._initWebAudio();
      this._initWebHeadphoneSupport();
      this._loadRustWasm();
    }

    this._startTicker();
  }

  async _loadRustWasm() {
    try {
      const resp = await fetch("wasm/sonora_rs.wasm");
      if (!resp.ok) return;
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      this.rustWasm = instance;
      const sr = this.audioCtx ? this.audioCtx.sampleRate : 48000;
      instance.exports.wasm_init(sr);
      this._applyWebEq();
    } catch (_) {}
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event = "tick") {
    for (const fn of this.listeners) {
      try {
        fn(event, this.getSnapshot());
      } catch (_) {}
    }
  }

  getSnapshot() {
    const track =
      this.currentIndex >= 0 && this.currentIndex < this.queue.length
        ? this.queue[this.currentIndex]
        : null;
    let sleepRemainingSec = 0;
    if (this.sleepDeadlineMs > 0) {
      sleepRemainingSec = Math.max(
        0,
        Math.ceil((this.sleepDeadlineMs - Date.now()) / 1000)
      );
    }
    return {
      track,
      index: this.currentIndex,
      queueLength: this.queue.length,
      playing: this.playing,
      positionMs: this.positionMs,
      durationMs: this.durationMs || (track ? track.durationMs : 0),
      repeatMode: this.repeatMode,
      speed: this.speed,
      volume: this.volume,
      sleepRemainingSec,
      stopAtTrackEnd: this.stopAtTrackEnd,
      abStartMs: this.abStartMs,
      abEndMs: this.abEndMs,
      audioOutput: this.audioOutput
    };
  }

  _initAndroidBridge() {
    window.onAndroidServiceEvent = (eventType, state) => {
      if (
        eventType === "service_connected" &&
        state &&
        state.index === -1 &&
        this.queue.length > 0 &&
        window.SonoraAndroid
      ) {
        const idx = Math.max(0, Math.min(this.currentIndex, this.queue.length - 1));
        const resumeMs = Math.max(0, Math.round(this.positionMs || 0));
        const payload = JSON.stringify(
          this.queue.map((t, i) => this._serializeTrack(t, i === idx))
        );
        if (window.SonoraAndroid.setQueueAndPlayWithPos) {
          window.SonoraAndroid.setQueueAndPlayWithPos(payload, idx, false, resumeMs);
        } else {
          window.SonoraAndroid.setQueueAndPlay(payload, idx, false);
        }
      } else if (state) {
        this._syncFromAndroidState(state);
      } else if (
        eventType === "audio_devices_changed" ||
        eventType === "headset_button_event"
      ) {
        this.refreshAudioOutputState();
      }
      if (eventType === "headset_button_event" && (!state || !state.audioOutput)) {
        this.refreshAudioOutputState();
      }
      this.emit(eventType || "android_event");
    };
  }

  /**
   * Adopts an already-active MusicService queue/playback session (e.g. started from the
   * Android Home Screen Widget while Sonora was closed) without resetting or pausing playback.
   */
  adoptLiveNativeSession(resolveTrackFn) {
    if (!this.isAndroid || !window.SonoraAndroid || !window.SonoraAndroid.getPlayerState) {
      return null;
    }
    try {
      const st = JSON.parse(window.SonoraAndroid.getPlayerState() || "{}");
      if (
        !st ||
        typeof st.index !== "number" ||
        st.index < 0 ||
        !Array.isArray(st.queueIds) ||
        st.queueIds.length === 0
      ) {
        return null;
      }
      let nativeItems = [];
      if (window.SonoraAndroid.getServiceQueueJson) {
        try {
          nativeItems = JSON.parse(window.SonoraAndroid.getServiceQueueJson() || "[]");
        } catch (_) {
          nativeItems = [];
        }
      }
      const nativeById = new Map();
      for (const ni of nativeItems) {
        if (ni && ni.id) nativeById.set(ni.id, ni);
      }
      const adopted = [];
      for (const id of st.queueIds) {
        const ni = nativeById.get(id) || null;
        const resolved = resolveTrackFn ? resolveTrackFn(id, ni) : ni;
        if (resolved) adopted.push(resolved);
      }
      if (adopted.length === 0) return null;

      this.queue = adopted;
      this.currentIndex = Math.max(0, Math.min(st.index, adopted.length - 1));
      this._syncFromAndroidState(st);
      this.emit("track_loaded");
      return {
        adopted: true,
        shuffled: !!st.shuffled,
        playing: !!st.playing
      };
    } catch (_) {
      return null;
    }
  }

  _syncQueueFromNativeServiceIfNeeded(st) {
    if (
      !this.isAndroid ||
      !window.SonoraAndroid ||
      !window.SonoraAndroid.getServiceQueueJson ||
      !st ||
      !Array.isArray(st.queueIds) ||
      st.queueIds.length === 0
    ) {
      return;
    }
    const sameOrder =
      this.queue.length === st.queueIds.length &&
      (st.index < 0 ||
        (this.queue[st.index] && this.queue[st.index].id === st.trackId));
    if (sameOrder) return;

    try {
      const existingById = new Map();
      for (const t of this.queue) {
        if (t && t.id) existingById.set(t.id, t);
      }
      if (typeof window.__sonoraResolveTrackById === "function") {
        const rebuilt = [];
        let nativeArr = null;
        for (const id of st.queueIds) {
          let item = existingById.get(id) || window.__sonoraResolveTrackById(id, null);
          if (!item) {
            if (nativeArr === null) {
              nativeArr = JSON.parse(window.SonoraAndroid.getServiceQueueJson() || "[]");
            }
            const ni = nativeArr.find((x) => x && x.id === id);
            item = window.__sonoraResolveTrackById(id, ni) || ni;
          }
          if (item) rebuilt.push(item);
        }
        if (rebuilt.length > 0) {
          this.queue = rebuilt;
        }
      }
    } catch (_) {}
  }

  _syncFromAndroidState(st) {
    if (!st) return;
    this._syncQueueFromNativeServiceIfNeeded(st);
    const prevIdx = this.currentIndex;
    const prevTrackId =
      prevIdx >= 0 && this.queue[prevIdx] ? this.queue[prevIdx].id : "";
    this.playing = !!st.playing;
    if (st.trackId && typeof st.trackId === "string" && st.trackId.length > 0) {
      if (
        typeof st.index === "number" &&
        st.index >= 0 &&
        st.index < this.queue.length &&
        this.queue[st.index] &&
        this.queue[st.index].id === st.trackId
      ) {
        this.currentIndex = st.index;
      } else {
        const matchIdx = this.queue.findIndex((t) => t && t.id === st.trackId);
        if (matchIdx >= 0) {
          this.currentIndex = matchIdx;
        }
      }
    } else if (
      typeof st.index === "number" &&
      st.index >= 0 &&
      st.index < this.queue.length
    ) {
      this.currentIndex = st.index;
    }
    const nextTrackId =
      this.currentIndex >= 0 && this.queue[this.currentIndex]
        ? this.queue[this.currentIndex].id
        : "";
    if (nextTrackId !== prevTrackId || this.currentIndex !== prevIdx) {
      this._seekLockUntil = 0;
    }
    if (typeof st.positionMs === "number") {
      if (
        Date.now() < this._seekLockUntil &&
        Math.abs(st.positionMs - this._seekLockTargetMs) > 2200
      ) {
        this.positionMs = this._seekLockTargetMs;
      } else {
        this.positionMs = st.positionMs;
      }
    }
    if (typeof st.durationMs === "number" && st.durationMs > 0) {
      this.durationMs = st.durationMs;
      if (this.currentIndex >= 0 && this.queue[this.currentIndex]) {
        this.queue[this.currentIndex].durationMs = st.durationMs;
      }
    }
    if (typeof st.sleepRemainingSec === "number") {
      this.sleepDeadlineMs =
        st.sleepRemainingSec > 0 ? Date.now() + st.sleepRemainingSec * 1000 : 0;
    }
    if (typeof st.stopAtTrackEnd === "boolean") {
      this.stopAtTrackEnd = st.stopAtTrackEnd;
    }
    if (typeof st.abStartMs === "number") this.abStartMs = st.abStartMs;
    if (typeof st.abEndMs === "number") this.abEndMs = st.abEndMs;
    if (
      typeof st.repeatMode === "string" &&
      (st.repeatMode === "all" || st.repeatMode === "one" || st.repeatMode === "off")
    ) {
      this.repeatMode = st.repeatMode;
    }
    if (typeof st.shuffled === "boolean") {
      this.widgetShuffled = st.shuffled;
    }
    if (st.audioOutput && typeof st.audioOutput === "object") {
      this.audioOutput = st.audioOutput;
    }
    if (Array.isArray(st.queueIds) && st.queueIds.length > 0) {
      this.widgetQueueIds = st.queueIds;
    }
  }

  _initWebAudio() {
    this._pendingWebSeekMs = 0;
    this.audioEl = new Audio();
    this.audioEl.preload = "metadata";
    this.audioEl.crossOrigin = "anonymous";

    this.audioEl.addEventListener("loadedmetadata", () => {
      if (isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
        this.durationMs = Math.round(this.audioEl.duration * 1000);
        if (this.currentIndex >= 0 && this.queue[this.currentIndex]) {
          this.queue[this.currentIndex].durationMs = this.durationMs;
        }
        if (this._pendingWebSeekMs > 200) {
          const maxSeek = Math.max(0, this.durationMs - 500);
          const target =
            this.durationMs > 0
              ? Math.min(this._pendingWebSeekMs, maxSeek)
              : this._pendingWebSeekMs;
          try {
            this.audioEl.currentTime = target / 1000;
            this.positionMs = Math.round(target);
          } catch (_) {}
          this._pendingWebSeekMs = 0;
        }
        this.emit("metadata");
      }
    });

    this.audioEl.addEventListener("play", () => {
      this.playing = true;
      this._ensureWebAudioGraph();
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
      this.emit("state_changed");
    });

    this.audioEl.addEventListener("pause", () => {
      if (this._inGap) return;
      this.playing = false;
      this.emit("state_changed");
    });

    this.audioEl.addEventListener("timeupdate", () => {
      this.positionMs = Math.round(this.audioEl.currentTime * 1000);
      if (
        this.abStartMs >= 0 &&
        this.abEndMs > this.abStartMs + 500 &&
        this.positionMs >= this.abEndMs
      ) {
        this.seekTo(this.abStartMs);
      }
    });

    this.audioEl.addEventListener("ended", () => {
      if (this.stopAtTrackEnd) {
        this.stopAtTrackEnd = false;
        this.pause();
        this.seekTo(0);
        this.emit("sleep_triggered");
        return;
      }
      if (this.repeatMode === "one") {
        this.seekTo(0);
        if (this.trackGapMs > 0) {
          this._scheduleWebGap(() => {
            this.play();
            this.emit("track_looped");
          });
        } else {
          this.play();
          this.emit("track_looped");
        }
      } else {
        this._webNext(false);
      }
    });
  }

  _ensureWebAudioGraph() {
    if (this.audioCtx || !this.audioEl) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.audioCtx = new Ctx();
      const source = this.audioCtx.createMediaElementSource(this.audioEl);

      // Bass boost shelf at 85Hz
      this.bassNode = this.audioCtx.createBiquadFilter();
      this.bassNode.type = "lowshelf";
      this.bassNode.frequency.value = 85;
      this.bassNode.gain.value = 0;

      // 5-band Equalizer: 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz
      const freqs = [60, 230, 910, 3600, 14000];
      this.filterNodes = freqs.map((f, idx) => {
        const node = this.audioCtx.createBiquadFilter();
        node.type =
          idx === 0 ? "lowshelf" : idx === freqs.length - 1 ? "highshelf" : "peaking";
        node.frequency.value = f;
        node.Q.value = 1.1;
        node.gain.value = 0;
        return node;
      });

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      // Zero-Alloc Rust WASM Studio DSP processor (10-band Parametric EQ + Exciter + Widener + Crossfeed + Soft Limiter + 1024-pt FFT)
      if (this.audioCtx.createScriptProcessor) {
        this.rustProcNode = this.audioCtx.createScriptProcessor(1024, 2, 2);
        this.rustProcNode.onaudioprocess = (ev) => {
          const inL = ev.inputBuffer.getChannelData(0);
          const inR =
            ev.inputBuffer.numberOfChannels > 1
              ? ev.inputBuffer.getChannelData(1)
              : inL;
          const outL = ev.outputBuffer.getChannelData(0);
          const outR =
            ev.outputBuffer.numberOfChannels > 1
              ? ev.outputBuffer.getChannelData(1)
              : outL;
          const frames = inL.length;

          if (this.rustWasm) {
            const exp = this.rustWasm.exports;
            const ptr = exp.wasm_audio_buf_ptr();
            const memF32 = new Float32Array(exp.memory.buffer, ptr, frames * 2);
            for (let i = 0; i < frames; i++) {
              memF32[i * 2] = inL[i];
              memF32[i * 2 + 1] = inR[i];
            }
            exp.wasm_process_interleaved_f32(frames, this.audioCtx.sampleRate);
            const procF32 = new Float32Array(exp.memory.buffer, ptr, frames * 2);
            for (let i = 0; i < frames; i++) {
              outL[i] = procF32[i * 2];
              outR[i] = procF32[i * 2 + 1];
            }
          } else {
            outL.set(inL);
            if (outR !== outL) outR.set(inR);
          }
        };
      }

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = this.volume;

      let prev = source;
      prev.connect(this.bassNode);
      prev = this.bassNode;
      for (const fn of this.filterNodes) {
        prev.connect(fn);
        prev = fn;
      }
      if (this.rustProcNode) {
        prev.connect(this.rustProcNode);
        prev = this.rustProcNode;
      }
      prev.connect(this.analyser);
      this.analyser.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);

      this._applyWebEq();
      this._applyWebExtendedVolume();
    } catch (_) {}
  }

  _computeGainAndBoost(val) {
    const clamped = Math.max(-100, Math.min(200, Math.round(val)));
    let linearGain = 1.0;
    let boostPct = 0;

    if (clamped < 0) {
      // Minus zone (-1 .. -100): ultra-quiet micro-attenuation below 1-division floor
      const m = (100 + clamped) / 100; // 0.99 down to 0.0
      linearGain = m <= 0 ? 0.0 : 0.08 * Math.pow(m, 2.4);
    } else if (clamped <= 100) {
      // Standard 0 .. 100 zone: 0.08 baseline up to 1.00 unity volume
      const t = clamped / 100;
      linearGain = 0.08 + 0.92 * Math.pow(t, 1.6);
    } else {
      // Plus boost zone (101 .. 200 -> +1% .. +100% boost)
      linearGain = 1.0;
      boostPct = clamped - 100;
    }
    return { clamped, linearGain, boostPct };
  }

  _applyWebExtendedVolume() {
    const { linearGain, boostPct } = this._computeGainAndBoost(this.extendedVolValue);
    if (boostPct > 0 && !this.audioCtx && this.audioEl) {
      this._ensureWebAudioGraph();
    }
    if (this.gainNode) {
      if (this.audioEl) this.audioEl.volume = 1.0;
      this.gainNode.gain.value =
        boostPct > 0 ? 1.0 + (boostPct / 100) * 1.8 : linearGain;
    } else if (this.audioEl) {
      this.audioEl.volume = Math.max(0, Math.min(1, linearGain));
    }
  }

  _applyWebEq() {
    if (this.rustWasm) {
      const exp = this.rustWasm.exports;
      const bPtr = exp.wasm_bands_buf_ptr();
      const bandsView = new Int32Array(exp.memory.buffer, bPtr, 10);
      const count = Math.min(10, this.eqBands.length);
      for (let i = 0; i < count; i++) {
        bandsView[i] = Math.round(this.eqBands[i] || 0);
      }
      exp.wasm_configure_dsp(
        this.eqEnabled ? 1 : 0,
        count,
        this.preampDb || 0,
        this.bassBoost || 0,
        this.stereoWidth || 100,
        this.crossfeed || 0,
        this.limiterEnabled !== false ? 1 : 0
      );
      if (this.audioCtx) {
        this.filterNodes.forEach((node) => {
          node.gain.value = 0;
        });
        if (this.bassNode) this.bassNode.gain.value = 0;
      }
      return;
    }

    if (!this.audioCtx) return;
    const maxDb = 12;
    this.filterNodes.forEach((node, idx) => {
      const srcIdx = this.eqBands.length >= 10 ? idx * 2 : idx;
      const pct = this.eqEnabled ? this.eqBands[srcIdx] || 0 : 0;
      node.gain.value = (pct / 100) * maxDb;
    });
    if (this.bassNode) {
      this.bassNode.gain.value = this.eqEnabled ? (this.bassBoost / 100) * 10 : 0;
    }
  }

  _startTicker() {
    const syncOnce = (forceFull = false) => {
      if (this.isAndroid && window.SonoraAndroid) {
        try {
          if (!forceFull && typeof window.SonoraAndroid.getFastPlaybackTick === "function") {
            const fastRaw = window.SonoraAndroid.getFastPlaybackTick();
            if (fastRaw) {
              const ft = JSON.parse(fastRaw);
              const curId =
                this.currentIndex >= 0 && this.queue[this.currentIndex]
                  ? this.queue[this.currentIndex].id
                  : "";
              if (
                (ft.trackId && ft.trackId !== curId) ||
                (typeof ft.qLen === "number" && ft.qLen !== this.queue.length)
              ) {
                const fullRaw = window.SonoraAndroid.getPlayerState();
                if (fullRaw) this._syncFromAndroidState(JSON.parse(fullRaw));
              } else {
                this._syncFromAndroidState(ft);
              }
            }
          } else {
            const raw = window.SonoraAndroid.getPlayerState();
            if (raw) {
              this._syncFromAndroidState(JSON.parse(raw));
            }
          }
        } catch (_) {}
      } else {
        if (this.sleepDeadlineMs > 0 && Date.now() >= this.sleepDeadlineMs) {
          this.sleepDeadlineMs = 0;
          this.pause();
          this.emit("sleep_triggered");
        }
        if (this.audioEl && !this.audioEl.paused) {
          this.positionMs = Math.round(this.audioEl.currentTime * 1000);
        }
      }
      this.emit("tick");
    };

    setInterval(() => {
      if (document.hidden && this.isAndroid) return;
      syncOnce(false);
    }, 250);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        syncOnce(true);
      }
    });
  }

  _cancelGap() {
    if (this._gapTimer) {
      clearTimeout(this._gapTimer);
      this._gapTimer = null;
    }
    this._inGap = false;
  }

  _scheduleWebGap(fn) {
    this._cancelGap();
    this._inGap = true;
    this.playing = true;
    this.emit("state_changed");
    this._gapTimer = setTimeout(() => {
      this._gapTimer = null;
      this._inGap = false;
      fn();
    }, Math.max(0, this.trackGapMs));
  }

  setQueueAndPlay(tracks, startIndex = 0, autoPlay = true, initialPositionMs = 0) {
    this._cancelGap();
    this._seekLockUntil = 0;
    this.queue = Array.isArray(tracks) ? tracks.slice() : [];
    if (this.queue.length === 0) {
      this.currentIndex = -1;
      this.playing = false;
      this.positionMs = 0;
      this.durationMs = 0;
      this.emit("queue_changed");
      return;
    }
    this.currentIndex = Math.max(0, Math.min(startIndex, this.queue.length - 1));
    this.abStartMs = -1;
    this.abEndMs = -1;
    const resumeMs = autoPlay ? 0 : Math.max(0, Math.round(initialPositionMs || 0));

    if (this.isAndroid && window.SonoraAndroid) {
      const payload = JSON.stringify(
        this.queue.map((t, i) =>
          this._serializeTrack(t, this.queue.length <= 15 || i === this.currentIndex)
        )
      );
      if (window.SonoraAndroid.setQueueAndPlayWithPos) {
        window.SonoraAndroid.setQueueAndPlayWithPos(
          payload,
          this.currentIndex,
          !!autoPlay,
          resumeMs
        );
      } else {
        window.SonoraAndroid.setQueueAndPlay(payload, this.currentIndex, !!autoPlay);
      }
      this.playing = !!autoPlay;
      this.positionMs = resumeMs;
      this.durationMs = this.queue[this.currentIndex].durationMs || 0;
      this.emit("track_loaded");
    } else {
      this._webLoadCurrent(autoPlay, resumeMs);
    }
  }

  updateQueueWithoutInterrupting(tracks, newCurrentIndex) {
    this.queue = Array.isArray(tracks) ? tracks.slice() : [];
    this.currentIndex = newCurrentIndex;
    if (this.isAndroid && window.SonoraAndroid) {
      let fastReordered = false;
      if (window.SonoraAndroid.reorderQueueByIds && this.queue.length > 0) {
        try {
          const idsPayload = JSON.stringify(this.queue.map((t) => t.id));
          fastReordered = !!window.SonoraAndroid.reorderQueueByIds(
            idsPayload,
            this.currentIndex
          );
        } catch (_) {
          fastReordered = false;
        }
      }
      if (!fastReordered && window.SonoraAndroid.syncQueueMetadata) {
        const payload = JSON.stringify(
          this.queue.map((t, i) =>
            this._serializeTrack(t, this.queue.length <= 15 || i === this.currentIndex)
          )
        );
        window.SonoraAndroid.syncQueueMetadata(payload, this.currentIndex);
      }
    }
    this.emit("queue_changed");
  }

  removeQueueAtIndex(idx) {
    if (idx < 0 || idx >= this.queue.length) return;
    const wasPlayingCurrent = idx === this.currentIndex;
    const nextQueue = this.queue.slice();
    nextQueue.splice(idx, 1);

    if (nextQueue.length === 0) {
      this.pause();
      this.queue = [];
      this.currentIndex = -1;
      this.positionMs = 0;
      this.durationMs = 0;
      if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.syncQueueMetadata) {
        window.SonoraAndroid.syncQueueMetadata("[]", -1);
      }
      this.emit("queue_changed");
      return;
    }

    if (wasPlayingCurrent) {
      const newIdx = Math.min(idx, nextQueue.length - 1);
      this.setQueueAndPlay(nextQueue, newIdx, this.playing);
    } else {
      const adjustedIdx = idx < this.currentIndex ? this.currentIndex - 1 : this.currentIndex;
      this.updateQueueWithoutInterrupting(nextQueue, adjustedIdx);
    }
  }

  _serializeTrack(t, includeHeavyDataUrl = true) {
    let safeArt = t.artUrl || "";
    if (!includeHeavyDataUrl && safeArt.startsWith("data:image/")) {
      safeArt = "";
    }
    return {
      id: t.id,
      uri: t.uri || "",
      fileName: t.fileName || "",
      title: t.title || "Неизвестный трек",
      artist: t.artist || "Неизвестный исполнитель",
      album: t.album || "Офлайн медиатека",
      folder: t.folder || "Музыка",
      durationMs: t.durationMs || 0,
      sizeBytes: t.sizeBytes || 0,
      dateAdded: t.dateAdded || 0,
      albumId: t.albumId || -1,
      artUrl: safeArt,
      isBundled: !!t.isBundled
    };
  }

  _webLoadCurrent(autoPlay, initialPositionMs = 0) {
    const track = this.queue[this.currentIndex];
    if (!track || !this.audioEl) return;
    this._seekLockUntil = 0;
    const src = track.blobUrl || track.webUrl || track.uri;
    const resumeMs = Math.max(0, Math.round(initialPositionMs || 0));
    this.positionMs = resumeMs;
    this._pendingWebSeekMs = resumeMs;
    this.durationMs = track.durationMs || 0;
    this.audioEl.src = src;
    this.audioEl.playbackRate = this.speed;
    this.audioEl.load();
    this.emit("track_loaded");
    if (autoPlay) {
      this.audioEl.play().catch(() => {
        this.playing = false;
        this.emit("state_changed");
      });
    } else {
      this.playing = false;
      this.emit("state_changed");
    }
  }

  playIndex(index) {
    this._cancelGap();
    this._seekLockUntil = 0;
    if (index < 0 || index >= this.queue.length) return;
    this.currentIndex = index;
    this.abStartMs = -1;
    this.abEndMs = -1;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.playIndex(index);
    } else {
      this._webLoadCurrent(true);
    }
  }

  play() {
    this._cancelGap();
    if (this.currentIndex < 0 && this.queue.length > 0) {
      this.playIndex(0);
      return;
    }
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.play();
    } else if (this.audioEl && this.audioEl.src) {
      this.audioEl.play().catch(() => {});
    }
  }

  pause() {
    const wasInGap = this._inGap;
    this._cancelGap();
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.pause();
    } else if (this.audioEl) {
      this.audioEl.pause();
      if (wasInGap) {
        this.playing = false;
        this.emit("state_changed");
      }
    }
  }

  togglePlay() {
    if (this.playing) {
      this.pause();
    } else {
      this.play();
    }
  }

  next() {
    this._cancelGap();
    if (this.queue.length === 0) return;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.next();
    } else {
      this._webNext(true);
    }
  }

  _webNext(manual) {
    this._cancelGap();
    if (this.queue.length === 0) return;
    let nextIdx = -1;
    if (this.currentIndex + 1 < this.queue.length) {
      nextIdx = this.currentIndex + 1;
    } else if (this.repeatMode === "all" || manual) {
      nextIdx = 0;
    }

    if (nextIdx >= 0) {
      this.currentIndex = nextIdx;
      if (!manual && this.trackGapMs > 0) {
        // Load next track at 00:00 and hold 1.5s natural silence transition before starting!
        this._webLoadCurrent(false);
        this._scheduleWebGap(() => {
          if (this.audioEl && this.audioEl.src) {
            this._softRampWebStart();
            this.audioEl.play().catch(() => {
              this.playing = false;
              this.emit("state_changed");
            });
          }
        });
      } else {
        this._webLoadCurrent(true);
      }
    } else {
      this.pause();
      this.seekTo(0);
    }
  }

  _softRampWebStart() {
    try {
      const { linearGain, boostPct } = this._computeGainAndBoost(this.extendedVolValue);
      const target = boostPct > 0 ? 1.0 + (boostPct / 100) * 1.8 : linearGain;
      if (this.gainNode && this.audioCtx) {
        const now = this.audioCtx.currentTime;
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(target * 0.18, now);
        this.gainNode.gain.linearRampToValueAtTime(target, now + 0.14);
      }
    } catch (_) {}
  }

  prev() {
    this._cancelGap();
    if (this.queue.length === 0) return;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.prev();
    } else {
      if (this.restartOnPrev && this.positionMs > 3500) {
        this.seekTo(0);
        return;
      }
      this.currentIndex =
        this.currentIndex - 1 >= 0 ? this.currentIndex - 1 : this.queue.length - 1;
      this._webLoadCurrent(true);
    }
  }

  seekTo(ms) {
    if (!Number.isFinite(ms)) return;
    const curTrack =
      this.currentIndex >= 0 && this.currentIndex < this.queue.length
        ? this.queue[this.currentIndex]
        : null;
    const effDur = this.durationMs || (curTrack ? curTrack.durationMs || 0 : 0);
    const clamped = Math.max(0, effDur > 0 ? Math.min(ms, effDur) : ms);
    this.positionMs = clamped;
    this._seekLockTargetMs = clamped;
    this._seekLockUntil = Date.now() + 650;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.seekTo(Math.round(clamped));
    } else if (this.audioEl) {
      if (this.audioEl.readyState >= 1) {
        this._pendingWebSeekMs = 0;
        try {
          this.audioEl.currentTime = clamped / 1000;
        } catch (_) {}
      } else {
        this._pendingWebSeekMs = clamped;
      }
    }
    this.emit("seek");
  }

  skipSeconds(sec) {
    this.seekTo(this.positionMs + sec * 1000);
  }

  setRepeatMode(mode) {
    this.repeatMode = mode;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.setRepeatMode(mode);
    }
    this.emit("settings_changed");
  }

  setRestartOnPrev(enabled) {
    this.restartOnPrev = !!enabled;
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.setRestartOnPrev) {
      window.SonoraAndroid.setRestartOnPrev(this.restartOnPrev);
    }
  }

  setSkipStepSec(sec) {
    this.skipStepSec = sec;
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.setSkipStepSec) {
      window.SonoraAndroid.setSkipStepSec(sec);
    }
  }

  setTrackGapMs(ms) {
    const val = Math.max(0, Math.min(5000, Math.round(Number(ms) || 0)));
    this.trackGapMs = val;
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.setTrackGapMs) {
      window.SonoraAndroid.setTrackGapMs(val);
    }
    this.emit("settings_changed");
  }

  setHeadphonePrefs(autoPause, autoResume, buttonsEnabled, multiClick) {
    this.headphonePrefs = {
      autoPause: autoPause !== false,
      autoResume: !!autoResume,
      buttonsEnabled: buttonsEnabled !== false,
      multiClick: multiClick !== false
    };
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.setHeadphonePrefs) {
      window.SonoraAndroid.setHeadphonePrefs(
        this.headphonePrefs.autoPause,
        this.headphonePrefs.autoResume,
        this.headphonePrefs.buttonsEnabled,
        this.headphonePrefs.multiClick
      );
      this.refreshAudioOutputState();
    } else if (this.audioOutput) {
      this.audioOutput.autoPauseOnDisconnect = this.headphonePrefs.autoPause;
      this.audioOutput.autoResumeOnConnect = this.headphonePrefs.autoResume;
      this.audioOutput.headsetButtonsEnabled = this.headphonePrefs.buttonsEnabled;
      this.audioOutput.multiClickEnabled = this.headphonePrefs.multiClick;
    }
    this.emit("audio_devices_changed");
  }

  refreshAudioOutputState() {
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.getAudioOutputState) {
      try {
        const raw = window.SonoraAndroid.getAudioOutputState();
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object" && parsed.activeType) {
            this.audioOutput = parsed;
            return parsed;
          }
        }
      } catch (_) {}
    }
    return this.audioOutput;
  }

  _initWebHeadphoneSupport() {
    this.audioOutput = {
      activeType: "speaker",
      activeName: "Системный аудиовыход",
      activeKindLabel: "Браузер / ОС",
      wiredConnected: false,
      wiredName: "",
      bluetoothConnected: false,
      bluetoothName: "",
      btPermissionGranted: true,
      btNeedsRuntimePerm: false,
      btEnabled: true,
      devices: [
        { id: 1, type: "speaker", subtype: "builtin", name: "Системный аудиовыход", active: true }
      ],
      autoPauseOnDisconnect: true,
      autoResumeOnConnect: false,
      headsetButtonsEnabled: true,
      multiClickEnabled: true
    };

    if ("mediaSession" in navigator) {
      const guard = (fn) => () => {
        if (this.headphonePrefs.buttonsEnabled) fn();
      };
      try { navigator.mediaSession.setActionHandler("play", guard(() => this.play())); } catch (_) {}
      try { navigator.mediaSession.setActionHandler("pause", guard(() => this.pause())); } catch (_) {}
      try { navigator.mediaSession.setActionHandler("nexttrack", guard(() => this.next(true))); } catch (_) {}
      try { navigator.mediaSession.setActionHandler("previoustrack", guard(() => this.prev())); } catch (_) {}
      try {
        navigator.mediaSession.setActionHandler("seekbackward", guard((d) => {
          this.skipSeconds(-((d && d.seekOffset) || this.skipStepSec || 15));
        }));
      } catch (_) {}
      try {
        navigator.mediaSession.setActionHandler("seekforward", guard((d) => {
          this.skipSeconds((d && d.seekOffset) || this.skipStepSec || 15);
        }));
      } catch (_) {}
      try {
        navigator.mediaSession.setActionHandler("seekto", guard((d) => {
          if (d && typeof d.seekTime === "number") this.seekTo(d.seekTime * 1000);
        }));
      } catch (_) {}
    }

    if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === "function") {
      const probeOutputs = async (isChangeEvent) => {
        try {
          const list = await navigator.mediaDevices.enumerateDevices();
          const outs = list.filter((d) => d.kind === "audiooutput");
          let bt = null;
          let wired = null;
          for (const d of outs) {
            const lbl = (d.label || "").trim();
            if (!lbl) continue;
            if (/airpods|buds|bluetooth|wireless|wh-|wf-|jbl|marshall|tws|bose|anker|soundcore/i.test(lbl)) {
              if (!bt) bt = lbl;
            } else if (/headphone|headset|usb|dac|наушник|гарнитур|jack|line/i.test(lbl)) {
              if (!wired) wired = lbl;
            }
          }
          const prevHadHp = !!(this.audioOutput && (this.audioOutput.bluetoothConnected || this.audioOutput.wiredConnected));
          const nowHasHp = !!(bt || wired);
          this.audioOutput = {
            ...this.audioOutput,
            activeType: bt ? "bluetooth" : wired ? "wired" : "speaker",
            activeName: bt || wired || "Системный аудиовыход",
            activeKindLabel: bt ? "Bluetooth Audio" : wired ? "Проводные / USB" : "Браузер / ОС",
            wiredConnected: !!wired,
            wiredName: wired || "",
            bluetoothConnected: !!bt,
            bluetoothName: bt || ""
          };
          if (isChangeEvent) {
            if (prevHadHp && !nowHasHp && this.headphonePrefs.autoPause && this.playing) {
              this.pause();
              this.emit("headphone_disconnected_paused");
              return;
            }
            if (!prevHadHp && nowHasHp && this.headphonePrefs.autoResume && !this.playing && this.queue.length > 0) {
              this.play();
              this.emit("headphone_connected_resumed");
              return;
            }
            this.emit("audio_devices_changed");
          }
        } catch (_) {}
      };
      probeOutputs(false);
      try {
        navigator.mediaDevices.addEventListener("devicechange", () => probeOutputs(true));
      } catch (_) {}
    }
  }

  setSpeed(spd) {
    this.speed = Math.max(0.5, Math.min(2.0, Math.round(spd * 20) / 20));
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.setSpeed(this.speed);
    } else if (this.audioEl) {
      this.audioEl.playbackRate = this.speed;
    }
    this.emit("settings_changed");
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.setVolume(this.volume);
    } else {
      if (this.gainNode) {
        this.gainNode.gain.value = this.volume;
      } else if (this.audioEl) {
        this.audioEl.volume = this.volume;
      }
    }
  }

  /**
   * Extended volume slider:
   * -100 .. -1 : Minus whisper attenuation (-0 to -100)
   *    0 .. 100: Standard volume (0 to 100)
   *  101 .. 200: Plus loudness boost (+1 to +100)
   */
  setExtendedVolume(sliderVal) {
    const { clamped, linearGain, boostPct } = this._computeGainAndBoost(sliderVal);
    this.extendedVolValue = clamped;
    this.volume = linearGain;

    if (this.isAndroid && window.SonoraAndroid) {
      if (window.SonoraAndroid.setExtendedVolume) {
        window.SonoraAndroid.setExtendedVolume(linearGain, boostPct);
      } else {
        window.SonoraAndroid.setVolume(linearGain);
      }
    } else {
      this._applyWebExtendedVolume();
    }
    this.emit("volume_changed");
  }

  setEqualizer(enabled, bands, bassBoost, extraDsp = null) {
    this.setStudioDsp({
      enabled,
      bands,
      bassBoost,
      preampDb:
        extraDsp && typeof extraDsp.preampDb === "number"
          ? extraDsp.preampDb
          : this.preampDb,
      stereoWidth:
        extraDsp && typeof extraDsp.stereoWidth === "number"
          ? extraDsp.stereoWidth
          : this.stereoWidth,
      crossfeed:
        extraDsp && typeof extraDsp.crossfeed === "number"
          ? extraDsp.crossfeed
          : this.crossfeed,
      limiterEnabled:
        extraDsp && typeof extraDsp.limiterEnabled === "boolean"
          ? extraDsp.limiterEnabled
          : this.limiterEnabled
    });
  }

  setStudioDsp(cfg = {}) {
    if (typeof cfg.enabled === "boolean") this.eqEnabled = cfg.enabled;
    if (Array.isArray(cfg.bands) && cfg.bands.length >= 5) {
      const cleaned = cfg.bands.map((v) =>
        Math.max(-100, Math.min(100, Math.round(Number(v) || 0)))
      );
      if (cleaned.length >= 10) {
        this.eqBands = cleaned.slice(0, 10);
      } else {
        const [b0, b1, b2, b3, b4] = cleaned;
        this.eqBands = [
          b0,
          Math.round(b0 * 0.85 + b1 * 0.15),
          Math.round(b0 * 0.35 + b1 * 0.65),
          b1,
          Math.round(b1 * 0.4 + b2 * 0.6),
          b2,
          Math.round(b2 * 0.4 + b3 * 0.6),
          b3,
          Math.round(b3 * 0.45 + b4 * 0.55),
          b4
        ];
      }
    }
    if (typeof cfg.bassBoost === "number") {
      this.bassBoost = Math.max(0, Math.min(100, Math.round(cfg.bassBoost)));
    }
    if (typeof cfg.preampDb === "number") {
      this.preampDb = Math.max(-12, Math.min(12, Number(cfg.preampDb)));
    }
    if (typeof cfg.stereoWidth === "number") {
      this.stereoWidth = Math.max(50, Math.min(200, Math.round(cfg.stereoWidth)));
    }
    if (typeof cfg.crossfeed === "number") {
      this.crossfeed = Math.max(0, Math.min(100, Math.round(cfg.crossfeed)));
    }
    if (typeof cfg.limiterEnabled === "boolean") {
      this.limiterEnabled = cfg.limiterEnabled;
    }

    if (this.isAndroid && window.SonoraAndroid) {
      if (typeof window.SonoraAndroid.setRustStudioDsp === "function") {
        window.SonoraAndroid.setRustStudioDsp(
          this.eqEnabled,
          JSON.stringify(this.eqBands),
          this.preampDb,
          this.bassBoost,
          this.stereoWidth,
          this.crossfeed,
          this.limiterEnabled
        );
      } else {
        window.SonoraAndroid.setEqualizer(
          this.eqEnabled,
          JSON.stringify(this.eqBands),
          this.bassBoost
        );
      }
    } else {
      this._applyWebEq();
    }
    this.emit("eq_changed");
  }

  getRustTelemetry() {
    if (
      this.isAndroid &&
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.getRustTelemetryJson === "function"
    ) {
      try {
        const raw = window.SonoraAndroid.getRustTelemetryJson();
        if (raw) return JSON.parse(raw);
      } catch (_) {}
    }
    if (this.rustWasm) {
      try {
        const bytes = this.rustWasm.exports.wasm_get_resident_bytes();
        return {
          version: "2.0.0-rs",
          backend: "rust-wasm32",
          totalBytes: bytes,
          peakLevel: this.lastPeakLevel
        };
      } catch (_) {}
    }
    return {
      version: "2.0.0-rs",
      backend: "hybrid",
      totalBytes: 20480,
      peakLevel: this.lastPeakLevel
    };
  }

  setSleepTimer(minutes, stopAtTrackEnd = false) {
    this.stopAtTrackEnd = !!stopAtTrackEnd;
    this.sleepDeadlineMs = minutes > 0 ? Date.now() + minutes * 60 * 1000 : 0;
    if (this.isAndroid && window.SonoraAndroid) {
      window.SonoraAndroid.setSleepTimer(minutes, this.stopAtTrackEnd);
    }
    this.emit("sleep_changed");
  }

  setAbLoop(startMs, endMs) {
    this.abStartMs = startMs;
    this.abEndMs = endMs;
    if (this.isAndroid && window.SonoraAndroid && window.SonoraAndroid.setAbLoop) {
      window.SonoraAndroid.setAbLoop(Math.round(startMs), Math.round(endMs));
    }
    this.emit("ab_changed");
  }

  /**
   * Returns 20 normalized visualizer bar heights (0.08 .. 1.0) powered by Native Rust 1024-pt Radix-2 FFT!
   */
  getSpectrumBars(count = 20) {
    const out = new Array(count).fill(0.1);
    if (!this.playing) return out;

    // 1. Native Android Rust Core 1024-pt Radix-2 FFT (zero RECORD_AUDIO permission!)
    if (
      this.isAndroid &&
      window.SonoraAndroid &&
      typeof window.SonoraAndroid.getRustSpectrumJson === "function"
    ) {
      try {
        const raw = window.SonoraAndroid.getRustSpectrumJson(count);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.bars) && parsed.bars.length > 0) {
            this.lastBassEnergy = Number(parsed.bass) || 0;
            this.lastPeakLevel = Number(parsed.peak) || 0;
            let activeSignal = false;
            for (let i = 0; i < count; i++) {
              const v = Number(parsed.bars[i]) || 0.08;
              if (v > 0.11) activeSignal = true;
              out[i] = Math.max(0.08, Math.min(1.0, v));
            }
            if (activeSignal) return out;
          }
        }
      } catch (_) {}
    }

    // 2. Browser / WebView Rust WASM 1024-pt Radix-2 FFT
    if (!this.isAndroid && this.rustWasm) {
      try {
        const exp = this.rustWasm.exports;
        const len = exp.wasm_update_spectrum(count, this.playing ? 1 : 0);
        const sPtr = exp.wasm_spectrum_buf_ptr();
        const specView = new Float32Array(exp.memory.buffer, sPtr, len);
        let activeSignal = false;
        for (let i = 0; i < count; i++) {
          const v = specView[i] || 0.08;
          if (v > 0.11) activeSignal = true;
          out[i] = Math.max(0.08, Math.min(1.0, v));
        }
        if (len >= count + 2) {
          this.lastBassEnergy = specView[count] || 0;
          this.lastPeakLevel = specView[count + 1] || 0;
        }
        if (activeSignal) return out;
      } catch (_) {}
    }

    if (!this.isAndroid && this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      const bins = this.freqData.length;
      let nonZero = false;
      for (let i = 0; i < count; i++) {
        const binIdx = Math.min(bins - 1, Math.floor((i / count) * (bins * 0.72)));
        const val = this.freqData[binIdx] / 255;
        if (val > 0.02) nonZero = true;
        out[i] = Math.max(0.1, Math.min(1.0, val * 1.15));
      }
      if (nonZero) return out;
    }

    // Smooth musical spectrum motion for Android native MediaPlayer session
    const t = performance.now() / 1000;
    const bassLift = this.eqEnabled ? 1 + this.bassBoost / 180 : 1;
    for (let i = 0; i < count; i++) {
      const norm = i / count;
      const eqIdx = Math.min(4, Math.floor(norm * 5));
      const eqFactor = this.eqEnabled ? 1 + (this.eqBands[eqIdx] || 0) / 220 : 1;
      const wave1 = Math.sin(t * 5.2 + i * 0.65) * 0.28;
      const wave2 = Math.cos(t * 8.3 - i * 0.42) * 0.22;
      const pulse = Math.abs(Math.sin(t * 2.1 + i * 0.2)) * 0.35;
      const envelope = 1.0 - Math.abs(norm - 0.32) * 0.55;
      const raw = (0.32 + wave1 + wave2 + pulse) * envelope * eqFactor * (i < 5 ? bassLift : 1);
      out[i] = Math.max(0.12, Math.min(0.98, raw));
    }
    return out;
  }

  /**
   * Lightweight client-side ID3v2 parser for browser local file imports
   */
  static async parseLocalBrowserFile(file) {
    const blobUrl = URL.createObjectURL(file);
    const fallbackTitle = file.name.replace(/\.[^/.]+$/, "");
    const meta = {
      id: "local_" + Math.random().toString(36).slice(2, 10),
      uri: blobUrl,
      blobUrl,
      fileName: file.name || "",
      title: fallbackTitle,
      artist: "Локальный файл",
      album: "Импортировано с устройства",
      folder: "Загруженные файлы",
      durationMs: 0,
      sizeBytes: file.size || 0,
      dateAdded: Math.floor((file.lastModified || Date.now()) / 1000),
      artUrl: "",
      isBundled: false
    };

    try {
      const headSize = Math.min(file.size, 256 * 1024);
      const buf = await file.slice(0, headSize).arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
        const ver = bytes[3];
        const tagSize =
          ((bytes[6] & 0x7f) << 21) |
          ((bytes[7] & 0x7f) << 14) |
          ((bytes[8] & 0x7f) << 7) |
          (bytes[9] & 0x7f);
        const limit = Math.min(bytes.length, 10 + tagSize);
        let pos = 10;
        while (pos + 10 < limit) {
          const id = String.fromCharCode(
            bytes[pos],
            bytes[pos + 1],
            bytes[pos + 2],
            bytes[pos + 3]
          );
          if (!/^[A-Z0-9]{4}$/.test(id)) break;
          const fSize =
            ver === 4
              ? ((bytes[pos + 4] & 0x7f) << 21) |
                ((bytes[pos + 5] & 0x7f) << 14) |
                ((bytes[pos + 6] & 0x7f) << 7) |
                (bytes[pos + 7] & 0x7f)
              : (bytes[pos + 4] << 24) |
                (bytes[pos + 5] << 16) |
                (bytes[pos + 6] << 8) |
                bytes[pos + 7];
          if (fSize <= 0 || pos + 10 + fSize > limit) break;
          const payload = bytes.subarray(pos + 10, pos + 10 + fSize);
          if (id === "TIT2" || id === "TPE1" || id === "TALB") {
            const text = SonoraAudioEngine._decodeId3Text(payload);
            if (text) {
              if (id === "TIT2") meta.title = text;
              if (id === "TPE1") meta.artist = text;
              if (id === "TALB") meta.album = text;
            }
          } else if (id === "APIC" && !meta.artUrl) {
            const coverUrl = SonoraAudioEngine._extractId3Apic(payload);
            if (coverUrl) meta.artUrl = coverUrl;
          }
          pos += 10 + fSize;
        }
      }
    } catch (_) {}

    // Probe duration quickly
    try {
      meta.durationMs = await new Promise((resolve) => {
        const probe = new Audio();
        const timer = setTimeout(() => resolve(0), 2500);
        probe.preload = "metadata";
        probe.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve(isFinite(probe.duration) ? Math.round(probe.duration * 1000) : 0);
        };
        probe.onerror = () => {
          clearTimeout(timer);
          resolve(0);
        };
        probe.src = blobUrl;
      });
    } catch (_) {}

    return meta;
  }

  static _decodeId3Text(payload) {
    if (!payload || payload.length < 2) return "";
    const enc = payload[0];
    const body = payload.subarray(1);
    try {
      let dec;
      if (enc === 0) dec = new TextDecoder("iso-8859-1");
      else if (enc === 1) dec = new TextDecoder("utf-16");
      else if (enc === 2) dec = new TextDecoder("utf-16be");
      else dec = new TextDecoder("utf-8");
      return dec.decode(body).replace(/\0/g, "").trim();
    } catch (_) {
      return "";
    }
  }

  static _extractId3Apic(payload) {
    try {
      let i = 1;
      let mime = "";
      while (i < payload.length && payload[i] !== 0) {
        mime += String.fromCharCode(payload[i]);
        i++;
      }
      i++; // skip null
      i++; // skip picture type
      while (i < payload.length && payload[i] !== 0) i++;
      while (i < payload.length && payload[i] === 0) i++;
      if (i < payload.length) {
        const imgBytes = payload.subarray(i);
        const blob = new Blob([imgBytes], { type: mime || "image/jpeg" });
        return URL.createObjectURL(blob);
      }
    } catch (_) {}
    return "";
  }
}

window.SonoraAudioEngine = SonoraAudioEngine;
