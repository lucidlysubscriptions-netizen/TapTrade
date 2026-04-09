import { useEffect, useMemo, useRef, useState } from "react";
import type { ProbPoint } from "@/hooks/useProbTicker";

export type OrderStatus = "pending" | "filled" | "expired" | "cancelled";
export type OrderSide = "buy" | "sell";

export interface PendingOrder {
  id: string;
  row: number;
  placedAt: number;
  absTargetTime: number; // wall-clock ms the tapped cell occupies NOW_X
  shares: number;
  price: number;
  side: OrderSide;
  status: OrderStatus;
  resolvedAt?: number;
}

const FILL_ANIM_MS = 800;
const EXPIRE_ANIM_MS = 700;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -9 * t);
}
function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}
function easeInCubic(t: number): number {
  return t * t * t;
}
function easeOutBack(t: number): number {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeOutElastic(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const p = 0.35;
  return (
    Math.pow(2, -10 * t) * Math.sin(((t - p / 4) * (2 * Math.PI)) / p) + 1
  );
}
function hashSeed(id: string, i: number): number {
  let h = 0;
  for (let k = 0; k < id.length; k++) h = ((h * 31 + id.charCodeAt(k)) | 0) >>> 0;
  h = ((h * 131 + i * 97 + 1) | 0) >>> 0;
  return h;
}

interface TapGridProps {
  prob: number;
  history: ProbPoint[];
  pending: PendingOrder[];
  windowProb: [number, number];
  onTap: (row: number, price: number, absTargetTime: number) => void;
  onFill: (order: PendingOrder) => void;
  onExpire: (order: PendingOrder) => void;
}

const SECONDS_PER_COL = 5;
const GAP_COLS = 2; // empty buffer between NOW and first cell (= 10s)
const X_LABEL_BAND = 22; // reserved top strip for x-axis labels
const Y_LABEL_OFFSET = 4; // padding for y-label text

interface AdaptiveGeometry {
  PAST_COLS: number;
  FUTURE_COLS: number;
  ROWS: number;
}

function adaptiveGeometry(w: number, _h: number): AdaptiveGeometry {
  // Row count is locked so strategy-side code (bot, fill detection) can
  // snap prices to row centers without needing to read the grid's internal
  // geometry.
  const ROWS = 11;
  let PAST_COLS: number;
  let FUTURE_COLS: number;
  if (w < 480) {
    PAST_COLS = 3;
    FUTURE_COLS = 5;
  } else if (w < 900) {
    PAST_COLS = 4;
    FUTURE_COLS = 8;
  } else {
    PAST_COLS = 5;
    FUTURE_COLS = 12;
  }
  return { PAST_COLS, FUTURE_COLS, ROWS };
}

function rowToPrice(row: number, lo: number, hi: number, rows: number): number {
  const span = hi - lo;
  const step = span / rows;
  return hi - (row + 0.5) * step;
}

function priceToY(
  price: number,
  lo: number,
  hi: number,
  gridTop: number,
  gridH: number,
): number {
  const span = hi - lo;
  return gridTop + ((hi - price) / span) * gridH;
}

function cellFillProb(
  rowPrice: number,
  currentProb: number,
  colSecs: number,
): number {
  const edge = Math.abs(rowPrice - currentProb);
  const sigma = 0.008 * Math.sqrt(colSecs / SECONDS_PER_COL);
  const z = edge / Math.max(sigma, 1e-6);
  const p = Math.exp(-0.5 * z * z);
  return Math.max(0.02, Math.min(0.96, p));
}

export function TapGrid({
  prob,
  history,
  pending,
  windowProb,
  onTap,
  onFill,
  onExpire,
}: TapGridProps) {
  const [lo, hi] = windowProb;
  const [dims, setDims] = useState<{ w: number; h: number }>({ w: 400, h: 800 });
  const [tick, setTick] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setDims({
        w: Math.max(260, Math.round(rect.width)),
        h: Math.max(400, Math.round(rect.height)),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  useEffect(() => {
    const iv = window.setInterval(() => setTick((t) => t + 1), 30);
    return () => window.clearInterval(iv);
  }, []);

  const { PAST_COLS, FUTURE_COLS, ROWS } = useMemo(
    () => adaptiveGeometry(dims.w, dims.h),
    [dims.w, dims.h],
  );

  const VIEW_W = dims.w;
  const VIEW_H = dims.h;
  const GRID_TOP = X_LABEL_BAND;
  const GRID_H = VIEW_H - GRID_TOP;
  const TOTAL_COLS = PAST_COLS + GAP_COLS + FUTURE_COLS;
  const COL_W = VIEW_W / TOTAL_COLS;
  const ROW_H = GRID_H / ROWS;
  const NOW_X = PAST_COLS * COL_W;

  const now = Date.now();
  const currentY = priceToY(prob, lo, hi, GRID_TOP, GRID_H);

  const pathD = useMemo(() => {
    const spanMs = PAST_COLS * SECONDS_PER_COL * 1000;
    const pts: string[] = [];
    for (const pt of history) {
      if (now - pt.t > spanMs) continue;
      const secs = (now - pt.t) / 1000;
      const col = PAST_COLS - secs / SECONDS_PER_COL;
      const x = Math.max(0, Math.min(NOW_X, col * COL_W));
      const y = priceToY(pt.p, lo, hi, GRID_TOP, GRID_H);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    // Anchor the right edge to NOW using the current probability so the
    // line always scrolls in real time even when BTC trades are sparse.
    const yNow = priceToY(prob, lo, hi, GRID_TOP, GRID_H);
    pts.push(`${NOW_X.toFixed(1)},${yNow.toFixed(1)}`);
    if (pts.length < 2) return "";
    return `M${pts.join(" L")}`;
  }, [history, now, prob, lo, hi, NOW_X, COL_W, GRID_TOP, GRID_H, PAST_COLS]);

  // Fill / expire detection.
  //   Tapped cells drift through the conveyor, past NOW, and into the
  //   past-chart area. While they're in the past area we look up the
  //   historical probability at their absTargetTime — if the chart line
  //   physically crossed the cell's row band, it fills. Once the cell
  //   slides off the left edge of the screen, it expires.
  const prevTick = useRef<number>(tick);
  useEffect(() => {
    if (prevTick.current === tick) return;
    prevTick.current = tick;
    const nowTs = Date.now();
    const band = (hi - lo) / ROWS / 2;
    const EXPIRE_PAST_MS = GAP_COLS * SECONDS_PER_COL * 1000;
    for (const order of pending) {
      if (order.status !== "pending") continue;
      const relMs = order.absTargetTime - nowTs;
      // Not yet at the chart: still drifting through the future.
      if (relMs > 0) continue;
      // Cell has crossed NOW. Check whether the chart line's historical
      // value at the cell's target time lands inside the row band.
      const historicalProb = probAtTime(order.absTargetTime);
      if (historicalProb !== null &&
          Math.abs(historicalProb - order.price) <= band) {
        onFill(order);
        continue;
      }
      // Missed. Let the cell keep drifting through the past area. It only
      // expires (with animation) once it has moved beyond -10s (two cells
      // past NOW), matching the visible grid gap.
      if (-relMs >= EXPIRE_PAST_MS) {
        onExpire(order);
      }
    }
    // probAtTime is stable per render and we don't want it in deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, pending, history, prob, lo, hi, ROWS, NOW_X, COL_W, onFill, onExpire]);

  // Conveyor-belt cell generation. Cells are at wall-clock multiples of
  // COL_MS and drift leftward at real time. Tapped cells freeze at their
  // tap-time screen position (frozenX) and the conveyor continues past
  // them, so we render all conveyor cells here without filtering.
  const cells = useMemo(() => {
    const out: Array<{
      row: number;
      absTime: number;
      x: number;
      y: number;
      w: number;
      h: number;
      price: number;
      fillProb: number;
      side: OrderSide;
      opacity: number;
      tappable: boolean;
    }> = [];
    const COL_MS = SECONDS_PER_COL * 1000;
    const GAP_MS = GAP_COLS * COL_MS;
    const visibleMaxRelMs = (GAP_COLS + FUTURE_COLS) * COL_MS;
    // Cell at wall-clock absTime = N * COL_MS (Unix epoch alignment). Visible
    // N are those whose rel time is in (0, visibleMaxRelMs + COL_MS]. The
    // +COL_MS allows a cell to animate in from the right edge smoothly.
    const minN = Math.ceil((now + 1) / COL_MS);
    const maxN = Math.floor((now + visibleMaxRelMs + COL_MS) / COL_MS);
    for (let N = minN; N <= maxN; N++) {
      const absTime = N * COL_MS;
      const relMs = absTime - now;
      const relSecs = relMs / 1000;
      const x = NOW_X + (relMs / COL_MS) * COL_W;
      // Opacity fade: 1 when rel time >= GAP_MS, linear from (GAP_MS → 0) otherwise.
      const opacity =
        relMs >= GAP_MS ? 1 : Math.max(0, relMs / GAP_MS);
      // Cells inside the 10s gap are not tappable — only cells beyond the
      // gap boundary can be quoted.
      const tappable = relMs >= GAP_MS;
      for (let row = 0; row < ROWS; row++) {
        const price = rowToPrice(row, lo, hi, ROWS);
        out.push({
          row,
          absTime,
          x,
          y: GRID_TOP + row * ROW_H,
          w: COL_W,
          h: ROW_H,
          price,
          fillProb: cellFillProb(price, prob, Math.max(relSecs, 0.5)),
          side: price > prob ? "sell" : "buy",
          opacity,
          tappable,
        });
      }
    }
    return out;
  }, [
    prob,
    lo,
    hi,
    now,
    NOW_X,
    COL_W,
    ROW_H,
    GRID_TOP,
    ROWS,
    FUTURE_COLS,
  ]);

  // Pending orders drift with the conveyor and continue past NOW into the
  // past-chart area. They're fillable when the chart line physically crosses
  // them after NOW.
  const orderPos = (o: PendingOrder) => {
    const COL_MS = SECONDS_PER_COL * 1000;
    const relMs = o.absTargetTime - Date.now();
    const x = NOW_X + (relMs / COL_MS) * COL_W;
    const priceY = priceToY(o.price, lo, hi, GRID_TOP, GRID_H);
    // Fade as they slide off the left edge.
    let opacity = 1;
    if (x < COL_W) opacity = Math.max(0, x / COL_W);
    return {
      x,
      y: priceY - ROW_H / 2,
      w: COL_W,
      h: ROW_H,
      opacity,
    };
  };

  // Linear-interpolated lookup of the probability line at a given past time.
  // Used to check whether the chart has crossed a pending order's row.
  const probAtTime = (t: number): number | null => {
    if (history.length === 0) return null;
    if (t <= history[0].t) return history[0].p;
    if (t >= history[history.length - 1].t)
      return history[history.length - 1].p;
    for (let i = 1; i < history.length; i++) {
      const curr = history[i];
      if (curr.t >= t) {
        const prev = history[i - 1];
        const span = curr.t - prev.t || 1;
        const frac = (t - prev.t) / span;
        return prev.p + (curr.p - prev.p) * frac;
      }
    }
    return history[history.length - 1].p;
  };

  const cellFontMain = Math.max(7, Math.min(12, COL_W * 0.18));
  const cellFontSub = Math.max(6, Math.min(10, COL_W * 0.14));
  const yLabelFont = Math.max(9, Math.min(13, ROW_H * 0.28));
  const xLabelFont = 10;

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full"
      style={{ touchAction: "manipulation" }}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        width={VIEW_W}
        height={VIEW_H}
        preserveAspectRatio="none"
        className="w-full h-full block select-none"
      >
        <defs>
          <linearGradient id="lineGlow" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a855f7" stopOpacity="0.2" />
            <stop offset="0.6" stopColor="#c6ff3d" stopOpacity="0.9" />
            <stop offset="1" stopColor="#c6ff3d" stopOpacity="1" />
          </linearGradient>
          <radialGradient id="bgGrad" cx="50%" cy="40%" r="80%">
            <stop offset="0" stopColor="#140a24" />
            <stop offset="1" stopColor="#0a0612" />
          </radialGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="softGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        {/* Background */}
        <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#bgGrad)" />

        {/* Grid lines - horizontal */}
        {Array.from({ length: ROWS + 1 }).map((_, i) => (
          <line
            key={`hl-${i}`}
            x1="0"
            y1={GRID_TOP + i * ROW_H}
            x2={VIEW_W}
            y2={GRID_TOP + i * ROW_H}
            stroke="#1f1335"
            strokeWidth="0.6"
            strokeDasharray="2 4"
          />
        ))}
        {/* Grid lines - vertical */}
        {Array.from({ length: TOTAL_COLS + 1 }).map((_, i) => (
          <line
            key={`vl-${i}`}
            x1={i * COL_W}
            y1={GRID_TOP}
            x2={i * COL_W}
            y2={VIEW_H}
            stroke="#1f1335"
            strokeWidth="0.6"
            strokeDasharray="2 4"
          />
        ))}

        {/* X-axis labels overlaying top band */}
        {Array.from({ length: TOTAL_COLS + 1 }).map((_, i) => {
          const secs = (i - PAST_COLS) * SECONDS_PER_COL;
          const isNow = i === PAST_COLS;
          const label = isNow ? "NOW" : secs > 0 ? `+${secs}s` : `${secs}s`;
          return (
            <text
              key={`xl-${i}`}
              x={i * COL_W + 3}
              y={14}
              fontSize={xLabelFont}
              fontFamily="ui-monospace, monospace"
              fill={isNow ? "#c6ff3d" : "#6b5b8a"}
              fontWeight={isNow ? "700" : "400"}
            >
              {label}
            </text>
          );
        })}

        {/* Y-axis labels overlaying past area */}
        {Array.from({ length: ROWS }).map((_, i) => {
          const p = rowToPrice(i, lo, hi, ROWS);
          return (
            <text
              key={`yl-${i}`}
              x={Y_LABEL_OFFSET}
              y={GRID_TOP + i * ROW_H + ROW_H / 2 - 2}
              fontSize={yLabelFont}
              fontFamily="ui-monospace, monospace"
              fill="#6b5b8a"
            >
              ${p.toFixed(2)}
            </text>
          );
        })}

        {/* Past chart line (glow under + crisp line over) */}
        {pathD && (
          <>
            <path
              d={pathD}
              stroke="url(#lineGlow)"
              strokeWidth="6"
              fill="none"
              filter="url(#softGlow)"
              opacity="0.55"
            />
            <path
              d={pathD}
              stroke="url(#lineGlow)"
              strokeWidth="2.4"
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Dashed horizontal guide from NOW through the future at current prob */}
        <line
          x1={NOW_X}
          y1={currentY}
          x2={VIEW_W}
          y2={currentY}
          stroke="#a855f7"
          strokeWidth="0.9"
          strokeDasharray="1 6"
          opacity="0.45"
        />

        {/* NOW vertical line */}
        <line
          x1={NOW_X}
          y1={GRID_TOP}
          x2={NOW_X}
          y2={VIEW_H}
          stroke="#c6ff3d"
          strokeWidth="1.3"
          strokeDasharray="4 4"
          opacity="0.75"
        />

        {/* Current price marker */}
        <g>
          <circle
            cx={NOW_X}
            cy={currentY}
            r="5"
            fill="#c6ff3d"
            filter="url(#glow)"
          />
          <rect
            x={NOW_X - 58}
            y={currentY - 10}
            width="52"
            height="20"
            rx="10"
            fill="#0a0612"
            stroke="#c6ff3d"
            strokeWidth="1"
          />
          <text
            x={NOW_X - 32}
            y={currentY + 4}
            textAnchor="middle"
            fontSize="12"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
            fill="#c6ff3d"
          >
            ${prob.toFixed(2)}
          </text>
        </g>

        {/* Future cells — muted, square-cornered, drifting leftward */}
        {cells.map((c) => {
          if (c.opacity <= 0.02) return null;
          const sellTint = c.side === "sell";
          const base = sellTint ? "#8e4a5c" : "#4a8e6a";
          const subText = sellTint ? "#b87a88" : "#7ab89a";
          const alphaHex = Math.round(c.fillProb * 22 + 6)
            .toString(16)
            .padStart(2, "0");
          return (
            <g
              key={`c-${c.row}-${c.absTime}`}
              opacity={c.opacity}
            >
              <rect
                x={c.x}
                y={c.y}
                width={c.w}
                height={c.h}
                fill={`${base}${alphaHex}`}
                onClick={
                  c.tappable ? () => onTap(c.row, c.price, c.absTime) : undefined
                }
                style={{
                  cursor: c.tappable ? "pointer" : "default",
                  pointerEvents: c.tappable ? "auto" : "none",
                }}
              />
              <text
                x={c.x + c.w / 2}
                y={c.y + c.h / 2 - 1}
                textAnchor="middle"
                fontSize={cellFontMain}
                fontWeight="500"
                fill="#cfc7e0"
                fontFamily="ui-monospace, monospace"
                pointerEvents="none"
              >
                ${c.price.toFixed(2)}
              </text>
              <text
                x={c.x + c.w / 2}
                y={c.y + c.h / 2 + cellFontSub + 1}
                textAnchor="middle"
                fontSize={cellFontSub}
                fontWeight="500"
                fill={subText}
                fontFamily="ui-monospace, monospace"
                pointerEvents="none"
              >
                {Math.round(c.fillProb * 100)}%
              </text>
            </g>
          );
        })}

        {/* Pending / filled / expired orders */}
        {pending
          .filter((o) =>
            o.status === "pending" ||
            o.status === "filled" ||
            o.status === "expired",
          )
          .map((o) => {
            const { x, y, w, h } = orderPos(o);
            const cx = x + w / 2;
            const cy = y + h / 2;

            if (o.status === "pending") {
              const pendBase = o.side === "sell" ? "#c87a8a" : "#7ac894";
              const subText = o.side === "sell" ? "#e7a9b5" : "#a9e7c1";
              const pos = orderPos(o);
              const op = pos.opacity;
              if (op <= 0.02) return null;
              const relSecs = (o.absTargetTime - Date.now()) / 1000;
              const liveFillProb = cellFillProb(
                o.price,
                prob,
                Math.max(relSecs, 0.5),
              );
              return (
                <g key={o.id} opacity={op}>
                  {/* Highlight fill — brighter than a normal cell */}
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={pendBase}
                    opacity="0.24"
                  />
                  {/* Strong border */}
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill="none"
                    stroke={pendBase}
                    strokeWidth="1.8"
                  />
                  {/* Default cell content: price + fill% */}
                  <text
                    x={cx}
                    y={cy - 1}
                    textAnchor="middle"
                    fontSize={cellFontMain}
                    fontWeight="700"
                    fill="#f5f3ff"
                    fontFamily="ui-monospace, monospace"
                    pointerEvents="none"
                  >
                    ${o.price.toFixed(2)}
                  </text>
                  <text
                    x={cx}
                    y={cy + cellFontSub + 1}
                    textAnchor="middle"
                    fontSize={cellFontSub}
                    fontWeight="600"
                    fill={subText}
                    fontFamily="ui-monospace, monospace"
                    pointerEvents="none"
                  >
                    {Math.round(liveFillProb * 100)}%
                  </text>
                </g>
              );
            }

            if (o.status === "filled") {
              const resolvedAt = o.resolvedAt ?? Date.now();
              const elapsed = Date.now() - resolvedAt;
              const t = Math.max(0, Math.min(1, elapsed / FILL_ANIM_MS));
              const cellMax = Math.max(w, h);
              const edge = o.shares * o.price * 0.008;

              // ── Phase 1: Supernova flash (0 – 180ms) ──
              const flashT = Math.max(0, Math.min(1, elapsed / 180));
              const flashR = easeOutExpo(flashT) * cellMax * 0.95;
              const flashOpacity = Math.max(0, 1 - flashT);

              // ── Phase 2: Pulsing halo ──
              const haloR = cellMax * (0.5 + easeOutCubic(t) * 0.6);
              const haloOpacity = Math.sin(t * Math.PI) * 0.3;

              // ── Phase 3: Cell body — squash, stretch, elastic settle ──
              // Gives the cell tactile "weight". Phase timings:
              //   0 – 100ms : impact stretch (wide + short)
              //   100 – 240 : rebound (tall + narrow)
              //   240 – 560 : elastic settle back to 1,1
              //   560 – 800 : fade out
              const bodyT = Math.max(0, Math.min(1, elapsed / 600));
              let bodySX: number;
              let bodySY: number;
              let bodyLiftY: number;
              if (bodyT < 0.17) {
                const p = bodyT / 0.17;
                const e = easeOutCubic(p);
                bodySX = 1 + e * 0.45;
                bodySY = 1 - e * 0.32;
                bodyLiftY = e * -4;
              } else if (bodyT < 0.4) {
                const p = (bodyT - 0.17) / 0.23;
                const e = easeOutCubic(p);
                bodySX = 1.45 - e * 0.7;
                bodySY = 0.68 + e * 0.6;
                bodyLiftY = -4 - e * 6;
              } else if (bodyT < 0.75) {
                const p = (bodyT - 0.4) / 0.35;
                const e = easeOutElastic(p);
                bodySX = 0.75 + e * 0.25;
                bodySY = 1.28 - e * 0.28;
                bodyLiftY = -10 + easeOutCubic(p) * 6;
              } else {
                bodySX = 1;
                bodySY = 1;
                bodyLiftY = -4;
              }
              const bodyRotation =
                bodyT < 0.4
                  ? easeOutCubic(bodyT / 0.4) * 6
                  : 6 - easeOutCubic((bodyT - 0.4) / 0.6) * 6;
              const bodyOpacity =
                bodyT < 0.65 ? 1 : Math.max(0, 1 - (bodyT - 0.65) * 3);
              // Ghost trails: sample the body at 3 earlier points in the
              // animation so we get a motion blur trail.
              const trailSamples = [0.08, 0.16, 0.24];
              const trails = trailSamples.map((offset) => {
                const tt = Math.max(0, Math.min(1, (bodyT - offset) / 1));
                let sx: number;
                let sy: number;
                let ly: number;
                if (tt < 0.17) {
                  const p = tt / 0.17;
                  sx = 1 + easeOutCubic(p) * 0.45;
                  sy = 1 - easeOutCubic(p) * 0.32;
                  ly = easeOutCubic(p) * -4;
                } else if (tt < 0.4) {
                  const p = (tt - 0.17) / 0.23;
                  sx = 1.45 - easeOutCubic(p) * 0.7;
                  sy = 0.68 + easeOutCubic(p) * 0.6;
                  ly = -4 - easeOutCubic(p) * 6;
                } else if (tt < 0.75) {
                  const p = (tt - 0.4) / 0.35;
                  sx = 0.75 + easeOutElastic(p) * 0.25;
                  sy = 1.28 - easeOutElastic(p) * 0.28;
                  ly = -10 + easeOutCubic(p) * 6;
                } else {
                  sx = 1;
                  sy = 1;
                  ly = -4;
                }
                return { sx, sy, ly, opacity: bodyOpacity * (0.25 - offset) };
              });

              // ── Phase 4: Two staggered shockwave rings ──
              const rings = [0, 1].map((i) => {
                const start = i * 80;
                const dur = 480;
                const rt = Math.max(0, Math.min(1, (elapsed - start) / dur));
                return {
                  r: easeOutExpo(rt) * cellMax * (0.85 + i * 0.3),
                  opacity: Math.max(0, 1 - rt),
                  strokeWidth: 1.8 - i * 0.4,
                };
              });

              // ── Phase 5: 8 tiny rays (70 – 420ms) ──
              const rayT = Math.max(0, Math.min(1, (elapsed - 70) / 350));
              const rayInnerR = cellMax * 0.12 + easeOutCubic(rayT) * cellMax * 0.1;
              const rayOuterR =
                rayInnerR + 4 + easeOutExpo(rayT) * cellMax * 0.35;
              const rayOpacity = Math.max(0, 1 - rayT);
              const rays = Array.from({ length: 8 }, (_, i) => {
                const a = (i / 8) * Math.PI * 2;
                return {
                  x1: cx + Math.cos(a) * rayInnerR,
                  y1: cy + Math.sin(a) * rayInnerR,
                  x2: cx + Math.cos(a) * rayOuterR,
                  y2: cy + Math.sin(a) * rayOuterR,
                };
              });

              // ── Phase 6: 12 small particles with gravity ──
              const particles = Array.from({ length: 12 }, (_, i) => {
                const seed = hashSeed(o.id, i);
                const angle = ((seed % 10000) / 10000) * Math.PI * 2;
                const distance = 18 + ((seed >> 4) % 22);
                const delay = (seed >> 8) % 90;
                const dur = 480 + ((seed >> 12) % 180);
                const pt = Math.max(0, Math.min(1, (elapsed - delay) / dur));
                const eased = easeOutQuart(pt);
                const px = cx + Math.cos(angle) * eased * distance;
                const py =
                  cy +
                  Math.sin(angle) * eased * distance +
                  eased * eased * 8;
                const size = 1.1 + ((seed >> 16) % 20) / 14;
                const opacity = Math.max(0, 1 - pt);
                return { px, py, size, opacity };
              });

              // ── Phase 7: "+$X.XX" label — punchy spring pop then rise ──
              const labelT = Math.max(0, Math.min(1, (elapsed - 120) / 680));
              let labelScale: number;
              if (labelT < 0.22) {
                // Pop in with overshoot
                const p = labelT / 0.22;
                labelScale = easeOutBack(p) * 1.25;
              } else if (labelT < 0.4) {
                // Settle from 1.25 to 1.0 with elastic
                const p = (labelT - 0.22) / 0.18;
                labelScale = 1.25 - easeOutElastic(p) * 0.25;
              } else {
                labelScale = 1.0;
              }
              const labelY = cy - 2 - easeOutCubic(labelT) * 42;
              const labelOpacity =
                labelT < 0.08
                  ? labelT / 0.08
                  : labelT < 0.6
                    ? 1
                    : Math.max(0, 1 - (labelT - 0.6) / 0.4);
              const labelText = `+$${edge.toFixed(2)}`;

              return (
                <g key={o.id} pointerEvents="none">
                  {/* Phase 1: Supernova flash */}
                  {flashOpacity > 0 && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={flashR}
                      fill="#ffffff"
                      opacity={flashOpacity * 0.9}
                      filter="url(#softGlow)"
                    />
                  )}

                  {/* Phase 2: Halo */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={haloR}
                    fill="#c6ff3d"
                    opacity={haloOpacity * 0.35}
                    filter="url(#softGlow)"
                  />

                  {/* Phase 4: Shockwave rings */}
                  {rings.map((r, i) => (
                    <circle
                      key={`ring-${i}`}
                      cx={cx}
                      cy={cy}
                      r={r.r}
                      fill="none"
                      stroke="#c6ff3d"
                      strokeWidth={r.strokeWidth}
                      opacity={r.opacity * 0.85}
                    />
                  ))}

                  {/* Phase 5: Laser rays */}
                  {rayOpacity > 0 &&
                    rays.map((r, i) => (
                      <line
                        key={`ray-${i}`}
                        x1={r.x1}
                        y1={r.y1}
                        x2={r.x2}
                        y2={r.y2}
                        stroke="#c6ff3d"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        opacity={rayOpacity}
                      />
                    ))}

                  {/* Phase 6: Particles */}
                  {particles.map(
                    (p, i) =>
                      p.opacity > 0 && (
                        <circle
                          key={`p-${i}`}
                          cx={p.px}
                          cy={p.py}
                          r={p.size}
                          fill="#c6ff3d"
                          opacity={p.opacity}
                        />
                      ),
                  )}

                  {/* Phase 3a: Ghost trails (motion blur) */}
                  {trails.map(
                    (tr, i) =>
                      tr.opacity > 0 && (
                        <g
                          key={`trail-${i}`}
                          transform={`translate(${cx}, ${cy + tr.ly}) scale(${tr.sx}, ${tr.sy})`}
                          opacity={tr.opacity}
                        >
                          <rect
                            x={-(w / 2) + 2}
                            y={-(h / 2) + 2}
                            width={w - 4}
                            height={h - 4}
                            fill="#c6ff3d"
                          />
                        </g>
                      ),
                  )}

                  {/* Phase 3b: Exploding cell body with squash & stretch */}
                  {bodyOpacity > 0 && (
                    <g
                      transform={`translate(${cx}, ${cy + bodyLiftY}) rotate(${bodyRotation}) scale(${bodySX}, ${bodySY})`}
                      opacity={bodyOpacity}
                    >
                      <rect
                        x={-(w / 2) + 2}
                        y={-(h / 2) + 2}
                        width={w - 4}
                        height={h - 4}
                        fill="#c6ff3d"
                        filter="url(#glow)"
                      />
                      <rect
                        x={-(w / 2) + 2}
                        y={-(h / 2) + 2}
                        width={w - 4}
                        height={h - 4}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="1.4"
                        opacity="0.9"
                      />
                    </g>
                  )}

                  {/* Phase 7: Rising value label */}
                  {labelOpacity > 0 && (
                    <g
                      transform={`translate(${cx}, ${labelY}) scale(${labelScale})`}
                      opacity={labelOpacity}
                    >
                      <text
                        x="0"
                        y="0"
                        textAnchor="middle"
                        fontSize={cellFontMain * 0.95}
                        fontWeight="800"
                        fill="#c6ff3d"
                        fontFamily="ui-monospace, monospace"
                        stroke="#0a0612"
                        strokeWidth="0.4"
                      >
                        {labelText}
                      </text>
                    </g>
                  )}
                </g>
              );
            }

            // expired — minimal, fades to grey, softly shrinks out
            const resolvedAt = o.resolvedAt ?? Date.now();
            const elapsed = Date.now() - resolvedAt;
            const t = Math.max(0, Math.min(1, elapsed / EXPIRE_ANIM_MS));

            const scale = 1 - easeInCubic(t) * 0.35;
            const opacity = Math.max(0, 1 - easeOutCubic(t));

            return (
              <g
                key={o.id}
                pointerEvents="none"
                transform={`translate(${cx}, ${cy}) scale(${scale})`}
                opacity={opacity}
              >
                <rect
                  x={-(w / 2) + 2}
                  y={-(h / 2) + 2}
                  width={w - 4}
                  height={h - 4}
                  fill="#3a2f4d"
                />
                <rect
                  x={-(w / 2) + 2}
                  y={-(h / 2) + 2}
                  width={w - 4}
                  height={h - 4}
                  fill="none"
                  stroke="#6b5b8a"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={-(w * 0.22)}
                  y1="0"
                  x2={w * 0.22}
                  y2="0"
                  stroke="#6b5b8a"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
      </svg>
    </div>
  );
}
