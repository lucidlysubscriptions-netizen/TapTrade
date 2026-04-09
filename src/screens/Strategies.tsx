import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  COMING_SOON,
  listStrategies,
  type Strategy,
} from "@/services/strategies";
import { compact, pct, usd } from "@/lib/format";

interface StatProps {
  label: string;
  value: string;
  accent?: "lime" | "up" | "down" | "default";
}

function Stat({ label, value, accent = "default" }: StatProps) {
  const color =
    accent === "lime"
      ? "text-neon-lime"
      : accent === "up"
        ? "text-up"
        : accent === "down"
          ? "text-down"
          : "text-ink";
  return (
    <div className="glass rounded-2xl p-3">
      <div className="text-[10px] uppercase tracking-wider text-ink-mute">
        {label}
      </div>
      <div className={`font-mono text-[15px] leading-tight mt-0.5 ${color}`}>
        {value}
      </div>
    </div>
  );
}

interface BtcHeroProps {
  strategy: Strategy;
}

function BtcHero({ strategy }: BtcHeroProps) {
  const up = strategy.pnlToday >= 0;
  const invPct = strategy.inventory / strategy.inventoryMax;
  const budPct = strategy.budgetUsed / strategy.budget;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Link
        to={`/strategy/${strategy.id}`}
        className="card block relative overflow-hidden active:scale-[0.99] transition-transform"
      >
        <div
          aria-hidden
          className="absolute -top-10 -right-10 w-56 h-56 rounded-full blur-3xl opacity-30 bg-gradient-to-br from-neon-violet to-neon-lime pointer-events-none"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="chip">{strategy.tag}</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-neon-lime">
                <span className="w-1.5 h-1.5 rounded-full bg-neon-lime animate-pulse" />
                Running
              </span>
            </div>
            <h2 className="font-display text-[22px] leading-tight">
              {strategy.name}
            </h2>
            <p className="text-xs text-ink-dim mt-0.5">{strategy.subtitle}</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-neon-violet/40 to-neon-lime/30 border border-white/10 grid place-items-center text-xl flex-none">
            ₿
          </div>
        </div>

        <div className="relative mt-4 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ink-mute">
              Today PnL
            </div>
            <div
              className={`font-display text-4xl leading-none ${
                up ? "text-up" : "text-down"
              }`}
            >
              {up ? "+" : ""}
              {usd(strategy.pnlToday)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-ink-mute">
              All-time
            </div>
            <div className="font-mono text-base text-ink">
              +{usd(strategy.pnlAllTime)}
            </div>
          </div>
        </div>

        <div className="relative mt-4 grid grid-cols-3 gap-2">
          <Stat label="Open" value={`${strategy.openQuotes}`} accent="lime" />
          <Stat label="Fills 24h" value={`${strategy.fills24h}`} />
          <Stat label="Markets" value={`${strategy.marketsCovered}`} />
        </div>

        <div className="relative mt-3 grid grid-cols-2 gap-2">
          <div className="glass rounded-2xl p-3">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-mute">
              <span>Inventory</span>
              <span className="text-ink-dim font-mono normal-case">
                {strategy.inventory}/{strategy.inventoryMax}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-white/5 overflow-hidden">
              <div
                className="h-full bg-neon-violet"
                style={{ width: `${invPct * 100}%` }}
              />
            </div>
          </div>
          <div className="glass rounded-2xl p-3">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-ink-mute">
              <span>Budget</span>
              <span className="text-ink-dim font-mono normal-case">
                {usd(strategy.budgetUsed)}/{usd(strategy.budget)}
              </span>
            </div>
            <div className="mt-2 h-1.5 rounded-full bg-white/5 overflow-hidden">
              <div
                className="h-full bg-neon-lime"
                style={{ width: `${budPct * 100}%` }}
              />
            </div>
          </div>
        </div>

        <div className="relative mt-3 flex items-center justify-between text-[11px] text-ink-mute">
          <div className="flex items-center gap-3">
            <span>BTC ${compact(strategy.underlyingPrice)}</span>
            <span>·</span>
            <span>Fair value {pct(strategy.fairValue, 0)}</span>
          </div>
          <span className="text-neon-lime font-semibold">Open →</span>
        </div>
      </Link>
    </motion.div>
  );
}

interface LockedCardProps {
  name: string;
  subtitle: string;
  tag: string;
  delay: number;
}

function LockedCard({ name, subtitle, tag, delay }: LockedCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="card relative overflow-hidden opacity-70"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="chip">{tag}</span>
            <span className="text-[10px] uppercase tracking-wider text-ink-mute">
              Coming soon
            </span>
          </div>
          <h3 className="font-display text-lg leading-tight">{name}</h3>
          <p className="text-xs text-ink-dim mt-0.5">{subtitle}</p>
        </div>
        <div className="w-10 h-10 rounded-2xl bg-white/5 border border-white/10 grid place-items-center text-base text-ink-mute flex-none">
          ◌
        </div>
      </div>
    </motion.div>
  );
}

export function Strategies() {
  const [strategies, setStrategies] = useState<Strategy[] | null>(null);

  useEffect(() => {
    listStrategies().then(setStrategies);
  }, []);

  const active = strategies?.[0];

  return (
    <div className="flex flex-col gap-4 pt-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-ink-mute">
            Strategies
          </div>
          <h1 className="font-display text-2xl">Your edge</h1>
        </div>
        <div className="w-10 h-10 rounded-full glass grid place-items-center text-lg">
          ◉
        </div>
      </header>

      {!strategies && (
        <div className="card h-56 animate-pulse bg-white/5" />
      )}

      {active && <BtcHero strategy={active} />}

      <div className="mt-1">
        <div className="text-[11px] uppercase tracking-wider text-ink-mute mb-2 px-1">
          In the pipeline
        </div>
        <div className="flex flex-col gap-2">
          {COMING_SOON.map((s, i) => (
            <LockedCard
              key={s.id}
              name={s.name}
              subtitle={s.subtitle}
              tag={s.tag}
              delay={0.05 * (i + 1)}
            />
          ))}
        </div>
      </div>

      <p className="text-[11px] text-ink-mute text-center mt-2">
        More strategies rolling out. Tap the BTC card to configure.
      </p>
    </div>
  );
}
