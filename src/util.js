// @ts-check
/** Petits outils : raccourci $, bibliothèques (Astronomy Engine, three.js), textes, échappement, message. */
import { Vector3 } from 'three';
import * as Astronomy from 'astronomy-engine';

/** Version de l'appli, affichée sur l'accueil. */
export const VERSION = '1.4.1';
/** @type {(s:string)=>any} */
export const $ = s => document.querySelector(s),
  A = Astronomy,
  D2R = Math.PI / 180,
  R2D = 180 / Math.PI,
  V3 = Vector3;
export const TXT = globalThis.KEV_TXT || { cons: {}, stars: {}, bodies: {}, dso: {} };
export const esc = s =>
  String(s).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export { norm } from './searchCore.js';
let toastT;
/** Fiche ouverte : le message remonte au-dessus d'elle au lieu de cacher son titre (petit téléphone, couché). */
function overSheet(t) {
  const sheet = document.getElementById('sheet');
  if (!sheet || !sheet.classList.contains('open')) return;
  const sheetTop = innerHeight - (parseFloat(getComputedStyle(sheet).bottom) || 0) - sheet.offsetHeight;
  const room = sheetTop - 8 - t.offsetHeight;
  if (parseFloat(getComputedStyle(t).top) > room) t.style.top = Math.max(4, room) + 'px';
}
export function toast(m, ms = 3800) {
  const t = $('#toast');
  t.textContent = m;
  t.style.top = '';
  t.classList.add('show');
  overSheet(t);
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), ms);
}
