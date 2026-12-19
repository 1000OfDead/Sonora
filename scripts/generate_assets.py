#!/usr/bin/env python3
"""
Generates crisp multi-DPI Android launcher icons, notification icons,
and 4 full-length stereo offline starter MP3 tracks for Sonora Music Player.
"""
import math
import os
import subprocess
import tempfile
import wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_DIR = os.path.join(PROJECT_ROOT, "android")
RES_DIR = os.path.join(BASE_DIR, "res")
WWW_DIR = os.path.join(BASE_DIR, "assets", "www")
SAMPLES_DIR = os.path.join(WWW_DIR, "samples")


def ensure_dirs():
    for d in [
        os.path.join(RES_DIR, "drawable"),
        os.path.join(RES_DIR, "mipmap-mdpi"),
        os.path.join(RES_DIR, "mipmap-hdpi"),
        os.path.join(RES_DIR, "mipmap-xhdpi"),
        os.path.join(RES_DIR, "mipmap-xxhdpi"),
        os.path.join(RES_DIR, "mipmap-xxxhdpi"),
        os.path.join(RES_DIR, "mipmap-anydpi-v26"),
        os.path.join(RES_DIR, "values"),
        os.path.join(WWW_DIR, "css"),
        os.path.join(WWW_DIR, "js"),
        os.path.join(WWW_DIR, "img"),
        SAMPLES_DIR,
    ]:
        os.makedirs(d, exist_ok=True)


def draw_sonora_icon(size=1024, round_mask=False, foreground_only=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if not foreground_only:
        # Rich deep obsidian-indigo radial/diagonal gradient background
        y_idx, x_idx = np.mgrid[0:size, 0:size].astype(np.float32) / size
        r = np.clip(14 + 34 * (1 - y_idx) + 28 * x_idx, 0, 255).astype(np.uint8)
        g = np.clip(16 + 22 * (1 - y_idx) + 14 * x_idx, 0, 255).astype(np.uint8)
        b = np.clip(32 + 64 * (1 - y_idx) + 46 * x_idx, 0, 255).astype(np.uint8)
        a = np.full((size, size), 255, dtype=np.uint8)
        bg = Image.fromarray(np.dstack([r, g, b, a]), mode="RGBA")

        mask = Image.new("L", (size, size), 0)
        mdraw = ImageDraw.Draw(mask)
        if round_mask:
            mdraw.ellipse((0, 0, size - 1, size - 1), fill=255)
        else:
            radius = int(size * 0.225)
            mdraw.rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
        img.paste(bg, (0, 0), mask)

    # Scale factor (safe zone for adaptive foreground is inner 66%)
    scale = 0.62 if foreground_only else 0.78
    cx, cy = size // 2, size // 2
    outer_r = int((size * 0.44) * scale)

    # Subtle ambient glow behind disc
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse(
        (cx - outer_r, cy - outer_r, cx + outer_r, cy + outer_r),
        fill=(124, 92, 255, 95),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(4, size // 22)))
    img = Image.alpha_composite(img, glow)
    draw = ImageDraw.Draw(img)

    # Outer stylized vinyl/wave rings
    ring_colors = [
        (outer_r, (124, 92, 255, 255), max(3, int(size * 0.032 * scale))),
        (int(outer_r * 0.80), (0, 210, 255, 235), max(2, int(size * 0.024 * scale))),
        (int(outer_r * 0.61), (255, 94, 154, 220), max(2, int(size * 0.020 * scale))),
    ]
    for rad, col, width in ring_colors:
        bbox = (cx - rad, cy - rad, cx + rad, cy + rad)
        draw.arc(bbox, start=205, end=525, fill=col, width=width)

    # Center glowing circle + stylized play/equalizer bars
    inner_r = int(outer_r * 0.42)
    draw.ellipse(
        (cx - inner_r, cy - inner_r, cx + inner_r, cy + inner_r),
        fill=(22, 25, 48, 245),
        outline=(155, 130, 255, 255),
        width=max(2, int(size * 0.016 * scale)),
    )

    # Crisp play triangle inside center
    tri_r = int(inner_r * 0.50)
    offset_x = int(tri_r * 0.14)
    pts = [
        (cx - int(tri_r * 0.65) + offset_x, cy - int(tri_r * 0.78)),
        (cx - int(tri_r * 0.65) + offset_x, cy + int(tri_r * 0.78)),
        (cx + int(tri_r * 0.88) + offset_x, cy),
    ]
    draw.polygon(pts, fill=(255, 255, 255, 255))

    return img


def generate_icons():
    master_sq = draw_sonora_icon(1024, round_mask=False, foreground_only=False)
    master_rd = draw_sonora_icon(1024, round_mask=True, foreground_only=False)
    master_fg = draw_sonora_icon(1024, round_mask=False, foreground_only=True)

    mipmaps = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    for folder, (sz, fg_sz) in mipmaps.items():
        out_dir = os.path.join(RES_DIR, folder)
        master_sq.resize((sz, sz), Image.Resampling.LANCZOS).save(
            os.path.join(out_dir, "ic_launcher.png")
        )
        master_rd.resize((sz, sz), Image.Resampling.LANCZOS).save(
            os.path.join(out_dir, "ic_launcher_round.png")
        )
        master_fg.resize((fg_sz, fg_sz), Image.Resampling.LANCZOS).save(
            os.path.join(out_dir, "ic_launcher_foreground.png")
        )

    # Also save web app logo & favicon
    master_sq.resize((256, 256), Image.Resampling.LANCZOS).save(
        os.path.join(WWW_DIR, "img", "logo.png")
    )


def midi_to_freq(m):
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def encode_stereo_mp3(left, right, sr, out_path, title, artist, album, year="2026"):
    peak = max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-6)
    left = np.clip((left / peak) * 0.88, -1.0, 1.0)
    right = np.clip((right / peak) * 0.88, -1.0, 1.0)

    # Smooth fade-in and fade-out
    fade_in = int(sr * 1.2)
    fade_out = int(sr * 2.5)
    env_in = np.linspace(0.0, 1.0, fade_in)
    env_out = np.linspace(1.0, 0.0, fade_out)
    left[:fade_in] *= env_in
    right[:fade_in] *= env_in
    left[-fade_out:] *= env_out
    right[-fade_out:] *= env_out

    interleaved = np.empty(left.size * 2, dtype=np.int16)
    interleaved[0::2] = (left * 32767).astype(np.int16)
    interleaved[1::2] = (right * 32767).astype(np.int16)

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        tmp_wav = tmp.name
    try:
        with wave.open(tmp_wav, "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(interleaved.tobytes())
        subprocess.run(
            [
                "lame",
                "--quiet",
                "-b",
                "128",
                "--tt",
                title,
                "--ta",
                artist,
                "--tl",
                album,
                "--ty",
                year,
                tmp_wav,
                out_path,
            ],
            check=True,
        )
    finally:
        if os.path.exists(tmp_wav):
            os.remove(tmp_wav)


def synth_midnight_drive(sr=44100):
    """64-second lush 80s Synthwave instrumental with 4 distinct sections."""
    dur = 64.0
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    bpm = 108.0
    beat = 60.0 / bpm
    bar = beat * 4.0

    # 4-chord progression: Am - F - C - G
    chords = [
        [45, 57, 60, 64, 69],  # Am
        [41, 53, 57, 60, 65],  # F
        [48, 60, 64, 67, 72],  # C
        [43, 55, 59, 62, 67],  # G
    ]
    arp_patterns = [
        [57, 60, 64, 69, 72, 69, 64, 60],
        [53, 57, 60, 65, 69, 65, 60, 57],
        [60, 64, 67, 72, 76, 72, 67, 64],
        [55, 59, 62, 67, 71, 67, 62, 59],
    ]
    lead_notes = [
        (69, 72, 76, 74),
        (65, 69, 72, 76),
        (72, 76, 79, 76),
        (67, 71, 74, 71),
    ]

    left = np.zeros_like(t)
    right = np.zeros_like(t)

    bar_idx = (t // bar).astype(int)
    chord_slot = bar_idx % 4
    bar_phase = (t % bar) / bar

    # Warm stereo pad
    for ci, notes in enumerate(chords):
        mask = chord_slot == ci
        tt = t[mask]
        swell = 0.55 + 0.45 * np.sin(np.pi * bar_phase[mask])
        for ni, note in enumerate(notes[1:]):
            f = midi_to_freq(note)
            detune = 1.003 if ni % 2 == 0 else 0.997
            sig_l = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * f * 2 * tt)
            sig_r = np.sin(2 * np.pi * f * detune * tt) + 0.35 * np.sin(2 * np.pi * f * 2 * detune * tt)
            left[mask] += 0.11 * swell * sig_l
            right[mask] += 0.11 * swell * sig_r

        # Driving 8th-note analog bass (enters at 4s)
        bass_f = midi_to_freq(notes[0])
        eighth = beat / 2.0
        ep = (tt % eighth) / eighth
        b_env = np.exp(-5.5 * ep) * (tt >= 4.0)
        bass_sig = (np.tanh(2.2 * np.sin(2 * np.pi * bass_f * tt)) + 0.5 * np.sin(2 * np.pi * bass_f * 0.5 * tt)) * b_env
        left[mask] += 0.32 * bass_sig
        right[mask] += 0.32 * bass_sig

    # 16th-note stereo ping-pong arpeggio (section 2+ from 8s)
    sixteenth = beat / 4.0
    step_idx = (t // sixteenth).astype(int)
    step_phase = (t % sixteenth) / sixteenth
    arp_env = np.exp(-6.5 * step_phase) * (t >= 6.0)
    arp_freq = np.zeros_like(t)
    for ci in range(4):
        for si in range(8):
            m = (chord_slot == ci) & ((step_idx % 8) == si)
            arp_freq[m] = midi_to_freq(arp_patterns[ci][si])
    arp_sig = (np.sin(2 * np.pi * arp_freq * t) + 0.4 * np.sin(4 * np.pi * arp_freq * t)) * arp_env
    pan = 0.5 + 0.35 * np.sin(2 * np.pi * 0.35 * t)
    left += 0.20 * arp_sig * pan
    right += 0.20 * arp_sig * (1.0 - pan)

    # Soaring lead synth in middle section (18s - 54s)
    lead_mask = (t >= 18.0) & (t <= 54.0)
    lt = t[lead_mask]
    l_slot = ((lt // bar).astype(int)) % 4
    l_q = ((lt % bar) // beat).astype(int) % 4
    l_phase = (lt % beat) / beat
    lf = np.zeros_like(lt)
    for ci in range(4):
        for qi in range(4):
            mm = (l_slot == ci) & (l_q == qi)
            lf[mm] = midi_to_freq(lead_notes[ci][qi])
    vibrato = 1.0 + 0.004 * np.sin(2 * np.pi * 5.5 * lt)
    l_env = (1.0 - np.exp(-25 * l_phase)) * np.exp(-2.2 * l_phase)
    lead_sig = np.tanh(1.8 * np.sin(2 * np.pi * lf * vibrato * lt)) * l_env
    left[lead_mask] += 0.20 * lead_sig
    right[lead_mask] += 0.22 * lead_sig

    # Soft punchy electronic kick + airy snare (enters at 8s)
    drum_mask = t >= 8.0
    dt = t[drum_mask]
    beat_phase = dt % beat
    kick_f = 52.0 + 110.0 * np.exp(-32.0 * beat_phase)
    kick = np.sin(2 * np.pi * kick_f * beat_phase) * np.exp(-11.0 * beat_phase)
    is_snare = (((dt // beat).astype(int)) % 2) == 1
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, dt.size)
    snare = noise * np.exp(-18.0 * beat_phase) * is_snare * 0.22
    drums = 0.34 * kick + snare
    left[drum_mask] += drums
    right[drum_mask] += drums

    encode_stereo_mp3(
        left,
        right,
        sr,
        os.path.join(SAMPLES_DIR, "midnight_drive.mp3"),
        title="Midnight Neon Drive",
        artist="Sonora Synth",
        album="Night Horizons",
    )


def synth_northern_lights(sr=44100):
    """68-second calm atmospheric Rhodes & Aurora Ambient Pad."""
    dur = 68.0
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    bar = 4.2
    chords = [
        [48, 60, 64, 67, 71, 74],  # Cmaj9
        [45, 57, 60, 64, 67, 71],  # Am9
        [41, 53, 57, 60, 64, 69],  # Fmaj13
        [43, 55, 59, 62, 67, 69],  # G6
    ]
    left = np.zeros_like(t)
    right = np.zeros_like(t)

    slot = ((t // bar).astype(int)) % 4
    phase = (t % bar) / bar

    for ci, notes in enumerate(chords):
        m = slot == ci
        tt = t[m]
        ph = phase[m]
        # Shimmering aurora pad
        pad_env = np.sin(np.pi * ph) ** 0.7
        for i, n in enumerate(notes[1:]):
            f = midi_to_freq(n)
            lfo = 1.0 + 0.0025 * np.sin(2 * np.pi * (0.4 + 0.15 * i) * tt)
            left[m] += 0.12 * pad_env * np.sin(2 * np.pi * f * tt)
            right[m] += 0.12 * pad_env * np.sin(2 * np.pi * f * lfo * tt)

        # Warm sub bass
        bf = midi_to_freq(notes[0])
        b_env = (1.0 - np.exp(-8 * ph)) * np.exp(-1.1 * ph)
        sub = 0.28 * b_env * np.sin(2 * np.pi * bf * tt)
        left[m] += sub
        right[m] += sub

        # Electric piano bell arpeggio notes across the bar
        for idx, n in enumerate(notes[1:]):
            onset = idx * (bar / 7.0)
            note_m = ph * bar >= onset
            nt = (ph[note_m] * bar) - onset
            nf = midi_to_freq(n + 12)
            # FM bell-tine character
            mod = 1.8 * np.exp(-9.0 * nt) * np.sin(2 * np.pi * nf * 2.0 * nt)
            ep_sig = np.sin(2 * np.pi * nf * nt + mod) * np.exp(-2.6 * nt)
            pan_l = 0.65 if idx % 2 == 0 else 0.35
            indices = np.where(m)[0][note_m]
            left[indices] += 0.18 * pan_l * ep_sig
            right[indices] += 0.18 * (1.0 - pan_l) * ep_sig

    encode_stereo_mp3(
        left,
        right,
        sr,
        os.path.join(SAMPLES_DIR, "northern_lights.mp3"),
        title="Северное Сияние (Aurora)",
        artist="Aether Ambient",
        album="Polar Silence",
    )


def synth_velvet_rain(sr=44100):
    """58-second cozy Lo-Fi Chillhop with warm jazz chords & vinyl texture."""
    dur = 58.0
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    bpm = 82.0
    beat = 60.0 / bpm
    bar = beat * 4.0

    # Jazz progression: Dm9 - G13 - Cmaj9 - A7alt
    chords = [
        [38, 62, 65, 69, 72, 76],
        [43, 59, 62, 65, 69, 72],
        [36, 60, 64, 67, 71, 74],
        [45, 61, 64, 67, 70, 74],
    ]
    left = np.zeros_like(t)
    right = np.zeros_like(t)

    # Subtle cozy rain/vinyl ambiance
    rng = np.random.default_rng(7)
    rain_l = rng.normal(0, 0.012, t.size)
    rain_r = rng.normal(0, 0.012, t.size)
    # Simple moving average lowpass for warm vinyl hiss
    kernel = np.ones(8) / 8.0
    left += np.convolve(rain_l, kernel, mode="same")
    right += np.convolve(rain_r, kernel, mode="same")

    slot = ((t // bar).astype(int)) % 4
    ph = (t % bar) / bar
    wow = 1.0 + 0.0018 * np.sin(2 * np.pi * 0.65 * t)  # tape wow

    for ci, notes in enumerate(chords):
        m = slot == ci
        tt = t[m]
        p = ph[m]
        w = wow[m]
        env = (1.0 - np.exp(-30 * p)) * np.exp(-1.6 * p)
        for ni, n in enumerate(notes[1:]):
            f = midi_to_freq(n)
            tone = np.sin(2 * np.pi * f * w * tt) + 0.22 * np.sin(2 * np.pi * f * 3 * w * tt) * np.exp(-6 * p)
            left[m] += 0.13 * env * tone * (0.6 if ni % 2 == 0 else 0.4)
            right[m] += 0.13 * env * tone * (0.4 if ni % 2 == 0 else 0.6)

        # Warm round bass
        bf = midi_to_freq(notes[0])
        b_env = (1.0 - np.exp(-25 * (p % 0.5))) * np.exp(-3.2 * (p % 0.5))
        bass = 0.34 * b_env * np.sin(2 * np.pi * bf * tt)
        left[m] += bass
        right[m] += bass

    # Laid-back boom-bap groove (enters after 1 bar)
    gm = t >= bar
    gt = t[gm]
    bp = gt % beat
    b_num = ((gt // beat).astype(int)) % 4
    is_kick = (b_num == 0) | (b_num == 2)
    is_snare = (b_num == 1) | (b_num == 3)
    kick = np.sin(2 * np.pi * (48 + 85 * np.exp(-35 * bp)) * bp) * np.exp(-14 * bp) * is_kick * 0.34
    snare = rng.normal(0, 1, gt.size) * np.exp(-24 * bp) * is_snare * 0.14
    hat_p = gt % (beat / 2.0)
    hat = rng.normal(0, 1, gt.size) * np.exp(-55 * hat_p) * 0.05
    left[gm] += kick + snare + hat * 0.7
    right[gm] += kick + snare + hat * 1.1

    # Gentle kalimba/bell melody in second half (16s - 50s)
    mm = (t >= 14.0) & (t <= 50.0)
    mt = t[mm]
    mel_notes = [76, 74, 72, 69, 71, 72, 74, 67]
    step = beat * 1.0
    s_idx = ((mt // step).astype(int)) % len(mel_notes)
    sp = (mt % step) / step
    mf = np.zeros_like(mt)
    for idx, mn in enumerate(mel_notes):
        mf[s_idx == idx] = midi_to_freq(mn)
    mel = np.sin(2 * np.pi * mf * mt) * np.exp(-5.0 * sp) * 0.16
    left[mm] += mel * 0.85
    right[mm] += mel * 1.0

    encode_stereo_mp3(
        left,
        right,
        sr,
        os.path.join(SAMPLES_DIR, "velvet_rain.mp3"),
        title="Бархатный Дождь (Lo-Fi)",
        artist="Koto & Tape",
        album="Late Study",
    )


def synth_solaris_pulse(sr=44100):
    """62-second Deep Melodic House / Progressive Pulse — great for testing Equalizer & Bass Boost!"""
    dur = 62.0
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    bpm = 120.0
    beat = 60.0 / bpm
    bar = beat * 4.0

    # Deep minor progression: Fm - Db - Ab - Eb
    roots = [41, 37, 44, 39]
    triads = [
        [60, 65, 68, 72],
        [61, 65, 68, 73],
        [60, 63, 68, 72],
        [58, 63, 67, 70],
    ]
    left = np.zeros_like(t)
    right = np.zeros_like(t)

    slot = ((t // bar).astype(int)) % 4
    bp = t % beat
    sidechain = 0.30 + 0.70 * (1.0 - np.exp(-7.0 * bp))  # classic deep-house pumping

    for ci in range(4):
        m = slot == ci
        tt = t[m]
        sc = sidechain[m]
        # Deep sub + offbeat bass
        rf = midi_to_freq(roots[ci])
        off_p = (tt + beat * 0.5) % beat
        b_env = np.exp(-5.5 * off_p)
        bass = (0.75 * np.sin(2 * np.pi * rf * tt) + 0.35 * np.tanh(2.5 * np.sin(2 * np.pi * rf * 2 * tt))) * b_env
        left[m] += 0.36 * bass
        right[m] += 0.36 * bass

        # Pluck chord stabs (dotted 8th rhythm)
        stab_step = beat * 0.75
        sp = (tt % stab_step) / stab_step
        s_env = np.exp(-6.5 * sp) * sc
        # Filter brightness opens up gradually across the track
        brightness = 0.25 + 0.75 * np.sin(np.pi * np.clip(tt / dur, 0, 1))
        for ni, n in enumerate(triads[ci]):
            f = midi_to_freq(n)
            sig = np.sin(2 * np.pi * f * tt) + brightness * 0.45 * np.sin(2 * np.pi * f * 2 * tt)
            left[m] += 0.12 * s_env * sig * (0.7 if ni % 2 == 0 else 0.45)
            right[m] += 0.12 * s_env * sig * (0.45 if ni % 2 == 0 else 0.7)

    # Crisp 4-on-the-floor kick + offbeat hi-hat + clap
    kick = np.sin(2 * np.pi * (46 + 115 * np.exp(-38 * bp)) * bp) * np.exp(-12 * bp) * 0.40
    rng = np.random.default_rng(99)
    off_bp = (t + beat * 0.5) % beat
    hat = rng.normal(0, 1, t.size) * np.exp(-42 * off_bp) * 0.09 * (t >= 8.0)
    is_clap = ((((t // beat).astype(int)) % 2) == 1) & (t >= 16.0)
    clap = rng.normal(0, 1, t.size) * np.exp(-22 * bp) * is_clap * 0.14

    left += kick + hat * 0.8 + clap
    right += kick + hat * 1.1 + clap

    encode_stereo_mp3(
        left,
        right,
        sr,
        os.path.join(SAMPLES_DIR, "solaris_pulse.mp3"),
        title="Solaris Pulse",
        artist="Deep Horizon",
        album="Odyssey",
    )


if __name__ == "__main__":
    ensure_dirs()
    print("Generating multi-DPI Android icons...")
    generate_icons()
    print("Synthesizing 4 stereo MP3 starter tracks...")
    synth_midnight_drive()
    synth_northern_lights()
    synth_velvet_rain()
    synth_solaris_pulse()
    print("Assets generated successfully!")
