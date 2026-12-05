/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F6F8',
        surface: '#FFFFFF',
        surfaceMuted: '#EEF0F4',
        obsidian: '#111318',
        obsidianSoft: '#1B1F27',
        lime: '#C8F352',
        limeSoft: '#E3FA9C',
        pastelLavender: '#EAE4FF',
        pastelSky: '#DFF2FF',
        pastelBlush: '#FDE7EF',
        pastelSand: '#FEF0D7',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
