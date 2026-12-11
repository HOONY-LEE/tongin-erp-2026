import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * 통인 FIELD — 플래너·현장 작업팀·제휴팀 앱(태블릿·폰) — CS works 웹(apps/web)과 따로 빌드·배포한다.
 * 서버는 같은 works API 하나. 견적 화면 부품·로그인·테마·다국어는 apps/web의 것을 그대로 가져다 쓴다(@web/...).
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@web': fileURLToPath(new URL('../web/src', import.meta.url)) },
    // apps/web 쪽 파일이 가져오는 React·라우터·i18n이 이 앱의 것과 한 벌이 되게
    dedupe: ['react', 'react-dom', 'react-router-dom', 'i18next', 'react-i18next'],
  },
  server: {
    port: 3005,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
