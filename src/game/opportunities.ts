import { spaceAt, type Space } from "./board";
import type { GameState } from "./engine";

export type OpportunityCategory =
  "business" | "quick_money" | "risky_investment" | "special_contract" | "community";

export type OpportunityRisk = "low" | "medium" | "high";
export type OpportunityOutcomeType = "instant" | "delayed" | "task";
export type OpportunityScope = "shared" | "exclusive";

export type OpportunityTaskGoal =
  | { type: "land_space"; spaceIndices: number[]; target: number }
  | { type: "land_kind"; spaceKind: Space["kind"]; target: number }
  | { type: "pass_go"; target: number }
  | { type: "collect_rent"; target: number }
  | { type: "acquire_asset"; target: number }
  | { type: "build_house"; target: number };

export interface LagosOpportunity {
  id: string;
  title: string;
  description: string;
  location: string;
  category: OpportunityCategory;
  icon: string;
  cost: number;
  reward: number;
  /** Partial cash returned on failure for cushioned ventures (default 0 = full loss). */
  partialReturnOnFail?: number | undefined;
  risk: OpportunityRisk;
  outcomeType: OpportunityOutcomeType;
  /** Probability of success in [0, 1] for instant and delayed opportunities. */
  successChance?: number | undefined;
  /** Rounds until delayed outcome resolves (1..3). */
  delayRounds?: number | undefined;
  /** Rounds until a task deadline or offer expires. */
  durationRounds: number;
  /** Preferred scope; "any" lets the spawner mix shared and exclusive deals. */
  preferredScope: OpportunityScope | "any";
  /** Task completion goal when outcomeType === "task". */
  taskGoal?: OpportunityTaskGoal | undefined;
  taskInstruction?: string | undefined;
  winText: string;
  failText: string;
}

export interface AvailableOpportunityOffer {
  uid: string;
  opportunityId: string;
  scope: OpportunityScope;
  /** Null when scope === "shared"; specific player id when scope === "exclusive". */
  targetPlayerId: number | null;
  createdRound: number;
  expiresAtRound: number;
  respondedBy: number[];
}

export interface ActiveOpportunityRecord {
  uid: string;
  opportunityId: string;
  playerId: number;
  kind: "delayed" | "task";
  committedAmount: number;
  acceptedRound: number;
  resolvesAtRound: number;
  progress: number;
  target: number;
}

export type OpportunitySettlementStatus = "completed" | "failed" | "expired" | "declined";

export interface SettledOpportunityRecord {
  uid: string;
  opportunityId: string;
  playerId: number;
  title: string;
  category: OpportunityCategory;
  outcomeType: OpportunityOutcomeType;
  status: OpportunitySettlementStatus;
  invested: number;
  payout: number;
  netChange: number;
  round: number;
  summary: string;
}

export type OpportunityTxType = "invest" | "reward" | "refund" | "expired";

export interface OpportunityTransaction {
  id: number;
  playerId: number;
  uid: string;
  title: string;
  type: OpportunityTxType;
  amount: number; // positive = credited to player, negative = deducted from player, 0 = expired notice
  round: number;
  turn: number;
}

export interface OpportunityNotice {
  seq: number;
  playerId: number;
  uid: string;
  opportunityId: string;
  title: string;
  outcomeType: OpportunityOutcomeType;
  status: "won" | "lost" | "completed" | "expired";
  invested: number;
  payout: number;
  netChange: number;
  summary: string;
  round: number;
  turn: number;
}

export interface OpportunitiesState {
  offerSeq: number;
  txSeq: number;
  noticeSeq: number;
  nextSpawnRound: number;
  available: AvailableOpportunityOffer[];
  active: ActiveOpportunityRecord[];
  history: SettledOpportunityRecord[];
  transactions: OpportunityTransaction[];
  notices: OpportunityNotice[];
  recentIds: string[];
}

export type OpportunityProgressEvent =
  | { kind: "landed"; spaceIndex: number; spaceKind: Space["kind"] }
  | { kind: "passed_go" }
  | { kind: "acquired_asset" }
  | { kind: "collected_rent" }
  | { kind: "built_house" };

export const CATEGORY_LABEL: Record<OpportunityCategory, string> = {
  business: "Business Opportunity",
  quick_money: "Quick-Money Hustle",
  risky_investment: "Risky Investment",
  special_contract: "Special Contract",
  community: "Community Initiative",
};

export const RISK_LABEL: Record<OpportunityRisk, string> = {
  low: "Low Risk",
  medium: "Medium Risk",
  high: "High Risk",
};

export const OUTCOME_LABEL: Record<OpportunityOutcomeType, string> = {
  instant: "Instant",
  delayed: "Delayed",
  task: "Task-Based",
};

/**
 * 35 unique Lagos-inspired hustle opportunities across all 5 categories,
 * calibrated to Ekopoly's ₦k currency scale (START_MONEY = 1500 = ₦1.5M).
 */
export const LAGOS_OPPORTUNITIES: readonly LagosOpportunity[] = [
  // ================= A. BUSINESS OPPORTUNITIES (7) =================
  {
    id: "biz-yaba-buka",
    title: "Yaba Amala & Buka Pop-Up",
    description:
      "Tech founders around Yabacon Valley need quick hot lunch. Fund a clean pop-up amala & ewedu spot for two rounds.",
    location: "Yaba",
    category: "business",
    icon: "🍲",
    cost: 80,
    reward: 150,
    partialReturnOnFail: 20,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.82,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Office queues stretched down Herbert Macaulay! Your Yaba buka paid out ₦150k.",
    failText: "Generator fuel spiked and food spoilage cut margins — recovered ₦20k salvage.",
  },
  {
    id: "biz-oshodi-pos",
    title: "Oshodi Express POS Outlet",
    description:
      "Open a high-footfall POS cash-point booth beside Oshodi Under-Bridge where traders need instant transfers.",
    location: "Oshodi",
    category: "business",
    icon: "💳",
    cost: 60,
    reward: 115,
    partialReturnOnFail: 15,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.85,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "Daily cash volume boomed at Oshodi! POS charges brought back ₦115k.",
    failText: "Network downtime slowed transactions — wrapped up with ₦15k terminal refund.",
  },
  {
    id: "biz-surulere-mart",
    title: "Surulere Neighbourhood Supermarket",
    description:
      "Co-invest in stocking a corner minimart off Bode Thomas catering to evening estate shoppers.",
    location: "Surulere",
    category: "business",
    icon: "🛒",
    cost: 160,
    reward: 295,
    partialReturnOnFail: 45,
    risk: "medium",
    outcomeType: "delayed",
    successChance: 0.7,
    delayRounds: 3,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Shelves cleared every weekend! Surulere Supermarket delivered ₦295k.",
    failText: "Wholesale restock inflation ate the profit — recovered ₦45k remaining stock.",
  },
  {
    id: "biz-mainland-dispatch",
    title: "Mainland Bike Dispatch Service",
    description:
      "Launch three dispatch riders zipping urgent parcels between Ikeja, Yaba, and Surulere.",
    location: "Ikeja & Yaba",
    category: "business",
    icon: "🏍️",
    cost: 100,
    reward: 195,
    partialReturnOnFail: 25,
    risk: "medium",
    outcomeType: "delayed",
    successChance: 0.72,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "any",
    winText: "E-commerce vendors booked every rider solid — ₦195k delivery revenue landed!",
    failText: "Bike repairs and LASTMA fines bit deep — ₦25k recovered from fleet.",
  },
  {
    id: "biz-balogun-fashion",
    title: "Balogun Ready-to-Wear Studio",
    description:
      "Partner with a creative tailor in Balogun Market to produce sharp Ankara and resort shirts for Lagos Fridays.",
    location: "Balogun Market",
    category: "business",
    icon: "🪡",
    cost: 120,
    reward: 235,
    partialReturnOnFail: 35,
    risk: "medium",
    outcomeType: "delayed",
    successChance: 0.68,
    delayRounds: 3,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "Island boutiques snapped up the whole batch! Studio returned ₦235k.",
    failText: "Fabric shipment arrived late after the festive rush — cleared ₦35k stock.",
  },
  {
    id: "biz-cv-repair",
    title: "Computer Village Repair Clinic",
    description:
      "Back a fast-turnaround weekend phone & laptop repair booth in Ikeja Computer Village.",
    location: "Computer Village",
    category: "business",
    icon: "🔧",
    cost: 70,
    reward: 130,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.8,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "Cracked screens lined the table all day! You pocketed ₦130k immediately.",
    failText: "Spare screens turned out faulty — supplier vanished with your ₦70k.",
  },
  {
    id: "biz-makoko-coldroom",
    title: "Makoko Solar Cold-Room",
    description:
      "Finance a solar cold-storage unit helping Makoko fishmongers keep catch fresh till morning market.",
    location: "Makoko",
    category: "business",
    icon: "🧊",
    cost: 90,
    reward: 165,
    partialReturnOnFail: 25,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.78,
    delayRounds: 1,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Zero spoilage and brisk rentals! Solar cold-room returned ₦165k after 1 round.",
    failText: "Inverter battery needed urgent swap — recouped ₦25k.",
  },

  // ================= B. QUICK-MONEY OPPORTUNITIES (7) =================
  {
    id: "qm-balogun-resell",
    title: "Balogun Lace & Ankara Flip",
    description:
      "A Balogun wholesaler is clearing designer lace bales at dawn. Buy low right now and resell to owambe shoppers.",
    location: "Balogun Market",
    category: "quick_money",
    icon: "🧵",
    cost: 60,
    reward: 110,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.8,
    durationRounds: 1,
    preferredScope: "shared",
    winText: "Sold out before afternoon traffic! Instant ₦110k payout.",
    failText: "Colour batch clashed with this weekend's aso-ebi trend — lost ₦60k.",
  },
  {
    id: "qm-cv-gadget-flip",
    title: "Computer Village Gadget Arbitrage",
    description:
      "Snag a clean batch of UK-used laptops in Computer Village and flip them to Yaba remote devs today.",
    location: "Computer Village",
    category: "quick_money",
    icon: "💻",
    cost: 90,
    reward: 170,
    risk: "medium",
    outcomeType: "instant",
    successChance: 0.7,
    durationRounds: 1,
    preferredScope: "any",
    winText: "Every laptop cleared in two hours! You cashed out ₦170k.",
    failText: "Two units had locked BIOS boards — ate a ₦90k loss.",
  },
  {
    id: "qm-vi-lease-finder",
    title: "Victoria Island Office Finder's Fee",
    description:
      "Pay quick inspection logistics to link a consulting firm with a vacant suite off Adeola Odeku.",
    location: "Victoria Island",
    category: "quick_money",
    icon: "🏢",
    cost: 40,
    reward: 95,
    risk: "medium",
    outcomeType: "instant",
    successChance: 0.72,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "Client signed on the spot! Agency wired ₦95k finder's fee.",
    failText: "Landlord raised the rent mid-viewing and the deal collapsed.",
  },
  {
    id: "qm-lekki-drinks",
    title: "Lekki Beach Cooler Stand",
    description:
      "Stock ice-cold drinks and small chops for an unexpected Friday crowd near Admiralty Way.",
    location: "Lekki",
    category: "quick_money",
    icon: "🥤",
    cost: 50,
    reward: 95,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.82,
    durationRounds: 1,
    preferredScope: "shared",
    winText: "Cooler emptied before midnight! Instant ₦95k in the bag.",
    failText: "Sudden heavy Lagos downpour cleared the beach — stock soaked.",
  },
  {
    id: "qm-agege-bakery",
    title: "Agege Dawn Bread Supply",
    description:
      "Pick up steaming loaves straight from an Agege oven and supply early-morning Oshodi commuters.",
    location: "Agege & Oshodi",
    category: "quick_money",
    icon: "🍞",
    cost: 45,
    reward: 85,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.84,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Fresh Agege bread never sits! Made ₦85k before 9am.",
    failText: "Third Mainland gridlock delayed your van past rush hour.",
  },
  {
    id: "qm-surulere-jerseys",
    title: "Surulere Match-Day Merch Hustle",
    description:
      "Buy Super Eagles scarves and jerseys outside Teslim Balogun Stadium ahead of kickoff.",
    location: "Surulere",
    category: "quick_money",
    icon: "⚽",
    cost: 75,
    reward: 150,
    risk: "medium",
    outcomeType: "instant",
    successChance: 0.66,
    durationRounds: 1,
    preferredScope: "any",
    winText: "Fans bought out your entire rack after the opener! ₦150k earned.",
    failText: "Security cleared street stalls early — stuck with unsold jerseys.",
  },
  {
    id: "qm-ikeja-spares",
    title: "Ikeja Generator Parts Surge",
    description:
      "Grid flicker just hit Ikeja industrial layout. Grab wholesale spark plugs and carburettors for instant resale.",
    location: "Ikeja",
    category: "quick_money",
    icon: "⚡",
    cost: 85,
    reward: 165,
    risk: "medium",
    outcomeType: "instant",
    successChance: 0.68,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "Up NEPA stayed off all afternoon — traders cleared your parts for ₦165k!",
    failText: "Power came back immediately and buyers walked away.",
  },

  // ================= C. RISKY INVESTMENTS (7) =================
  {
    id: "risk-danfotech-shares",
    title: "DanfoTech Mobility Shares",
    description:
      "Buy pre-listing equity in DanfoTech, a smart bus-route tracking platform expanding across Lagos.",
    location: "Yaba & Oshodi",
    category: "risky_investment",
    icon: "📈",
    cost: 140,
    reward: 290,
    partialReturnOnFail: 35,
    risk: "high",
    outcomeType: "delayed",
    successChance: 0.55,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "DanfoTech signed a state transit pilot! Your shares surged to ₦290k.",
    failText: "Regulatory delays hit share price — sold out for ₦35k salvage.",
  },
  {
    id: "risk-lagoonpay-fintech",
    title: "LagoonPay Fintech Seed Round",
    description:
      "Back a fast-growing Yaba payment startup competing to win Balogun and Victoria Island merchants.",
    location: "Yaba",
    category: "risky_investment",
    icon: "🚀",
    cost: 180,
    reward: 390,
    partialReturnOnFail: 40,
    risk: "high",
    outcomeType: "delayed",
    successChance: 0.52,
    delayRounds: 3,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "Series-A markup! LagoonPay bought out early angels for ₦390k.",
    failText: "Burn rate outpaced merchant fees — wound down with ₦40k payout.",
  },
  {
    id: "risk-lekki-construction",
    title: "Lekki Terrace Co-Build Tranche",
    description:
      "Fund finishing concrete & tiles on a boutique Lekki Phase 1 apartment block with high resale upside.",
    location: "Lekki Phase 1",
    category: "risky_investment",
    icon: "🏗️",
    cost: 220,
    reward: 440,
    partialReturnOnFail: 60,
    risk: "high",
    outcomeType: "delayed",
    successChance: 0.58,
    delayRounds: 3,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Off-plan buyers paid cash upfront! Your tranche paid ₦440k.",
    failText: "Cement surge & drainage rework stalled handover — salvaged ₦60k.",
  },
  {
    id: "risk-vi-solar-grid",
    title: "Victoria Island Solar Microgrid",
    description:
      "Co-finance high-capacity lithium solar storage leased to lounges and offices in Victoria Island.",
    location: "Victoria Island",
    category: "risky_investment",
    icon: "☀️",
    cost: 160,
    reward: 315,
    partialReturnOnFail: 45,
    risk: "medium",
    outcomeType: "delayed",
    successChance: 0.64,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "Diesel savings made tenants renew yearly! Microgrid returned ₦315k.",
    failText: "Import duty hike squeezed equipment margins — recovered ₦45k.",
  },
  {
    id: "risk-eko-rideshare",
    title: "Eko Airport Shuttle Promo Pool",
    description:
      "Advance working capital for a surge-pricing airport shuttle sprint between Ikeja and VI.",
    location: "Ikeja & Victoria Island",
    category: "risky_investment",
    icon: "🚕",
    cost: 120,
    reward: 250,
    risk: "high",
    outcomeType: "instant",
    successChance: 0.55,
    durationRounds: 1,
    preferredScope: "any",
    winText: "Conference arrivals packed every shuttle! Instant ₦250k return.",
    failText: "Flight cancellations emptied arrivals — took a ₦120k hit.",
  },
  {
    id: "risk-yaba-ai-warrant",
    title: "Yabacon AI Studio Warrant",
    description:
      "Take a bold angel warrant in a Yaba software lab pitching enterprise automation to banks.",
    location: "Yaba",
    category: "risky_investment",
    icon: "🧠",
    cost: 150,
    reward: 330,
    partialReturnOnFail: 30,
    risk: "high",
    outcomeType: "delayed",
    successChance: 0.5,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "A Marina tier-1 bank signed! Warrant paid out ₦330k.",
    failText: "Pilot stalled in compliance review — recovered ₦30k.",
  },
  {
    id: "risk-ikeja-cargo",
    title: "Ikeja Air-Cargo Clearing Venture",
    description:
      "Front urgent clearing liquidity for an electronics shipment at Ikeja cargo shed for a huge cut.",
    location: "Ikeja",
    category: "risky_investment",
    icon: "📦",
    cost: 130,
    reward: 265,
    risk: "high",
    outcomeType: "instant",
    successChance: 0.56,
    durationRounds: 1,
    preferredScope: "any",
    winText: "Cleared smoothly and delivered to Computer Village! Netted ₦265k.",
    failText: "Demurrage charges wiped out the shipment margin.",
  },

  // ================= D. SPECIAL CONTRACTS (7 — Task-Based) =================
  {
    id: "task-ikeja-delivery",
    title: "Ikeja Express Goods Delivery",
    description:
      "Pay a small dispatch fee and deliver urgent Computer Village stock to any Ikeja Axis space within 3 rounds.",
    location: "Ikeja Axis",
    category: "special_contract",
    icon: "🚚",
    cost: 30,
    reward: 145,
    risk: "low",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "any",
    taskGoal: { type: "land_space", spaceIndices: [21, 23, 24], target: 1 },
    taskInstruction: "Land on Allen Avenue, Maryland, or Ikeja GRA within 3 rounds.",
    winText: "Goods delivered intact to Ikeja! Client released ₦145k.",
    failText: "Ikeja delivery contract expired before you reached the axis.",
  },
  {
    id: "task-island-collection",
    title: "Victoria Island Retainer Collection",
    description:
      "An Island client holds a signed cheque waiting for physical pickup across Victoria Island, Ikoyi, or Parkview.",
    location: "Victoria Island & Ikoyi",
    category: "special_contract",
    icon: "💼",
    cost: 0,
    reward: 160,
    risk: "medium",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "exclusive",
    taskGoal: { type: "land_space", spaceIndices: [31, 32, 34], target: 1 },
    taskInstruction: "Land on Victoria Island, Ikoyi, or Parkview Estate within 3 rounds.",
    winText: "Cheque collected on the Island! ₦160k cleared straight to your balance.",
    failText: "Client moved funds elsewhere after the 3-round deadline passed.",
  },
  {
    id: "task-oshodi-supply",
    title: "Oshodi Market Supply Contract",
    description:
      "Advance haulage logistics and drop wholesale cartons at Oshodi or Oshodi Danfo Park within 3 rounds.",
    location: "Oshodi",
    category: "special_contract",
    icon: "🚌",
    cost: 20,
    reward: 130,
    risk: "low",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "shared",
    taskGoal: { type: "land_space", spaceIndices: [5, 9], target: 1 },
    taskInstruction: "Land on Oshodi Danfo Park or Oshodi within 3 rounds.",
    winText: "Oshodi traders signed the waybill! Contract paid ₦130k.",
    failText: "Haulage window closed before you reached Oshodi.",
  },
  {
    id: "task-yaba-surulere-deal",
    title: "Mainland Client Sign-Off",
    description:
      "Meet a mid-town startup client anywhere in Yaba, Surulere, or Ebute Metta to close a retainer.",
    location: "Yaba & Surulere",
    category: "special_contract",
    icon: "🤝",
    cost: 0,
    reward: 140,
    risk: "medium",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "any",
    taskGoal: { type: "land_space", spaceIndices: [11, 13, 14], target: 1 },
    taskInstruction: "Land on Yaba, Surulere, or Ebute Metta within 3 rounds.",
    winText: "Contract inked over suya in Surulere! Earned ₦140k.",
    failText: "Client picked another vendor after the deadline lapsed.",
  },
  {
    id: "task-lekki-inspection",
    title: "Lekki Corridor Site Audit",
    description:
      "Put down mobilization costs and complete an estate inspection along Chevron, Oniru, or Lekki Phase 1.",
    location: "Lekki Corridor",
    category: "special_contract",
    icon: "📋",
    cost: 25,
    reward: 165,
    risk: "medium",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "any",
    taskGoal: { type: "land_space", spaceIndices: [26, 27, 29], target: 1 },
    taskInstruction: "Land on Chevron, Oniru, or Lekki Phase 1 within 3 rounds.",
    winText: "Inspection report approved! Developer wired ₦165k.",
    failText: "Lekki audit contract expired before site sign-off.",
  },
  {
    id: "task-transit-courier",
    title: "Lagos Transit Express Courier",
    description:
      "Deliver sealed commercial deeds via any major Lagos transit hub before the end of 2 rounds.",
    location: "Lagos Transit Hubs",
    category: "special_contract",
    icon: "🚆",
    cost: 0,
    reward: 115,
    risk: "low",
    outcomeType: "task",
    durationRounds: 2,
    preferredScope: "shared",
    taskGoal: { type: "land_kind", spaceKind: "transport", target: 1 },
    taskInstruction: "Land on any Transport hub (Danfo Park, BRT, Blue Line, or CMS Ferry).",
    winText: "Waybill stamped at the terminal! Collected ₦115k courier fee.",
    failText: "Courier deadline passed before reaching a transit station.",
  },
  {
    id: "task-landlord-broker",
    title: "Eko Portfolio Expansion Mandate",
    description:
      "Prove active market traction by buying a property/asset or winning one at auction within 3 rounds.",
    location: "Lagos Market",
    category: "special_contract",
    icon: "🏛️",
    cost: 0,
    reward: 140,
    risk: "medium",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "exclusive",
    taskGoal: { type: "acquire_asset", target: 1 },
    taskInstruction: "Buy or win 1 property, transport, or utility within 3 rounds.",
    winText: "New deed registered! Brokerage syndicate paid your ₦140k bonus.",
    failText: "No acquisition closed before the mandate expired.",
  },

  // ================= E. COMMUNITY OPPORTUNITIES (7) =================
  {
    id: "comm-surulere-carnival",
    title: "Surulere Street Carnival Sponsor",
    description:
      "Sponsor sound systems and community stalls at Surulere Carnival; vendor levies pay out after 2 rounds.",
    location: "Surulere",
    category: "community",
    icon: "🎉",
    cost: 70,
    reward: 130,
    partialReturnOnFail: 25,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.82,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "Whole Surulere turned out! Vendor booths returned ₦130k.",
    failText: "Extra security logistics trimmed proceeds — recovered ₦25k.",
  },
  {
    id: "comm-yaba-bootcamp",
    title: "Yaba Youth Tech Bootcamp",
    description:
      "Sponsor laptops and Wi-Fi for young Yaba coders; partner tech firms match your grant with dividends.",
    location: "Yaba",
    category: "community",
    icon: "👩‍💻",
    cost: 100,
    reward: 185,
    partialReturnOnFail: 35,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.8,
    delayRounds: 3,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Graduates landed remote roles and partner sponsors paid ₦185k!",
    failText: "Power backup costs exceeded grant match — returned ₦35k.",
  },
  {
    id: "comm-makoko-solar",
    title: "Makoko Floating School Solar",
    description:
      "Fund clean rooftop solar panels for Makoko classrooms and earn a green-impact civic rebate after 2 rounds.",
    location: "Makoko",
    category: "community",
    icon: "🔆",
    cost: 60,
    reward: 115,
    partialReturnOnFail: 20,
    risk: "low",
    outcomeType: "delayed",
    successChance: 0.85,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Clean impact audit passed! Civic rebate credited ₦115k.",
    failText: "Rebate budget fell short — recouped ₦20k grant residual.",
  },
  {
    id: "comm-ajegunle-borehole",
    title: "Ajegunle Clean Water Borehole",
    description:
      "Co-fund a neighbourhood borehole in Ajegunle with an instant municipal community development rebate.",
    location: "Ajegunle",
    category: "community",
    icon: "💧",
    cost: 50,
    reward: 90,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.86,
    durationRounds: 2,
    preferredScope: "shared",
    winText: "Water is flowing in AJ City! Council rebate credited ₦90k.",
    failText: "Deep rock drilling required extra casing — lost ₦50k.",
  },
  {
    id: "comm-lekki-lighting",
    title: "Lekki-Mainland Streetlight Drive",
    description:
      "Contribute to neighbourhood solar streetlights and complete 1 full Lagos circuit (pass GO) to collect matching funds.",
    location: "Lekki & Mainland",
    category: "community",
    icon: "🏮",
    cost: 40,
    reward: 125,
    risk: "low",
    outcomeType: "task",
    durationRounds: 3,
    preferredScope: "any",
    taskGoal: { type: "pass_go", target: 1 },
    taskInstruction: "Pass GO 1 time within 3 rounds to collect the matching grant.",
    winText: "Circuit complete and streetlights glowing! Grant paid ₦125k.",
    failText: "Circuit deadline lapsed before matching disbursement.",
  },
  {
    id: "comm-ikeja-cleanup",
    title: "Ikeja Recycling & Green Drive",
    description:
      "Sponsor plastic collection bins along Ikeja bus stops for an immediate green-commerce rebate.",
    location: "Ikeja",
    category: "community",
    icon: "♻️",
    cost: 55,
    reward: 100,
    risk: "low",
    outcomeType: "instant",
    successChance: 0.85,
    durationRounds: 2,
    preferredScope: "any",
    winText: "Recyclers bought out the bales right away — ₦100k received!",
    failText: "Sorting truck broke down before pickup — lost ₦55k.",
  },
  {
    id: "comm-oshodi-microcredit",
    title: "Oshodi Traders Micro-Credit Pool",
    description:
      "Provide short-term working capital to Oshodi market cooperatives, repaid with community interest in 2 rounds.",
    location: "Oshodi",
    category: "community",
    icon: "🤲",
    cost: 95,
    reward: 175,
    partialReturnOnFail: 30,
    risk: "medium",
    outcomeType: "delayed",
    successChance: 0.74,
    delayRounds: 2,
    durationRounds: 2,
    preferredScope: "exclusive",
    winText: "Co-op traders repaid 100% plus interest — ₦175k credited!",
    failText: "Slow market week delayed full repayment — recovered ₦30k.",
  },
];

const OPPORTUNITY_MAP = new Map(LAGOS_OPPORTUNITIES.map((o) => [o.id, o]));

export function getOpportunityById(id: string): LagosOpportunity | undefined {
  return OPPORTUNITY_MAP.get(id);
}

export function createInitialOpportunitiesState(
  rng: () => number = Math.random,
): OpportunitiesState {
  const firstSpawn = 2 + Math.floor(rng() * 2); // Round 2 or 3
  return {
    offerSeq: 0,
    txSeq: 0,
    noticeSeq: 0,
    nextSpawnRound: firstSpawn,
    available: [],
    active: [],
    history: [],
    transactions: [],
    notices: [],
    recentIds: [],
  };
}

export function ensureOpportunities(
  s: GameState,
  rng: () => number = Math.random,
): OpportunitiesState {
  if (s.opportunities) return s.opportunities;
  const created = createInitialOpportunitiesState(rng);
  s.opportunities = created;
  return created;
}

function appendLog(s: GameState, text: string, player: number | null) {
  s.logSeq += 1;
  s.log.unshift({ id: s.logSeq, text, player });
  if (s.log.length > 80) s.log.length = 80;
}

function pushTransaction(oppState: OpportunitiesState, tx: Omit<OpportunityTransaction, "id">) {
  oppState.txSeq += 1;
  oppState.transactions.unshift({ id: oppState.txSeq, ...tx });
  if (oppState.transactions.length > 60) oppState.transactions.length = 60;
}

function pushNotice(oppState: OpportunitiesState, notice: Omit<OpportunityNotice, "seq">) {
  oppState.noticeSeq += 1;
  oppState.notices.push({ seq: oppState.noticeSeq, ...notice });
  if (oppState.notices.length > 24) oppState.notices.shift();
}

function pushHistory(oppState: OpportunitiesState, record: SettledOpportunityRecord) {
  oppState.history.unshift(record);
  if (oppState.history.length > 60) oppState.history.length = 60;
}

function activePlayerIds(s: GameState): number[] {
  return s.players.filter((p) => !p.bankrupt).map((p) => p.id);
}

export function isOfferEligibleForPlayer(
  offer: AvailableOpportunityOffer,
  playerId: number,
  s: GameState,
): boolean {
  const p = s.players[playerId];
  if (!p || p.bankrupt) return false;
  if (s.round >= offer.expiresAtRound) return false;
  if (offer.respondedBy.includes(playerId)) return false;
  if (offer.scope === "exclusive") return offer.targetPlayerId === playerId;
  return true;
}

export function availableOffersForPlayer(
  s: GameState,
  playerId: number,
): AvailableOpportunityOffer[] {
  const oppState = s.opportunities;
  if (!oppState) return [];
  return oppState.available.filter((offer) => isOfferEligibleForPlayer(offer, playerId, s));
}

function pickRandomOpportunity(oppState: OpportunitiesState, rng: () => number): LagosOpportunity {
  const recent = new Set(oppState.recentIds.slice(-14));
  const openIds = new Set(oppState.available.map((o) => o.opportunityId));
  const pool = LAGOS_OPPORTUNITIES.filter((o) => !recent.has(o.id) && !openIds.has(o.id));
  const candidates = pool.length > 0 ? pool : LAGOS_OPPORTUNITIES.filter((o) => !openIds.has(o.id));
  const finalPool = candidates.length > 0 ? candidates : LAGOS_OPPORTUNITIES;
  return finalPool[Math.floor(rng() * finalPool.length)]!;
}

/**
 * Spawns 1–2 opportunities approximately every 2–3 complete game rounds.
 */
export function spawnOpportunitiesIfDue(
  s: GameState,
  rng: () => number = Math.random,
): AvailableOpportunityOffer[] {
  const oppState = ensureOpportunities(s, rng);
  if (s.phase === "gameover") return [];
  if (s.round < oppState.nextSpawnRound) return [];

  const alive = activePlayerIds(s);
  if (alive.length === 0) return [];

  // Keep maximum 3 unaccepted offers open at once to prevent clutter.
  const spawned: AvailableOpportunityOffer[] = [];
  if (oppState.available.length < 3) {
    const opp = pickRandomOpportunity(oppState, rng);
    const scope: OpportunityScope =
      opp.preferredScope === "any" ? (rng() < 0.55 ? "shared" : "exclusive") : opp.preferredScope;

    let targetPlayerId: number | null = null;
    if (scope === "exclusive") {
      const humans = s.players.filter((p) => !p.bankrupt && !p.isCpu).map((p) => p.id);
      const pickPool = humans.length > 0 && rng() < 0.7 ? humans : alive;
      targetPlayerId = pickPool[Math.floor(rng() * pickPool.length)] ?? alive[0]!;
    }

    oppState.offerSeq += 1;
    const offer: AvailableOpportunityOffer = {
      uid: `opp-${s.round}-${oppState.offerSeq}`,
      opportunityId: opp.id,
      scope,
      targetPlayerId,
      createdRound: s.round,
      expiresAtRound: s.round + opp.durationRounds,
      respondedBy: [],
    };
    oppState.available.push(offer);
    oppState.recentIds.push(opp.id);
    if (oppState.recentIds.length > 20) oppState.recentIds.shift();
    spawned.push(offer);

    const scopeText =
      scope === "exclusive" && targetPlayerId !== null
        ? `exclusive to ${s.players[targetPlayerId]?.name ?? "a player"}`
        : "open to all players";
    appendLog(
      s,
      `Lagos Opportunity: ${opp.title} (${scopeText}, expires Round ${offer.expiresAtRound}).`,
      targetPlayerId,
    );
  }

  // Schedule next opportunity in 2–3 complete game rounds.
  oppState.nextSpawnRound = s.round + 2 + Math.floor(rng() * 2);
  return spawned;
}

export function canAcceptOpportunity(
  s: GameState,
  playerId: number,
  uid: string,
):
  | { ok: true; offer: AvailableOpportunityOffer; opp: LagosOpportunity }
  | { ok: false; reason: string } {
  const oppState = s.opportunities;
  if (!oppState) return { ok: false, reason: "Opportunities are not initialized." };
  const player = s.players[playerId];
  if (!player || player.bankrupt) return { ok: false, reason: "Player is inactive." };
  const offer = oppState.available.find((o) => o.uid === uid);
  if (!offer) return { ok: false, reason: "Opportunity is no longer available." };
  if (!isOfferEligibleForPlayer(offer, playerId, s)) {
    return { ok: false, reason: "This opportunity is not available to you." };
  }
  const opp = getOpportunityById(offer.opportunityId);
  if (!opp) return { ok: false, reason: "Unknown opportunity." };
  if (player.money < opp.cost) {
    return { ok: false, reason: "Insufficient available cash for this opportunity." };
  }
  return { ok: true, offer, opp };
}

export function acceptOpportunity(
  s: GameState,
  playerId: number,
  uid: string,
  rng: () => number = Math.random,
): boolean {
  const check = canAcceptOpportunity(s, playerId, uid);
  if (!check.ok) return false;

  const oppState = ensureOpportunities(s, rng);
  const player = s.players[playerId]!;
  const { offer, opp } = check;

  // Mark response immediately so investment can never be deducted twice.
  offer.respondedBy.push(playerId);

  // Deduct cost upfront if applicable.
  if (opp.cost > 0) {
    player.money -= opp.cost;
    pushTransaction(oppState, {
      playerId,
      uid: offer.uid,
      title: opp.title,
      type: "invest",
      amount: -opp.cost,
      round: s.round,
      turn: s.turn,
    });
  }

  // Remove offer from available if exclusive or if all eligible players have responded.
  const alive = activePlayerIds(s);
  if (offer.scope === "exclusive" || alive.every((pid) => offer.respondedBy.includes(pid))) {
    oppState.available = oppState.available.filter((o) => o.uid !== offer.uid);
  }

  if (opp.outcomeType === "instant") {
    const chance = opp.successChance ?? 0.7;
    const won = rng() < chance;
    const payout = won ? opp.reward : (opp.partialReturnOnFail ?? 0);
    if (payout > 0) {
      player.money += payout;
      pushTransaction(oppState, {
        playerId,
        uid: offer.uid,
        title: opp.title,
        type: won ? "reward" : "refund",
        amount: payout,
        round: s.round,
        turn: s.turn,
      });
    }
    const netChange = payout - opp.cost;
    const summary = won ? opp.winText : opp.failText;
    pushHistory(oppState, {
      uid: offer.uid,
      opportunityId: opp.id,
      playerId,
      title: opp.title,
      category: opp.category,
      outcomeType: "instant",
      status: won ? "completed" : "failed",
      invested: opp.cost,
      payout,
      netChange,
      round: s.round,
      summary,
    });
    pushNotice(oppState, {
      playerId,
      uid: offer.uid,
      opportunityId: opp.id,
      title: opp.title,
      outcomeType: "instant",
      status: won ? "won" : "lost",
      invested: opp.cost,
      payout,
      netChange,
      summary,
      round: s.round,
      turn: s.turn,
    });
    appendLog(
      s,
      `${player.name} took "${opp.title}" (${won ? `won +₦${payout}k` : `lost ₦${opp.cost}k`}).`,
      playerId,
    );
    return true;
  }

  if (opp.outcomeType === "delayed") {
    const delay = Math.max(1, Math.min(3, opp.delayRounds ?? 2));
    oppState.active.push({
      uid: `${offer.uid}:p${playerId}`,
      opportunityId: opp.id,
      playerId,
      kind: "delayed",
      committedAmount: opp.cost,
      acceptedRound: s.round,
      resolvesAtRound: s.round + delay,
      progress: 0,
      target: delay,
    });
    appendLog(
      s,
      `${player.name} invested ₦${opp.cost}k in "${opp.title}" (resolves in ${delay} ${delay === 1 ? "round" : "rounds"}).`,
      playerId,
    );
    return true;
  }

  // Task-based contract
  const target = opp.taskGoal?.target ?? 1;
  oppState.active.push({
    uid: `${offer.uid}:p${playerId}`,
    opportunityId: opp.id,
    playerId,
    kind: "task",
    committedAmount: opp.cost,
    acceptedRound: s.round,
    resolvesAtRound: s.round + opp.durationRounds,
    progress: 0,
    target,
  });
  appendLog(
    s,
    `${player.name} accepted contract "${opp.title}" (deadline: Round ${s.round + opp.durationRounds}).`,
    playerId,
  );
  return true;
}

export function declineOpportunity(s: GameState, playerId: number, uid: string): boolean {
  const oppState = s.opportunities;
  if (!oppState) return false;
  const offer = oppState.available.find((o) => o.uid === uid);
  if (!offer || !isOfferEligibleForPlayer(offer, playerId, s)) return false;

  offer.respondedBy.push(playerId);
  const opp = getOpportunityById(offer.opportunityId);
  const player = s.players[playerId];
  if (opp && player) {
    pushHistory(oppState, {
      uid: `${offer.uid}:p${playerId}:declined`,
      opportunityId: opp.id,
      playerId,
      title: opp.title,
      category: opp.category,
      outcomeType: opp.outcomeType,
      status: "declined",
      invested: 0,
      payout: 0,
      netChange: 0,
      round: s.round,
      summary: "Declined opportunity.",
    });
  }

  const alive = activePlayerIds(s);
  if (offer.scope === "exclusive" || alive.every((pid) => offer.respondedBy.includes(pid))) {
    oppState.available = oppState.available.filter((o) => o.uid !== offer.uid);
  }
  return true;
}

function matchesTaskGoal(goal: OpportunityTaskGoal, event: OpportunityProgressEvent): boolean {
  switch (goal.type) {
    case "land_space":
      return event.kind === "landed" && goal.spaceIndices.includes(event.spaceIndex);
    case "land_kind":
      return event.kind === "landed" && event.spaceKind === goal.spaceKind;
    case "pass_go":
      return event.kind === "passed_go";
    case "collect_rent":
      return event.kind === "collected_rent";
    case "acquire_asset":
      return event.kind === "acquired_asset";
    case "build_house":
      return event.kind === "built_house";
  }
}

/**
 * Updates progress on active Task-Based opportunities for `playerId` and
 * settles any task that hits its target (paying reward once).
 */
export function recordOpportunityProgress(
  s: GameState,
  playerId: number,
  event: OpportunityProgressEvent,
) {
  const oppState = s.opportunities;
  if (!oppState || oppState.active.length === 0) return;
  const player = s.players[playerId];
  if (!player || player.bankrupt) return;

  const remaining: ActiveOpportunityRecord[] = [];
  for (const rec of oppState.active) {
    if (rec.playerId !== playerId || rec.kind !== "task") {
      remaining.push(rec);
      continue;
    }
    const opp = getOpportunityById(rec.opportunityId);
    if (!opp?.taskGoal || !matchesTaskGoal(opp.taskGoal, event)) {
      remaining.push(rec);
      continue;
    }

    rec.progress = Math.min(rec.target, rec.progress + 1);
    if (rec.progress >= rec.target) {
      player.money += opp.reward;
      pushTransaction(oppState, {
        playerId,
        uid: rec.uid,
        title: opp.title,
        type: "reward",
        amount: opp.reward,
        round: s.round,
        turn: s.turn,
      });
      const netChange = opp.reward - rec.committedAmount;
      pushHistory(oppState, {
        uid: rec.uid,
        opportunityId: opp.id,
        playerId,
        title: opp.title,
        category: opp.category,
        outcomeType: "task",
        status: "completed",
        invested: rec.committedAmount,
        payout: opp.reward,
        netChange,
        round: s.round,
        summary: opp.winText,
      });
      pushNotice(oppState, {
        playerId,
        uid: rec.uid,
        opportunityId: opp.id,
        title: opp.title,
        outcomeType: "task",
        status: "completed",
        invested: rec.committedAmount,
        payout: opp.reward,
        netChange,
        summary: opp.winText,
        round: s.round,
        turn: s.turn,
      });
      appendLog(
        s,
        `${player.name} completed contract "${opp.title}" and earned ₦${opp.reward}k!`,
        playerId,
      );
      // Do not push back to remaining so it can never reward twice.
    } else {
      remaining.push(rec);
    }
  }
  oppState.active = remaining;
}

/**
 * Resolves matured Delayed investments, expires overdue Task contracts,
 * and expires unaccepted Available offers when the game advances to a new round.
 */
export function resolveOpportunitiesOnRoundAdvance(s: GameState, rng: () => number = Math.random) {
  const oppState = ensureOpportunities(s, rng);

  // 1. Expire unaccepted offers whose deadline has arrived.
  const openOffers: AvailableOpportunityOffer[] = [];
  for (const offer of oppState.available) {
    if (s.round >= offer.expiresAtRound) {
      const opp = getOpportunityById(offer.opportunityId);
      if (opp && offer.scope === "exclusive" && offer.targetPlayerId !== null) {
        const targetPlayer = s.players[offer.targetPlayerId];
        if (
          targetPlayer &&
          !targetPlayer.bankrupt &&
          !offer.respondedBy.includes(targetPlayer.id)
        ) {
          pushHistory(oppState, {
            uid: `${offer.uid}:expired`,
            opportunityId: opp.id,
            playerId: targetPlayer.id,
            title: opp.title,
            category: opp.category,
            outcomeType: opp.outcomeType,
            status: "expired",
            invested: 0,
            payout: 0,
            netChange: 0,
            round: s.round,
            summary: "Offer expired before you responded.",
          });
          pushNotice(oppState, {
            playerId: targetPlayer.id,
            uid: offer.uid,
            opportunityId: opp.id,
            title: opp.title,
            outcomeType: opp.outcomeType,
            status: "expired",
            invested: 0,
            payout: 0,
            netChange: 0,
            summary: `Exclusive offer "${opp.title}" expired.`,
            round: s.round,
            turn: s.turn,
          });
        }
      }
      if (opp) {
        appendLog(s, `Lagos Opportunity expired: "${opp.title}".`, null);
      }
    } else {
      openOffers.push(offer);
    }
  }
  oppState.available = openOffers;

  // 2. Resolve matured delayed investments and expire overdue tasks.
  const stillActive: ActiveOpportunityRecord[] = [];
  for (const rec of oppState.active) {
    const player = s.players[rec.playerId];
    if (!player || player.bankrupt) continue;
    const opp = getOpportunityById(rec.opportunityId);
    if (!opp) continue;

    if (s.round < rec.resolvesAtRound) {
      stillActive.push(rec);
      continue;
    }

    if (rec.kind === "delayed") {
      const chance = opp.successChance ?? 0.65;
      const won = rng() < chance;
      const payout = won ? opp.reward : (opp.partialReturnOnFail ?? 0);
      if (payout > 0) {
        player.money += payout;
        pushTransaction(oppState, {
          playerId: player.id,
          uid: rec.uid,
          title: opp.title,
          type: won ? "reward" : "refund",
          amount: payout,
          round: s.round,
          turn: s.turn,
        });
      }
      const netChange = payout - rec.committedAmount;
      const summary = won ? opp.winText : opp.failText;
      pushHistory(oppState, {
        uid: rec.uid,
        opportunityId: opp.id,
        playerId: player.id,
        title: opp.title,
        category: opp.category,
        outcomeType: "delayed",
        status: won ? "completed" : "failed",
        invested: rec.committedAmount,
        payout,
        netChange,
        round: s.round,
        summary,
      });
      pushNotice(oppState, {
        playerId: player.id,
        uid: rec.uid,
        opportunityId: opp.id,
        title: opp.title,
        outcomeType: "delayed",
        status: won ? "won" : "lost",
        invested: rec.committedAmount,
        payout,
        netChange,
        summary,
        round: s.round,
        turn: s.turn,
      });
      appendLog(
        s,
        won
          ? `${player.name}'s investment "${opp.title}" matured and paid ₦${payout}k!`
          : `${player.name}'s investment "${opp.title}" failed (${payout > 0 ? `₦${payout}k salvaged` : `lost ₦${rec.committedAmount}k`}).`,
        player.id,
      );
    } else {
      // Task deadline reached without completion -> expire.
      const netChange = -rec.committedAmount;
      pushTransaction(oppState, {
        playerId: player.id,
        uid: rec.uid,
        title: opp.title,
        type: "expired",
        amount: 0,
        round: s.round,
        turn: s.turn,
      });
      pushHistory(oppState, {
        uid: rec.uid,
        opportunityId: opp.id,
        playerId: player.id,
        title: opp.title,
        category: opp.category,
        outcomeType: "task",
        status: "expired",
        invested: rec.committedAmount,
        payout: 0,
        netChange,
        round: s.round,
        summary: opp.failText,
      });
      pushNotice(oppState, {
        playerId: player.id,
        uid: rec.uid,
        opportunityId: opp.id,
        title: opp.title,
        outcomeType: "task",
        status: "expired",
        invested: rec.committedAmount,
        payout: 0,
        netChange,
        summary: opp.failText,
        round: s.round,
        turn: s.turn,
      });
      appendLog(s, `${player.name}'s contract "${opp.title}" expired incomplete.`, player.id);
    }
  }
  oppState.active = stillActive;
}

/** Clears open/active opportunities when a player declares bankruptcy. */
export function handleBankruptPlayerOpportunities(s: GameState, playerId: number) {
  const oppState = s.opportunities;
  if (!oppState) return;

  oppState.available = oppState.available.filter(
    (offer) => !(offer.scope === "exclusive" && offer.targetPlayerId === playerId),
  );

  const remaining: ActiveOpportunityRecord[] = [];
  for (const rec of oppState.active) {
    if (rec.playerId !== playerId) {
      remaining.push(rec);
      continue;
    }
    const opp = getOpportunityById(rec.opportunityId);
    if (opp) {
      pushHistory(oppState, {
        uid: rec.uid,
        opportunityId: opp.id,
        playerId,
        title: opp.title,
        category: opp.category,
        outcomeType: opp.outcomeType,
        status: "failed",
        invested: rec.committedAmount,
        payout: 0,
        netChange: -rec.committedAmount,
        round: s.round,
        summary: "Forfeited on bankruptcy.",
      });
    }
  }
  oppState.active = remaining;
}

export interface PlayerOpportunitySummary {
  availableCash: number;
  committedAmount: number;
  totalEarned: number;
  totalInvested: number;
  netProfit: number;
  availableOffers: AvailableOpportunityOffer[];
  pendingInvestments: ActiveOpportunityRecord[];
  activeTasks: ActiveOpportunityRecord[];
  completedHistory: SettledOpportunityRecord[];
  failedOrExpiredHistory: SettledOpportunityRecord[];
  transactions: OpportunityTransaction[];
}

export function getPlayerOpportunitySummary(
  s: GameState,
  playerId: number,
): PlayerOpportunitySummary {
  const player = s.players[playerId];
  const oppState = s.opportunities;
  if (!player || !oppState) {
    return {
      availableCash: player?.money ?? 0,
      committedAmount: 0,
      totalEarned: 0,
      totalInvested: 0,
      netProfit: 0,
      availableOffers: [],
      pendingInvestments: [],
      activeTasks: [],
      completedHistory: [],
      failedOrExpiredHistory: [],
      transactions: [],
    };
  }

  const availableOffers = availableOffersForPlayer(s, playerId);
  const myActive = oppState.active.filter((r) => r.playerId === playerId);
  const pendingInvestments = myActive.filter((r) => r.kind === "delayed");
  const activeTasks = myActive.filter((r) => r.kind === "task");
  const committedAmount = myActive.reduce((sum, r) => sum + r.committedAmount, 0);

  const myHistory = oppState.history.filter(
    (h) => h.playerId === playerId && h.status !== "declined",
  );
  const completedHistory = myHistory.filter((h) => h.status === "completed");
  const failedOrExpiredHistory = myHistory.filter(
    (h) => h.status === "failed" || h.status === "expired",
  );

  const totalEarned = myHistory.reduce((sum, h) => sum + h.payout, 0);
  const totalInvested = myHistory.reduce((sum, h) => sum + h.invested, 0);
  const netProfit = totalEarned - totalInvested;
  const transactions = oppState.transactions.filter((t) => t.playerId === playerId);

  return {
    availableCash: player.money,
    committedAmount,
    totalEarned,
    totalInvested,
    netProfit,
    availableOffers,
    pendingInvestments,
    activeTasks,
    completedHistory,
    failedOrExpiredHistory,
    transactions,
  };
}

/** Helper to describe remaining rounds cleanly without leaking win/loss state. */
export function roundsRemaining(currentRound: number, targetRound: number): number {
  return Math.max(1, targetRound - currentRound);
}

export function formatSpaceNames(indices: number[]): string {
  return indices.map((i) => spaceAt(i).name).join(", ");
}

export function resolveOpportunityViewerId(state: GameState, viewer?: number): number | null {
  if (viewer !== undefined) return viewer;
  const active = state.players[state.current];
  if (!active) return null;
  if (!active.isCpu) return active.id;
  const human = state.players.find((p) => !p.isCpu && !p.bankrupt);
  return human ? human.id : active.id;
}
