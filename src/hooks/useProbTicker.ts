import { useEffect, useRef, useState } from "react";

export interface ProbPoint {
  t: number;
  p: number;
}

interface UseProbTickerResult {
  prob: number;
  history: ProbPoint[];
}

interface UseProbTickerOptions {
  initial: number;
  tickMs?: number;
  vol?: number;
  maxHistory?: number;
}

/**
 * Simulated probability feed. Random walk clamped to (0.02, 0.98).
 * Replace with real Polymarket orderbook mid feed later.
 */
export function useProbTicker({
  initial,
  tickMs = 200,
  vol = 0.004,
  maxHistory = 240,
}: UseProbTickerOptions): UseProbTickerResult {
  const [prob, setProb] = useState<number>(initial);
  const [history, setHistory] = useState<ProbPoint[]>(() => [
    { t: Date.now(), p: initial },
  ]);
  const probRef = useRef<number>(initial);

  useEffect(() => {
    const iv = window.setInterval(() => {
      const r = (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      const next = Math.max(0.02, Math.min(0.98, probRef.current + r * vol));
      probRef.current = next;
      setProb(next);
      setHistory((h) => {
        const append: ProbPoint = { t: Date.now(), p: next };
        return h.length >= maxHistory ? [...h.slice(1), append] : [...h, append];
      });
    }, tickMs);
    return () => window.clearInterval(iv);
  }, [tickMs, vol, maxHistory]);

  return { prob, history };
}
