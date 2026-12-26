/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cyber: {
          950: "#050914",
          900: "#0b1224",
          800: "#111c36",
          cyan: "#22d3ee",
          gold: "#f59e0b",
          blue: "#3b82f6",
        },
      },
    },
  },
  plugins: [],
};
