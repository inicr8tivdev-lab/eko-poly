import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MusicToggle } from "./MusicToggle";

describe("MusicToggle volume levels", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders Low, Mid, and High levels with Mid selected by default and persists selection", () => {
    render(<MusicToggle compactOnMobile={false} />);

    const lowBtn = screen.getByRole("button", { name: "Music volume: Low" });
    const midBtn = screen.getByRole("button", { name: "Music volume: Mid" });
    const highBtn = screen.getByRole("button", { name: "Music volume: High" });

    expect(midBtn).toHaveAttribute("aria-pressed", "true");
    expect(lowBtn).toHaveAttribute("aria-pressed", "false");
    expect(highBtn).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(lowBtn);
    expect(lowBtn).toHaveAttribute("aria-pressed", "true");
    expect(midBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem("ekopoly-music-volume-v1")).toBe("low");

    fireEvent.click(highBtn);
    expect(highBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("ekopoly-music-volume-v1")).toBe("high");
  });

  it("re-enables music when a volume level is chosen while muted", () => {
    render(<MusicToggle compactOnMobile={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Turn music off" }));
    expect(screen.getByRole("button", { name: "Turn music on" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    fireEvent.click(screen.getByRole("button", { name: "Music volume: High" }));
    expect(screen.getByRole("button", { name: "Turn music off" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(window.localStorage.getItem("ekopoly-music-v1")).toBe("true");
    expect(window.localStorage.getItem("ekopoly-music-volume-v1")).toBe("high");
  });

  it("exposes a compact mobile volume menu when compactOnMobile is true", () => {
    render(<MusicToggle compactOnMobile />);

    const trigger = screen.getByRole("button", { name: "Music volume level (Mid)" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const lowOptions = screen.getAllByRole("button", { name: "Music volume: Low" });
    fireEvent.click(lowOptions[lowOptions.length - 1]!);

    expect(screen.getByRole("button", { name: "Music volume level (Low)" })).toBeInTheDocument();
  });
});
