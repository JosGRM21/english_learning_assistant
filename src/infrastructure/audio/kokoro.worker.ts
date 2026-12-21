// Dedicated Web Worker for off-thread Kokoro-JS neural TTS synthesis.
// Used in Web mode or legacy-universal desktop builds without native AVX/SSE4.2 SIMD support.

export type WorkerInMessage =
  | { type: 'INIT' }
  | {
      type: 'SYNTHESIZE';
      id: string;
      text: string;
      voice: string;
      speed: number;
    }
  | {
      type: 'ABORT';
      id: string;
    }
  | {
      type: 'UNLOAD';
    };

export type WorkerOutMessage =
  | {
      type: 'INIT_RESULT';
      success: boolean;
      device: 'webgpu' | 'wasm';
      error?: string;
    }
  | {
      type: 'AUDIO_CHUNK';
      id: string;
      samples: Float32Array;
      sampleRate: number;
    }
  | {
      type: 'SYNTHESIS_DONE';
      id: string;
    }
  | {
      type: 'SYNTHESIS_ERROR';
      id: string;
      error: string;
    };

interface WebGPUAdapterInfo {
  vendor?: string;
  description?: string;
  architecture?: string;
}

interface WebGPUAdapter {
  info?: WebGPUAdapterInfo;
  requestAdapterInfo?: () => Promise<WebGPUAdapterInfo>;
}

interface NavigatorWithGPU {
  gpu?: {
    requestAdapter?: (options?: { powerPreference?: string }) => Promise<WebGPUAdapter | null>;
  };
  hardwareConcurrency?: number;
  deviceMemory?: number;
  userAgent?: string;
}

const KOKORO_MODEL_REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX';

let ttsInstance: any = null;
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
let initPromise: Promise<boolean> | null = null;
let isWarmupCompleted = false;

// Monotonic generation counter replaces unbounded abortedRequestIds Set
let activeRequestId: string | null = null;
let activeGenerationId = 0;
let synthesisChain: Promise<void> = Promise.resolve();

/**
 * Applies an in-place vectorized anti-click cosine envelope to raw float32 samples.
 */
export function applyAntiClickEnvelopeJS(samples: Float32Array): void {
  const len = samples.length;
  if (len < 32) return;
  const ramp = Math.min(60, len >> 2);
  const invRamp = Math.PI / ramp;
  for (let i = 0; i < ramp; i++) {
    const env = 0.5 * (1.0 - Math.cos(i * invRamp));
    samples[i] = Math.max(-1.0, Math.min(1.0, (samples[i] || 0) * env));
    const endIdx = len - 1 - i;
    samples[endIdx] = Math.max(-1.0, Math.min(1.0, (samples[endIdx] || 0) * env));
  }
}

function ensureTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const last = trimmed[trimmed.length - 1];
  if (last === '.' || last === '?' || last === '!' || last === ';' || last === ':' || last === ',') {
    return trimmed;
  }
  return `${trimmed}.`;
}

async function checkWebGPUSupport(): Promise<boolean> {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const nav = navigator as unknown as NavigatorWithGPU;
  if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') {
    return false;
  }

  try {
    const adapter = await nav.gpu.requestAdapter({
      powerPreference: 'high-performance',
    });
    if (!adapter) return false;

    const info =
      adapter.info ||
      (typeof adapter.requestAdapterInfo === 'function' ? await adapter.requestAdapterInfo() : {}) ||
      {};
    const vendorStr = `${info.vendor || ''} ${info.description || ''} ${info.architecture || ''}`.toLowerCase();
    if (vendorStr.includes('intel')) {
      console.warn(
        `[KokoroWorker] Intel GPU adapter detected (${vendorStr.trim() || 'Intel'}). Bypassing WebGPU in favor of WASM SIMD for audio fidelity.`,
      );
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Splits long opening sentences into shorter clauses so the first audio chunk
 * is emitted with minimal latency (First-Chunk Fast-Track) and guarantees
 * terminal punctuation on every segment for natural StyleTTS2 duration prediction.
 */
export function splitTextForFastTTFA(text: string): string[] {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return [];

  const rawSentences = normalized.split(/(?<=[.!?])\s+/);
  const segments: string[] = [];

  for (let i = 0; i < rawSentences.length; i++) {
    const sentence = rawSentences[i].trim();
    if (!sentence) continue;

    const wordCount = sentence.split(' ').length;
    if (i === 0 && wordCount > 10) {
      const clauses = sentence
        .split(/(?<=[,;:\u2014-])\s+|\s+(?=(?:and|but|because|although|however|while|whereas)\b)/i)
        .map((c) => ensureTerminalPunctuation(c))
        .filter(Boolean);

      if (clauses.length > 1) {
        segments.push(...clauses);
        continue;
      }
    }
    segments.push(ensureTerminalPunctuation(sentence));
  }

  return segments.length > 0 ? segments : [ensureTerminalPunctuation(normalized)];
}

async function runSilentShaderWarmup(tts: any): Promise<void> {
  if (isWarmupCompleted || !tts) return;
  try {
    if (typeof tts.generate === 'function') {
      await tts.generate('a.', { voice: 'af_heart', speed: 1.0 });
    }
    isWarmupCompleted = true;
  } catch {
    // Non-fatal if warmup inference fails
  }
}

const originalWorkerFetch = self.fetch.bind(self);
let isFetchPatched = false;

function patchWorkerFetchForSpaFallback(useLocalModels: boolean): void {
  if (isFetchPatched) return;
  isFetchPatched = true;

  self.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input && typeof (input as any).url === 'string'
            ? (input as any).url
            : String(input);

    const isLocalOrigin =
      urlStr.startsWith('/') ||
      urlStr.includes('localhost:') ||
      urlStr.includes('127.0.0.1:') ||
      urlStr.includes('tauri.localhost');

    if (!useLocalModels && isLocalOrigin && urlStr.includes('onnx-community/Kokoro')) {
      return new Response(null, { status: 404, statusText: 'Local Models Disabled' });
    }

    const response = await originalWorkerFetch(input, init);

    const contentType = response.headers.get('content-type') || '';
    if (
      response.ok &&
      contentType.includes('text/html') &&
      (urlStr.endsWith('.json') ||
        urlStr.endsWith('.onnx') ||
        urlStr.endsWith('.bin') ||
        /\.(json|onnx|bin)($|\?)/.test(urlStr))
    ) {
      return new Response(null, {
        status: 404,
        statusText: 'SPA HTML Fallback Intercepted',
      });
    }

    return response;
  };
}

async function initKokoro(): Promise<boolean> {
  if (ttsInstance) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const useLocalModels =
        typeof import.meta !== 'undefined' &&
        (import.meta as any).env?.VITE_USE_LOCAL_MODELS === 'true';

      patchWorkerFetchForSpaFallback(useLocalModels);

      if (typeof self !== 'undefined' && 'caches' in self) {
        try {
          const cache = await self.caches.open('transformers-cache');
          const keys = await cache.keys();
          for (const req of keys) {
            if (req.url.includes('localhost') || req.url.includes('tauri.localhost')) {
              await cache.delete(req);
            } else {
              const res = await cache.match(req);
              if (res) {
                const ct = res.headers.get('content-type') || '';
                if (ct.includes('text/html')) {
                  await cache.delete(req);
                }
              }
            }
          }
        } catch {
          // Ignore if cache doesn't exist yet
        }
      }

      const kokoroModule = await import('kokoro-js');
      const { KokoroTTS } = kokoroModule;

      const canUseWebGPU = await checkWebGPUSupport();

      try {
        const { env } = await import('@huggingface/transformers');
        env.allowLocalModels = useLocalModels;
        env.allowRemoteModels = true;
        env.useBrowserCache =
          typeof self !== 'undefined' && 'caches' in self && Boolean(self.caches);

        if (env?.backends?.onnx?.wasm) {
          const hasSharedArrayBuffer =
            typeof SharedArrayBuffer !== 'undefined' &&
            (typeof self === 'undefined' || (self as any).crossOriginIsolated === true);
          const logicalCores =
            typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
          const physicalCoresEstimate = Math.max(
            1,
            Math.min(Math.floor(logicalCores / 2) || 1, 4),
          );
          const threads = hasSharedArrayBuffer ? physicalCoresEstimate : 1;

          (env.backends.onnx.wasm as any).numThreads = threads;
          (env.backends.onnx.wasm as any).simd = true;
          (env.backends.onnx.wasm as any).proxy = false;

          const hasLocalWasmFlag =
            typeof import.meta !== 'undefined' &&
            (import.meta as any).env?.VITE_USE_LOCAL_ONNX_WASM === 'true';

          if (hasLocalWasmFlag) {
            const baseUrl =
              (typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL) || '/';
            (env.backends.onnx.wasm as any).wasmPaths = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}wasm/`;
          }
        }
      } catch {
        // Ignore env configuration if unavailable
      }

      if (canUseWebGPU) {
        try {
          const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_REPO, {
            dtype: 'fp16',
            device: 'webgpu',
          });
          ttsInstance = tts;
          activeDevice = 'webgpu';
          await runSilentShaderWarmup(tts);
          return true;
        } catch {
          // WebGPU fallback to WASM
        }
      }

      const nav =
        typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorWithGPU) : undefined;
      const deviceMemory = nav?.deviceMemory || 8;
      const isMobile =
        typeof navigator !== 'undefined' &&
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
      const wasmDtype = deviceMemory <= 2 || isMobile ? 'q4' : 'q8';

      const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL_REPO, {
        dtype: wasmDtype,
        device: 'wasm',
      });
      ttsInstance = tts;
      activeDevice = 'wasm';
      await runSilentShaderWarmup(tts);
      return true;
    } catch (err) {
      console.warn('[KokoroWorker] Model initialization error:', err);
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

async function handleSynthesize(
  msg: Extract<WorkerInMessage, { type: 'SYNTHESIZE' }>,
  genId: number,
): Promise<void> {
  const { id, text, voice, speed } = msg;

  if (activeGenerationId !== genId || activeRequestId !== id) {
    return;
  }

  try {
    const isReady = await initKokoro();
    if (!isReady || !ttsInstance) {
      const errorRes: WorkerOutMessage = {
        type: 'SYNTHESIS_ERROR',
        id,
        error: 'Kokoro model failed to initialize in worker thread',
      };
      self.postMessage(errorRes);
      return;
    }

    if (activeGenerationId !== genId || activeRequestId !== id) {
      return;
    }

    const segments = splitTextForFastTTFA(text);
    for (const segment of segments) {
      if (activeGenerationId !== genId || activeRequestId !== id) {
        break;
      }

      const result = await ttsInstance.generate(segment, {
        voice: (voice as any) || 'af_heart',
        speed: speed || 1.0,
      });

      if (activeGenerationId !== genId || activeRequestId !== id) {
        break;
      }

      if (result) {
        const rawSamples: Float32Array | null =
          result.audio instanceof Float32Array
            ? result.audio
            : (result.audio?.audio as Float32Array | undefined) ||
              (result instanceof Float32Array ? result : null);

        if (rawSamples && rawSamples.length > 0) {
          const ownsBuffer =
            rawSamples.buffer instanceof ArrayBuffer &&
            rawSamples.byteOffset === 0 &&
            rawSamples.byteLength === rawSamples.buffer.byteLength;
          const samples = ownsBuffer ? rawSamples : new Float32Array(rawSamples);

          applyAntiClickEnvelopeJS(samples);

          const sampleRate = result.sampling_rate || result.audio?.sampling_rate || 24000;
          const chunkRes: WorkerOutMessage = {
            type: 'AUDIO_CHUNK',
            id,
            samples,
            sampleRate,
          };
          (self.postMessage as any)(chunkRes, [samples.buffer]);
        }
      }
    }

    if (activeGenerationId === genId && activeRequestId === id) {
      const doneRes: WorkerOutMessage = {
        type: 'SYNTHESIS_DONE',
        id,
      };
      self.postMessage(doneRes);
    }
  } catch (err: any) {
    if (activeGenerationId === genId && activeRequestId === id) {
      const errorRes: WorkerOutMessage = {
        type: 'SYNTHESIS_ERROR',
        id,
        error: err?.message || String(err),
      };
      self.postMessage(errorRes);
    }
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'INIT') {
    initKokoro().then((success) => {
      const res: WorkerOutMessage = {
        type: 'INIT_RESULT',
        success,
        device: activeDevice,
      };
      self.postMessage(res);
    });
    return;
  }

  if (msg.type === 'ABORT') {
    if (msg.id && activeRequestId === msg.id) {
      activeRequestId = null;
      activeGenerationId++;
    }
    return;
  }

  if (msg.type === 'UNLOAD') {
    activeRequestId = null;
    activeGenerationId++;
    ttsInstance = null;
    isWarmupCompleted = false;
    return;
  }

  if (msg.type === 'SYNTHESIZE') {
    activeRequestId = msg.id;
    const genId = ++activeGenerationId;
    synthesisChain = synthesisChain.then(() => handleSynthesize(msg, genId)).catch(() => {});
  }
});
