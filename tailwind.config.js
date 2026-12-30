/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        orange: {
          DEFAULT: 'var(--color-orange)',
          btn: 'var(--color-orange-btn)',
          'btn-hover': 'var(--color-orange-btn-hover)',
          soft: 'var(--color-orange-soft)',
          border: 'var(--color-border-warm)',
          50: '#FFF8F3',
          100: '#FFE7D1',
          200: '#FFD9B8',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',
          600: '#EA580C',
          700: '#B93A06',
          800: '#9E2F04',
          900: '#8F2A03',
        },
        yellow: {
          DEFAULT: 'var(--status-warning)',
          soft: 'var(--status-warning-bg)',
        },
        ink: {
          DEFAULT: 'var(--theme-ink)',
          dark: '#0B1220',
          light: '#1F2937',
        },
        navy: {
          DEFAULT: 'var(--theme-ink)',
        },
        teal: {
          DEFAULT: 'var(--status-info)',
          soft: 'var(--status-info-bg)',
        },
        green: {
          DEFAULT: 'var(--status-success)',
          soft: 'var(--status-success-bg)',
        },
        red: {
          DEFAULT: 'var(--status-error)',
          soft: 'var(--status-error-bg)',
        },
        cream: 'var(--theme-card)',
        peach: 'var(--theme-peach)',
        card: 'var(--theme-card)',
        bg: 'var(--theme-card)',
        surface: 'var(--theme-card)',
        slate: {
          text: 'var(--theme-ink)',
          muted: 'var(--theme-text-muted)',
        },
        block: {
          p: '#475569',
          t: '#0369A1',
          w: '#6D28D9',
          b: '#1D4ED8',
          x: '#B93A06',
          a: '#15803D',
        },
        segment: {
          s1: '#B93A06',
          s2: '#EA580C',
          s3: '#6D28D9',
          s4: '#CA8A04',
          s5: '#0369A1',
          s6: '#0F766E',
          s7: '#15803D',
          s8: '#DC2626',
          s9: '#1D4ED8',
          s10: '#475569',
        },
      },
      fontFamily: {
        sans: ['Nunito', 'Poppins', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Poppins', 'Nunito', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '20px',
        '3xl': '24px',
        card: '20px',
      },
      boxShadow: {
        warm: '0 12px 32px -14px rgba(185, 58, 6, 0.18)',
        card: '0 12px 32px -14px rgba(185, 58, 6, 0.16), 0 2px 8px -2px rgba(185, 58, 6, 0.06)',
        float: '0 14px 36px -10px rgba(143, 42, 3, 0.42), 0 4px 12px -4px rgba(185, 58, 6, 0.24)',
      },
    },
  },
  plugins: [],
};
