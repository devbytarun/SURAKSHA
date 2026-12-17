/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#f6f5f0',
        'surface-elevated': '#ffffff',
        'surface-soft': '#f0efe8',
        'surface-subtle': '#e7e8df',
        olive: {
          DEFAULT: '#1d3310',
          mid: '#284417',
          hover: '#14250a',
          soft: '#ebf1e3',
          border: '#b8cca3',
        },
        amber: {
          signal: '#c25e00',
          bright: '#d97706',
          soft: '#fef5e7',
          border: '#efc784',
        },
        ink: {
          DEFAULT: '#141812',
          body: '#363c34',
          muted: '#586056',
          light: '#7c8479',
        },
        hairline: '#dadcd2',
        'border-strong': '#bfc3b6',
        primary: {
          DEFAULT: '#141812',
          active: '#0b0e0b',
          hover: '#252b25',
        },
        brand: {
          DEFAULT: '#1d3310',
          hover: '#14250a',
          active: '#0f1c07',
          soft: '#ebf1e3',
          border: '#b8cca3',
        },
      },
      fontFamily: {
        brand: ['Plus Jakarta Sans', 'Inter Variable', 'Noto Sans Devanagari', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter Variable', 'Noto Sans Devanagari', 'sans-serif'],
        body: ['Plus Jakarta Sans', 'Inter Variable', 'Noto Sans Devanagari', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
        xl: '20px',
        '2xl': '24px',
        pill: '9999px',
      },
      boxShadow: {
        card: '0 2px 6px rgba(20, 24, 18, 0.045)',
        'card-hover': '0 10px 26px rgba(20, 24, 18, 0.085)',
        dropdown: '0 14px 32px rgba(20, 24, 18, 0.12)',
      },
    },
  },
  plugins: [],
};
