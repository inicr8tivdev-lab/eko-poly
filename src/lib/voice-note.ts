import {
  DEFAULT_VOICE_WAVEFORM,
  MAX_VOICE_NOTE_DATA_URL_LENGTH,
  MAX_VOICE_NOTE_SECONDS,
  sanitizeVoiceNote,
  type ChatVoiceNote,
} from "./chat";

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
] as const;

export function isVoiceRecordingSupported(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  for (const mime of PREFERRED_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      /* ignore unsupported checks */
    }
  }
  return "";
}

/** Resamples raw mic amplitude readings (0..1) into compact integer bar heights (16..100). */
export function sampleWaveformBars(samples: readonly number[], barCount = 20): number[] {
  if (samples.length === 0 || barCount <= 0) {
    return [...DEFAULT_VOICE_WAVEFORM].slice(0, Math.max(1, barCount));
  }
  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const start = Math.floor((i * samples.length) / barCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / barCount));
    let peak = 0;
    for (let j = start; j < end && j < samples.length; j++) {
      const val = samples[j] ?? 0;
      if (val > peak) peak = val;
    }
    const normalized = Math.round(16 + Math.min(1, Math.max(0, peak)) * 84);
    bars.push(normalized);
  }
  return bars;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read audio recording."));
    };
    reader.onerror = () => reject(new Error("Could not read audio recording."));
    reader.readAsDataURL(blob);
  });
}

export interface ActiveVoiceRecorder {
  stop: () => Promise<ChatVoiceNote>;
  cancel: () => void;
}

export interface VoiceRecorderCallbacks {
  onTick?: ((elapsedSec: number, level: number) => void) | undefined;
  onAutoStop?: ((note: ChatVoiceNote) => void) | undefined;
  onAutoStopError?: ((message: string) => void) | undefined;
}

export async function startVoiceRecorder(
  callbacks: VoiceRecorderCallbacks = {},
): Promise<ActiveVoiceRecorder> {
  if (!isVoiceRecordingSupported()) {
    throw new Error("Voice recording is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickSupportedAudioMimeType();

  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      audioBitsPerSecond: 24_000,
    });
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  const samples: number[] = [];
  const startedAt = Date.now();
  let cancelled = false;
  let stopped = false;

  // Optional live mic level meter via Web Audio AnalyserNode
  let analyserCtx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let timeDomain: Uint8Array<ArrayBuffer> | null = null;
  try {
    const Ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      analyserCtx = new Ctor();
      const source = analyserCtx.createMediaStreamSource(stream);
      analyser = analyserCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      timeDomain = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    }
  } catch {
    analyserCtx = null;
    analyser = null;
  }

  const releaseMedia = () => {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* ignore track stop failures */
      }
    }
    if (analyserCtx && analyserCtx.state !== "closed") {
      void analyserCtx.close().catch(() => {});
      analyserCtx = null;
    }
  };

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  let stopPromise: Promise<ChatVoiceNote> | null = null;

  const finalizeRecording = (): Promise<ChatVoiceNote> => {
    if (stopPromise) return stopPromise;
    stopPromise = new Promise<ChatVoiceNote>((resolve, reject) => {
      window.clearInterval(meterTimer);
      window.clearTimeout(autoStopTimer);

      if (cancelled) {
        releaseMedia();
        reject(new Error("Voice note cancelled."));
        return;
      }

      const finish = async () => {
        try {
          releaseMedia();
          const durationSec = Math.min(
            MAX_VOICE_NOTE_SECONDS,
            Math.max(0, (Date.now() - startedAt) / 1000),
          );
          if (durationSec < 0.35 || chunks.length === 0) {
            reject(new Error("Hold or record a little longer for a voice note."));
            return;
          }
          const blob = new Blob(chunks, {
            type: recorder.mimeType || mimeType || "audio/webm",
          });
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length > MAX_VOICE_NOTE_DATA_URL_LENGTH) {
            reject(new Error("Voice note is too large to send — try a shorter clip."));
            return;
          }
          const note = sanitizeVoiceNote({
            dataUrl,
            durationSec,
            waveform: sampleWaveformBars(samples, 20),
          });
          if (!note) {
            reject(new Error("Could not process that audio format in this browser."));
            return;
          }
          resolve(note);
        } catch (err) {
          reject(err instanceof Error ? err : new Error("Could not save voice note."));
        }
      };

      if (recorder.state === "inactive") {
        void finish();
        return;
      }

      recorder.onstop = () => {
        void finish();
      };
      recorder.onerror = () => {
        releaseMedia();
        reject(new Error("Recording failed. Please try again."));
      };
      try {
        recorder.stop();
      } catch (err) {
        releaseMedia();
        reject(err instanceof Error ? err : new Error("Could not stop recording."));
      }
    });
    return stopPromise;
  };

  const meterTimer = window.setInterval(() => {
    if (cancelled || stopped) return;
    let level = 0.25;
    if (analyser && timeDomain) {
      analyser.getByteTimeDomainData(timeDomain);
      let sumSquares = 0;
      for (let i = 0; i < timeDomain.length; i++) {
        const centered = ((timeDomain[i] ?? 128) - 128) / 128;
        sumSquares += centered * centered;
      }
      const rms = Math.sqrt(sumSquares / timeDomain.length);
      level = Math.min(1, rms * 3.2);
    }
    samples.push(level);
    const elapsedSec = Math.min(MAX_VOICE_NOTE_SECONDS, (Date.now() - startedAt) / 1000);
    callbacks.onTick?.(elapsedSec, level);
  }, 100);

  const autoStopTimer = window.setTimeout(() => {
    if (cancelled || stopped) return;
    stopped = true;
    void finalizeRecording().then(
      (note) => callbacks.onAutoStop?.(note),
      (err) =>
        callbacks.onAutoStopError?.(
          err instanceof Error ? err.message : "Could not save voice note.",
        ),
    );
  }, MAX_VOICE_NOTE_SECONDS * 1000);

  recorder.start(250);

  return {
    stop: () => {
      stopped = true;
      return finalizeRecording();
    },
    cancel: () => {
      cancelled = true;
      stopped = true;
      window.clearInterval(meterTimer);
      window.clearTimeout(autoStopTimer);
      try {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      } catch {
        /* ignore */
      }
      releaseMedia();
    },
  };
}
