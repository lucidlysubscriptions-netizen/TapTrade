/**
 * Mock Polymarket service.
 *
 * NOTE: This mimics the shape of the Polymarket CLOB / Gamma APIs so that
 * real endpoints can be dropped in later with minimal changes. Do not add
 * trading logic here beyond what the real API would return.
 */

export interface Market {
  id: string;
  slug: string;
  title: string;
  category: "Politics" | "Crypto" | "Sports" | "Culture" | "Economy";
  endsAt: number; // ms epoch
  volume24h: number;
  liquidity: number;
  probability: number; // 0..1 (YES)
  change24h: number; // -1..1
  image: string;
}

export interface OrderbookLevel {
  price: number; // 0..1
  size: number;
}

export interface Orderbook {
  marketId: string;
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
}

export type OrderSide = "buy" | "sell";
export type OrderOutcome = "YES" | "NO";

export interface LimitOrder {
  id: string;
  marketId: string;
  side: OrderSide;
  outcome: OrderOutcome;
  price: number; // 0..1
  size: number;
  placedAt: number;
  expiresAt: number;
  status: "open" | "filled" | "cancelled" | "expired";
}

export interface Position {
  marketId: string;
  outcome: OrderOutcome;
  shares: number;
  avgPrice: number;
  currentPrice: number;
}

const pseudoImage = (seed: string): string =>
  `https://api.dicebear.com/9.x/shapes/svg?seed=${encodeURIComponent(seed)}&backgroundType=gradientLinear&backgroundColor=a855f7,c6ff3d`;

const DAY = 86_400_000;
const now = Date.now();

const MARKETS: Market[] = [
  {
    id: "m1",
    slug: "btc-150k-2026",
    title: "Will BTC hit $150K before end of 2026?",
    category: "Crypto",
    endsAt: now + 120 * DAY,
    volume24h: 2_430_000,
    liquidity: 840_000,
    probability: 0.42,
    change24h: 0.031,
    image: pseudoImage("btc-150k"),
  },
  {
    id: "m2",
    slug: "eth-etf-staking",
    title: "ETH ETF staking approved by SEC in 2026?",
    category: "Crypto",
    endsAt: now + 210 * DAY,
    volume24h: 1_105_000,
    liquidity: 412_000,
    probability: 0.68,
    change24h: -0.017,
    image: pseudoImage("eth-etf"),
  },
  {
    id: "m3",
    slug: "fed-cut-may",
    title: "Fed rate cut at May 2026 meeting?",
    category: "Economy",
    endsAt: now + 32 * DAY,
    volume24h: 3_820_000,
    liquidity: 1_240_000,
    probability: 0.31,
    change24h: 0.082,
    image: pseudoImage("fed-cut"),
  },
  {
    id: "m4",
    slug: "champions-league-2026",
    title: "Real Madrid wins Champions League 2026?",
    category: "Sports",
    endsAt: now + 55 * DAY,
    volume24h: 945_000,
    liquidity: 220_000,
    probability: 0.24,
    change24h: -0.04,
    image: pseudoImage("ucl-rm"),
  },
  {
    id: "m5",
    slug: "ai-gpt6-2026",
    title: "OpenAI releases GPT-6 in 2026?",
    category: "Culture",
    endsAt: now + 270 * DAY,
    volume24h: 1_640_000,
    liquidity: 530_000,
    probability: 0.57,
    change24h: 0.012,
    image: pseudoImage("gpt-6"),
  },
  {
    id: "m6",
    slug: "us-recession-2026",
    title: "US recession declared by NBER in 2026?",
    category: "Economy",
    endsAt: now + 240 * DAY,
    volume24h: 2_100_000,
    liquidity: 690_000,
    probability: 0.19,
    change24h: -0.026,
    image: pseudoImage("recession"),
  },
];

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

export async function listMarkets(): Promise<Market[]> {
  await sleep(200);
  return MARKETS.map((m) => ({ ...m }));
}

export async function getMarket(id: string): Promise<Market | null> {
  await sleep(120);
  const m = MARKETS.find((x) => x.id === id);
  return m ? { ...m } : null;
}

export async function getOrderbook(id: string): Promise<Orderbook> {
  await sleep(100);
  const m = MARKETS.find((x) => x.id === id);
  const mid = m?.probability ?? 0.5;
  const bids: OrderbookLevel[] = Array.from({ length: 6 }, (_, i) => ({
    price: Math.max(0.01, mid - 0.01 * (i + 1)),
    size: Math.round(800 + Math.random() * 3200),
  }));
  const asks: OrderbookLevel[] = Array.from({ length: 6 }, (_, i) => ({
    price: Math.min(0.99, mid + 0.01 * (i + 1)),
    size: Math.round(800 + Math.random() * 3200),
  }));
  return { marketId: id, bids, asks };
}

let orderSeq = 1;
export async function placeLimitOrder(
  input: Omit<LimitOrder, "id" | "placedAt" | "status">,
): Promise<LimitOrder> {
  await sleep(180);
  return {
    id: `o_${orderSeq++}`,
    placedAt: Date.now(),
    status: "open",
    ...input,
  };
}

export async function cancelOrder(_id: string): Promise<void> {
  await sleep(120);
}
