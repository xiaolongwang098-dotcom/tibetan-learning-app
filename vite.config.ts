import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const vocabularyFiles = [
  'core_vocab.json',
  'advanced_vocab.json',
  'reader_vocab.json',
  'dictionary.json',
];

function vocabularyDataPlugin(): Plugin {
  const localData = path.resolve(__dirname, 'local-data');
  const dataDir = fs.existsSync(localData) ? localData : path.resolve(__dirname, 'demo-data');
  for (const name of vocabularyFiles) {
    if (!fs.existsSync(path.join(dataDir, name))) {
      throw new Error(`Missing vocabulary file: ${path.join(dataDir, name)}`);
    }
  }

  return {
    name: 'bodyig-vocabulary-data',
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        const name = new URL(req.url ?? '/', 'http://localhost').pathname.slice(1);
        if (!vocabularyFiles.includes(name)) return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(fs.readFileSync(path.join(dataDir, name)));
      });
    },
    writeBundle(options) {
      const outputDir = path.resolve(options.dir ?? 'dist');
      const target = path.join(outputDir, 'data');
      fs.mkdirSync(target, { recursive: true });
      for (const name of vocabularyFiles) {
        fs.copyFileSync(path.join(dataDir, name), path.join(target, name));
      }
      const licensesDir = path.join(outputDir, 'licenses');
      fs.mkdirSync(licensesDir, { recursive: true });
      fs.copyFileSync(path.resolve(__dirname, 'LICENSE'), path.join(licensesDir, 'Project-MIT.txt'));
    },
  };
}

/**
 * Generates dist/sw.js with an exact precache manifest covering the built app shell
 * (HTML, hashed JS/CSS) AND all offline vocab/dictionary JSON files so the PWA
 * works 100% offline immediately after first load/install.
 */
function offlinePrecachePlugin(): Plugin {
  return {
    name: 'bodyig-offline-precache-sw',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;

      const relFiles: string[] = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            const rel = './' + path.relative(distDir, full).replace(/\\/g, '/');
            if (rel === './sw.js') continue;
            relFiles.push(rel);
          }
        }
      };
      walk(distDir);
      relFiles.sort();

      const precacheList = ['./', ...relFiles];
      const digest = crypto.createHash('sha256');
      for (const file of relFiles) {
        digest.update(file).update('\0').update(fs.readFileSync(path.join(distDir, file))).update('\0');
      }
      const hash = digest.digest('hex').slice(0, 16);

      const swSource = `const CACHE_PREFIX = 'bodyig-offline:' + self.registration.scope + ':';
const CACHE_NAME = CACHE_PREFIX + '${hash}';
const PRECACHE = ${JSON.stringify(precacheList, null, 2)};
const matchCache = (request) => caches.open(CACHE_NAME).then((cache) => cache.match(request));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(self.registration.scope)) return;

  // Navigation / HTML: network-first with offline index.html fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(async () =>
          await matchCache(event.request) || await matchCache('./index.html') || await matchCache('./'))
    );
    return;
  }

  // Hashed static bundles & offline vocab data: cache-first (cache key rotates every build)
  if (url.pathname.includes('/assets/') || url.pathname.includes('/data/')) {
    event.respondWith(
      matchCache(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((resp) => {
            if (resp && resp.status === 200) {
              const clone = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
            }
            return resp;
          })
      )
    );
    return;
  }

  // Other same-origin files: network-first with offline fallback
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => matchCache(event.request))
  );
});
`;
      fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf-8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), vocabularyDataPlugin(), offlinePrecachePlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
