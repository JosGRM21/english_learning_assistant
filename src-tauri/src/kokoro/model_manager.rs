//! Atomic streaming model & voice downloader and cache manager for Kokoro v1.0 (INT8 & FP32).

use serde::Serialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use crate::cpu_features::CpuCapabilities;

pub const MODEL_INT8_FILENAME: &str = "kokoro-v1.0-q8.onnx";
pub const MODEL_FP32_FILENAME: &str = "kokoro-v1.0-fp32.onnx";

pub const MODEL_INT8_URL: &str =
    "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model_quantized.onnx";
pub const MODEL_FP32_URL: &str =
    "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/onnx/model.onnx";

pub const VOICE_BASE_URL: &str =
    "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices";

const MIN_INT8_MODEL_BYTES: u64 = 50_000_000;
const MIN_FP32_MODEL_BYTES: u64 = 280_000_000;
const MIN_VOICE_BYTES: u64 = 1024;
const VOICE_STYLE_DIM: usize = 256;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModelPrecision {
    Int8,
    Fp32,
}

impl ModelPrecision {
    pub fn for_caps(caps: &CpuCapabilities) -> Self {
        if caps.preferred_model_precision == "int8-q8" {
            Self::Int8
        } else {
            Self::Fp32
        }
    }

    pub fn filename(self) -> &'static str {
        match self {
            Self::Int8 => MODEL_INT8_FILENAME,
            Self::Fp32 => MODEL_FP32_FILENAME,
        }
    }

    pub fn url(self) -> &'static str {
        match self {
            Self::Int8 => MODEL_INT8_URL,
            Self::Fp32 => MODEL_FP32_URL,
        }
    }

    pub fn min_bytes(self) -> u64 {
        match self {
            Self::Int8 => MIN_INT8_MODEL_BYTES,
            Self::Fp32 => MIN_FP32_MODEL_BYTES,
        }
    }

    pub fn cache_opt_graph(self) -> bool {
        matches!(self, Self::Int8)
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Int8 => "int8-q8",
            Self::Fp32 => "fp32",
        }
    }
}

/// Curated English voices supported by ELA (American & British English).
pub const SUPPORTED_VOICES: &[&str] = &[
    "af_heart",
    "af_sky",
    "af_bella",
    "af_nicole",
    "af_sarah",
    "am_adam",
    "am_michael",
    "bf_emma",
    "bf_isabella",
    "bm_george",
    "bm_lewis",
];

/// Primary voices pre-downloaded alongside the model (US + UK defaults).
pub const CORE_VOICES: &[&str] = &["af_heart", "bf_emma"];

#[derive(Debug, Clone, Serialize)]
pub struct DownloadProgress {
    pub file: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
}

/// Resolves fallback cache dir when running outside full Tauri app (e.g. `cargo test`).
pub fn fallback_model_dir() -> PathBuf {
    let home = std::env::var("LOCALAPPDATA")
        .or_else(|_| std::env::var("HOME"))
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_else(|_| ".".to_string());
    Path::new(&home).join("ela-tts")
}

pub fn voice_filename(voice: &str) -> String {
    format!("{voice}.bin")
}

pub fn normalize_supported_voice(voice: &str) -> &str {
    if SUPPORTED_VOICES.contains(&voice) {
        voice
    } else if voice.starts_with("bf_") || voice.starts_with("bm_") {
        "bf_emma"
    } else {
        "af_heart"
    }
}

pub fn list_cached_voices(model_dir: &Path) -> Vec<String> {
    SUPPORTED_VOICES
        .iter()
        .filter(|&&v| model_dir.join("voices").join(voice_filename(v)).exists())
        .map(|&v| v.to_string())
        .collect()
}

/// Ensures the ONNX model matching `precision` and core US/UK voices exist in `model_dir`.
pub async fn ensure_core_assets<F>(
    model_dir: &Path,
    precision: ModelPrecision,
    mut on_progress: F,
) -> Result<PathBuf, String>
where
    F: FnMut(DownloadProgress),
{
    fs::create_dir_all(model_dir.join("voices"))
        .map_err(|e| format!("Failed to create TTS directory {}: {e}", model_dir.display()))?;

    let model_path = model_dir.join(precision.filename());
    if !is_valid_file(&model_path, precision.min_bytes()) {
        download_file_atomic(
            precision.url(),
            &model_path,
            precision.min_bytes(),
            precision.filename(),
            &mut on_progress,
        )
        .await?;
    }

    for &voice in CORE_VOICES {
        ensure_voice_file(model_dir, voice, &mut on_progress).await?;
    }

    Ok(model_path)
}

/// Ensures a specific voice `.bin` file exists locally (downloading on demand if missing).
pub async fn ensure_voice_file<F>(
    model_dir: &Path,
    voice: &str,
    mut on_progress: F,
) -> Result<PathBuf, String>
where
    F: FnMut(DownloadProgress),
{
    let safe_voice = normalize_supported_voice(voice);
    let voices_dir = model_dir.join("voices");
    fs::create_dir_all(&voices_dir)
        .map_err(|e| format!("Failed to create voices directory: {e}"))?;

    let filename = voice_filename(safe_voice);
    let voice_path = voices_dir.join(&filename);
    if !is_valid_file(&voice_path, MIN_VOICE_BYTES) {
        let url = format!("{VOICE_BASE_URL}/{filename}");
        download_file_atomic(&url, &voice_path, MIN_VOICE_BYTES, &filename, &mut on_progress).await?;
    }
    Ok(voice_path)
}

/// Loads all currently cached voice `.bin` files from `model_dir/voices` into memory.
pub fn load_cached_voices(model_dir: &Path) -> Result<HashMap<String, Vec<f32>>, String> {
    let mut map = HashMap::new();
    for &voice in SUPPORTED_VOICES {
        let path = model_dir.join("voices").join(voice_filename(voice));
        if path.exists() {
            if let Ok(vec) = read_voice_bin(&path) {
                map.insert(voice.to_string(), vec);
            }
        }
    }
    if map.is_empty() {
        return Err("No Kokoro voice files could be loaded from cache.".to_string());
    }
    Ok(map)
}

/// Reads a single raw Little-Endian `f32` voice embedding table from disk.
pub fn read_voice_bin(path: &Path) -> Result<Vec<f32>, String> {
    let bytes =
        fs::read(path).map_err(|e| format!("Failed to read voice {}: {e}", path.display()))?;
    if bytes.len() < VOICE_STYLE_DIM * 4 || bytes.len() % 4 != 0 {
        return Err(format!(
            "Invalid voice file {} ({} bytes)",
            path.display(),
            bytes.len()
        ));
    }
    let mut floats = Vec::with_capacity(bytes.len() / 4);
    for chunk in bytes.chunks_exact(4) {
        floats.push(f32::from_le_bytes([chunk[0], chunk[1], chunk[2], chunk[3]]));
    }
    Ok(floats)
}

fn is_valid_file(path: &Path, min_bytes: u64) -> bool {
    fs::metadata(path)
        .map(|m| m.is_file() && m.len() >= min_bytes)
        .unwrap_or(false)
}

/// Streams `url` to `<dest>.part`, validates integrity, and atomically renames to `dest`.
async fn download_file_atomic<F>(
    url: &str,
    dest: &Path,
    min_bytes: u64,
    label: &str,
    on_progress: &mut F,
) -> Result<(), String>
where
    F: FnMut(DownloadProgress),
{
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))?;

    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Network request failed for {label}: {e}"))?
        .error_for_status()
        .map_err(|e| format!("HTTP error downloading {label}: {e}"))?;

    if let Some(ct) = response.headers().get(reqwest::header::CONTENT_TYPE) {
        if let Ok(ct_str) = ct.to_str() {
            if ct_str.contains("text/html") {
                return Err(format!("Unexpected HTML response downloading {label}"));
            }
        }
    }

    let total_bytes = response.content_length().unwrap_or(0);
    let tmp_path = dest.with_extension("part");
    let mut file = File::create(&tmp_path)
        .map_err(|e| format!("Failed to create temp file {}: {e}", tmp_path.display()))?;

    let mut downloaded_bytes: u64 = 0;
    let mut last_emit = Instant::now();
    let mut last_percent: u8 = 0;

    on_progress(DownloadProgress {
        file: label.to_string(),
        downloaded_bytes: 0,
        total_bytes,
        percent: 0,
    });

    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| {
            let _ = fs::remove_file(&tmp_path);
            format!("Download interrupted for {label}: {e}")
        })?
    {
        if let Err(e) = file.write_all(&chunk) {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!("Disk write error for {label}: {e}"));
        }
        downloaded_bytes += chunk.len() as u64;

        let percent = if total_bytes > 0 {
            ((downloaded_bytes.saturating_mul(100)) / total_bytes).min(100) as u8
        } else {
            0
        };

        if percent > last_percent || last_emit.elapsed() >= Duration::from_millis(250) {
            last_percent = percent;
            last_emit = Instant::now();
            on_progress(DownloadProgress {
                file: label.to_string(),
                downloaded_bytes,
                total_bytes,
                percent,
            });
        }
    }

    if let Err(e) = file.sync_all() {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Failed to flush {label}: {e}"));
    }
    drop(file);

    if downloaded_bytes < min_bytes {
        let _ = fs::remove_file(&tmp_path);
        return Err(format!(
            "Downloaded {label} is too small ({downloaded_bytes} bytes < {min_bytes})"
        ));
    }

    if dest.exists() {
        let _ = fs::remove_file(dest);
    }

    fs::rename(&tmp_path, dest).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("Failed to finalize {label}: {e}")
    })?;

    on_progress(DownloadProgress {
        file: label.to_string(),
        downloaded_bytes,
        total_bytes: total_bytes.max(downloaded_bytes),
        percent: 100,
    });

    Ok(())
}
