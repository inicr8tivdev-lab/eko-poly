import { useEffect, useRef, useState } from "react";
import { ChevronDown, Music } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  DEFAULT_MUSIC_VOLUME_LEVEL,
  MUSIC_VOLUME_LEVELS,
  getMusicVolumeLevel,
  isMusicEnabled,
  setMusicEnabled,
  setMusicVolumeLevel,
  subscribeMusic,
  subscribeMusicVolume,
  toggleMusic,
  type MusicVolumeLevel,
} from "@/lib/music";
import { cn } from "@/lib/utils";

function useMusicState(): {
  enabled: boolean;
  volumeLevel: MusicVolumeLevel;
  toggle: () => void;
  selectVolume: (level: MusicVolumeLevel) => void;
} {
  const [enabled, setEnabled] = useState(true);
  const [volumeLevel, setVolumeLevel] = useState<MusicVolumeLevel>(DEFAULT_MUSIC_VOLUME_LEVEL);

  useEffect(() => {
    setEnabled(isMusicEnabled());
    setVolumeLevel(getMusicVolumeLevel());
    const unsubMusic = subscribeMusic(setEnabled);
    const unsubVolume = subscribeMusicVolume(setVolumeLevel);
    return () => {
      unsubMusic();
      unsubVolume();
    };
  }, []);

  const selectVolume = (level: MusicVolumeLevel) => {
    setMusicVolumeLevel(level);
    if (!isMusicEnabled()) {
      setMusicEnabled(true);
    }
  };

  return {
    enabled,
    volumeLevel,
    toggle: () => toggleMusic(),
    selectVolume,
  };
}

export function MusicToggle({
  compactOnMobile = true,
  variant = "ghost",
  size = "sm",
  className,
}: {
  compactOnMobile?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}) {
  const { enabled: musicOn, volumeLevel, toggle, selectVolume } = useMusicState();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  const activeLabel =
    MUSIC_VOLUME_LEVELS.find((entry) => entry.level === volumeLevel)?.label ?? "Mid";

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative inline-flex items-center gap-1.5",
        !compactOnMobile && "flex-wrap justify-end",
        className,
      )}
    >
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={toggle}
        aria-label={musicOn ? "Turn music off" : "Turn music on"}
        aria-pressed={musicOn}
        className={cn(compactOnMobile && "px-2 sm:px-3", !musicOn && "text-muted-foreground")}
      >
        <span className="relative inline-flex items-center justify-center">
          <Music className={cn(!musicOn && "opacity-55")} />
          {!musicOn && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-[1.5px] w-4.5 -rotate-45 rounded-full bg-current"
            />
          )}
        </span>
        <span className={compactOnMobile ? "hidden sm:inline" : undefined}>
          {musicOn ? "Music on" : "Music off"}
        </span>
      </Button>

      <div
        role="group"
        aria-label="Music volume"
        className={cn(
          "items-center rounded-md border border-border/80 bg-secondary/70 p-0.5",
          compactOnMobile ? "hidden sm:inline-flex" : "inline-flex",
          !musicOn && "opacity-65",
        )}
      >
        {MUSIC_VOLUME_LEVELS.map(({ level, label }) => {
          const active = volumeLevel === level;
          return (
            <button
              key={level}
              type="button"
              onClick={() => selectVolume(level)}
              aria-label={`Music volume: ${label}`}
              aria-pressed={active}
              className={cn(
                "rounded-[5px] px-2 py-1 text-[11px] font-semibold leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? musicOn
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {compactOnMobile && (
        <div className="relative sm:hidden">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label={`Music volume level (${activeLabel})`}
            aria-expanded={mobileMenuOpen}
            aria-haspopup="menu"
            className={cn(
              "h-7 gap-0.5 border border-border/80 bg-secondary/70 px-1.5 text-[11px] font-semibold hover:bg-secondary",
              !musicOn && "text-muted-foreground opacity-65",
            )}
          >
            <span>{activeLabel}</span>
            <ChevronDown className="size-3 opacity-70" />
          </Button>
          {mobileMenuOpen && (
            <div
              role="group"
              aria-label="Music volume"
              className="absolute right-0 top-full z-50 mt-1.5 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-lg"
            >
              {MUSIC_VOLUME_LEVELS.map(({ level, label }) => {
                const active = volumeLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      selectVolume(level);
                      setMobileMenuOpen(false);
                    }}
                    aria-label={`Music volume: ${label}`}
                    aria-pressed={active}
                    className={cn(
                      "rounded-md px-2.5 py-1.5 text-xs font-semibold leading-none transition-colors",
                      active
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
