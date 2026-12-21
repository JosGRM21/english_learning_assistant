//! ONNX Runtime session builder and inference engine tuned per CPU SIMD microarchitecture.

use std::borrow::Cow;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::SystemTime;

use ort::session::{
    builder::{GraphOptimizationLevel, SessionBuilder},
    Session, SessionInputValue, SessionInputs,
};
use ort::value::{Tensor, Value};

use crate::cpu_features::CpuCapabilities;

use super::g2p::{self, EnglishAccent};
use super::model_manager::{self, ModelPrecision, MODEL_INT8_FILENAME};
use super::vocab;

const STYLE_DIM: usize = 256;
pub const SAMPLE_RATE: u32 = 24000;

static ORT_INIT: OnceLock<Result<(), String>> = OnceLock::new();

/// Resolves `onnxruntime.dll` strictly from bundled/local application paths.
/// Intentionally skips `~/.cache/k/` and `System32` to prevent loading stale or stripped WinML DLLs.
pub fn resolve_onnxruntime_dylib() -> Result<PathBuf, String> {
    if let Ok(env_path) = std::env::var("ORT_DYLIB_PATH") {
        let p = PathBuf::from(&env_path);
        if p.exists() {
            return Ok(p);
        }
    }

    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(parent) = current_exe.parent() {
            let candidates = [
                parent.join("onnxruntime.dll"),
                parent.join("resources").join("onnxruntime.dll"),
            ];
            for candidate in candidates {
                if candidate.exists() {
                    return Ok(candidate);
                }
            }
            if let Some(grandparent) = parent.parent() {
                let in_grandparent = grandparent.join("onnxruntime.dll");
                if in_grandparent.exists() {
                    return Ok(in_grandparent);
                }
                if let Some(great_grand) = grandparent.parent() {
                    let in_src_tauri = great_grand.join("onnxruntime.dll");
                    if in_src_tauri.exists() {
                        return Ok(in_src_tauri);
                    }
                }
            }
        }
    }

    for rel in ["onnxruntime.dll", "src-tauri/onnxruntime.dll"] {
        let p = Path::new(rel);
        if p.exists() {
            return p
                .canonicalize()
                .map_err(|e| format!("Failed to canonicalize {}: {e}", p.display()));
        }
    }

    Err("Bundled onnxruntime.dll was not found alongside the application executable.".to_string())
}

fn ensure_ort_initialized(dylib_path: &Path) -> Result<(), String> {
    let result = ORT_INIT.get_or_init(|| {
        let builder = ort::init_from(dylib_path)
            .map_err(|e| format!("Failed to load ONNX Runtime {}: {e}", dylib_path.display()))?;
        let _ = builder.commit();
        Ok(())
    });
    result.clone()
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok().and_then(|m| m.modified().ok())
}

fn configure_common_builder(
    builder: SessionBuilder,
    cpu_caps: &CpuCapabilities,
) -> Result<SessionBuilder, String> {
    builder
        .with_intra_threads(cpu_caps.recommended_threads)
        .map_err(|e| format!("with_intra_threads failed: {e}"))?
        .with_inter_threads(1)
        .map_err(|e| format!("with_inter_threads failed: {e}"))?
        .with_parallel_execution(false)
        .map_err(|e| format!("with_parallel_execution failed: {e}"))?
        .with_memory_pattern(true)
        .map_err(|e| format!("with_memory_pattern failed: {e}"))?
        .with_prepacking(true)
        .map_err(|e| format!("with_prepacking failed: {e}"))?
        .with_flush_to_zero()
        .map_err(|e| format!("with_flush_to_zero failed: {e}"))?
        .with_intra_op_spinning(cpu_caps.allow_spinning)
        .map_err(|e| format!("with_intra_op_spinning failed: {e}"))
}

fn build_optimized_session(
    model_path: &Path,
    model_dir: &Path,
    cpu_caps: &CpuCapabilities,
    cache_opt_graph: bool,
) -> Result<Session, String> {
    let model_name = model_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(MODEL_INT8_FILENAME);
    let opt_filename = format!("{}.{}.opt.onnx", model_name, cpu_caps.tier);
    let opt_path = model_dir.join(opt_filename);

    let use_cached_opt = cache_opt_graph
        && opt_path.exists()
        && fs::metadata(&opt_path).map(|m| m.len() > 1_000_000).unwrap_or(false)
        && match (file_mtime(&opt_path), file_mtime(model_path)) {
            (Some(opt_t), Some(src_t)) => opt_t >= src_t,
            _ => false,
        };

    if use_cached_opt {
        let builder = Session::builder().map_err(|e| format!("Session::builder failed: {e}"))?;
        let mut configured = configure_common_builder(builder, cpu_caps)?
            .with_optimization_level(GraphOptimizationLevel::Disable)
            .map_err(|e| format!("with_optimization_level failed: {e}"))?;
        if let Ok(session) = configured.commit_from_file(&opt_path) {
            return Ok(session);
        }
        let _ = fs::remove_file(&opt_path);
    }

    let builder = Session::builder().map_err(|e| format!("Session::builder failed: {e}"))?;
    let mut configured = configure_common_builder(builder, cpu_caps)?
        .with_optimization_level(GraphOptimizationLevel::Level3)
        .map_err(|e| format!("with_optimization_level failed: {e}"))?;

    if cache_opt_graph {
        configured = match configured.with_optimized_model_path(&opt_path) {
            Ok(b) => b,
            Err(_) => {
                let b =
                    Session::builder().map_err(|e| format!("Session::builder failed: {e}"))?;
                configure_common_builder(b, cpu_caps)?
                    .with_optimization_level(GraphOptimizationLevel::Level3)
                    .map_err(|e| format!("with_optimization_level failed: {e}"))?
            }
        };
    }

    configured
        .commit_from_file(model_path)
        .map_err(|e| format!("Failed to commit ONNX model {}: {e}", model_path.display()))
}

struct TensorIoNames {
    tokens: String,
    style: String,
    speed: String,
    audio: String,
}

impl TensorIoNames {
    fn from_session(session: &Session) -> Self {
        let input_names: Vec<&str> = session.inputs().iter().map(|i| i.name()).collect();
        let output_names: Vec<&str> = session.outputs().iter().map(|o| o.name()).collect();

        let tokens = if input_names.contains(&"input_ids") {
            "input_ids"
        } else if input_names.contains(&"tokens") {
            "tokens"
        } else {
            input_names.first().copied().unwrap_or("input_ids")
        };

        let style = if input_names.contains(&"style") {
            "style"
        } else {
            input_names.get(1).copied().unwrap_or("style")
        };

        let speed = if input_names.contains(&"speed") {
            "speed"
        } else {
            input_names.get(2).copied().unwrap_or("speed")
        };

        let audio = if output_names.contains(&"waveform") {
            "waveform"
        } else if output_names.contains(&"audio") {
            "audio"
        } else {
            output_names.first().copied().unwrap_or("waveform")
        };

        Self {
            tokens: tokens.to_string(),
            style: style.to_string(),
            speed: speed.to_string(),
            audio: audio.to_string(),
        }
    }
}

pub struct KokoroNativeEngine {
    session: Mutex<Session>,
    voices: HashMap<String, Vec<f32>>,
    io_names: TensorIoNames,
    model_size_bytes: u64,
}

impl KokoroNativeEngine {
    pub fn load(model_dir: &Path, cpu_caps: &CpuCapabilities) -> Result<Self, String> {
        let precision = ModelPrecision::for_caps(cpu_caps);
        let model_path = model_dir.join(precision.filename());
        Self::load_model_file(&model_path, model_dir, cpu_caps, precision.cache_opt_graph())
    }

    pub fn load_model_file(
        model_path: &Path,
        model_dir: &Path,
        cpu_caps: &CpuCapabilities,
        cache_opt_graph: bool,
    ) -> Result<Self, String> {
        let dylib_path = resolve_onnxruntime_dylib()?;
        ensure_ort_initialized(&dylib_path)?;

        if !model_path.exists() {
            return Err(format!("Model file missing: {}", model_path.display()));
        }
        let model_size_bytes = fs::metadata(model_path).map(|m| m.len()).unwrap_or(0);

        let session =
            build_optimized_session(model_path, model_dir, cpu_caps, cache_opt_graph)?;
        let io_names = TensorIoNames::from_session(&session);
        let voices = model_manager::load_cached_voices(model_dir)?;

        Ok(Self {
            session: Mutex::new(session),
            voices,
            io_names,
            model_size_bytes,
        })
    }

    pub fn model_size_bytes(&self) -> u64 {
        self.model_size_bytes
    }

    pub fn has_voice(&self, voice: &str) -> bool {
        self.voices.contains_key(voice)
    }

    pub fn load_voice_into_cache(&mut self, voice: &str, path: &Path) -> Result<(), String> {
        let data = model_manager::read_voice_bin(path)?;
        self.voices.insert(voice.to_string(), data);
        Ok(())
    }

    /// Runs a tiny silent warmup pass so G2P dictionary loading, arena allocation,
    /// and MLAS prepacking happen during initialization rather than the user's first click.
    pub fn warmup(&self) {
        g2p::en::warmup_lexicon(EnglishAccent::Us);
        let _ = self.synthesize_phonemes("ə.", "af_heart", 1.0);
    }

    /// Synthesizes a pre-phonemized segment (`phoneme_count <= 510`) to raw 24 kHz `f32` samples.
    pub fn synthesize_phonemes(
        &self,
        phonemes: &str,
        voice: &str,
        speed: f32,
    ) -> Result<Vec<f32>, String> {
        let count = vocab::phoneme_count(phonemes);
        if count == 0 {
            return Ok(Vec::new());
        }
        if count > vocab::MAX_PHONEMES {
            return Err(format!(
                "Segment is {} phonemes (limit {})",
                count,
                vocab::MAX_PHONEMES
            ));
        }

        let tokens = vocab::tokenize(phonemes);
        let style = self.style_vector(voice, tokens.len().saturating_sub(2))?;
        let clamped_speed = if speed.is_finite() {
            speed.clamp(0.5, 2.0)
        } else {
            1.0
        };

        let tokens_len = tokens.len();
        let tokens_tensor = Tensor::from_array(([1usize, tokens_len], tokens))
            .map_err(|e| format!("Failed to create input_ids tensor: {e}"))?;
        let style_tensor = Tensor::from_array(([1usize, STYLE_DIM], style))
            .map_err(|e| format!("Failed to create style tensor: {e}"))?;
        let speed_tensor = Tensor::from_array(([1usize], vec![clamped_speed]))
            .map_err(|e| format!("Failed to create speed tensor: {e}"))?;

        let inputs = SessionInputs::from(vec![
            (
                Cow::Borrowed(self.io_names.tokens.as_str()),
                SessionInputValue::Owned(Value::from(tokens_tensor)),
            ),
            (
                Cow::Borrowed(self.io_names.style.as_str()),
                SessionInputValue::Owned(Value::from(style_tensor)),
            ),
            (
                Cow::Borrowed(self.io_names.speed.as_str()),
                SessionInputValue::Owned(Value::from(speed_tensor)),
            ),
        ]);

        let mut session = self
            .session
            .lock()
            .map_err(|e| format!("Failed to lock ONNX session: {e}"))?;

        let outputs = session
            .run(inputs)
            .map_err(|e| format!("ONNX inference error: {e}"))?;

        let (_, data) = outputs[self.io_names.audio.as_str()]
            .try_extract_tensor::<f32>()
            .map_err(|e| format!("Failed to extract output waveform: {e}"))?;

        Ok(data.to_vec())
    }

    fn style_vector(&self, voice: &str, style_row: usize) -> Result<Vec<f32>, String> {
        let normalized = model_manager::normalize_supported_voice(voice);
        let table = self
            .voices
            .get(normalized)
            .or_else(|| self.voices.get("af_heart"))
            .ok_or_else(|| format!("Voice '{voice}' is not loaded in memory"))?;

        let max_rows = (table.len() / STYLE_DIM).max(1);
        let row = style_row.min(max_rows - 1);
        let offset = row * STYLE_DIM;
        let end = (offset + STYLE_DIM).min(table.len());

        let mut out = Vec::with_capacity(STYLE_DIM);
        out.extend_from_slice(&table[offset..end]);
        if out.len() < STYLE_DIM {
            out.resize(STYLE_DIM, 0.0);
        }
        Ok(out)
    }
}
