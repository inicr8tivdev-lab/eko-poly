import { useEffect } from "react";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  MapPin,
  Sparkles,
  Target,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/game/board";
import { playerAt, type GameState } from "@/game/engine";
import {
  CATEGORY_LABEL,
  OUTCOME_LABEL,
  RISK_LABEL,
  getOpportunityById,
  roundsRemaining,
  type AvailableOpportunityOffer,
  type OpportunityNotice,
  type OpportunityRisk,
} from "@/game/opportunities";
import { cn } from "@/lib/utils";

const RISK_TEXT_CLS: Record<OpportunityRisk, string> = {
  low: "text-accent",
  medium: "text-primary",
  high: "text-destructive",
};

export function OpportunityModal({
  offer,
  reveal,
  state,
  playerId,
  canRespond,
  busy,
  onAccept,
  onDecline,
  onClose,
}: {
  offer: AvailableOpportunityOffer | null;
  reveal: OpportunityNotice | null;
  state: GameState;
  playerId: number | null;
  canRespond: boolean;
  busy?: boolean | undefined;
  onAccept: (uid: string) => void;
  onDecline: (uid: string) => void;
  onClose: () => void;
}) {
  const isOpen = Boolean(offer || reveal);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // 1. Outcome Reveal View (instant win/loss or mature/completed reveal)
  if (reveal) {
    const positive = reveal.status === "won" || reveal.status === "completed";
    const expired = reveal.status === "expired";
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="opportunity-reveal-title"
        data-testid="opportunity-reveal-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-fade-in"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="animate-card-in relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-board">
          <div className="h-2.5 bg-danfo" />
          <div className="p-6">
            <button
              type="button"
              aria-label="Close opportunity outcome"
              onClick={onClose}
              className="absolute right-4 top-5 rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-5" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <span
                className={cn(
                  "flex size-12 shrink-0 items-center justify-center rounded-2xl",
                  positive
                    ? "bg-accent/20 text-accent"
                    : expired
                      ? "bg-secondary text-muted-foreground"
                      : "bg-destructive/20 text-destructive",
                )}
              >
                {positive ? (
                  <CheckCircle2 className="size-6" />
                ) : expired ? (
                  <Clock className="size-6" />
                ) : (
                  <XCircle className="size-6" />
                )}
              </span>
              <div>
                <p className="font-display text-[11px] font-bold uppercase tracking-wider text-primary">
                  Lagos Opportunity · {OUTCOME_LABEL[reveal.outcomeType]} Result
                </p>
                <h2
                  id="opportunity-reveal-title"
                  className="mt-0.5 font-display text-lg font-black leading-tight"
                >
                  {reveal.title}
                </h2>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{reveal.summary}</p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-secondary/60 p-3.5 text-center tabular-nums">
              <div>
                <p className="text-[11px] text-muted-foreground">Invested</p>
                <p className="mt-0.5 font-display text-sm font-bold text-foreground">
                  {reveal.invested > 0 ? formatNaira(reveal.invested) : "₦0"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Payout</p>
                <p className="mt-0.5 font-display text-sm font-bold text-foreground">
                  {reveal.payout > 0 ? formatNaira(reveal.payout) : "₦0"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Net</p>
                <p
                  className={cn(
                    "mt-0.5 font-display text-sm font-bold",
                    reveal.netChange >= 0 ? "text-accent" : "text-destructive",
                  )}
                >
                  {reveal.netChange >= 0
                    ? `+${formatNaira(reveal.netChange)}`
                    : formatNaira(reveal.netChange)}
                </p>
              </div>
            </div>

            <Button variant="danfo" size="lg" className="mt-6 w-full" onClick={onClose}>
              Continue Game
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Interactive Offer Card
  if (!offer) return null;
  const opp = getOpportunityById(offer.opportunityId);
  if (!opp) return null;

  const player = playerId !== null ? playerAt(state, playerId) : null;
  const enoughCash = player ? player.money >= opp.cost : false;
  const expiresIn = roundsRemaining(state.round, offer.expiresAtRound);
  const scopeLabel =
    offer.scope === "exclusive" && offer.targetPlayerId !== null
      ? `Exclusive to ${playerAt(state, offer.targetPlayerId).name}`
      : "Available to all eligible players";

  const countdownLabel =
    opp.outcomeType === "delayed"
      ? `Resolves in ${opp.delayRounds ?? 2} ${(opp.delayRounds ?? 2) === 1 ? "round" : "rounds"}`
      : opp.outcomeType === "task"
        ? `Deadline: ${opp.durationRounds} rounds`
        : "Immediate resolution";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="opportunity-card-title"
      data-testid="opportunity-offer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-card-in relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-board">
        <div className="h-2.5 bg-danfo" />
        <div className="p-6">
          <button
            type="button"
            aria-label="Decide later"
            onClick={onClose}
            className="absolute right-4 top-5 rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-5" />
          </button>

          <div className="flex items-start gap-3 pr-8">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary/20 text-3xl shadow-inner">
              {opp.icon}
            </span>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-primary">
                <Sparkles className="size-3" aria-hidden="true" />
                LAGOS OPPORTUNITY
              </p>
              <h2
                id="opportunity-card-title"
                className="mt-1 font-display text-lg font-black leading-tight text-foreground"
              >
                {opp.title}
              </h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="size-3 text-primary" aria-hidden="true" />
                  {CATEGORY_LABEL[opp.category]}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3 text-primary" aria-hidden="true" />
                  {opp.location}
                </span>
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{opp.description}</p>

          {opp.taskInstruction && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-secondary/70 px-3 py-2.5 text-xs text-foreground">
              <Target className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                <strong>Task:</strong> {opp.taskInstruction}
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border border-border bg-secondary/50 p-3.5 text-xs tabular-nums">
            <div>
              <p className="flex items-center gap-1 text-muted-foreground">
                <Coins className="size-3.5 text-primary" aria-hidden="true" />
                Investment Cost
              </p>
              <p className="mt-0.5 font-display text-sm font-bold text-foreground">
                {opp.cost > 0 ? formatNaira(opp.cost) : "₦0 (No upfront fee)"}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-muted-foreground">
                <TrendingUp className="size-3.5 text-accent" aria-hidden="true" />
                Potential Reward
              </p>
              <p className="mt-0.5 font-display text-sm font-bold text-accent">
                {formatNaira(opp.reward)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-muted-foreground">
                <AlertTriangle className="size-3.5" aria-hidden="true" />
                Risk Level
              </p>
              <p className={cn("mt-0.5 font-display text-sm font-bold", RISK_TEXT_CLS[opp.risk])}>
                {RISK_LABEL[opp.risk]}
                {opp.successChance !== undefined && (
                  <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                    ({Math.round(opp.successChance * 100)}%)
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-muted-foreground">
                <Clock className="size-3.5 text-primary" aria-hidden="true" />
                Outcome Type
              </p>
              <p className="mt-0.5 font-display text-sm font-bold text-foreground">
                {OUTCOME_LABEL[opp.outcomeType]}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>{scopeLabel}</span>
            <span>
              {countdownLabel} · Offer expires in {expiresIn} {expiresIn === 1 ? "round" : "rounds"}
            </span>
          </div>

          {!enoughCash && opp.cost > 0 && (
            <p className="mt-3 text-xs font-medium text-destructive">
              You need {formatNaira(opp.cost)} available cash to accept (you currently have{" "}
              {formatNaira(player?.money ?? 0)}).
            </p>
          )}
          {enoughCash && !canRespond && (
            <p className="mt-3 text-xs font-medium text-muted-foreground">
              You can accept or decline on your turn (during roll or end-of-turn).
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="danfo"
              size="lg"
              className="flex-1"
              disabled={Boolean(busy) || !canRespond || !enoughCash}
              onClick={() => onAccept(offer.uid)}
            >
              Accept{opp.cost > 0 ? ` (${formatNaira(opp.cost)})` : ""}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={Boolean(busy) || !canRespond}
              onClick={() => onDecline(offer.uid)}
            >
              Decline
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
