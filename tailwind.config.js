/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: '#0B2545',
          navyLight: '#154574',
          navyDark: '#071B33',
          orange: '#F26522',
          orangeLight: '#FF8A4C',
          cream: '#FFF4E8',
          mist: '#EAF0F6',
        },
        surface: {
          base: '#F4F6F8',
          card: '#FFFEFC',
          border: '#DDE3EA',
        },
      },
      borderRadius: {
        card: '16px',
        input: '10px',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 1px 2px rgba(7,27,51,0.04), 0 4px 14px rgba(7,27,51,0.03)',
        'card-hover': '0 8px 22px rgba(7,27,51,0.08), 0 1px 4px rgba(7,27,51,0.05)',
        'sidebar': '8px 0 40px rgba(7,27,51,0.12)',
      },
    },
  },
  plugins: [],
};
