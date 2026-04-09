import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { getStrategy, type Strategy } from "@/services/strategies";
import { useBtcTicker } from "@/hooks/useBtcTicker";
import type { ProbPoint } from "@/hooks/useProbTicker";
import {
  TapGrid,
  type OrderSide,
  type PendingOrder,
} from "@/components/TapGrid";
import { useToast } from "@/components/Toast";
import { compact, pct, usd } from "@/lib/format";

// Sensitivity of the derived YES probability to real BTC moves.
// 1% BTC move → (GAIN * 0.01) prob change. 150 → 1.5 prob / 1% move.
// High gain keeps the chart visibly dynamic against low-vol BTC spot.
const BTC_PROB_GAIN = 150;

function deriveProb(btcPrice: number, btcRef: number, base: number): number {
  if (btcRef <= 0) return base;
  const delta = (btcPrice - btcRef) / btcRef;
  return Math.max(0.01, Math.min(0.99, base + delta * BTC_PROB_GAIN));
}

type Mode = "tap" | "bot";

interface BotConfig {
  spread: number; // bps
  sizePerQuote: number;
  maxInventory: number;
  budget: number;
  durationSec: number;
}

const DEFAULT_BOT: BotConfig = {
  spread: 200,
  sizePerQuote: 100,
  maxInventory: 2000,
  budget: 500,
  durationSec: 600,
};

const STAKE_CHIPS = [10, 100, 500, 1000] as const;

function formatDuration(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

const FOCAL_MARKETS = [
  { id: "btc-150k", title: "BTC > $150K by EOY 2026", short: "$150K", start: 0.42 },
  { id: "btc-200k", title: "BTC > $200K by EOY 2026", short: "$200K", start: 0.18 },
  { id: "btc-7d", title: "BTC above $94K in 7d", short: "$94K 7d", start: 0.56 },
  { id: "btc-dom", title: "BTC dominance < 50% 2026", short: "DOM<50", start: 0.23 },
] as const;

let orderSeq = 1;

interface BotSliderProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}

function BotSlider({
  label,
  min,
  max,
  step,
  value,
  display,
  onChange,
  disabled,
}: BotSliderProps) {
  return (
    <div className={disabled ? "opacity-50 pointer-events-none" : ""}>
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-[10px] uppercase tracking-wider text-ink-mute">
          {label}
        </div>
        <div className="font-mono text-xs text-neon-lime">{display}</div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-neon-violet h-1.5"
      />
    </div>
  );
}

export function StrategyDetail() {
  const { id = "btc-mm" } = useParams();
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [mode, setMode] = useState<Mode>("tap");
  const [focalIdx, setFocalIdx] = useState<number>(0);
  const [stake, setStake] = useState<number>(100);
  const [oneClick, setOneClick] = useState<boolean>(true);
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [stats, setStats] = useState<{ filled: number; expired: number; pnl: number }>({
    filled: 0,
    expired: 0,
    pnl: 0,
  });
  const [bot, setBot] = useState<BotConfig>(DEFAULT_BOT);
  const [botRunning, setBotRunning] = useState<boolean>(false);
  const [botRemaining, setBotRemaining] = useState<number>(DEFAULT_BOT.durationSec);
  const { toast } = useToast();

  useEffect(() => {
    getStrategy(id).then(setStrategy);
  }, [id]);

  const focal = FOCAL_MARKETS[focalIdx];
  const { price: btcPrice, history: btcHistory, connected } = useBtcTicker();
  const [btcRef, setBtcRef] = useState<number>(0);

  // Lock the reference price the first time we receive a BTC tick, and
  // re-lock whenever the focal market changes so each market's chart
  // starts centered on its stated prior.
  useEffect(() => {
    if (btcPrice > 0 && btcRef === 0) setBtcRef(btcPrice);
  }, [btcPrice, btcRef]);

  useEffect(() => {
    setBtcRef(btcPrice > 0 ? btcPrice : 0);
    setPending([]);
    const span = 0.12;
    setWindowProb([focal.start - span / 2, focal.start + span / 2]);
    // btcPrice intentionally omitted — we only want to re-lock on focal change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focal]);

  const prob = deriveProb(btcPrice, btcRef, focal.start);

  const history = useMemo<ProbPoint[]>(() => {
    if (btcRef <= 0) return [];
    return btcHistory.map((h) => ({
      t: h.t,
      p: deriveProb(h.p, btcRef, focal.start),
    }));
  }, [btcHistory, btcRef, focal.start]);

  const [windowProb, setWindowProb] = useState<[number, number]>(() => {
    const span = 0.12;
    return [focal.start - span / 2, focal.start + span / 2];
  });

  // Auto-shift window to keep the probability line inside the visible grid.
  // If prob enters the top/bottom 15% buffer of the window, nudge the
  // window in that direction just enough to push prob back into the safe zone.
  useEffect(() => {
    setWindowProb(([lo, hi]) => {
      const span = hi - lo;
      const buffer = span * 0.15;
      if (prob > hi - buffer) {
        const shift = prob - (hi - buffer);
        return [
          Math.max(0.005, lo + shift),
          Math.min(0.995, hi + shift),
        ];
      }
      if (prob < lo + buffer) {
        const shift = lo + buffer - prob;
        return [
          Math.max(0.005, lo - shift),
          Math.min(0.995, hi - shift),
        ];
      }
      return [lo, hi];
    });
  }, [prob]);

  const onTap = useCallback(
    (row: number, price: number, absTargetTime: number) => {
      const side: OrderSide = price > prob ? "sell" : "buy";
      const order: PendingOrder = {
        id: `o_${orderSeq++}`,
        row,
        placedAt: Date.now(),
        absTargetTime,
        shares: stake,
        price,
        side,
        status: "pending",
      };
      setPending((p) => [...p, order]);
      if (!oneClick) {
        toast({
          title: "Quote placed",
          body: `${stake} sh ${side.toUpperCase()} @ ${pct(price, 0)}`,
        });
      }
    },
    [prob, stake, oneClick, toast],
  );

  const FILL_ANIM_MS = 800;
  const EXPIRE_ANIM_MS = 700;

  const onFill = useCallback(
    (order: PendingOrder) => {
      const resolvedAt = Date.now();
      setPending((list) =>
        list.map((o) =>
          o.id === order.id ? { ...o, status: "filled", resolvedAt } : o,
        ),
      );
      const notional = order.shares * order.price;
      const edge = notional * 0.008;
      setStats((s) => ({ ...s, filled: s.filled + 1, pnl: s.pnl + edge }));
      toast({
        title: "Filled",
        body: `${order.shares} sh ${order.side.toUpperCase()} @ ${pct(order.price, 0)} · +${usd(edge)}`,
      });
      window.setTimeout(() => {
        setPending((list) => list.filter((o) => o.id !== order.id));
      }, FILL_ANIM_MS);
    },
    [toast],
  );

  const onExpire = useCallback((order: PendingOrder) => {
    const resolvedAt = Date.now();
    setPending((list) =>
      list.map((o) =>
        o.id === order.id ? { ...o, status: "expired", resolvedAt } : o,
      ),
    );
    setStats((s) => ({ ...s, expired: s.expired + 1 }));
    window.setTimeout(() => {
      setPending((list) => list.filter((o) => o.id !== order.id));
    }, EXPIRE_ANIM_MS);
  }, []);

  const cancelAll = () => {
    setPending((list) =>
      list.map((o) => (o.status === "pending" ? { ...o, status: "cancelled" } : o)),
    );
  };

  const startBot = useCallback(() => {
    setBotRemaining(bot.durationSec);
    setBotRunning(true);
    toast({ title: "Bot started", body: `Running for ${formatDuration(bot.durationSec)}` });
  }, [bot.durationSec, toast]);

  const stopBot = useCallback(() => {
    setBotRunning(false);
    toast({ title: "Bot stopped", body: "Kill switch engaged" });
  }, [toast]);

  // Bot timer countdown
  useEffect(() => {
    if (!botRunning) return;
    const iv = window.setInterval(() => {
      setBotRemaining((r) => {
        if (r <= 1) {
          setBotRunning(false);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [botRunning]);

  // Bot auto-tap: maintain a full bid/ask ladder across every future slot
  // in the tappable zone. Each tick fills any slot that doesn't already
  // have a bot quote at the current spread.
  useEffect(() => {
    if (!botRunning) return;
    const ROWS = 11;
    const SECONDS_PER_COL = 5;
    const GAP_COLS = 2;
    const FUTURE_COLS = 8; // ladder length (covers all mobile+tablet widths)
    const COL_MS = SECONDS_PER_COL * 1000;

    const tick = () => {
      const [lo, hi] = windowProb;
      const rowStep = (hi - lo) / ROWS;
      const halfSpread = (bot.spread / 10_000) * 0.5;

      // Snap a raw price to its nearest row center so quotes always land
      // on actual grid cells.
      const snap = (rawPrice: number): { price: number; row: number } => {
        const rawRow = (hi - rawPrice) / rowStep - 0.5;
        const row = Math.max(0, Math.min(ROWS - 1, Math.round(rawRow)));
        const price = hi - (row + 0.5) * rowStep;
        return { price, row };
      };

      const bid = snap(prob - halfSpread);
      const ask = snap(prob + halfSpread);

      // First tappable slot is at rel time >= GAP_COLS * COL_MS. Align to
      // the next wall-clock cell boundary.
      const now = Date.now();
      const minSlotN = Math.ceil((now + GAP_COLS * COL_MS + 50) / COL_MS);

      setPending((prev) => {
        const existingBid = new Set<number>();
        const existingAsk = new Set<number>();
        for (const o of prev) {
          if (o.status !== "pending") continue;
          if (o.side === "buy") existingBid.add(o.absTargetTime);
          else existingAsk.add(o.absTargetTime);
        }
        const next = [...prev];
        const placedAt = Date.now();
        for (let i = 0; i < FUTURE_COLS; i++) {
          const absTargetTime = (minSlotN + i) * COL_MS;
          if (!existingBid.has(absTargetTime)) {
            next.push({
              id: `bot_${orderSeq++}`,
              row: bid.row,
              placedAt,
              absTargetTime,
              shares: bot.sizePerQuote,
              price: bid.price,
              side: "buy",
              status: "pending",
            });
          }
          if (bid.row !== ask.row && !existingAsk.has(absTargetTime)) {
            next.push({
              id: `bot_${orderSeq++}`,
              row: ask.row,
              placedAt,
              absTargetTime,
              shares: bot.sizePerQuote,
              price: ask.price,
              side: "sell",
              status: "pending",
            });
          }
        }
        return next;
      });
    };

    // Refill every second so new rightmost slots are quoted as soon as
    // wall-clock ticks cross a cell boundary.
    const iv = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(iv);
  }, [botRunning, bot.spread, bot.sizePerQuote, prob, windowProb]);

  // Reset timer display when duration changes while idle
  useEffect(() => {
    if (!botRunning) setBotRemaining(bot.durationSec);
  }, [bot.durationSec, botRunning]);

  const activeCount = pending.filter((o) => o.status === "pending").length;
  const remaining =
    (strategy?.budget ?? 500) - (strategy?.budgetUsed ?? 0) + stats.pnl;

  return (
    <div
      className="fixed inset-0 bg-bg overflow-hidden flex"
      style={{
        paddingTop: "var(--sat)",
        paddingBottom: "var(--sab)",
        paddingLeft: "var(--sal)",
        paddingRight: "var(--sar)",
      }}
    >
      {/* ─────────── DESKTOP SIDEBAR (md+) ─────────── */}
      <aside
        className="hidden md:flex md:flex-col md:w-[22%] md:min-w-[300px] md:max-w-[400px] border-r border-white/5 bg-bg-soft/40 backdrop-blur-xl overflow-y-auto"
      >
        {/* Header */}
        <div className="p-4 flex items-center gap-3 border-b border-white/5">
          <Link
            to="/strategies"
            className="w-10 h-10 rounded-full glass grid place-items-center text-lg flex-none"
          >
            ←
          </Link>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] uppercase tracking-wider text-ink-mute">
              Strategy
            </div>
            <div className="font-display text-base truncate">
              BTC MM Strategy
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[10px] font-semibold ${
              connected ? "text-neon-lime" : "text-ink-mute"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connected ? "bg-neon-lime animate-pulse" : "bg-ink-mute"
              }`}
            />
            {connected ? "Live" : "…"}
          </span>
        </div>

        {/* BTC spot */}
        <div className="p-4 border-b border-white/5">
          <div className="text-[10px] uppercase tracking-wider text-ink-mute leading-none">
            BTC / USDT
          </div>
          <div className="font-mono text-2xl leading-none mt-1 text-ink">
            {btcPrice > 0 ? `$${compact(btcPrice)}` : "—"}
          </div>
          <div className="text-[10px] text-ink-mute mt-1 font-mono">
            Binance spot · ref ${btcRef > 0 ? compact(btcRef) : "—"}
          </div>
        </div>

        {/* Current prob display */}
        <div className="p-4 border-b border-white/5">
          <div className="text-[10px] uppercase tracking-wider text-ink-mute mb-1">
            Implied probability
          </div>
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[9px] uppercase tracking-wider text-ink-mute">
                YES
              </div>
              <div className="font-display text-4xl leading-none text-neon-lime">
                {pct(prob, 1)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] uppercase tracking-wider text-ink-mute">
                NO
              </div>
              <div className="font-display text-2xl leading-none text-ink-dim">
                {pct(1 - prob, 1)}
              </div>
            </div>
          </div>
          <div className="mt-3 text-[11px] text-ink-mute font-mono">
            {focal.title}
          </div>
        </div>

        {/* Mode toggle (always visible, switches sidebar content) */}
        <div className="p-4 border-b border-white/5">
          <div className="glass rounded-2xl p-1 flex">
            {(["tap", "bot"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  mode === m ? "bg-white/10 text-neon-lime" : "text-ink-dim"
                }`}
              >
                {m === "tap" ? "Tap Trade" : "Bot Trade"}
              </button>
            ))}
          </div>
        </div>

        {mode === "tap" && (
          <>
            {/* Focal market selector */}
            <div className="p-4 border-b border-white/5">
              <div className="text-[10px] uppercase tracking-wider text-ink-mute mb-2">
                Focal market
              </div>
              <div className="flex flex-col gap-2">
                {FOCAL_MARKETS.map((m, i) => (
                  <button
                    key={m.id}
                    onClick={() => setFocalIdx(i)}
                    className={`glass rounded-2xl px-3 py-2.5 text-left transition-all ${
                      focalIdx === i
                        ? "!bg-neon-violet/20 !border-neon-violet/60 shadow-glow"
                        : "hover:bg-white/5"
                    }`}
                  >
                    <div className="text-sm font-semibold">{m.title}</div>
                    <div className="text-[10px] text-ink-mute font-mono">
                      start {pct(m.start, 0)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {mode === "bot" && (
          <div className="p-4 border-b border-white/5 flex flex-col gap-3">
            <div className="text-[10px] uppercase tracking-wider text-ink-mute">
              Bot strategy
            </div>

            {/* Timer + status */}
            <div className="glass rounded-2xl p-3">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[10px] uppercase tracking-wider text-ink-mute">
                  Timer
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                    botRunning ? "text-neon-lime" : "text-ink-mute"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      botRunning ? "bg-neon-lime animate-pulse" : "bg-ink-mute"
                    }`}
                  />
                  {botRunning ? "Running" : "Idle"}
                </span>
              </div>
              <div className="font-mono text-3xl leading-none tabular-nums text-ink">
                {formatDuration(botRemaining)}
              </div>
            </div>

            {/* Kill switch */}
            <button
              onClick={botRunning ? stopBot : startBot}
              className={`w-full py-4 rounded-2xl text-sm font-bold transition-all active:scale-[0.98] ${
                botRunning
                  ? "bg-down text-white shadow-[0_0_40px_-8px_rgba(255,59,107,0.6)]"
                  : "bg-neon-lime text-black shadow-glowLime"
              }`}
            >
              {botRunning ? "KILL SWITCH · STOP" : "START STRATEGY"}
            </button>

            {/* Sliders */}
            <BotSlider
              label="Spread"
              min={50}
              max={1000}
              step={10}
              value={bot.spread}
              display={`${(bot.spread / 100).toFixed(2)}%`}
              onChange={(v) => setBot({ ...bot, spread: v })}
              disabled={botRunning}
            />
            <BotSlider
              label="Shares per quote"
              min={10}
              max={1000}
              step={10}
              value={bot.sizePerQuote}
              display={`${bot.sizePerQuote}`}
              onChange={(v) => setBot({ ...bot, sizePerQuote: v })}
              disabled={botRunning}
            />
            <BotSlider
              label="Max inventory"
              min={100}
              max={10_000}
              step={100}
              value={bot.maxInventory}
              display={`${bot.maxInventory}`}
              onChange={(v) => setBot({ ...bot, maxInventory: v })}
              disabled={botRunning}
            />
            <BotSlider
              label="Strategy budget"
              min={50}
              max={5000}
              step={50}
              value={bot.budget}
              display={usd(bot.budget)}
              onChange={(v) => setBot({ ...bot, budget: v })}
              disabled={botRunning}
            />
            <BotSlider
              label="Run duration"
              min={60}
              max={28_800}
              step={60}
              value={bot.durationSec}
              display={formatDuration(bot.durationSec)}
              onChange={(v) => setBot({ ...bot, durationSec: v })}
              disabled={botRunning}
            />
          </div>
        )}

        {/* Session + budget */}
        <div className="p-4 border-b border-white/5 grid grid-cols-2 gap-2">
          <div className="glass rounded-2xl p-3">
            <div className="text-[9px] uppercase tracking-wider text-ink-mute leading-none">
              Session PnL
            </div>
            <div
              className={`font-mono text-lg leading-tight mt-1 ${
                stats.pnl >= 0 ? "text-up" : "text-down"
              }`}
            >
              {stats.pnl >= 0 ? "+" : ""}
              {usd(stats.pnl)}
            </div>
            <div className="text-[10px] font-mono text-ink-mute mt-1">
              <span className="text-up">{stats.filled}F</span>{" "}
              <span className="text-down">{stats.expired}X</span>{" "}
              <span className="text-neon-lime">{activeCount}O</span>
            </div>
          </div>
          <div className="glass rounded-2xl p-3">
            <div className="text-[9px] uppercase tracking-wider text-ink-mute leading-none">
              Budget
            </div>
            <div className="font-mono text-lg leading-tight mt-1 text-ink">
              {usd(remaining)}
            </div>
            <div className="text-[10px] font-mono text-ink-mute mt-1">
              of {usd(strategy?.budget ?? 500)}
            </div>
          </div>
        </div>

        {mode === "tap" && (
          <div className="p-4 border-b border-white/5">
            <div className="text-[10px] uppercase tracking-wider text-ink-mute mb-2">
              Stake per quote
            </div>
            <div className="glass rounded-2xl p-1 flex gap-1 mb-3">
              {STAKE_CHIPS.map((s) => (
                <button
                  key={s}
                  onClick={() => setStake(s)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold font-mono transition-all active:scale-95 ${
                    stake === s
                      ? "bg-neon-lime text-black shadow-glowLime"
                      : "text-ink-dim"
                  }`}
                >
                  {s}
                  <span className="text-[9px] opacity-70 ml-0.5">sh</span>
                </button>
              ))}
            </div>
            <label className="glass rounded-2xl px-3 py-2.5 flex items-center justify-between text-xs text-ink-dim cursor-pointer">
              <span>One-click quote</span>
              <input
                type="checkbox"
                checked={oneClick}
                onChange={(e) => setOneClick(e.target.checked)}
                className="accent-neon-lime w-4 h-4"
              />
            </label>
          </div>
        )}

        {/* Cancel all */}
        <div className="p-4 mt-auto">
          <button
            onClick={cancelAll}
            disabled={activeCount === 0}
            className="w-full btn-ghost text-sm disabled:opacity-30"
          >
            Cancel all ({activeCount})
          </button>
        </div>
      </aside>

      {/* ─────────── GRID AREA ─────────── */}
      <div className="relative flex-1">
        <TapGrid
          prob={prob}
          history={history}
          pending={pending}
          windowProb={windowProb}
          onTap={onTap}
          onFill={onFill}
          onExpire={onExpire}
        />

        {/* ── MOBILE HUD (< md) ── */}
        <div className="md:hidden">
          {/* Top-left: Back */}
          <Link
            to="/strategies"
            className="absolute top-2 left-2 w-11 h-11 rounded-full glass grid place-items-center text-xl shadow-glow z-10"
            aria-label="Back"
          >
            ←
          </Link>

          {/* Top-right: Budget pill */}
          <div className="absolute top-2 right-2 glass rounded-full px-3 py-2 shadow-glow z-10 text-right">
            <div className="text-[9px] uppercase tracking-wider text-ink-mute leading-none">
              Budget
            </div>
            <div className="font-mono text-xs leading-none mt-1 text-ink">
              {usd(remaining)}
            </div>
          </div>

          {/* Top-center: live */}
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10">
            <div className="glass rounded-full px-3 py-2 flex items-center gap-2 shadow-glow">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? "bg-neon-lime animate-pulse" : "bg-ink-mute"
                }`}
              />
              <span
                className={`text-[10px] uppercase tracking-wider font-semibold ${
                  connected ? "text-neon-lime" : "text-ink-mute"
                }`}
              >
                BTC
              </span>
              <span className="text-[10px] font-mono text-ink">
                ${btcPrice > 0 ? compact(btcPrice) : "—"}
              </span>
              <span className="text-[10px] font-mono text-ink-dim">·</span>
              <span className="text-[10px] font-mono text-ink">
                {pct(prob, 1)}
              </span>
            </div>
          </div>

          {/* Focal chips */}
          <div
            className="absolute left-2 right-2 z-10 flex gap-2 overflow-x-auto no-scrollbar"
            style={{ top: "60px" }}
          >
            {FOCAL_MARKETS.map((m, i) => (
              <button
                key={m.id}
                onClick={() => setFocalIdx(i)}
                className={`chip whitespace-nowrap flex-none backdrop-blur-xl ${
                  focalIdx === i
                    ? "!bg-neon-violet/30 !text-ink !border-neon-violet/70 shadow-glow"
                    : "!bg-bg-card/70"
                }`}
              >
                {m.short}
              </button>
            ))}
          </div>

          {/* Mid-right: Session PnL */}
          <div className="absolute right-2 top-24 glass rounded-2xl px-3 py-2 z-10 text-right">
            <div className="text-[9px] uppercase tracking-wider text-ink-mute leading-none">
              Session PnL
            </div>
            <div
              className={`font-mono text-sm leading-none mt-1 ${
                stats.pnl >= 0 ? "text-up" : "text-down"
              }`}
            >
              {stats.pnl >= 0 ? "+" : ""}
              {usd(stats.pnl)}
            </div>
            <div className="text-[9px] text-ink-mute font-mono mt-1">
              {stats.filled}F · {stats.expired}X
            </div>
          </div>

          {/* Bottom HUD */}
          <div
            className="absolute inset-x-0 bottom-0 p-2 z-10 flex flex-col gap-2"
            style={{ paddingBottom: "calc(0.5rem + var(--sab))" }}
          >
            {mode === "tap" && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="glass rounded-full px-3 py-1.5 text-[10px] font-mono text-ink-dim shadow-glow">
                    <span className="text-neon-lime font-bold">{activeCount}</span>{" "}
                    open
                  </div>
                  <button
                    onClick={cancelAll}
                    disabled={activeCount === 0}
                    className="glass rounded-full px-3 py-1.5 text-[10px] font-semibold text-down disabled:opacity-30 shadow-glow"
                  >
                    Cancel all
                  </button>
                </div>

                <motion.div
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="glass rounded-2xl p-1 flex gap-1 shadow-glow"
                >
                  {STAKE_CHIPS.map((s) => (
                    <button
                      key={s}
                      onClick={() => setStake(s)}
                      className={`flex-1 py-3 rounded-xl text-sm font-semibold font-mono transition-all active:scale-95 ${
                        stake === s
                          ? "bg-neon-lime text-black shadow-glowLime"
                          : "text-ink-dim"
                      }`}
                    >
                      {s}
                      <span className="text-[10px] opacity-70 ml-0.5">sh</span>
                    </button>
                  ))}
                </motion.div>
              </>
            )}

            {mode === "bot" && (
              <motion.div
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="glass rounded-2xl p-3 shadow-glow flex flex-col gap-2"
              >
                {/* Timer + kill switch row */}
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <div className="text-[9px] uppercase tracking-wider text-ink-mute leading-none">
                      Timer
                    </div>
                    <div className="font-mono text-2xl leading-none tabular-nums text-ink mt-1">
                      {formatDuration(botRemaining)}
                    </div>
                  </div>
                  <button
                    onClick={botRunning ? stopBot : startBot}
                    className={`px-5 py-3 rounded-xl text-sm font-bold transition-all active:scale-95 ${
                      botRunning
                        ? "bg-down text-white"
                        : "bg-neon-lime text-black shadow-glowLime"
                    }`}
                  >
                    {botRunning ? "STOP" : "START"}
                  </button>
                </div>

                {/* Compact sliders */}
                <BotSlider
                  label="Spread"
                  min={50}
                  max={1000}
                  step={10}
                  value={bot.spread}
                  display={`${(bot.spread / 100).toFixed(2)}%`}
                  onChange={(v) => setBot({ ...bot, spread: v })}
                  disabled={botRunning}
                />
                <BotSlider
                  label="Shares / quote"
                  min={10}
                  max={1000}
                  step={10}
                  value={bot.sizePerQuote}
                  display={`${bot.sizePerQuote}`}
                  onChange={(v) => setBot({ ...bot, sizePerQuote: v })}
                  disabled={botRunning}
                />
                <BotSlider
                  label="Max inventory"
                  min={100}
                  max={10_000}
                  step={100}
                  value={bot.maxInventory}
                  display={`${bot.maxInventory}`}
                  onChange={(v) => setBot({ ...bot, maxInventory: v })}
                  disabled={botRunning}
                />
                <BotSlider
                  label="Budget"
                  min={50}
                  max={5000}
                  step={50}
                  value={bot.budget}
                  display={usd(bot.budget)}
                  onChange={(v) => setBot({ ...bot, budget: v })}
                  disabled={botRunning}
                />
                <BotSlider
                  label="Duration"
                  min={60}
                  max={28_800}
                  step={60}
                  value={bot.durationSec}
                  display={formatDuration(bot.durationSec)}
                  onChange={(v) => setBot({ ...bot, durationSec: v })}
                  disabled={botRunning}
                />
              </motion.div>
            )}

            <div className="flex items-center gap-2">
              <div className="glass rounded-2xl p-1 flex flex-1">
                {(["tap", "bot"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${
                      mode === m ? "bg-white/10 text-neon-lime" : "text-ink-dim"
                    }`}
                  >
                    {m === "tap" ? "Tap" : "Bot"}
                  </button>
                ))}
              </div>
              {mode === "tap" && (
                <label className="glass rounded-2xl px-3 py-2.5 flex items-center gap-2 text-[11px] text-ink-dim">
                  <input
                    type="checkbox"
                    checked={oneClick}
                    onChange={(e) => setOneClick(e.target.checked)}
                    className="accent-neon-lime w-4 h-4"
                  />
                  1-tap
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Bot status indicator pill (only when bot is running) */}
        {mode === "bot" && botRunning && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 md:hidden">
            <div className="glass rounded-full px-4 py-2 flex items-center gap-2 shadow-glow">
              <span className="w-1.5 h-1.5 rounded-full bg-neon-lime animate-pulse" />
              <span className="text-[11px] uppercase tracking-wider text-neon-lime font-semibold">
                BOT · {formatDuration(botRemaining)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
