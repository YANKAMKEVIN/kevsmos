// Clavier et doigt, dans un vrai navigateur (Chromium, WebGL logiciel) :
// 1. Ordinateur au clavier seul : l'accueil garde le focus, puis Tab ne passe jamais par l'accueil caché ni par la
//    fiche fermée ; recherche (Entrée ouvre le premier résultat, focus dans la fiche, Échap la ferme et rend le focus) ;
//    calques et lieu (focus dans le panneau, Tab y reste, Échap ou un choix rend le focus au bouton) ;
//    le message éphémère s'efface quand un panneau s'ouvre (il cachait le champ de recherche).
// 2. Téléphones (iPhone SE, Pixel 7 debout et couché) : boutons d'au moins 44 px, rien hors de l'écran,
//    curseur du temps assez large pour le doigt (il était écrasé à 2 px sur iPhone SE) et utilisable au toucher.
// 3. Petits téléphones (iPhone SE debout et couché, 320 px) : résultats de recherche jamais tassés ni coupés
//    (« Station spatiale internationale » chevauchait la ligne suivante), aucune étiquette du ciel sur le nom de l'appli,
//    le message éphémère ne cache pas la fiche ouverte, ne s'étire pas sur six lignes et n'est pas remplacé
//    par l'invitation à toucher la Lune.
// Lancer : npm run clavier
import { chromium, devices } from 'playwright';
import { startServer, checker, openPage, sleep, capture } from './e2e-outils.mjs';

const { url, stop } = await startServer();
const { check, fails } = checker();
const isOpen = (page, sel) => page.locator(sel).evaluate(e => e.classList.contains('open'));
/** Identifiant lisible de l'élément qui a le focus. */
const focused = page =>
  page.evaluate(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return 'body';
    const p = a.closest('.panel, #sheet, #intro');
    return (p ? p.id + ' ' : '') + (a.id || a.className || a.tagName);
  });
/** Attend que le focus soit sur `want` (machine lente en CI) et renvoie où il est. */
async function focusOn(page, want) {
  await page
    .waitForFunction(
      w => {
        const a = document.activeElement;
        if (!a || a === document.body) return w === 'body';
        const p = a.closest('.panel, #sheet, #intro');
        return ((p ? p.id + ' ' : '') + (a.id || a.className || a.tagName)).startsWith(w);
      },
      want,
      { timeout: 3000 },
    )
    .catch(() => {});
  return focused(page);
}
/** Appuie n fois sur Tab et renvoie les éléments traversés. */
async function tabs(page, n, shift = false) {
  const seen = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press(shift ? 'Shift+Tab' : 'Tab');
    seen.push(await focused(page));
  }
  return seen;
}

const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'],
});
try {
  // ---------- 1. Ordinateur, clavier seul ----------
  console.log('▶ Ordinateur au clavier');
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'Europe/Paris',
  });
  const page = await openPage(ctx, url);
  const onIntro = await tabs(page, 4);
  check(
    onIntro.every(f => f.startsWith('intro ') || f === 'body'), // body : on sort de la page (barre d'adresse)
    `accueil : Tab reste sur ses deux boutons (${onIntro.join(', ')})`,
  );
  await page.locator('#goTouch').focus();
  await page.keyboard.press('Enter');
  await sleep(1300); // le message « La Lune est levée » arrive après 0,9 s
  const ring = await tabs(page, 16);
  check(
    !ring.some(f => f.startsWith('intro') || f.includes('sheet')),
    `après l'accueil : Tab ne passe ni par l'accueil caché ni par la fiche fermée (${[...new Set(ring)].join(', ')})`,
  );
  check(
    ['where', 'bSearch', 'bCompass', 'bLayers', 'tMinus', 'slider', 'tPlay', 'tNow'].every(id =>
      ring.includes(id),
    ),
    'tous les boutons de l’appli sont atteignables au clavier',
  );

  // recherche : Entrée ouvre le premier résultat, le focus passe dans la fiche, Échap la ferme
  check(
    await page.locator('#toast').evaluate(e => e.classList.contains('show')),
    'un message éphémère est affiché (la Lune est levée)',
  );
  await page.locator('#bSearch').focus();
  await page.keyboard.press('Enter');
  await sleep(150);
  check(await isOpen(page, '#pSearch'), 'Entrée sur la loupe : la recherche s’ouvre');
  check(
    !(await page.locator('#toast').evaluate(e => e.classList.contains('show'))),
    'le message éphémère s’efface (il cachait le champ de recherche)',
  );
  check((await focusOn(page, 'pSearch q')) === 'pSearch q', 'le focus est dans le champ de recherche');
  await page.keyboard.type('jupiter');
  await page.keyboard.press('Enter');
  await sleep(200);
  const title = await page.locator('#sheetBody h2').textContent();
  check(
    (await isOpen(page, '#sheet')) && /Jupiter/.test(title || ''),
    `Entrée dans le champ : la fiche du premier résultat s’ouvre (${title})`,
  );
  check((await focusOn(page, 'sheet x')) === 'sheet x', 'le focus passe dans la fiche (bouton Fermer)');
  check((await tabs(page, 1))[0] === 'sheet aimB', 'Tab mène au bouton Viser de la fiche');
  await page.keyboard.press('Escape');
  await sleep(450);
  check(!(await isOpen(page, '#sheet')), 'Échap ferme la fiche');
  check(
    (await focusOn(page, 'bSearch')) === 'bSearch',
    `le focus revient sur la loupe (${await focused(page)})`,
  );
  check(
    !(await tabs(page, 12)).some(f => f.includes('sheet')),
    'fiche refermée : de nouveau hors du parcours au clavier',
  );

  // calques : focus dans le panneau, Tab y reste, Espace coche, Échap rend le focus
  await page.locator('#bLayers').focus();
  await page.keyboard.press('Enter');
  await sleep(150);
  check(
    (await focusOn(page, 'pLayers')).startsWith('pLayers'),
    `calques : le focus entre dans le panneau (${await focused(page)})`,
  );
  const before = await page.locator('#toggles .tg').first().getAttribute('aria-pressed');
  await page.keyboard.press('Space');
  const after = await page.locator('#toggles .tg').first().getAttribute('aria-pressed');
  check(before !== after, `Espace bascule un calque (${before} → ${after})`);
  await page.keyboard.press('Space');
  const loop = await tabs(page, 14);
  check(
    loop.every(f => f.startsWith('pLayers')),
    `Tab reste dans le panneau des calques (${[...new Set(loop)].length} éléments)`,
  );
  const back = await tabs(page, 14, true);
  check(
    back.every(f => f.startsWith('pLayers')),
    'Maj+Tab aussi',
  );
  await page.keyboard.press('Escape');
  await sleep(100);
  check(!(await isOpen(page, '#pLayers')), 'Échap ferme les calques');
  check(
    (await focusOn(page, 'bLayers')) === 'bLayers',
    `le focus revient sur le bouton Calques (${await focused(page)})`,
  );

  // lieu : choisir une ville au clavier
  await page.locator('#where').focus();
  await page.keyboard.press('Enter');
  await sleep(150);
  check(
    (await focusOn(page, 'pPlace geo')) === 'pPlace geo',
    `lieu : le focus est sur « Utiliser ma position » (${await focused(page)})`,
  );
  await page.keyboard.press('Tab');
  await page.keyboard.type('dakar');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await sleep(200);
  check(!(await isOpen(page, '#pPlace')), 'Entrée sur une ville : le panneau se ferme');
  check(/Dakar/.test(await page.locator('#placeName').textContent()), 'le ciel est vu depuis Dakar');
  check(
    (await focusOn(page, 'where')) === 'where',
    `le focus revient sur le bouton du lieu (${await focused(page)})`,
  );
  check(page.errors.length === 0, `clavier : aucune erreur (${page.errors.join(' | ')})`);
  await ctx.close();

  // ---------- 2. Téléphones ----------
  for (const [name, dev] of [
    ['iPhone SE', devices['iPhone SE']],
    ['Pixel 7', devices['Pixel 7']],
    ['Pixel 7 couché', devices['Pixel 7 landscape']],
  ]) {
    console.log(`▶ ${name} au doigt`);
    const c = await browser.newContext({ ...dev, timezoneId: 'Europe/Paris' });
    const t = await openPage(c, url);
    await t.tap('#goTouch');
    await sleep(700);
    const bad = await t.evaluate(() =>
      [...document.querySelectorAll('#top button, #side button, #timebar button, #timebar input')]
        .map(e => {
          const r = e.getBoundingClientRect();
          const out = r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
          return { id: e.id, w: Math.round(r.width), h: Math.round(r.height), out };
        })
        .filter(x => x.w < 44 || x.h < 44 || x.out),
    );
    check(bad.length === 0, `${name} : boutons d'au moins 44 px, tous à l'écran (${JSON.stringify(bad)})`);
    const s = await t.locator('#slider').boundingBox();
    check(
      !!s && s.width >= 120,
      `${name} : curseur du temps assez large pour le doigt (${s && Math.round(s.width)} px)`,
    );
    if (s) await t.tap('#slider', { position: { x: s.width * 0.9, y: s.height / 2 } });
    await sleep(200);
    const off = await t.evaluate(() => __ks.etat.offset / 3600e3);
    check(off > 6, `${name} : toucher le curseur avance le temps (${off.toFixed(1)} h)`);
    await capture(t, `clavier-${name.replace(/ /g, '-').toLowerCase()}`);
    check(t.errors.length === 0, `${name} : aucune erreur (${t.errors.join(' | ')})`);
    await c.close();
  }

  // ---------- 3. Lisibilité sur petit téléphone ----------
  // Fiche de Jupiter (sous l'horizon) depuis Douala : le ciel remonte vers le haut de l'écran.
  for (const [name, dev] of [
    ['iPhone SE', devices['iPhone SE']],
    ['iPhone SE couché', devices['iPhone SE landscape']],
    [
      '320 px',
      { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    ],
  ]) {
    console.log(`▶ ${name} : fiche et message lisibles`);
    const c = await browser.newContext({ ...dev, timezoneId: 'Africa/Douala' });
    const t = await openPage(c, url);
    await t.tap('#goTouch');
    await t.tap('#bSearch');
    for (const q of ['ISS', 'Poisson', 'a']) {
      await t.fill('#q', q);
      const tasse = await t.evaluate(() =>
        [...document.querySelectorAll('#results .it')]
          .filter(b => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1)
          .map(b => b.textContent),
      );
      check(
        tasse.length === 0,
        `${name} : recherche « ${q} », aucune ligne tassée ni coupée à droite (${tasse.join(' | ')})`,
      );
    }
    await t.fill('#q', 'Jupiter');
    await t.keyboard.press('Enter');
    // recherche faite dans la seconde : l'invitation « La Lune est levée » remplaçait le message de Jupiter
    await sleep(1300);
    const msg = await t.locator('#toast').textContent();
    check(/^Jupiter : sous l’horizon/.test(msg), `${name} : le message parle de Jupiter (${msg})`);
    const r = await t.evaluate(() => {
      const box = e => e.getBoundingClientRect();
      const b = box(document.querySelector('#top .brand'));
      const hit = [...document.querySelectorAll('#labels .lb')]
        .filter(e => e.style.display !== 'none')
        .filter(e => {
          const q = box(e);
          return q.left < b.right && q.right > b.left && q.top < b.bottom && q.bottom > b.top;
        })
        .map(e => e.textContent);
      const toast = box(document.getElementById('toast'));
      const sheet = box(document.getElementById('sheet'));
      return {
        hit,
        toastBottom: Math.round(toast.bottom),
        sheetTop: Math.round(sheet.top),
        h: Math.round(toast.height),
      };
    });
    check(
      r.hit.length === 0,
      `${name} : aucune étiquette du ciel sur le nom « Kevsmos » (${r.hit.join(', ')})`,
    );
    check(
      r.toastBottom <= r.sheetTop,
      `${name} : le message ne cache pas la fiche (bas du message ${r.toastBottom}, haut de la fiche ${r.sheetTop})`,
    );
    check(r.h <= 90, `${name} : message sur trois lignes au plus (${r.h} px de haut)`);
    await capture(t, `lisible-${name.replace(/ /g, '-').toLowerCase()}`);
    check(t.errors.length === 0, `${name} : aucune erreur (${t.errors.join(' | ')})`);
    await c.close();
  }
} finally {
  await browser.close();
  stop();
}

if (fails.length) {
  console.log(`\n${fails.length} échec(s) clavier/doigt.`);
  process.exit(1);
}
console.log('\nClavier et doigt : tout est bon.');
