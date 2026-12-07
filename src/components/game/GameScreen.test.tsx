import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createGame, type Action, type GameState } from "@/game/engine";
import { LAGOS_EVENTS } from "@/game/events";
import { GameScreen } from "./GameScreen";

function makeOnlineGame(patch?: Partial<GameState>): GameState {
  const base = createGame([
    { name: "Ada", isCpu: false },
    { name: "Tunde", isCpu: false },
  ]);
  return { ...base, ...patch };
}

describe("GameScreen mobile & online play controls", () => {
  it("pins ActionBar to mobile viewport bottom, shows turn ownership, and guards double-taps while sending", async () => {
    let resolveSend!: () => void;
    const send = vi.fn(
      (_a: Action) =>
        new Promise<void>((resolve) => {
          resolveSend = resolve;
        }),
    );

    const base = makeOnlineGame();
    const game: GameState = {
      ...base,
      phase: "buy",
      players: [{ ...base.players[0]!, position: 1 }, base.players[1]!],
    };

    const { container } = render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send }}
      />,
    );

    // Header shows mobile turn badge and ActionBar is fixed to viewport bottom under @container/game.
    expect(screen.getAllByText(/Your turn/).length).toBeGreaterThanOrEqual(1);
    const fixedBar = container.querySelector(".fixed.inset-x-2.bottom-2");
    expect(fixedBar).toBeInTheDocument();
    expect(fixedBar?.className).toContain("@min-[620px]/game:hidden");

    const buyButtons = screen.getAllByRole("button", { name: "Buy am" });
    expect(buyButtons.length).toBeGreaterThanOrEqual(1);
    expect(buyButtons[0]!.parentElement?.className).toContain("flex-wrap");

    // Rapid double tap only sends one online move while pending.
    fireEvent.click(buyButtons[0]!);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ type: "buy" });

    for (const btn of screen.getAllByRole("button", { name: "Buy am" })) {
      expect(btn).toBeDisabled();
    }
    for (const btn of screen.getAllByRole("button", { name: "Auction it" })) {
      expect(btn).toBeDisabled();
    }

    fireEvent.click(buyButtons[0]!);
    expect(send).toHaveBeenCalledTimes(1);

    resolveSend();
    await waitFor(() => {
      for (const btn of screen.getAllByRole("button", { name: "Buy am" })) {
        expect(btn).not.toBeDisabled();
      }
    });
  });

  it("lets a non-current player bid on mobile during an online auction", async () => {
    const send = vi.fn(async () => {});
    const game = makeOnlineGame({
      phase: "auction",
      current: 0,
      auction: { index: 1, bid: 0, bidder: null, turn: 1, out: [] },
    });

    render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 1, code: "ABC234", send }}
      />,
    );

    expect(screen.getAllByText(/Your turn/).length).toBeGreaterThanOrEqual(1);
    const bidButtons = screen.getAllByRole("button", { name: /Bid ₦10k/ });
    fireEvent.click(bidButtons[0]!);
    expect(send).toHaveBeenCalledWith({ type: "bid", amount: 10 });
    await waitFor(() => expect(bidButtons[0]).not.toBeDisabled());
  });

  it("confirms host End game via AlertDialog instead of window.confirm", () => {
    const onEnd = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm");
    const game = makeOnlineGame();

    render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send: async () => {}, onEnd }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "End game" }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByText("End this game for everyone?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "End game" }));
    expect(onEnd).toHaveBeenCalledTimes(1);
    confirmSpy.mockRestore();
  });

  it("toggles sound effects on and off and persists the preference", () => {
    window.localStorage.clear();
    const game = makeOnlineGame();

    render(<GameScreen game={game} setGame={() => {}} onQuit={() => {}} onNewGame={() => {}} />);

    const toggle = screen.getByRole("button", { name: "Mute sound effects" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Unmute sound effects" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(window.localStorage.getItem("ekopoly-sound-v1")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Unmute sound effects" }));
    expect(screen.getByRole("button", { name: "Mute sound effects" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(window.localStorage.getItem("ekopoly-sound-v1")).toBe("true");
  });

  it("toggles background music on and off and persists the preference", () => {
    window.localStorage.clear();
    const game = makeOnlineGame();

    render(<GameScreen game={game} setGame={() => {}} onQuit={() => {}} onNewGame={() => {}} />);

    const toggle = screen.getByRole("button", { name: "Turn music off" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Turn music on" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(window.localStorage.getItem("ekopoly-music-v1")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Turn music on" }));
    expect(screen.getByRole("button", { name: "Turn music off" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(window.localStorage.getItem("ekopoly-music-v1")).toBe("true");
  });

  it("renders online table chat, sends messages and quick banter, and tracks unread count on mobile", () => {
    const onSend = vi.fn();
    const game = makeOnlineGame();
    const initialMessages = [
      {
        id: "m1",
        seat: 1,
        sender: "Tunde",
        text: "Who get Lekki?",
        sentAt: "2026-11-24T07:00:00.000Z",
      },
    ];

    const { rerender } = render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{
          seat: 0,
          code: "ABC234",
          send: async () => {},
          chat: { messages: initialMessages, onSend },
        }}
      />,
    );

    expect(screen.getByText("Who get Lekki?")).toBeInTheDocument();

    const input = screen.getByLabelText("Chat message");
    fireEvent.change(input, { target: { value: "I dey come!" } });
    fireEvent.click(screen.getByRole("button", { name: "Send chat message" }));
    expect(onSend).toHaveBeenCalledWith("I dey come!");

    fireEvent.click(screen.getByRole("button", { name: "Oya roll!" }));
    expect(onSend).toHaveBeenCalledWith("Oya roll!");

    // Incoming remote message increments unread badge on mobile chat trigger while drawer is closed.
    rerender(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{
          seat: 0,
          code: "ABC234",
          send: async () => {},
          chat: {
            messages: [
              ...initialMessages,
              {
                id: "m2",
                seat: 1,
                sender: "Tunde",
                text: "Pay rent!",
                sentAt: "2026-11-24T07:01:00.000Z",
              },
            ],
            onSend,
          },
        }}
      />,
    );

    const mobileChatBtn = screen.getByRole("button", { name: "Open table chat (1 unread)" });
    fireEvent.click(mobileChatBtn);
    expect(screen.getByRole("button", { name: "Close chat" })).toBeInTheDocument();
  });

  it("defers marking mobile chat messages read until the mobile chat drawer is opened and renders reader icons", () => {
    const matchMediaSpy = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal("matchMedia", matchMediaSpy);

    const onSend = vi.fn();
    const onMarkRead = vi.fn();
    const game = makeOnlineGame();
    const messages = [
      {
        id: "m1",
        seat: 0,
        sender: "Ada",
        text: "Welcome!",
        sentAt: "2026-11-24T07:00:00.000Z",
        readBy: [1],
      },
      {
        id: "m2",
        seat: 1,
        sender: "Tunde",
        text: "Let's roll",
        sentAt: "2026-11-24T07:01:00.000Z",
      },
    ];

    render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{
          seat: 0,
          code: "ABC234",
          send: async () => {},
          chat: { messages, onSend, onMarkRead },
        }}
      />,
    );

    try {
      expect(screen.getByRole("group", { name: "Read by Tunde" })).toBeInTheDocument();
      expect(onMarkRead).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "Open table chat" }));
      expect(onMarkRead).toHaveBeenCalledWith(["m2"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("displays Dynamic Lagos Event pop-up modal, banner, and D3 board highlight overlay", async () => {
    const roadworks = LAGOS_EVENTS.find((e) => e.id === "badagry_roadworks")!;
    const game = makeOnlineGame({
      round: 8,
      activeEvent: roadworks,
      eventExpiresAtRound: 8 + roadworks.durationRounds,
    });

    const { rerender } = render(
      <GameScreen game={game} setGame={() => {}} onQuit={() => {}} onNewGame={() => {}} />,
    );

    // Pop-up notification opens automatically for a newly triggered event.
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getAllByText(roadworks.title).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(roadworks.description)).toBeInTheDocument();

    // D3 board overlay highlights all 22 property spaces in red during Road Construction.
    const overlay = screen.getByTestId("board-event-overlay");
    expect(overlay).toHaveAttribute("data-event-id", "badagry_roadworks");
    expect(overlay).toHaveAttribute("data-event-tone", "alert");
    expect(overlay).toHaveAttribute("data-event-tint", "#dc2626");
    expect(overlay).toHaveAttribute("data-affected-count", "22");
    const tintRects = overlay.querySelectorAll("rect.event-cell-tint");
    expect(tintRects.length).toBe(22);
    expect(tintRects[0]).toHaveAttribute("fill", "#dc2626");

    // Closing modal leaves the active event banner visible, and Details re-opens it.
    fireEvent.click(screen.getByRole("button", { name: "Got it, continue game" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    expect(screen.getByText(/Lagos Event · Disruption/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    // Targeted property group event highlights only that group + draws D3 connector links.
    const lekkiFlood = LAGOS_EVENTS.find((e) => e.id === "lekki_flood")!;
    rerender(
      <GameScreen
        game={makeOnlineGame({
          round: 16,
          activeEvent: lekkiFlood,
          eventExpiresAtRound: 16 + lekkiFlood.durationRounds,
        })}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
      />,
    );
    expect(overlay).toHaveAttribute("data-affected-count", "3");
    expect(overlay.querySelectorAll("g.event-cell").length).toBe(3);
    expect(overlay.querySelectorAll("path.event-group-link").length).toBe(2);
  });

  it("opens easy-to-pick build and mortgage options when clicking an owned property or house", async () => {
    const base = makeOnlineGame();
    const holdings = {
      ...base.holdings,
      1: { owner: 0, houses: 0, mortgaged: false }, // Makoko (brown)
      3: { owner: 0, houses: 0, mortgaged: false }, // Ajegunle (brown)
      5: { owner: 1, houses: 0, mortgaged: false }, // Oshodi Danfo Park (owned by Tunde)
    };
    const send = vi.fn(async () => {});
    const game = makeOnlineGame({ holdings, phase: "end", current: 0 });

    render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send }}
      />,
    );

    // Clicking opponent's property does not open quick-manage dialog.
    fireEvent.click(screen.getAllByRole("button", { name: "Oshodi Danfo Park" })[0]!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Clicking owned property (Makoko) on the board opens quick-manage dialog with Build & Mortgage options.
    fireEvent.click(screen.getAllByRole("button", { name: "Makoko" })[0]!);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();

    const buildBtn = within(dialog).getByRole("button", { name: /Build House 1/ });
    expect(buildBtn).not.toBeDisabled();
    fireEvent.click(buildBtn);
    await waitFor(() => expect(send).toHaveBeenCalledWith({ type: "build", index: 1 }));

    const mortgageBtn = within(dialog).getByRole("button", { name: /Mortgage Property/ });
    expect(mortgageBtn).not.toBeDisabled();
    fireEvent.click(mortgageBtn);
    await waitFor(() => expect(send).toHaveBeenCalledWith({ type: "mortgage", index: 1 }));

    // Switching to sibling property in the same color group updates dialog target.
    fireEvent.click(within(dialog).getByRole("button", { name: /Ajegunle/ }));
    expect(within(dialog).getByRole("heading", { name: "Ajegunle" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("displays a clear TurnStatusBar showing whose turn it currently is and turn order", () => {
    const game = makeOnlineGame({ current: 1, phase: "roll" });
    const { rerender } = render(
      <GameScreen game={game} setGame={() => {}} onQuit={() => {}} onNewGame={() => {}} />,
    );

    const statusBar = screen.getByTestId("turn-status-bar");
    expect(within(statusBar).getByText("Tunde's turn")).toBeInTheDocument();
    expect(within(statusBar).getByText("Roll dice")).toBeInTheDocument();
    const orderList = within(statusBar).getByRole("list", { name: "Turn order" });
    expect(within(orderList).getByText("Tunde").closest("li")).toHaveAttribute(
      "aria-current",
      "true",
    );

    // Online viewer seeing their own turn sees "Your turn · Ada"
    rerender(
      <GameScreen
        game={makeOnlineGame({ current: 0, phase: "buy" })}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send: async () => {} }}
      />,
    );
    expect(within(statusBar).getByText("Your turn · Ada")).toBeInTheDocument();
    expect(within(statusBar).getByText("Buy or auction space")).toBeInTheDocument();
  });

  it("shows only the viewer's own Secret Mission in online mode and notifies privately upon completion", async () => {
    const base = makeOnlineGame();
    const game: GameState = {
      ...base,
      missions: {
        0: {
          missionId: "lagoon-side-hustle",
          completed: false,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
        1: {
          missionId: "danfo-fleet-starter",
          completed: false,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
      },
      holdings: {
        ...base.holdings,
        1: { owner: 0, houses: 0, mortgaged: false },
      },
    };

    const { rerender } = render(
      <GameScreen
        game={game}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send: async () => {} }}
      />,
    );

    const panel = screen.getByTestId("secret-mission-panel");
    expect(within(panel).getByText("Lagoon Side Hustle")).toBeInTheDocument();
    expect(within(panel).getByText("1 / 2 in set")).toBeInTheDocument();
    expect(screen.queryByText("Danfo Fleet Starter")).not.toBeInTheDocument();

    // Seat 1 completes their mission: Seat 0 must NOT see Seat 1's mission or private notification.
    const seat1Completed: GameState = {
      ...game,
      missions: {
        ...game.missions!,
        1: {
          missionId: "danfo-fleet-starter",
          completed: true,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
      },
    };

    rerender(
      <GameScreen
        game={seat1Completed}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send: async () => {} }}
      />,
    );

    expect(screen.queryByTestId("mission-complete-notification")).not.toBeInTheDocument();
    expect(screen.queryByText("Danfo Fleet Starter")).not.toBeInTheDocument();

    // Seat 0 completes their own mission -> private notification appears.
    const seat0Completed: GameState = {
      ...seat1Completed,
      missions: {
        ...seat1Completed.missions!,
        0: {
          missionId: "lagoon-side-hustle",
          completed: true,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
      },
    };

    rerender(
      <GameScreen
        game={seat0Completed}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send: async () => {} }}
      />,
    );

    const notice = await screen.findByTestId("mission-complete-notification");
    expect(within(notice).getByText(/Lagoon Side Hustle/)).toBeInTheDocument();
    expect(within(panel).getByText(/Mission complete/)).toBeInTheDocument();
  });

  it("hides Secret Missions behind a privacy cover in pass-and-play mode until revealed", () => {
    const base = makeOnlineGame();
    const game: GameState = {
      ...base,
      missions: {
        0: {
          missionId: "lagoon-side-hustle",
          completed: false,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
        1: {
          missionId: "danfo-fleet-starter",
          completed: false,
          stats: { rentCollectedTotal: 0, rentPaymentsCount: 0, goPasses: 0 },
        },
      },
    };

    const { rerender } = render(
      <GameScreen game={game} setGame={() => {}} onQuit={() => {}} onNewGame={() => {}} />,
    );

    const panel = screen.getByTestId("secret-mission-panel");
    expect(screen.queryByText("Lagoon Side Hustle")).not.toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Reveal Ada's secret mission" }));
    expect(within(panel).getByText("Lagoon Side Hustle")).toBeInTheDocument();

    // Advancing turn automatically re-locks the Secret Mission card for Tunde.
    rerender(
      <GameScreen
        game={{ ...game, current: 1, turn: 2 }}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
      />,
    );
    expect(screen.queryByText("Lagoon Side Hustle")).not.toBeInTheDocument();
    expect(screen.queryByText("Danfo Fleet Starter")).not.toBeInTheDocument();
    expect(
      within(panel).getByRole("button", { name: "Reveal Tunde's secret mission" }),
    ).toBeInTheDocument();
  });

  it("displays Lagos Opportunity pop-up cards, outcome reveals, and the Opportunities dashboard", async () => {
    const base = makeOnlineGame();
    const withOffer: GameState = {
      ...base,
      round: 2,
      current: 0,
      phase: "roll",
      opportunities: {
        ...base.opportunities!,
        available: [
          {
            uid: "opp-ui-1",
            opportunityId: "qm-balogun-resell",
            scope: "shared",
            targetPlayerId: null,
            createdRound: 2,
            expiresAtRound: 4,
            respondedBy: [],
          },
        ],
      },
    };

    const send = vi.fn(async () => {});
    const { rerender } = render(
      <GameScreen
        game={withOffer}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send }}
      />,
    );

    // Pop-up Opportunity Card renders automatically on active human turn
    const modal = await screen.findByTestId("opportunity-offer-modal");
    expect(within(modal).getByText("LAGOS OPPORTUNITY")).toBeInTheDocument();
    expect(within(modal).getByText("Balogun Lace & Ankara Flip")).toBeInTheDocument();

    // Accept dispatches acceptOpportunity
    fireEvent.click(within(modal).getByRole("button", { name: /Accept/ }));
    await waitFor(() =>
      expect(send).toHaveBeenCalledWith({ type: "acceptOpportunity", uid: "opp-ui-1" }),
    );

    // Dashboard shows distinct Available, Committed, and Earned financial breakdown + active investment
    const dashboard = screen.getByTestId("opportunities-dashboard");
    expect(within(dashboard).getByTestId("opp-available-cash")).toHaveTextContent("₦1.5M");
    expect(within(dashboard).getByTestId("opp-committed-cash")).toHaveTextContent("₦0");
    expect(within(dashboard).getByTestId("opp-total-earned")).toHaveTextContent("₦0");

    // Simulate state after accepting a delayed investment + instant outcome reveal notice
    const updatedState: GameState = {
      ...base,
      round: 2,
      current: 0,
      phase: "roll",
      players: [{ ...base.players[0]!, money: 1420 }, base.players[1]!],
      opportunities: {
        ...base.opportunities!,
        offerSeq: 2,
        txSeq: 2,
        noticeSeq: 1,
        available: [],
        active: [
          {
            uid: "opp-del-1",
            opportunityId: "biz-yaba-buka",
            playerId: 0,
            kind: "delayed",
            committedAmount: 80,
            acceptedRound: 2,
            resolvesAtRound: 4,
            progress: 0,
            target: 2,
          },
        ],
        transactions: [
          {
            id: 1,
            playerId: 0,
            uid: "opp-del-1",
            title: "Yaba Amala & Buka Pop-Up",
            type: "invest",
            amount: -80,
            round: 2,
            turn: 3,
          },
        ],
        notices: [
          {
            seq: 1,
            playerId: 0,
            uid: "opp-ui-1",
            opportunityId: "qm-balogun-resell",
            title: "Balogun Lace & Ankara Flip",
            outcomeType: "instant",
            status: "won",
            invested: 60,
            payout: 110,
            netChange: 50,
            summary: "Sold out before afternoon traffic! Instant ₦110k payout.",
            round: 2,
            turn: 3,
          },
        ],
      },
    };

    rerender(
      <GameScreen
        game={updatedState}
        setGame={() => {}}
        onQuit={() => {}}
        onNewGame={() => {}}
        online={{ seat: 0, code: "ABC234", send }}
      />,
    );

    const reveal = await screen.findByTestId("opportunity-reveal-modal");
    expect(within(reveal).getByText("Balogun Lace & Ankara Flip")).toBeInTheDocument();
    expect(within(reveal).getByText("+₦50k")).toBeInTheDocument();
    fireEvent.click(within(reveal).getByRole("button", { name: "Continue Game" }));

    expect(within(dashboard).getByTestId("opp-available-cash")).toHaveTextContent("₦1.42M");
    expect(within(dashboard).getByTestId("opp-committed-cash")).toHaveTextContent("₦80k");
    expect(within(dashboard).getByText(/Yaba Amala & Buka Pop-Up/)).toBeInTheDocument();
    expect(within(dashboard).getByText("2 rounds")).toBeInTheDocument();

    fireEvent.click(within(dashboard).getByRole("tab", { name: "Ledger" }));
    expect(within(dashboard).getByText("-₦80k")).toBeInTheDocument();
  });
});
