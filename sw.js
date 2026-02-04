const CACHE_NAME = 'scientia-compendium-v4';
const urlsToCache = [
  './Ebook99',
  './index.html',
  './offline.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icon.jpg',
  './chapter1.html',
  './chapter2.html',
  './chapter3.html',
  './quizzes.html'
];

// Install - Cache all essential resources WITH ERROR HANDLING
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Attempting to cache app shell and content...');
        
        // Cache each file individually to prevent complete failure
        const cachePromises = urlsToCache.map(url => {
          return cache.add(url).catch(error => {
            console.warn(`⚠️ Failed to cache ${url}:`, error.message);
            // Don't break the whole installation if one file fails
            return Promise.resolve();
          });
        });
        
        return Promise.all(cachePromises);
      })
      .then(() => {
        console.log('Service Worker installation completed');
        return self.skipWaiting();
      })
      .catch(error => {
        console.error('Service Worker installation failed:', error);
        // Still skip waiting to allow activation
        return self.skipWaiting();
      })
  );
});

// Activate - Clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      console.log('Service worker activated');
      return self.clients.claim();
    })
  );
});

// Fetch - Handle all network requests
self.addEventListener('fetch', event => {
  const request = event.request;
  
  // Skip non-GET requests and non-HTTP/HTTPS requests
  if (request.method !== 'GET' || !request.url.startsWith('http')) {
    return;
  }

  // Handle navigation requests (HTML pages)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Cache the response for future offline use
          const responseClone = response.clone();
          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, responseClone))
            .catch(err => console.warn('Could not cache navigation:', err));
          return response;
        })
        .catch(() => {
          // If offline, try to serve from cache
          return caches.match(request)
            .then(cachedResponse => {
              if (cachedResponse) {
                return cachedResponse;
              }
              // If not in cache, serve offline page
              return caches.match('./offline.html');
            });
        })
    );
    return;
  }

  // For all other requests (CSS, JS, images, etc.)
  event.respondWith(
    caches.match(request)
      .then(cachedResponse => {
        // Return cached version if available
        if (cachedResponse) {
          return cachedResponse;
        }

        // Otherwise, try network
        return fetch(request)
          .then(networkResponse => {
            // Don't cache if not a successful response or not our origin
            if (!networkResponse || 
                networkResponse.status !== 200 || 
                networkResponse.type !== 'basic' ||
                !networkResponse.url.startsWith(self.location.origin)) {
              return networkResponse;
            }

            // Cache the successful response
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME)
              .then(cache => {
                cache.put(request, responseToCache);
              })
              .catch(err => console.warn('Could not cache response:', err));

            return networkResponse;
          })
          .catch(() => {
            // If offline and not cached, handle different file types
            const url = new URL(request.url);
            
            if (url.pathname.endsWith('.css')) {
              return caches.match('./style.css');
            }
            if (url.pathname.endsWith('.js')) {
              return caches.match('./app.js');
            }
            
            // For images, try to return a generic offline image
            if (url.pathname.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
              // Return a placeholder or empty response
              return new Response(
                '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f0f0f0"/><text x="50" y="50" text-anchor="middle" dy=".3em" fill="#999" font-size="10">Image</text></svg>',
                { headers: { 'Content-Type': 'image/svg+xml' } }
              );
            }
            
            // Return empty response for other types
            return new Response('Offline content not available', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: new Headers({
                'Content-Type': 'text/plain'
              })
            });
          });
      })
  );
});

// Listen for messages from the main app
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});

// Optional: Background sync for when user comes back online
self.addEventListener('sync', event => {
  if (event.tag === 'sync-data') {
    console.log('Background sync triggered');
    // You can implement background data sync here
  }
});