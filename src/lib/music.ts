const MUSIC_STORAGE_KEY = "ekopoly-music-v1";
const MUSIC_VOLUME_STORAGE_KEY = "ekopoly-music-volume-v1";
export const MUSIC_TRACK_SRC =
  "/assets/aistudio/vadim_makes_sound-atlas-nigeria-560364_1ade5cc5.mp3";

export type MusicVolumeLevel = "low" | "mid" | "high";

export const DEFAULT_MUSIC_VOLUME_LEVEL: MusicVolumeLevel = "mid";

export const MUSIC_VOLUME_LEVELS: readonly {
  level: MusicVolumeLevel;
  label: string;
  volume: number;
}[] = [
  { level: "low", label: "Low", volume: 0.14 },
  { level: "mid", label: "Mid", volume: 0.35 },
  { level: "high", label: "High", volume: 0.65 },
];

type MusicListener = (enabled: boolean) => void;
type VolumeListener = (level: MusicVolumeLevel) => void;

const listeners = new Set<MusicListener>();
const volumeListeners = new Set<VolumeListener>();

let audioEl: HTMLAudioElement | null = null;
let isPlaying = false;
let duckMode: "none" | "play" | "record" = "none";
let gestureListenersAttached = false;
let visibilityListenerAttached = false;

function isValidVolumeLevel(value: string | null): value is MusicVolumeLevel {
  return value === "low" || value === "mid" || value === "high";
}

function notifyListeners(enabled: boolean): void {
  for (const listener of listeners) {
    try {
      listener(enabled);
    } catch {
      /* ignore subscriber errors */
    }
  }
}

function notifyVolumeListeners(level: MusicVolumeLevel): void {
  for (const listener of volumeListeners) {
    try {
      listener(level);
    } catch {
      /* ignore subscriber errors */
    }
  }
}

export function subscribeMusic(listener: MusicListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeMusicVolume(listener: VolumeListener): () => void {
  volumeListeners.add(listener);
  return () => {
    volumeListeners.delete(listener);
  };
}

export function isMusicEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(MUSIC_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function getMusicVolumeLevel(): MusicVolumeLevel {
  if (typeof window === "undefined") return DEFAULT_MUSIC_VOLUME_LEVEL;
  try {
    const raw = window.localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
    return isValidVolumeLevel(raw) ? raw : DEFAULT_MUSIC_VOLUME_LEVEL;
  } catch {
    return DEFAULT_MUSIC_VOLUME_LEVEL;
  }
}

export function getMusicVolumeValue(level: MusicVolumeLevel = getMusicVolumeLevel()): number {
  return MUSIC_VOLUME_LEVELS.find((entry) => entry.level === level)?.volume ?? 0.35;
}

function getEffectiveVolume(level: MusicVolumeLevel = getMusicVolumeLevel()): number {
  const base = getMusicVolumeValue(level);
  if (duckMode === "record") return 0;
  if (duckMode === "play") return Math.min(base, 0.05);
  return base;
}

export function setMusicDucking(mode: "none" | "play" | "record"): void {
  duckMode = mode;
  if (audioEl) {
    audioEl.volume = getEffectiveVolume();
  }
}

export function setMusicVolumeLevel(level: MusicVolumeLevel): void {
  const safeLevel: MusicVolumeLevel = isValidVolumeLevel(level)
    ? level
    : DEFAULT_MUSIC_VOLUME_LEVEL;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, safeLevel);
    } catch {
      /* ignore storage errors */
    }
  }
  if (audioEl) {
    audioEl.volume = getEffectiveVolume(safeLevel);
  }
  notifyVolumeListeners(safeLevel);
}

function getOrCreateAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!audioEl) {
    audioEl = new Audio(MUSIC_TRACK_SRC);
    audioEl.loop = true;
    audioEl.preload = "auto";
    audioEl.volume = getEffectiveVolume();
  }
  return audioEl;
}

function detachGestureListeners(): void {
  if (!gestureListenersAttached || typeof window === "undefined") return;
  gestureListenersAttached = false;
  window.removeEventListener("pointerdown", handleUserGesture, true);
  window.removeEventListener("keydown", handleUserGesture, true);
  window.removeEventListener("touchstart", handleUserGesture, true);
}

function handleUserGesture(): void {
  if (!isMusicEnabled()) {
    detachGestureListeners();
    return;
  }
  startMusic();
}

function attachGestureListeners(): void {
  if (gestureListenersAttached || typeof window === "undefined") return;
  gestureListenersAttached = true;
  window.addEventListener("pointerdown", handleUserGesture, { capture: true, passive: true });
  window.addEventListener("keydown", handleUserGesture, { capture: true, passive: true });
  window.addEventListener("touchstart", handleUserGesture, { capture: true, passive: true });
}

function tryPlayAudio(audio: HTMLAudioElement): void {
  try {
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === "function") {
      void playPromise
        .then(() => {
          if (isPlaying && isMusicEnabled()) {
            detachGestureListeners();
          } else {
            audio.pause();
          }
        })
        .catch(() => {
          if (isPlaying && isMusicEnabled()) {
            attachGestureListeners();
          }
        });
    } else {
      detachGestureListeners();
    }
  } catch {
    if (isPlaying && isMusicEnabled()) {
      attachGestureListeners();
    }
  }
}

function handleVisibilityChange(): void {
  if (typeof document === "undefined" || !audioEl) return;
  if (document.hidden) {
    audioEl.pause();
    return;
  }
  if (isMusicEnabled() && isPlaying) {
    tryPlayAudio(audioEl);
  }
}

export function startMusic(): void {
  if (typeof window === "undefined" || !isMusicEnabled()) return;
  const audio = getOrCreateAudio();
  if (!audio) return;

  if (!visibilityListenerAttached && typeof document !== "undefined") {
    visibilityListenerAttached = true;
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }

  isPlaying = true;
  audio.volume = getEffectiveVolume();

  if (typeof document !== "undefined" && document.hidden) return;
  tryPlayAudio(audio);
}

export function stopMusic(): void {
  isPlaying = false;
  detachGestureListeners();
  if (audioEl) {
    try {
      audioEl.pause();
    } catch {
      /* ignore pause errors in non-media environments */
    }
  }
}

export function setMusicEnabled(enabled: boolean): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUSIC_STORAGE_KEY, enabled ? "true" : "false");
    } catch {
      /* ignore storage errors */
    }
  }
  if (enabled) {
    startMusic();
  } else {
    stopMusic();
  }
  notifyListeners(enabled);
}

export function toggleMusic(): boolean {
  const next = !isMusicEnabled();
  setMusicEnabled(next);
  return next;
}

export function initStartupMusic(): () => void {
  if (isMusicEnabled()) {
    startMusic();
  }
  return () => {
    stopMusic();
    if (visibilityListenerAttached && typeof document !== "undefined") {
      visibilityListenerAttached = false;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };
}
