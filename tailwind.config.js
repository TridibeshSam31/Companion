/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{html,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#0b0c10',
          900: '#111319',
          850: '#161922',
          800: '#1c202b',
          700: '#272c3a',
        },
        amberwarm: {
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(249, 115, 22, 0.35)',
        card: '0 10px 30px -12px rgba(0, 0, 0, 0.55)',
      },
    },
  },
  plugins: [],
};
