/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#0B0F17",
        card: "#131926",
        "card-border": "#222D42",
        cyan: "#00D4FF",
        emerald: "#00E599",
        amber: "#FFB020",
        coral: "#FF4D6A",
      },
      fontFamily: {
        sans: ["Inter", "Segoe UI", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
