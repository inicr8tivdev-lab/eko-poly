export const MAX_CHAT_LENGTH = 280;
export const MAX_CHAT_HISTORY = 80;
export const MAX_VOICE_NOTE_SECONDS = 20;
export const MAX_VOICE_NOTE_DATA_URL_LENGTH = 110_000;

export const DEFAULT_VOICE_WAVEFORM: readonly number[] = [
  28, 52, 74, 42, 88, 64, 38, 92, 70, 48, 82, 58, 34, 76, 54, 68, 44, 62, 36, 26,
];

export const QUICK_CHAT_PHRASES = ["Oya roll!", "Pay up!", "Wahala!", "Nice deal", "GG!"] as const;

export interface ChatVoiceNote {
  dataUrl: string;
  durationSec: number;
  waveform?: number[] | undefined;
}

export interface ChatMessage {
  id: string;
  seat: number;
  sender: string;
  text: string;
  sentAt: string;
  readBy?: number[] | undefined;
  voiceNote?: ChatVoiceNote | undefined;
}

const AUDIO_DATA_URL_RE =
  /^data:audio\/(webm|ogg|mp4|mpeg|mp3|aac|wav|x-wav|x-m4a|flac)(?:;[a-z0-9=._+-]+)*;base64,[A-Za-z0-9+/=]+$/i;

export function formatVoiceDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatVoiceNoteSummary(durationSec: number): string {
  return `Voice note (${formatVoiceDuration(durationSec)})`;
}

export function isVoiceNoteAutoSummary(text: string): boolean {
  return /^Voice note \(\d+:\d{2}\)$/.test(text.trim());
}

export function sanitizeVoiceNote(value: unknown): ChatVoiceNote | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Partial<ChatVoiceNote>;
  if (
    typeof v.dataUrl !== "string" ||
    v.dataUrl.length < 24 ||
    v.dataUrl.length > MAX_VOICE_NOTE_DATA_URL_LENGTH ||
    !AUDIO_DATA_URL_RE.test(v.dataUrl)
  ) {
    return undefined;
  }
  if (
    typeof v.durationSec !== "number" ||
    !Number.isFinite(v.durationSec) ||
    v.durationSec < 0.2 ||
    v.durationSec > MAX_VOICE_NOTE_SECONDS
  ) {
    return undefined;
  }
  const durationSec = Math.round(v.durationSec * 10) / 10;
  let waveform: number[] | undefined;
  if (Array.isArray(v.waveform) && v.waveform.length > 0) {
    const clean = v.waveform
      .slice(0, 32)
      .map((n) =>
        typeof n === "number" && Number.isFinite(n)
          ? Math.round(Math.min(100, Math.max(8, n)))
          : null,
      )
      .filter((n): n is number => n !== null);
    if (clean.length > 0) waveform = clean;
  }
  return waveform
    ? { dataUrl: v.dataUrl, durationSec, waveform }
    : { dataUrl: v.dataUrl, durationSec };
}

export function isValidVoiceNote(value: unknown): value is ChatVoiceNote {
  return sanitizeVoiceNote(value) !== undefined;
}

export function cleanChatText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_CHAT_LENGTH);
}

export function normalizeReadBy(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function mergeReadArrays(a?: readonly number[], b?: readonly number[]): number[] | undefined {
  const combined = normalizeReadBy([...(a ?? []), ...(b ?? [])]);
  return combined.length > 0 ? combined : undefined;
}

function withReadBy(message: ChatMessage, readBy?: readonly number[]): ChatMessage {
  const normalized = normalizeReadBy(readBy ?? message.readBy);
  const voiceNote = message.voiceNote ? sanitizeVoiceNote(message.voiceNote) : undefined;
  const base: ChatMessage = voiceNote
    ? { ...message, voiceNote }
    : message.voiceNote !== undefined
      ? (({ voiceNote: _v, ...rest }) => rest)(message)
      : message;
  if (normalized.length === 0) {
    if (base.readBy === undefined) return base;
    const { readBy: _omitted, ...rest } = base;
    return rest;
  }
  return { ...base, readBy: normalized };
}

function isValidChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const msg = value as Partial<ChatMessage>;
  const hasVoice = isValidVoiceNote(msg.voiceNote);
  const hasText = typeof msg.text === "string" && msg.text.length > 0;
  return (
    typeof msg.id === "string" &&
    msg.id.length > 0 &&
    typeof msg.seat === "number" &&
    Number.isInteger(msg.seat) &&
    msg.seat >= 0 &&
    typeof msg.sender === "string" &&
    (hasText || hasVoice) &&
    typeof msg.sentAt === "string"
  );
}

/** Extracts persisted chat messages from either lobby `{ chat }` or full `GameState`. */
export function extractChatMessages(state: unknown): ChatMessage[] {
  if (!state || typeof state !== "object") return [];
  const raw = (state as { chat?: unknown }).chat;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isValidChatMessage)
    .map((m) => {
      const normalized = withReadBy(m);
      if (!normalized.text && normalized.voiceNote) {
        return { ...normalized, text: formatVoiceNoteSummary(normalized.voiceNote.durationSec) };
      }
      return normalized;
    })
    .slice(-MAX_CHAT_HISTORY);
}

/** Idempotently appends a chat message by id (merging read receipts) and trims history to MAX_CHAT_HISTORY. */
export function appendChatMessage(
  list: readonly ChatMessage[],
  message: ChatMessage,
): ChatMessage[] {
  const existingIdx = list.findIndex((m) => m.id === message.id);
  if (existingIdx !== -1) {
    const existing = list[existingIdx]!;
    const mergedReads = mergeReadArrays(existing.readBy, message.readBy);
    const sameLength = (existing.readBy?.length ?? 0) === (mergedReads?.length ?? 0);
    if (sameLength) {
      return list as ChatMessage[];
    }
    const next = [...list];
    next[existingIdx] = withReadBy(existing, mergedReads);
    return next;
  }
  const next = [...list, withReadBy(message)];
  return next.length > MAX_CHAT_HISTORY ? next.slice(-MAX_CHAT_HISTORY) : next;
}

/** Merges server-persisted messages with optimistic/realtime messages and unions their readBy seats. */
export function mergeChatMessages(
  serverMessages: readonly ChatMessage[],
  liveMessages: readonly ChatMessage[],
): ChatMessage[] {
  const indexById = new Map<string, number>();
  const merged: ChatMessage[] = [];
  for (const m of serverMessages) {
    const existingIdx = indexById.get(m.id);
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx]!;
      merged[existingIdx] = withReadBy(existing, mergeReadArrays(existing.readBy, m.readBy));
      continue;
    }
    indexById.set(m.id, merged.length);
    merged.push(withReadBy(m));
  }
  for (const m of liveMessages) {
    const existingIdx = indexById.get(m.id);
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx]!;
      merged[existingIdx] = withReadBy(existing, mergeReadArrays(existing.readBy, m.readBy));
      continue;
    }
    indexById.set(m.id, merged.length);
    merged.push(withReadBy(m));
  }
  return merged.length > MAX_CHAT_HISTORY ? merged.slice(-MAX_CHAT_HISTORY) : merged;
}

/** Marks messages from other seats as read by `seat`, returning changed message IDs. */
export function markMessagesReadBySeat(
  list: readonly ChatMessage[],
  seat: number,
  messageIds?: readonly string[],
): { next: ChatMessage[]; changedIds: string[] } {
  if (!Number.isInteger(seat) || seat < 0) {
    return { next: list as ChatMessage[], changedIds: [] };
  }
  const targetSet = messageIds ? new Set(messageIds) : null;
  const changedIds: string[] = [];
  let changed = false;

  const next = list.map((m) => {
    if (m.seat === seat) return m;
    if (targetSet && !targetSet.has(m.id)) return m;
    const currentReads = normalizeReadBy(m.readBy);
    if (currentReads.includes(seat)) return m;
    changed = true;
    changedIds.push(m.id);
    return withReadBy(m, [...currentReads, seat]);
  });

  return {
    next: changed ? next : (list as ChatMessage[]),
    changedIds,
  };
}

/** Merges a map of live client-side read receipts (`messageId -> seats`) into a chat list. */
export function applyReadReceiptsToMessages(
  list: readonly ChatMessage[],
  receipts: Readonly<Record<string, readonly number[]>>,
): ChatMessage[] {
  let changed = false;
  const next = list.map((m) => {
    const extra = receipts[m.id];
    if (!extra?.length) return m;
    const merged = mergeReadArrays(m.readBy, extra);
    if ((merged?.length ?? 0) === (m.readBy?.length ?? 0)) return m;
    changed = true;
    return withReadBy(m, merged);
  });
  return changed ? next : (list as ChatMessage[]);
}

/** Collects IDs of messages sent by other players that `viewerSeat` has not yet read. */
export function collectUnreadChatMessageIds(
  messages: readonly ChatMessage[],
  viewerSeat: number | undefined,
): string[] {
  if (viewerSeat === undefined || !Number.isInteger(viewerSeat) || viewerSeat < 0) return [];
  const ids: string[] = [];
  for (const m of messages) {
    if (m.seat === viewerSeat) continue;
    if (m.readBy?.includes(viewerSeat)) continue;
    ids.push(m.id);
  }
  return ids;
}

/** Resolves the participant objects (icons + names) of players who have read `message`. */
export function getMessageReaders(
  message: ChatMessage,
  players: readonly ChatParticipant[],
): ChatParticipant[] {
  const readSeats = normalizeReadBy(message.readBy).filter((seat) => seat !== message.seat);
  if (readSeats.length === 0) return [];
  return readSeats.map((seat) => {
    const participant = players.find((p) => p.seat === seat);
    return participant ?? { seat, name: `Player ${seat + 1}` };
  });
}

export interface ChatParticipant {
  seat: number;
  name: string;
  avatar?: string | null | undefined;
}

export interface ActiveMentionMatch {
  start: number;
  end: number;
  query: string;
}

export interface ChatTextSegment {
  text: string;
  mentionSeat?: number | undefined;
  mentionName?: string | undefined;
}

/**
 * Detects an in-progress `@query` mention right before `cursor` (starting at
 * index 0 or after whitespace) so the chat box can offer player suggestions.
 */
export function findActiveMention(text: string, cursor: number): ActiveMentionMatch | null {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  const before = text.slice(0, safeCursor);
  const atIndex = before.lastIndexOf("@");
  if (atIndex === -1) return null;
  if (atIndex > 0 && !/\s/.test(before[atIndex - 1]!)) return null;
  const query = before.slice(atIndex + 1);
  if (/[\n\r]/.test(query)) return null;
  return { start: atIndex, end: safeCursor, query };
}

/** Filters and orders table participants matching an `@query` prefix/substring. */
export function filterMentionCandidates(
  players: readonly ChatParticipant[],
  query: string,
  viewerSeat?: number,
): ChatParticipant[] {
  const cleanQuery = query.trim().toLowerCase();
  const matches = players.filter((p) => {
    const cleanName = p.name.trim();
    if (!cleanName) return false;
    if (!cleanQuery) return true;
    return cleanName.toLowerCase().includes(cleanQuery);
  });

  return matches.sort((a, b) => {
    const aSelf = viewerSeat !== undefined && a.seat === viewerSeat ? 1 : 0;
    const bSelf = viewerSeat !== undefined && b.seat === viewerSeat ? 1 : 0;
    if (aSelf !== bSelf) return aSelf - bSelf;

    if (cleanQuery) {
      const aStarts = a.name.trim().toLowerCase().startsWith(cleanQuery) ? 0 : 1;
      const bStarts = b.name.trim().toLowerCase().startsWith(cleanQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
    }

    return a.seat - b.seat;
  });
}

/** Replaces an active `@query` span with `@PlayerName ` and returns the next cursor position. */
export function applyMention(
  text: string,
  match: ActiveMentionMatch,
  playerName: string,
): { text: string; cursor: number } {
  const tag = `@${playerName.trim()} `;
  const before = text.slice(0, match.start);
  const after = text.slice(match.end).replace(/^\s+/, "");
  const nextText = `${before}${tag}${after}`.slice(0, MAX_CHAT_LENGTH);
  const nextCursor = Math.min(before.length + tag.length, nextText.length);
  return { text: nextText, cursor: nextCursor };
}

function isBoundaryAfterMention(char: string | undefined): boolean {
  return char === undefined || /[\s.,!?;:)'"\]]/.test(char);
}

/** Splits chat message text into plain segments and `@Player` tagged segments. */
export function segmentChatMentions(
  text: string,
  players: readonly ChatParticipant[] = [],
): ChatTextSegment[] {
  if (!text) return [];
  const sortedPlayers = [...players]
    .filter((p) => p.name.trim().length > 0)
    .sort((a, b) => b.name.trim().length - a.name.trim().length);

  const segments: ChatTextSegment[] = [];
  let plainStart = 0;
  let i = 0;

  while (i < text.length) {
    if (text[i] === "@" && (i === 0 || /[\s(["']/.test(text[i - 1]!))) {
      const afterAt = text.slice(i + 1);
      const lowerAfterAt = afterAt.toLowerCase();

      let matchedPlayer: ChatParticipant | undefined;
      for (const p of sortedPlayers) {
        const name = p.name.trim();
        if (
          lowerAfterAt.startsWith(name.toLowerCase()) &&
          isBoundaryAfterMention(afterAt[name.length])
        ) {
          matchedPlayer = p;
          break;
        }
      }

      if (matchedPlayer) {
        if (i > plainStart) segments.push({ text: text.slice(plainStart, i) });
        const len = 1 + matchedPlayer.name.trim().length;
        segments.push({
          text: text.slice(i, i + len),
          mentionSeat: matchedPlayer.seat,
          mentionName: matchedPlayer.name.trim(),
        });
        i += len;
        plainStart = i;
        continue;
      }

      const wordMatch = /^@([A-Za-z0-9_]{2,24})/.exec(text.slice(i));
      if (wordMatch && isBoundaryAfterMention(text[i + wordMatch[0].length])) {
        if (i > plainStart) segments.push({ text: text.slice(plainStart, i) });
        segments.push({
          text: wordMatch[0],
          mentionName: wordMatch[1],
        });
        i += wordMatch[0].length;
        plainStart = i;
        continue;
      }
    }
    i += 1;
  }

  if (plainStart < text.length) {
    segments.push({ text: text.slice(plainStart) });
  }

  return segments;
}

/** Returns true when `playerName` is tagged in `text` via `@PlayerName`. */
export function isPlayerMentioned(
  text: string,
  playerName: string | undefined,
  players: readonly ChatParticipant[] = [],
): boolean {
  const cleanTarget = playerName?.trim().toLowerCase();
  if (!cleanTarget) return false;
  const effectivePlayers = players.length > 0 ? players : [{ seat: 0, name: playerName!.trim() }];
  return segmentChatMentions(text, effectivePlayers).some(
    (seg) => seg.mentionName?.toLowerCase() === cleanTarget,
  );
}
