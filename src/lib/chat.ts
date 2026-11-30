export const MAX_CHAT_LENGTH = 280;
export const MAX_CHAT_HISTORY = 80;

export const QUICK_CHAT_PHRASES = ["Oya roll!", "Pay up!", "Wahala!", "Nice deal", "GG!"] as const;

export interface ChatMessage {
  id: string;
  seat: number;
  sender: string;
  text: string;
  sentAt: string;
}

export function cleanChatText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_CHAT_LENGTH);
}

function isValidChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const msg = value as Partial<ChatMessage>;
  return (
    typeof msg.id === "string" &&
    msg.id.length > 0 &&
    typeof msg.seat === "number" &&
    Number.isInteger(msg.seat) &&
    msg.seat >= 0 &&
    typeof msg.sender === "string" &&
    typeof msg.text === "string" &&
    msg.text.length > 0 &&
    typeof msg.sentAt === "string"
  );
}

/** Extracts persisted chat messages from either lobby `{ chat }` or full `GameState`. */
export function extractChatMessages(state: unknown): ChatMessage[] {
  if (!state || typeof state !== "object") return [];
  const raw = (state as { chat?: unknown }).chat;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidChatMessage).slice(-MAX_CHAT_HISTORY);
}

/** Idempotently appends a chat message by id and trims history to MAX_CHAT_HISTORY. */
export function appendChatMessage(
  list: readonly ChatMessage[],
  message: ChatMessage,
): ChatMessage[] {
  if (list.some((m) => m.id === message.id)) {
    return list as ChatMessage[];
  }
  const next = [...list, message];
  return next.length > MAX_CHAT_HISTORY ? next.slice(-MAX_CHAT_HISTORY) : next;
}

/** Merges server-persisted messages with optimistic/realtime messages without duplicates. */
export function mergeChatMessages(
  serverMessages: readonly ChatMessage[],
  liveMessages: readonly ChatMessage[],
): ChatMessage[] {
  const seen = new Set<string>();
  const merged: ChatMessage[] = [];
  for (const m of serverMessages) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    merged.push(m);
  }
  for (const m of liveMessages) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    merged.push(m);
  }
  return merged.length > MAX_CHAT_HISTORY ? merged.slice(-MAX_CHAT_HISTORY) : merged;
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
