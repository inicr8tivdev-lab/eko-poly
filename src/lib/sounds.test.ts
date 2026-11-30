import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, reduce } from "@/game/engine";
import {
  CHAT_NOTIFICATION_SOUND_SRC,
  clearPendingSounds,
  detectGameSounds,
  isSoundEnabled,
  playSound,
  setSoundEnabled,
} from "./sounds";

function makeAudioMock() {
  const start = vi.fn();
  const stop = vi.fn();
  const connect = vi.fn();
  const osc = {
    type: "sine",
    frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect,
    start,
    stop,
  };
  const gain = {
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect,
  };
  const bufferSrc = { buffer: null, connect, start };
  const filter = { type: "bandpass", frequency: { value: 0 }, Q: { value: 0 }, connect };
  const ctx = {
    state: "running",
    currentTime: 0,
    sampleRate: 44100,
    destination: {},
    resume: vi.fn(async () => {}),
    createOscillator: vi.fn(() => osc),
    createGain: vi.fn(() => gain),
    createBuffer: vi.fn((_c: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    })),
    createBufferSource: vi.fn(() => bufferSrc),
    createBiquadFilter: vi.fn(() => filter),
  };
  activeCtx = ctx;
  return { ctx, start };
}

let activeCtx: ReturnType<typeof makeAudioMock>["ctx"] | null = null;

describe("sounds", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearPendingSounds();
    if (activeCtx) {
      activeCtx.state = "closed";
      activeCtx = null;
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("persists sound toggle state in localStorage and skips audio when muted", () => {
    const { ctx, start } = makeAudioMock();
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return ctx;
      }),
    );

    expect(isSoundEnabled()).toBe(true);
    playSound("roll");
    expect(start).toHaveBeenCalled();

    start.mockClear();
    setSoundEnabled(false);
    expect(isSoundEnabled()).toBe(false);
    playSound("rent");
    expect(start).not.toHaveBeenCalled();

    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
    playSound("rent");
    expect(start).toHaveBeenCalled();
  });

  it("detects landing, rent collection, buying, and passing GO from state transitions", () => {
    const s0 = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);

    // Roll 1 -> lands on unowned Mushin (index 1)
    const s1 = reduce(s0, { type: "roll", dice: [0, 1] });
    expect(detectGameSounds(s0, s1)).toEqual(["land"]);
    expect(detectGameSounds(s0, s1, { includeRemoteRoll: true })).toEqual(["roll", "land"]);

    // Buy Mushin
    const s2 = reduce(s1, { type: "buy" });
    expect(detectGameSounds(s1, s2)).toEqual(["buy"]);

    // End turn -> next player
    const s3 = reduce(s2, { type: "endTurn" });
    expect(detectGameSounds(s2, s3)).toEqual(["turn"]);

    // Player 2 rolls 1 -> lands on Ada's Mushin and pays rent
    const s4 = reduce(s3, { type: "roll", dice: [0, 1] });
    expect(detectGameSounds(s3, s4)).toEqual(["rent"]);
  });

  it("plays the custom notification MP3 for chat messages and @mentions, with chime fallback", async () => {
    const { ctx, start } = makeAudioMock();
    vi.stubGlobal(
      "AudioContext",
      vi.fn(function () {
        return ctx;
      }),
    );

    const played: Array<{ src: string; volume: number }> = [];
    const playMock = vi.fn(() => Promise.resolve());
    class MockAudio {
      src: string;
      volume = 1;
      play = playMock;
      constructor(src: string) {
        this.src = src;
        played.push(this);
      }
    }
    vi.stubGlobal("Audio", MockAudio);

    playSound("chat");
    expect(played).toHaveLength(1);
    expect(played[0]?.src).toBe(CHAT_NOTIFICATION_SOUND_SRC);
    expect(played[0]?.volume).toBe(0.85);
    expect(playMock).toHaveBeenCalledTimes(1);

    playSound("chatMention");
    expect(played).toHaveLength(2);
    expect(played[1]?.src).toBe(CHAT_NOTIFICATION_SOUND_SRC);
    expect(played[1]?.volume).toBe(1);
    expect(playMock).toHaveBeenCalledTimes(2);

    // If browser blocks Audio.play(), fall back to synthesized chime
    playMock.mockImplementationOnce(() => Promise.reject(new Error("blocked")));
    playSound("chat");
    await Promise.resolve();
    await Promise.resolve();
    expect(start).toHaveBeenCalledTimes(4);

    // Muted skips both Audio and fallback
    playMock.mockClear();
    start.mockClear();
    setSoundEnabled(false);
    playSound("chat");
    expect(playMock).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });
});
