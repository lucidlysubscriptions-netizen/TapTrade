/**
 * Mock strategies service. Will be backed by real infra later.
 */

export type StrategyStatus = "running" | "idle" | "coming-soon";

export interface Strategy {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  status: StrategyStatus;
  pnlToday: number;
  pnlAllTime: number;
  openQuotes: number;
  fills24h: number;
  inventory: number;
  inventoryMax: number;
  budgetUsed: number;
  budget: number;
  underlyingPrice: number;
  fairValue: number; // 0..1
  marketsCovered: number;
  startedAt: number;
}

const DAY = 86_400_000;

export const STRATEGIES: Strategy[] = [
  {
    id: "btc-mm",
    name: "BTC MM Strategy",
    subtitle: "Market make all BTC markets on Polymarket",
    tag: "Crypto · MM",
    status: "running",
    pnlToday: 42.18,
    pnlAllTime: 318.44,
    openQuotes: 6,
    fills24h: 28,
    inventory: 420,
    inventoryMax: 2000,
    budgetUsed: 180,
    budget: 500,
    underlyingPrice: 94_230,
    fairValue: 0.58,
    marketsCovered: 4,
    startedAt: Date.now() - 9 * DAY,
  },
];

export const COMING_SOON: Array<Pick<Strategy, "id" | "name" | "subtitle" | "tag">> = [
  {
    id: "eth-mm",
    name: "ETH MM Strategy",
    subtitle: "Market make ETH markets",
    tag: "Crypto · MM",
  },
  {
    id: "fed-mm",
    name: "Fed Rate MM",
    subtitle: "Quote FOMC rate decision markets",
    tag: "Economy · MM",
  },
  {
    id: "sports-arb",
    name: "Sports Arbitrage",
    subtitle: "Cross-book arbitrage on sports markets",
    tag: "Sports · Arb",
  },
];

export async function getStrategy(id: string): Promise<Strategy | null> {
  await new Promise((r) => setTimeout(r, 100));
  return STRATEGIES.find((s) => s.id === id) ?? null;
}

export async function listStrategies(): Promise<Strategy[]> {
  await new Promise((r) => setTimeout(r, 120));
  return STRATEGIES.map((s) => ({ ...s }));
}
