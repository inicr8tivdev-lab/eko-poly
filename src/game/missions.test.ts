import { describe, expect, it } from "vitest";
import { BOARD, groupMembers, isOwnable } from "./board";
import { createGame, holdingAt, playerAt, reduce, type GameState } from "./engine";
import {
  SECRET_MISSIONS,
  createEmptyMissionStats,
  ensureMissions,
  getMissionById,
  getMissionProgress,
  sanitizeGameStateForViewer,
} from "./missions";

function setMission(s: GameState, playerId: number, missionId: string) {
  s.missions = {
    ...(s.missions ?? {}),
    [playerId]: {
      missionId,
      completed: false,
      stats: createEmptyMissionStats(),
    },
  };
}

describe("Secret Missions catalog", () => {
  it("provides at least 25 unique Lagos-inspired missions across Easy, Medium, and Hard", () => {
    expect(SECRET_MISSIONS.length).toBeGreaterThanOrEqual(25);
    const ids = new Set(SECRET_MISSIONS.map((m) => m.id));
    expect(ids.size).toBe(SECRET_MISSIONS.length);

    const difficulties = new Set(SECRET_MISSIONS.map((m) => m.difficulty));
    expect(difficulties.has("easy")).toBe(true);
    expect(difficulties.has("medium")).toBe(true);
    expect(difficulties.has("hard")).toBe(true);

    for (const mission of SECRET_MISSIONS) {
      expect(mission.title.length).toBeGreaterThan(2);
      expect(mission.objective.length).toBeGreaterThan(10);
      expect(mission.reward).toBeGreaterThan(0);

      if (mission.goal.type === "own_all_indices") {
        for (const idx of mission.goal.indices) {
          expect(isOwnable(BOARD[idx]!)).toBe(true);
        }
      } else if (mission.goal.type === "own_group" || mission.goal.type === "own_group_partial") {
        const members = groupMembers(mission.goal.group);
        expect(members.length).toBeGreaterThanOrEqual(2);
        if (mission.goal.type === "own_group_partial") {
          expect(mission.goal.count).toBeLessThanOrEqual(members.length);
        }
      }
    }
  });

  it("assigns one unique random mission to every player at game start with none pre-completed", () => {
    const game = createGame(
      [
        { name: "Ada", isCpu: false },
        { name: "Tunde", isCpu: false },
        { name: "Chidi", isCpu: true },
        { name: "Kemi", isCpu: true },
      ],
      () => 0.37,
    );

    const assignedIds = game.players.map((p) => game.missions?.[p.id]?.missionId);
    expect(assignedIds.every(Boolean)).toBe(true);
    expect(new Set(assignedIds).size).toBe(4);

    for (const p of game.players) {
      const ms = game.missions![p.id]!;
      expect(ms.completed).toBe(false);
      const progress = getMissionProgress(game, p.id);
      expect(progress).not.toBeNull();
      expect(progress!.completed).toBe(false);
      expect(progress!.current).toBeLessThan(progress!.target);
    }
  });
});

describe("Secret Missions tracking & rewards", () => {
  it("tracks colour group completion, awards reward automatically once, and persists across saves", () => {
    let s = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);
    setMission(s, 0, "lagoon-side-hustle"); // Makoko (1) & Ajegunle (3), reward ₦200k
    const reward = getMissionById("lagoon-side-hustle")!.reward;

    // Buy Makoko
    playerAt(s, 0).position = 0;
    s = reduce(s, { type: "roll", dice: [0, 1] });
    s = reduce(s, { type: "buy" });
    expect(getMissionProgress(s, 0)?.current).toBe(1);
    expect(getMissionProgress(s, 0)?.target).toBe(2);
    expect(s.missions![0]!.completed).toBe(false);

    // Buy Ajegunle -> completes mission & awards ₦200k
    s.phase = "roll";
    s = reduce(s, { type: "roll", dice: [1, 1] });
    const moneyBeforeBuy = playerAt(s, 0).money;
    s = reduce(s, { type: "buy" });

    expect(s.missions![0]!.completed).toBe(true);
    expect(playerAt(s, 0).money).toBe(moneyBeforeBuy - 60 + reward);

    // Subsequent actions never award the reward a second time.
    const cashAfterReward = playerAt(s, 0).money;
    s.phase = "end";
    s = reduce(s, { type: "endTurn" });
    expect(playerAt(s, 0).money).toBe(cashAfterReward);

    // JSON round-trip (saved game) preserves completion and stats.
    const restored = JSON.parse(JSON.stringify(s)) as GameState;
    expect(restored.missions![0]!.completed).toBe(true);
    expect(getMissionProgress(restored, 0)?.completed).toBe(true);
  });

  it("tracks transport ownership missions and partial group missions", () => {
    let s = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);
    setMission(s, 0, "danfo-fleet-starter"); // Own 2 transports, reward ₦180k
    setMission(s, 1, "ikeja-axis-presence"); // Own 2 red properties, reward ₦180k

    // Player 0 buys Oshodi Danfo Park (5) and BRT Terminal (15)
    playerAt(s, 0).position = 4;
    s = reduce(s, { type: "roll", dice: [0, 1] });
    s = reduce(s, { type: "buy" });
    expect(getMissionProgress(s, 0)?.current).toBe(1);

    playerAt(s, 0).position = 14;
    s.phase = "roll";
    s = reduce(s, { type: "roll", dice: [0, 1] });
    const cashBeforeSecond = playerAt(s, 0).money;
    s = reduce(s, { type: "buy" });
    expect(s.missions![0]!.completed).toBe(true);
    expect(playerAt(s, 0).money).toBe(cashBeforeSecond - 200 + 180);

    // Player 1 buys Allen Avenue (21) and Ikeja GRA (24) via endTurn -> roll
    s.phase = "end";
    s = reduce(s, { type: "endTurn" });
    playerAt(s, 1).position = 20;
    s = reduce(s, { type: "roll", dice: [0, 1] });
    s = reduce(s, { type: "buy" });
    expect(getMissionProgress(s, 1)?.current).toBe(1);

    playerAt(s, 1).position = 22;
    s.phase = "roll";
    s = reduce(s, { type: "roll", dice: [1, 1] });
    s = reduce(s, { type: "buy" });
    expect(s.missions![1]!.completed).toBe(true);
  });

  it("tracks rent collection and GO passes during gameplay", () => {
    let s = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);
    setMission(s, 0, "first-landlord-alert"); // 3 rent collections
    setMission(s, 1, "eko-hustle-commuter"); // 3 GO passes

    // Give Ada Banana Island with a house (₦200k rent)
    holdingAt(s, 39).owner = 0;
    holdingAt(s, 37).owner = 0;
    holdingAt(s, 39).houses = 1;

    // Tunde passes GO and lands on Banana Island -> Ada collects rent #1, Tunde passes GO #1
    s.current = 1;
    playerAt(s, 1).position = 36;
    s = reduce(s, { type: "roll", dice: [1, 2] }); // 39 Banana Island (didn't pass GO yet)
    expect(s.missions![0]!.stats.rentPaymentsCount).toBe(1);
    expect(s.missions![0]!.stats.rentCollectedTotal).toBe(200);

    // Tunde passes GO
    s.phase = "roll";
    s = reduce(s, { type: "roll", dice: [0, 1] }); // 39 -> 0 (GO)
    expect(s.missions![1]!.stats.goPasses).toBe(1);
    expect(getMissionProgress(s, 1)?.current).toBe(1);

    // Two more rent payments trigger Ada's mission completion even on Tunde's turn!
    playerAt(s, 1).position = 36;
    s.phase = "roll";
    s = reduce(s, { type: "roll", dice: [1, 2] });
    playerAt(s, 1).position = 36;
    s.phase = "roll";
    const adaMoneyBefore = playerAt(s, 0).money;
    s = reduce(s, { type: "roll", dice: [1, 2] });
    expect(s.missions![0]!.completed).toBe(true);
    // Ada got 200 rent + 150 mission reward
    expect(playerAt(s, 0).money).toBe(adaMoneyBefore + 200 + 150);
  });

  it("tracks hotel construction and cash accumulation accurately", () => {
    let s = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);
    setMission(s, 0, "five-star-hospitality"); // Build 1 hotel, reward ₦550k
    setMission(s, 1, "rainy-day-reserve"); // Hold ₦2.1M, reward ₦200k

    holdingAt(s, 1).owner = 0;
    holdingAt(s, 1).houses = 4;
    holdingAt(s, 3).owner = 0;
    holdingAt(s, 3).houses = 4;
    s.phase = "end";
    const adaMoneyBefore = playerAt(s, 0).money;
    s = reduce(s, { type: "build", index: 1 }); // builds hotel (5) for ₦50k
    expect(s.missions![0]!.completed).toBe(true);
    expect(playerAt(s, 0).money).toBe(adaMoneyBefore - 50 + 550);

    // Cash reserve check for Player 1 via GO salary + cash
    playerAt(s, 1).money = 1950;
    s = reduce(s, { type: "endTurn" });
    playerAt(s, 1).position = 39;
    s = reduce(s, { type: "roll", dice: [0, 1] }); // lands on GO -> +200k -> 2150k >= 2100k
    expect(s.missions![1]!.completed).toBe(true);
    expect(playerAt(s, 1).money).toBe(1950 + 200 + 200);
  });

  it("sanitizes other players' missions for online viewers and backfills older saved games", () => {
    const s = createGame([
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ]);

    const seat0View = sanitizeGameStateForViewer(s, 0);
    expect(seat0View.missions?.[0]).toBeDefined();
    expect(seat0View.missions?.[1]).toBeUndefined();

    const seat1View = sanitizeGameStateForViewer(s, 1);
    expect(seat1View.missions?.[1]).toBeDefined();
    expect(seat1View.missions?.[0]).toBeUndefined();

    // Legacy saved state without `missions` gets backfilled safely
    const legacy = structuredClone(s);
    delete legacy.missions;
    const backfilled = ensureMissions(legacy);
    expect(backfilled[0]?.missionId).toBeTruthy();
    expect(backfilled[1]?.missionId).toBeTruthy();
    expect(backfilled[0]?.missionId).not.toBe(backfilled[1]?.missionId);
  });
});
