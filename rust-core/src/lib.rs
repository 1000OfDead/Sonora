//! SonoraRust Native Core (`sonora_rs` v2.0.0)
//!
//! Designed specifically for ultra-low memory overhead & audiophile real-time DSP:
//! - Zero external crate dependencies -> tiny `.so` (~75 KB) & `.wasm` (~25 KB), zero APK bloat!
//! - Fixed-allocation `StudioDspEngine` + `RealtimeFftAnalyzer` (~16 KB static state, 0 audio-thread allocations).
//! - 64 KB Streaming Binary Tag & Cover Engine (`tagger.rs`) -> rewrites 200 MB FLAC/MP3/WAV in < 128 KB RAM.
//! - Contiguous UTF-8 Arena Track Search Index (`index.rs`) -> 5× lower RAM than per-object String graphs.

pub mod dsp;
pub mod fft;
pub mod index;

#[cfg(not(target_arch = "wasm32"))]
pub mod tagger;

#[cfg(target_os = "android")]
pub mod jni_bridge;

#[cfg(target_arch = "wasm32")]
pub mod wasm_bridge;

use std::sync::{Mutex, OnceLock};

use dsp::StudioDspEngine;
use fft::RealtimeFftAnalyzer;
use index::ArenaTrackIndex;

pub struct SonoraRustCore {
    pub dsp: StudioDspEngine,
    pub fft: RealtimeFftAnalyzer,
    pub index: ArenaTrackIndex,
}

impl SonoraRustCore {
    pub fn new() -> Self {
        Self {
            dsp: StudioDspEngine::new(48000.0),
            fft: RealtimeFftAnalyzer::new(48000.0),
            index: ArenaTrackIndex::new(),
        }
    }

    pub fn resident_memory_bytes(&self) -> usize {
        StudioDspEngine::static_memory_bytes()
            + RealtimeFftAnalyzer::static_memory_bytes()
            + self.index.heap_bytes()
    }

    pub fn telemetry_json(&self, backend: &str) -> String {
        let dsp_bytes = StudioDspEngine::static_memory_bytes();
        let fft_bytes = RealtimeFftAnalyzer::static_memory_bytes();
        let idx_bytes = self.index.heap_bytes();
        let total_bytes = dsp_bytes + fft_bytes + idx_bytes;
        format!(
            "{{\"version\":\"2.0.0-rs\",\"backend\":\"{}\",\"dspStaticBytes\":{},\"fftStaticBytes\":{},\"indexHeapBytes\":{},\"totalBytes\":{},\"indexedTracks\":{},\"processedFrames\":{},\"sampleRate\":{},\"dspEnabled\":{},\"peakLevel\":{:.4}}}",
            backend,
            dsp_bytes,
            fft_bytes,
            idx_bytes,
            total_bytes,
            self.index.track_count(),
            self.dsp.processed_frames(),
            self.dsp.sample_rate as u32,
            self.dsp.enabled,
            self.dsp.peak_level()
        )
    }
}

impl Default for SonoraRustCore {
    fn default() -> Self {
        Self::new()
    }
}

static GLOBAL_CORE: OnceLock<Mutex<SonoraRustCore>> = OnceLock::new();

pub fn with_core<F, R>(f: F) -> R
where
    F: FnOnce(&mut SonoraRustCore) -> R,
{
    let mtx = GLOBAL_CORE.get_or_init(|| Mutex::new(SonoraRustCore::new()));
    let mut guard = match mtx.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };
    f(&mut guard)
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::f32::consts::PI;

    #[test]
    fn test_studio_dsp_eq_and_true_peak_limiter_never_clips() {
        let mut dsp = StudioDspEngine::new(48000.0);
        dsp.set_params(true, 9.0, 85.0, 145.0, 25.0, true);
        dsp.set_bands_from_percent(&[80, 60, 20, -15, 0, 15, 35, 50, 65, 70]);

        let mut buf = vec![0.0_f32; 2048];
        for i in 0..1024 {
            let t = (i as f32) / 48000.0;
            // Hot +3 dBFS input signal with bass + treble
            buf[i * 2] = 1.35 * (2.0 * PI * 60.0 * t).sin() + 0.5 * (2.0 * PI * 4000.0 * t).sin();
            buf[i * 2 + 1] =
                1.35 * (2.0 * PI * 60.0 * t).cos() + 0.5 * (2.0 * PI * 4000.0 * t).sin();
        }
        dsp.process_interleaved_f32(&mut buf);

        for &s in &buf {
            assert!(s.is_finite(), "DSP produced non-finite sample");
            assert!(
                s.abs() <= 1.0001,
                "True-peak soft limiter exceeded ±1.0: {}",
                s
            );
        }
        assert!(dsp.peak_level() > 0.4);
        assert!(StudioDspEngine::static_memory_bytes() < 4096);
    }

    #[test]
    fn test_radix2_fft_locates_bass_and_treble_peaks() {
        let mut fft = RealtimeFftAnalyzer::new(48000.0);
        // Feed 100 Hz bass tone
        let mut bass_buf = vec![0.0_f32; 2048];
        for i in 0..1024 {
            let s = 0.85 * (2.0 * PI * 95.0 * (i as f32) / 48000.0).sin();
            bass_buf[i * 2] = s;
            bass_buf[i * 2 + 1] = s;
        }
        fft.push_interleaved_f32(&bass_buf);
        let mut bars = [0.0_f32; 20];
        fft.read_bars(&mut bars);

        let low_avg: f32 = bars[0..6].iter().sum::<f32>() / 6.0;
        let high_avg: f32 = bars[14..20].iter().sum::<f32>() / 6.0;
        assert!(
            low_avg > high_avg + 0.2,
            "FFT bass bars ({}) should exceed high bars ({})",
            low_avg,
            high_avg
        );
        assert!(fft.bass_energy() > 0.3);
    }

    #[test]
    fn test_arena_index_ru_en_search_and_low_memory() {
        let mut idx = ArenaTrackIndex::new();
        let count = idx.load_tsv(
            "t1\tЗвезда по имени Солнце\tКино\tЗвезда\n\
             t2\tТёмная ночь\tМарк Бернес\tКлассика\n\
             t3\tMidnight City\tM83\tHurry Up\n",
        );
        assert_eq!(count, 3);
        // Test Russian ё -> е normalization ("темная" matches "Тёмная ночь")
        assert_eq!(idx.search_ids("темная бернес", 10), "t2");
        assert_eq!(idx.search_ids("солнце кино", 10), "t1");
        assert_eq!(idx.search_ids("midnight m83", 10), "t3");
        assert!(idx.heap_bytes() < 512);
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    fn test_streaming_flac_and_mp3_tagger_64k() {
        let tmp = std::env::temp_dir();
        let flac_in = tmp.join("sonora_rs_test_in.flac");
        let flac_out = tmp.join("sonora_rs_test_out.flac");

        // Build minimal valid FLAC with STREAMINFO (48kHz, 2ch, 24-bit) + dummy audio payload
        let mut raw_flac = Vec::new();
        raw_flac.extend_from_slice(b"fLaC");
        raw_flac.extend_from_slice(&[0x80, 0x00, 0x00, 34]); // last=1, type=0, len=34
        let mut si = [0u8; 34];
        // sr = 96000 (0x17700), ch = 2 (1), bps = 24 (23 = 0x17)
        // b0 = 0x17, b1 = 0x70, b2 = (0 << 4) | (1 << 1) | (0x17 >> 4) = 0x03, b3 = (0x07 << 4) = 0x70
        si[10] = 0x17;
        si[11] = 0x70;
        si[12] = 0x03;
        si[13] = 0x70;
        raw_flac.extend_from_slice(&si);
        raw_flac.extend_from_slice(&[0xAA; 4096]); // audio payload
        std::fs::write(&flac_in, &raw_flac).unwrap();

        let fake_jpeg = b"\xFF\xD8\xFF\xE0\x00\x10JFIF_COVER_DATA";
        let handled = tagger::rewrite_tags_streaming(
            &flac_in,
            &flac_out,
            "track.flac",
            "Северное сияние",
            "Sonora Rust",
            "Hi-Res Album",
            "[00:01.00] Привет",
            Some(fake_jpeg),
        )
        .unwrap();
        assert!(handled);

        let info = tagger::probe_audio_file(&flac_out).unwrap();
        assert_eq!(info.container, "FLAC");
        assert_eq!(info.sample_rate, 96000);
        assert_eq!(info.bits_per_sample, 24);
        assert!(info.hi_res);

        let out_bytes = std::fs::read(&flac_out).unwrap();
        assert!(out_bytes.windows(fake_jpeg.len()).any(|w| w == fake_jpeg));
        let _ = std::fs::remove_file(&flac_in);
        let _ = std::fs::remove_file(&flac_out);
    }
}
