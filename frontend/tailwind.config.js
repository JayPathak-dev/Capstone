/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        theme: {
          bg: 'var(--background)',
          surface: 'var(--surface)',
          sidebar: 'var(--sidebar)',
          sidebarActive: 'var(--sidebar-active)',
          sidebarHover: 'var(--sidebar-hover)',
          primary: 'var(--primary)',
          primaryHover: 'var(--primary-hover)',
          secondary: 'var(--secondary)',
          sage: 'var(--sage)',
          accent: 'var(--accent)',
          fg: 'var(--foreground)',
          muted: 'var(--muted)',
          border: 'var(--border)',
        },
        risk: {
          low: '#236348',
          moderate: '#D97706',
          high: '#C2621A',
          critical: '#B91C1C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(32, 53, 43, 0.05)',
        elevated: '0 4px 12px -2px rgba(32, 53, 43, 0.08)',
      },
    },
  },
  plugins: [],
};
