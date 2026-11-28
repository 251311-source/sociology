// 오프라인용 서비스 워커: 빌드 때 만든 파일 목록을 미리 받아 두고, 같은 출처 요청만 캐시에서 준다.
const CACHE = 'exam-maker-d0fcfb27942e';
const PRECACHE = ["./","./assets/index-CEZFk1Cv.js","./assets/docx-BmRFZSnd.js","./assets/flatten-BW_-F0-O.js","./assets/html-GF4GM7fP.js","./assets/hwpx-D1Nx6deb.js","./assets/index-BpG1fdgU.css","./assets/noto-sans-kr-korean-400-normal-CERZrUqY.woff2","./assets/noto-sans-kr-korean-700-normal-C6l4wo6f.woff2","./assets/noto-sans-kr-latin-400-normal-Bcbxq9RD.woff2","./assets/noto-sans-kr-latin-700-normal-D4yHcM_8.woff2","./assets/noto-serif-kr-korean-400-normal-Vo1gosft.woff2","./assets/noto-serif-kr-korean-700-normal-lq_OieBn.woff2","./assets/noto-serif-kr-latin-400-normal-C617UDAt.woff2","./assets/noto-serif-kr-latin-700-normal-CESDpZYM.woff2","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((hit) => {
      if (hit) return hit;
      if (e.request.mode === 'navigate') return caches.match('./').then((r) => r || fetch(e.request));
      return fetch(e.request);
    }),
  );
});
