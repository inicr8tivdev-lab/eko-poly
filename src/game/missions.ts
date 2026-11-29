import { BOARD, GROUP_LABEL, groupMembers, isOwnable, spaceAt, type ColorGroup } from "./board";
import type { GameState } from "./engine";

export type MissionDifficulty = "easy" | "medium" | "hard";

export type MissionGoal =
  | { type: "own_all_indices"; indices: number[] }
  | { type: "own_group"; group: ColorGroup }
  | { type: "own_group_partial"; group: ColorGroup; count: number }
  | { type: "own_groups_count"; count: number }
  | { type: "own_transports"; count: number }
  | { type: "own_total_assets"; count: number }
  | { type: "build_houses_total"; count: number }
  | { type: "build_hotels"; count: number }
  | { type: "collect_rent_count"; count: number }
  | { type: "collect_rent_total"; amount: number }
  | { type: "pass_go_count"; count: number }
  | { type: "accumulate_cash"; amount: number };

export interface SecretMission {
  id: string;
  title: string;
  difficulty: MissionDifficulty;
  objective: string;
  reward: number;
  goal: MissionGoal;
  unit: "currency" | "count";
}

export interface PlayerMissionStats {
  rentCollectedTotal: number;
  rentPaymentsCount: number;
  goPasses: number;
}

export interface PlayerMissionState {
  missionId: string;
  completed: boolean;
  completedRound?: number | undefined;
  completedTurn?: number | undefined;
  stats: PlayerMissionStats;
}

export interface MissionProgress {
  current: number;
  target: number;
  percent: number;
  label: string;
  completed: boolean;
}

export const SECRET_MISSIONS: readonly SecretMission[] = [
  // ---------- EASY (9 missions, reward ₦150k–₦200k) ----------
  {
    id: "danfo-fleet-starter",
    title: "Danfo Fleet Starter",
    difficulty: "easy",
    objective: "Own any 2 Lagos transport assets (Danfo Park, BRT, Blue Line, or CMS Ferry).",
    reward: 180,
    goal: { type: "own_transports", count: 2 },
    unit: "count",
  },
  {
    id: "power-boss-247",
    title: "24/7 Power Boss",
    difficulty: "easy",
    objective: "Own both NEPA and Generator utilities so Lagos never goes dark on you.",
    reward: 200,
    goal: { type: "own_all_indices", indices: [12, 28] },
    unit: "count",
  },
  {
    id: "lagoon-side-hustle",
    title: "Lagoon Side Hustle",
    difficulty: "easy",
    objective: "Complete the Lagoon Side colour group (Makoko and Ajegunle).",
    reward: 200,
    goal: { type: "own_group", group: "brown" },
    unit: "count",
  },
  {
    id: "third-mainland-connector",
    title: "Third Mainland Connector",
    difficulty: "easy",
    objective: "Own both Yaba and Victoria Island to link Mainland tech and Island capital.",
    reward: 180,
    goal: { type: "own_all_indices", indices: [11, 31] },
    unit: "count",
  },
  {
    id: "first-landlord-alert",
    title: "First Landlord Alert",
    difficulty: "easy",
    objective: "Collect rent from other players 3 times.",
    reward: 150,
    goal: { type: "collect_rent_count", count: 3 },
    unit: "count",
  },
  {
    id: "eko-hustle-commuter",
    title: "Eko Hustle Commuter",
    difficulty: "easy",
    objective: "Pass GO 3 times to collect your Lagos salary.",
    reward: 160,
    goal: { type: "pass_go_count", count: 3 },
    unit: "count",
  },
  {
    id: "ikeja-axis-presence",
    title: "Ikeja Axis Presence",
    difficulty: "easy",
    objective: "Own at least 2 properties in Ikeja Axis (Allen Avenue, Maryland, or Ikeja GRA).",
    reward: 180,
    goal: { type: "own_group_partial", group: "red", count: 2 },
    unit: "count",
  },
  {
    id: "lekki-toll-regular",
    title: "Lekki Toll Regular",
    difficulty: "easy",
    objective: "Own at least 2 properties in Lekki Axis (Chevron, Oniru, or Lekki Phase 1).",
    reward: 180,
    goal: { type: "own_group_partial", group: "yellow", count: 2 },
    unit: "count",
  },
  {
    id: "rainy-day-reserve",
    title: "Rainy Day Reserve",
    difficulty: "easy",
    objective: "Hold at least ₦2.1M in cash on hand at once.",
    reward: 200,
    goal: { type: "accumulate_cash", amount: 2100 },
    unit: "currency",
  },

  // ---------- MEDIUM (11 missions, reward ₦320k–₦450k) ----------
  {
    id: "mainland-hustle-baron",
    title: "Mainland Hustle Baron",
    difficulty: "medium",
    objective: "Complete the Mainland Hustle colour group (Mushin, Agege, and Oshodi).",
    reward: 350,
    goal: { type: "own_group", group: "lightblue" },
    unit: "count",
  },
  {
    id: "yabacon-surulere-king",
    title: "Yabacon & Surulere King",
    difficulty: "medium",
    objective: "Complete the Yaba & Surulere colour group (Yaba, Surulere, and Ebute Metta).",
    reward: 350,
    goal: { type: "own_group", group: "pink" },
    unit: "count",
  },
  {
    id: "mainland-gated-moguls",
    title: "Mainland Gated Moguls",
    difficulty: "medium",
    objective: "Complete the Mainland Estates colour group (Festac Town, Gbagada, and Magodo).",
    reward: 380,
    goal: { type: "own_group", group: "orange" },
    unit: "count",
  },
  {
    id: "capital-city-monopoly",
    title: "Capital City Monopoly",
    difficulty: "medium",
    objective: "Complete the Ikeja Axis colour group (Allen Avenue, Maryland, and Ikeja GRA).",
    reward: 400,
    goal: { type: "own_group", group: "red" },
    unit: "count",
  },
  {
    id: "admiralty-way-mogul",
    title: "Admiralty Way Mogul",
    difficulty: "medium",
    objective: "Complete the Lekki Axis colour group (Chevron, Oniru, and Lekki Phase 1).",
    reward: 420,
    goal: { type: "own_group", group: "yellow" },
    unit: "count",
  },
  {
    id: "billionaires-row",
    title: "Billionaire's Row",
    difficulty: "medium",
    objective: "Complete the Big Men Only colour group (Eko Atlantic and Banana Island).",
    reward: 450,
    goal: { type: "own_group", group: "darkblue" },
    unit: "count",
  },
  {
    id: "lagos-transit-authority",
    title: "Lagos Transit Authority",
    difficulty: "medium",
    objective: "Own at least 3 transport assets across Lagos.",
    reward: 350,
    goal: { type: "own_transports", count: 3 },
    unit: "count",
  },
  {
    id: "lagos-developer",
    title: "Lagos Developer",
    difficulty: "medium",
    objective: "Have 4 houses built across your properties at the same time (hotels count as 5).",
    reward: 320,
    goal: { type: "build_houses_total", count: 4 },
    unit: "count",
  },
  {
    id: "steady-rent-flow",
    title: "Steady Rent Flow",
    difficulty: "medium",
    objective: "Collect a cumulative total of ₦400k in rent from other players.",
    reward: 340,
    goal: { type: "collect_rent_total", amount: 400 },
    unit: "currency",
  },
  {
    id: "coast-to-mainland-portfolio",
    title: "Coast-to-Mainland Portfolio",
    difficulty: "medium",
    objective: "Own at least 5 properties or assets across Lagos at once.",
    reward: 320,
    goal: { type: "own_total_assets", count: 5 },
    unit: "count",
  },
  {
    id: "marina-liquid-reserve",
    title: "Marina Liquid Reserve",
    difficulty: "medium",
    objective: "Hold at least ₦2.6M in cash on hand at once.",
    reward: 360,
    goal: { type: "accumulate_cash", amount: 2600 },
    unit: "currency",
  },

  // ---------- HARD (8 missions, reward ₦550k–₦750k) ----------
  {
    id: "crown-of-the-island",
    title: "Crown of The Island",
    difficulty: "hard",
    objective: "Complete The Island colour group (Victoria Island, Ikoyi, and Parkview Estate).",
    reward: 600,
    goal: { type: "own_group", group: "green" },
    unit: "count",
  },
  {
    id: "total-transit-monopoly",
    title: "Total Transit Monopoly",
    difficulty: "hard",
    objective:
      "Own all 4 transport assets: Danfo Park, BRT Terminal, Blue Line Rail, and CMS Ferry.",
    reward: 600,
    goal: { type: "own_transports", count: 4 },
    unit: "count",
  },
  {
    id: "five-star-hospitality",
    title: "Five-Star Hospitality",
    difficulty: "hard",
    objective: "Build at least 1 hotel on any of your properties.",
    reward: 550,
    goal: { type: "build_hotels", count: 1 },
    unit: "count",
  },
  {
    id: "twin-district-boss",
    title: "Twin District Boss",
    difficulty: "hard",
    objective: "Complete any 2 full colour groups at the same time.",
    reward: 700,
    goal: { type: "own_groups_count", count: 2 },
    unit: "count",
  },
  {
    id: "eko-mega-landlord",
    title: "Eko Mega Landlord",
    difficulty: "hard",
    objective: "Collect a cumulative total of ₦900k in rent from other players.",
    reward: 650,
    goal: { type: "collect_rent_total", amount: 900 },
    unit: "currency",
  },
  {
    id: "lagos-real-estate-empire",
    title: "Lagos Real Estate Empire",
    difficulty: "hard",
    objective: "Own at least 8 properties or assets across Lagos at once.",
    reward: 650,
    goal: { type: "own_total_assets", count: 8 },
    unit: "count",
  },
  {
    id: "big-man-treasury",
    title: "Big Man Treasury",
    difficulty: "hard",
    objective: "Hold at least ₦3.5M in cash on hand at once.",
    reward: 750,
    goal: { type: "accumulate_cash", amount: 3500 },
    unit: "currency",
  },
  {
    id: "lagos-skyline-architect",
    title: "Lagos Skyline Architect",
    difficulty: "hard",
    objective: "Have at least 8 total houses built across your properties (hotels count as 5).",
    reward: 700,
    goal: { type: "build_houses_total", count: 8 },
    unit: "count",
  },
] as const;

const MISSION_BY_ID = new Map<string, SecretMission>(
  SECRET_MISSIONS.map((mission) => [mission.id, mission]),
);

const ALL_GROUPS: ColorGroup[] = Object.keys(GROUP_LABEL) as ColorGroup[];

export function getMissionById(id: string): SecretMission | undefined {
  return MISSION_BY_ID.get(id);
}

export function createEmptyMissionStats(): PlayerMissionStats {
  return {
    rentCollectedTotal: 0,
    rentPaymentsCount: 0,
    goPasses: 0,
  };
}

export function assignSecretMissions(
  playerIds: number[],
  rng: () => number = Math.random,
): Record<number, PlayerMissionState> {
  const pool = [...SECRET_MISSIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  const missions: Record<number, PlayerMissionState> = {};
  playerIds.forEach((pid, idx) => {
    const picked = pool[idx % pool.length]!;
    missions[pid] = {
      missionId: picked.id,
      completed: false,
      stats: createEmptyMissionStats(),
    };
  });
  return missions;
}

export function ensureMissions(
  state: GameState,
  rng: () => number = Math.random,
): Record<number, PlayerMissionState> {
  const existing = state.missions;
  if (existing && state.players.every((p) => existing[p.id]?.missionId)) {
    return existing;
  }
  const takenIds = new Set(
    Object.values(existing ?? {})
      .map((m) => m.missionId)
      .filter(Boolean),
  );
  const available = SECRET_MISSIONS.filter((m) => !takenIds.has(m.id));
  const pool = available.length > 0 ? [...available] : [...SECRET_MISSIONS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = tmp;
  }

  const next: Record<number, PlayerMissionState> = { ...(existing ?? {}) };
  let cursor = 0;
  for (const player of state.players) {
    if (!next[player.id]?.missionId) {
      const picked = pool[cursor % pool.length]!;
      cursor += 1;
      next[player.id] = {
        missionId: picked.id,
        completed: false,
        stats: createEmptyMissionStats(),
      };
    }
  }
  return next;
}

function countOwnedSpacesByKind(
  state: GameState,
  playerId: number,
  kind: "transport" | "utility",
): number {
  let total = 0;
  BOARD.forEach((sp, i) => {
    if (sp.kind === kind && state.holdings[i]?.owner === playerId) {
      total += 1;
    }
  });
  return total;
}

function countOwnedAssets(state: GameState, playerId: number): number {
  let total = 0;
  for (const [k, h] of Object.entries(state.holdings)) {
    if (h.owner === playerId && isOwnable(spaceAt(Number(k)))) {
      total += 1;
    }
  }
  return total;
}

function countCompletedGroups(state: GameState, playerId: number): number {
  return ALL_GROUPS.filter((group) =>
    groupMembers(group).every((idx) => state.holdings[idx]?.owner === playerId),
  ).length;
}

function countHousesTotal(state: GameState, playerId: number): number {
  let total = 0;
  for (const [k, h] of Object.entries(state.holdings)) {
    if (h.owner === playerId && spaceAt(Number(k)).kind === "property") {
      total += h.houses;
    }
  }
  return total;
}

function countHotels(state: GameState, playerId: number): number {
  let total = 0;
  for (const [k, h] of Object.entries(state.holdings)) {
    if (h.owner === playerId && spaceAt(Number(k)).kind === "property" && h.houses === 5) {
      total += 1;
    }
  }
  return total;
}

function formatShortNaira(k: number): string {
  const sign = k < 0 ? "-" : "";
  const v = Math.abs(k);
  if (v >= 1000) {
    const m = v / 1000;
    return `${sign}₦${Number.isInteger(m) ? m : m.toFixed(2).replace(/0$/, "")}M`;
  }
  return `${sign}₦${v}k`;
}

export function getMissionProgress(
  state: GameState,
  playerId: number,
  missionStateOverride?: PlayerMissionState,
): MissionProgress | null {
  const missionState = missionStateOverride ?? state.missions?.[playerId];
  if (!missionState) return null;
  const mission = getMissionById(missionState.missionId);
  if (!mission) return null;

  const stats = missionState.stats ?? createEmptyMissionStats();
  const goal = mission.goal;
  let current = 0;
  let target = 1;
  let noun = "";

  switch (goal.type) {
    case "own_all_indices":
      target = goal.indices.length;
      current = goal.indices.filter((i) => state.holdings[i]?.owner === playerId).length;
      noun = "owned";
      break;
    case "own_group": {
      const members = groupMembers(goal.group);
      target = members.length;
      current = members.filter((i) => state.holdings[i]?.owner === playerId).length;
      noun = "in set";
      break;
    }
    case "own_group_partial": {
      const members = groupMembers(goal.group);
      target = goal.count;
      current = members.filter((i) => state.holdings[i]?.owner === playerId).length;
      noun = "owned";
      break;
    }
    case "own_groups_count":
      target = goal.count;
      current = countCompletedGroups(state, playerId);
      noun = "sets";
      break;
    case "own_transports":
      target = goal.count;
      current = countOwnedSpacesByKind(state, playerId, "transport");
      noun = "lines";
      break;
    case "own_total_assets":
      target = goal.count;
      current = countOwnedAssets(state, playerId);
      noun = "assets";
      break;
    case "build_houses_total":
      target = goal.count;
      current = countHousesTotal(state, playerId);
      noun = "buildings";
      break;
    case "build_hotels":
      target = goal.count;
      current = countHotels(state, playerId);
      noun = goal.count === 1 ? "hotel" : "hotels";
      break;
    case "collect_rent_count":
      target = goal.count;
      current = stats.rentPaymentsCount;
      noun = "collections";
      break;
    case "collect_rent_total":
      target = goal.amount;
      current = stats.rentCollectedTotal;
      break;
    case "pass_go_count":
      target = goal.count;
      current = stats.goPasses;
      noun = "GO passes";
      break;
    case "accumulate_cash": {
      const player = state.players.find((p) => p.id === playerId);
      target = goal.amount;
      current = Math.max(0, player?.money ?? 0);
      break;
    }
  }

  const completed = missionState.completed || current >= target;
  const clamped = completed ? target : Math.min(current, target);
  const percent = target > 0 ? Math.min(100, Math.round((clamped / target) * 100)) : 100;

  const label =
    mission.unit === "currency"
      ? `${formatShortNaira(clamped)} / ${formatShortNaira(target)}`
      : `${clamped} / ${target}${noun ? ` ${noun}` : ""}`;

  return {
    current: clamped,
    target,
    percent,
    label,
    completed,
  };
}

/** Evaluates all non-bankrupt players' missions and awards any newly completed rewards. */
export function evaluateMissions(state: GameState): number[] {
  if (!state.missions || state.phase === "gameover") return [];
  const newlyCompleted: number[] = [];

  for (const player of state.players) {
    if (player.bankrupt) continue;
    const missionState = state.missions[player.id];
    if (!missionState || missionState.completed) continue;
    const mission = getMissionById(missionState.missionId);
    if (!mission) continue;

    const progress = getMissionProgress(state, player.id, missionState);
    if (progress && progress.current >= progress.target) {
      missionState.completed = true;
      missionState.completedRound = state.round;
      missionState.completedTurn = state.turn;
      player.money += mission.reward;
      newlyCompleted.push(player.id);
    }
  }

  return newlyCompleted;
}

/**
 * Strips all other players' secret missions so online clients never receive
 * another player's unfinished (or private) mission data.
 */
export function sanitizeGameStateForViewer(state: GameState, viewerSeat: number): GameState {
  if (!state.missions) return state;
  const mine = state.missions[viewerSeat];
  return {
    ...state,
    missions: mine ? { [viewerSeat]: mine } : {},
  };
}

export function resolveMissionViewerId(
  state: GameState,
  viewer?: number,
): { playerId: number | null; isPassAndPlay: boolean } {
  if (viewer !== undefined) {
    return { playerId: viewer, isPassAndPlay: false };
  }
  const humans = state.players.filter((p) => !p.isCpu);
  if (humans.length === 0) {
    return { playerId: null, isPassAndPlay: false };
  }
  if (humans.length === 1) {
    return { playerId: humans[0]!.id, isPassAndPlay: false };
  }
  const currentPlayer = state.players[state.current];
  if (currentPlayer && !currentPlayer.isCpu && !currentPlayer.bankrupt) {
    return { playerId: currentPlayer.id, isPassAndPlay: true };
  }
  const activeHuman = humans.find((p) => !p.bankrupt) ?? humans[0]!;
  return { playerId: activeHuman.id, isPassAndPlay: true };
}
