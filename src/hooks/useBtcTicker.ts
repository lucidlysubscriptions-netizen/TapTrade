import { useEffect, useRef, useState } from "react";

export interface BtcTick {
  t: number;
  p: number;
}

interface UseBtcTickerResult {
  price: number;
  history: BtcTick[];
  connected: boolean;
}

const MAX_HISTORY = 400;
const BINANCE_WS = "wss://stream.binance.com:9443/ws/btcusdt@trade";
const BINANCE_KLINES =
  "https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1s&limit=30";

/**
 * Real-time BTC/USDT price feed from Binance public trade stream.
 * Falls back silently if the connection fails — consumers should check
 * `connected` / `price > 0` before relying on the data.
 */
export function useBtcTicker(): UseBtcTickerResult {
  const [price, setPrice] = useState<number>(0);
  const [history, setHistory] = useState<BtcTick[]>([]);
  const [connected, setConnected] = useState<boolean>(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    // Seed with recent 1-second klines so the chart appears instantly.
    fetch(BINANCE_KLINES)
      .then((r) => r.json())
      .then((klines: unknown) => {
        if (closed || !Array.isArray(klines)) return;
        const seeded: BtcTick[] = [];
        for (const k of klines) {
          if (!Array.isArray(k)) continue;
          const t = Number(k[0]);
          const p = parseFloat(String(k[4]));
          if (Number.isFinite(t) && Number.isFinite(p)) {
            seeded.push({ t, p });
          }
        }
        if (seeded.length === 0) return;
        setHistory((curr) => (curr.length === 0 ? seeded : curr));
        setPrice((curr) => (curr === 0 ? seeded[seeded.length - 1].p : curr));
      })
      .catch(() => {
        // ignore seed failure; live stream will populate
      });

    const connect = () => {
      if (closed) return;
      try {
        const ws = new WebSocket(BINANCE_WS);
        wsRef.current = ws;

        ws.onopen = () => {
          if (closed) return;
          setConnected(true);
        };

        ws.onmessage = (evt) => {
          if (closed) return;
          try {
            const msg: unknown = JSON.parse(evt.data);
            if (
              typeof msg === "object" &&
              msg !== null &&
              "e" in msg &&
              (msg as { e: unknown }).e === "trade" &&
              "p" in msg
            ) {
              const p = parseFloat((msg as { p: string }).p);
              if (!Number.isFinite(p)) return;
              const tick: BtcTick = { t: Date.now(), p };
              setPrice(p);
              setHistory((h) => {
                const next = h.length >= MAX_HISTORY ? h.slice(1) : h.slice();
                next.push(tick);
                return next;
              });
            }
          } catch {
            // ignore malformed frames
          }
        };

        ws.onerror = () => {
          setConnected(false);
        };

        ws.onclose = () => {
          setConnected(false);
          if (!closed) {
            reconnectTimer = window.setTimeout(connect, 2000);
          }
        };
      } catch {
        setConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      }
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return { price, history, connected };
}
