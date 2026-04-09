import { create } from "zustand";
import type { LimitOrder, Position } from "@/services/mockPolymarket";

export interface BotConfig {
  marketId: string;
  spread: number; // bps (e.g. 200 = 2%)
  sizePerQuote: number; // shares per quote
  maxInventory: number; // max shares held
  budget: number; // USD
  fairValueUp: number; // 0..1 threshold → auto sell
  fairValueDown: number; // 0..1 threshold → hold to resolution
  running: boolean;
  pnl: number;
  fills: number;
  startedAt?: number;
}

interface AppState {
  demoConnected: boolean;
  demoAddress: string;
  orders: LimitOrder[];
  positions: Position[];
  bots: Record<string, BotConfig>;
  connectDemo: () => void;
  disconnectDemo: () => void;
  addOrder: (o: LimitOrder) => void;
  cancelOrder: (id: string) => void;
  upsertBot: (cfg: BotConfig) => void;
  tickBots: () => void;
}

export const useStore = create<AppState>((set) => ({
  demoConnected: false,
  demoAddress: "0x1111111111111111111111111111111111111111",
  orders: [],
  positions: [],
  bots: {},
  connectDemo: () => set({ demoConnected: true }),
  disconnectDemo: () => set({ demoConnected: false }),
  addOrder: (o) => set((s) => ({ orders: [o, ...s.orders] })),
  cancelOrder: (id) =>
    set((s) => ({
      orders: s.orders.map((o) =>
        o.id === id ? { ...o, status: "cancelled" } : o,
      ),
    })),
  upsertBot: (cfg) =>
    set((s) => ({ bots: { ...s.bots, [cfg.marketId]: cfg } })),
  tickBots: () =>
    set((s) => {
      const next = { ...s.bots };
      for (const id of Object.keys(next)) {
        const b = next[id];
        if (!b.running) continue;
        // Fake MM simulation: small random fills earning the spread,
        // with occasional loss events. Replace with real engine later.
        const fillProb = 0.55;
        const won = Math.random() < fillProb;
        const edge = b.spread / 10_000; // bps → fraction
        const pnlDelta = won
          ? b.sizePerQuote * edge * (0.8 + Math.random() * 0.6)
          : -b.sizePerQuote * edge * (0.5 + Math.random() * 0.8);
        next[id] = {
          ...b,
          pnl: b.pnl + pnlDelta,
          fills: b.fills + (won ? 1 : 0),
        };
      }
      return { bots: next };
    }),
}));
