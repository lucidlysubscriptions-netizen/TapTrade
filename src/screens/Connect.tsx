import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useStore } from "@/store/useStore";

export function Connect() {
  const connectDemo = useStore((s) => s.connectDemo);
  const navigate = useNavigate();

  const onEnter = () => {
    connectDemo();
    navigate("/markets", { replace: true });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-between px-6 py-8 safe-top">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full flex items-center justify-between"
      >
        <div className="font-display text-xl tracking-tight">
          lucidly<span className="text-neon-lime">.</span>
        </div>
        <span className="chip">demo</span>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
        className="w-full flex flex-col items-center text-center gap-5 my-10"
      >
        <div className="relative w-28 h-28">
          <div className="absolute inset-0 rounded-4xl bg-gradient-to-br from-neon-violet to-neon-lime blur-2xl opacity-50" />
          <div className="relative w-full h-full rounded-4xl glass grid place-items-center text-5xl">
            ◉
          </div>
        </div>
        <h1 className="font-display text-4xl leading-[1.05] max-w-sm">
          Tap. Quote. <span className="text-neon-lime">Earn.</span>
        </h1>
        <p className="text-ink-dim text-[15px] max-w-xs">
          Market-make prediction markets with a tap. Set a bot, or trade hands-on.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="w-full flex flex-col gap-3 safe-bot"
      >
        <button onClick={onEnter} className="btn-primary w-full text-base">
          Enter Demo
        </button>
        <p className="text-[11px] text-ink-mute text-center">
          Prototype · fully simulated. No real funds, no real wallet.
        </p>
      </motion.div>
    </div>
  );
}
