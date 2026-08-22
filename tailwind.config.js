/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'swiss': {
          bg: '#F6EFE3',
          fg: '#100C08',
          muted: '#EFE4D2',
          accent: '#FF6B4A',
          brass: '#F4B860',
          border: '#100C08',
        }
      },
      fontFamily: {
        'sans': ['var(--font-mono)', 'IBM Plex Mono', 'ui-monospace', 'monospace'],
        'serif': ['var(--font-display)', 'Fraunces', 'Georgia', 'serif'],
      },
      borderRadius: {
        'none': '0px',
      },
      fontSize: {
        'display': ['clamp(3rem, 8vw, 10rem)', { lineHeight: '0.9', letterSpacing: '-0.04em' }],
        'hero': ['clamp(2.5rem, 6vw, 7rem)', { lineHeight: '0.95', letterSpacing: '-0.03em' }],
        'title': ['clamp(1.5rem, 3vw, 3rem)', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
      },
    },
  },
  plugins: [],
}
