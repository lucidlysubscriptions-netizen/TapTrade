import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { pct } from "@/lib/format";

export interface GridCellSelection {
  timeIndex: number; // column
  probIndex: number; // row (top = highest prob)
  price: number; // 0..1 (row's probability)
  expiresAt: number; // ms epoch
}

interface ProbTimeGridProps {
  currentProb: number;
  horizonHours: number;
  onTap: (sel: GridCellSelection) => void;
}

const COLS = 8;
const ROWS = 9;

export function ProbTimeGrid({ currentProb, horizonHours, onTap }: ProbTimeGridProps) {
  const [pulse, setPulse] = useState<string | null>(null);

  const probs = useMemo(
    () => Array.from({ length: ROWS }, (_, i) => 1 - i / (ROWS - 1)), // 1.0 → 0.0
    [],
  );
  const times = useMemo(
    () =>
      Array.from({ length: COLS }, (_, i) => {
        const frac = (i + 1) / COLS;
        return Math.round(horizonHours * frac);
      }),
    [horizonHours],
  );

  const currentRow = Math.round((1 - currentProb) * (ROWS - 1));
  const nowMs = Date.now();

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-3">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-ink-mute">
            Probability × Time
          </div>
          <div className="text-sm text-ink-dim">
            Tap a cell to place a limit quote at that price & time
          </div>
        </div>
        <div className="chip">Live</div>
      </div>

      <div className="flex">
        <div className="flex flex-col justify-between pr-2 py-1">
          {probs.map((p) => (
            <div
              key={p}
              className="text-[10px] font-mono text-ink-mute leading-none"
            >
              {pct(p, 0)}
            </div>
          ))}
        </div>

        <div className="flex-1">
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${ROWS}, 1fr)`,
            }}
          >
            {Array.from({ length: ROWS * COLS }, (_, idx) => {
              const row = Math.floor(idx / COLS);
              const col = idx % COLS;
              const price = probs[row];
              const dist = Math.abs(row - currentRow);
              const heat = Math.max(0, 1 - dist / 4);
              const key = `${row}-${col}`;
              const isPulse = pulse === key;
              return (
                <motion.button
                  key={key}
                  whileTap={{ scale: 0.86 }}
                  onClick={() => {
                    setPulse(key);
                    setTimeout(() => setPulse(null), 400);
                    onTap({
                      timeIndex: col,
                      probIndex: row,
                      price,
                      expiresAt:
                        nowMs + times[col] * 60 * 60 * 1000,
                    });
                  }}
                  className="aspect-square rounded-md border border-white/5 relative overflow-hidden"
                  style={{
                    background: `rgba(168,85,247,${0.08 + heat * 0.5})`,
                    boxShadow: isPulse
                      ? "0 0 24px rgba(198,255,61,0.8)"
                      : undefined,
                  }}
                  aria-label={`Place quote at ${pct(price)} in ${times[col]}h`}
                />
              );
            })}
          </div>

          <div className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}>
            {times.map((t, i) => (
              <div
                key={i}
                className="text-center text-[10px] font-mono text-ink-mute"
              >
                {t}h
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
