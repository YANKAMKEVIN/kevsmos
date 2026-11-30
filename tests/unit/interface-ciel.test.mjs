// Interface sous faux DOM (happy-dom) : étiquettes et flèche de guidage, commandes (clavier, molette,
// glisser, toucher), voyage dans le temps, satellites, sauvegarde retrouvée au démarrage.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { bootDom, click, type, key } from './dom.mjs';

// TLE de l'ISS (format CelesTrak) ; pas d'import de helpers.mjs, qui chargerait les modules avant le faux DOM
const ISS_TLE = `ISS (ZARYA)
1 25544U 98067A   26330.50000000  .00016717  00000+0  30172-3 0  9993
2 25544  51.6400 208.9163 0006317  69.9862 290.1958 15.50000000400000`;

// une sauvegarde existante : Dakar, noms masqués ; orbites en cache depuis 1 h
const save = {
  version: 1,
  place: { name: 'Dakar', lat: 14.69, lon: -17.44 },
  layers: { lines: true, names: false, mw: true, ground: true, sats: true },
};
const ui = await bootDom({
  storage: {
    'kevsmos.sauvegarde': JSON.stringify(save),
    'kevsmos.tle': JSON.stringify({ t: Date.now() - 3600e3, d: ISS_TLE }),
  },
});
const { $, etat, controls, labels, camera, panels } = ui;
const cam = camera.camera;
after(() => ui.win.happyDOM.abort());
/** Regarde dans une direction (degrés), comme le fait la boucle d'animation. */
function look(yaw, pitch, fov = 70) {
  Object.assign(etat, { yaw, pitch, fov, aim: null, mode: 'touch' });
  cam.fov = fov;
  cam.updateProjectionMatrix();
  controls.lookYP();
  cam.updateMatrixWorld();
}
const visible = el => el.style.display !== 'none';
const label = (cls, text) =>
  [...$('#labels').querySelectorAll('.lb.' + cls)].find(e => e.textContent === text);

test('démarrage : lieu et calques repris de la sauvegarde', () => {
  assert.equal(etat.place.name, 'Dakar');
  assert.equal(etat.obs.latitude, 14.69);
  assert.equal(panels.LAYERS.names, false);
  assert.equal($('#toggles .tg[data-k="names"]').getAttribute('aria-pressed'), 'false');
});

test('étiquettes : 8 points cardinaux, Soleil, Lune et planètes, constellations', () => {
  const cards = [...$('#labels').querySelectorAll('.lb.card')].map(e => e.textContent);
  assert.deepEqual(cards, ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']);
  const bodies = [...$('#labels').querySelectorAll('.lb.body')].map(e => e.textContent);
  for (const b of ['Soleil', 'Lune', 'Jupiter', 'Saturne']) assert.ok(bodies.includes(b), b);
  assert.ok($('#labels').querySelectorAll('.lb.cons').length >= 80);
});

test('étiquettes : seul le point cardinal regardé est affiché, au centre de l’écran', () => {
  look(0, 0);
  labels.drawLabels();
  const n = label('card', 'N'),
    s = label('card', 'S');
  assert.ok(visible(n), 'nord visible');
  assert.ok(!visible(s), 'sud (derrière) caché');
  const [, x] = n.style.transform.match(/translate\(([-\d.]+)px/);
  assert.ok(Math.abs(+x + 6 - innerWidth / 2) < 2, `nord au centre (${x})`);
  look(180, 0);
  labels.drawLabels();
  assert.ok(visible(label('card', 'S')) && !visible(label('card', 'N')));
});

test('étiquettes : calque « Noms » masqué, les étoiles n’ont plus de nom ; réaffiché, elles reviennent', () => {
  const stars = () => [...$('#labels').querySelectorAll('.lb.star')];
  const sirius = etat.starObjs.find(s => s.proper === 'Sirius');
  const aa = ui.astro.altAz(ui.astro.wv(sirius.eq).clone());
  look(aa.az, Math.max(-60, Math.min(60, aa.alt)));
  panels.LAYERS.ground = false; // Sirius peut être sous l'horizon à cette heure : on regarde à travers le sol
  labels.drawLabels();
  assert.ok(
    stars().every(e => !visible(e)),
    'aucun nom d’étoile',
  );
  click($('#toggles .tg[data-k="names"]'));
  labels.drawLabels();
  assert.ok(
    stars().some(e => visible(e) && e.textContent === 'Sirius'),
    'Sirius nommée',
  );
  panels.LAYERS.ground = true;
});

test('screenOf : le centre de la vue tombe au centre de l’écran, l’arrière est signalé', () => {
  look(90, 10);
  const front = ui.controls.camDir().clone();
  const s = labels.screenOf(front);
  assert.ok(
    s.front && Math.abs(s.x - innerWidth / 2) < 1 && Math.abs(s.y - innerHeight / 2) < 1,
    JSON.stringify(s),
  );
  assert.equal(labels.screenOf(front.clone().negate()).front, false);
  // aucune allocation par étiquette et par image : le même objet resservi
  assert.equal(labels.screenOf(front), labels.screenOf(front.clone().negate()));
});

test('flèche de guidage : pointe vers un astre hors de l’écran, disparaît quand il est en vue', () => {
  const moon = ui.astro.BODIES[1];
  const aa = ui.astro.altAz(moon.world);
  etat.sel = moon;
  look((aa.az + 180) % 360, 0);
  labels.drawGuide();
  assert.equal(labels.guide.style.display, 'flex');
  assert.equal(labels.guide.querySelector('span').textContent, 'Lune');
  look(aa.az, aa.alt, 60);
  labels.drawGuide();
  assert.equal(labels.guide.style.display, 'none');
  labels.drawLabels();
  assert.equal(labels.ring.style.display, 'block', 'anneau de sélection autour de la Lune');
  etat.sel = null;
});

test('clavier : les flèches tournent et lèvent la vue, bornée à 89°', () => {
  look(10, 80);
  key('ArrowLeft');
  assert.equal(etat.yaw, 7);
  key('ArrowRight');
  key('ArrowRight');
  assert.equal(etat.yaw, 13);
  for (let i = 0; i < 5; i++) key('ArrowUp');
  assert.equal(etat.pitch, 89);
  key('ArrowDown');
  assert.equal(etat.pitch, 86);
  look(1, 0);
  key('ArrowLeft');
  assert.equal(etat.yaw, 358, 'passage par le nord sans valeur négative');
});

test('clavier : les flèches dans un champ de saisie ne bougent pas le ciel', () => {
  look(100, 20);
  key('ArrowLeft', $('#q'));
  assert.equal(etat.yaw, 100);
});

test('molette : zoom avant et arrière, champ borné entre 8° et 100°', () => {
  look(0, 20, 70);
  const wheel = dy => $('#c').dispatchEvent(new ui.win.WheelEvent('wheel', { deltaY: dy, cancelable: true }));
  wheel(-500);
  assert.ok(etat.fov < 70);
  for (let i = 0; i < 30; i++) wheel(-500);
  assert.equal(etat.fov, 8);
  for (let i = 0; i < 30; i++) wheel(800);
  assert.equal(etat.fov, 100);
});

test('glisser au doigt : la vue suit le doigt ; un tapotement touche un astre', () => {
  look(180, 30, 70);
  const ev = (t, x, y) =>
    $('#c').dispatchEvent(
      new ui.win.PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true }),
    );
  $('#c').setPointerCapture = () => {};
  ev('pointerdown', 600, 400);
  for (let i = 1; i <= 10; i++) ev('pointermove', 600 - i * 20, 400);
  ev('pointerup', 400, 400);
  assert.ok(etat.yaw > 185, `vue tournée vers l’ouest (${etat.yaw.toFixed(1)})`);
  assert.ok(Math.abs(etat.velY) > 0, 'inertie lancée');
  // tapotement au centre d'une planète visible : sa fiche s'ouvre
  const p = ui.astro.BODIES.slice(2).find(b => ui.astro.altAz(b.world).alt > 5) || ui.astro.BODIES[1];
  const aa = ui.astro.altAz(p.world);
  look(aa.az, aa.alt, 40);
  ev('pointerdown', innerWidth / 2, innerHeight / 2);
  ev('pointerup', innerWidth / 2, innerHeight / 2);
  assert.equal(etat.sel, p, `fiche de ${p.fr}`);
  assert.ok($('#sheet').classList.contains('open'));
  click($('#x'));
});

test('mode boussole refusé : retour au doigt avec un message', async () => {
  globalThis.DeviceOrientationEvent = { requestPermission: async () => 'denied' };
  assert.equal(await controls.startCompass(), false);
  assert.match($('#toast').textContent, /refuse l’accès à la boussole/);
  delete globalThis.DeviceOrientationEvent;
  controls.setMode('compass');
  assert.ok($('#bCompass').classList.contains('on'));
  click($('#bCompass'));
  assert.equal(etat.mode, 'touch');
  assert.ok(!$('#bCompass').classList.contains('on'));
});

test('temps : curseur, une heure en arrière, accéléré, retour à maintenant', () => {
  const t = ui.timebar;
  type($('#slider'), '120');
  assert.equal(etat.offset, 120 * 60000);
  click($('#tMinus'));
  assert.equal(etat.offset, 60 * 60000);
  assert.equal($('#slider').value, '60');
  t.updClock();
  assert.doesNotMatch($('#clock').textContent, /maintenant/);
  click($('#tPlay'));
  assert.equal(etat.playing, true);
  assert.equal($('#tPlay').textContent, '❚❚');
  type($('#slider'), '-30');
  assert.equal(etat.playing, false, 'toucher le curseur arrête l’accéléré');
  assert.equal($('#tPlay').textContent, '▶');
  click($('#tNow'));
  assert.equal(etat.offset, 0);
  assert.equal($('#slider').value, '0');
  t.updClock();
  assert.match($('#clock').textContent, /^\d{2}:\d{2}maintenant$/);
  etat.offset = 50 * 3600e3;
  t.syncSlider();
  assert.equal($('#slider').value, '720', 'curseur borné à +12 h');
  etat.offset = 0;
});

test('satellites : orbites reprises du cache (sans réseau), étiquette de l’ISS, ISS dans la recherche', async () => {
  globalThis.fetch = async () => {
    throw new Error('pas de réseau dans ce test');
  };
  await ui.sats.loadSats();
  assert.ok(etat.sats.length >= 1);
  const iss = etat.sats.find(s => s.main);
  assert.ok(iss && iss.label, 'étiquette de l’ISS');
  ui.search.renderSearch('iss');
  assert.match(
    $('#results .it').textContent,
    /^Station spatiale internationale/,
    '« iss » trouve l’ISS en premier',
  );
});
