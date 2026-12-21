//! Single-pass DSP and zero-unsafe binary packet encoder for Kokoro PCM audio.

/// Binary packet header flag indicating this chunk is the final segment of the stream.
pub const FLAG_IS_FINAL: u32 = 1 << 0;
/// Binary packet header flag indicating samples are encoded as Little-Endian PCM16 (`i16`).
pub const FLAG_PCM16_LE: u32 = 1 << 1;

/// Packet header size in bytes:
/// `[sample_rate: u32, chunk_index: u32, flags: u32, sample_count: u32]` (all Little-Endian).
pub const PACKET_HEADER_BYTES: usize = 16;

/// Trims leading and trailing near-silence (`|sample| < 0.005`, ~-46 dB) while retaining
/// natural micro-padding (12ms lead-in, 25ms tail-out) so speech attacks and releases stay smooth.
pub fn trim_silence(samples: &[f32], sample_rate: u32) -> &[f32] {
    if samples.is_empty() {
        return samples;
    }

    const THRESHOLD: f32 = 0.005;
    let first_voiced = samples
        .iter()
        .position(|&s| s.is_finite() && s.abs() >= THRESHOLD);

    let Some(first) = first_voiced else {
        // Pure silence: keep at most 40ms so brief pauses don't stall playback
        let max_keep = ((sample_rate as usize) * 40 / 1000).min(samples.len());
        return &samples[..max_keep];
    };

    let last = samples
        .iter()
        .rposition(|&s| s.is_finite() && s.abs() >= THRESHOLD)
        .unwrap_or(first);

    let lead_pad = (sample_rate as usize) * 12 / 1000;
    let tail_pad = (sample_rate as usize) * 25 / 1000;

    let start = first.saturating_sub(lead_pad);
    let end = (last + 1 + tail_pad).min(samples.len());
    &samples[start..end]
}

/// Encodes raw `f32` audio samples into a single Little-Endian binary IPC packet:
/// 16-byte header + PCM16 samples, performing silence trimming, gain scaling,
/// NaN/Inf sanitization, and cosine anti-click envelope in a single pass with zero `unsafe`.
pub fn encode_pcm16_packet(
    samples: &[f32],
    sample_rate: u32,
    chunk_index: u32,
    is_final: bool,
    gain: f32,
) -> Vec<u8> {
    let trimmed = trim_silence(samples, sample_rate);
    let total = trimmed.len();
    let ramp = if total >= 32 {
        60.min(total / 4)
    } else {
        0
    };
    let inv_ramp = if ramp > 0 {
        1.0f32 / (ramp as f32)
    } else {
        0.0f32
    };
    let apply_gain = (gain - 1.0).abs() > f32::EPSILON && gain.is_finite();

    let mut packet = Vec::with_capacity(PACKET_HEADER_BYTES + total * 2);
    let mut flags = FLAG_PCM16_LE;
    if is_final {
        flags |= FLAG_IS_FINAL;
    }

    packet.extend_from_slice(&sample_rate.to_le_bytes());
    packet.extend_from_slice(&chunk_index.to_le_bytes());
    packet.extend_from_slice(&flags.to_le_bytes());
    packet.extend_from_slice(&(total as u32).to_le_bytes());

    for (i, &raw) in trimmed.iter().enumerate() {
        let mut s = if raw.is_finite() { raw } else { 0.0 };
        if apply_gain {
            s *= gain;
        }
        if ramp > 0 {
            if i < ramp {
                let env = 0.5 * (1.0 - (std::f32::consts::PI * (i as f32) * inv_ramp).cos());
                s *= env;
            } else if i >= total - ramp {
                let tail_idx = total - 1 - i;
                let env =
                    0.5 * (1.0 - (std::f32::consts::PI * (tail_idx as f32) * inv_ramp).cos());
                s *= env;
            }
        }
        let clamped = s.clamp(-1.0, 1.0);
        let pcm16 = (clamped * 32767.0).round() as i16;
        packet.extend_from_slice(&pcm16.to_le_bytes());
    }

    packet
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trims_leading_and_trailing_silence_preserving_pads() {
        let mut samples = vec![0.0; 24000];
        for s in &mut samples[6000..12000] {
            *s = 0.5;
        }
        let trimmed = trim_silence(&samples, 24000);
        // 6000 voiced + 288 lead + 600 tail = 6888 samples
        assert_eq!(trimmed.len(), 6000 + 288 + 600);
    }

    #[test]
    fn encodes_valid_16_byte_header_and_pcm16_payload() {
        let mut samples = vec![0.5; 2400];
        samples[500] = f32::NAN;
        samples[501] = f32::INFINITY;

        let packet = encode_pcm16_packet(&samples, 24000, 2, true, 1.0);
        assert_eq!(packet.len(), 16 + 2400 * 2);

        let sr = u32::from_le_bytes(packet[0..4].try_into().unwrap());
        let idx = u32::from_le_bytes(packet[4..8].try_into().unwrap());
        let flags = u32::from_le_bytes(packet[8..12].try_into().unwrap());
        let count = u32::from_le_bytes(packet[12..16].try_into().unwrap());

        assert_eq!(sr, 24000);
        assert_eq!(idx, 2);
        assert_eq!(flags, FLAG_IS_FINAL | FLAG_PCM16_LE);
        assert_eq!(count, 2400);

        // First and last samples attenuated by anti-click cosine envelope
        let first_s = i16::from_le_bytes(packet[16..18].try_into().unwrap());
        let mid_s = i16::from_le_bytes(packet[16 + 1200 * 2..16 + 1200 * 2 + 2].try_into().unwrap());
        let nan_s = i16::from_le_bytes(packet[16 + 500 * 2..16 + 500 * 2 + 2].try_into().unwrap());
        let inf_s = i16::from_le_bytes(packet[16 + 501 * 2..16 + 501 * 2 + 2].try_into().unwrap());

        assert_eq!(first_s, 0);
        assert!((mid_s - 16384).abs() <= 2);
        assert_eq!(nan_s, 0);
        assert_eq!(inf_s, 0);
    }
}
