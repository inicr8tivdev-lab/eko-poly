import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OnlineChat } from "./OnlineChat";

describe("OnlineChat tagging, receipts & voice notes", () => {
  const players = [
    { seat: 0, name: "Ada" },
    { seat: 1, name: "Tunde" },
    { seat: 2, name: "Chief Emeka" },
  ];

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("suggests players on @, inserts @PlayerName cleanly, and highlights tagged messages", () => {
    const onSend = vi.fn();
    render(
      <OnlineChat
        messages={[
          {
            id: "m1",
            seat: 1,
            sender: "Tunde",
            text: "Pay rent @Ada!",
            sentAt: "2026-11-30T15:00:00.000Z",
          },
        ]}
        viewerSeat={0}
        viewerName="Ada"
        players={players}
        onSend={onSend}
      />,
    );

    // Highlighted mention & "Tagged you" indicator on incoming message tagging viewer
    expect(screen.getByText("Tagged you")).toBeInTheDocument();
    expect(screen.getByText("@Ada")).toBeInTheDocument();

    // Typing @ opens listbox of table players
    const input = screen.getByLabelText("Chat message") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Oya @tu", selectionStart: 7 } });

    const listbox = screen.getByRole("listbox", { name: "Tag a player" });
    expect(listbox).toBeInTheDocument();

    const option = screen.getByRole("option", { name: "@Tunde" });
    fireEvent.mouseDown(option);
    expect(input.value).toBe("Oya @Tunde ");

    fireEvent.submit(input.closest("form")!);
    expect(onSend).toHaveBeenCalledWith("Oya @Tunde");
  });

  it("defaults chat notifications toggle to enabled (pressed)", () => {
    render(<OnlineChat messages={[]} viewerSeat={0} players={players} onSend={() => {}} />);

    const alertBtn = screen.getByRole("button", { name: /chat notifications/i });
    expect(alertBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("shows reader player icons beside read messages and marks visible unread messages read", () => {
    const onMarkRead = vi.fn();
    const avatarPlayers = [
      { seat: 0, name: "Ada", avatar: "🦁" },
      { seat: 1, name: "Tunde", avatar: "🚕" },
      { seat: 2, name: "Chief Emeka", avatar: null },
    ];
    const messages = [
      {
        id: "m1",
        seat: 0,
        sender: "Ada",
        text: "Who get Lekki?",
        sentAt: "2026-11-30T15:00:00.000Z",
        readBy: [1, 2],
      },
      {
        id: "m2",
        seat: 0,
        sender: "Ada",
        text: "No gree for anybody",
        sentAt: "2026-11-30T15:01:00.000Z",
      },
      {
        id: "m3",
        seat: 1,
        sender: "Tunde",
        text: "Na me get Lekki!",
        sentAt: "2026-11-30T15:02:00.000Z",
      },
    ];

    const { rerender } = render(
      <OnlineChat
        messages={messages}
        viewerSeat={0}
        viewerName="Ada"
        players={avatarPlayers}
        onSend={() => {}}
        onMarkRead={onMarkRead}
        isVisible={false}
      />,
    );

    // Hidden chat (e.g., closed mobile drawer) does not mark messages read yet
    expect(onMarkRead).not.toHaveBeenCalled();

    // Message m1 read by Tunde (🚕) and Chief Emeka (seat 2 default 🏍️)
    const readGroup = screen.getByRole("group", { name: "Read by Tunde, Chief Emeka" });
    expect(readGroup).toBeInTheDocument();
    expect(readGroup).toHaveTextContent("🚕");
    expect(readGroup).toHaveTextContent("🏍️");

    // Unread sent message m2 displays sent indicator
    expect(screen.getByLabelText("Sent, not read yet")).toBeInTheDocument();

    // Becoming visible automatically marks unread remote message m3 as read
    rerender(
      <OnlineChat
        messages={messages}
        viewerSeat={0}
        viewerName="Ada"
        players={avatarPlayers}
        onSend={() => {}}
        onMarkRead={onMarkRead}
        isVisible
      />,
    );
    expect(onMarkRead).toHaveBeenCalledTimes(1);
    expect(onMarkRead).toHaveBeenCalledWith(["m3"]);
  });

  it("renders voice note player, toggles playback exclusively, and hides auto-summary text", () => {
    const playMock = vi.fn(() => Promise.resolve());
    const pauseMock = vi.fn();
    class MockAudio {
      src: string;
      preload = "metadata";
      duration = 4;
      currentTime = 0;
      play = playMock;
      pause = pauseMock;
      addEventListener = vi.fn();
      removeEventListener = vi.fn();
      constructor(src: string) {
        this.src = src;
      }
    }
    vi.stubGlobal("Audio", MockAudio);

    const sampleUrl = "data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==";
    render(
      <OnlineChat
        messages={[
          {
            id: "v1",
            seat: 1,
            sender: "Tunde",
            text: "Voice note (0:04)",
            sentAt: "2026-12-07T12:00:00.000Z",
            voiceNote: { dataUrl: sampleUrl, durationSec: 4, waveform: [25, 65, 90, 40] },
            readBy: [0],
          },
          {
            id: "v2",
            seat: 0,
            sender: "Ada",
            text: "Voice note (0:07)",
            sentAt: "2026-12-07T12:01:00.000Z",
            voiceNote: { dataUrl: sampleUrl, durationSec: 7 },
          },
        ]}
        viewerSeat={0}
        viewerName="Ada"
        players={players}
        onSend={() => {}}
      />,
    );

    // Auto summary is replaced by the waveform player UI
    expect(screen.queryByText("Voice note (0:04)")).not.toBeInTheDocument();
    expect(screen.getByText("0:04")).toBeInTheDocument();
    expect(screen.getByText("0:07")).toBeInTheDocument();

    const playButtons = screen.getAllByRole("button", { name: "Play voice note" });
    expect(playButtons).toHaveLength(2);

    fireEvent.click(playButtons[0]!);
    expect(screen.getByRole("button", { name: "Pause voice note" })).toBeInTheDocument();

    // Clicking play on the second voice note pauses the first
    fireEvent.click(screen.getByRole("button", { name: "Play voice note" }));
    expect(screen.getAllByRole("button", { name: "Pause voice note" })).toHaveLength(1);
    expect(playMock).toHaveBeenCalledTimes(2);
  });

  it("records a voice note, stops to preview, and sends it via onSend", async () => {
    const trackStop = vi.fn();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: trackStop }] })),
      },
    });

    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      mimeType = "audio/webm";
      state: RecordingState = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["voice-bytes"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", MockMediaRecorder);

    let fakeNow = 5_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => fakeNow);

    const onSend = vi.fn();
    render(<OnlineChat messages={[]} viewerSeat={0} players={players} onSend={onSend} />);

    const recordBtn = await screen.findByRole("button", { name: "Record voice note" });
    fireEvent.click(recordBtn);

    expect(await screen.findByRole("status", { name: "Recording voice note" })).toBeInTheDocument();
    fakeNow += 3_200;

    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));

    expect(await screen.findByLabelText("Voice note preview")).toBeInTheDocument();
    expect(trackStop).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Send voice note" }));
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledTimes(1);
    });
    const sentArg = onSend.mock.calls[0]?.[0] as {
      voiceNote?: { durationSec: number; dataUrl: string };
    };
    expect(sentArg.voiceNote?.durationSec).toBe(3.2);
    expect(sentArg.voiceNote?.dataUrl).toMatch(/^data:audio\/webm/);
  });
});
