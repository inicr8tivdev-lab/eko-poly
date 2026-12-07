import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isVoiceRecordingSupported,
  pickSupportedAudioMimeType,
  sampleWaveformBars,
  startVoiceRecorder,
} from "./voice-note";

describe("voice-note recording utilities", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("resamples raw amplitude readings into normalized bar heights", () => {
    expect(sampleWaveformBars([], 5)).toHaveLength(5);
    const bars = sampleWaveformBars([0, 0.25, 0.5, 1], 4);
    expect(bars).toEqual([16, 37, 58, 100]);
  });

  it("picks the first supported preferred audio mime type", () => {
    class MockRecorder {
      static isTypeSupported(type: string) {
        return type === "audio/webm";
      }
    }
    vi.stubGlobal("MediaRecorder", MockRecorder);
    expect(pickSupportedAudioMimeType()).toBe("audio/webm");
  });

  it("records audio via MediaRecorder, produces a ChatVoiceNote, and releases mic tracks", async () => {
    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;
    const getUserMedia = vi.fn(async () => fakeStream);

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });

    class MockMediaRecorder {
      static isTypeSupported(type: string) {
        return type === "audio/webm;codecs=opus";
      }
      mimeType = "audio/webm;codecs=opus";
      state: RecordingState = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;

      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({
          data: new Blob(["hello-audio"], { type: "audio/webm;codecs=opus" }),
        });
        this.onstop?.();
      }
    }

    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    expect(isVoiceRecordingSupported()).toBe(true);

    let fakeNow = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => fakeNow);

    const onTick = vi.fn();
    const recorder = await startVoiceRecorder({ onTick });
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });

    fakeNow += 2_600;
    const note = await recorder.stop();

    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(note.durationSec).toBe(2.6);
    expect(note.dataUrl).toMatch(/^data:audio\/webm/);
    expect(note.waveform?.length).toBe(20);
  });

  it("stops tracks cleanly when cancelled", async () => {
    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => fakeStream) },
    });

    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      mimeType = "audio/webm";
      state: RecordingState = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.onstop?.();
      }
    }

    vi.stubGlobal("MediaRecorder", MockMediaRecorder);
    const recorder = await startVoiceRecorder();
    recorder.cancel();
    expect(trackStop).toHaveBeenCalled();
  });
});
