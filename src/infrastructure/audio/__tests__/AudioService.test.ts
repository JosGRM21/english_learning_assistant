import { describe, it, expect, vi, beforeEach } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { AudioService, decodeBinaryAudioPacket } from '../AudioService';
import { splitTextForFastTTFA, applyAntiClickEnvelopeJS } from '../kokoro.worker';

vi.mock('@tauri-apps/api/core', () => {
  class MockChannel<T = unknown> {
    public onmessage: ((data: T) => void) | null = null;
  }
  return {
    invoke: vi.fn(),
    Channel: MockChannel,
  };
});

function buildBinaryPcm16Packet(
  samples: number[],
  sampleRate = 24000,
  chunkIndex = 0,
  isFinal = true,
): ArrayBuffer {
  const buf = new ArrayBuffer(16 + samples.length * 2);
  const view = new DataView(buf);
  const flags = (isFinal ? 1 : 0) | (1 << 1);
  view.setUint32(0, sampleRate, true);
  view.setUint32(4, chunkIndex, true);
  view.setUint32(8, flags, true);
  view.setUint32(12, samples.length, true);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(16 + i * 2, Math.round(clamped * 32767), true);
  }
  return buf;
}

function createMockAudioContext() {
  const mockChannelData = new Float32Array(4);
  const copyToChannelMock = vi.fn();
  const mockAudioBuffer = {
    length: 4,
    numberOfChannels: 1,
    sampleRate: 24000,
    duration: 0.1,
    getChannelData: vi.fn().mockReturnValue(mockChannelData),
    copyToChannel: copyToChannelMock,
  } as unknown as AudioBuffer;

  const mockSource = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(function (this: any) {
      if (this.onended) this.onended();
    }),
    stop: vi.fn(),
    buffer: null,
    onended: null,
  };

  class MockAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    createBuffer = vi.fn().mockReturnValue(mockAudioBuffer);
    createBufferSource = vi.fn().mockReturnValue(mockSource);
    createGain = vi.fn().mockImplementation(() => ({
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }));
  }

  return { MockAudioContext, mockSource, copyToChannelMock };
}

describe('AudioService', () => {
  let audioService: AudioService;
  const mockInvoke = vi.mocked(invoke);

  beforeEach(() => {
    vi.clearAllMocks();
    delete (window as any).__TAURI_INTERNALS__;
    audioService = new AudioService();
  });

  it('instantiates correctly and detects environment', () => {
    expect(audioService).toBeDefined();
    expect(typeof audioService.isTauri).toBe('function');
    expect(audioService.isTauri()).toBe(false);
  });

  it('returns empty voices and not ready when outside Tauri', async () => {
    const ready = await audioService.isBackendAvailable();
    const voices = await audioService.getBackendVoices();
    expect(ready).toBe(false);
    expect(voices).toEqual([]);
  });

  it('reports web build target when outside Tauri', async () => {
    const target = await audioService.getBuildTarget?.();
    expect(target).toBe('web');
  });

  it('reports active engine as webspeech or wasm/webgpu when backend is not ready', async () => {
    const engine = await audioService.getActiveEngine?.();
    expect(['webspeech', 'wasm', 'webgpu']).toContain(engine);
  });

  it('falls back to Web Speech API when not running in Tauri', async () => {
    const cancelMock = vi.fn();
    const speakMock = vi.fn((utterance: SpeechSynthesisUtterance) => {
      if (utterance.onend) utterance.onend(new Event('end') as SpeechSynthesisEvent);
    });

    class MockSpeechSynthesisUtterance {
      public text: string;
      public lang = '';
      public rate = 1.0;
      public voice: any = null;
      public onend: ((ev: any) => any) | null = null;
      public onerror: ((ev: any) => any) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    // @ts-expect-error test mock
    window.SpeechSynthesisUtterance = MockSpeechSynthesisUtterance;
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        cancel: cancelMock,
        speak: speakMock,
        getVoices: () => [],
      },
    });

    await audioService.speak('test word', 1.0);
    expect(cancelMock).toHaveBeenCalled();
    expect(speakMock).toHaveBeenCalled();
  });

  it('stops speech synthesis without errors and invokes kokoro_stop in Tauri', () => {
    (window as any).__TAURI_INTERNALS__ = {};
    const cancelMock = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        cancel: cancelMock,
        speak: vi.fn(),
        getVoices: () => [],
      },
    });

    audioService.stop();
    expect(cancelMock).toHaveBeenCalled();
    expect(mockInvoke).toHaveBeenCalledWith('kokoro_stop');
  });

  it('exposes active device (wasm or webgpu)', () => {
    const device = audioService.getActiveDevice();
    expect(['wasm', 'webgpu']).toContain(device);
  });

  it('handles stop gracefully even when multiple invocations occur', () => {
    expect(() => {
      audioService.stop();
      audioService.stop();
    }).not.toThrow();
  });

  it('decodes raw binary 16-byte header + PCM16 LE ArrayBuffer packets cleanly', () => {
    const packet = buildBinaryPcm16Packet([0.5, -0.5, 0.25, -0.25], 24000, 1, true);
    const decoded = decodeBinaryAudioPacket(packet);
    expect(decoded).not.toBeNull();
    expect(decoded!.sampleRate).toBe(24000);
    expect(decoded!.samples.length).toBe(4);
    expect(decoded!.samples[0]).toBeCloseTo(0.5, 3);
    expect(decoded!.samples[1]).toBeCloseTo(-0.5, 3);
  });

  it('synthesizes via native backend using true binary ArrayBuffer IPC without kokoro_stop race', async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    const packet = buildBinaryPcm16Packet([0.1, -0.1, 0.2, -0.2], 24000, 0, true);

    mockInvoke.mockImplementation(async (cmd: string, args?: any) => {
      if (cmd === 'kokoro_is_ready') return true;
      if (cmd === 'get_build_target') return 'avx2-native';
      if (cmd === 'kokoro_synthesize_stream') {
        if (args?.onChunk?.onmessage) {
          args.onChunk.onmessage(packet);
        }
        return undefined;
      }
      return null;
    });

    const { MockAudioContext, copyToChannelMock } = createMockAudioContext();
    // @ts-expect-error test mock
    window.AudioContext = MockAudioContext;

    expect(await audioService.isBackendAvailable()).toBe(true);
    expect(await audioService.getBuildTarget?.()).toBe('avx2-native');
    expect(await audioService.getActiveEngine?.()).toBe('native-avx2');

    mockInvoke.mockClear();
    await audioService.speak('Hello binary zero-copy stream', 1.0);

    expect(copyToChannelMock).toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalledWith('kokoro_stop');
    expect(mockInvoke).toHaveBeenCalledWith(
      'kokoro_synthesize_stream',
      expect.objectContaining({
        text: 'Hello binary zero-copy stream',
        priority: 'interactive',
      }),
    );
  });

  it('maps avx512, avx2, avx, and sse42 build targets accurately', async () => {
    (window as any).__TAURI_INTERNALS__ = {};

    const cases = [
      { target: 'avx512-native', expectedTarget: 'avx512-native', expectedEngine: 'native-avx512' },
      { target: 'avx2-native', expectedTarget: 'avx2-native', expectedEngine: 'native-avx2' },
      { target: 'avx-native', expectedTarget: 'avx-native', expectedEngine: 'native-avx' },
      { target: 'sse42-native', expectedTarget: 'sse42-native', expectedEngine: 'native-sse42' },
    ] as const;

    for (const c of cases) {
      const svc = new AudioService();
      mockInvoke.mockImplementation(async (cmd: string) => {
        if (cmd === 'kokoro_is_ready') return true;
        if (cmd === 'get_build_target') return c.target;
        return null;
      });
      expect(await svc.getBuildTarget?.()).toBe(c.expectedTarget);
      expect(await svc.getActiveEngine?.()).toBe(c.expectedEngine);
    }
  });

  it('prefetches with priority="prefetch" and serves speak() from cache with zero IPC calls', async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    const packet = buildBinaryPcm16Packet([0.05, -0.05, 0.1, -0.1], 24000, 0, true);

    mockInvoke.mockImplementation(async (cmd: string, args?: any) => {
      if (cmd === 'kokoro_is_ready') return true;
      if (cmd === 'kokoro_synthesize_stream') {
        if (args?.onChunk?.onmessage) {
          args.onChunk.onmessage(packet);
        }
        return undefined;
      }
      return null;
    });

    const { MockAudioContext, mockSource } = createMockAudioContext();
    // @ts-expect-error test mock
    window.AudioContext = MockAudioContext;

    await audioService.prefetch('resilient', 1.0, 'af_heart');
    expect(mockInvoke).toHaveBeenCalledWith(
      'kokoro_synthesize_stream',
      expect.objectContaining({
        text: 'resilient',
        priority: 'prefetch',
      }),
    );
    expect(mockSource.start).not.toHaveBeenCalled();

    mockInvoke.mockClear();
    await audioService.speak('resilient', 1.0, 'af_heart');

    expect(mockInvoke).not.toHaveBeenCalledWith('kokoro_synthesize_stream', expect.anything());
    expect(mockSource.start).toHaveBeenCalledTimes(1);
  });

  it('splits long first sentences into shorter clauses and appends terminal punctuation', () => {
    const longSentence =
      'Although the international conference was postponed due to severe weather conditions, the research team continued working on the presentation.';
    const segments = splitTextForFastTTFA(longSentence);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments[0]).toContain('Although the international conference was postponed');

    expect(splitTextForFastTTFA('resilient')).toEqual(['resilient.']);
  });

  it('applies anti-click envelope smoothing to audio samples', () => {
    const samples = new Float32Array(2400).fill(1.0);
    applyAntiClickEnvelopeJS(samples);
    expect(samples[0]).toBeLessThan(0.01);
    expect(samples[samples.length - 1]).toBeLessThan(0.01);
    expect(samples[1200]).toBeCloseTo(1.0, 2);
  });
});
