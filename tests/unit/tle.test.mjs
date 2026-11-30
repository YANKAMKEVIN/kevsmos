// Orbites des satellites : cache frais, réseau, réseau trop lent, hors ligne avec un vieux cache (aucune vraie requête).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseTle, tleAge, TLE_FRESH_MS } from '../../src/tle.js';
import { ISS_TLE } from './helpers.mjs';

const NOW = Date.parse('2026-11-30T21:00:00Z');
const H = 3600e3;
const never = () => new Promise(() => {});
const fail = () => Promise.reject(new TypeError('Failed to fetch'));
const ok = txt => () => Promise.resolve(txt);

test('cache de moins de 6 h : pris tel quel, sans demander au réseau', async () => {
  let asked = 0;
  const r = await chooseTle({ t: NOW - 5 * H, d: ISS_TLE }, () => (asked++, fail()), { now: NOW });
  assert.deepEqual(r, { txt: ISS_TLE, t: NOW - 5 * H, src: 'cache' });
  assert.equal(asked, 0);
});

test('cache trop vieux et réseau présent : nouvelles orbites, datées de maintenant', async () => {
  const r = await chooseTle({ t: NOW - 7 * H, d: 'vieux' }, ok(ISS_TLE), { now: NOW });
  assert.deepEqual(r, { txt: ISS_TLE, t: NOW, src: 'reseau' });
});

test('hors ligne avec un cache de 3 jours : les stations restent affichées avec l’ancien cache', async () => {
  const c = { t: NOW - 72 * H, d: ISS_TLE };
  assert.deepEqual(await chooseTle(c, fail, { now: NOW }), { txt: ISS_TLE, t: c.t, src: 'ancien' });
});

test('réseau qui ne répond jamais : abandon après le délai, requête annulée, ancien cache', async () => {
  let signal;
  const t0 = Date.now();
  const r = await chooseTle({ t: NOW - 30 * H, d: ISS_TLE }, s => ((signal = s), never()), {
    now: NOW,
    timeoutMs: 40,
  });
  assert.equal(r.src, 'ancien');
  assert.ok(Date.now() - t0 < 1000, 'pas d’attente infinie');
  assert.equal(signal.aborted, true, 'la requête est annulée');
});

test('réponse sans orbite (page d’erreur, texte vide) : refusée, ancien cache gardé', async () => {
  for (const bad of ['', '<html>Erreur 503</html>', 'No GP data found', undefined]) {
    const r = await chooseTle({ t: NOW - 9 * H, d: ISS_TLE }, ok(bad), { now: NOW });
    assert.equal(r.src, 'ancien', String(bad));
  }
});

test('ni cache ni réseau : aucun satellite, sans exception', async () => {
  assert.deepEqual(await chooseTle(null, fail, { now: NOW }), { txt: null, t: 0, src: null });
  const r = await chooseTle(null, never, { now: NOW, timeoutMs: 20 });
  assert.equal(r.txt, null);
});

test('cache daté dans le futur (horloge changée) : redemandé au réseau', async () => {
  const r = await chooseTle({ t: NOW + 2 * H, d: 'futur' }, ok(ISS_TLE), { now: NOW });
  assert.equal(r.src, 'reseau');
});

test('âge des orbites en mots : rien sous 6 h, heures, puis jours', () => {
  assert.equal(tleAge(NOW - 2 * H, NOW), null);
  assert.equal(tleAge(NOW - TLE_FRESH_MS + 1, NOW), null);
  assert.equal(tleAge(NOW - 7 * H, NOW), '7 h');
  assert.equal(tleAge(NOW - 47 * H, NOW), '47 h');
  assert.equal(tleAge(NOW - 72 * H, NOW), '3 jours');
  assert.equal(tleAge(NaN, NOW), null);
  assert.equal(tleAge(0, NaN), null);
});
