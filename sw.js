// FLM TV Service Worker
// Always gets pages fresh from the internet first. The saved copies are only used
// when the phone has no connection, so viewers never get stuck on an old version.
const CACHE_NAME = 'flmtv-v2';   // changing this name clears the old saved copies

const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/home.html',
    '/live.html',
    '/assets/logos/flm-logo.png',
];

// Install - save the main pages for offline use
self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function(cache) {
            return cache.addAll(STATIC_ASSETS);
        }).catch(function() {})
    );
    self.skipWaiting();
});

// Activate - remove old saved copies (flmtv-v1)
self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys().then(function(keys) {
            return Promise.all(
                keys.filter(function(key) { return key !== CACHE_NAME; })
                    .map(function(key) { return caches.delete(key); })
            );
        })
    );
    self.clients.claim();
});

// Fetch - network first, saved copy only when offline
self.addEventListener('fetch', function(event) {
    var req = event.request;
    var url = req.url;

    // Only plain page/file requests (not sign-ins, chat, uploads)
    if (req.method !== 'GET') return;
    // Never touch the live stream, Jellyfin, Firebase or other websites
    if (url.indexOf(self.location.origin) !== 0 ||
        /\.m3u8|\.ts(\?|$)|jellyfin|duckdns|firebase|\/hls\//i.test(url)) {
        return;
    }

    event.respondWith(
        fetch(req)
            .then(function(response) {
                // Save only pages (HTML), so the phone's storage doesn't fill up with videos and pictures
                var type = response && response.headers.get('content-type') || '';
                if (response && response.status === 200 && type.indexOf('text/html') >= 0) {
                    var copy = response.clone();
                    caches.open(CACHE_NAME).then(function(cache) { cache.put(req, copy); });
                }
                return response;
            })
            .catch(function() {
                return caches.match(req).then(function(saved) {
                    return saved || caches.match('/index.html');
                });
            })
    );
});
