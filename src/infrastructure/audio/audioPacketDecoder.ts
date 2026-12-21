import type { NativeBinaryOrLegacyPayload } from './audioTypes';

const BINARY_HEADER_BYTES = 16;
const FLAG_PCM16_LE = 1 << 1;

/**
 * Decodes either a raw binary IPC packet (`[sample_rate, chunk_index, flags, sample_count] + PCM16 LE`)
 * or a legacy/worker payload into a Web Audio compatible `Float32Array<ArrayBuffer>`.
 */
export function decodeBinaryAudioPacket(
  packet: NativeBinaryOrLegacyPayload,
): { samples: Float32Array<ArrayBuffer>; sampleRate: number } | null {
  if (!packet) return null;

  if (packet instanceof ArrayBuffer || packet instanceof Uint8Array) {
    const byteLength = packet.byteLength;
    if (byteLength < BINARY_HEADER_BYTES) return null;

    const buffer = packet instanceof ArrayBuffer ? packet : packet.buffer;
    const byteOffset = packet instanceof ArrayBuffer ? 0 : packet.byteOffset;
    const view = new DataView(buffer, byteOffset, byteLength);

    const sampleRate = view.getUint32(0, true) || 24000;
    const flags = view.getUint32(8, true);
    const sampleCount = view.getUint32(12, true);

    if ((flags & FLAG_PCM16_LE) !== 0 && byteLength >= BINARY_HEADER_BYTES + sampleCount * 2) {
      const floatSamples = new Float32Array(sampleCount);
      let pos = BINARY_HEADER_BYTES;
      for (let i = 0; i < sampleCount; i++) {
        floatSamples[i] = view.getInt16(pos, true) / 32768.0;
        pos += 2;
      }
      return { samples: floatSamples, sampleRate };
    }

    // Fallback: raw Float32 bytes without header
    const alignedCount = Math.floor(byteLength / 4);
    const floatSamples = new Float32Array(alignedCount);
    for (let i = 0; i < alignedCount; i++) {
      const val = view.getFloat32(i * 4, true);
      floatSamples[i] = Number.isFinite(val) ? Math.max(-1.0, Math.min(1.0, val)) : 0;
    }
    return { samples: floatSamples, sampleRate: 24000 };
  }

  // Legacy/WebWorker structured chunk payload
  const raw = packet.samples_bytes ?? packet.samples;
  if (!raw) return null;
  const sampleRate = packet.sample_rate || 24000;

  if (raw instanceof Float32Array) {
    if (raw.buffer instanceof ArrayBuffer) {
      return { samples: raw as Float32Array<ArrayBuffer>, sampleRate };
    }
    const copy = new Float32Array(raw.length);
    copy.set(raw);
    return { samples: copy, sampleRate };
  }

  if (raw instanceof Uint8Array) {
    if (
      raw.buffer instanceof ArrayBuffer &&
      raw.byteOffset % 4 === 0 &&
      raw.byteLength % 4 === 0
    ) {
      return {
        samples: new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4),
        sampleRate,
      };
    }
    const aligned = new Uint8Array(raw.byteLength);
    aligned.set(raw);
    return { samples: new Float32Array(aligned.buffer), sampleRate };
  }

  const len = raw.length || 0;
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const s = raw[i];
    out[i] = Number.isFinite(s) ? Math.max(-1.0, Math.min(1.0, s)) : 0;
  }
  return { samples: out, sampleRate };
}
