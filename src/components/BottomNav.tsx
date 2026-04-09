import { NavLink } from "react-router-dom";

const items = [
  { to: "/strategies", label: "Strategies", icon: "▦" },
  { to: "/positions", label: "Positions", icon: "◎" },
  { to: "/profile", label: "Profile", icon: "◉" },
];

export function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 px-4"
      style={{ paddingBottom: "calc(0.75rem + var(--sab))" }}
    >
      <div className="mx-auto max-w-xl glass rounded-3xl px-2 py-2 flex items-center justify-between shadow-glow">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center gap-0.5 rounded-2xl px-3 py-2 min-h-[52px] text-[11px] font-medium transition-all ${
                isActive
                  ? "bg-white/10 text-neon-lime"
                  : "text-ink-dim"
              }`
            }
          >
            <span className="text-lg leading-none">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
