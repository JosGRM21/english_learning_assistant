/**
 * LRU cache for decoded Web Audio buffers with both entry-count and total-sample RAM caps.
 */
export class AudioBufferCache {
  private readonly cache = new Map<string, AudioBuffer>();
  private currentSamples = 0;

  public static readonly MAX_ENTRIES = 60;
  // Maximum ~3 minutes of 24kHz mono Float32 audio (~17.2 MB RAM cap)
  public static readonly MAX_SAMPLES = 24000 * 180;
  public static readonly MAX_CACHEABLE_TEXT_LENGTH = 300;

  public static buildKey(text: string, voice: string, rate: number): string {
    const normalizedText = text.trim().replace(/\s+/g, ' ');
    return `${normalizedText}::${voice}::${rate.toFixed(2)}`;
  }

  public has(key: string): boolean {
    return this.cache.has(key);
  }

  public get(key: string): AudioBuffer | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    // Refresh recency order
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry;
  }

  public set(key: string, buffer: AudioBuffer): void {
    const existing = this.cache.get(key);
    if (existing) {
      this.currentSamples = Math.max(0, this.currentSamples - existing.length);
      this.cache.delete(key);
    }

    if (buffer.length > AudioBufferCache.MAX_SAMPLES / 2) {
      return;
    }

    while (
      this.cache.size > 0 &&
      (this.cache.size >= AudioBufferCache.MAX_ENTRIES ||
        this.currentSamples + buffer.length > AudioBufferCache.MAX_SAMPLES)
    ) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const oldestBuf = this.cache.get(oldestKey);
      if (oldestBuf) {
        this.currentSamples = Math.max(0, this.currentSamples - oldestBuf.length);
      }
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, buffer);
    this.currentSamples += buffer.length;
  }

  public static mergeBuffers(ctx: AudioContext, buffers: AudioBuffer[]): AudioBuffer | null {
    if (buffers.length === 0) return null;
    if (buffers.length === 1) return buffers[0];

    const totalLength = buffers.reduce((acc, b) => acc + b.length, 0);
    const sampleRate = buffers[0].sampleRate;
    const numberOfChannels = buffers[0].numberOfChannels;

    const merged = ctx.createBuffer(numberOfChannels, totalLength, sampleRate);
    for (let channel = 0; channel < numberOfChannels; channel++) {
      const channelData = merged.getChannelData(channel);
      let offset = 0;
      for (const b of buffers) {
        channelData.set(b.getChannelData(channel), offset);
        offset += b.length;
      }
    }
    return merged;
  }
}
