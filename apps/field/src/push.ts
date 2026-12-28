import { api } from '@web/lib/api';

/**
 * 휴대폰 앱 알림(웹 푸시) — 통인 WORKS 로그인 확인.
 * 아이폰은 홈 화면에 추가한 앱에서만 되고, 허락 창은 단추를 눌렀을 때만 뜬다.
 */
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

/** 설정에서 직접 끈 휴대폰 */
const OFF = 'field.pushOff';
const LATER = 'field.pushLater';
const LATER_MS = 7 * 24 * 60 * 60 * 1000;

const supported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function pushState(): PushState {
  if (!supported())
    return apple() && !window.matchMedia('(display-mode: standalone)').matches
      ? 'install'
      : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && !localStorage.getItem(OFF) ? 'on' : 'off';
}

const bytes = (key: string) => {
  const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const b64 = (buf: ArrayBuffer | null) =>
  buf
    ? btoa(String.fromCharCode(...new Uint8Array(buf)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    : '';

async function subscribe() {
  const { key } = await api<{ key: string | null }>('/auth/push');
  if (!key) throw new Error('push off');
  const reg = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: bytes(key) };
  let sub: PushSubscription;
  try {
    sub = await reg.pushManager.subscribe(options);
  } catch (e) {
    // 서버 열쇠가 바뀌었으면 옛 구독을 버리고 다시
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    sub = await reg.pushManager.subscribe(options);
  }
  await api('/auth/push', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: sub.endpoint,
      p256dh: b64(sub.getKey('p256dh')),
      auth: b64(sub.getKey('auth')),
    }),
  });
}

/** 켜기 — 단추를 누른 자리에서 불러야 허락 창이 뜬다 */
export async function enablePush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== 'granted') return pushState();
  await subscribe();
  localStorage.removeItem(OFF);
  return 'on';
}

export async function disablePush() {
  await api('/auth/push', { method: 'DELETE' });
  localStorage.setItem(OFF, '1');
  const reg = await navigator.serviceWorker.ready;
  await (await reg.pushManager.getSubscription())?.unsubscribe();
}

/** 앱을 열 때 — 이미 켠 휴대폰이면 지금 로그인에 이어 붙인다 */
export function syncPush() {
  if (pushState() === 'on') void subscribe().catch(() => undefined);
}

/** 알림을 켜겠냐고 물어볼 때인지 — '나중에'를 누르면 일주일 뒤에 다시 */
export const shouldAskPush = () =>
  pushState() === 'off' &&
  !localStorage.getItem(OFF) &&
  Date.now() - Number(localStorage.getItem(LATER) ?? 0) > LATER_MS;
export const askPushLater = () => localStorage.setItem(LATER, String(Date.now()));

/** 확인이 끝난 로그인 알림을 지운다 */
export function clearLoginNotice() {
  if (!supported()) return;
  void navigator.serviceWorker
    .getRegistration()
    .then((r) => r?.getNotifications({ tag: 'login' }))
    .then((list) => list?.forEach((n) => n.close()))
    .catch(() => undefined);
}
