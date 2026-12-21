use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::async_runtime::Mutex;
use tauri::{Emitter, State};

use crate::cpu_features::CpuCapabilities;
#[cfg(feature = "native-kokoro")]
use crate::kokoro::{
    dsp,
    g2p::EnglishAccent,
    model_manager::{self, DownloadProgress, ModelPrecision, SUPPORTED_VOICES},
    splitter, KokoroNativeEngine, SAMPLE_RATE,
};

#[derive(Debug, Clone, Serialize)]
pub struct TtsDiagnostics {
    pub ready: bool,
    pub tier: &'static str,
    pub physical_cores: usize,
    pub logical_cores: usize,
    pub threads: usize,
    pub allow_spinning: bool,
    pub model_precision: &'static str,
    pub model_size_bytes: u64,
    pub model_dir: String,
    pub cached_voices: Vec<String>,
}

fn current_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(feature = "native-kokoro")]
pub struct TtsState {
    pub engine: Mutex<Option<KokoroNativeEngine>>,
    pub is_available: AtomicBool,
    pub cpu_caps: CpuCapabilities,
    pub active_generation_id: AtomicU64,
    pub last_used_ms: AtomicU64,
    pub model_dir: Mutex<Option<PathBuf>>,
}

#[cfg(not(feature = "native-kokoro"))]
pub struct TtsState {
    pub is_available: AtomicBool,
    pub cpu_caps: CpuCapabilities,
    pub active_generation_id: AtomicU64,
    pub last_used_ms: AtomicU64,
    pub model_dir: Mutex<Option<PathBuf>>,
}

impl TtsState {
    pub fn new() -> Self {
        let cpu_caps = CpuCapabilities::detect();
        Self {
            #[cfg(feature = "native-kokoro")]
            engine: Mutex::new(None),
            is_available: AtomicBool::new(false),
            cpu_caps,
            active_generation_id: AtomicU64::new(0),
            last_used_ms: AtomicU64::new(current_epoch_ms()),
            model_dir: Mutex::new(None),
        }
    }

    pub async fn set_model_dir(&self, dir: PathBuf) {
        let mut lock = self.model_dir.lock().await;
        *lock = Some(dir);
    }

    pub async fn resolved_model_dir(&self) -> PathBuf {
        let lock = self.model_dir.lock().await;
        if let Some(dir) = lock.as_ref() {
            return dir.clone();
        }
        #[cfg(feature = "native-kokoro")]
        {
            model_manager::fallback_model_dir()
        }
        #[cfg(not(feature = "native-kokoro"))]
        {
            PathBuf::from(".")
        }
    }

    pub fn touch_last_used(&self) {
        self.last_used_ms
            .store(current_epoch_ms(), Ordering::Relaxed);
    }

    pub fn last_used_elapsed_ms(&self) -> u64 {
        let last = self.last_used_ms.load(Ordering::Relaxed);
        current_epoch_ms().saturating_sub(last)
    }

    pub async fn unload_engine(&self) {
        self.active_generation_id.fetch_add(1, Ordering::SeqCst);
        self.is_available.store(false, Ordering::SeqCst);
        #[cfg(feature = "native-kokoro")]
        {
            let mut engine_lock = self.engine.lock().await;
            *engine_lock = None;
        }
    }
}

#[tauri::command]
pub fn get_cpu_capabilities(state: State<'_, Arc<TtsState>>) -> CpuCapabilities {
    state.cpu_caps.clone()
}

#[tauri::command]
pub fn get_build_target(state: State<'_, Arc<TtsState>>) -> String {
    #[cfg(feature = "native-kokoro")]
    {
        if state.cpu_caps.has_avx512_vnni && state.cpu_caps.has_avx512_f {
            "avx512-native".to_string()
        } else if state.cpu_caps.has_avx2 && state.cpu_caps.has_fma {
            "avx2-native".to_string()
        } else if state.cpu_caps.has_avx {
            "avx-native".to_string()
        } else if state.cpu_caps.has_sse42 {
            "sse42-native".to_string()
        } else {
            "legacy-universal".to_string()
        }
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        let _ = state;
        "legacy-universal".to_string()
    }
}

#[tauri::command]
pub fn kokoro_is_ready(state: State<'_, Arc<TtsState>>) -> Result<bool, String> {
    #[cfg(feature = "native-kokoro")]
    {
        if !state.cpu_caps.has_avx && !state.cpu_caps.has_sse42 {
            return Ok(false);
        }
        Ok(state.is_available.load(Ordering::SeqCst))
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        let _ = state;
        Ok(false)
    }
}

#[tauri::command]
pub fn kokoro_stop(state: State<'_, Arc<TtsState>>) {
    state.active_generation_id.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command]
pub async fn kokoro_unload(state: State<'_, Arc<TtsState>>) -> Result<(), String> {
    state.unload_engine().await;
    Ok(())
}

#[tauri::command]
pub async fn kokoro_get_diagnostics(
    state: State<'_, Arc<TtsState>>,
) -> Result<TtsDiagnostics, String> {
    let model_dir = state.resolved_model_dir().await;

    #[cfg(feature = "native-kokoro")]
    {
        let precision = ModelPrecision::for_caps(&state.cpu_caps);
        let model_size_bytes = {
            let engine_lock = state.engine.lock().await;
            engine_lock
                .as_ref()
                .map(|e| e.model_size_bytes())
                .unwrap_or_else(|| {
                    std::fs::metadata(model_dir.join(precision.filename()))
                        .map(|m| m.len())
                        .unwrap_or(0)
                })
        };

        Ok(TtsDiagnostics {
            ready: state.is_available.load(Ordering::SeqCst),
            tier: state.cpu_caps.tier,
            physical_cores: state.cpu_caps.physical_cores,
            logical_cores: state.cpu_caps.logical_cores,
            threads: state.cpu_caps.recommended_threads,
            allow_spinning: state.cpu_caps.allow_spinning,
            model_precision: precision.as_str(),
            model_size_bytes,
            model_dir: model_dir.display().to_string(),
            cached_voices: model_manager::list_cached_voices(&model_dir),
        })
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        Ok(TtsDiagnostics {
            ready: false,
            tier: state.cpu_caps.tier,
            physical_cores: state.cpu_caps.physical_cores,
            logical_cores: state.cpu_caps.logical_cores,
            threads: state.cpu_caps.recommended_threads,
            allow_spinning: state.cpu_caps.allow_spinning,
            model_precision: "none",
            model_size_bytes: 0,
            model_dir: model_dir.display().to_string(),
            cached_voices: Vec::new(),
        })
    }
}

#[tauri::command]
pub async fn kokoro_init(
    app: tauri::AppHandle,
    state: State<'_, Arc<TtsState>>,
) -> Result<bool, String> {
    #[cfg(feature = "native-kokoro")]
    {
        if !state.cpu_caps.has_avx && !state.cpu_caps.has_sse42 {
            eprintln!(
                "[KokoroNative] CPU tier '{}' lacks AVX and SSE4.2. Bypassing native engine.",
                state.cpu_caps.tier
            );
            return Ok(false);
        }

        let mut engine_lock = state.engine.lock().await;
        if engine_lock.is_some() {
            state.is_available.store(true, Ordering::SeqCst);
            state.touch_last_used();
            return Ok(true);
        }

        let model_dir = state.resolved_model_dir().await;
        let precision = ModelPrecision::for_caps(&state.cpu_caps);
        let app_handle = app.clone();
        if let Err(err) = model_manager::ensure_core_assets(
            &model_dir,
            precision,
            |progress: DownloadProgress| {
                let _ = app_handle.emit("tts-download-progress", progress);
            },
        )
        .await
        {
            eprintln!("[KokoroNative] Model download/verification failed: {err}");
            return Ok(false);
        }

        let cpu_caps = state.cpu_caps.clone();
        let dir_clone = model_dir.clone();
        let init_task = tauri::async_runtime::spawn_blocking(move || {
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(move || {
                let engine = KokoroNativeEngine::load(&dir_clone, &cpu_caps)?;
                engine.warmup();
                Ok::<KokoroNativeEngine, String>(engine)
            }))
        });

        match init_task.await {
            Ok(Ok(Ok(engine))) => {
                *engine_lock = Some(engine);
                state.is_available.store(true, Ordering::SeqCst);
                state.touch_last_used();
                eprintln!(
                    "[KokoroNative] Initialized {} Kokoro engine (tier={}, threads={}, spinning={}).",
                    precision.as_str(),
                    state.cpu_caps.tier,
                    state.cpu_caps.recommended_threads,
                    state.cpu_caps.allow_spinning
                );
                Ok(true)
            }
            Ok(Ok(Err(err))) => {
                eprintln!("[KokoroNative] Failed to initialize native Kokoro engine: {err}");
                Ok(false)
            }
            Ok(Err(panic_payload)) => {
                let panic_msg = if let Some(s) = panic_payload.downcast_ref::<&str>() {
                    s.to_string()
                } else if let Some(s) = panic_payload.downcast_ref::<String>() {
                    s.clone()
                } else {
                    "Unknown panic during native ONNX runtime initialization".to_string()
                };
                eprintln!("[KokoroNative] Trapped panic during native init: {panic_msg}");
                Ok(false)
            }
            Err(join_err) => {
                eprintln!("[KokoroNative] Worker thread failed during init: {join_err}");
                Ok(false)
            }
        }
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        let _ = (app, state);
        Ok(false)
    }
}

#[tauri::command]
pub async fn kokoro_get_voices(_state: State<'_, Arc<TtsState>>) -> Result<Vec<String>, String> {
    #[cfg(feature = "native-kokoro")]
    {
        Ok(SUPPORTED_VOICES.iter().map(|&v| v.to_string()).collect())
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        Ok(vec![
            "af_heart".to_string(),
            "af_sky".to_string(),
            "af_bella".to_string(),
            "af_nicole".to_string(),
            "af_sarah".to_string(),
            "am_adam".to_string(),
            "am_michael".to_string(),
            "bf_emma".to_string(),
            "bf_isabella".to_string(),
            "bm_george".to_string(),
            "bm_lewis".to_string(),
        ])
    }
}

/// High-performance pipelined sentence streaming command using raw binary IPC (`InvokeResponseBody::Raw`).
/// Emits 16-byte header + Little-Endian PCM16 packets directly as `ArrayBuffer` without JSON serialization.
#[tauri::command]
pub async fn kokoro_synthesize_stream(
    state: State<'_, Arc<TtsState>>,
    text: String,
    voice: Option<String>,
    speed: Option<f32>,
    gain: Option<f32>,
    priority: Option<String>,
    on_chunk: tauri::ipc::Channel<tauri::ipc::Response>,
) -> Result<(), String> {
    #[cfg(feature = "native-kokoro")]
    {
        if !state.is_available.load(Ordering::SeqCst) {
            return Err(
                "Native Kokoro engine is not initialized. Call kokoro_init first.".to_string(),
            );
        }

        let is_prefetch = priority.as_deref() == Some("prefetch");
        let gen_id = if is_prefetch {
            state.active_generation_id.load(Ordering::SeqCst)
        } else {
            state.active_generation_id.fetch_add(1, Ordering::SeqCst) + 1
        };

        let raw_voice = voice.unwrap_or_else(|| "af_heart".to_string());
        let voice_val = model_manager::normalize_supported_voice(&raw_voice).to_string();
        let accent = EnglishAccent::from_voice(&voice_val);

        // Ensure requested voice embedding is cached locally and loaded into the engine
        let needs_voice_load = {
            let engine_lock = state.engine.lock().await;
            match engine_lock.as_ref() {
                Some(engine) => !engine.has_voice(&voice_val),
                None => {
                    return Err("Native Kokoro engine is not initialized.".to_string());
                }
            }
        };

        if needs_voice_load {
            let model_dir = state.resolved_model_dir().await;
            let voice_path =
                model_manager::ensure_voice_file(&model_dir, &voice_val, |_| {}).await?;
            let mut engine_lock = state.engine.lock().await;
            if let Some(engine) = engine_lock.as_mut() {
                engine.load_voice_into_cache(&voice_val, &voice_path)?;
            }
        }

        let segments = splitter::prepare_phoneme_segments(&text, accent)?;
        if segments.is_empty() {
            return Ok(());
        }

        let state_clone = Arc::clone(&state);
        let speed_val = speed.unwrap_or(1.0);
        let gain_val = gain.unwrap_or(1.0);
        let total_segments = segments.len();

        state.touch_last_used();

        tauri::async_runtime::spawn_blocking(move || {
            for (idx, (phonemes, _phoneme_count)) in segments.into_iter().enumerate() {
                if state_clone.active_generation_id.load(Ordering::SeqCst) != gen_id {
                    break;
                }

                let samples = {
                    if is_prefetch {
                        // Never contend with interactive playback when prefetching
                        let Ok(engine_lock) = state_clone.engine.try_lock() else {
                            break;
                        };
                        let Some(engine) = engine_lock.as_ref() else {
                            break;
                        };
                        engine.synthesize_phonemes(&phonemes, &voice_val, speed_val)?
                    } else {
                        let engine_lock = state_clone.engine.blocking_lock();
                        let engine = engine_lock
                            .as_ref()
                            .ok_or_else(|| "Native Kokoro engine is not initialized.".to_string())?;
                        engine.synthesize_phonemes(&phonemes, &voice_val, speed_val)?
                    }
                };

                if state_clone.active_generation_id.load(Ordering::SeqCst) != gen_id {
                    break;
                }

                if samples.is_empty() {
                    continue;
                }

                let is_final = idx == total_segments - 1;
                let packet =
                    dsp::encode_pcm16_packet(&samples, SAMPLE_RATE, idx as u32, is_final, gain_val);

                if let Err(err) = on_chunk.send(tauri::ipc::Response::new(packet)) {
                    eprintln!("[KokoroStream] Failed to send binary audio chunk: {err}");
                    break;
                }
            }

            state_clone.touch_last_used();
            Ok(())
        })
        .await
        .map_err(|e| format!("Synthesis worker thread join error: {e}"))?
    }
    #[cfg(not(feature = "native-kokoro"))]
    {
        let _ = (state, text, voice, speed, gain, priority, on_chunk);
        Err("Native Kokoro feature is not enabled in this build.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[cfg(feature = "native-kokoro")]
    async fn test_native_kokoro_init_and_benchmark() {
        let caps = CpuCapabilities::detect();
        if !caps.has_avx && !caps.has_sse42 {
            println!(
                "Skipping native Kokoro test: CPU tier '{}' lacks AVX/SSE4.2.",
                caps.tier
            );
            return;
        }

        let dylib_res = crate::kokoro::session::resolve_onnxruntime_dylib();
        println!("resolve_onnxruntime_dylib: {:?}", dylib_res);
        assert!(dylib_res.is_ok(), "onnxruntime.dll must be present");

        let model_dir = model_manager::fallback_model_dir();
        let precision = ModelPrecision::for_caps(&caps);
        if let Err(err) = model_manager::ensure_core_assets(&model_dir, precision, |_| {}).await {
            println!("Skipping online Kokoro benchmark (asset download unavailable): {err}");
            return;
        }

        let engine = KokoroNativeEngine::load(&model_dir, &caps).expect("engine load");
        engine.warmup();

        let cases = [
            ("word", "resilient"),
            (
                "sentence",
                "Dr. Smith reviewed the quarterly report at 3.14 p.m. in London.",
            ),
            (
                "paragraph",
                "Although the international conference was postponed due to severe weather conditions — the research team continued working on the presentation. They verified every calculation twice before submitting the manuscript.",
            ),
        ];

        for (label, text) in cases {
            let start = std::time::Instant::now();
            let segments = splitter::prepare_phoneme_segments(text, EnglishAccent::Us).unwrap();
            let mut ttfa_ms = 0.0f64;
            let mut total_samples = 0usize;

            for (idx, (phonemes, _)) in segments.iter().enumerate() {
                let raw = engine
                    .synthesize_phonemes(phonemes, "af_heart", 1.0)
                    .expect("synthesis");
                let packet = dsp::encode_pcm16_packet(
                    &raw,
                    SAMPLE_RATE,
                    idx as u32,
                    idx + 1 == segments.len(),
                    1.0,
                );
                if idx == 0 {
                    ttfa_ms = start.elapsed().as_secs_f64() * 1000.0;
                }
                let trimmed = dsp::trim_silence(&raw, SAMPLE_RATE);
                total_samples += trimmed.len();
                assert!(packet.len() > dsp::PACKET_HEADER_BYTES);
            }

            let total_ms = start.elapsed().as_secs_f64() * 1000.0;
            let audio_sec = total_samples as f64 / SAMPLE_RATE as f64;
            let rtf = (total_ms / 1000.0) / audio_sec.max(0.001);
            println!(
                "[KokoroBench tier={} threads={} spin={}] {} -> TTFA: {:.1} ms | Total: {:.1} ms | Audio: {:.2} s | RTF: {:.3}",
                caps.tier,
                caps.recommended_threads,
                caps.allow_spinning,
                label,
                ttfa_ms,
                total_ms,
                audio_sec,
                rtf
            );
            assert!(total_samples > 0);
        }
    }

    #[tokio::test]
    #[ignore]
    #[cfg(feature = "native-kokoro")]
    async fn benchmark_avx1_precision_and_threads() {
        let base_caps = CpuCapabilities::detect();
        let model_dir = model_manager::fallback_model_dir();
        model_manager::ensure_core_assets(&model_dir, ModelPrecision::Int8, |_| {})
            .await
            .expect("core assets");

        let int8_path = model_dir.join(model_manager::MODEL_INT8_FILENAME);
        let home = std::env::var("USERPROFILE")
            .or_else(|_| std::env::var("HOME"))
            .unwrap_or_else(|_| ".".to_string());
        let fp32_path = PathBuf::from(&home).join(".cache").join("k").join("0.onnx");
        assert!(
            fp32_path.exists(),
            "Expected FP32 baseline model at {}",
            fp32_path.display()
        );

        let configs = [
            ("INT8-4T-spin=false", &int8_path, 4usize, false, true),
            ("INT8-4T-spin=true", &int8_path, 4usize, true, true),
            ("FP32-4T-spin=false", &fp32_path, 4usize, false, false),
            ("FP32-4T-spin=true", &fp32_path, 4usize, true, false),
            ("FP32-3T-spin=true", &fp32_path, 3usize, true, false),
        ];

        let prompts = [
            ("word", "resilient"),
            (
                "sentence",
                "Dr. Smith reviewed the quarterly report at 3.14 p.m. in London.",
            ),
        ];

        for (label, model_path, threads, spin, cache_opt) in configs {
            let mut caps = base_caps.clone();
            caps.recommended_threads = threads;
            caps.allow_spinning = spin;

            let load_start = std::time::Instant::now();
            let engine = KokoroNativeEngine::load_model_file(model_path, &model_dir, &caps, cache_opt)
                .expect("load model");
            engine.warmup();
            let load_ms = load_start.elapsed().as_secs_f64() * 1000.0;
            println!("[AB-Bench] === {label} (load+warmup={load_ms:.1} ms) ===");

            for (p_label, text) in prompts {
                let start = std::time::Instant::now();
                let segments =
                    splitter::prepare_phoneme_segments(text, EnglishAccent::Us).unwrap();
                let mut ttfa_ms = 0.0f64;
                let mut total_samples = 0usize;

                for (idx, (phonemes, _)) in segments.iter().enumerate() {
                    let raw = engine
                        .synthesize_phonemes(phonemes, "af_heart", 1.0)
                        .expect("synthesis");
                    if idx == 0 {
                        ttfa_ms = start.elapsed().as_secs_f64() * 1000.0;
                    }
                    total_samples += dsp::trim_silence(&raw, SAMPLE_RATE).len();
                }
                let total_ms = start.elapsed().as_secs_f64() * 1000.0;
                let audio_sec = total_samples as f64 / SAMPLE_RATE as f64;
                let rtf = (total_ms / 1000.0) / audio_sec.max(0.001);
                println!(
                    "[AB-Bench]   {label} | {p_label} -> TTFA: {ttfa_ms:.1} ms | Total: {total_ms:.1} ms | Audio: {audio_sec:.2} s | RTF: {rtf:.3}"
                );
            }
        }
    }
}
