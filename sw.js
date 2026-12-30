// Opens from the phone first, so it works with no signal.
// A new version is fetched behind the scenes and shows on the next open,
// or when the person taps Update now.
// On every release, raise the number in CACHE. Keep the "gym-card-" start: it is how old copies are found.
const CACHE = 'gym-card-v5';
const FILES = [
  './',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/exercises.js',
  'js/form-analysis.js',
  'js/form-check.js',
  'js/helpers.js',
  'js/news.js',
  'js/workouts.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

// The form check tracker is large and never changes under this folder name, so it is fetched once and kept.
const TRACKER_CACHE = 'raj-form-1.5.0';
const TRACKER_PATH = '/vendor/mediapipe-1.5.0/';

async function install() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
  await skipWaiting();
}

async function activate() {
  const names = await caches.keys();
  const old = names.filter((name) => name.startsWith('gym-card-') && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
  await clients.claim();
}

async function trackerFile(event) {
  const cache = await caches.open(TRACKER_CACHE);
  const saved = await cache.match(event.request, { ignoreSearch: true });
  if (saved) return saved;
  const fresh = await fetch(event.request);
  if (fresh.status === 200) event.waitUntil(cache.put(event.request, fresh.clone()).catch(() => {}));
  return fresh;
}

async function appFile(event) {
  const page = event.request.mode === 'navigate';
  const key = page ? './' : event.request;
  const cache = await caches.open(CACHE);
  const saved = await cache.match(key, { ignoreSearch: true });
  const fresh = fetch(page ? './' : event.request, { cache: 'no-cache' }).then((response) => {
    if (response.ok) event.waitUntil(cache.put(key, response.clone()));
    return response;
  });
  if (!saved) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return saved;
}

addEventListener('install', (event) => event.waitUntil(install()));
addEventListener('activate', (event) => event.waitUntil(activate()));
addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(url.pathname.includes(TRACKER_PATH) ? trackerFile(event) : appFile(event));
});
