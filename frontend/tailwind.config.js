/**
 * Design tokens.
 *
 * The `brand` (and legacy `primary`) scales are driven by CSS custom
 * properties so operators can re-brand the whole app from Settings:
 * `lib/theme.ts` computes a full 50–900 scale from the configured
 * primaryColor and writes `--brand-*` onto :root at runtime.
 */
const brandScale = (n) => `rgb(var(--brand-${n}) / <alpha-value>)`

const brand = {
  50: brandScale(50),
  100: brandScale(100),
  200: brandScale(200),
  300: brandScale(300),
  400: brandScale(400),
  500: brandScale(500),
  600: brandScale(600),
  700: brandScale(700),
  800: brandScale(800),
  900: brandScale(900),
}

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand,
        // `primary` is kept as an alias — older components use it.
        primary: brand,
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
