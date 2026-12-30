import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** TECH-05: a service worker that stores this build's files under its own name, so versions never mix. */
const offline = (): Plugin => {
  let base = '/';
  return {
  name: 'offline',
  apply: 'build',
  configResolved(config) { base = config.base; },
  // Written from the finished folder: Vite drops some empty scripts late, and one missing file stops the whole install.
  writeBundle: {
    sequential: true,
    order: 'post',
    async handler(options, bundle) {
      if (this.environment.name !== 'client') return;
      const built = Object.keys(bundle).filter(f => /\.(js|css|woff2)$/.test(f) && existsSync(join(options.dir!, f)));
      const files = ['', 'favicon.svg', 'manifest.webmanifest', ...built].map(f => `${base}${f}`);
    const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 12);
    await writeFile(join(options.dir!, 'sw.js'), `const NAME = 'ludo-${version}', FILES = ${JSON.stringify(files)};
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES))));
addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ludo-') && k !== NAME).map(k => caches.delete(k))))));
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\\/(api|auth)\\//.test(url.pathname)) return;
  const app = url.pathname === '${base}' || url.pathname.startsWith('${base}r/');
  // The page is asked for first, so a new version is seen at once; the stored one serves when offline.
  if (app) e.respondWith(fetch(e.request).catch(() => caches.match('${base}')));
  else e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
`);
    },
  },
  };
};

// TECH-10: the `pages` build is served from /ludo/ on GitHub Pages, with no Worker behind it.
export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/ludo/' : '/',
  // Fonts stay in files of their own: the page's security policy does not allow embedded ones.
  build: { assetsInlineLimit: 0, assetsDir: 'static' },
  server: { port: 8787, strictPort: true },
  environments: { client: { build: { rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html'] } } } },
  plugins: [react(), offline(), mode !== 'pages' && cloudflare(process.env.TEST_STATE ? { persistState: { path: process.env.TEST_STATE }, inspectorPort: false } : {})],
}));
