import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Lock, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/game/board";
import { playerAt, type GameState } from "@/game/engine";
import {
  getMissionById,
  getMissionProgress,
  resolveMissionViewerId,
  type MissionDifficulty,
} from "@/game/missions";
import { cn } from "@/lib/utils";

const DIFFICULTY_LABEL: Record<MissionDifficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export function SecretMissionPanel({
  state,
  viewer,
}: {
  state: GameState;
  viewer?: number | undefined;
}) {
  const { playerId, isPassAndPlay } = resolveMissionViewerId(state, viewer);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  if (playerId === null) return null;

  const missionState = state.missions?.[playerId];
  const mission = missionState ? getMissionById(missionState.missionId) : undefined;
  const progress = missionState ? getMissionProgress(state, playerId, missionState) : null;
  if (!missionState || !mission || !progress) return null;

  const player = playerAt(state, playerId);
  const turnKey = `${state.turn}:${playerId}`;
  const isVisible = !isPassAndPlay || revealedKey === turnKey;

  return (
    <section
      aria-label="Secret Mission"
      data-testid="secret-mission-panel"
      className={cn(
        "rounded-xl border bg-card transition-colors",
        progress.completed ? "border-accent/60" : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          {progress.completed ? (
            <CheckCircle2 className="size-4 text-accent" aria-hidden="true" />
          ) : (
            <Target className="size-4 text-primary" aria-hidden="true" />
          )}
          <h2 className="font-display text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Secret Mission
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Lock className="size-3" aria-hidden="true" />
            Private
          </span>
          {isPassAndPlay && isVisible && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => setRevealedKey(null)}
              aria-label="Hide secret mission"
            >
              <EyeOff className="size-3" />
              Hide
            </Button>
          )}
        </div>
      </div>

      {!isVisible ? (
        <div className="space-y-3 p-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {player.name}&apos;s secret mission is hidden so other players on this device cannot
            peek.
          </p>
          {progress.completed && (
            <p className="text-xs font-medium text-accent">
              Mission accomplished — reveal privately to view your reward.
            </p>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => setRevealedKey(turnKey)}
            aria-label={`Reveal ${player.name}'s secret mission`}
          >
            <Eye className="size-3.5" />
            Reveal {player.name}&apos;s mission
          </Button>
        </div>
      ) : (
        <div className="space-y-3 p-4">
          <div>
            <p className="text-xs text-muted-foreground tabular-nums">
              {DIFFICULTY_LABEL[mission.difficulty]}
              <span aria-hidden="true"> · </span>
              Reward {formatNaira(mission.reward)}
            </p>
            <h3 className="mt-1 font-display text-sm font-bold text-foreground">{mission.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {mission.objective}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                {progress.completed ? "Completed" : "Progress"}
              </span>
              <span className="font-semibold text-foreground tabular-nums">{progress.label}</span>
            </div>
            <div
              role="progressbar"
              aria-label="Secret mission progress"
              aria-valuemin={0}
              aria-valuemax={progress.target}
              aria-valuenow={progress.current}
              className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-200",
                  progress.completed ? "bg-accent" : "bg-primary",
                )}
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>

          {progress.completed && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/15 px-3 py-2 text-xs font-medium text-foreground"
            >
              <CheckCircle2 className="size-4 shrink-0 text-accent" aria-hidden="true" />
              <span className="tabular-nums">
                Mission complete · {formatNaira(mission.reward)} awarded
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
