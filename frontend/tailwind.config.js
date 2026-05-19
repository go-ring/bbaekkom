/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      fontFamily: {
        cafe: ['Cafe24Ssurround'],
        cafeAir: ['Cafe24SsurroundAir'],
        nanumLight: ['NanumSquareRoundOTFL'],
        nanum: ['NanumSquareRoundOTFR'],
        nanumBold: ['NanumSquareRoundOTFB'],
        nanumExtraBold: ['NanumSquareRoundOTFEB'],
      },
      colors: {
        // 🎨 Background 계열
        background: {
          base: '#FEFBEC', // 기본 배경 (#FFF8DB)
          warm: '#CBF2FF', // 살짝 색 들어간 배경
          bubble: '#FFF9ED', // 말풍선 배경
          yellow: '#FDF3C0', // 포인트 배경 1
          blue: '#CBF2FF', // 포인트 배경 2
          gray: '#EAEAEB', // 회색 배경
        },

        // 🎯 포인트 컬러
        primary: '#FEDA33',
        secondary: '#FCBB04',
        tertiary: '#6BC4FF',

        // 🚦 상태 컬러
        info: '#00BFFF',
        error: '#FF5A5A',
        success: '#81DD30',

        // 🔘 버튼 컬러
        button: {
          // 기본 색상
          yellow: '#FFD21E',
          blue: '#66D4FF',
          pink: '#FF859F',
          green: '#A9E241',

          // 눌렸을 때 색상
          yellowPressed: '#FFC813',
          bluePressed: '#00AEE8',
          pinkPressed: '#FA6686',
          greenPressed: '#95CE2E',
        },

        // 👤 프로필 / 카테고리 색
        profile: {
          blue: '#66D4FF',
          yellow: '#FFD21E',
          pink: '#FF859F',
          green: '#A9E241',
        },
      },
    },
  },
  plugins: [],
};
