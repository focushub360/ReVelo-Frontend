import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  content: [join(root, 'index.html'), join(root, 'src/**/*.{js,jsx}')],
  theme: {
    extend: {
      colors: { navy: '#242321', 'navy-soft': '#3A3834', canvas: '#F6F3EC', surface: '#FFFEFA', ink: '#292724', muted: '#756F64', line: '#DED8CC', champagne: '#D4A72C', success: '#2F7D57', warning: '#C98920', danger: '#C94A45', sky: '#D4A72C', steel: '#3A3834', teal: '#2F7D57' },
      fontFamily: { sans: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      boxShadow: { panel: '0 1px 2px rgba(23, 43, 77, .04), 0 12px 32px rgba(23, 43, 77, .06)', float: '0 18px 45px rgba(23, 43, 77, .14)' },
    },
  },
  plugins: [],
};
