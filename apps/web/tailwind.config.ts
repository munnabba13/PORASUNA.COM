import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      screens: {
        xs: "420px",
      },
      fontFamily: {
        sans: [
          "var(--font-hind-siliguri)",
          '"Hind Siliguri"',
          '"Noto Sans Bengali"',
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
      },
      boxShadow: {
        "2xs": "0 1px 2px 0 rgb(0 0 0 / 0.04)",
        xs: "0 1px 2px 0 rgb(0 0 0 / 0.06)",
      },
      backdropBlur: {
        xs: "2px",
      },
      borderWidth: {
        3: "3px",
      },
      scale: {
        103: "1.03",
        108: "1.08",
      },
      spacing: {
        "4.5": "1.125rem",
        18: "4.5rem",
      },
      colors: {
        brand: {
          DEFAULT: "#0b836c",
          50: "#edf7f5",
          100: "#d2ede7",
          200: "#a9ddd2",
          300: "#76c6b7",
          400: "#44ab98",
          500: "#0b836c",
          600: "#086c59",
          700: "#075E59",
          800: "#07453b",
          900: "#083a32",
          950: "#03211c",
        },
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
    },
  },
  plugins: [],
};
export default config;
