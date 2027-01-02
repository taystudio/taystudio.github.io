/**
 * Service Worker for TayStudio (사이트 전체 PWA)
 * scope = /
 *
 * 캐시 정책:
 *  - HTML(navigate): network-first → 실패 시 캐시 → 최후 루트 hub
 *  - JS·CSS: stale-while-revalidate (캐시 즉시 + 백그라운드 갱신)
 *  - 그 외 정적(이미지·폰트·아이콘 등): cache-first
 *  - 외부 도메인(광고·jsdelivr·esm.sh 등) = 가로채지 않음 (브라우저 기본 동작)
 *
 * 이전 = `/tools/sw.js` (scope `./tools/`)만 동작. 사이트 4 카테고리 확장 후 root scope로 통합.
 */

const CACHE_VERSION = 'taystudio-v42';  // v42: 모바일 전역 줄바꿈 정리(keep-all + pretty/balance) 및 privacy-box flex 구조 통일.

// install 시 즉시 캐시 — 루트 + 5 카테고리 hub + about + 공용 자산. 도구별 페이지·vendor는 navigate 시 자연 캐싱
const STATIC_ASSETS = [
  '/',
  '/about/',
  '/tools/',
  '/text/',
  '/image/',
  '/pdf/',
  '/video/',
  '/common/css/style.css',
  '/common/site-chrome.js',
  '/common/tool-agent.js',
  '/common/tool-titles.json',
  '/pdf/vendor/pdf-lib.min.js',
  '/common/icons.svg?v=3',
  '/favicon.svg',
  '/favicon.ico',
  '/favicon-96.png',
  '/favicon-192.png',
  '/apple-touch-icon.png',
  '/pwa-icon-192.png',
  '/pwa-icon-512.png',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      // addAll은 하나라도 실패하면 전체 reject — addAll 대신 개별 add로 silent fallback
      .then((cache) => Promise.all(
        STATIC_ASSETS.map((url) => cache.add(url).catch(() => {}))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  // URL 파싱 먼저 수행 (외부 도메인·로컬 개발 서버·동적 API 우회)
  const url = new URL(req.url);
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;
  if (url.origin !== location.origin) return;

  // /_stats/ 는 Worker 동적 통계 API — SW 가 절대 캐시하면 안 됨
  if (url.pathname.indexOf('/_stats/') === 0) return;

  // /blog/ 는 SW 가 가로채지 않음 — dev 중 blog HTML/JS/CSS 가 SW 캐시에 묶여 옛 버전 제공되는 문제 방지.
  // (blog 는 자체 dev-server no-store + ?v=mtime 으로 캐시 관리. 배포 안정화 후 PWA 캐시 재고려)
  if (url.pathname.indexOf('/blog/') === 0) return;
  // /_admin/ 은 blog dev-server API (health·save·build) — SW 가 절대 가로채면 안 됨 (캐시되면 게시 깨짐)
  if (url.pathname.indexOf('/_admin/') === 0) return;
  // /dashboard/ 운영 대시보드는 SW 가 가로채지 않음 — worker 가 no-store 로 항상 최신 제공하므로
  // SW(JS=stale-while-revalidate)에 묶이면 옛 버전이 뜬다. HTTP 헤더가 직접 캐시 관리하게 통과.
  if (url.pathname.indexOf('/dashboard') === 0) return;

  // HTML · CSS · JS · JSON: network-first + ETag 재검증(cache: 'no-cache')
  // 변경 없으면 304로 빠르게 통과, 새 배포 시 강력 새로고침 없이 첫 방문에 바로 최신본 반영 (오프라인 시 캐시 폴백)
  const isFreshAsset =
    req.mode === 'navigate' ||
    req.headers.get('accept')?.includes('text/html') ||
    req.destination === 'style' ||
    req.destination === 'script' ||
    url.pathname.endsWith('.json');

  if (isFreshAsset) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : undefined)))
    );
    return;
  }

  // 그 외 정적 리소스: cache-first
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      const clone = res.clone();
      caches.open(CACHE_VERSION).then((cache) => cache.put(req, clone));
      return res;
    }))
  );
});
