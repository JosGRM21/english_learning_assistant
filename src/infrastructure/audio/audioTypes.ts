export type AudioAccent = 'US' | 'UK';

export const ACCENT_VOICES: Record<AudioAccent, string> = {
  US: 'af_heart',
  UK: 'bf_emma',
} as const;

export function getVoiceForAccent(accent?: AudioAccent): string {
  if (accent === 'UK') return ACCENT_VOICES.UK;
  return ACCENT_VOICES.US;
}

export type BuildTargetTier =
  | 'avx512-native'
  | 'avx2-native'
  | 'avx-native'
  | 'sse42-native'
  | 'legacy-universal'
  | 'web';

export type ActiveTtsEngine =
  | 'native-avx512'
  | 'native-avx2'
  | 'native-avx'
  | 'native-sse42'
  | 'webgpu'
  | 'wasm'
  | 'webspeech';

export interface TtsDiagnostics {
  ready: boolean;
  tier: string;
  physical_cores: number;
  logical_cores: number;
  threads: number;
  allow_spinning: boolean;
  model_precision: string;
  model_size_bytes: number;
  model_dir: string;
  cached_voices: string[];
}

export interface NativeAudioChunkPayload {
  samples_bytes?: Uint8Array | number[];
  samples?: Float32Array | Uint8Array | number[];
  sample_rate: number;
  chunk_index: number;
  is_final: boolean;
}

export type NativeBinaryOrLegacyPayload = ArrayBuffer | Uint8Array | NativeAudioChunkPayload;

export interface IAudioService {
  speak(text: string, rate?: number, voice?: string): Promise<void>;
  prefetch?(text: string, rate?: number, voice?: string): Promise<void>;
  playFeedback(isCorrect: boolean): void;
  stop(): void;
  isBackendAvailable(): Promise<boolean>;
  getBackendVoices(): Promise<string[]>;
  getActiveDevice?(): 'webgpu' | 'wasm';
  getActiveEngine?(): Promise<ActiveTtsEngine>;
  getBuildTarget?(): Promise<BuildTargetTier>;
  getDiagnostics?(): Promise<TtsDiagnostics | null>;
  unloadBackend?(): Promise<void>;
}
