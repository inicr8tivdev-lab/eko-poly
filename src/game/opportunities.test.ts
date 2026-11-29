import { describe, expect, it } from "vitest";
import { createGame, playerAt, reduce } from "./engine";
import {
  LAGOS_OPPORTUNITIES,
  acceptOpportunity,
  availableOffersForPlayer,
  declineOpportunity,
  getOpportunityById,
  getPlayerOpportunitySummary,
  spawnOpportunitiesIfDue,
} from "./opportunities";
import { actionSchema } from "@/lib/rooms";

function twoPlayerGame(rng: () => number = () => 0) {
  return createGame(
    [
      { name: "Ada", isCpu: false },
      { name: "Tunde", isCpu: false },
    ],
    rng,
  );
}

describe("Lagos Hustle & Opportunities System", () => {
  it("defines 30–40 unique Lagos opportunities spanning all 5 categories, 3 outcome types, and 3 risk levels", () => {
    expect(LAGOS_OPPORTUNITIES.length).toBeGreaterThanOrEqual(30);
    expect(LAGOS_OPPORTUNITIES.length).toBeLessThanOrEqual(40);

    const ids = new Set(LAGOS_OPPORTUNITIES.map((o) => o.id));
    expect(ids.size).toBe(LAGOS_OPPORTUNITIES.length);

    const categories = new Set(LAGOS_OPPORTUNITIES.map((o) => o.category));
    expect(categories).toEqual(
      new Set(["business", "quick_money", "risky_investment", "special_contract", "community"]),
    );

    const outcomes = new Set(LAGOS_OPPORTUNITIES.map((o) => o.outcomeType));
    expect(outcomes).toEqual(new Set(["instant", "delayed", "task"]));

    const risks = new Set(LAGOS_OPPORTUNITIES.map((o) => o.risk));
    expect(risks).toEqual(new Set(["low", "medium", "high"]));

    for (const opp of LAGOS_OPPORTUNITIES) {
      expect(opp.cost).toBeGreaterThanOrEqual(0);
      expect(opp.reward).toBeGreaterThan(opp.cost);
      expect(opp.durationRounds).toBeGreaterThanOrEqual(1);
    }
  });

  it("spawns opportunities automatically every 2–3 complete game rounds and expires unaccepted offers", () => {
    let g = twoPlayerGame(() => 0); // nextSpawnRound = 2
    expect(g.round).toBe(1);
    expect(g.opportunities?.nextSpawnRound).toBe(2);
    expect(g.opportunities?.available).toHaveLength(0);

    // Complete round 1 (Player 0 -> Player 1 -> Round 2 Player 0)
    g = reduce(g, { type: "roll", dice: [1, 2] });
    if (g.phase === "buy") g = reduce(g, { type: "decline" });
    g = reduce(g, { type: "endTurn" });
    g = reduce(g, { type: "roll", dice: [1, 2] });
    if (g.phase === "buy") g = reduce(g, { type: "decline" });
    g = reduce(g, { type: "endTurn" });

    expect(g.round).toBe(2);
    expect(g.opportunities?.available.length).toBeGreaterThanOrEqual(1);
    const offer = g.opportunities!.available[0]!;
    expect(g.opportunities!.nextSpawnRound).toBeGreaterThanOrEqual(4);
    expect(g.opportunities!.nextSpawnRound).toBeLessThanOrEqual(5);

    // Advance rounds past offer.expiresAtRound without accepting -> offer expires cleanly
    const expireTarget = offer.expiresAtRound;
    while (g.round < expireTarget) {
      g = reduce(g, { type: "roll", dice: [1, 2] });
      if (g.phase === "buy") g = reduce(g, { type: "decline" });
      if (g.phase === "debt") {
        playerAt(g, g.current).money = 1500;
        g = reduce(g, { type: "endTurn" });
      } else {
        g = reduce(g, { type: "endTurn" });
      }
    }
    expect(g.opportunities?.available.some((o) => o.uid === offer.uid)).toBe(false);
  });

  it("handles Instant outcomes: deducts upfront, prevents unaffordable/double spend, and settles immediately", () => {
    const g = twoPlayerGame(() => 0.1);
    const opp = getOpportunityById("qm-balogun-resell")!; // cost 60, reward 110, 80% win
    g.opportunities!.available.push({
      uid: "offer-instant-1",
      opportunityId: opp.id,
      scope: "shared",
      targetPlayerId: null,
      createdRound: 1,
      expiresAtRound: 3,
      respondedBy: [],
    });

    // Cannot invest more than available balance
    const broke = structuredClone(g);
    broke.players[0]!.money = 30;
    expect(reduce(broke, { type: "acceptOpportunity", uid: "offer-instant-1" })).toBe(broke);

    // Win roll (0.1 < 0.8): net +50 (1500 - 60 + 110 = 1550)
    const won = reduce(g, { type: "acceptOpportunity", uid: "offer-instant-1" }, () => 0.1);
    expect(won.players[0]!.money).toBe(1550);
    // Double-accept by same player is rejected
    expect(reduce(won, { type: "acceptOpportunity", uid: "offer-instant-1" })).toBe(won);

    // Shared offer remains open for Player 1 and settles on loss (0.95 >= 0.8) -> 1500 - 60 = 1440
    let p1Turn = reduce(won, { type: "roll", dice: [1, 2] });
    if (p1Turn.phase === "buy") p1Turn = reduce(p1Turn, { type: "decline" });
    p1Turn = reduce(p1Turn, { type: "endTurn" });
    expect(p1Turn.current).toBe(1);
    const lost = reduce(p1Turn, { type: "acceptOpportunity", uid: "offer-instant-1" }, () => 0.95);
    expect(lost.players[1]!.money).toBe(1440);
    // Offer removed after all active players responded
    expect(lost.opportunities!.available.some((o) => o.uid === "offer-instant-1")).toBe(false);
  });

  it("handles Delayed outcomes: tracks committed balance without revealing result until round countdown ends", () => {
    const g = twoPlayerGame(() => 0.1);
    const opp = getOpportunityById("biz-yaba-buka")!; // cost 80, reward 150, delay 2 rounds
    g.opportunities!.available.push({
      uid: "offer-delayed-1",
      opportunityId: opp.id,
      scope: "exclusive",
      targetPlayerId: 0,
      createdRound: 1,
      expiresAtRound: 3,
      respondedBy: [],
    });

    const accepted = reduce(g, { type: "acceptOpportunity", uid: "offer-delayed-1" });
    // Exclusive offer removed from available, money deducted immediately, committed tracked
    expect(accepted.players[0]!.money).toBe(1420);
    expect(accepted.opportunities!.available).toHaveLength(0);
    const summaryBefore = getPlayerOpportunitySummary(accepted, 0);
    expect(summaryBefore.availableCash).toBe(1420);
    expect(summaryBefore.committedAmount).toBe(80);
    expect(summaryBefore.pendingInvestments).toHaveLength(1);
    expect(summaryBefore.pendingInvestments[0]!.resolvesAtRound).toBe(3);

    // Round 2: still pending, cash still 1420
    let r2 = reduce(accepted, { type: "roll", dice: [1, 2] });
    if (r2.phase === "buy") r2 = reduce(r2, { type: "decline" });
    r2 = reduce(r2, { type: "endTurn" });
    r2 = reduce(r2, { type: "roll", dice: [1, 2] });
    if (r2.phase === "buy") r2 = reduce(r2, { type: "decline" });
    r2 = reduce(r2, { type: "endTurn" });
    expect(r2.round).toBe(2);
    expect(r2.players[0]!.money).toBe(1420);
    expect(getPlayerOpportunitySummary(r2, 0).pendingInvestments).toHaveLength(1);

    // Round 3: automatically resolves and credits ₦150k reward (with win rng 0.1)
    let r3 = reduce(r2, { type: "roll", dice: [1, 2] }, () => 0.1);
    if (r3.phase === "buy") r3 = reduce(r3, { type: "decline" }, () => 0.1);
    r3 = reduce(r3, { type: "endTurn" }, () => 0.1);
    r3 = reduce(r3, { type: "roll", dice: [1, 2] }, () => 0.1);
    if (r3.phase === "buy") r3 = reduce(r3, { type: "decline" }, () => 0.1);
    r3 = reduce(r3, { type: "endTurn" }, () => 0.1);

    expect(r3.round).toBe(3);
    expect(r3.players[0]!.money).toBe(1570);
    const summaryAfter = getPlayerOpportunitySummary(r3, 0);
    expect(summaryAfter.committedAmount).toBe(0);
    expect(summaryAfter.pendingInvestments).toHaveLength(0);
    expect(summaryAfter.completedHistory).toHaveLength(1);
    expect(summaryAfter.totalEarned).toBe(150);
  });

  it("tracks Task-Based contracts automatically and awards reward once or expires at deadline", () => {
    const g = twoPlayerGame(() => 0.1);
    const contract = getOpportunityById("task-oshodi-supply")!; // cost 20, reward 130, land on 5 or 9
    g.opportunities!.available.push({
      uid: "offer-task-1",
      opportunityId: contract.id,
      scope: "exclusive",
      targetPlayerId: 0,
      createdRound: 1,
      expiresAtRound: 3,
      respondedBy: [],
    });

    const accepted = reduce(g, { type: "acceptOpportunity", uid: "offer-task-1" });
    expect(accepted.players[0]!.money).toBe(1480);
    expect(getPlayerOpportunitySummary(accepted, 0).activeTasks).toHaveLength(1);

    // Roll 5 -> lands on space 5 (Oshodi Danfo Park) -> completes contract immediately!
    const landed = reduce(accepted, { type: "roll", dice: [2, 3] });
    expect(landed.players[0]!.money).toBe(1480 + 130);
    const summary = getPlayerOpportunitySummary(landed, 0);
    expect(summary.activeTasks).toHaveLength(0);
    expect(summary.completedHistory).toHaveLength(1);
    expect(summary.totalEarned).toBe(130);

    // Test expiry when task is NOT completed before deadline
    const g2 = twoPlayerGame(() => 0.1);
    const transit = getOpportunityById("task-transit-courier")!; // duration 2 rounds -> deadline round 3
    g2.opportunities!.available.push({
      uid: "offer-task-expire",
      opportunityId: transit.id,
      scope: "exclusive",
      targetPlayerId: 0,
      createdRound: 1,
      expiresAtRound: 3,
      respondedBy: [],
    });
    let expiredFlow = reduce(g2, { type: "acceptOpportunity", uid: "offer-task-expire" });
    // Roll non-transport spaces (e.g., 1+2 = space 3) until round 3
    while (expiredFlow.round < 3) {
      expiredFlow = reduce(expiredFlow, { type: "roll", dice: [1, 2] });
      if (expiredFlow.phase === "buy") expiredFlow = reduce(expiredFlow, { type: "decline" });
      expiredFlow = reduce(expiredFlow, { type: "endTurn" });
    }
    const expSummary = getPlayerOpportunitySummary(expiredFlow, 0);
    expect(expSummary.activeTasks).toHaveLength(0);
    expect(expSummary.failedOrExpiredHistory).toHaveLength(1);
    expect(expSummary.failedOrExpiredHistory[0]!.status).toBe("expired");
  });

  it("supports declining opportunities, exclusive scoping, serialization, and online Zod validation", () => {
    const g = twoPlayerGame();
    g.round = 3;
    g.opportunities!.nextSpawnRound = 3;
    spawnOpportunitiesIfDue(g, () => 0.8);

    // Exclusive offer is only eligible for its target player
    const exclusive = {
      uid: "offer-excl",
      opportunityId: "biz-balogun-fashion",
      scope: "exclusive" as const,
      targetPlayerId: 1,
      createdRound: 3,
      expiresAtRound: 5,
      respondedBy: [],
    };
    g.opportunities!.available.push(exclusive);
    expect(availableOffersForPlayer(g, 0).some((o) => o.uid === "offer-excl")).toBe(false);
    expect(availableOffersForPlayer(g, 1).some((o) => o.uid === "offer-excl")).toBe(true);

    // Player 0 cannot accept Player 1's exclusive offer
    expect(acceptOpportunity(g, 0, "offer-excl")).toBe(false);
    // Player 1 can decline
    expect(declineOpportunity(g, 1, "offer-excl")).toBe(true);
    expect(availableOffersForPlayer(g, 1).some((o) => o.uid === "offer-excl")).toBe(false);

    // JSON save/restore round-trip preserves everything cleanly
    const restored = JSON.parse(JSON.stringify(g));
    expect(restored.opportunities.nextSpawnRound).toBeGreaterThan(3);

    // Online actionSchema accepts both actions cleanly
    expect(actionSchema.safeParse({ type: "acceptOpportunity", uid: "offer-excl" }).success).toBe(
      true,
    );
    expect(actionSchema.safeParse({ type: "declineOpportunity", uid: "offer-excl" }).success).toBe(
      true,
    );
  });
});
