// Appli hors ligne : manifeste, liste des fichiers mis en cache, et comportement du service worker
// (exécuté sous Node avec un faux cache et un faux réseau), enregistrement côté page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { registerOffline } from '../../src/pwa.js';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const swCode = read('sw.js');
const FILES = vm.runInNewContext(swCode.match(/const FILES = (\[[\s\S]*?\]);/)[1]);
const ls = dir =>
  readdirSync(new URL(dir, root), { recursive: true })
    .map(String)
    .filter(f => !f.endsWith('/') && /\.\w+$/.test(f))
    .map(f => dir + f.replace(/\\/g, '/'));

test('service worker : version = package.json (le cache se renouvelle à chaque version)', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(swCode.match(/const VERSION = '([^']+)'/)[1], pkg.version);
});

test('service worker : chaque fichier de l’appli est mis en cache, et chaque fichier listé existe', () => {
  for (const f of FILES) if (f !== './') assert.ok(existsSync(new URL(f, root)), `${f} manque`);
  const needed = [
    'index.html',
    'style.css',
    'manifest.webmanifest',
    ...ls('src/').filter(f => f.endsWith('.js')),
    ...ls('lib/'),
    ...ls('data/'),
    ...ls('art/'),
    ...ls('icons/'),
  ];
  for (const f of needed)
    assert.ok(FILES.includes(f), `${f} n'est pas dans la liste du service worker (sw.js)`);
  assert.equal(new Set(FILES).size, FILES.length, 'pas de doublon');
});

test('service worker : chaque ressource locale de index.html est en cache', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1].replace(/^\.\//, ''));
  const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]);
  refs.push(...Object.values(map.imports).map(u => u.replace(/^\.\//, '')));
  assert.ok(refs.length > 8);
  for (const r of refs) assert.ok(FILES.includes(r), `${r} (index.html) n'est pas en cache`);
});

test('manifeste : installable (nom, affichage, page de départ, icônes 192 et 512, masquable)', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.short_name, 'Kevsmos');
  assert.equal(m.lang, 'fr');
  assert.equal(m.display, 'standalone');
  assert.ok(existsSync(new URL(m.start_url, root)), 'page de départ');
  assert.equal(m.scope, './', 'chemins relatifs : marche aussi sous /kevsmos/ sur GitHub Pages');
  const size = f => {
    const b = readFileSync(new URL(f, root));
    assert.equal(b.toString('ascii', 1, 4), 'PNG', f);
    return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
  };
  for (const i of m.icons) assert.equal(size(i.src), i.sizes, i.src);
  assert.ok(m.icons.some(i => i.sizes === '192x192'));
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.match(read('index.html'), /<link rel="manifest" href="manifest.webmanifest">/);
});

/** Lance sw.js dans un bac à sable : faux cache, faux réseau, faux minuteur. */
function sandbox({ online = true, slow = false } = {}) {
  const store = new Map(),
    listeners = {},
    log = [];
  const key = r =>
    (typeof r === 'string' ? r : r.url).replace(/^https:\/\/kev\.test\//, '').replace(/\?.*$/, '');
  const cache = {
    addAll: async reqs => reqs.forEach(r => store.set(key(r), { body: 'cache:' + key(r), status: 200 })),
    put: async (r, res) => store.set(key(r), res),
    match: async r => store.get(key(r)),
    keys: async () => [...store.keys()],
  };
  const res = body => ({
    body,
    status: 200,
    ok: true,
    clone() {
      return { ...this };
    },
  });
  const self = {
    location: { origin: 'https://kev.test' },
    addEventListener: (t, f) => (listeners[t] = f),
    skipWaiting: async () => log.push('skipWaiting'),
    clients: { claim: async () => log.push('claim') },
  };
  const ctx = {
    self,
    URL,
    Request: class {
      constructor(u) {
        this.url = 'https://kev.test/' + u;
      }
    },
    caches: {
      open: async () => cache,
      keys: async () => ['kevsmos-0.1.0', 'kevsmos-1.3.0', 'autre-appli'],
      delete: async k => log.push('delete ' + k),
    },
    fetch: async r => {
      log.push('fetch ' + key(r));
      if (!online) throw new TypeError('Failed to fetch');
      if (slow) return new Promise(() => {});
      return res('réseau:' + key(r));
    },
    setTimeout: (f, ms) => (log.push('timeout ' + ms), setTimeout(f, 0)),
  };
  vm.runInNewContext(
    swCode.replace("const CACHE = 'kevsmos-' + VERSION;", "const CACHE = 'kevsmos-1.3.0';"),
    ctx,
  );
  /** Envoie une requête au service worker ; renvoie la réponse, ou undefined s'il la laisse passer. */
  const request = async (url, mode = 'cors', method = 'GET') => {
    let p;
    listeners.fetch({ request: { url, mode, method }, respondWith: x => (p = x) });
    return p && (await p);
  };
  const lifecycle = async t => {
    let p;
    listeners[t]({ waitUntil: x => (p = x) });
    await p;
  };
  return { store, log, request, lifecycle };
}

test('service worker : installation (tout en cache) et activation (anciens caches de Kevsmos effacés)', async () => {
  const s = sandbox();
  await s.lifecycle('install');
  assert.equal(s.store.size, FILES.length);
  assert.ok(s.log.includes('skipWaiting'));
  await s.lifecycle('activate');
  assert.ok(s.log.includes('delete kevsmos-0.1.0'));
  assert.ok(!s.log.some(l => l === 'delete kevsmos-1.3.0' || l === 'delete autre-appli'));
  assert.ok(s.log.includes('claim'));
});

test('service worker : en ligne, réseau d’abord, et le cache est rafraîchi', async () => {
  const s = sandbox();
  await s.lifecycle('install');
  const r = await s.request('https://kev.test/src/main.js');
  assert.equal(r.body, 'réseau:src/main.js');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(s.store.get('src/main.js').body, 'réseau:src/main.js');
});

test('service worker : hors ligne, le cache répond (et index.html pour une page)', async () => {
  const s = sandbox({ online: false });
  await s.lifecycle('install');
  assert.equal((await s.request('https://kev.test/data/sky.json')).body, 'cache:data/sky.json');
  assert.equal((await s.request('https://kev.test/data/sky.json?v=2')).body, 'cache:data/sky.json');
  assert.equal((await s.request('https://kev.test/ciel', 'navigate')).body, 'cache:index.html');
});

test('service worker : réseau trop lent, le cache répond au bout de 3 s', async () => {
  const s = sandbox({ slow: true });
  await s.lifecycle('install');
  assert.equal((await s.request('https://kev.test/style.css')).body, 'cache:style.css');
  assert.ok(s.log.includes('timeout 3000'));
});

test('service worker : les autres sites (orbites, polices) et les envois ne passent pas par lui', async () => {
  const s = sandbox();
  assert.equal(await s.request('https://celestrak.org/NORAD/elements/gp.php?GROUP=stations'), undefined);
  assert.equal(await s.request('https://fonts.googleapis.com/css2'), undefined);
  assert.equal(await s.request('https://kev.test/index.html', 'cors', 'POST'), undefined);
});

test('page : le service worker n’est enregistré que si le navigateur le permet', async () => {
  const calls = [];
  const nav = ok => ({
    serviceWorker: { register: async f => (calls.push(f), ok ? {} : Promise.reject(new Error('x'))) },
  });
  assert.equal(await registerOffline(nav(true), /** @type {any} */ ({ protocol: 'https:' })), true);
  assert.deepEqual(calls, ['sw.js']);
  assert.equal(await registerOffline(nav(false), /** @type {any} */ ({ protocol: 'http:' })), false, 'refus');
  assert.equal(
    await registerOffline(nav(true), /** @type {any} */ ({ protocol: 'file:' })),
    false,
    'file://',
  );
  assert.equal(
    await registerOffline(/** @type {any} */ ({}), /** @type {any} */ ({ protocol: 'https:' })),
    false,
  );
});
