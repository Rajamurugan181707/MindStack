/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#08090C',
          900: '#0C0E14',
          850: '#10131B',
          800: '#151924',
          700: '#1E2433',
          600: '#2A3144',
        },
        accent: {
          DEFAULT: '#6366F1',
          soft: '#818CF8',
          muted: 'rgba(99, 102, 241, 0.14)',
        },
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 8px 24px -12px rgba(0,0,0,0.65)',
        glow: '0 0 0 1px rgba(99,102,241,0.35), 0 8px 30px -10px rgba(99,102,241,0.35)',
      },
    },
  },
  plugins: [],
}
