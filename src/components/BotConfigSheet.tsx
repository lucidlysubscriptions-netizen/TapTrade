import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { BotConfig } from "@/store/useStore";
import { pct, usd } from "@/lib/format";

interface BotConfigSheetProps {
  open: boolean;
  onClose: () => void;
  initial: BotConfig;
  onStart: (cfg: BotConfig) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}

function SliderRow({ label, value, min, max, step, display, onChange }: SliderRowProps) {
  return (
    <div className="py-3">
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm text-ink-dim">{label}</div>
        <div className="font-mono text-sm text-neon-lime">{display}</div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-neon-violet h-2"
      />
    </div>
  );
}

export function BotConfigSheet({ open, onClose, initial, onStart }: BotConfigSheetProps) {
  const [cfg, setCfg] = useState<BotConfig>(initial);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
            className="fixed bottom-0 inset-x-0 z-50 glass rounded-t-4xl p-5 max-w-xl mx-auto"
            style={{ paddingBottom: "calc(1.25rem + var(--sab))" }}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4" />
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-semibold">Bot Strategy</h2>
              <span className="chip text-neon-lime border-neon-lime/30">
                Auto MM
              </span>
            </div>
            <p className="text-xs text-ink-mute mb-4">
              Set parameters. Bot will quote both sides within spread and respect inventory & budget caps.
            </p>

            <div className="divide-y divide-white/5">
              <SliderRow
                label="Spread"
                value={cfg.spread}
                min={50}
                max={1000}
                step={10}
                display={`${(cfg.spread / 100).toFixed(2)}%`}
                onChange={(v) => setCfg({ ...cfg, spread: v })}
              />
              <SliderRow
                label="Shares per quote"
                value={cfg.sizePerQuote}
                min={10}
                max={1000}
                step={10}
                display={`${cfg.sizePerQuote}`}
                onChange={(v) => setCfg({ ...cfg, sizePerQuote: v })}
              />
              <SliderRow
                label="Max inventory"
                value={cfg.maxInventory}
                min={100}
                max={10_000}
                step={100}
                display={`${cfg.maxInventory}`}
                onChange={(v) => setCfg({ ...cfg, maxInventory: v })}
              />
              <SliderRow
                label="Strategy budget"
                value={cfg.budget}
                min={50}
                max={5000}
                step={50}
                display={usd(cfg.budget)}
                onChange={(v) => setCfg({ ...cfg, budget: v })}
              />
              <SliderRow
                label="Fair-value auto-sell ≥"
                value={cfg.fairValueUp}
                min={0.5}
                max={0.99}
                step={0.01}
                display={pct(cfg.fairValueUp, 0)}
                onChange={(v) => setCfg({ ...cfg, fairValueUp: v })}
              />
              <SliderRow
                label="Hold-to-resolve ≤"
                value={cfg.fairValueDown}
                min={0.01}
                max={0.5}
                step={0.01}
                display={pct(cfg.fairValueDown, 0)}
                onChange={(v) => setCfg({ ...cfg, fairValueDown: v })}
              />
            </div>

            <div className="mt-5 flex gap-3">
              <button className="btn-ghost flex-1" onClick={onClose}>
                Cancel
              </button>
              <button
                className="btn-lime flex-1"
                onClick={() => {
                  onStart({ ...cfg, running: true, startedAt: Date.now() });
                  onClose();
                }}
              >
                Start Bot
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
