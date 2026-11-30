import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OnlineChat } from "./OnlineChat";

describe("OnlineChat tagging & notifications", () => {
  const players = [
    { seat: 0, name: "Ada" },
    { seat: 1, name: "Tunde" },
    { seat: 2, name: "Chief Emeka" },
  ];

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
});
