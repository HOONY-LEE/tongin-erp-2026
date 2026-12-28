/**
 * 현장용 서비스워커.
 *
 * 목표는 "신호가 끊겨도 오늘 작업과 작업지시서를 열어볼 수 있다"까지다.
 * 견적도 한 번 열어 본 것은 끊긴 채 다시 열 수 있다(적던 내용은 화면이 따로 보관했다가 되살린다).
 * 쓰기(작업 시작·완료)는 큐잉하지 않는다 — 완료 여부가 정산·고객 알림으로
 * 이어지므로, 실제로 서버에 반영됐는지 확실하지 않은 상태를 만들지 않는다.
 */
// manifest·index.html도 이 캐시에 들어가 cache-first로 나간다 — 둘을 바꾸면 버전을 올려야 옛 것이 지워진다
const SHELL = 'tongin-planner-shell-v1';
const DATA = 'tongin-planner-data-v1';

// 앱 껍데기 — 오프라인에서도 화면 자체는 뜨도록
const SHELL_URLS = ['/', '/index.html', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL && k !== DATA).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// 견적 본문(가정이사·기업이전)과 견적 화면의 선택지
const ESTIMATE_READ =
  /^\/api\/(products|estimates\/corp\/catalog|estimates\/[0-9a-f-]{36}(\/corp)?)$/;
const ESTIMATE_WRITE = /^\/api\/estimates\/[0-9a-f-]{36}\//;

/** 견적을 저장했으면 받아 둔 것도 새로 — 끊긴 채 다시 열었을 때 저장 전 내용이 보이지 않게 */
async function refreshEstimate(url, request) {
  const base = url.pathname.split('/').slice(0, 4).join('/');
  const cache = await caches.open(DATA);
  const headers = new Headers({ Authorization: request.headers.get('Authorization') ?? '' });
  await Promise.all(
    [base, `${base}/corp`].map(async (path) => {
      const to = new URL(path, self.location.origin).toString();
      if (!(await cache.match(to))) return;
      try {
        const res = await fetch(to, { headers });
        if (res.ok) await cache.put(to, res);
      } catch {
        // 못 받으면 다음에 열 때 새로 받는다
      }
    }),
  );
}

// 현장 작업 조회 + 플래너 앱의 내 접수 조회 — 끊겨도 마지막으로 받은 값을 보여 준다
const isFieldRead = (url, method) =>
  method === 'GET' &&
  (url.pathname.startsWith('/api/field/work-orders') ||
    url.pathname.startsWith('/api/planner/leads') ||
    ESTIMATE_READ.test(url.pathname));

const isFieldList = (url) => url.pathname === '/api/field/work-orders';

/**
 * 목록을 받을 때 각 작업지시서까지 미리 받아 둔다.
 * 현장은 "출발 전에 목록을 열고, 도착해서 상세를 여는" 흐름이라
 * 목록만 캐시해서는 정작 필요한 순간에 못 연다.
 */
async function prefetchDetails(listResponse, request) {
  let rows;
  try {
    rows = await listResponse.clone().json();
  } catch {
    return;
  }
  if (!Array.isArray(rows)) return;
  const cache = await caches.open(DATA);
  // 인증 헤더를 그대로 물려받아야 서버가 받아준다
  const headers = new Headers(request.headers);
  await Promise.all(
    rows.slice(0, 50).map(async (row) => {
      if (!row || !row.id) return;
      const detailUrl = new URL(`/api/field/work-orders/${row.id}`, self.location.origin);
      try {
        const res = await fetch(new Request(detailUrl, { headers }));
        if (res.ok) await cache.put(detailUrl.toString(), res.clone());
      } catch {
        // 한 건 실패가 나머지를 막지 않게 — 다음 온라인 때 다시 시도된다
      }
    }),
  );
}

// ── 푸시 알림 — 통인 WORKS 로그인 확인(login)·대표 승인 요청(approval) ──
const tellPages = async (message) => {
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const p of pages) p.postMessage(message);
  return pages;
};

self.addEventListener('push', (event) => {
  let m = {};
  try {
    m = event.data ? event.data.json() : {};
  } catch {
    // 내용을 읽지 못해도 알림은 띄운다(아이폰은 알림을 띄우지 않으면 구독을 끊는다)
  }
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(m.title || '통인현장앱', {
        body: m.body || '',
        tag: m.tag || 'tongin',
        renotify: true,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        lang: 'ko',
      }),
      tellPages({ type: m.tag }),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const pages = await tellPages({ type: event.notification.tag, clicked: true });
      if (pages[0]) return pages[0].focus();
      return self.clients.openWindow(event.notification.tag === 'approval' ? '/approvals' : '/');
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 현장 조회 API — network-first: 온라인이면 최신, 끊기면 마지막으로 받은 값
  if (isFieldRead(url, request.method)) {
    const fallback = () =>
      caches.match(request).then(
        (hit) =>
          hit ??
          new Response(JSON.stringify({ message: '오프라인입니다. 받아둔 작업이 없습니다.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          }),
      );
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(DATA).then((c) => c.put(request, copy));
            // 목록을 받았으면 각 작업지시서도 백그라운드로 받아 둔다
            if (isFieldList(url)) event.waitUntil(prefetchDetails(res, request));
            return res;
          }
          // 서버 장애·게이트웨이 오류도 현장에선 "안 열린다"는 점에서 오프라인과 같다.
          // 인증 실패(401/403)는 캐시로 가리면 안 되므로 그대로 전달한다.
          if (res.status >= 500) return fallback();
          return res;
        })
        .catch(fallback),
    );
    return;
  }

  // 견적 저장 — 그대로 보내고, 되면 받아 둔 견적만 새로 받는다
  if (['PUT', 'PATCH'].includes(request.method) && ESTIMATE_WRITE.test(url.pathname)) {
    const sent = fetch(request);
    event.respondWith(sent);
    event.waitUntil(
      sent
        .then((res) => (res.ok ? refreshEstimate(url, request) : undefined))
        .catch(() => undefined),
    );
    return;
  }

  // 그 외 API(쓰기 포함)는 캐시하지 않는다 — 오래된 값이나 유령 성공을 만들지 않기 위해
  if (url.pathname.startsWith('/api/')) return;

  // 화면 이동은 index.html로 (SPA) — 오프라인에서도 라우팅이 살아있게
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }

  // 정적 자원 — cache-first
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((res) => {
          if (
            res.ok &&
            (request.destination === 'script' ||
              request.destination === 'style' ||
              request.destination === 'font' ||
              request.destination === 'image')
          ) {
            const copy = res.clone();
            caches.open(SHELL).then((c) => c.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
