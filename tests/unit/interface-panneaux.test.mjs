// Interface sous faux DOM (happy-dom) : panneaux de recherche, de lieu et de calques, Échap, Entrée, fiche d'un astre.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { bootDom, click, type, key, tick } from './dom.mjs';

const ui = await bootDom();
const { $, etat, panels } = ui;
const isOpen = sel => $(sel).classList.contains('open');
const saved = () => JSON.parse(ui.win.localStorage.getItem('kevsmos.sauvegarde') || 'null');
after(() => ui.win.happyDOM.abort());

test('accueil : la page est prête, le lieu par défaut est affiché', () => {
  assert.equal(etat.ready, true);
  ui.pick.setPlace(etat.place, false);
  assert.equal($('#placeName').textContent, etat.place.name);
});

test('recherche : le bouton ouvre le panneau et donne le focus au champ', async () => {
  click($('#bSearch'));
  assert.ok(isOpen('#pSearch'));
  await tick(80);
  assert.equal(ui.win.document.activeElement, $('#q'));
  assert.ok($('#results').querySelectorAll('.it').length > 10, 'sans requête : l’essentiel du ciel');
});

test('recherche : « lune » met la Lune en tête, avec sa hauteur', () => {
  type($('#q'), 'lune');
  const first = $('#results .it');
  assert.match(first.textContent, /^Lune/);
  assert.match(first.lastElementChild.textContent, /visible, \d+°|sous l’horizon/);
});

test('recherche : sans accents ni majuscules (« ORION », « betelgeuse »)', () => {
  type($('#q'), 'ORION');
  assert.match($('#results .it').textContent, /Orion/);
  type($('#q'), 'betelgeuse');
  assert.match($('#results .it').textContent, /Bételgeuse/);
});

test('recherche : rien trouvé, un conseil s’affiche', () => {
  type($('#q'), 'zzzzqx');
  assert.equal($('#results .it'), null);
  assert.match($('#results').textContent, /Rien trouvé/);
});

test('recherche : un résultat ouvre la fiche, ferme le panneau et lance la visée', () => {
  type($('#q'), 'jupiter');
  click($('#results .it'));
  assert.ok(!isOpen('#pSearch'), 'panneau fermé');
  assert.equal(etat.sel.id, 'Jupiter');
  assert.ok(isOpen('#sheet'), 'fiche ouverte');
  assert.match($('#sheetBody h2').textContent, /Jupiter/);
  assert.ok(etat.aim && Number.isFinite(etat.aim.y1), 'visée animée en cours');
  assert.equal($('#aimB').textContent, 'Viser');
});

test('fiche : la croix la ferme et oublie l’astre choisi', () => {
  click($('#x'));
  assert.ok(!isOpen('#sheet'));
  assert.equal(etat.sel, null);
});

test('recherche : le texte est échappé (pas d’injection HTML)', () => {
  const html = ui.search.resultHtml({ t: '<img src=x onerror=alert(1)>', s: 'a & b', alt: 12.4 }, 0);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
  assert.match(html, /a &amp; b/);
  assert.match(html, /visible, 12°/);
  assert.match(ui.search.resultHtml({ t: 'X', s: '', alt: -3 }, 1), /sous l’horizon/);
});

test('Échap ferme le panneau, même quand le champ de recherche a le focus', () => {
  click($('#bSearch'));
  assert.ok(isOpen('#pSearch'));
  key('Escape', $('#q'));
  assert.ok(!isOpen('#pSearch'));
});

test('Entrée dans le champ de recherche ouvre le premier résultat', () => {
  click($('#bSearch'));
  type($('#q'), 'saturne');
  key('Enter', $('#q'));
  assert.ok(!isOpen('#pSearch'), 'panneau fermé');
  assert.ok(isOpen('#sheet'));
  assert.equal(etat.sel.id, 'Saturn');
  type($('#q'), 'zzzzqx');
  key('Enter', $('#q'));
  assert.equal(etat.sel.id, 'Saturn', 'rien trouvé : Entrée ne fait rien');
});

test('Échap ferme la fiche quand aucun panneau n’est ouvert ; un panneau ouvert passe d’abord', () => {
  assert.ok(isOpen('#sheet'));
  click($('#bLayers'));
  key('Escape');
  assert.ok(!isOpen('#pLayers') && isOpen('#sheet'), 'premier Échap : le panneau seulement');
  key('Escape');
  assert.ok(!isOpen('#sheet'), 'second Échap : la fiche');
  assert.equal(etat.sel, null);
});

test('ouvrir un panneau efface le message éphémère (il cachait le champ)', () => {
  ui.util.toast('Un message');
  assert.ok($('#toast').classList.contains('show'));
  click($('#bSearch'));
  assert.ok(!$('#toast').classList.contains('show'));
  key('Escape');
});

test('un seul panneau ouvert à la fois ; le bouton fermer de chaque panneau marche', () => {
  click($('#bSearch'));
  click($('#bLayers'));
  assert.ok(isOpen('#pLayers') && !isOpen('#pSearch'));
  click($('#pLayers .close'));
  assert.equal(ui.win.document.querySelectorAll('.panel.open').length, 0);
});

test('lieu : liste des villes, filtre sans accents, choix d’une ville sauvegardé', () => {
  click($('#where'));
  assert.ok(isOpen('#pPlace'));
  const all = $('#cities').querySelectorAll('.it').length;
  assert.ok(all >= 20, `${all} villes`);
  type($('#qc'), 'yaounde');
  const items = $('#cities').querySelectorAll('.it');
  assert.equal(items.length, 1);
  click(items[0]);
  assert.ok(!isOpen('#pPlace'));
  assert.equal($('#placeName').textContent, 'Yaoundé');
  assert.equal(etat.place.name, 'Yaoundé');
  assert.equal(etat.obs.latitude, 3.87);
  assert.equal(saved().place.name, 'Yaoundé');
  assert.match($('#toast').textContent, /Yaoundé/);
  assert.ok($('#toast').classList.contains('show'));
});

test('lieu : filtre par pays (« cameroun »)', () => {
  type($('#qc'), 'cameroun');
  const names = [...$('#cities').querySelectorAll('.it span')].map(s => s.textContent);
  assert.ok(names.includes('Douala') && names.includes('Bafoussam'), names.join(', '));
});

test('lieu : position refusée, un message invite à choisir une ville', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (_ok, ko) => ko(new Error('refus')) },
  });
  assert.equal(await panels.geolocate(false), false);
  assert.match($('#toast').textContent, /Choisis une ville/);
});

test('lieu : position acceptée, arrondie au millième et sauvegardée', async () => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: ok => ok({ coords: { latitude: -4.32178, longitude: 15.31234 } }) },
  });
  assert.equal(await panels.geolocate(true), true);
  assert.deepEqual(etat.place, { name: 'Ma position', lat: -4.322, lon: 15.312 });
  assert.equal(saved().place.name, 'Ma position');
});

test('calques : cinq interrupteurs, état lu par les lecteurs d’écran, sauvegardé à chaque clic', () => {
  const tg = [...$('#toggles').querySelectorAll('.tg')];
  assert.deepEqual(
    tg.map(b => b.dataset.k),
    ['lines', 'names', 'mw', 'ground', 'sats'],
  );
  assert.ok(tg.every(b => b.getAttribute('aria-pressed') === 'true'));
  click(tg[1]);
  assert.equal(panels.LAYERS.names, false);
  assert.equal(tg[1].getAttribute('aria-pressed'), 'false');
  assert.equal(saved().layers.names, false);
  click(tg[1]);
  assert.equal(panels.LAYERS.names, true);
  assert.equal(saved().layers.names, true);
});
