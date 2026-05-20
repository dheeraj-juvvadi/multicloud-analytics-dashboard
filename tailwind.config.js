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
          bg: '#FFFFFF',
          fg: '#000000',
          muted: '#F2F2F2',
          accent: '#FF3000',
          border: '#000000',
        }
      },
      fontFamily: {
        'inter': ['Inter', 'Helvetica Neue', 'Helvetica', 'Arial', 'sans-serif'],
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
