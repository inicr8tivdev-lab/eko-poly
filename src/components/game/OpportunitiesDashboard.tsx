import { useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  History,
  Hourglass,
  Receipt,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNaira } from "@/game/board";
import type { GameState } from "@/game/engine";
import {
  OUTCOME_LABEL,
  RISK_LABEL,
  getOpportunityById,
  getPlayerOpportunitySummary,
  resolveOpportunityViewerId,
  roundsRemaining,
  type AvailableOpportunityOffer,
} from "@/game/opportunities";
import { cn } from "@/lib/utils";

type DashboardTab = "open" | "active" | "history" | "ledger";

export function OpportunitiesDashboard({
  state,
  viewer,
  canRespond,
  busy,
  onInspectOffer,
  onAccept,
  onDecline,
}: {
  state: GameState;
  viewer?: number | undefined;
  canRespond: boolean;
  busy?: boolean | undefined;
  onInspectOffer: (offer: AvailableOpportunityOffer) => void;
  onAccept: (uid: string) => void;
  onDecline: (uid: string) => void;
}) {
  const playerId = resolveOpportunityViewerId(state, viewer);
  const [tab, setTab] = useState<DashboardTab>("open");

  if (playerId === null) return null;

  const summary = getPlayerOpportunitySummary(state, playerId);
  const activeCount = summary.pendingInvestments.length + summary.activeTasks.length;
  const historyCount = summary.completedHistory.length + summary.failedOrExpiredHistory.length;

  const effectiveTab: DashboardTab =
    tab === "open" && summary.availableOffers.length === 0 && activeCount > 0 ? "active" : tab;

  return (
    <section
      aria-label="Lagos Hustle and Opportunities"
      data-testid="opportunities-dashboard"
      className="rounded-xl border border-border bg-card"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Briefcase className="size-4 text-primary" aria-hidden="true" />
          <h2 className="font-display text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Lagos Opportunities
          </h2>
        </div>
        {summary.availableOffers.length > 0 && (
          <span className="font-display text-xs font-bold text-primary tabular-nums">
            {summary.availableOffers.length} open
          </span>
        )}
      </div>

      {/* Distinct Financial Breakdown: Available Cash vs Committed Investments vs Opportunity Earnings */}
      <div className="grid grid-cols-3 divide-x divide-border border-b border-border bg-secondary/40 text-center tabular-nums">
        <div className="px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Available</p>
          <p
            data-testid="opp-available-cash"
            className={cn(
              "mt-0.5 font-display text-xs font-bold",
              summary.availableCash < 0 ? "text-destructive" : "text-foreground",
            )}
          >
            {formatNaira(summary.availableCash)}
          </p>
        </div>
        <div className="px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Committed</p>
          <p
            data-testid="opp-committed-cash"
            className="mt-0.5 font-display text-xs font-bold text-primary"
          >
            {formatNaira(summary.committedAmount)}
          </p>
        </div>
        <div className="px-2 py-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Earned</p>
          <p
            data-testid="opp-total-earned"
            className="mt-0.5 font-display text-xs font-bold text-accent"
          >
            {formatNaira(summary.totalEarned)}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Opportunities sections"
        className="grid grid-cols-4 border-b border-border text-xs"
      >
        {(
          [
            ["open", `Open (${summary.availableOffers.length})`],
            ["active", `Active (${activeCount})`],
            ["history", `Past (${historyCount})`],
            ["ledger", "Ledger"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={effectiveTab === key}
            onClick={() => setTab(key)}
            className={cn(
              "py-2 text-center font-medium transition-colors tabular-nums",
              effectiveTab === key
                ? "border-b-2 border-primary bg-primary/10 font-bold text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="max-h-72 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {effectiveTab === "open" && (
          <>
            {summary.availableOffers.length === 0 ? (
              <p className="py-2 text-center text-muted-foreground">
                No open opportunities right now. Fresh Lagos deals drop every 2–3 rounds.
              </p>
            ) : (
              summary.availableOffers.map((offer) => {
                const opp = getOpportunityById(offer.opportunityId);
                if (!opp) return null;
                const enoughCash = summary.availableCash >= opp.cost;
                const left = roundsRemaining(state.round, offer.expiresAtRound);
                return (
                  <div
                    key={offer.uid}
                    data-testid={`open-offer-${offer.uid}`}
                    className="space-y-2 rounded-lg border border-border bg-secondary/50 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-xs font-bold text-foreground">
                          {opp.icon} {opp.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          {RISK_LABEL[opp.risk]} · {OUTCOME_LABEL[opp.outcomeType]} ·{" "}
                          {offer.scope === "exclusive" ? "Exclusive" : "All players"}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] font-semibold text-primary tabular-nums">
                        {left}r left
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Cost {opp.cost > 0 ? formatNaira(opp.cost) : "₦0"} · Potential reward{" "}
                      <span className="font-semibold text-accent">{formatNaira(opp.reward)}</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => onInspectOffer(offer)}
                      >
                        <Sparkles className="size-3" /> Inspect
                      </Button>
                      <Button
                        type="button"
                        variant="danfo"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={Boolean(busy) || !canRespond || !enoughCash}
                        onClick={() => onAccept(offer.uid)}
                      >
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={Boolean(busy) || !canRespond}
                        onClick={() => onDecline(offer.uid)}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {effectiveTab === "active" && (
          <>
            {activeCount === 0 ? (
              <p className="py-2 text-center text-muted-foreground">
                No pending investments or active contracts right now.
              </p>
            ) : (
              <div className="space-y-3">
                {summary.pendingInvestments.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <Hourglass className="size-3.5 text-primary" aria-hidden="true" />
                      Pending Investments
                    </p>
                    {summary.pendingInvestments.map((rec) => {
                      const opp = getOpportunityById(rec.opportunityId);
                      if (!opp) return null;
                      const left = roundsRemaining(state.round, rec.resolvesAtRound);
                      return (
                        <div
                          key={rec.uid}
                          data-testid={`pending-investment-${rec.uid}`}
                          className="rounded-lg border border-border bg-secondary/50 p-3 tabular-nums"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-foreground">
                              {opp.icon} {opp.title}
                            </p>
                            <span className="shrink-0 font-bold text-primary">
                              {left} {left === 1 ? "round" : "rounds"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Committed {formatNaira(rec.committedAmount)} · Potential{" "}
                            {formatNaira(opp.reward)} · Outcome hidden until maturity
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {summary.activeTasks.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <Target className="size-3.5 text-accent" aria-hidden="true" />
                      Active Contracts & Challenges
                    </p>
                    {summary.activeTasks.map((rec) => {
                      const opp = getOpportunityById(rec.opportunityId);
                      if (!opp) return null;
                      const left = roundsRemaining(state.round, rec.resolvesAtRound);
                      const pct = Math.min(100, Math.round((rec.progress / rec.target) * 100));
                      return (
                        <div
                          key={rec.uid}
                          data-testid={`active-task-${rec.uid}`}
                          className="space-y-1.5 rounded-lg border border-border bg-secondary/50 p-3 tabular-nums"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-foreground">
                              {opp.icon} {opp.title}
                            </p>
                            <span className="shrink-0 font-bold text-primary">
                              {left} {left === 1 ? "round" : "rounds"} left
                            </span>
                          </div>
                          {opp.taskInstruction && (
                            <p className="text-[11px] text-muted-foreground">
                              {opp.taskInstruction}
                            </p>
                          )}
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground">
                              Reward {formatNaira(opp.reward)}
                            </span>
                            <span className="font-semibold text-foreground">
                              {rec.progress}/{rec.target}
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`${opp.title} progress`}
                            aria-valuemin={0}
                            aria-valuemax={rec.target}
                            aria-valuenow={rec.progress}
                            className="h-1.5 w-full overflow-hidden rounded-full bg-background"
                          >
                            <div
                              className="h-full rounded-full bg-accent transition-all duration-200"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {effectiveTab === "history" && (
          <>
            {historyCount === 0 ? (
              <p className="py-2 text-center text-muted-foreground">
                No completed, failed, or expired opportunities yet.
              </p>
            ) : (
              <div className="space-y-3">
                {summary.completedHistory.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      Completed ({summary.completedHistory.length})
                    </p>
                    {summary.completedHistory.map((item) => (
                      <div
                        key={item.uid}
                        className="rounded-lg border border-accent/30 bg-accent/10 p-2.5 tabular-nums"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{item.title}</span>
                          <span className="font-bold text-accent">+{formatNaira(item.payout)}</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{item.summary}</p>
                      </div>
                    ))}
                  </div>
                )}

                {summary.failedOrExpiredHistory.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <History className="size-3.5" aria-hidden="true" />
                      Failed or Expired ({summary.failedOrExpiredHistory.length})
                    </p>
                    {summary.failedOrExpiredHistory.map((item) => (
                      <div
                        key={item.uid}
                        className="rounded-lg border border-border bg-secondary/40 p-2.5 tabular-nums"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 font-semibold text-foreground">
                            {item.status === "expired" ? (
                              <Clock className="size-3 text-muted-foreground" aria-hidden="true" />
                            ) : (
                              <XCircle className="size-3 text-destructive" aria-hidden="true" />
                            )}
                            {item.title}
                          </span>
                          <span className="font-bold text-destructive">
                            {item.netChange < 0
                              ? formatNaira(item.netChange)
                              : item.status === "expired"
                                ? "Expired"
                                : "₦0"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{item.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {effectiveTab === "ledger" && (
          <>
            {summary.transactions.length === 0 ? (
              <p className="py-2 text-center text-muted-foreground">
                No opportunity transactions recorded yet.
              </p>
            ) : (
              <ul className="space-y-1.5 tabular-nums">
                {summary.transactions.map((tx) => (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-secondary/40 px-2.5 py-2"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-medium text-foreground">
                        <Receipt
                          className="size-3 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="truncate">{tx.title}</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Round {tx.round} · {tx.type.toUpperCase()}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 font-display font-bold",
                        tx.amount > 0
                          ? "text-accent"
                          : tx.amount < 0
                            ? "text-destructive"
                            : "text-muted-foreground",
                      )}
                    >
                      {tx.amount > 0
                        ? `+${formatNaira(tx.amount)}`
                        : tx.amount < 0
                          ? formatNaira(tx.amount)
                          : "Expired"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}
