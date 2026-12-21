export interface ActiveCaptureSession {
  stop: () => Promise<{
    audioBlob: Blob | null;
    audioUrl: string | null;
    durationSec: number;
  }>;
  isMicActive: boolean;
}

/**
 * Simple local-only MediaRecorder adapter for A/B self-listening.
 * Recordings stay strictly in RAM during the active session (never analyzed, uploaded, or saved to disk).
 */
export class WebAudioCaptureAdapter {
  public async startCapture(options?: { withMicrophone?: boolean }): Promise<ActiveCaptureSession> {
    const wantMic = options?.withMicrophone ?? true;
    const startMs = Date.now();

    if (
      !wantMic ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return {
        isMicActive: false,
        stop: async () => ({
          audioBlob: null,
          audioUrl: null,
          durationSec: Math.round((Date.now() - startMs) / 1000),
        }),
      };
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return {
        isMicActive: false,
        stop: async () => ({
          audioBlob: null,
          audioUrl: null,
          durationSec: Math.round((Date.now() - startMs) / 1000),
        }),
      };
    }

    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder | null = null;
    if (typeof MediaRecorder !== 'undefined') {
      try {
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.start(250);
      } catch {
        recorder = null;
      }
    }

    return {
      isMicActive: true,
      stop: async () => {
        const audioBlob = await new Promise<Blob | null>((resolve) => {
          if (!recorder || recorder.state === 'inactive') {
            resolve(chunks.length > 0 ? new Blob(chunks, { type: 'audio/webm' }) : null);
            return;
          }
          recorder.onstop = () => {
            resolve(
              chunks.length > 0
                ? new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' })
                : null,
            );
          };
          recorder.stop();
        });

        for (const track of stream.getTracks()) {
          track.stop();
        }

        const audioUrl = audioBlob ? URL.createObjectURL(audioBlob) : null;
        return {
          audioBlob,
          audioUrl,
          durationSec: Math.round((Date.now() - startMs) / 1000),
        };
      },
    };
  }
}
