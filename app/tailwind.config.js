/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Satoshi', 'Inter', 'system-ui', 'sans-serif'], script: ['"Kaushan Script"', 'cursive'] },
      colors: {
        // Theme colours: set per school in Settings → Design Center (see src/lib/theme.js and index.css).
        brand: { DEFAULT: 'rgb(var(--c-brand) / <alpha-value>)', light: 'rgb(var(--c-brand-light) / <alpha-value>)', dark: 'rgb(var(--c-brand-dark) / <alpha-value>)',
          red: '#D0141E', gold: 'rgb(var(--c-accent) / <alpha-value>)', yellow: '#F5C518', navy: 'rgb(var(--c-navy) / <alpha-value>)' },
        kpi: { red: '#E53945', blue: '#2F80ED', green: '#27AE60', amber: '#F2A516', purple: '#7B3FE4' },
        page: '#F5F7FB',
        line: '#E6EAF2',
      },
      boxShadow: { card: '0 1px 2px rgba(16,24,40,.04), 0 2px 8px rgba(16,24,40,.06)' },
    },
  },
  plugins: [],
};
