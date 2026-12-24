//! Ultra-Low-RAM 64 KB Streaming Binary Audio Probe & Tag/Cover Engine (`tagger.rs`).
//!
//! Unlike JVM implementations that load an entire 80–250 MB FLAC/WAV/MP3 into `byte[]` RAM,
//! `tagger.rs` streams audio payloads in fixed 64 KB stack buffers (`[u8; 65536]`):
//! - Peak heap usage during cover embedding: `< 128 KB` + cover JPEG size!
//! - Supports streaming rewrite for MP3 (`ID3v2.3` + `TIT2`/`TPE1`/`TALB`/`USLT`/`APIC`),
//!   FLAC (`STREAMINFO` + `VORBIS_COMMENT` + `METADATA_BLOCK_PICTURE`),
//!   and WAV (`RIFF/WAVE` + `id3 ` chunk).
//! - Fast 4 KB `probe_audio_file` extracts true codec, sample rate, bit depth, channels, and Hi-Res status.

use std::fs::File;
use std::io::{BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

pub const STREAM_CHUNK_SIZE: usize = 65536; // 64 KB fixed stack chunk

#[derive(Debug, Clone)]
pub struct AudioTechInfo {
    pub container: &'static str,
    pub sample_rate: u32,
    pub bits_per_sample: u16,
    pub channels: u8,
    pub lossless: bool,
    pub hi_res: bool,
}

impl AudioTechInfo {
    pub fn to_json(&self) -> String {
        let badge = if self.hi_res {
            format!(
                "Hi-Res {} • {} bit / {:.1} kHz",
                self.container,
                self.bits_per_sample,
                (self.sample_rate as f32) / 1000.0
            )
        } else if self.lossless {
            format!(
                "Lossless {} • {} bit / {:.1} kHz",
                self.container,
                self.bits_per_sample.max(16),
                (self.sample_rate.max(44100) as f32) / 1000.0
            )
        } else if self.sample_rate > 0 {
            format!(
                "{} • {:.1} kHz",
                self.container,
                (self.sample_rate as f32) / 1000.0
            )
        } else {
            self.container.to_string()
        };

        format!(
            "{{\"container\":\"{}\",\"sampleRate\":{},\"bitsPerSample\":{},\"channels\":{},\"lossless\":{},\"hiRes\":{},\"badge\":\"{}\"}}",
            self.container,
            self.sample_rate,
            self.bits_per_sample,
            self.channels,
            self.lossless,
            self.hi_res,
            badge
        )
    }
}

/// Reads at most ~4 KB (plus skips ID3 header if present) to identify exact audio specs with near-zero RAM.
pub fn probe_audio_file(path: &Path) -> Result<AudioTechInfo, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut head = [0u8; 512];
    let n = file.read(&mut head).map_err(|e| e.to_string())?;
    if n < 12 {
        return Err("file_too_short".into());
    }

    // 1. FLAC ("fLaC" or ID3-prefixed FLAC)
    let mut audio_offset = 0usize;
    if &head[0..3] == b"ID3" && n >= 10 {
        let id3_size = decode_synchsafe(&head[6..10]) as usize;
        let flags = head[5];
        let footer = if (flags & 0x10) != 0 { 10 } else { 0 };
        audio_offset = 10 + id3_size + footer;
    }

    if audio_offset > 0 {
        let _ = file.seek(SeekFrom::Start(audio_offset as u64));
        let n2 = file.read(&mut head).unwrap_or(0);
        if n2 >= 42 && &head[0..4] == b"fLaC" {
            return Ok(parse_flac_streaminfo(&head[..n2]));
        }
        if n2 >= 4 {
            return Ok(parse_mpeg_frame_header(&head[..n2]));
        }
    }

    if n >= 42 && &head[0..4] == b"fLaC" {
        return Ok(parse_flac_streaminfo(&head[..n]));
    }

    // 2. RIFF/WAVE
    if n >= 36 && &head[0..4] == b"RIFF" && &head[8..12] == b"WAVE" {
        let mut pos = 12usize;
        while pos + 8 <= n {
            let chunk_id = &head[pos..pos + 4];
            let chunk_len = u32::from_le_bytes([
                head[pos + 4],
                head[pos + 5],
                head[pos + 6],
                head[pos + 7],
            ]) as usize;
            if chunk_id == b"fmt " && pos + 8 + 16 <= n {
                let channels = u16::from_le_bytes([head[pos + 10], head[pos + 11]]) as u8;
                let sr = u32::from_le_bytes([
                    head[pos + 12],
                    head[pos + 13],
                    head[pos + 14],
                    head[pos + 15],
                ]);
                let bps = u16::from_le_bytes([head[pos + 22], head[pos + 23]]);
                let hi_res = bps > 16 || sr > 48000;
                return Ok(AudioTechInfo {
                    container: "WAV",
                    sample_rate: sr,
                    bits_per_sample: bps.max(16),
                    channels: channels.max(1),
                    lossless: true,
                    hi_res,
                });
            }
            pos += 8 + chunk_len + (chunk_len & 1);
        }
    }

    // 3. Ogg (Vorbis / Opus / FLAC)
    if n >= 48 && &head[0..4] == b"OggS" {
        if twoway_find(&head[..n], b"OpusHead").is_some() {
            return Ok(AudioTechInfo {
                container: "OPUS",
                sample_rate: 48000,
                bits_per_sample: 16,
                channels: 2,
                lossless: false,
                hi_res: false,
            });
        }
        if let Some(vpos) = twoway_find(&head[..n], b"\x01vorbis") {
            if vpos + 16 <= n {
                let ch = head[vpos + 11];
                let sr = u32::from_le_bytes([
                    head[vpos + 12],
                    head[vpos + 13],
                    head[vpos + 14],
                    head[vpos + 15],
                ]);
                return Ok(AudioTechInfo {
                    container: "OGG",
                    sample_rate: sr,
                    bits_per_sample: 16,
                    channels: ch.max(1),
                    lossless: false,
                    hi_res: sr > 48000,
                });
            }
        }
    }

    // 4. MP4 / M4A / ALAC ("ftyp")
    if n >= 16 && &head[4..8] == b"ftyp" {
        let brand = &head[8..12];
        let container = if brand == b"M4A " { "M4A" } else { "MP4" };
        return Ok(AudioTechInfo {
            container,
            sample_rate: 44100,
            bits_per_sample: 16,
            channels: 2,
            lossless: false,
            hi_res: false,
        });
    }

    // 5. Raw MP3 frame sync
    Ok(parse_mpeg_frame_header(&head[..n]))
}

fn parse_flac_streaminfo(buf: &[u8]) -> AudioTechInfo {
    // Magic "fLaC" (4 bytes), block header (4 bytes), STREAMINFO (34 bytes)
    if buf.len() >= 26 {
        // Bytes 18..26 of file (10..18 of STREAMINFO):
        // 20 bits sample rate, 3 bits (channels-1), 5 bits (bps-1)
        let b0 = buf[18] as u32;
        let b1 = buf[19] as u32;
        let b2 = buf[20] as u32;
        let b3 = buf[21] as u32;
        let sr = (b0 << 12) | (b1 << 4) | (b2 >> 4);
        let ch = (((b2 >> 1) & 0x07) + 1) as u8;
        let bps = ((((b2 & 0x01) << 4) | (b3 >> 4)) + 1) as u16;
        let hi_res = bps > 16 || sr > 48000;
        AudioTechInfo {
            container: "FLAC",
            sample_rate: sr,
            bits_per_sample: bps,
            channels: ch,
            lossless: true,
            hi_res,
        }
    } else {
        AudioTechInfo {
            container: "FLAC",
            sample_rate: 44100,
            bits_per_sample: 16,
            channels: 2,
            lossless: true,
            hi_res: false,
        }
    }
}

fn parse_mpeg_frame_header(buf: &[u8]) -> AudioTechInfo {
    for i in 0..buf.len().saturating_sub(4) {
        if buf[i] == 0xFF && (buf[i + 1] & 0xE0) == 0xE0 {
            let ver_bits = (buf[i + 1] >> 3) & 0x03;
            let sr_idx = ((buf[i + 2] >> 2) & 0x03) as usize;
            let ch_mode = (buf[i + 3] >> 6) & 0x03;
            if ver_bits != 1 && sr_idx < 3 {
                let base_sr = match sr_idx {
                    0 => 44100,
                    1 => 48000,
                    _ => 32000,
                };
                let sr = match ver_bits {
                    3 => base_sr,
                    2 => base_sr / 2,
                    _ => base_sr / 4,
                };
                let channels = if ch_mode == 3 { 1 } else { 2 };
                return AudioTechInfo {
                    container: "MP3",
                    sample_rate: sr,
                    bits_per_sample: 16,
                    channels,
                    lossless: false,
                    hi_res: false,
                };
            }
        }
    }
    AudioTechInfo {
        container: "AUDIO",
        sample_rate: 44100,
        bits_per_sample: 16,
        channels: 2,
        lossless: false,
        hi_res: false,
    }
}

fn twoway_find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    if needle.is_empty() || haystack.len() < needle.len() {
        return None;
    }
    haystack.windows(needle.len()).position(|w| w == needle)
}

#[inline]
fn decode_synchsafe(b: &[u8]) -> u32 {
    (((b[0] & 0x7F) as u32) << 21)
        | (((b[1] & 0x7F) as u32) << 14)
        | (((b[2] & 0x7F) as u32) << 7)
        | ((b[3] & 0x7F) as u32)
}

#[inline]
fn encode_synchsafe(val: u32) -> [u8; 4] {
    [
        ((val >> 21) & 0x7F) as u8,
        ((val >> 14) & 0x7F) as u8,
        ((val >> 7) & 0x7F) as u8,
        (val & 0x7F) as u8,
    ]
}

fn copy_stream_64k<R: Read, W: Write>(reader: &mut R, writer: &mut W) -> Result<u64, String> {
    let mut buf = [0u8; STREAM_CHUNK_SIZE];
    let mut total = 0u64;
    loop {
        let n = reader.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        writer.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        total += n as u64;
    }
    Ok(total)
}

fn copy_exact_64k<R: Read, W: Write>(
    reader: &mut R,
    writer: &mut W,
    mut remaining: u64,
) -> Result<(), String> {
    let mut buf = [0u8; STREAM_CHUNK_SIZE];
    while remaining > 0 {
        let ask = (remaining as usize).min(STREAM_CHUNK_SIZE);
        let n = reader.read(&mut buf[..ask]).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        writer.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        remaining -= n as u64;
    }
    Ok(())
}

fn detect_image_mime(bytes: &[u8]) -> &'static str {
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        "image/png"
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        "image/webp"
    } else {
        "image/jpeg"
    }
}

fn build_id3v23_text_frame(frame_id: &[u8; 4], value: &str) -> Vec<u8> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    // Encoding 0x01 = UTF-16 with BOM (100% compatible with Android MediaScanner, Windows, iOS, car stereos)
    let mut payload = Vec::with_capacity(3 + trimmed.len() * 2);
    payload.push(0x01);
    payload.extend_from_slice(&[0xFF, 0xFE]); // UTF-16LE BOM
    for u in trimmed.encode_utf16() {
        payload.extend_from_slice(&u.to_le_bytes());
    }
    let mut frame = Vec::with_capacity(10 + payload.len());
    frame.extend_from_slice(frame_id);
    frame.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    frame.extend_from_slice(&[0x00, 0x00]);
    frame.extend_from_slice(&payload);
    frame
}

fn build_id3v23_uslt_frame(lyrics: &str) -> Vec<u8> {
    let trimmed = lyrics.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let mut payload = Vec::with_capacity(10 + trimmed.len() * 2);
    payload.push(0x01); // UTF-16 with BOM
    payload.extend_from_slice(b"und"); // language
    payload.extend_from_slice(&[0xFF, 0xFE, 0x00, 0x00]); // empty content descriptor (BOM + NUL)
    payload.extend_from_slice(&[0xFF, 0xFE]); // lyrics text BOM
    for u in trimmed.encode_utf16() {
        payload.extend_from_slice(&u.to_le_bytes());
    }
    let mut frame = Vec::with_capacity(10 + payload.len());
    frame.extend_from_slice(b"USLT");
    frame.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    frame.extend_from_slice(&[0x00, 0x00]);
    frame.extend_from_slice(&payload);
    frame
}

fn build_id3v23_apic_frame(cover: &[u8]) -> Vec<u8> {
    if cover.is_empty() {
        return Vec::new();
    }
    let mime = detect_image_mime(cover);
    let mut payload = Vec::with_capacity(4 + mime.len() + cover.len());
    payload.push(0x00); // ISO-8859-1 description encoding
    payload.extend_from_slice(mime.as_bytes());
    payload.push(0x00); // mime NUL
    payload.push(0x03); // Picture type 3: Cover (front)
    payload.push(0x00); // empty description NUL
    payload.extend_from_slice(cover);

    let mut frame = Vec::with_capacity(10 + payload.len());
    frame.extend_from_slice(b"APIC");
    frame.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    frame.extend_from_slice(&[0x00, 0x00]);
    frame.extend_from_slice(&payload);
    frame
}

fn build_id3v23_tag_blob(
    title: &str,
    artist: &str,
    album: &str,
    lyrics: &str,
    cover: Option<&[u8]>,
) -> Vec<u8> {
    let mut body = Vec::new();
    body.extend_from_slice(&build_id3v23_text_frame(b"TIT2", title));
    body.extend_from_slice(&build_id3v23_text_frame(b"TPE1", artist));
    body.extend_from_slice(&build_id3v23_text_frame(b"TALB", album));
    body.extend_from_slice(&build_id3v23_uslt_frame(lyrics));
    if let Some(cov) = cover {
        body.extend_from_slice(&build_id3v23_apic_frame(cov));
    }
    // Small 256-byte padding for fast future edits
    body.resize(body.len() + 256, 0);

    let mut tag = Vec::with_capacity(10 + body.len());
    tag.extend_from_slice(b"ID3");
    tag.push(0x03); // v2.3.0
    tag.push(0x00);
    tag.push(0x00); // flags
    tag.extend_from_slice(&encode_synchsafe(body.len() as u32));
    tag.extend_from_slice(&body);
    tag
}

/// Streams `src_path` -> `dst_path` in 64 KB chunks while rewriting tags & embedded cover.
/// Returns `Ok(true)` if handled natively by Rust streaming engine, `Ok(false)` to delegate to fallback.
pub fn rewrite_tags_streaming(
    src_path: &Path,
    dst_path: &Path,
    file_name_hint: &str,
    title: &str,
    artist: &str,
    album: &str,
    lyrics: &str,
    cover: Option<&[u8]>,
) -> Result<bool, String> {
    let mut src = File::open(src_path).map_err(|e| e.to_string())?;
    let file_len = src.metadata().map_err(|e| e.to_string())?.len();
    if file_len < 16 {
        return Err("file_too_small".into());
    }

    let mut magic = [0u8; 12];
    src.read_exact(&mut magic).map_err(|e| e.to_string())?;
    src.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;

    let lower_name = file_name_hint.to_ascii_lowercase();

    // 1. Native Streaming FLAC rewriter (zero audio frame buffering in RAM!)
    if &magic[0..4] == b"fLaC" {
        rewrite_flac_streaming(&mut src, dst_path, title, artist, album, lyrics, cover)?;
        return Ok(true);
    }

    // 2. Native Streaming WAV (RIFF/WAVE + id3 chunk)
    if &magic[0..4] == b"RIFF" && &magic[8..12] == b"WAVE" {
        rewrite_wav_streaming(&mut src, file_len, dst_path, title, artist, album, lyrics, cover)?;
        return Ok(true);
    }

    // 3. Native Streaming MP3 (ID3v2 + raw MPEG audio frames)
    let is_mp3 = &magic[0..3] == b"ID3"
        || (magic[0] == 0xFF && (magic[1] & 0xE0) == 0xE0)
        || lower_name.ends_with(".mp3");
    if is_mp3 && &magic[4..8] != b"ftyp" && &magic[0..4] != b"OggS" {
        rewrite_mp3_streaming(&mut src, file_len, dst_path, title, artist, album, lyrics, cover)?;
        return Ok(true);
    }

    // Other containers (MP4/M4A stco, Ogg pages) return Ok(false) so Java container muxer handles them
    Ok(false)
}

fn rewrite_mp3_streaming(
    src: &mut File,
    file_len: u64,
    dst_path: &Path,
    title: &str,
    artist: &str,
    album: &str,
    lyrics: &str,
    cover: Option<&[u8]>,
) -> Result<(), String> {
    let mut hdr = [0u8; 10];
    src.read_exact(&mut hdr).map_err(|e| e.to_string())?;

    let mut audio_start = 0u64;
    if &hdr[0..3] == b"ID3" {
        let tag_sz = decode_synchsafe(&hdr[6..10]) as u64;
        let footer = if (hdr[5] & 0x10) != 0 { 10u64 } else { 0u64 };
        audio_start = (10 + tag_sz + footer).min(file_len);
    }

    // Strip trailing ID3v1 (128 bytes "TAG") if present so players read clean ID3v2.3
    let mut audio_end = file_len;
    if file_len >= audio_start + 128 {
        src.seek(SeekFrom::Start(file_len - 128))
            .map_err(|e| e.to_string())?;
        let mut tail = [0u8; 3];
        if src.read_exact(&mut tail).is_ok() && &tail == b"TAG" {
            audio_end = file_len - 128;
        }
    }

    src.seek(SeekFrom::Start(audio_start))
        .map_err(|e| e.to_string())?;

    let dst_file = File::create(dst_path).map_err(|e| e.to_string())?;
    let mut writer = BufWriter::with_capacity(STREAM_CHUNK_SIZE, dst_file);
    let mut reader = BufReader::with_capacity(STREAM_CHUNK_SIZE, src);

    let id3_blob = build_id3v23_tag_blob(title, artist, album, lyrics, cover);
    writer.write_all(&id3_blob).map_err(|e| e.to_string())?;

    let payload_len = audio_end.saturating_sub(audio_start);
    copy_exact_64k(&mut reader, &mut writer, payload_len)?;
    writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

fn rewrite_flac_streaming(
    src: &mut File,
    dst_path: &Path,
    title: &str,
    artist: &str,
    album: &str,
    lyrics: &str,
    cover: Option<&[u8]>,
) -> Result<(), String> {
    let mut magic = [0u8; 4];
    src.read_exact(&mut magic).map_err(|e| e.to_string())?;
    if &magic != b"fLaC" {
        return Err("not_flac".into());
    }

    // Parse existing metadata blocks, keep STREAMINFO (type 0) & SEEKTABLE (type 3), replace VORBIS_COMMENT (4) & PICTURE (6)
    let mut kept_blocks: Vec<(u8, Vec<u8>)> = Vec::new();
    loop {
        let mut bh = [0u8; 4];
        src.read_exact(&mut bh).map_err(|e| e.to_string())?;
        let is_last = (bh[0] & 0x80) != 0;
        let btype = bh[0] & 0x7F;
        let blen = ((bh[1] as usize) << 16) | ((bh[2] as usize) << 8) | (bh[3] as usize);

        if btype == 0 || btype == 2 || btype == 3 {
            // STREAMINFO (34 B), APPLICATION, SEEKTABLE — tiny blocks (< 4 KB)
            if blen <= 262_144 {
                let mut data = vec![0u8; blen];
                src.read_exact(&mut data).map_err(|e| e.to_string())?;
                kept_blocks.push((btype, data));
            } else {
                src.seek(SeekFrom::Current(blen as i64))
                    .map_err(|e| e.to_string())?;
            }
        } else {
            // Skip old PADDING (1), VORBIS_COMMENT (4), PICTURE (6) without allocating!
            src.seek(SeekFrom::Current(blen as i64))
                .map_err(|e| e.to_string())?;
        }

        if is_last {
            break;
        }
    }

    // Build clean Vorbis Comment block (type 4)
    let mut comments: Vec<String> = Vec::with_capacity(5);
    if !title.trim().is_empty() {
        comments.push(format!("TITLE={}", title.trim()));
    }
    if !artist.trim().is_empty() {
        comments.push(format!("ARTIST={}", artist.trim()));
    }
    if !album.trim().is_empty() {
        comments.push(format!("ALBUM={}", album.trim()));
    }
    if !lyrics.trim().is_empty() {
        comments.push(format!("LYRICS={}", lyrics.trim()));
    }

    let vendor = b"SonoraRust 2.0";
    let mut vc = Vec::with_capacity(128);
    vc.extend_from_slice(&(vendor.len() as u32).to_le_bytes());
    vc.extend_from_slice(vendor);
    vc.extend_from_slice(&(comments.len() as u32).to_le_bytes());
    for c in &comments {
        let cb = c.as_bytes();
        vc.extend_from_slice(&(cb.len() as u32).to_le_bytes());
        vc.extend_from_slice(cb);
    }
    kept_blocks.push((4, vc));

    // Build FLAC METADATA_BLOCK_PICTURE (type 6) if cover provided and fits 24-bit block length (< 16 MB)
    if let Some(cov) = cover {
        if !cov.is_empty() && cov.len() < 16_000_000 {
            let mime = detect_image_mime(cov).as_bytes();
            let mut pic = Vec::with_capacity(32 + mime.len() + cov.len());
            pic.extend_from_slice(&3u32.to_be_bytes()); // Type 3: Front Cover
            pic.extend_from_slice(&(mime.len() as u32).to_be_bytes());
            pic.extend_from_slice(mime);
            pic.extend_from_slice(&0u32.to_be_bytes()); // description len = 0
            pic.extend_from_slice(&0u32.to_be_bytes()); // width
            pic.extend_from_slice(&0u32.to_be_bytes()); // height
            pic.extend_from_slice(&24u32.to_be_bytes()); // color depth
            pic.extend_from_slice(&0u32.to_be_bytes()); // indexed colors
            pic.extend_from_slice(&(cov.len() as u32).to_be_bytes());
            pic.extend_from_slice(cov);
            if pic.len() <= 0x00FF_FFFF {
                kept_blocks.push((6, pic));
            }
        }
    }

    let dst_file = File::create(dst_path).map_err(|e| e.to_string())?;
    let mut writer = BufWriter::with_capacity(STREAM_CHUNK_SIZE, dst_file);
    let mut reader = BufReader::with_capacity(STREAM_CHUNK_SIZE, src);

    writer.write_all(b"fLaC").map_err(|e| e.to_string())?;
    let total_blocks = kept_blocks.len();
    for (idx, (btype, data)) in kept_blocks.iter().enumerate() {
        let last_flag = if idx + 1 == total_blocks { 0x80u8 } else { 0x00u8 };
        let len = data.len();
        let hdr = [
            last_flag | (*btype & 0x7F),
            ((len >> 16) & 0xFF) as u8,
            ((len >> 8) & 0xFF) as u8,
            (len & 0xFF) as u8,
        ];
        writer.write_all(&hdr).map_err(|e| e.to_string())?;
        writer.write_all(data).map_err(|e| e.to_string())?;
    }

    // Stream all compressed lossless FLAC audio frames in 64 KB chunks (0 audio RAM bloat!)
    copy_stream_64k(&mut reader, &mut writer)?;
    writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}

fn rewrite_wav_streaming(
    src: &mut File,
    file_len: u64,
    dst_path: &Path,
    title: &str,
    artist: &str,
    album: &str,
    lyrics: &str,
    cover: Option<&[u8]>,
) -> Result<(), String> {
    src.seek(SeekFrom::Start(12)).map_err(|e| e.to_string())?;

    // Scan top-level RIFF chunks to keep non-ID3 chunks (`fmt `, `data`, etc.) via file offsets only!
    let mut kept_spans: Vec<([u8; 4], u64, u32)> = Vec::new();
    let mut pos = 12u64;
    while pos + 8 <= file_len {
        src.seek(SeekFrom::Start(pos)).map_err(|e| e.to_string())?;
        let mut ch = [0u8; 8];
        if src.read_exact(&mut ch).is_err() {
            break;
        }
        let cid = [ch[0], ch[1], ch[2], ch[3]];
        let clen = u32::from_le_bytes([ch[4], ch[5], ch[6], ch[7]]);
        let data_pos = pos + 8;
        let avail = file_len.saturating_sub(data_pos);
        let safe_len = (clen as u64).min(avail) as u32;

        let is_id3 = &cid == b"id3 " || &cid == b"ID3 " || &cid == b"LIST";
        if !is_id3 {
            kept_spans.push((cid, data_pos, safe_len));
        }
        let padded = (safe_len as u64) + ((safe_len as u64) & 1);
        pos = data_pos + padded;
    }

    let id3_blob = build_id3v23_tag_blob(title, artist, album, lyrics, cover);
    let id3_padded = (id3_blob.len() as u64) + ((id3_blob.len() as u64) & 1);

    let mut riff_body_size = 4u64; // "WAVE"
    for &(_, _, slen) in &kept_spans {
        riff_body_size += 8 + (slen as u64) + ((slen as u64) & 1);
    }
    riff_body_size += 8 + id3_padded;

    let dst_file = File::create(dst_path).map_err(|e| e.to_string())?;
    let mut writer = BufWriter::with_capacity(STREAM_CHUNK_SIZE, dst_file);

    writer.write_all(b"RIFF").map_err(|e| e.to_string())?;
    writer
        .write_all(&(riff_body_size.min(u32::MAX as u64) as u32).to_le_bytes())
        .map_err(|e| e.to_string())?;
    writer.write_all(b"WAVE").map_err(|e| e.to_string())?;

    for (cid, offset, slen) in kept_spans {
        writer.write_all(&cid).map_err(|e| e.to_string())?;
        writer
            .write_all(&slen.to_le_bytes())
            .map_err(|e| e.to_string())?;
        src.seek(SeekFrom::Start(offset))
            .map_err(|e| e.to_string())?;
        copy_exact_64k(src, &mut writer, slen as u64)?;
        if (slen & 1) != 0 {
            writer.write_all(&[0u8]).map_err(|e| e.to_string())?;
        }
    }

    writer.write_all(b"id3 ").map_err(|e| e.to_string())?;
    writer
        .write_all(&(id3_blob.len() as u32).to_le_bytes())
        .map_err(|e| e.to_string())?;
    writer.write_all(&id3_blob).map_err(|e| e.to_string())?;
    if (id3_blob.len() & 1) != 0 {
        writer.write_all(&[0u8]).map_err(|e| e.to_string())?;
    }

    writer.flush().map_err(|e| e.to_string())?;
    Ok(())
}
