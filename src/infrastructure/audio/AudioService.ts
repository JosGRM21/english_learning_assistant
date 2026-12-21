import { invoke, Channel } from '@tauri-apps/api/core';
import { isTauri } from '@/shared/utils/platform';
import { KokoroEngine } from './KokoroEngine';
import { AudioBufferCache } from './AudioBufferCache';
import { decodeBinaryAudioPacket } from './audioPacketDecoder';
import {
  ACCENT_VOICES,
  getVoiceForAccent,
  type ActiveTtsEngine,
  type AudioAccent,
  type BuildTargetTier,
  type IAudioService,
  type NativeAudioChunkPayload,
  type NativeBinaryOrLegacyPayload,
  type TtsDiagnostics,
} from './audioTypes';

export {
  ACCENT_VOICES,
  decodeBinaryAudioPacket,
  getVoiceForAccent,
  type ActiveTtsEngine,
  type AudioAccent,
  type BuildTargetTier,
  type IAudioService,
  type NativeAudioChunkPayload,
  type NativeBinaryOrLegacyPayload,
  type TtsDiagnostics,
};

interface ActivePlaybackEntry {
  source: AudioBufferSourceNode;
  gain: GainNode | null;
}

export class AudioService implements IAudioService {
  private audioCtx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private activeSources: Set<ActivePlaybackEntry> = new Set();
  private readonly bufferCache = new AudioBufferCache();

  private currentAbortController: AbortController | null = null;
  private prefetchAbortController: AbortController | null = null;
  private isSynthesizingInteractive = false;
  private backendInitPromise: Promise<boolean> | null = null;
  private isNativeBackendReady: boolean | null = null;
  private cachedBuildTarget: Exclude<BuildTargetTier, 'web'> | null = null;
  private visibilityHandler: (() => void) | null = null;

  constructor() {
    this.scheduleStartupWarmup();
    this.setupVisibilityLifecycle();
  }

  /**
   * Defers TTS engine initialization to idle time so it does not compete with
   * SQLite migrations and corpus seeding. On native Tauri builds, never spawns
   * the WASM worker unless the hardware/build explicitly falls into `legacy-universal`.
   */
  private scheduleStartupWarmup(): void {
    if (typeof window === 'undefined' || import.meta.env?.MODE === 'test') {
      return;
    }

    const startTask = async () => {
      if (this.isTauri()) {
        const target = await this.getBuildTarget();
        const nativeReady = await this.initBackend().catch(() => false);
        if (!nativeReady && target === 'legacy-universal') {
          KokoroEngine.warmup();
        }
      } else {
        KokoroEngine.warmup();
      }
    };

    if (typeof (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback === 'function') {
      (
        window as unknown as {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void;
        }
      ).requestIdleCallback(
        () => {
          void startTask();
        },
        { timeout: 2000 },
      );
    } else {
      setTimeout(() => {
        void startTask();
      }, 800);
    }
  }

  private setupVisibilityLifecycle(): void {
    if (typeof document === 'undefined' || import.meta.env?.MODE === 'test') {
      return;
    }
    this.visibilityHandler = () => {
      if (
        document.visibilityState === 'hidden' &&
        this.activeSources.size === 0 &&
        this.audioCtx &&
        this.audioCtx.state === 'running'
      ) {
        this.audioCtx.suspend().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  public dispose(): void {
    this.stop();
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.masterGainNode = null;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        try {
          this.audioCtx = new AudioCtxClass({ sampleRate: 24000, latencyHint: 'interactive' });
        } catch {
          this.audioCtx = new AudioCtxClass();
        }

        if (this.audioCtx && typeof this.audioCtx.createGain === 'function') {
          try {
            this.masterGainNode = this.audioCtx.createGain();
            if (this.masterGainNode?.gain) {
              if (typeof this.masterGainNode.gain.setValueAtTime === 'function') {
                this.masterGainNode.gain.setValueAtTime(1.0, this.audioCtx.currentTime || 0);
              } else {
                this.masterGainNode.gain.value = 1.0;
              }
            }
            this.masterGainNode.connect?.(this.audioCtx.destination);
          } catch {
            this.masterGainNode = null;
          }
        }
      }
    }
    return this.audioCtx;
  }

  public isTauri(): boolean {
    return isTauri();
  }

  public async isBackendAvailable(): Promise<boolean> {
    if (!this.isTauri()) {
      this.isNativeBackendReady = false;
      return false;
    }
    if (this.isNativeBackendReady === true) {
      return true;
    }
    try {
      const ready = await invoke<boolean>('kokoro_is_ready');
      this.isNativeBackendReady = Boolean(ready);
      return this.isNativeBackendReady;
    } catch {
      return false;
    }
  }

  public async initBackend(): Promise<boolean> {
    if (!this.isTauri()) return false;
    if (this.isNativeBackendReady === true) return true;
    if (this.backendInitPromise) return this.backendInitPromise;

    this.backendInitPromise = (async () => {
      try {
        const ready = await invoke<boolean>('kokoro_init');
        this.isNativeBackendReady = Boolean(ready);
        return this.isNativeBackendReady;
      } catch (e) {
        console.warn('Failed to initialize Kokoro backend:', e);
        this.isNativeBackendReady = false;
        return false;
      } finally {
        this.backendInitPromise = null;
      }
    })();

    return this.backendInitPromise;
  }

  public async unloadBackend(): Promise<void> {
    if (!this.isTauri()) return;
    this.isNativeBackendReady = false;
    try {
      await invoke<void>('kokoro_unload');
    } catch {
      // ignore unload failure
    }
  }

  public async getDiagnostics(): Promise<TtsDiagnostics | null> {
    if (!this.isTauri()) return null;
    try {
      return await invoke<TtsDiagnostics>('kokoro_get_diagnostics');
    } catch {
      return null;
    }
  }

  public getActiveDevice(): 'webgpu' | 'wasm' {
    return KokoroEngine.getActiveDevice();
  }

  public async getBuildTarget(): Promise<BuildTargetTier> {
    if (!this.isTauri()) return 'web';
    if (this.cachedBuildTarget) return this.cachedBuildTarget;
    try {
      const target = await invoke<string>('get_build_target');
      if (target === 'avx512-native' || target.includes('avx512')) {
        this.cachedBuildTarget = 'avx512-native';
      } else if (target === 'avx2-native' || target.includes('avx2')) {
        this.cachedBuildTarget = 'avx2-native';
      } else if (target === 'avx-native' || target.includes('avx')) {
        this.cachedBuildTarget = 'avx-native';
      } else if (target === 'sse42-native' || target.includes('sse42')) {
        this.cachedBuildTarget = 'sse42-native';
      } else {
        this.cachedBuildTarget = 'legacy-universal';
      }
      return this.cachedBuildTarget;
    } catch {
      return 'legacy-universal';
    }
  }

  public async getActiveEngine(): Promise<ActiveTtsEngine> {
    let isNativeReady = await this.isBackendAvailable();
    if (!isNativeReady && this.isTauri()) {
      isNativeReady = await this.initBackend();
    }
    if (isNativeReady) {
      const target = await this.getBuildTarget();
      switch (target) {
        case 'avx512-native':
          return 'native-avx512';
        case 'avx2-native':
          return 'native-avx2';
        case 'avx-native':
          return 'native-avx';
        case 'sse42-native':
          return 'native-sse42';
        default:
          return 'native-sse42';
      }
    }

    if (KokoroEngine.isReady()) {
      return KokoroEngine.getActiveDevice();
    }
    return 'webspeech';
  }

  public async getBackendVoices(): Promise<string[]> {
    if (!this.isTauri()) return [];
    try {
      const voices = await invoke<string[]>('kokoro_get_voices');
      if (voices && voices.length > 0) return voices;
    } catch {
      // ignore fallback
    }
    return [
      'af_heart',
      'af_sky',
      'af_bella',
      'af_nicole',
      'af_sarah',
      'am_adam',
      'am_michael',
      'bf_emma',
      'bf_isabella',
      'bm_george',
      'bm_lewis',
    ];
  }

  private createAudioBufferFromFloat32(
    ctx: AudioContext,
    floatSamples: Float32Array<ArrayBuffer>,
    sampleRate: number,
  ): AudioBuffer | null {
    const sampleCount = floatSamples.length;
    if (sampleCount === 0) return null;

    const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate || 24000);
    if (typeof audioBuffer.copyToChannel === 'function') {
      audioBuffer.copyToChannel(floatSamples, 0);
    } else {
      const channelData = audioBuffer.getChannelData(0);
      channelData.set(floatSamples);
    }
    return audioBuffer;
  }

  /**
   * Speaks the provided text using Kokoro-ONNX with gapless sentence streaming and overlapping
   * synthesis, with automatic fallback to Web Speech API if Kokoro is unavailable.
   */
  public async speak(text: string, rate = 1.0, voice = 'af_heart'): Promise<void> {
    const trimmed = text.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;

    // Abort any low-priority prefetch and ongoing local playback.
    // Note: Do NOT call kokoro_stop fire-and-forget here; interactive `kokoro_synthesize_stream`
    // atomically increments `active_generation_id` in Rust without racing against itself.
    if (this.prefetchAbortController) {
      this.prefetchAbortController.abort();
      this.prefetchAbortController = null;
    }
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }
    this.stopLocalPlayback();

    const abortController = new AbortController();
    this.currentAbortController = abortController;
    const { signal } = abortController;

    const cacheKey = AudioBufferCache.buildKey(trimmed, voice, rate);
    const cachedBuffer = this.bufferCache.get(cacheKey);
    if (cachedBuffer) {
      await this.playAudioBuffer(cachedBuffer, signal);
      return;
    }

    const canCacheText = trimmed.length <= AudioBufferCache.MAX_CACHEABLE_TEXT_LENGTH;

    // 1. Primary: Native Multi-SIMD Streaming Engine in Rust backend
    this.isSynthesizingInteractive = true;
    try {
      let isNativeReady = await this.isBackendAvailable();
      if (!isNativeReady && this.isTauri()) {
        isNativeReady = await this.initBackend();
      }

      if (isNativeReady) {
        const ctx = this.getAudioContext();
        if (ctx) {
          await this.consumeAudioStream({
            ctx,
            signal,
            startProducer: ({ pushDecoded, markDone, setError }) => {
              const onChunkChannel = new Channel<NativeBinaryOrLegacyPayload>();
              onChunkChannel.onmessage = (payload: NativeBinaryOrLegacyPayload) => {
                if (signal.aborted) return;
                const decoded = decodeBinaryAudioPacket(payload);
                if (!decoded || decoded.samples.length === 0) return;
                pushDecoded(decoded.samples, decoded.sampleRate);
              };

              invoke<void>('kokoro_synthesize_stream', {
                text: trimmed,
                voice,
                speed: rate,
                priority: 'interactive',
                onChunk: onChunkChannel,
              })
                .catch((err) => {
                  setError(err);
                })
                .finally(() => {
                  markDone();
                });
            },
            onComplete: (collectedBuffers) => {
              if (canCacheText && collectedBuffers.length > 0) {
                const mergedBuffer = AudioBufferCache.mergeBuffers(ctx, collectedBuffers);
                if (mergedBuffer) {
                  this.bufferCache.set(cacheKey, mergedBuffer);
                }
              }
            },
          });
          return;
        }
      }
    } catch (nativeErr) {
      console.warn(
        '[AudioService] Native SIMD streaming synthesis unavailable, falling back:',
        nativeErr,
      );
    } finally {
      this.isSynthesizingInteractive = false;
    }

    if (signal.aborted) return;

    // 2. Secondary (Web or legacy-universal Tauri builds without native SIMD): Kokoro Web Worker
    const shouldTryWebWorker =
      !this.isTauri() || (await this.getBuildTarget()) === 'legacy-universal';
    const ctx = shouldTryWebWorker ? this.getAudioContext() : null;
    if (ctx) {
      try {
        if (!KokoroEngine.isReady()) {
          KokoroEngine.warmup();
          let timeoutId: ReturnType<typeof setTimeout> | null = null;
          const quickReady = await Promise.race([
            KokoroEngine.init(),
            new Promise<boolean>((resolve) => {
              timeoutId = setTimeout(() => resolve(false), 15000);
            }),
          ]).finally(() => {
            if (timeoutId) clearTimeout(timeoutId);
          });

          if (!quickReady) {
            throw new Error(
              'Kokoro client worker initializing; falling back to instant Web Speech',
            );
          }
        }

        await this.consumeAudioStream({
          ctx,
          signal,
          startProducer: ({ pushDecoded, markDone, setError }) => {
            KokoroEngine.synthesizeStream(trimmed, {
              voice,
              speed: rate,
              signal,
              onChunk: (chunk) => {
                if (signal.aborted) return;
                const decoded = decodeBinaryAudioPacket({
                  samples: chunk.samples,
                  sample_rate: chunk.sampleRate || 24000,
                  chunk_index: 0,
                  is_final: false,
                });
                if (!decoded || decoded.samples.length === 0) return;
                pushDecoded(decoded.samples, decoded.sampleRate);
              },
            })
              .catch((err) => {
                setError(err);
              })
              .finally(() => {
                markDone();
              });
          },
          onComplete: (collectedBuffers) => {
            if (canCacheText && collectedBuffers.length > 0) {
              const mergedBuffer = AudioBufferCache.mergeBuffers(ctx, collectedBuffers);
              if (mergedBuffer) {
                this.bufferCache.set(cacheKey, mergedBuffer);
              }
            }
          },
        });
        return;
      } catch (err) {
        console.warn(
          '[AudioService] Kokoro-ONNX worker synthesis unavailable, falling back to Web Speech:',
          err,
        );
      }
    }

    if (signal.aborted) return;

    // 3. Fallback: Web Speech API
    await this.speakWebSpeech(trimmed, rate, signal, voice);
  }

  /**
   * Low-priority background synthesis for the upcoming SRS flashcard (0ms TTFA on reveal).
   * Yields immediately if interactive speech is playing or synthesizing.
   */
  public async prefetch(text: string, rate = 1.0, voice = 'af_heart'): Promise<void> {
    const trimmed = text.trim().replace(/\s+/g, ' ');
    if (!trimmed || trimmed.length > AudioBufferCache.MAX_CACHEABLE_TEXT_LENGTH) return;

    const cacheKey = AudioBufferCache.buildKey(trimmed, voice, rate);
    if (this.bufferCache.has(cacheKey)) return;

    if (this.activeSources.size > 0 || this.isSynthesizingInteractive) return;

    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (this.prefetchAbortController) {
      this.prefetchAbortController.abort();
    }
    const controller = new AbortController();
    this.prefetchAbortController = controller;
    const { signal } = controller;

    const collectedBuffers: AudioBuffer[] = [];

    try {
      const isNativeReady = await this.isBackendAvailable();
      if (signal.aborted || this.activeSources.size > 0 || this.isSynthesizingInteractive) return;

      if (isNativeReady) {
        await new Promise<void>((resolve, reject) => {
          const onChunkChannel = new Channel<NativeBinaryOrLegacyPayload>();
          onChunkChannel.onmessage = (payload: NativeBinaryOrLegacyPayload) => {
            if (signal.aborted) return;
            const decoded = decodeBinaryAudioPacket(payload);
            if (!decoded) return;
            const buf = this.createAudioBufferFromFloat32(ctx, decoded.samples, decoded.sampleRate);
            if (buf) collectedBuffers.push(buf);
          };

          invoke<void>('kokoro_synthesize_stream', {
            text: trimmed,
            voice,
            speed: rate,
            priority: 'prefetch',
            onChunk: onChunkChannel,
          })
            .then(() => resolve())
            .catch(reject);
        });
      } else if (KokoroEngine.isReady()) {
        await KokoroEngine.synthesizeStream(trimmed, {
          voice,
          speed: rate,
          signal,
          onChunk: (chunk) => {
            if (signal.aborted) return;
            const decoded = decodeBinaryAudioPacket({
              samples: chunk.samples,
              sample_rate: chunk.sampleRate || 24000,
              chunk_index: 0,
              is_final: false,
            });
            if (!decoded) return;
            const buf = this.createAudioBufferFromFloat32(ctx, decoded.samples, decoded.sampleRate);
            if (buf) collectedBuffers.push(buf);
          },
        });
      }

      if (!signal.aborted && collectedBuffers.length > 0) {
        const merged = AudioBufferCache.mergeBuffers(ctx, collectedBuffers);
        if (merged) {
          this.bufferCache.set(cacheKey, merged);
        }
      }
    } catch {
      // Prefetch errors are silent
    } finally {
      if (this.prefetchAbortController === controller) {
        this.prefetchAbortController = null;
      }
    }
  }

  private connectSourceWithGain(
    ctx: AudioContext,
    source: AudioBufferSourceNode,
  ): ActivePlaybackEntry {
    let sourceGain: GainNode | null = null;
    if (typeof ctx.createGain === 'function') {
      try {
        sourceGain = ctx.createGain();
        if (sourceGain?.gain) {
          if (typeof sourceGain.gain.setValueAtTime === 'function') {
            sourceGain.gain.setValueAtTime(1.0, ctx.currentTime || 0);
          } else {
            sourceGain.gain.value = 1.0;
          }
        }
        source.connect(sourceGain);
        if (this.masterGainNode) {
          sourceGain.connect(this.masterGainNode);
        } else {
          sourceGain.connect(ctx.destination);
        }
      } catch {
        sourceGain = null;
      }
    }
    if (!sourceGain) {
      if (this.masterGainNode) {
        source.connect(this.masterGainNode);
      } else {
        source.connect(ctx.destination);
      }
    }
    return { source, gain: sourceGain };
  }

  private async consumeAudioStream(options: {
    ctx: AudioContext;
    signal: AbortSignal;
    startProducer: (controllers: {
      pushDecoded: (samples: Float32Array<ArrayBuffer>, sampleRate: number) => void;
      markDone: () => void;
      setError: (err: unknown) => void;
    }) => void;
    onComplete?: (collectedBuffers: AudioBuffer[]) => void;
  }): Promise<void> {
    const { ctx, signal, startProducer, onComplete } = options;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (signal.aborted) return;

    const collectedBuffers: AudioBuffer[] = [];
    let isProducerDone = false;
    let producerError: unknown = null;
    let inFlightCount = 0;
    let nextStartTime = ctx.currentTime || 0;

    let resolveStreamCompletion: (() => void) | null = null;
    const checkStreamFinished = () => {
      if ((isProducerDone && inFlightCount === 0) || signal.aborted) {
        if (resolveStreamCompletion) {
          const cb = resolveStreamCompletion;
          resolveStreamCompletion = null;
          cb();
        }
      }
    };

    const scheduleBufferGapless = (audioBuffer: AudioBuffer) => {
      if (signal.aborted) return;

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      const entry = this.connectSourceWithGain(ctx, source);

      this.activeSources.add(entry);
      inFlightCount++;

      let cleaned = false;
      const cleanupNode = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeSources.delete(entry);
        source.disconnect?.();
        entry.gain?.disconnect?.();
        inFlightCount = Math.max(0, inFlightCount - 1);
        checkStreamFinished();
      };

      source.onended = cleanupNode;

      const now = ctx.currentTime || 0;
      const startAt = Math.max(now, nextStartTime);
      const duration =
        audioBuffer.duration || audioBuffer.length / (audioBuffer.sampleRate || 24000);
      nextStartTime = startAt + duration;

      try {
        source.start(startAt);
      } catch {
        cleanupNode();
      }
    };

    const onAbort = () => {
      this.stopLocalPlayback();
      checkStreamFinished();
    };
    signal.addEventListener('abort', onAbort, { once: true });

    const pushDecoded = (samples: Float32Array<ArrayBuffer>, sampleRate: number) => {
      if (signal.aborted) return;
      const audioBuffer = this.createAudioBufferFromFloat32(ctx, samples, sampleRate);
      if (!audioBuffer) return;

      collectedBuffers.push(audioBuffer);
      scheduleBufferGapless(audioBuffer);
    };

    const markDone = () => {
      isProducerDone = true;
      checkStreamFinished();
    };

    const setError = (err: unknown) => {
      producerError = err;
    };

    startProducer({ pushDecoded, markDone, setError });

    if (!(isProducerDone && inFlightCount === 0) && !signal.aborted) {
      await new Promise<void>((resolve) => {
        resolveStreamCompletion = resolve;
        checkStreamFinished();
      });
    }

    signal.removeEventListener('abort', onAbort);

    if (signal.aborted) return;

    if (producerError && collectedBuffers.length === 0) {
      throw producerError;
    }

    onComplete?.(collectedBuffers);
  }

  private async playAudioBuffer(buffer: AudioBuffer, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (signal?.aborted) return;

    this.stopLocalPlayback();

    return new Promise((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const entry = this.connectSourceWithGain(ctx, source);

      this.activeSources.add(entry);

      let cleanedUp = false;
      const cleanup = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        this.activeSources.delete(entry);
        source.disconnect?.();
        entry.gain?.disconnect?.();
        resolve();
      };

      const onAbort = () => {
        this.stopLocalPlayback();
        cleanup();
      };

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      source.onended = () => {
        if (signal) {
          signal.removeEventListener('abort', onAbort);
        }
        cleanup();
      };

      try {
        source.start(0);
      } catch {
        cleanup();
      }
    });
  }

  private async speakWebSpeech(
    text: string,
    rate: number,
    signal?: AbortSignal,
    voice?: string,
  ): Promise<void> {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined' ||
      signal?.aborted
    ) {
      return;
    }

    return new Promise((resolve) => {
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      const isUk = Boolean(
        voice &&
          (voice.startsWith('bf_') ||
            voice.startsWith('bm_') ||
            voice.toLowerCase().includes('uk') ||
            voice.toLowerCase().includes('gb')),
      );
      utterance.lang = isUk ? 'en-GB' : 'en-US';
      utterance.rate = Math.max(0.5, Math.min(2.0, rate));

      const voices = window.speechSynthesis.getVoices();
      const targetLang = isUk ? 'en-GB' : 'en-US';
      const englishVoice =
        voices.find(
          (v) =>
            v.lang.startsWith(targetLang) &&
            (v.name.includes('Natural') || v.name.includes('Neural') || v.name.includes('Google')),
        ) ||
        voices.find((v) => v.lang.startsWith(targetLang)) ||
        voices.find((v) => v.lang.startsWith('en'));

      if (englishVoice) {
        utterance.voice = englishVoice;
      }

      let settled = false;
      const finish = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            window.speechSynthesis.cancel();
            finish();
          },
          { once: true },
        );
      }

      utterance.onend = () => finish();
      utterance.onerror = () => finish();

      window.speechSynthesis.speak(utterance);
    });
  }

  public playFeedback(isCorrect: boolean): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.connect(gain);
      if (this.masterGainNode) {
        gain.connect(this.masterGainNode);
      } else {
        gain.connect(ctx.destination);
      }

      if (isCorrect) {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(880.0, now + 0.12);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.start(now);
        osc.stop(now + 0.35);
      } else {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220.0, now);
        osc.frequency.exponentialRampToValueAtTime(140.0, now + 0.2);

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc.start(now);
        osc.stop(now + 0.28);
      }
    } catch {
      // Audio autoplay policy or headless fallback
    }
  }

  /**
   * Smoothly stops active Web Audio sources using per-source gain ramps (6ms)
   * without touching `masterGainNode` or sending redundant `kokoro_stop` IPC.
   */
  private stopLocalPlayback(): void {
    const now = this.audioCtx?.currentTime || 0;
    const entries = Array.from(this.activeSources);
    this.activeSources.clear();

    for (const entry of entries) {
      const { source, gain } = entry;
      let scheduledStop = false;

      if (
        gain?.gain &&
        typeof gain.gain.setValueAtTime === 'function' &&
        typeof gain.gain.linearRampToValueAtTime === 'function' &&
        this.audioCtx?.state === 'running'
      ) {
        try {
          gain.gain.cancelScheduledValues?.(now);
          gain.gain.setValueAtTime(gain.gain.value ?? 1.0, now);
          gain.gain.linearRampToValueAtTime(0.0001, now + 0.006);
          source.stop(now + 0.008);
          scheduledStop = true;
          setTimeout(() => {
            try {
              source.disconnect?.();
              gain.disconnect?.();
            } catch {
              // ignore
            }
          }, 25);
        } catch {
          scheduledStop = false;
        }
      }

      if (!scheduledStop) {
        try {
          source.stop();
        } catch {
          // ignore if already stopped
        }
        try {
          source.disconnect?.();
          gain?.disconnect?.();
        } catch {
          // ignore
        }
      }
    }
  }

  public stop(): void {
    if (this.prefetchAbortController) {
      this.prefetchAbortController.abort();
      this.prefetchAbortController = null;
    }
    if (this.currentAbortController) {
      this.currentAbortController.abort();
      this.currentAbortController = null;
    }
    this.stopLocalPlayback();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.isTauri()) {
      try {
        const res = invoke('kokoro_stop');
        if (res && typeof (res as Promise<unknown>).catch === 'function') {
          (res as Promise<unknown>).catch(() => {});
        }
      } catch {
        // ignore
      }
    }
  }
}
