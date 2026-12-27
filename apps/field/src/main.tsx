import 'pretendard/dist/web/static/pretendard-dynamic-subset.css';
import '@sunghoon_lee/akron-ui/tokens';
import '@sunghoon_lee/akron-ui/styles';
import 'softium-ui/styles.css';
import '@web/styles/base.css';
import '@web/styles/clean-theme.css';
import './planner.css';
import './ui/field-ui.css';
import '@web/i18n';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installErrorReporter } from '@web/lib/reportError';

// 화면 오류를 관리자 '시스템 로그'로 보낸다
installErrorReporter();

// 아이폰·아이패드는 16px보다 작은 글자 칸을 누르면 화면을 확대해 버린다(메모 칸) — 그것만 막는다.
// iOS는 이 설정이 있어도 두 손가락 확대가 되지만, 안드로이드는 막히므로 iOS에만 넣는다
if (
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
)
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover',
    );

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// 신호가 끊겨도 받아 둔 접수·작업지시서를 열 수 있도록. 개발 중에는 HMR과 충돌하므로 빌드된 앱에서만.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js');
  });
}
