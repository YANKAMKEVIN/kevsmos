// @ts-check
/** Satellites : orbites CelesTrak (cache de 6 h, gardé plus longtemps sans réseau), ISS et Tiangong. */
import { readTle, writeTle } from './save.js';
import { etat } from './state.js';
import { addSatLabel } from './labels.js';
import { computePass, parseTle } from './astro.js';
import { chooseTle } from './tle.js';

/* ---------- Satellites (CelesTrak) ---------- */
export async function loadSats() {
  const fetchText = signal =>
    Promise.all(
      ['stations', 'visual'].map(g =>
        fetch('https://celestrak.org/NORAD/elements/gp.php?GROUP=' + g + '&FORMAT=tle', { signal }).then(
          r => {
            if (!r.ok) throw new Error('CelesTrak ' + r.status);
            return r.text();
          },
        ),
      ),
    ).then(([a, b]) => a + '\n' + b);
  const { txt, t, src } = await chooseTle(readTle(), fetchText);
  if (src === 'reseau' && txt) writeTle({ t, d: txt });
  if (!txt) return;
  etat.tleT = t;
  etat.sats = parseTle(txt);
  etat.sats.forEach(s => {
    if (s.main) addSatLabel(s);
  });
  computePass();
}
