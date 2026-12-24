//! Compact WebAssembly C-ABI Exports (`#[cfg(target_arch = "wasm32")]`).
//!
//! Compiles the exact same `StudioDspEngine` + `RealtimeFftAnalyzer` + `ArenaTrackIndex`
//! into a ~25 KB `.wasm` module so Browser Preview & WebAudio fallback run true Rust DSP!

#![allow(clippy::missing_safety_doc)]

use crate::with_core;

static mut WASM_AUDIO_BUF: [f32; 8192] = [0.0; 8192];
static mut WASM_SPECTRUM_BUF: [f32; 34] = [0.08; 34];
static mut WASM_BANDS_BUF: [i32; 10] = [0; 10];

#[no_mangle]
pub unsafe extern "C" fn wasm_audio_buf_ptr() -> *mut f32 {
    core::ptr::addr_of_mut!(WASM_AUDIO_BUF) as *mut f32
}

#[no_mangle]
pub unsafe extern "C" fn wasm_spectrum_buf_ptr() -> *const f32 {
    core::ptr::addr_of!(WASM_SPECTRUM_BUF) as *const f32
}

#[no_mangle]
pub unsafe extern "C" fn wasm_bands_buf_ptr() -> *mut i32 {
    core::ptr::addr_of_mut!(WASM_BANDS_BUF) as *mut i32
}

#[no_mangle]
pub extern "C" fn wasm_init(sample_rate: f32) {
    with_core(|core| {
        core.dsp.set_sample_rate(sample_rate);
        core.fft.set_sample_rate(sample_rate);
    });
}

#[no_mangle]
pub unsafe extern "C" fn wasm_configure_dsp(
    enabled: i32,
    band_count: i32,
    preamp_db: f32,
    bass_boost_pct: f32,
    stereo_width_pct: f32,
    crossfeed_pct: f32,
    limiter_enabled: i32,
) {
    let n = (band_count.clamp(0, 10)) as usize;
    let bands_slice = core::slice::from_raw_parts(core::ptr::addr_of!(WASM_BANDS_BUF) as *const i32, n);
    with_core(|core| {
        core.dsp.set_params(
            enabled != 0,
            preamp_db,
            bass_boost_pct,
            stereo_width_pct,
            crossfeed_pct,
            limiter_enabled != 0,
        );
        if n > 0 {
            core.dsp.set_bands_from_percent(bands_slice);
        }
    });
}

#[no_mangle]
pub unsafe extern "C" fn wasm_process_interleaved_f32(frames: usize, sample_rate: f32) {
    let samples = (frames * 2).min(8192);
    let buf = core::slice::from_raw_parts_mut(core::ptr::addr_of_mut!(WASM_AUDIO_BUF) as *mut f32, samples);
    with_core(|core| {
        core.dsp.set_sample_rate(sample_rate);
        core.fft.set_sample_rate(sample_rate);
        core.dsp.process_interleaved_f32(buf);
        core.fft.push_interleaved_f32(buf);
    });
}

#[no_mangle]
pub unsafe extern "C" fn wasm_update_spectrum(count: usize, is_playing: i32) -> usize {
    let n = count.clamp(8, 32);
    let out = core::slice::from_raw_parts_mut(core::ptr::addr_of_mut!(WASM_SPECTRUM_BUF) as *mut f32, n + 2);
    with_core(|core| {
        if is_playing == 0 {
            core.fft.decay_when_paused();
        }
        core.fft.read_bars(&mut out[..n]);
        out[n] = core.fft.bass_energy();
        out[n + 1] = core.dsp.peak_level();
    });
    n + 2
}

#[no_mangle]
pub extern "C" fn wasm_get_resident_bytes() -> usize {
    with_core(|core| core.resident_memory_bytes()) + (8192 * 4)
}
