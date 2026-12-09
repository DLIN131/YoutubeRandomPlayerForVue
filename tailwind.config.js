/** @type {import('tailwindcss').Config} */

// 網站主要用到的色系改成讀 CSS 變數（--c-indigo-500 之類），切換主題時只要換變數，
// 所有 bg-indigo-500、text-gray-400… 都會跟著變色。預設值和 Tailwind 原本的顏色一樣（src/style.css）。
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const themeable = (name) => Object.fromEntries(
  SHADES.map((shade) => [shade, `rgb(var(--c-${name}-${shade}) / <alpha-value>)`])
)

export default {
  content: ['./index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        indigo: themeable('indigo'),
        cyan: themeable('cyan'),
        gray: themeable('gray')
      }
    }
  },
  plugins: []
}
