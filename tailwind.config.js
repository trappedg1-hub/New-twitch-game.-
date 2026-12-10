/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        twitch: {
          bg: '#0e0e10',
          surface: '#18181b',
          elevated: '#1f1f23',
          hover: '#26262c',
          border: '#2f2f35',
          purple: '#9147ff',
          purpleHover: '#772ce8',
          purpleLight: '#bf94ff',
          red: '#eb0400',
          pink: '#ff388c',
          vip: '#ff2a7a',
          text: '#efeff1',
          muted: '#adadb8',
        }
      },
      fontFamily: {
        sans: ['Inter', 'Roobert', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      keyframes: {
        floatUp: {
          '0%': { opacity: '1', transform: 'translate(-50%, 0) scale(0.85)' },
          '20%': { opacity: '1', transform: 'translate(-50%, -18px) scale(1.12)' },
          '100%': { opacity: '0', transform: 'translate(-50%, -95px) scale(0.95)' },
        },
        breathe: {
          '0%, 100%': { transform: 'scale(1.01) translateY(0px)' },
          '50%': { transform: 'scale(1.024) translateY(-3px)' },
        },
        alertPop: {
          '0%': { opacity: '0', transform: 'translate(-50%, -24px) scale(0.88)' },
          '15%': { opacity: '1', transform: 'translate(-50%, 0px) scale(1.03)' },
          '85%': { opacity: '1', transform: 'translate(-50%, 0px) scale(1)' },
          '100%': { opacity: '0', transform: 'translate(-50%, -12px) scale(0.96)' },
        }
      },
      animation: {
        floatUp: 'floatUp 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        breathe: 'breathe 4.6s ease-in-out infinite',
        alertPop: 'alertPop 3.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      }
    },
  },
  plugins: [],
}
