//! Zero-dependency Android JNI C-ABI Bridge (`com.sonora.rust.RustCore`).
//!
//! Directly uses the standard Oracle/Android `JNINativeInterface` vtable slots verified from NDK `jni.h`,
//! saving ~250 KB of binary bloat and avoiding JVM GC array pinning via `*ArrayRegion`.

#![allow(non_snake_case, clippy::missing_safety_doc)]

use core::ffi::{c_char, c_int, c_uchar, c_void};
use std::ffi::CStr;
use std::path::Path;

use crate::with_core;

type JBoolean = c_uchar;
type JByte = i8;
type JShort = i16;
type JInt = i32;
type JFloat = f32;
type JSize = i32;
type JObject = *mut c_void;
type JClass = JObject;
type JString = JObject;
type JArray = JObject;
type JByteArray = JArray;
type JShortArray = JArray;
type JIntArray = JArray;
type JFloatArray = JArray;

#[repr(C)]
pub struct JNIEnv {
    functions: *const *const c_void,
}

impl JNIEnv {
    #[inline]
    unsafe fn slot(&self, idx: usize) -> *const c_void {
        *self.functions.add(idx)
    }

    unsafe fn new_string_utf(&mut self, s: &str) -> JString {
        // Ensure interior NUL-free C string
        let mut buf = Vec::with_capacity(s.len() + 1);
        for &b in s.as_bytes() {
            buf.push(if b == 0 { b' ' } else { b });
        }
        buf.push(0);
        let func: unsafe extern "C" fn(*mut JNIEnv, *const c_char) -> JString =
            core::mem::transmute(self.slot(167));
        func(self, buf.as_ptr() as *const c_char)
    }

    unsafe fn get_rust_string(&mut self, jstr: JString) -> String {
        if jstr.is_null() {
            return String::new();
        }
        let get_fn: unsafe extern "C" fn(*mut JNIEnv, JString, *mut JBoolean) -> *const c_char =
            core::mem::transmute(self.slot(169));
        let rel_fn: unsafe extern "C" fn(*mut JNIEnv, JString, *const c_char) =
            core::mem::transmute(self.slot(170));
        let mut is_copy: JBoolean = 0;
        let ptr = get_fn(self, jstr, &mut is_copy);
        if ptr.is_null() {
            return String::new();
        }
        let out = CStr::from_ptr(ptr).to_string_lossy().into_owned();
        rel_fn(self, jstr, ptr);
        out
    }

    unsafe fn array_len(&mut self, arr: JArray) -> usize {
        if arr.is_null() {
            return 0;
        }
        let func: unsafe extern "C" fn(*mut JNIEnv, JArray) -> JSize =
            core::mem::transmute(self.slot(171));
        func(self, arr).max(0) as usize
    }

    unsafe fn get_byte_vec(&mut self, arr: JByteArray) -> Option<Vec<u8>> {
        if arr.is_null() {
            return None;
        }
        let len = self.array_len(arr);
        if len == 0 {
            return Some(Vec::new());
        }
        let mut out = vec![0u8; len];
        let func: unsafe extern "C" fn(*mut JNIEnv, JByteArray, JSize, JSize, *mut JByte) =
            core::mem::transmute(self.slot(200));
        func(self, arr, 0, len as JSize, out.as_mut_ptr() as *mut JByte);
        Some(out)
    }

    unsafe fn get_int_vec(&mut self, arr: JIntArray) -> Vec<i32> {
        let len = self.array_len(arr);
        if len == 0 {
            return Vec::new();
        }
        let mut out = vec![0i32; len];
        let func: unsafe extern "C" fn(*mut JNIEnv, JIntArray, JSize, JSize, *mut JInt) =
            core::mem::transmute(self.slot(203));
        func(self, arr, 0, len as JSize, out.as_mut_ptr());
        out
    }

    unsafe fn get_short_region(&mut self, arr: JShortArray, start: usize, dst: &mut [i16]) {
        let func: unsafe extern "C" fn(*mut JNIEnv, JShortArray, JSize, JSize, *mut JShort) =
            core::mem::transmute(self.slot(202));
        func(self, arr, start as JSize, dst.len() as JSize, dst.as_mut_ptr());
    }

    unsafe fn set_short_region(&mut self, arr: JShortArray, start: usize, src: &[i16]) {
        let func: unsafe extern "C" fn(*mut JNIEnv, JShortArray, JSize, JSize, *const JShort) =
            core::mem::transmute(self.slot(210));
        func(self, arr, start as JSize, src.len() as JSize, src.as_ptr());
    }

    unsafe fn new_float_array(&mut self, slice: &[f32]) -> JFloatArray {
        let new_fn: unsafe extern "C" fn(*mut JNIEnv, JSize) -> JFloatArray =
            core::mem::transmute(self.slot(181));
        let set_fn: unsafe extern "C" fn(*mut JNIEnv, JFloatArray, JSize, JSize, *const JFloat) =
            core::mem::transmute(self.slot(213));
        let arr = new_fn(self, slice.len() as JSize);
        if !arr.is_null() && !slice.is_empty() {
            set_fn(self, arr, 0, slice.len() as JSize, slice.as_ptr());
        }
        arr
    }
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeInit(
    _env: *mut JNIEnv,
    _cls: JClass,
    sample_rate: JInt,
) -> JBoolean {
    with_core(|core| {
        let sr = (sample_rate.max(8000) as f32).min(192000.0);
        core.dsp.set_sample_rate(sr);
        core.fft.set_sample_rate(sr);
    });
    1
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeResetDsp(
    _env: *mut JNIEnv,
    _cls: JClass,
    sample_rate: JInt,
) {
    with_core(|core| {
        let sr = (sample_rate.max(8000) as f32).min(192000.0);
        core.dsp.set_sample_rate(sr);
        core.dsp.reset_filter_states();
        core.fft.set_sample_rate(sr);
    });
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeConfigureDsp(
    env: *mut JNIEnv,
    _cls: JClass,
    enabled: JBoolean,
    bands_pct: JIntArray,
    preamp_db: JFloat,
    bass_boost_pct: JInt,
    stereo_width_pct: JInt,
    crossfeed_pct: JInt,
    limiter_enabled: JBoolean,
) {
    let env_ref = &mut *env;
    let bands = env_ref.get_int_vec(bands_pct);
    with_core(|core| {
        core.dsp.set_params(
            enabled != 0,
            preamp_db,
            bass_boost_pct as f32,
            stereo_width_pct as f32,
            crossfeed_pct as f32,
            limiter_enabled != 0,
        );
        if !bands.is_empty() {
            core.dsp.set_bands_from_percent(&bands);
        }
    });
}

/// Processes `len` 16-bit PCM samples in `pcm_arr` in-place via 2 KB stack chunks (ZERO heap allocations!)
/// and simultaneously feeds the 1024-pt Radix-2 FFT spectrum analyzer.
#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeProcessPcm16(
    env: *mut JNIEnv,
    _cls: JClass,
    pcm_arr: JShortArray,
    sample_count: JInt,
    channels: JInt,
    sample_rate: JInt,
) {
    if pcm_arr.is_null() || sample_count <= 0 {
        return;
    }
    let env_ref = &mut *env;
    let total = (sample_count as usize).min(env_ref.array_len(pcm_arr));
    let ch = (channels.max(1) as usize).min(2);
    let sr = (sample_rate.max(8000) as f32).min(192000.0);

    let mut stack_buf = [0i16; 1024]; // 2 KB stack chunk — zero heap allocation, zero GC pinning!
    let mut offset = 0usize;
    while offset < total {
        let mut chunk = (total - offset).min(stack_buf.len());
        if ch == 2 && chunk > 1 {
            chunk &= !1;
        }
        if chunk == 0 {
            break;
        }
        env_ref.get_short_region(pcm_arr, offset, &mut stack_buf[..chunk]);
        let dsp_active = with_core(|core| {
            core.dsp.set_sample_rate(sr);
            core.fft.set_sample_rate(sr);
            if core.dsp.enabled {
                core.dsp.process_interleaved_i16(&mut stack_buf[..chunk], ch);
            }
            core.fft.push_interleaved_i16(&stack_buf[..chunk], ch);
            core.dsp.enabled
        });
        if dsp_active {
            env_ref.set_short_region(pcm_arr, offset, &stack_buf[..chunk]);
        }
        offset += chunk;
    }
}

/// Returns `count + 2` floats: `[bar_0 .. bar_{count-1}, bass_energy, peak_level]`.
#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeGetSpectrum(
    env: *mut JNIEnv,
    _cls: JClass,
    count: JInt,
    is_playing: JBoolean,
) -> JFloatArray {
    let env_ref = &mut *env;
    let n = (count.clamp(8, 32)) as usize;
    let mut out = [0.08_f32; 34];
    with_core(|core| {
        if is_playing == 0 {
            core.fft.decay_when_paused();
        }
        core.fft.read_bars(&mut out[..n]);
        out[n] = core.fft.bass_energy();
        out[n + 1] = core.dsp.peak_level();
    });
    env_ref.new_float_array(&out[..(n + 2)])
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeProbeAudioFile(
    env: *mut JNIEnv,
    _cls: JClass,
    path_str: JString,
) -> JString {
    let env_ref = &mut *env;
    let p = env_ref.get_rust_string(path_str);
    let json = match crate::tagger::probe_audio_file(Path::new(&p)) {
        Ok(info) => info.to_json(),
        Err(_) => String::from("{}"),
    };
    env_ref.new_string_utf(&json)
}

/// 64 KB Streaming Tag & Cover Rewriter: returns `1` if handled natively by Rust, `0` to fallback, `-1` on error.
#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeRewriteTagsStreaming(
    env: *mut JNIEnv,
    _cls: JClass,
    src_path: JString,
    dst_path: JString,
    file_name: JString,
    title: JString,
    artist: JString,
    album: JString,
    lyrics: JString,
    cover_bytes: JByteArray,
) -> c_int {
    let env_ref = &mut *env;
    let src = env_ref.get_rust_string(src_path);
    let dst = env_ref.get_rust_string(dst_path);
    let fname = env_ref.get_rust_string(file_name);
    let t = env_ref.get_rust_string(title);
    let ar = env_ref.get_rust_string(artist);
    let al = env_ref.get_rust_string(album);
    let lyr = env_ref.get_rust_string(lyrics);
    let cov = env_ref.get_byte_vec(cover_bytes);

    match crate::tagger::rewrite_tags_streaming(
        Path::new(&src),
        Path::new(&dst),
        &fname,
        &t,
        &ar,
        &al,
        &lyr,
        cov.as_deref(),
    ) {
        Ok(true) => 1,
        Ok(false) => 0,
        Err(_) => -1,
    }
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeLoadSearchIndex(
    env: *mut JNIEnv,
    _cls: JClass,
    tsv_payload: JString,
) -> JInt {
    let env_ref = &mut *env;
    let tsv = env_ref.get_rust_string(tsv_payload);
    with_core(|core| core.index.load_tsv(&tsv) as JInt)
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeSearchTracks(
    env: *mut JNIEnv,
    _cls: JClass,
    query: JString,
    limit: JInt,
) -> JString {
    let env_ref = &mut *env;
    let q = env_ref.get_rust_string(query);
    let ids = with_core(|core| core.index.search_ids(&q, limit.max(1) as usize));
    env_ref.new_string_utf(&ids)
}

#[no_mangle]
pub unsafe extern "C" fn Java_com_sonora_rust_RustCore_nativeGetTelemetryJson(
    env: *mut JNIEnv,
    _cls: JClass,
) -> JString {
    let env_ref = &mut *env;
    let json = with_core(|core| core.telemetry_json("android-jni"));
    env_ref.new_string_utf(&json)
}
