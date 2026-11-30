// Appli hors ligne (PWA), dans un vrai navigateur (Chromium, WebGL logiciel) :
// 1. Ordinateur : manifeste valide et icônes servies, service worker installé qui contrôle la page,
//    puis réseau coupé (mode hors ligne du navigateur) : la page se recharge, le catalogue se charge,
//    le ciel est dessiné, la recherche marche, une fiche s'ouvre avec son visuel peint.
// 2. Serveur arrêté pour de bon : l'appli démarre encore, depuis le cache.
// 3. Pixel 7 : même chose au doigt, après une première visite en ligne.
// Satellites : hors ligne avec des orbites de 3 jours, puis CelesTrak qui ne répond jamais : l'ISS reste là,
// et sa fiche dit que sa position est approchée.
// Lancer : npm run horsligne
import { chromium, devices } from 'playwright';
import { startServer, checker, openPage, sleep, capture, WHEN, ISS_TLE } from './e2e-outils.mjs';

const { url, stop } = await startServer();
const { check, fails } = checker();
// hors ligne, les polices et les orbites manquent : c'est attendu, ce ne sont pas des erreurs de l'appli
const realErrors = page =>
  page.errors.filter(e => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|net::/.test(e));

/** Attend que le service worker soit actif et contrôle la page (le premier chargement ne l'est pas encore). */
async function waitControlled(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
  }
}

/** Le ciel est prêt, dessiné, et la recherche trouve la Lune. */
async function skyWorks(page, label) {
  await page.waitForFunction(() => window.__ks && __ks.etat.ready, null, { timeout: 30000 });
  const st = await page.evaluate(() => ({ stars: __ks.etat.starObjs.length, renders: __ks.perf.renders }));
  check(st.stars > 100, `${label} : catalogue d'étoiles chargé (${st.stars} étoiles nommées ou brillantes)`);
  await sleep(400);
  const r2 = await page.evaluate(() => __ks.perf.renders);
  check(r2 > 0, `${label} : le ciel est dessiné (${r2} images)`);
  const intro = page.locator('#goTouch');
  if (await intro.isVisible()) await intro.click();
  await page.locator('#bSearch').click();
  await page.locator('#q').fill('lune');
  await page.locator('#results .it').first().click();
  await page.waitForFunction(() => document.getElementById('sheet').classList.contains('open'), null, {
    timeout: 5000,
  });
  check(
    /Lune/.test(await page.locator('#sheetBody h2').textContent()),
    `${label} : la fiche de la Lune s'ouvre`,
  );
  const img = await page.evaluate(() => {
    const i = /** @type {HTMLImageElement|null} */ (document.querySelector('#sheetBody img.art'));
    return i ? i.complete && i.naturalWidth > 0 : null;
  });
  check(
    img !== false,
    `${label} : visuel de la fiche chargé depuis le cache (${img === null ? 'aucun' : 'oui'})`,
  );
}

/** Orbites gardées il y a `hours` heures (format de src/save.js). */
const oldTle = hours => JSON.stringify({ t: WHEN.getTime() - hours * 3600e3, d: ISS_TLE });

/** L'ISS est trouvée par la recherche et sa fiche donne l'âge des orbites. */
async function issWorks(page, label, age) {
  await page.waitForFunction(() => __ks.etat.sats.some(s => s.key === 'iss'), null, { timeout: 15000 });
  const intro = page.locator('#goTouch');
  if (await intro.isVisible()) await intro.click();
  await page.locator('#bSearch').click();
  await page.locator('#q').fill('iss');
  await page.locator('#results .it').first().click();
  await page.waitForFunction(() =>
    /Station spatiale/.test(document.querySelector('#sheetBody h2')?.textContent || ''),
  );
  const txt = await page.locator('#sheetBody').textContent();
  check(
    new RegExp(`Orbite.*datée de ${age}`).test(txt || ''),
    `${label} : l'ISS est là, orbite datée de ${age}`,
  );
  await page.keyboard.press('Escape');
}

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
});
let stopped = false;
try {
  // ---------- 1. Ordinateur : installation, puis réseau coupé ----------
  console.log('▶ Ordinateur : installation puis hors ligne');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await openPage(ctx, url);
  const man = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute('href');
    if (!href) return null;
    const m = await fetch(href).then(r => r.json());
    const icons = await Promise.all(
      m.icons.map(i => fetch(i.src).then(r => ({ ok: r.ok, type: r.headers.get('content-type') }))),
    );
    return { name: m.short_name, display: m.display, start: m.start_url, icons };
  });
  check(!!man, 'manifeste lié depuis la page');
  check(man?.name === 'Kevsmos' && man?.display === 'standalone', 'manifeste : nom et affichage plein écran');
  check(!!man && man.icons.length >= 3 && man.icons.every(i => i.ok && /png/.test(i.type)), 'icônes servies');
  check((await page.evaluate(() => __ks.offline)) !== false, 'service worker enregistré');
  await waitControlled(page);
  check(
    await page.evaluate(() => !!navigator.serviceWorker.controller),
    'le service worker contrôle la page',
  );
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const c = await caches.open(keys.find(k => k.startsWith('kevsmos-')));
    return { name: keys.join(','), n: (await c.keys()).length };
  });
  check(cached.n >= 40, `fichiers de l'appli en cache (${cached.n} dans ${cached.name})`);

  await ctx.setOffline(true);
  await page.unroute(/celestrak\.org/); // plus d'orbites servies : CelesTrak est injoignable comme le reste
  await page.reload();
  await skyWorks(page, 'hors ligne');
  check(realErrors(page).length === 0, `hors ligne : aucune erreur (${realErrors(page).join(' | ')})`);
  await capture(page, 'horsligne-ordinateur');

  // orbites de 3 jours, sans réseau : on les garde plutôt qu'un ciel sans stations
  await page.evaluate(v => localStorage.setItem('kevsmos.tle', v), oldTle(72));
  await page.reload();
  await page.waitForFunction(() => window.__ks && __ks.etat.ready, null, { timeout: 30000 });
  await issWorks(page, 'hors ligne, orbites de 3 jours', '3 jours');
  check(
    (await page.evaluate(() => JSON.parse(localStorage.getItem('kevsmos.tle') || '{}').t)) ===
      WHEN.getTime() - 72 * 3600e3,
    'hors ligne : le vieux cache n’est pas réécrit comme s’il était neuf',
  );

  // ---------- 2. Serveur arrêté ----------
  console.log('▶ Serveur arrêté');
  stop();
  stopped = true;
  await sleep(300);
  await ctx.setOffline(false);
  const p2 = await openPage(ctx, url, { ready: false });
  await skyWorks(p2, 'serveur arrêté');
  check(realErrors(p2).length === 0, `serveur arrêté : aucune erreur (${realErrors(p2).join(' | ')})`);
  await ctx.close();

  // ---------- 2 bis. En ligne, mais CelesTrak ne répond jamais ----------
  console.log('▶ CelesTrak muet');
  const srv0 = await startServer();
  const mctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const muet = await openPage(mctx, srv0.url, {
    init: v => localStorage.setItem('kevsmos.tle', v),
    initArg: oldTle(30),
  });
  await muet.unroute(/celestrak\.org/);
  await muet.route(/celestrak\.org/, () => {}); // jamais de réponse
  await muet.reload();
  await muet.waitForFunction(() => window.__ks && __ks.etat.ready, null, { timeout: 30000 });
  const t0 = Date.now();
  await issWorks(muet, 'CelesTrak muet', '30 h');
  const waited = (Date.now() - t0) / 1000;
  check(waited < 14, `CelesTrak muet : requête abandonnée après le délai (${waited.toFixed(1)} s)`);
  check(realErrors(muet).length === 0, `CelesTrak muet : aucune erreur (${realErrors(muet).join(' | ')})`);
  await mctx.close();
  srv0.stop();

  // ---------- 3. Pixel 7 : première visite en ligne, puis hors ligne ----------
  console.log('▶ Pixel 7 : première visite puis hors ligne');
  const srv = await startServer();
  const tctx = await browser.newContext({ ...devices['Pixel 7'] });
  const tel = await openPage(tctx, srv.url);
  await waitControlled(tel);
  await tctx.setOffline(true);
  await tel.reload();
  await skyWorks(tel, 'Pixel 7 hors ligne');
  check(realErrors(tel).length === 0, `Pixel 7 hors ligne : aucune erreur (${realErrors(tel).join(' | ')})`);
  await capture(tel, 'horsligne-pixel7');
  await tctx.close();
  srv.stop();
} finally {
  await browser.close();
  if (!stopped) stop();
}

if (fails.length) {
  console.log(`\n${fails.length} échec(s) hors ligne.`);
  process.exit(1);
}
console.log('\nHors ligne : tout est bon.');
