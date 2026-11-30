import icon from "@/assets/ekopoly-icon.png";
import type { ChatMessage } from "./chat";

export const CHAT_NOTIFY_STORAGE_KEY = "ekopoly-chat-notify-v1";

export type ChatNotificationPermission = NotificationPermission | "unsupported";

export function isChatNotificationsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(CHAT_NOTIFY_STORAGE_KEY);
    return raw !== "false";
  } catch {
    return true;
  }
}

export function setChatNotificationsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHAT_NOTIFY_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    /* ignore storage restrictions */
  }
}

export function getBrowserNotificationPermission(): ChatNotificationPermission {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") {
    return "unsupported";
  }
  return window.Notification.permission;
}

export async function requestChatNotificationPermission(): Promise<ChatNotificationPermission> {
  if (typeof window === "undefined" || typeof window.Notification === "undefined") {
    return "unsupported";
  }
  if (window.Notification.permission !== "default") {
    return window.Notification.permission;
  }
  if (typeof window.Notification.requestPermission !== "function") {
    return window.Notification.permission;
  }
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function showChatDeviceNotification({
  message,
  roomCode,
  mentionedMe = false,
}: {
  message: ChatMessage;
  roomCode?: string | undefined;
  mentionedMe?: boolean | undefined;
}): boolean {
  if (!isChatNotificationsEnabled()) return false;
  if (typeof window === "undefined" || typeof window.Notification === "undefined") return false;
  if (window.Notification.permission !== "granted") return false;

  const title = mentionedMe
    ? `${message.sender} tagged you in Ekopoly`
    : roomCode
      ? `${message.sender} · Room ${roomCode}`
      : `${message.sender} · Ekopoly Chat`;

  try {
    const notification = new window.Notification(title, {
      body: message.text,
      tag: `ekopoly-chat-${message.id}`,
      icon,
      silent: false,
    });
    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
      } catch {
        /* ignore */
      }
    };
    window.setTimeout(() => {
      try {
        notification.close();
      } catch {
        /* ignore */
      }
    }, 6_000);
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns unseen incoming messages from other players while adding all message IDs
 * to `seenIds` so existing history or duplicate polls never re-trigger alerts.
 */
export function collectIncomingChatMessages(
  seenIds: Set<string>,
  messages: readonly ChatMessage[],
  mySeat?: number,
): ChatMessage[] {
  const incoming: ChatMessage[] = [];
  for (const m of messages) {
    if (seenIds.has(m.id)) continue;
    seenIds.add(m.id);
    if (mySeat !== undefined && m.seat === mySeat) continue;
    incoming.push(m);
  }
  return incoming;
}
