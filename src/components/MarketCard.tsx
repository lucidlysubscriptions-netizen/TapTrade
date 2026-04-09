import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import type { Market } from "@/services/mockPolymarket";
import { compact, pct, usd } from "@/lib/format";

interface MarketCardProps {
  market: Market;
}

export function MarketCard({ market }: MarketCardProps) {
  const up = market.change24h >= 0;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={{ scale: 0.98 }}
    >
      <Link
        to={`/market/${market.id}`}
        className="card block active:shadow-glow"
      >
        <div className="flex items-start gap-3">
          <img
            src={market.image}
            alt=""
            className="w-12 h-12 rounded-2xl border border-white/10 flex-none"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="chip">{market.category}</span>
              <span className="text-[11px] text-ink-mute">
                Vol {compact(market.volume24h)}
              </span>
            </div>
            <h3 className="text-[15px] font-semibold leading-snug line-clamp-2">
              {market.title}
            </h3>
          </div>
        </div>

        <div className="mt-4 flex items-end justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-ink-mute">
              YES
            </div>
            <div className="font-display text-3xl leading-none">
              {pct(market.probability, 0)}
            </div>
          </div>
          <div className="text-right">
            <div
              className={`text-sm font-semibold ${
                up ? "text-up" : "text-down"
              }`}
            >
              {up ? "▲" : "▼"} {pct(Math.abs(market.change24h), 1)}
            </div>
            <div className="text-[11px] text-ink-mute">
              Liq {usd(market.liquidity)}
            </div>
          </div>
        </div>

        <div className="mt-3 h-1.5 rounded-full bg-white/5 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-neon-violet to-neon-lime"
            style={{ width: `${market.probability * 100}%` }}
          />
        </div>
      </Link>
    </motion.div>
  );
}
