import { describe, expect, it } from "vitest";
import {
  MAX_CHAT_HISTORY,
  MAX_CHAT_LENGTH,
  appendChatMessage,
  cleanChatText,
  extractChatMessages,
  mergeChatMessages,
  type ChatMessage,
} from "./chat";

function msg(id: string, text = "Hello", seat = 0): ChatMessage {
  return { id, seat, sender: `Player ${seat + 1}`, text, sentAt: "2026-11-24T07:00:00.000Z" };
}

describe("online chat helpers", () => {
  it("normalizes whitespace and clamps message length", () => {
    expect(cleanChatText("  Oya\n\troll   the dice!  ")).toBe("Oya roll the dice!");
    expect(cleanChatText("   ")).toBe("");
    const over = "a".repeat(MAX_CHAT_LENGTH + 25);
    expect(cleanChatText(over)).toHaveLength(MAX_CHAT_LENGTH);
  });

  it("extracts valid messages from lobby or game state and ignores malformed entries", () => {
    expect(extractChatMessages(null)).toEqual([]);
    expect(
      extractChatMessages({
        chat: [
          msg("m1", "Ready!"),
          { id: "", seat: 0, sender: "X", text: "bad", sentAt: "now" },
          { id: "m2", seat: -1, sender: "X", text: "bad seat", sentAt: "now" },
          msg("m3", "Let's go", 1),
        ],
      }),
    ).toEqual([msg("m1", "Ready!"), msg("m3", "Let's go", 1)]);
  });

  it("appends idempotently and enforces history cap", () => {
    const initial = [msg("m1", "First")];
    expect(appendChatMessage(initial, msg("m1", "Duplicate"))).toBe(initial);

    let list: ChatMessage[] = [];
    for (let i = 0; i < MAX_CHAT_HISTORY + 10; i++) {
      list = appendChatMessage(list, msg(`m-${i}`, `Message ${i}`));
    }
    expect(list).toHaveLength(MAX_CHAT_HISTORY);
    expect(list[0]?.id).toBe("m-10");
  });

  it("merges server and live messages without duplicating ids", () => {
    const server = [msg("m1", "From server"), msg("m2", "Confirmed")];
    const live = [msg("m2", "Confirmed"), msg("m3", "Optimistic", 1)];
    expect(mergeChatMessages(server, live)).toEqual([
      msg("m1", "From server"),
      msg("m2", "Confirmed"),
      msg("m3", "Optimistic", 1),
    ]);
  });

  it("detects active @mentions, filters players, and inserts @PlayerName cleanly", async () => {
    const { applyMention, filterMentionCandidates, findActiveMention } = await import("./chat");
    const players = [
      { seat: 0, name: "Ada" },
      { seat: 1, name: "Chief Emeka" },
      { seat: 2, name: "Tunde" },
    ];

    const match = findActiveMention("Hey @ch", 7);
    expect(match).toEqual({ start: 4, end: 7, query: "ch" });
    expect(findActiveMention("email@test.com", 14)).toBeNull();

    const filtered = filterMentionCandidates(players, match!.query, 0);
    expect(filtered.map((p) => p.name)).toEqual(["Chief Emeka"]);

    // Self is ranked after other players when query is empty
    expect(filterMentionCandidates(players, "", 0).map((p) => p.seat)).toEqual([1, 2, 0]);

    const applied = applyMention("Hey @ch", match!, "Chief Emeka");
    expect(applied).toEqual({ text: "Hey @Chief Emeka ", cursor: 17 });
  });

  it("segments @mentions (including multi-word names) and detects tagged player", async () => {
    const { isPlayerMentioned, segmentChatMentions } = await import("./chat");
    const players = [
      { seat: 0, name: "Ada" },
      { seat: 1, name: "Chief Emeka" },
    ];

    const segments = segmentChatMentions("Oya @Chief Emeka, pay @Ada!", players);
    expect(segments).toEqual([
      { text: "Oya " },
      { text: "@Chief Emeka", mentionSeat: 1, mentionName: "Chief Emeka" },
      { text: ", pay " },
      { text: "@Ada", mentionSeat: 0, mentionName: "Ada" },
      { text: "!" },
    ]);

    expect(isPlayerMentioned("Oya @Chief Emeka, pay!", "Chief Emeka", players)).toBe(true);
    expect(isPlayerMentioned("Oya @chief emeka, pay!", "Chief Emeka", players)).toBe(true);
    expect(isPlayerMentioned("Oya @Chief Emeka, pay!", "Ada", players)).toBe(false);
  });

  it("tracks read receipts per seat, merges readBy unions, and resolves reader icons", async () => {
    const {
      applyReadReceiptsToMessages,
      collectUnreadChatMessageIds,
      extractChatMessages,
      getMessageReaders,
      markMessagesReadBySeat,
      mergeChatMessages,
    } = await import("./chat");

    const players = [
      { seat: 0, name: "Ada", avatar: "🦁" },
      { seat: 1, name: "Tunde", avatar: null },
      { seat: 2, name: "Bisi", avatar: "👑" },
    ];

    const list: ChatMessage[] = [
      msg("m1", "Hello table", 0),
      msg("m2", "On my way!", 1),
      { ...msg("m3", "Roll dice", 0), readBy: [1] },
    ];

    // Seat 1 reads all messages (should ignore m2 authored by seat 1 and already-read m3)
    const { next: afterSeat1, changedIds } = markMessagesReadBySeat(list, 1);
    expect(changedIds).toEqual(["m1"]);
    expect(afterSeat1[0]?.readBy).toEqual([1]);
    expect(afterSeat1[1]?.readBy).toBeUndefined();

    // Idempotent second call keeps same array reference
    const repeat = markMessagesReadBySeat(afterSeat1, 1);
    expect(repeat.changedIds).toEqual([]);
    expect(repeat.next).toBe(afterSeat1);

    // Collects unread message IDs only for messages from other seats
    expect(collectUnreadChatMessageIds(afterSeat1, 2)).toEqual(["m1", "m2", "m3"]);
    expect(collectUnreadChatMessageIds(afterSeat1, 1)).toEqual([]);

    // Merges readBy across server + live messages and live receipt map
    const merged = mergeChatMessages(
      [{ ...msg("m1", "Hello table", 0), readBy: [1] }],
      [{ ...msg("m1", "Hello table", 0), readBy: [2] }],
    );
    expect(merged[0]?.readBy).toEqual([1, 2]);

    const withLive = applyReadReceiptsToMessages(list, { m1: [2, 0] });
    expect(getMessageReaders(withLive[0]!, players).map((p) => p.name)).toEqual(["Bisi"]);

    const extracted = extractChatMessages({
      chat: [{ ...msg("m1", "Hello", 0), readBy: [1, -1, 1, 2] }],
    });
    expect(extracted[0]?.readBy).toEqual([1, 2]);
  });

  it("sanitizes voice notes, formats durations, and preserves voiceNote in extract/merge", async () => {
    const {
      MAX_VOICE_NOTE_DATA_URL_LENGTH,
      formatVoiceDuration,
      formatVoiceNoteSummary,
      isVoiceNoteAutoSummary,
      sanitizeVoiceNote,
    } = await import("./chat");

    expect(formatVoiceDuration(0)).toBe("0:00");
    expect(formatVoiceDuration(4.4)).toBe("0:04");
    expect(formatVoiceDuration(20)).toBe("0:20");
    expect(formatVoiceNoteSummary(6)).toBe("Voice note (0:06)");
    expect(isVoiceNoteAutoSummary("Voice note (0:06)")).toBe(true);
    expect(isVoiceNoteAutoSummary("Pay up! (0:06)")).toBe(false);

    const validUrl = "data:audio/webm;codecs=opus;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==";
    expect(
      sanitizeVoiceNote({
        dataUrl: validUrl,
        durationSec: 4.37,
        waveform: [5, 42.6, 150],
      }),
    ).toEqual({
      dataUrl: validUrl,
      durationSec: 4.4,
      waveform: [8, 43, 100],
    });

    // Rejects non-audio MIME, oversized payloads, or invalid durations
    expect(
      sanitizeVoiceNote({ dataUrl: "data:text/html;base64,AAAA", durationSec: 2 }),
    ).toBeUndefined();
    expect(
      sanitizeVoiceNote({
        dataUrl: `data:audio/webm;base64,${"A".repeat(MAX_VOICE_NOTE_DATA_URL_LENGTH)}`,
        durationSec: 3,
      }),
    ).toBeUndefined();
    expect(sanitizeVoiceNote({ dataUrl: validUrl, durationSec: 25 })).toBeUndefined();
    expect(sanitizeVoiceNote({ dataUrl: validUrl, durationSec: 0.1 })).toBeUndefined();

    const voiceMsg: ChatMessage = {
      id: "v1",
      seat: 1,
      sender: "Tunde",
      text: "",
      sentAt: "2026-12-07T12:00:00.000Z",
      voiceNote: { dataUrl: validUrl, durationSec: 5 },
    };
    const extracted = extractChatMessages({ chat: [voiceMsg] });
    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.text).toBe("Voice note (0:05)");
    expect(extracted[0]?.voiceNote?.dataUrl).toBe(validUrl);

    const merged = mergeChatMessages(extracted, [{ ...extracted[0]!, readBy: [0] }]);
    expect(merged[0]?.voiceNote?.durationSec).toBe(5);
    expect(merged[0]?.readBy).toEqual([0]);
  });
});
