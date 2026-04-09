import { useStore } from "@/store/useStore";
import { shortAddr } from "@/lib/format";

export function Profile() {
  const connected = useStore((s) => s.demoConnected);
  const address = useStore((s) => s.demoAddress);
  const disconnect = useStore((s) => s.disconnectDemo);

  return (
    <div className="flex flex-col gap-4 pt-4 pb-6">
      <header>
        <div className="text-[11px] uppercase tracking-wider text-ink-mute">
          Account
        </div>
        <h1 className="font-display text-2xl">Profile</h1>
      </header>

      <div className="card flex items-center gap-3">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-neon-violet to-neon-lime" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">
            {connected ? shortAddr(address) : "Not connected"}
          </div>
          <div className="text-xs text-ink-mute">Demo · simulated</div>
        </div>
        {connected && (
          <button className="chip" onClick={disconnect}>
            Exit demo
          </button>
        )}
      </div>

      <section className="flex flex-col gap-2">
        {[
          { label: "Strategy presets", value: "3 saved" },
          { label: "Default market", value: "Crypto" },
          { label: "Haptics", value: "On" },
          { label: "Theme", value: "Dark · Neon" },
        ].map((r) => (
          <div key={r.label} className="card flex items-center justify-between">
            <div className="text-sm">{r.label}</div>
            <div className="text-xs text-ink-dim">{r.value}</div>
          </div>
        ))}
      </section>

      <p className="text-[11px] text-ink-mute text-center mt-4">
        Prototype build · v0.1
      </p>
    </div>
  );
}
