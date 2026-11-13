import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        primary: {
          DEFAULT: "#006A4E", // Bangladesh Bottle Green
          foreground: "#ffffff",
        },
        secondary: {
          DEFAULT: "#F42A41", // Bangladesh Red
          foreground: "#ffffff",
        },
      },
    },
  },
  plugins: [],
};

export default config;

