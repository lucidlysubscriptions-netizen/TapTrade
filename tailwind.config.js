/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#0a0612",
          soft: "#120a1f",
          card: "#1a1030",
          cardHi: "#241640",
        },
        neon: {
          violet: "#a855f7",
          violet2: "#7c3aed",
          lime: "#c6ff3d",
          lime2: "#a3e635",
        },
        ink: {
          DEFAULT: "#f5f3ff",
          dim: "#a59bc0",
          mute: "#6b5b8a",
        },
        up: "#22ff88",
        down: "#ff3b6b",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 40px -10px rgba(168,85,247,0.55)",
        glowLime: "0 0 40px -10px rgba(198,255,61,0.45)",
      },
      borderRadius: { "3xl": "1.5rem", "4xl": "2rem" },
    },
  },
  plugins: [],
};
