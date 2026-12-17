/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#ffffff',
        'surface-soft': '#f6f7f5',
        'surface-subtle': '#eceeed',
        olive: {
          DEFAULT: '#2d3f18',
          hover: '#233212',
          soft: '#eef3e8',
          border: '#c9d7ba',
        },
        ink: {
          DEFAULT: '#141814',
          body: '#3f453f',
          muted: '#646a63',
          light: '#8d938b',
        },
        hairline: '#e4e6e2',
        'border-strong': '#c8ccc5',
        primary: {
          DEFAULT: '#141814',
          active: '#0b0e0b',
          hover: '#252b25',
        },
        brand: {
          DEFAULT: '#2d3f18',
          hover: '#233212',
          active: '#1a260d',
          soft: '#eef3e8',
          border: '#c9d7ba',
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
        card: '0 1px 2px rgba(20, 24, 20, 0.04)',
        'card-hover': '0 6px 18px rgba(20, 24, 20, 0.07)',
        dropdown: '0 12px 28px rgba(20, 24, 20, 0.10)',
      },
    },
  },
  plugins: [],
};
