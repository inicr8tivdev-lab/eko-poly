import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_VOICE_WAVEFORM,
  MAX_CHAT_LENGTH,
  MAX_VOICE_NOTE_SECONDS,
  QUICK_CHAT_PHRASES,
  applyMention,
  cleanChatText,
  collectUnreadChatMessageIds,
  filterMentionCandidates,
  findActiveMention,
  formatVoiceDuration,
  getMessageReaders,
  isPlayerMentioned,
  isVoiceNoteAutoSummary,
  segmentChatMentions,
  type ChatMessage,
  type ChatParticipant,
  type ChatVoiceNote,
} from "@/lib/chat";
import {
  getBrowserNotificationPermission,
  isChatNotificationsEnabled,
  requestChatNotificationPermission,
  setChatNotificationsEnabled,
  type ChatNotificationPermission,
} from "@/lib/chat-notifications";
import { setMusicDucking } from "@/lib/music";
import { cn } from "@/lib/utils";
import {
  isVoiceRecordingSupported,
  startVoiceRecorder,
  type ActiveVoiceRecorder,
} from "@/lib/voice-note";
import { AvatarCircle } from "./PlayerAvatar";
import { PLAYER_BG } from "./styles";

export type ChatSendInput =
  | string
  | {
      text?: string | undefined;
      voiceNote?: ChatVoiceNote | undefined;
    };

export interface OnlineChatConfig {
  messages: ChatMessage[];
  onSend: (input: ChatSendInput) => Promise<void> | void;
  onMarkRead?: ((messageIds: string[]) => Promise<void> | void) | undefined;
  sending?: boolean | undefined;
  players?: ChatParticipant[] | undefined;
}

const WAVE_HEIGHT_CLASSES = ["h-1.5", "h-2", "h-2.5", "h-3", "h-3.5", "h-4", "h-5", "h-6"] as const;

function waveHeightClass(value: number): string {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 20));
  const idx = Math.min(
    WAVE_HEIGHT_CLASSES.length - 1,
    Math.floor((clamped / 100) * WAVE_HEIGHT_CLASSES.length),
  );
  return WAVE_HEIGHT_CLASSES[idx]!;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function VoiceNotePlayer({
  voiceNote,
  isPlaying,
  onTogglePlay,
  onEnded,
  isMine = false,
  compact = false,
}: {
  voiceNote: ChatVoiceNote;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onEnded: () => void;
  isMine?: boolean | undefined;
  compact?: boolean | undefined;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const [currentTime, setCurrentTime] = useState(0);
  const [measuredDuration, setMeasuredDuration] = useState(voiceNote.durationSec);

  const totalDuration =
    Number.isFinite(measuredDuration) && measuredDuration > 0
      ? measuredDuration
      : voiceNote.durationSec;
  const bars =
    voiceNote.waveform && voiceNote.waveform.length > 0
      ? voiceNote.waveform
      : DEFAULT_VOICE_WAVEFORM;
  const progress = totalDuration > 0 ? Math.min(1, Math.max(0, currentTime / totalDuration)) : 0;

  useEffect(() => {
    setMeasuredDuration(voiceNote.durationSec);
    setCurrentTime(0);

    if (typeof Audio === "undefined") return;
    const audio = new Audio(voiceNote.dataUrl);
    audio.preload = "metadata";
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setMeasuredDuration(audio.duration);
      }
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };
    const handleEnded = () => {
      setCurrentTime(0);
      onEndedRef.current();
    };
    const handleError = () => {
      setCurrentTime(0);
      onEndedRef.current();
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      try {
        audio.pause();
      } catch {
        /* ignore cleanup pause errors */
      }
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
    };
  }, [voiceNote.dataUrl, voiceNote.durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      try {
        const result = audio.play();
        if (result && typeof result.catch === "function") {
          void result.catch(() => {
            onEndedRef.current();
          });
        }
      } catch {
        onEndedRef.current();
      }
    } else {
      try {
        audio.pause();
      } catch {
        /* ignore pause errors in test/non-media environments */
      }
    }
  }, [isPlaying]);

  const handleSeek = (ratio: number) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    const targetSec = clamped * totalDuration;
    setCurrentTime(targetSec);
    if (audioRef.current) {
      try {
        audioRef.current.currentTime = targetSec;
      } catch {
        /* ignore unseekable metadata state */
      }
    }
  };

  const displaySeconds = isPlaying || currentTime > 0 ? currentTime : totalDuration;

  return (
    <div
      className={cn(
        "mt-1 flex items-center gap-2 rounded-lg border px-2 py-1.5",
        isMine ? "border-primary/30 bg-primary/10" : "border-border bg-secondary/60",
        compact && "mt-0 flex-1",
      )}
    >
      <Button
        type="button"
        variant={isPlaying ? "danfo" : "secondary"}
        size="sm"
        className="h-7 w-7 shrink-0 rounded-full p-0"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        aria-pressed={isPlaying}
      >
        {isPlaying ? (
          <Pause className="size-3.5" />
        ) : (
          <Play className="size-3.5 translate-x-[0.5px]" />
        )}
      </Button>

      <div
        role="group"
        aria-label={`Voice note waveform (${formatVoiceDuration(totalDuration)})`}
        className="flex h-6 flex-1 cursor-pointer items-center gap-0.5"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0) {
            handleSeek((e.clientX - rect.left) / rect.width);
          }
        }}
      >
        {bars.map((bar, idx) => {
          const barProgress = (idx + 0.5) / bars.length;
          const active = progress > 0 && barProgress <= progress;
          return (
            <span
              key={idx}
              aria-hidden="true"
              className={cn(
                "w-1 flex-1 rounded-full transition-colors",
                waveHeightClass(bar),
                active ? "bg-primary" : "bg-muted-foreground/35",
              )}
            />
          );
        })}
      </div>

      <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
        {formatVoiceDuration(displaySeconds)}
      </span>
    </div>
  );
}

export function OnlineChat({
  messages,
  viewerSeat,
  viewerName,
  players = [],
  onSend,
  onMarkRead,
  isVisible = true,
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
  onSend: (input: ChatSendInput) => Promise<void> | void;
  onMarkRead?: ((messageIds: string[]) => Promise<void> | void) | undefined;
  isVisible?: boolean | undefined;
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
  const [pageVisible, setPageVisible] = useState(() =>
    typeof document === "undefined" ? true : document.visibilityState !== "hidden",
  );

  // Voice note state
  const [canRecordVoice, setCanRecordVoice] = useState(false);
  const [recordingActive, setRecordingActive] = useState(false);
  const [recordingElapsed, setRecordingElapsed] = useState(0);
  const [recordingLevel, setRecordingLevel] = useState(0.25);
  const [finalizingVoice, setFinalizingVoice] = useState(false);
  const [previewNote, setPreviewNote] = useState<ChatVoiceNote | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reportedReadKeysRef = useRef<Set<string>>(new Set());
  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    setCanRecordVoice(isVoiceRecordingSupported());
    return () => {
      mountedRef.current = false;
      recorderRef.current?.cancel();
      recorderRef.current = null;
      setMusicDucking("none");
    };
  }, []);

  useEffect(() => {
    if (recordingActive) {
      setMusicDucking("record");
    } else if (playingId !== null) {
      setMusicDucking("play");
    } else {
      setMusicDucking("none");
    }
  }, [recordingActive, playingId]);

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

  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncVisibility = () => {
      setPageVisible(document.visibilityState !== "hidden");
    };
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("focus", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("focus", syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!isVisible || !pageVisible || viewerSeat === undefined || !onMarkRead) return;
    const unreadIds = collectUnreadChatMessageIds(messages, viewerSeat).filter(
      (id) => !reportedReadKeysRef.current.has(`${viewerSeat}:${id}`),
    );
    if (unreadIds.length === 0) return;
    for (const id of unreadIds) {
      reportedReadKeysRef.current.add(`${viewerSeat}:${id}`);
    }
    void onMarkRead(unreadIds);
  }, [isVisible, pageVisible, messages, viewerSeat, onMarkRead]);

  const requestNotificationIfNeeded = useCallback(() => {
    if (notifyEnabled && permission === "default") {
      void requestChatNotificationPermission().then((nextPerm) => {
        if (mountedRef.current) setPermission(nextPerm);
      });
    }
  }, [notifyEnabled, permission]);

  const submitVoiceNote = useCallback(
    (note: ChatVoiceNote, rawCaption = "") => {
      const caption = cleanChatText(rawCaption);
      requestNotificationIfNeeded();
      setPreviewNote(null);
      setPlayingId((cur) => (cur === "__preview__" ? null : cur));
      if (caption) {
        setDraft("");
        setCursorPos(0);
        setMentionDismissedAt(null);
        setHighlightIndex(0);
        void onSend({ text: caption, voiceNote: note });
      } else {
        void onSend({ voiceNote: note });
      }
    },
    [onSend, requestNotificationIfNeeded],
  );

  const submitText = (raw: string) => {
    const cleaned = cleanChatText(raw);
    if (previewNote) {
      submitVoiceNote(previewNote, raw);
      return;
    }
    if (!cleaned) return;
    requestNotificationIfNeeded();
    setDraft("");
    setCursorPos(0);
    setMentionDismissedAt(null);
    setHighlightIndex(0);
    void onSend(cleaned);
  };

  const startRecording = async () => {
    if (recordingActive || finalizingVoice || sending) return;
    setPlayingId(null);
    setPreviewNote(null);
    setRecordingActive(true);
    setRecordingElapsed(0);
    setRecordingLevel(0.25);

    try {
      const active = await startVoiceRecorder({
        onTick: (elapsedSec, level) => {
          if (!mountedRef.current) return;
          setRecordingElapsed(elapsedSec);
          setRecordingLevel(level);
        },
        onAutoStop: (note) => {
          recorderRef.current = null;
          if (!mountedRef.current) return;
          setRecordingActive(false);
          setPreviewNote(note);
          toast.info("20s limit reached — tap Send or preview your voice note.");
        },
        onAutoStopError: (message) => {
          recorderRef.current = null;
          if (!mountedRef.current) return;
          setRecordingActive(false);
          toast.error(message);
        },
      });
      if (!mountedRef.current) {
        active.cancel();
        return;
      }
      recorderRef.current = active;
    } catch (err) {
      if (!mountedRef.current) return;
      setRecordingActive(false);
      const message =
        err instanceof Error && err.message.toLowerCase().includes("permission")
          ? "Microphone permission was denied."
          : err instanceof Error && err.name === "NotAllowedError"
            ? "Allow microphone access in your browser to record a voice note."
            : err instanceof Error
              ? err.message
              : "Could not start voice recording.";
      toast.error(message);
    }
  };

  const cancelRecording = () => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setRecordingActive(false);
    setRecordingElapsed(0);
  };

  const stopRecordingToPreview = async () => {
    const recorder = recorderRef.current;
    if (!recorder || finalizingVoice) return;
    setFinalizingVoice(true);
    try {
      const note = await recorder.stop();
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setRecordingActive(false);
      setPreviewNote(note);
    } catch (err) {
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setRecordingActive(false);
      toast.error(err instanceof Error ? err.message : "Could not save voice note.");
    } finally {
      if (mountedRef.current) setFinalizingVoice(false);
    }
  };

  const sendRecordingDirectly = async () => {
    const recorder = recorderRef.current;
    if (!recorder || finalizingVoice) return;
    setFinalizingVoice(true);
    try {
      const note = await recorder.stop();
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setRecordingActive(false);
      submitVoiceNote(note, draft);
    } catch (err) {
      recorderRef.current = null;
      if (!mountedRef.current) return;
      setRecordingActive(false);
      toast.error(err instanceof Error ? err.message : "Could not send voice note.");
    } finally {
      if (mountedRef.current) setFinalizingVoice(false);
    }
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
            No messages yet — say hello, type @ to tag a player, or send a voice note!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = viewerSeat !== undefined && m.seat === viewerSeat;
            const timeLabel = formatMessageTime(m.sentAt);
            const mentionedMe = !isMine && isPlayerMentioned(m.text, resolvedViewerName, players);
            const showText = !m.voiceNote || !isVoiceNoteAutoSummary(m.text);
            const segments = showText ? segmentChatMentions(m.text, players) : [];
            const readers = getMessageReaders(m, players);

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
                  {showText && (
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
                  )}
                  {m.voiceNote && (
                    <VoiceNotePlayer
                      voiceNote={m.voiceNote}
                      isMine={isMine}
                      isPlaying={playingId === m.id}
                      onTogglePlay={() => setPlayingId((cur) => (cur === m.id ? null : m.id))}
                      onEnded={() => setPlayingId((cur) => (cur === m.id ? null : cur))}
                    />
                  )}
                </div>
                {readers.length > 0 ? (
                  <div
                    role="group"
                    aria-label={`Read by ${readers.map((r) => r.name).join(", ")}`}
                    title={`Read by ${readers.map((r) => r.name).join(", ")}`}
                    data-read-by={readers.map((r) => r.seat).join(",")}
                    className="mt-0.5 flex shrink-0 items-center gap-1 self-end pb-0.5"
                  >
                    <CheckCheck className="size-3 text-primary" aria-hidden="true" />
                    <div className="flex items-center -space-x-1">
                      {readers.map((reader) => (
                        <AvatarCircle
                          key={`${m.id}-read-${reader.seat}`}
                          seatIndex={reader.seat % PLAYER_BG.length}
                          token={reader.seat}
                          avatar={reader.avatar}
                          name={reader.name}
                          title={`Read by ${reader.name}`}
                          className="size-4 text-[10px] ring-1 ring-card"
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  isMine && (
                    <span
                      aria-label="Sent, not read yet"
                      title="Sent — not read yet"
                      className="mt-0.5 flex shrink-0 items-center self-end pb-0.5 text-muted-foreground/60"
                    >
                      <Check className="size-3" aria-hidden="true" />
                    </span>
                  )
                )}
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

      {previewNote && !recordingActive && (
        <div
          aria-label="Voice note preview"
          className="flex items-center gap-1.5 border-t border-border bg-secondary/40 px-2.5 py-2"
        >
          <VoiceNotePlayer
            voiceNote={previewNote}
            compact
            isPlaying={playingId === "__preview__"}
            onTogglePlay={() =>
              setPlayingId((cur) => (cur === "__preview__" ? null : "__preview__"))
            }
            onEnded={() => setPlayingId((cur) => (cur === "__preview__" ? null : cur))}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive"
            onClick={() => {
              setPreviewNote(null);
              setPlayingId((cur) => (cur === "__preview__" ? null : cur));
            }}
            aria-label="Discard voice note"
            title="Discard voice note"
          >
            <Trash2 className="size-4" />
          </Button>
          <Button
            type="button"
            variant="danfo"
            size="sm"
            className="h-8 shrink-0"
            disabled={sending}
            onClick={() => submitVoiceNote(previewNote, draft)}
            aria-label="Send voice note"
          >
            <Send className="size-3.5" />
            <span className="sr-only sm:not-sr-only">Send</span>
          </Button>
        </div>
      )}

      {recordingActive ? (
        <div
          role="status"
          aria-label="Recording voice note"
          className="flex items-center gap-2 border-t border-border bg-destructive/5 p-2.5"
        >
          <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-destructive opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-destructive" />
          </span>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="text-xs font-semibold text-destructive">Recording</span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {formatVoiceDuration(recordingElapsed)} /{" "}
              {formatVoiceDuration(MAX_VOICE_NOTE_SECONDS)}
            </span>
            <div className="hidden flex-1 items-center gap-0.5 sm:flex" aria-hidden="true">
              {[0.55, 0.85, 1, 0.75, 0.9, 0.6, 0.8].map((scale, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "w-1 flex-1 rounded-full bg-destructive/75 transition-all",
                    waveHeightClass(Math.round(recordingLevel * scale * 100)),
                  )}
                />
              ))}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:text-destructive"
            onClick={cancelRecording}
            disabled={finalizingVoice}
            aria-label="Cancel voice note"
            title="Cancel voice note"
          >
            <Trash2 className="size-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 w-8 shrink-0 p-0"
            onClick={() => void stopRecordingToPreview()}
            disabled={finalizingVoice}
            aria-label="Stop recording"
            title="Stop and preview"
          >
            {finalizingVoice ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Square className="size-3.5 fill-current" />
            )}
          </Button>
          <Button
            type="button"
            variant="danfo"
            size="sm"
            className="h-8 shrink-0"
            onClick={() => void sendRecordingDirectly()}
            disabled={finalizingVoice || sending}
            aria-label="Send voice note"
          >
            <Send className="size-3.5" />
            <span className="sr-only sm:not-sr-only">Send</span>
          </Button>
        </div>
      ) : (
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
            placeholder={
              previewNote
                ? "Add a caption (optional)…"
                : players.length > 0
                  ? "Message or @tag a player…"
                  : "Message the table…"
            }
            aria-label="Chat message"
            className="h-9 bg-background text-sm"
          />
          {canRecordVoice && !previewNote && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:text-primary"
              onClick={() => void startRecording()}
              disabled={sending || finalizingVoice}
              aria-label="Record voice note"
              title={`Record voice note (max ${MAX_VOICE_NOTE_SECONDS}s)`}
            >
              <Mic className="size-4" />
            </Button>
          )}
          <Button
            type="submit"
            variant="danfo"
            size="sm"
            disabled={sending || (!cleanChatText(draft) && !previewNote)}
            aria-label="Send chat message"
          >
            <Send className="size-3.5" />
            <span className="sr-only sm:not-sr-only">Send</span>
          </Button>
        </form>
      )}
    </section>
  );
}
