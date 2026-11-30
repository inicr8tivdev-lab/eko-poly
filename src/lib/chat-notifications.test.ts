import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  collectIncomingChatMessages,
  isChatNotificationsEnabled,
  requestChatNotificationPermission,
  setChatNotificationsEnabled,
  showChatDeviceNotification,
} from "./chat-notifications";
import type { ChatMessage } from "./chat";

function msg(id: string, seat: number, text: string, sender = "Tunde"): ChatMessage {
  return { id, seat, sender, text, sentAt: "2026-11-30T15:00:00.000Z" };
}

describe("chat notifications", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("defaults chat notifications to allowed/enabled and persists toggle updates", () => {
    expect(isChatNotificationsEnabled()).toBe(true);
    setChatNotificationsEnabled(false);
    expect(isChatNotificationsEnabled()).toBe(false);
    setChatNotificationsEnabled(true);
    expect(isChatNotificationsEnabled()).toBe(true);
  });

  it("requests browser permission when default and fires device Notification when granted", async () => {
    const instances: Array<{ title: string; options?: NotificationOptions | undefined }> = [];
    const requestPermission = vi.fn(async () => "granted" as NotificationPermission);

    class MockNotification {
      static permission: NotificationPermission = "default";
      static requestPermission = requestPermission;
      onclick: (() => void) | null = null;
      close = vi.fn();
      constructor(title: string, options?: NotificationOptions) {
        instances.push({ title, options });
      }
    }

    vi.stubGlobal("Notification", MockNotification);

    const perm = await requestChatNotificationPermission();
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(perm).toBe("granted");

    MockNotification.permission = "granted";
    const shown = showChatDeviceNotification({
      message: msg("m1", 1, "Oya @Ada roll!", "Tunde"),
      roomCode: "ABC234",
      mentionedMe: true,
    });
    expect(shown).toBe(true);
    expect(instances).toHaveLength(1);
    expect(instances[0]?.title).toBe("Tunde tagged you in Ekopoly");
    expect(instances[0]?.options?.body).toBe("Oya @Ada roll!");

    setChatNotificationsEnabled(false);
    expect(
      showChatDeviceNotification({
        message: msg("m2", 1, "Another message", "Tunde"),
        roomCode: "ABC234",
      }),
    ).toBe(false);
  });

  it("collects only unseen incoming messages from other seats", () => {
    const seen = new Set<string>(["m1"]);
    const incoming = collectIncomingChatMessages(
      seen,
      [msg("m1", 1, "Old"), msg("m2", 0, "Mine", "Ada"), msg("m3", 1, "New one")],
      0,
    );
    expect(incoming.map((m) => m.id)).toEqual(["m3"]);
    expect(seen.has("m2")).toBe(true);
    expect(seen.has("m3")).toBe(true);
  });
});
