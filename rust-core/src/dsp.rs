//! Zero-allocation Studio Audio DSP Pipeline (`StudioDspEngine`).
//!
//! Fixed-size memory footprint (~4 KB total struct size, 0 heap allocations per audio callback):
//! - 10-Band Parametric Biquad Equalizer (31.5 Hz .. 16 kHz, Direct-Form II Transposed)
//! - Preamp (-12 dB .. +12 dB) with per-block slew smoothing (no zipper clicks)
//! - Sub-Bass Harmonic Exciter (< 95 Hz 2nd/3rd harmonic warmth)
//! - Mid/Side Stereo Stage Widener (50% .. 200%)
//! - Audiophile Bauer Headphone Crossfeed (natural 700 Hz ILD/ITD blend)
//! - True-Peak Soft Clipper & Envelope Limiter (prevents digital clipping at high boost)

use core::f32::consts::PI;

pub const EQ_BAND_COUNT: usize = 10;
pub const EQ_CENTER_FREQS: [f32; EQ_BAND_COUNT] = [
    31.5, 63.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

#[derive(Clone, Copy)]
struct StereoBiquad {
    b0: f32,
    b1: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    z1_l: f32,
    z2_l: f32,
    z1_r: f32,
    z2_r: f32,
}

impl StereoBiquad {
    const fn identity() -> Self {
        Self {
            b0: 1.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
            z1_l: 0.0,
            z2_l: 0.0,
            z1_r: 0.0,
            z2_r: 0.0,
        }
    }

    #[inline(always)]
    fn reset_state(&mut self) {
        self.z1_l = 0.0;
        self.z2_l = 0.0;
        self.z1_r = 0.0;
        self.z2_r = 0.0;
    }

    fn set_peaking(&mut self, sample_rate: f32, freq: f32, q: f32, gain_db: f32) {
        let nyquist = sample_rate * 0.48;
        let f0 = freq.clamp(20.0, nyquist.max(40.0));
        if gain_db.abs() < 0.05 {
            self.b0 = 1.0;
            self.b1 = 0.0;
            self.b2 = 0.0;
            self.a1 = 0.0;
            self.a2 = 0.0;
            return;
        }
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * f0 / sample_rate;
        let (sin_w0, cos_w0) = w0.sin_cos();
        let alpha = sin_w0 / (2.0 * q.max(0.25));

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;
        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        let inv_a0 = 1.0 / a0;
        self.b0 = b0 * inv_a0;
        self.b1 = b1 * inv_a0;
        self.b2 = b2 * inv_a0;
        self.a1 = a1 * inv_a0;
        self.a2 = a2 * inv_a0;
    }

    fn set_low_shelf(&mut self, sample_rate: f32, freq: f32, gain_db: f32) {
        if gain_db.abs() < 0.05 {
            self.b0 = 1.0;
            self.b1 = 0.0;
            self.b2 = 0.0;
            self.a1 = 0.0;
            self.a2 = 0.0;
            return;
        }
        let f0 = freq.clamp(20.0, (sample_rate * 0.45).max(40.0));
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * f0 / sample_rate;
        let (sin_w0, cos_w0) = w0.sin_cos();
        let sqrt_a = a.sqrt();
        let alpha = sin_w0 * 0.5 * core::f32::consts::SQRT_2;

        let b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha);
        let b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha);
        let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha;
        let a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) + (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha;

        let inv_a0 = 1.0 / a0;
        self.b0 = b0 * inv_a0;
        self.b1 = b1 * inv_a0;
        self.b2 = b2 * inv_a0;
        self.a1 = a1 * inv_a0;
        self.a2 = a2 * inv_a0;
    }

    fn set_high_shelf(&mut self, sample_rate: f32, freq: f32, gain_db: f32) {
        if gain_db.abs() < 0.05 {
            self.b0 = 1.0;
            self.b1 = 0.0;
            self.b2 = 0.0;
            self.a1 = 0.0;
            self.a2 = 0.0;
            return;
        }
        let f0 = freq.clamp(1000.0, (sample_rate * 0.47).max(2000.0));
        let a = 10.0_f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * f0 / sample_rate;
        let (sin_w0, cos_w0) = w0.sin_cos();
        let sqrt_a = a.sqrt();
        let alpha = sin_w0 * 0.5 * core::f32::consts::SQRT_2;

        let b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha);
        let b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha);
        let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + 2.0 * sqrt_a * alpha;
        let a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) - (a - 1.0) * cos_w0 - 2.0 * sqrt_a * alpha;

        let inv_a0 = 1.0 / a0;
        self.b0 = b0 * inv_a0;
        self.b1 = b1 * inv_a0;
        self.b2 = b2 * inv_a0;
        self.a1 = a1 * inv_a0;
        self.a2 = a2 * inv_a0;
    }

    #[inline(always)]
    fn process_stereo(&mut self, l: f32, r: f32) -> (f32, f32) {
        let out_l = self.b0 * l + self.z1_l;
        self.z1_l = self.b1 * l - self.a1 * out_l + self.z2_l;
        self.z2_l = self.b2 * l - self.a2 * out_l;

        let out_r = self.b0 * r + self.z1_r;
        self.z1_r = self.b1 * r - self.a1 * out_r + self.z2_r;
        self.z2_r = self.b2 * r - self.a2 * out_r;

        (out_l, out_r)
    }
}

/// Fast rational Padé soft-saturator approximating `tanh(x)` with C1 continuity up to ±1.0.
#[inline(always)]
pub fn soft_clip(x: f32) -> f32 {
    let threshold = 0.88_f32;
    let abs_x = x.abs();
    if abs_x <= threshold {
        return x;
    }
    // Smooth asymptotic knee between 0.88 and 1.0: never clips harshly!
    let excess = (abs_x - threshold) / (1.0 - threshold);
    let compressed = threshold + (1.0 - threshold) * (excess / (1.0 + excess));
    compressed.copysign(x)
}

pub struct StudioDspEngine {
    pub enabled: bool,
    pub sample_rate: f32,
    /// 10-band gains in dB (-12.0 .. +12.0)
    pub band_gains_db: [f32; EQ_BAND_COUNT],
    /// Preamp in dB (-12.0 .. +12.0)
    pub preamp_db: f32,
    /// Sub-bass harmonic punch (0.0 .. 1.0)
    pub bass_boost: f32,
    /// Mid/Side stereo width (0.5 = narrower, 1.0 = original, 2.0 = ultra-wide)
    pub stereo_width: f32,
    /// Bauer headphone crossfeed (0.0 = off, 1.0 = full studio speaker angle)
    pub crossfeed: f32,
    /// Enable true-peak soft limiter
    pub limiter_enabled: bool,

    filters: [StereoBiquad; EQ_BAND_COUNT],
    bass_shelf: StereoBiquad,
    sub_lp_l: f32,
    sub_lp_r: f32,
    xfeed_lp_l: f32,
    xfeed_lp_r: f32,
    limiter_env: f32,
    current_preamp_lin: f32,
    target_preamp_lin: f32,
    peak_level: f32,
    processed_frames: u64,
}

impl StudioDspEngine {
    pub fn new(sample_rate: f32) -> Self {
        let sr = sample_rate.clamp(8000.0, 192000.0);
        let mut eng = Self {
            enabled: false,
            sample_rate: sr,
            band_gains_db: [0.0; EQ_BAND_COUNT],
            preamp_db: 0.0,
            bass_boost: 0.0,
            stereo_width: 1.0,
            crossfeed: 0.0,
            limiter_enabled: true,
            filters: [StereoBiquad::identity(); EQ_BAND_COUNT],
            bass_shelf: StereoBiquad::identity(),
            sub_lp_l: 0.0,
            sub_lp_r: 0.0,
            xfeed_lp_l: 0.0,
            xfeed_lp_r: 0.0,
            limiter_env: 1.0,
            current_preamp_lin: 1.0,
            target_preamp_lin: 1.0,
            peak_level: 0.0,
            processed_frames: 0,
        };
        eng.rebuild_filters();
        eng
    }

    pub const fn static_memory_bytes() -> usize {
        core::mem::size_of::<Self>()
    }

    pub fn set_sample_rate(&mut self, sample_rate: f32) {
        let sr = sample_rate.clamp(8000.0, 192000.0);
        if (self.sample_rate - sr).abs() > 1.0 {
            self.sample_rate = sr;
            self.reset_filter_states();
            self.rebuild_filters();
        }
    }

    pub fn reset_filter_states(&mut self) {
        for f in &mut self.filters {
            f.reset_state();
        }
        self.bass_shelf.reset_state();
        self.sub_lp_l = 0.0;
        self.sub_lp_r = 0.0;
        self.xfeed_lp_l = 0.0;
        self.xfeed_lp_r = 0.0;
        self.limiter_env = 1.0;
    }

    pub fn set_eq_band_db(&mut self, idx: usize, gain_db: f32) {
        if idx >= EQ_BAND_COUNT {
            return;
        }
        let clamped = gain_db.clamp(-12.0, 12.0);
        self.band_gains_db[idx] = clamped;
        self.update_single_band(idx);
    }

    /// Accepts either 5 legacy bands (-100..+100) or 10 studio bands (-100..+100) and maps to ±12 dB.
    pub fn set_bands_from_percent(&mut self, bands_pct: &[i32]) {
        if bands_pct.len() >= EQ_BAND_COUNT {
            for i in 0..EQ_BAND_COUNT {
                let db = (bands_pct[i].clamp(-100, 100) as f32) * 0.12;
                self.band_gains_db[i] = db;
            }
        } else if bands_pct.len() == 5 {
            // Smoothly upsample 5-band curve (60, 230, 910, 3.6k, 14k) onto 10 studio octave bands
            let g0 = (bands_pct[0].clamp(-100, 100) as f32) * 0.12;
            let g1 = (bands_pct[1].clamp(-100, 100) as f32) * 0.12;
            let g2 = (bands_pct[2].clamp(-100, 100) as f32) * 0.12;
            let g3 = (bands_pct[3].clamp(-100, 100) as f32) * 0.12;
            let g4 = (bands_pct[4].clamp(-100, 100) as f32) * 0.12;
            self.band_gains_db = [
                g0,
                g0 * 0.85 + g1 * 0.15,
                g0 * 0.35 + g1 * 0.65,
                g1,
                g1 * 0.4 + g2 * 0.6,
                g2,
                g2 * 0.4 + g3 * 0.6,
                g3,
                g3 * 0.45 + g4 * 0.55,
                g4,
            ];
        }
        self.rebuild_filters();
    }

    pub fn set_params(
        &mut self,
        enabled: bool,
        preamp_db: f32,
        bass_boost_pct: f32,
        stereo_width_pct: f32,
        crossfeed_pct: f32,
        limiter_enabled: bool,
    ) {
        self.enabled = enabled;
        self.preamp_db = preamp_db.clamp(-12.0, 12.0);
        self.target_preamp_lin = 10.0_f32.powf(self.preamp_db / 20.0);
        self.bass_boost = (bass_boost_pct / 100.0).clamp(0.0, 1.0);
        self.stereo_width = (stereo_width_pct / 100.0).clamp(0.4, 2.0);
        self.crossfeed = (crossfeed_pct / 100.0).clamp(0.0, 1.0);
        self.limiter_enabled = limiter_enabled;
        self.bass_shelf
            .set_low_shelf(self.sample_rate, 82.0, self.bass_boost * 7.5);
    }

    fn update_single_band(&mut self, idx: usize) {
        let freq = EQ_CENTER_FREQS[idx];
        let gain = self.band_gains_db[idx];
        if idx == 0 {
            self.filters[0].set_low_shelf(self.sample_rate, freq, gain);
        } else if idx == EQ_BAND_COUNT - 1 {
            self.filters[idx].set_high_shelf(self.sample_rate, freq, gain);
        } else {
            self.filters[idx].set_peaking(self.sample_rate, freq, 1.41, gain);
        }
    }

    pub fn rebuild_filters(&mut self) {
        for idx in 0..EQ_BAND_COUNT {
            self.update_single_band(idx);
        }
        self.bass_shelf
            .set_low_shelf(self.sample_rate, 82.0, self.bass_boost * 7.5);
    }

    /// Processes interleaved stereo `f32` samples `[L0, R0, L1, R1, ...]` in-place with ZERO allocations.
    pub fn process_interleaved_f32(&mut self, samples: &mut [f32]) {
        let frames = samples.len() / 2;
        self.processed_frames = self.processed_frames.wrapping_add(frames as u64);
        if frames == 0 {
            return;
        }

        if !self.enabled {
            let mut max_p = 0.0_f32;
            for &s in samples.iter() {
                let a = s.abs();
                if a > max_p {
                    max_p = a;
                }
            }
            if max_p > self.peak_level {
                self.peak_level = max_p;
            } else {
                self.peak_level = self.peak_level * 0.85 + max_p * 0.15;
            }
            return;
        }

        // One-pole low-pass coefficients for sub-bass exciter (~90 Hz) and crossfeed (~680 Hz)
        let sub_alpha = (2.0 * PI * 90.0 / self.sample_rate).clamp(0.002, 0.25);
        let xf_alpha = (2.0 * PI * 680.0 / self.sample_rate).clamp(0.01, 0.45);
        let bass_harm_mix = self.bass_boost * 0.22;
        let width = self.stereo_width;
        let xfeed = self.crossfeed * 0.32;
        let slew = 0.004_f32;

        let mut block_peak = 0.0_f32;

        for pair in samples.chunks_exact_mut(2) {
            self.current_preamp_lin += (self.target_preamp_lin - self.current_preamp_lin) * slew;
            let mut l = pair[0] * self.current_preamp_lin;
            let mut r = pair[1] * self.current_preamp_lin;

            // 1. 10-band Parametric Biquad cascade
            for bq in &mut self.filters {
                let (nl, nr) = bq.process_stereo(l, r);
                l = nl;
                r = nr;
            }

            // 2. Sub-Bass Shelf + Warm Even/Odd Harmonic Exciter
            if self.bass_boost > 0.005 {
                let (bl, br) = self.bass_shelf.process_stereo(l, r);
                self.sub_lp_l += sub_alpha * (bl - self.sub_lp_l);
                self.sub_lp_r += sub_alpha * (br - self.sub_lp_r);
                let sat_l = self.sub_lp_l * (1.4 - 0.4 * self.sub_lp_l.abs());
                let sat_r = self.sub_lp_r * (1.4 - 0.4 * self.sub_lp_r.abs());
                l = bl + sat_l * bass_harm_mix;
                r = br + sat_r * bass_harm_mix;
            }

            // 3. Mid/Side Stereo Stage Widener
            if (width - 1.0).abs() > 0.01 {
                let mid = 0.5 * (l + r);
                let side = 0.5 * (l - r) * width;
                l = mid + side;
                r = mid - side;
            }

            // 4. Bauer Headphone Crossfeed (low-passed opposite channel feed)
            if xfeed > 0.002 {
                self.xfeed_lp_l += xf_alpha * (l - self.xfeed_lp_l);
                self.xfeed_lp_r += xf_alpha * (r - self.xfeed_lp_r);
                let nl = (l + self.xfeed_lp_r * xfeed) * (1.0 - xfeed * 0.38);
                let nr = (r + self.xfeed_lp_l * xfeed) * (1.0 - xfeed * 0.38);
                l = nl;
                r = nr;
            }

            // 5. Envelope Limiter + True-Peak Soft Clipper
            if self.limiter_enabled {
                let mag = l.abs().max(r.abs());
                if mag > 0.94 {
                    let needed_gain = 0.94 / mag;
                    if needed_gain < self.limiter_env {
                        self.limiter_env = self.limiter_env * 0.65 + needed_gain * 0.35;
                    }
                } else {
                    self.limiter_env = (self.limiter_env + 0.0004).min(1.0);
                }
                l = soft_clip(l * self.limiter_env);
                r = soft_clip(r * self.limiter_env);
            } else {
                l = l.clamp(-1.0, 1.0);
                r = r.clamp(-1.0, 1.0);
            }

            // Guard against denormals / NaNs
            if !l.is_finite() {
                l = 0.0;
            }
            if !r.is_finite() {
                r = 0.0;
            }

            let pk = l.abs().max(r.abs());
            if pk > block_peak {
                block_peak = pk;
            }

            pair[0] = l;
            pair[1] = r;
        }

        if block_peak > self.peak_level {
            self.peak_level = block_peak;
        } else {
            self.peak_level = self.peak_level * 0.82 + block_peak * 0.18;
        }
    }

    /// Processes interleaved 16-bit signed PCM (`i16`) in-place (for Android `MediaCodec` -> `AudioTrack`).
    pub fn process_interleaved_i16(&mut self, pcm: &mut [i16], channels: usize) {
        if pcm.is_empty() || !self.enabled {
            return;
        }
        const INV_I16: f32 = 1.0 / 32768.0;
        let mut scratch = [0.0_f32; 512]; // 256 stereo frames on stack (2 KB stack, 0 heap!)

        if channels >= 2 {
            let usable = pcm.len() & !1;
            let mut offset = 0;
            while offset < usable {
                let chunk_samples = (usable - offset).min(scratch.len());
                for i in 0..chunk_samples {
                    scratch[i] = (pcm[offset + i] as f32) * INV_I16;
                }
                self.process_interleaved_f32(&mut scratch[..chunk_samples]);
                for i in 0..chunk_samples {
                    let scaled = (scratch[i] * 32767.0).round().clamp(-32768.0, 32767.0);
                    pcm[offset + i] = scaled as i16;
                }
                offset += chunk_samples;
            }
        } else if channels == 1 {
            let mut offset = 0;
            while offset < pcm.len() {
                let mono_frames = (pcm.len() - offset).min(scratch.len() / 2);
                for f in 0..mono_frames {
                    let s = (pcm[offset + f] as f32) * INV_I16;
                    scratch[f * 2] = s;
                    scratch[f * 2 + 1] = s;
                }
                self.process_interleaved_f32(&mut scratch[..(mono_frames * 2)]);
                for f in 0..mono_frames {
                    let mono = 0.5 * (scratch[f * 2] + scratch[f * 2 + 1]);
                    pcm[offset + f] = (mono * 32767.0).round().clamp(-32768.0, 32767.0) as i16;
                }
                offset += mono_frames;
            }
        }
    }

    pub fn peak_level(&self) -> f32 {
        self.peak_level
    }

    pub fn processed_frames(&self) -> u64 {
        self.processed_frames
    }
}
