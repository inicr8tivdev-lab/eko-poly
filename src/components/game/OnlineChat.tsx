import { useEffect, useMemo, useRef, useState } from "react";
import { AtSign, Bell, BellOff, MessageSquare, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_CHAT_LENGTH,
  QUICK_CHAT_PHRASES,
  applyMention,
  cleanChatText,
  filterMentionCandidates,
  findActiveMention,
  isPlayerMentioned,
  segmentChatMentions,
  type ChatMessage,
  type ChatParticipant,
} from "@/lib/chat";
import {
  getBrowserNotificationPermission,
  isChatNotificationsEnabled,
  requestChatNotificationPermission,
  setChatNotificationsEnabled,
  type ChatNotificationPermission,
} from "@/lib/chat-notifications";
import { cn } from "@/lib/utils";
import { PLAYER_BG } from "./styles";

export interface OnlineChatConfig {
  messages: ChatMessage[];
  onSend: (text: string) => Promise<void> | void;
  sending?: boolean | undefined;
  players?: ChatParticipant[] | undefined;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function OnlineChat({
  messages,
  viewerSeat,
  viewerName,
  players = [],
  onSend,
  sending = false,
  onClose,
  autoFocus = false,
  title = "Table chat",
  className,
}: {
  messages: ChatMessage[];
  viewerSeat?: number | undefined;
  viewerName?: string | undefined;
  players?: ChatParticipant[] | undefined;
  onSend: (text: string) => Promise<void> | void;
  sending?: boolean | undefined;
  onClose?: (() => void) | undefined;
  autoFocus?: boolean | undefined;
  title?: string | undefined;
  className?: string | undefined;
}) {
  const [draft, setDraft] = useState("");
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionDismissedAt, setMentionDismissedAt] = useState<number | null>(null);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [notifyEnabled, setNotifyEnabled] = useState(() => isChatNotificationsEnabled());
  const [permission, setPermission] = useState<ChatNotificationPermission>(() =>
    getBrowserNotificationPermission(),
  );

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const resolvedViewerName = useMemo(() => {
    if (viewerName?.trim()) return viewerName.trim();
    if (viewerSeat !== undefined) {
      return players.find((p) => p.seat === viewerSeat)?.name?.trim();
    }
    return undefined;
  }, [viewerName, viewerSeat, players]);

  const activeMention = useMemo(
    () => (players.length > 0 ? findActiveMention(draft, cursorPos) : null),
    [draft, cursorPos, players.length],
  );

  const mentionCandidates = useMemo(() => {
    if (!activeMention || mentionDismissedAt === activeMention.start) return [];
    return filterMentionCandidates(players, activeMention.query, viewerSeat);
  }, [activeMention, mentionDismissedAt, players, viewerSeat]);

  const showMentions = mentionCandidates.length > 0;
  const safeHighlightIndex =
    mentionCandidates.length > 0 ? Math.min(highlightIndex, mentionCandidates.length - 1) : 0;

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  const submitText = (raw: string) => {
    const cleaned = cleanChatText(raw);
    if (!cleaned) return;
    if (notifyEnabled && permission === "default") {
      void requestChatNotificationPermission().then((nextPerm) => setPermission(nextPerm));
    }
    setDraft("");
    setCursorPos(0);
    setMentionDismissedAt(null);
    setHighlightIndex(0);
    void onSend(cleaned);
  };

  const insertMention = (player: ChatParticipant) => {
    const match = activeMention ?? { start: draft.length, end: draft.length, query: "" };
    const { text: nextText, cursor: nextCursor } = applyMention(draft, match, player.name);
    setDraft(nextText);
    setCursorPos(nextCursor);
    setMentionDismissedAt(null);
    setHighlightIndex(0);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const triggerAtTag = () => {
    if (players.length === 0) return;
    const el = inputRef.current;
    const pos = el?.selectionStart ?? draft.length;
    const needsSpace = pos > 0 && !/\s/.test(draft[pos - 1]!);
    const prefix = needsSpace ? " @" : "@";
    const nextText = (draft.slice(0, pos) + prefix + draft.slice(pos)).slice(0, MAX_CHAT_LENGTH);
    const nextPos = Math.min(pos + prefix.length, nextText.length);
    setDraft(nextText);
    setCursorPos(nextPos);
    setMentionDismissedAt(null);
    setHighlightIndex(0);
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const toggleNotifications = async () => {
    if (!notifyEnabled) {
      setChatNotificationsEnabled(true);
      setNotifyEnabled(true);
      const nextPerm = await requestChatNotificationPermission();
      setPermission(nextPerm);
      if (nextPerm === "denied") {
        toast.info("Chat chime is on, but device popups are blocked in browser settings.");
      } else {
        toast.success("Chat notifications enabled.");
      }
      return;
    }

    if (permission === "default") {
      const nextPerm = await requestChatNotificationPermission();
      setPermission(nextPerm);
      if (nextPerm === "granted") {
        toast.success("Device chat notifications allowed!");
        return;
      }
    }

    setChatNotificationsEnabled(false);
    setNotifyEnabled(false);
    toast.info("Chat device popups muted.");
  };

  const notifyLabel = !notifyEnabled
    ? "Chat notifications muted (click to enable)"
    : permission === "denied"
      ? "Device notifications blocked in browser settings"
      : permission === "default"
        ? "Allow device chat notifications"
        : "Device chat notifications on";

  return (
    <section
      aria-label={title}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <p className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-widest text-muted-foreground">
          <MessageSquare className="size-3.5 text-primary" />
          {title}
          {messages.length > 0 && (
            <span className="font-sans text-[11px] font-semibold tracking-normal text-muted-foreground/80">
              ({messages.length})
            </span>
          )}
        </p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              "h-7 gap-1 px-2 text-[11px]",
              notifyEnabled && permission !== "denied" ? "text-primary" : "text-muted-foreground",
            )}
            onClick={() => void toggleNotifications()}
            aria-label={notifyLabel}
            aria-pressed={notifyEnabled}
            title={notifyLabel}
          >
            {notifyEnabled ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
            <span className="hidden sm:inline">
              {!notifyEnabled
                ? "Alerts off"
                : permission === "default"
                  ? "Allow alerts"
                  : permission === "denied"
                    ? "Blocked"
                    : "Alerts on"}
            </span>
          </Button>
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground"
              onClick={onClose}
              aria-label="Close chat"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </div>

      <div
        ref={listRef}
        className="max-h-52 min-h-28 space-y-2 overflow-y-auto px-4 py-3 text-sm"
        role="log"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No messages yet — say hello or type @ to tag a player!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = viewerSeat !== undefined && m.seat === viewerSeat;
            const timeLabel = formatMessageTime(m.sentAt);
            const mentionedMe = !isMine && isPlayerMentioned(m.text, resolvedViewerName, players);
            const segments = segmentChatMentions(m.text, players);

            return (
              <div
                key={m.id}
                data-mentioned-me={mentionedMe ? "true" : undefined}
                className={cn(
                  "flex items-start gap-2 rounded-lg transition-colors",
                  mentionedMe && "bg-primary/10 px-2 py-1.5 ring-1 ring-primary/30",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    PLAYER_BG[m.seat % PLAYER_BG.length],
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        isMine ? "text-primary" : "text-foreground",
                      )}
                    >
                      {m.sender}
                      {isMine ? " (You)" : ""}
                    </span>
                    {mentionedMe && (
                      <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                        Tagged you
                      </span>
                    )}
                    {timeLabel && (
                      <span className="text-[10px] text-muted-foreground">{timeLabel}</span>
                    )}
                  </div>
                  <p className="break-words text-sm leading-snug text-card-foreground/95">
                    {segments.map((seg, idx) => {
                      if (!seg.mentionName) return <span key={idx}>{seg.text}</span>;
                      const tagsViewer =
                        (viewerSeat !== undefined && seg.mentionSeat === viewerSeat) ||
                        (resolvedViewerName !== undefined &&
                          seg.mentionName.toLowerCase() === resolvedViewerName.toLowerCase());
                      return (
                        <span
                          key={idx}
                          className={cn(
                            "inline rounded px-1 py-0.5 font-semibold",
                            tagsViewer
                              ? "bg-primary text-primary-foreground"
                              : "bg-primary/15 text-primary",
                          )}
                        >
                          {seg.text}
                        </span>
                      );
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap gap-1 border-t border-border/60 bg-background/40 px-3 py-1.5">
        {QUICK_CHAT_PHRASES.map((phrase) => (
          <button
            key={phrase}
            type="button"
            onClick={() => submitText(phrase)}
            className="rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground transition hover:border-primary hover:text-primary"
          >
            {phrase}
          </button>
        ))}
      </div>

      {showMentions && (
        <div
          role="listbox"
          aria-label="Tag a player"
          className="border-t border-border bg-popover px-2 py-1.5 shadow-md"
        >
          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Tag a player
          </p>
          <ul className="max-h-36 space-y-0.5 overflow-y-auto">
            {mentionCandidates.map((player, index) => {
              const active = index === safeHighlightIndex;
              const isSelf = viewerSeat !== undefined && player.seat === viewerSeat;
              return (
                <li key={`${player.seat}-${player.name}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertMention(player);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
                      active
                        ? "bg-primary/15 font-semibold text-primary"
                        : "text-foreground hover:bg-secondary",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        PLAYER_BG[player.seat % PLAYER_BG.length],
                      )}
                    />
                    <span className="truncate">@{player.name}</span>
                    {isSelf && (
                      <span className="ml-auto text-[10px] text-muted-foreground">You</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <form
        className="flex items-center gap-1.5 border-t border-border p-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          submitText(draft);
        }}
      >
        {players.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:text-primary"
            onClick={triggerAtTag}
            aria-label="Tag a player with @"
            title="Tag a player (@name)"
          >
            <AtSign className="size-4" />
          </Button>
        )}
        <Input
          ref={inputRef}
          value={draft}
          maxLength={MAX_CHAT_LENGTH}
          onChange={(e) => {
            setDraft(e.target.value);
            setCursorPos(e.target.selectionStart ?? e.target.value.length);
            setMentionDismissedAt(null);
            setHighlightIndex(0);
          }}
          onSelect={(e) => {
            const target = e.currentTarget;
            setCursorPos(target.selectionStart ?? target.value.length);
          }}
          onKeyDown={(e) => {
            if (!showMentions) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHighlightIndex((i) => (i + 1) % mentionCandidates.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHighlightIndex(
                (i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length,
              );
            } else if (e.key === "Enter" || e.key === "Tab") {
              const selected = mentionCandidates[safeHighlightIndex];
              if (selected) {
                e.preventDefault();
                insertMention(selected);
              }
            } else if (e.key === "Escape" && activeMention) {
              e.preventDefault();
              setMentionDismissedAt(activeMention.start);
            }
          }}
          placeholder={players.length > 0 ? "Message or @tag a player…" : "Message the table…"}
          aria-label="Chat message"
          className="h-9 bg-background text-sm"
        />
        <Button
          type="submit"
          variant="danfo"
          size="sm"
          disabled={sending || !cleanChatText(draft)}
          aria-label="Send chat message"
        >
          <Send className="size-3.5" />
          <span className="sr-only sm:not-sr-only">Send</span>
        </Button>
      </form>
    </section>
  );
}
