import { useStore } from "@/store/useStore";
import { pct, usd } from "@/lib/format";

export function Positions() {
  const orders = useStore((s) => s.orders);
  const bots = useStore((s) => Object.values(s.bots));
  const cancelOrder = useStore((s) => s.cancelOrder);

  const totalPnl = bots.reduce((sum, b) => sum + b.pnl, 0);

  return (
    <div className="flex flex-col gap-4 pt-4 pb-6">
      <header>
        <div className="text-[11px] uppercase tracking-wider text-ink-mute">
          Portfolio
        </div>
        <h1 className="font-display text-2xl">Positions</h1>
      </header>

      <div className="card">
        <div className="text-[11px] uppercase tracking-wider text-ink-mute">
          Total PnL (bots)
        </div>
        <div
          className={`font-display text-4xl ${
            totalPnl >= 0 ? "text-up" : "text-down"
          }`}
        >
          {usd(totalPnl)}
        </div>
      </div>

      <section>
        <div className="text-[11px] uppercase tracking-wider text-ink-mute mb-2">
          Active bots
        </div>
        {bots.length === 0 && (
          <div className="card text-ink-dim text-sm">No bots running.</div>
        )}
        <div className="flex flex-col gap-2">
          {bots.map((b) => (
            <div key={b.marketId} className="card flex items-center justify-between">
              <div>
                <div className="text-sm">{b.marketId}</div>
                <div className="text-xs text-ink-mute">
                  {b.running ? "Running" : "Stopped"} · {b.fills} fills
                </div>
              </div>
              <div
                className={`font-mono text-sm ${
                  b.pnl >= 0 ? "text-up" : "text-down"
                }`}
              >
                {usd(b.pnl)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="text-[11px] uppercase tracking-wider text-ink-mute mb-2">
          Open quotes
        </div>
        {orders.length === 0 && (
          <div className="card text-ink-dim text-sm">
            No open quotes. Tap the grid on a market to place one.
          </div>
        )}
        <div className="flex flex-col gap-2">
          {orders.map((o) => (
            <div key={o.id} className="card flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-sm">
                  {o.side.toUpperCase()} {o.outcome} · {pct(o.price, 0)}
                </div>
                <div className="text-xs text-ink-mute">
                  {o.size} shares · {o.status}
                </div>
              </div>
              {o.status === "open" && (
                <button
                  className="chip !text-down !border-down/30"
                  onClick={() => cancelOrder(o.id)}
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
