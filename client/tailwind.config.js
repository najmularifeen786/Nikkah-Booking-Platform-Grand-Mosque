/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        mosque: {
          emerald: '#064E3B',
          emeraldLight: '#047857',
          gold: '#B45309',
          goldSoft: '#FEF3C7',
          ivory: '#FAFAF8',
          ink: '#0F172A'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        urdu: ['"Noto Sans Arabic"', '"Noto Nastaliq Urdu"', 'Tahoma', 'sans-serif']
      }
    }
  },
  plugins: []
};
