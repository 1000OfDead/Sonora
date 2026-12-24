//! Lock-free, zero-allocation 1024-point Radix-2 Cooley-Tukey FFT & Psychoacoustic Spectrum Analyzer.
//!
//! Computes 32 logarithmic visualizer bands (`28 Hz` .. `18 kHz`) + live sub-bass beat pulse
//! directly from decoded PCM audio without requiring Android `RECORD_AUDIO` permission.

use core::f32::consts::PI;

pub const FFT_SIZE: usize = 1024;
pub const SPECTRUM_BANDS: usize = 32;

pub struct RealtimeFftAnalyzer {
    ring: [f32; FFT_SIZE],
    ring_pos: usize,
    hann: [f32; FFT_SIZE],
    re: [f32; FFT_SIZE],
    im: [f32; FFT_SIZE],
    smoothed_bars: [f32; SPECTRUM_BANDS],
    bass_energy: f32,
    samples_since_compute: usize,
    sample_rate: f32,
}

impl RealtimeFftAnalyzer {
    pub fn new(sample_rate: f32) -> Self {
        let mut hann = [0.0_f32; FFT_SIZE];
        let denom = (FFT_SIZE - 1) as f32;
        for (i, w) in hann.iter_mut().enumerate() {
            *w = 0.5 * (1.0 - (2.0 * PI * (i as f32) / denom).cos());
        }
        Self {
            ring: [0.0; FFT_SIZE],
            ring_pos: 0,
            hann,
            re: [0.0; FFT_SIZE],
            im: [0.0; FFT_SIZE],
            smoothed_bars: [0.08; SPECTRUM_BANDS],
            bass_energy: 0.0,
            samples_since_compute: 0,
            sample_rate: sample_rate.clamp(8000.0, 192000.0),
        }
    }

    pub const fn static_memory_bytes() -> usize {
        core::mem::size_of::<Self>()
    }

    pub fn set_sample_rate(&mut self, sr: f32) {
        self.sample_rate = sr.clamp(8000.0, 192000.0);
    }

    pub fn push_interleaved_f32(&mut self, samples: &[f32]) {
        for pair in samples.chunks_exact(2) {
            let mono = 0.5 * (pair[0] + pair[1]);
            self.ring[self.ring_pos] = mono;
            self.ring_pos = (self.ring_pos + 1) & (FFT_SIZE - 1);
            self.samples_since_compute += 1;
        }
        if self.samples_since_compute >= 512 {
            self.samples_since_compute = 0;
            self.compute_spectrum();
        }
    }

    pub fn push_interleaved_i16(&mut self, pcm: &[i16], channels: usize) {
        const INV_I16: f32 = 1.0 / 32768.0;
        if channels >= 2 {
            for pair in pcm.chunks_exact(2) {
                let mono = ((pair[0] as i32 + pair[1] as i32) as f32) * (0.5 * INV_I16);
                self.ring[self.ring_pos] = mono;
                self.ring_pos = (self.ring_pos + 1) & (FFT_SIZE - 1);
                self.samples_since_compute += 1;
            }
        } else {
            for &s in pcm {
                self.ring[self.ring_pos] = (s as f32) * INV_I16;
                self.ring_pos = (self.ring_pos + 1) & (FFT_SIZE - 1);
                self.samples_since_compute += 1;
            }
        }
        if self.samples_since_compute >= 512 {
            self.samples_since_compute = 0;
            self.compute_spectrum();
        }
    }

    pub fn decay_when_paused(&mut self) {
        for b in &mut self.smoothed_bars {
            *b = (*b * 0.82).max(0.08);
        }
        self.bass_energy *= 0.80;
    }

    pub fn compute_spectrum(&mut self) {
        // 1. Unwrap ring buffer with Hann window
        for i in 0..FFT_SIZE {
            let idx = (self.ring_pos + i) & (FFT_SIZE - 1);
            self.re[i] = self.ring[idx] * self.hann[i];
            self.im[i] = 0.0;
        }

        // 2. Bit-reversal permutation in-place
        let mut j = 0usize;
        for i in 1..FFT_SIZE {
            let mut bit = FFT_SIZE >> 1;
            while (j & bit) != 0 {
                j ^= bit;
                bit >>= 1;
            }
            j ^= bit;
            if i < j {
                self.re.swap(i, j);
                self.im.swap(i, j);
            }
        }

        // 3. Iterative Radix-2 Cooley-Tukey butterflies
        let mut len = 2usize;
        while len <= FFT_SIZE {
            let half = len >> 1;
            let ang = -2.0 * PI / (len as f32);
            let (wlen_sin, wlen_cos) = ang.sin_cos();
            let mut start = 0usize;
            while start < FFT_SIZE {
                let mut w_re = 1.0_f32;
                let mut w_im = 0.0_f32;
                for k in 0..half {
                    let u_idx = start + k;
                    let v_idx = u_idx + half;
                    let vr = self.re[v_idx] * w_re - self.im[v_idx] * w_im;
                    let vi = self.re[v_idx] * w_im + self.im[v_idx] * w_re;

                    let ur = self.re[u_idx];
                    let ui = self.im[u_idx];

                    self.re[u_idx] = ur + vr;
                    self.im[u_idx] = ui + vi;
                    self.re[v_idx] = ur - vr;
                    self.im[v_idx] = ui - vi;

                    let next_w_re = w_re * wlen_cos - w_im * wlen_sin;
                    w_im = w_re * wlen_sin + w_im * wlen_cos;
                    w_re = next_w_re;
                }
                start += len;
            }
            len <<= 1;
        }

        // 4. Map positive FFT bins (1 .. FFT_SIZE/2) onto 32 logarithmic musical bands
        let half_bins = FFT_SIZE / 2;
        let min_f = 28.0_f32;
        let max_f = (self.sample_rate * 0.44).clamp(4000.0, 18500.0);
        let log_ratio = (max_f / min_f).ln();
        let bin_hz = self.sample_rate / (FFT_SIZE as f32);
        let norm_scale = 2.0 / (FFT_SIZE as f32);

        let mut bass_accum = 0.0_f32;

        for band in 0..SPECTRUM_BANDS {
            let t0 = (band as f32) / (SPECTRUM_BANDS as f32);
            let t1 = ((band + 1) as f32) / (SPECTRUM_BANDS as f32);
            let f_lo = min_f * (log_ratio * t0).exp();
            let f_hi = min_f * (log_ratio * t1).exp();

            let b0 = ((f_lo / bin_hz).floor() as usize).clamp(1, half_bins - 1);
            let b1 = ((f_hi / bin_hz).ceil() as usize).clamp(b0, half_bins - 1);

            let mut peak_mag = 0.0_f32;
            for bin in b0..=b1 {
                let mag = (self.re[bin] * self.re[bin] + self.im[bin] * self.im[bin]).sqrt()
                    * norm_scale;
                if mag > peak_mag {
                    peak_mag = mag;
                }
            }

            // Gentle pink-noise tilt (+3 dB/octave) so highs match bass visually, then dB mapping
            let tilt = 1.0 + (band as f32) * 0.085;
            let lifted = (peak_mag * tilt).max(1.0e-6);
            let db = 20.0 * lifted.log10(); // typically -65 dB .. 0 dB
            let normalized = ((db + 52.0) / 48.0).clamp(0.08, 1.0);

            // Fast attack, smooth musical release
            let prev = self.smoothed_bars[band];
            let smoothed = if normalized > prev {
                prev * 0.32 + normalized * 0.68
            } else {
                prev * 0.76 + normalized * 0.24
            };
            self.smoothed_bars[band] = smoothed;

            if band < 5 {
                bass_accum += smoothed;
            }
        }

        let instant_bass = (bass_accum / 5.0).clamp(0.0, 1.0);
        self.bass_energy = if instant_bass > self.bass_energy {
            self.bass_energy * 0.35 + instant_bass * 0.65
        } else {
            self.bass_energy * 0.80 + instant_bass * 0.20
        };
    }

    /// Resamples the 32 internal bands into `out` (e.g., 20 UI bars or 32 bars).
    pub fn read_bars(&self, out: &mut [f32]) {
        if out.is_empty() {
            return;
        }
        let n = out.len();
        for (i, slot) in out.iter_mut().enumerate() {
            let pos = (i as f32) * ((SPECTRUM_BANDS - 1) as f32) / ((n.max(2) - 1) as f32);
            let idx0 = (pos.floor() as usize).min(SPECTRUM_BANDS - 1);
            let idx1 = (idx0 + 1).min(SPECTRUM_BANDS - 1);
            let frac = pos - (idx0 as f32);
            *slot = self.smoothed_bars[idx0] * (1.0 - frac) + self.smoothed_bars[idx1] * frac;
        }
    }

    pub fn bass_energy(&self) -> f32 {
        self.bass_energy
    }
}
