import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LogOut,
  MessageSquare,
  Square,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cpuDecide } from "@/game/ai";
import { formatNaira } from "@/game/board";
import {
  actorOf,
  netWorth,
  playerAt,
  reduce,
  rollDice,
  type Action,
  type GameState,
} from "@/game/engine";
import {
  clearPendingSounds,
  detectGameSounds,
  isSoundEnabled,
  playSound,
  playSoundSequence,
  setSoundEnabled,
  unlockAudio,
} from "@/lib/sounds";
import { MusicToggle } from "@/components/MusicToggle";
import { cn } from "@/lib/utils";
import { Board } from "./Board";
import { ActionBar, CenterPanel } from "./CenterPanel";
import icon from "@/assets/ekopoly-icon.png";
import { PlayerAvatar } from "./PlayerAvatar";
import { GameLog, PlayersPanel, SpaceDetails } from "./Sidebar";
import { OnlineChat, type OnlineChatConfig } from "./OnlineChat";
import { TradeDialog, type TradeDraft } from "./TradeDialog";
import { LagosEventAlert } from "./LagosEventAlert";
import { PropertyActionDialog } from "./PropertyActionDialog";
import { SecretMissionPanel } from "./SecretMissionPanel";
import { OpportunitiesDashboard } from "./OpportunitiesDashboard";
import { OpportunityModal } from "./OpportunityModal";
import { TurnStatusBar } from "./TurnStatusBar";
import { getMissionById, resolveMissionViewerId, type SecretMission } from "@/game/missions";
import {
  availableOffersForPlayer,
  resolveOpportunityViewerId,
  type OpportunityNotice,
} from "@/game/opportunities";

/** Online play: moves go to the server instead of being applied on this device. */
export interface OnlinePlay {
  seat: number;
  code: string;
  send: (a: Action) => Promise<void>;
  /** Set only for the room creator: stops the game for everyone. */
  onEnd?: (() => void) | undefined;
  chat?: OnlineChatConfig | undefined;
}

const FALLBACK: Record<string, Action> = {
  buy: { type: "decline" },
  auction: { type: "auctionPass" },
  trade: { type: "rejectTrade" },
  end: { type: "endTurn" },
  debt: { type: "bankrupt" },
};

export function GameScreen({
  game,
  setGame,
  onQuit,
  onNewGame,
  online,
}: {
  game: GameState;
  setGame: (fn: (g: GameState) => GameState) => void;
  onQuit: () => void;
  onNewGame: () => void;
  online?: OnlinePlay | undefined;
}) {
  const [rolling, setRolling] = useState(false);
  const [sending, setSending] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const sendingRef = useRef(false);
  const localRollSoundRef = useRef(false);
  const prevGameRef = useRef<GameState>(game);
  const [draft, setDraft] = useState<TradeDraft | null>(null);
  const me = playerAt(game, game.current);
  const viewer = online?.seat;
  const canTrade =
    !rolling &&
    !sending &&
    !me.isCpu &&
    (viewer === undefined || viewer === game.current) &&
    (game.phase === "roll" || game.phase === "end" || game.phase === "debt");
  const [selected, setSelected] = useState<number>(playerAt(game, game.current).position);
  const [managingIndex, setManagingIndex] = useState<number | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [isDesktopChatVisible, setIsDesktopChatVisible] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktopChatVisible(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const [boardEffect, setBoardEffect] = useState<"jail" | "tax" | null>(null);
  const [missionNotice, setMissionNotice] = useState<{
    mission: SecretMission;
    playerName: string;
    isPassAndPlay: boolean;
  } | null>(null);
  const prevMissionCompletedRef = useRef<Record<number, boolean>>(
    Object.fromEntries(
      Object.entries(game.missions ?? {}).map(([pid, ms]) => [Number(pid), ms.completed]),
    ),
  );
  const [inspectedOfferUid, setInspectedOfferUid] = useState<string | null>(null);
  const [dismissedOfferKeys, setDismissedOfferKeys] = useState<Record<string, boolean>>({});
  const [oppReveal, setOppReveal] = useState<OpportunityNotice | null>(null);
  const [oppBannerNotice, setOppBannerNotice] = useState<OpportunityNotice | null>(null);
  const lastSeenOppNoticeSeqRef = useRef<number>(game.opportunities?.noticeSeq ?? 0);

  const oppViewerId = resolveOpportunityViewerId(game, viewer);
  const canRespondOpportunity =
    !rolling &&
    !sending &&
    game.phase !== "gameover" &&
    oppViewerId !== null &&
    !playerAt(game, oppViewerId).isCpu &&
    oppViewerId === game.current &&
    (game.phase === "roll" || game.phase === "end");

  const localManagerId =
    viewer !== undefined
      ? viewer
      : !me.isCpu
        ? me.id
        : game.players.filter((p) => !p.isCpu).length === 1
          ? game.players.find((p) => !p.isCpu)?.id
          : undefined;

  const handleSelectSpace = useCallback(
    (i: number) => {
      setSelected(i);
      const holding = game.holdings[i];
      if (
        game.phase !== "gameover" &&
        localManagerId !== undefined &&
        holding?.owner === localManagerId
      ) {
        setManagingIndex(i);
      }
    },
    [game.holdings, game.phase, localManagerId],
  );
  const rawChatMessages = online?.chat?.messages;
  const chatMessages = useMemo(() => rawChatMessages ?? [], [rawChatMessages]);
  const [seenChatCount, setSeenChatCount] = useState(chatMessages.length);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (chatOpen) {
      setSeenChatCount(chatMessages.length);
      return;
    }
    const last = chatMessages[chatMessages.length - 1];
    if (last && online && last.seat === online.seat) {
      setSeenChatCount(chatMessages.length);
    } else if (chatMessages.length < seenChatCount) {
      setSeenChatCount(chatMessages.length);
    }
  }, [chatOpen, chatMessages, online, seenChatCount]);

  const unreadChat = chatOpen ? 0 : Math.max(0, chatMessages.length - seenChatCount);

  useEffect(() => {
    setSoundOn(isSoundEnabled());
    return () => clearPendingSounds();
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundOn;
    setSoundEnabled(next);
    setSoundOn(next);
    if (next) playSound("cash");
    else clearPendingSounds();
  }, [soundOn]);

  const dispatch = useCallback(
    (a: Action) => {
      unlockAudio();
      if (online) {
        if (sendingRef.current) return;
        sendingRef.current = true;
        setSending(true);
        void online.send(a).finally(() => {
          sendingRef.current = false;
          setSending(false);
        });
      } else {
        setGame((g) => reduce(g, a));
      }
    },
    [online, setGame],
  );

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const roll = useCallback(
    (dice: [number, number]) => {
      if (online && sendingRef.current) return;
      unlockAudio();
      localRollSoundRef.current = true;
      playSound("roll");
      setRolling(true);
      if (online) {
        sendingRef.current = true;
        setSending(true);
        // The server rolls the real dice; keep the shake going at least as long as a local roll.
        void Promise.all([
          online.send({ type: "roll", dice }),
          new Promise((r) => setTimeout(r, 650)),
        ]).finally(() => {
          sendingRef.current = false;
          setSending(false);
          setRolling(false);
        });
        return;
      }
      later(() => {
        dispatch({ type: "roll", dice });
        setRolling(false);
      }, 650);
    },
    [dispatch, online],
  );

  useEffect(() => {
    const prev = prevGameRef.current;
    prevGameRef.current = game;
    if (prev === game) return;
    const includeRemoteRoll = !localRollSoundRef.current;
    localRollSoundRef.current = false;
    const cues = detectGameSounds(prev, game, { includeRemoteRoll });
    if (cues.length > 0) {
      playSoundSequence(cues);
      if (cues.includes("jail")) {
        setBoardEffect("jail");
        setTimeout(() => setBoardEffect(null), 600);
      } else if (cues.includes("tax")) {
        setBoardEffect("tax");
        setTimeout(() => setBoardEffect(null), 600);
      }
    }
  }, [game]);

  useEffect(() => {
    const prevCompleted = prevMissionCompletedRef.current;
    const { playerId: missionViewerId, isPassAndPlay } = resolveMissionViewerId(game, viewer);

    if (missionViewerId !== null) {
      const ms = game.missions?.[missionViewerId];
      if (ms?.completed && !prevCompleted[missionViewerId]) {
        const mission = getMissionById(ms.missionId);
        if (mission) {
          const owner = playerAt(game, missionViewerId);
          setMissionNotice({ mission, playerName: owner.name, isPassAndPlay });
          playSound("cash");
          toast.success(
            isPassAndPlay
              ? `${owner.name} completed a Secret Mission!`
              : `Secret Mission Complete: ${mission.title} (+${formatNaira(mission.reward)})`,
          );
        }
      }
    }

    const nextCompleted: Record<number, boolean> = {};
    for (const [pid, ms] of Object.entries(game.missions ?? {})) {
      nextCompleted[Number(pid)] = ms.completed;
    }
    prevMissionCompletedRef.current = nextCompleted;
  }, [game, viewer]);

  // Detect newly settled / completed / expired Lagos Opportunities and notify player.
  useEffect(() => {
    const notices = game.opportunities?.notices ?? [];
    if (notices.length === 0) return;
    const fresh = notices.filter((n) => n.seq > lastSeenOppNoticeSeqRef.current);
    if (fresh.length === 0) return;
    lastSeenOppNoticeSeqRef.current = fresh[fresh.length - 1]!.seq;

    for (const notice of fresh) {
      const targetPlayer = game.players[notice.playerId];
      if (!targetPlayer || targetPlayer.isCpu) continue;
      if (viewer !== undefined && notice.playerId !== viewer) continue;

      const positive = notice.status === "won" || notice.status === "completed";
      if (notice.outcomeType === "instant") {
        setOppReveal(notice);
      } else {
        setOppBannerNotice(notice);
      }
      playSound(positive ? "cash" : "tax");
      if (positive) {
        toast.success(`${notice.title}: +${formatNaira(notice.payout)}`);
      } else if (notice.status === "expired") {
        toast.info(`${notice.title} expired.`);
      } else {
        toast.error(`${notice.title}: ${notice.summary}`);
      }
    }
  }, [game.opportunities?.notices, game.players, viewer]);

  // Follow the active player's token.
  const pos = playerAt(game, game.current).position;
  useEffect(() => setSelected(pos), [pos, game.current]);

  // Computer players act on their own.
  useEffect(() => {
    const p = playerAt(game, actorOf(game));
    if (online || !p.isCpu || game.phase === "gameover" || rolling) return;
    const action = cpuDecide(game);
    const t = window.setTimeout(
      () => {
        if (action.type === "roll") return roll(action.dice);
        setGame((g) => {
          const next = reduce(g, action);
          if (next !== g) return next;
          const fb = FALLBACK[g.phase];
          return fb ? reduce(g, fb) : g;
        });
      },
      action.type === "roll" ? 700 : 550,
    );
    return () => clearTimeout(t);
  }, [game, online, rolling, roll, setGame]);

  const panelProps = {
    state: game,
    rolling,
    sending,
    onRoll: () => roll(rollDice()),
    dispatch,
    viewer,
    onCounter: () => {
      const t = game.trade;
      if (!t) return;
      setDraft({
        from: t.to,
        counter: true,
        terms: { to: t.from, give: t.get, get: t.give, giveCash: t.getCash, getCash: t.giveCash },
      });
    },
  };

  const winner = game.winner !== null ? playerAt(game, game.winner) : null;

  const eligibleOffers = useMemo(
    () => (oppViewerId !== null ? availableOffersForPlayer(game, oppViewerId) : []),
    [game, oppViewerId],
  );
  const activeModalOffer = useMemo(() => {
    if (oppReveal || draft || managingIndex !== null || game.phase === "gameover") return null;
    if (inspectedOfferUid) {
      return eligibleOffers.find((o) => o.uid === inspectedOfferUid) ?? null;
    }
    if (!canRespondOpportunity || oppViewerId === null) return null;
    return eligibleOffers.find((o) => !dismissedOfferKeys[`${o.uid}:${oppViewerId}`]) ?? null;
  }, [
    canRespondOpportunity,
    dismissedOfferKeys,
    draft,
    eligibleOffers,
    game.phase,
    inspectedOfferUid,
    managingIndex,
    oppReveal,
    oppViewerId,
  ]);

  return (
    <div className="min-h-dvh" onPointerDownCapture={unlockAudio}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <img src={icon} alt="" width={36} height={36} className="size-8 shrink-0 sm:size-9" />
          <span className="hidden font-display text-lg font-black tracking-tight text-primary sm:inline">
            EKOPOLY
          </span>
          {online && (
            <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs tracking-widest text-secondary-foreground">
              {online.code}
            </span>
          )}
          <span className="text-xs text-muted-foreground sm:text-sm">
            Round {game.round}
            {game.maxRounds !== null && ` of ${game.maxRounds}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {online?.chat && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="relative lg:hidden"
              onClick={() => setChatOpen((o) => !o)}
              aria-label={
                unreadChat > 0 ? `Open table chat (${unreadChat} unread)` : "Open table chat"
              }
              aria-expanded={chatOpen}
            >
              <MessageSquare />
              {unreadChat > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadChat > 9 ? "9+" : unreadChat}
                </span>
              )}
            </Button>
          )}
          <MusicToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleSound}
            aria-label={soundOn ? "Mute sound effects" : "Unmute sound effects"}
            aria-pressed={soundOn}
          >
            {soundOn ? <Volume2 /> : <VolumeX className="text-muted-foreground" />}
            <span className="hidden sm:inline">{soundOn ? "Sound on" : "Sound off"}</span>
          </Button>
          {online?.onEnd && game.phase !== "gameover" && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  aria-label="End game"
                >
                  <Square /> <span className="hidden sm:inline">End game</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>End this game for everyone?</AlertDialogTitle>
                  <AlertDialogDescription>
                    The game will finish immediately and the player with the highest net worth will
                    win.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep playing</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => online.onEnd?.()}
                  >
                    End game
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={onQuit}
            aria-label={online ? "Back to rooms" : "Leave game"}
          >
            <LogOut />{" "}
            <span className="hidden sm:inline">{online ? "Back to rooms" : "Leave game"}</span>
          </Button>
        </div>
      </header>

      <TurnStatusBar game={game} viewer={viewer} />

      {game.activeEvent && game.phase !== "gameover" && (
        <div className="mx-auto max-w-[1400px] px-3 pt-3 sm:px-6 sm:pt-4">
          <LagosEventAlert
            activeEvent={game.activeEvent}
            round={game.round}
            expiresAt={game.eventExpiresAtRound ?? game.round + game.activeEvent.durationRounds}
          />
        </div>
      )}

      {missionNotice && game.phase !== "gameover" && (
        <div className="mx-auto max-w-[1400px] px-3 pt-3 sm:px-6 sm:pt-4">
          <div
            role="status"
            aria-live="polite"
            data-testid="mission-complete-notification"
            className="animate-card-in flex items-center justify-between gap-3 rounded-xl border border-accent/60 bg-accent/15 px-4 py-3 text-sm text-foreground"
          >
            <div className="flex min-w-0 items-center gap-3">
              <CheckCircle2 className="size-5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase tracking-wider text-accent">
                  Private Mission Complete
                </p>
                <p className="truncate font-semibold tabular-nums">
                  {missionNotice.isPassAndPlay
                    ? `${missionNotice.playerName} completed their Secret Mission! Check your Secret Mission panel privately.`
                    : `${missionNotice.mission.title} · ${formatNaira(missionNotice.mission.reward)} reward added`}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMissionNotice(null)}
              aria-label="Dismiss mission notification"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {oppBannerNotice && game.phase !== "gameover" && (
        <div className="mx-auto max-w-[1400px] px-3 pt-3 sm:px-6 sm:pt-4">
          <div
            role="status"
            aria-live="polite"
            data-testid="opportunity-outcome-notification"
            className={cn(
              "animate-card-in flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm text-foreground",
              oppBannerNotice.status === "won" || oppBannerNotice.status === "completed"
                ? "border-accent/60 bg-accent/15"
                : oppBannerNotice.status === "expired"
                  ? "border-border bg-secondary/70"
                  : "border-destructive/50 bg-destructive/15",
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              {oppBannerNotice.status === "won" || oppBannerNotice.status === "completed" ? (
                <CheckCircle2 className="size-5 shrink-0 text-accent" aria-hidden="true" />
              ) : oppBannerNotice.status === "expired" ? (
                <Clock className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="font-display text-xs font-bold uppercase tracking-wider text-primary">
                  Lagos Opportunity{" "}
                  {oppBannerNotice.status === "completed"
                    ? "Completed"
                    : oppBannerNotice.status === "won"
                      ? "Payout"
                      : oppBannerNotice.status === "expired"
                        ? "Expired"
                        : "Result"}
                </p>
                <p className="truncate font-semibold tabular-nums">
                  {oppBannerNotice.title} · {oppBannerNotice.summary}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOppBannerNotice(null)}
              aria-label="Dismiss opportunity notification"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <main
        className={cn(
          "mx-auto grid max-w-[1400px] gap-6 p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_360px]",
          game.phase !== "gameover" && "pb-44 lg:pb-6",
        )}
      >
        <div
          className={cn(
            "@container/game relative mx-auto w-full max-w-[min(100%,calc(100dvh-10rem))]",
            boardEffect && "animate-screen-shake",
          )}
        >
          {boardEffect && (
            <div
              className={cn(
                "pointer-events-none absolute inset-0 z-50 rounded-3xl transition-opacity duration-300 animate-pulse",
                boardEffect === "jail" ? "bg-destructive/25" : "bg-primary/25",
              )}
            />
          )}
          <Board state={game} selected={selected} onSelect={handleSelectSpace} viewer={viewer}>
            <CenterPanel {...panelProps} />
          </Board>
          <ActionBar {...panelProps} />
        </div>

        <aside className="space-y-4">
          <PlayersPanel
            state={game}
            viewer={viewer}
            onSelect={handleSelectSpace}
            onTrade={
              canTrade
                ? (to) =>
                    setDraft({
                      from: game.current,
                      terms: { to, give: [], get: [], giveCash: 0, getCash: 0 },
                    })
                : undefined
            }
          />
          <SecretMissionPanel state={game} viewer={viewer} />
          <OpportunitiesDashboard
            state={game}
            viewer={viewer}
            canRespond={canRespondOpportunity}
            busy={rolling || sending}
            onInspectOffer={(offer) => setInspectedOfferUid(offer.uid)}
            onAccept={(uid) => {
              setInspectedOfferUid(null);
              dispatch({ type: "acceptOpportunity", uid });
            }}
            onDecline={(uid) => {
              setInspectedOfferUid(null);
              dispatch({ type: "declineOpportunity", uid });
            }}
          />
          {online?.chat && (
            <div className="hidden lg:block">
              <OnlineChat
                messages={online.chat.messages}
                viewerSeat={online.seat}
                viewerName={playerAt(game, online.seat).name}
                players={
                  online.chat.players ??
                  game.players.map((p) => ({ seat: p.id, name: p.name, avatar: p.avatar }))
                }
                onSend={online.chat.onSend}
                onMarkRead={online.chat.onMarkRead}
                isVisible={isDesktopChatVisible}
                sending={online.chat.sending}
              />
            </div>
          )}
          <SpaceDetails
            state={game}
            index={selected}
            dispatch={dispatch}
            viewer={viewer}
            busy={rolling || sending}
          />
          <GameLog state={game} />
        </aside>
      </main>

      {online?.chat && chatOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-background/75 p-3 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChatOpen(false);
          }}
        >
          <div className="w-full max-w-md">
            <OnlineChat
              autoFocus
              messages={online.chat.messages}
              viewerSeat={online.seat}
              viewerName={playerAt(game, online.seat).name}
              players={
                online.chat.players ??
                game.players.map((p) => ({ seat: p.id, name: p.name, avatar: p.avatar }))
              }
              onSend={online.chat.onSend}
              onMarkRead={online.chat.onMarkRead}
              isVisible
              sending={online.chat.sending}
              onClose={() => setChatOpen(false)}
            />
          </div>
        </div>
      )}

      <TradeDialog
        state={game}
        draft={draft}
        onClose={() => setDraft(null)}
        onPropose={(terms) => {
          dispatch({ type: "proposeTrade", terms });
          setDraft(null);
        }}
      />

      <PropertyActionDialog
        state={game}
        index={managingIndex}
        onSelectIndex={(i) => {
          setSelected(i);
          setManagingIndex(i);
        }}
        onClose={() => setManagingIndex(null)}
        dispatch={dispatch}
        viewer={viewer}
        busy={rolling || sending}
      />

      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur">
          <div className="animate-card-in w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card text-center shadow-board">
            <div className="h-3 bg-danfo" />
            <div className="p-8">
              <Trophy className="mx-auto size-12 text-primary" />
              <p className="mt-4 text-sm uppercase tracking-[0.3em] text-muted-foreground">
                Big Man of Lagos
              </p>
              <div className="mt-3 flex items-center justify-center gap-3">
                <PlayerAvatar player={winner} seatIndex={winner.id} className="size-12 text-2xl" />
                <h2 className="font-display text-3xl font-black">{winner.name}</h2>
              </div>
              <p className="mt-3 text-muted-foreground">
                Finished with {formatNaira(netWorth(game, winner.id))} in cash and property. Owambe
                for everybody!
              </p>
              <Button variant="danfo" size="xl" className="mt-6 w-full" onClick={onNewGame}>
                {online ? "Back to rooms" : "Play again"}
              </Button>
            </div>
          </div>
        </div>
      )}
      <OpportunityModal
        offer={activeModalOffer}
        reveal={oppReveal}
        state={game}
        playerId={oppViewerId}
        canRespond={canRespondOpportunity}
        busy={rolling || sending}
        onAccept={(uid) => {
          setInspectedOfferUid(null);
          dispatch({ type: "acceptOpportunity", uid });
        }}
        onDecline={(uid) => {
          setInspectedOfferUid(null);
          dispatch({ type: "declineOpportunity", uid });
        }}
        onClose={() => {
          if (oppReveal) {
            setOppReveal(null);
            return;
          }
          if (activeModalOffer && oppViewerId !== null) {
            setDismissedOfferKeys((prev) => ({
              ...prev,
              [`${activeModalOffer.uid}:${oppViewerId}`]: true,
            }));
          }
          setInspectedOfferUid(null);
        }}
      />
    </div>
  );
}
