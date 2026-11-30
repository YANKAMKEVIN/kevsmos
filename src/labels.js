// @ts-check
/** Étiquettes à l'écran (astres, points cardinaux), anneau de sélection et flèche de guidage. */
import { $, D2R, V3 } from './util.js';
import { camera } from './camera.js';
import { etat } from './state.js';
import { BODIES, wv } from './astro.js';
import { consName, objWorld } from './catalog.js';
import { camDir } from './controls.js';
import { LAYERS } from './panels.js';

/* ---------- Étiquettes ---------- */
const LBL = [];
const labelsEl = $('#labels');
function addLabel(text, cls, getWorld, obj) {
  const el = document.createElement('div');
  el.className = 'lb ' + cls;
  el.textContent = text;
  labelsEl.appendChild(el);
  // cls : type d'étiquette (« card », « star »…) ; les classes en plus (« n » pour le nord) ne servent qu'au style
  const L = { el, cls: cls.split(' ')[0], getWorld, obj, on: true, len: text.length };
  LBL.push(L);
  return L;
}
/** @type {[string,number][]} */
const CARD = [
  ['N', 0],
  ['NE', 45],
  ['E', 90],
  ['SE', 135],
  ['S', 180],
  ['SO', 225],
  ['O', 270],
  ['NO', 315],
];
export function makeLabels() {
  CARD.forEach(([t, a]) => {
    const w = new V3(Math.sin(a * D2R), 0.012, -Math.cos(a * D2R));
    addLabel(t, 'card' + (t === 'N' ? ' n' : ''), () => w);
  });
  BODIES.forEach(b => addLabel(b.fr, 'body', () => b.world, b));
  etat.starObjs
    .filter(s => s.proper && s.mag < 1.9)
    .forEach(s => addLabel(s.name, 'star', () => wv(s.eq), s));
  Object.values(etat.consById).forEach(c => {
    const L = addLabel(consName(c.id), 'cons', () => wv(c.eq), c);
    L.rank = c.rank;
  });
  etat.messier
    .filter(m => ['M31', 'M42', 'M45'].includes(m.id))
    .forEach(m => addLabel(m.name, 'dso', () => wv(m.eq), m));
}
export function addSatLabel(s) {
  s.label = addLabel(s.short, 'sat', () => s.world, s);
}
/* ---------- Boucle ---------- */
export const guide = $('#guide'),
  ring = $('#ring'),
  hud = $('#hud');
const _p = new V3();
const _s = { x: 0, y: 0, front: false };
/** Position à l'écran d'une direction du ciel. Objet réutilisé (une centaine d'étiquettes par image) :
 * valable jusqu'à l'appel suivant, le copier pour le garder. */
export function screenOf(w) {
  _s.front = camDir().dot(w) > 0;
  _p.copy(w).project(camera);
  _s.x = ((_p.x + 1) / 2) * innerWidth;
  _s.y = ((1 - _p.y) / 2) * innerHeight;
  return _s;
}
/* Rectangle du nom de l'appli en haut à gauche, relevé au redimensionnement (pas de mesure par image). */
const brand = { l: 0, t: 0, r: 0, b: 0, ok: false };
function measureBrand() {
  const e = document.querySelector('#top .brand');
  const r = e && e.getBoundingClientRect();
  brand.ok = !!r && r.width > 0;
  if (r) Object.assign(brand, { l: r.left, t: r.top, r: r.right, b: r.bottom });
}
addEventListener('resize', () => (brand.ok = false));
document.fonts?.ready.then(() => (brand.ok = false));
/** Largeur estimée d'une étiquette (sans lire la mise en page) : points cardinaux en gras plus larges. */
const labelW = L => L.len * (L.cls === 'card' ? 12 : 8);
/** @param {number} x @param {number} y @param {{len:number, cls:string}} L */
function onBrand(x, y, L) {
  if (!brand.ok) measureBrand();
  return (
    brand.ok &&
    x < brand.r &&
    x + labelW(L) > brand.l &&
    y < brand.b &&
    y + (L.cls === 'card' ? 22 : 21) > brand.t
  );
}
export function drawLabels() {
  const cd = camDir();
  const showN = LAYERS.names;
  for (const L of LBL) {
    let ok = true;
    if (L.cls === 'cons') ok = showN && LAYERS.lines && (L.rank <= 2 || etat.fov < 45);
    else if (L.cls === 'star' || L.cls === 'dso') ok = showN && (L.cls !== 'dso' || etat.fov < 60);
    else if (L.cls === 'sat') ok = LAYERS.sats && L.obj.vis;
    let w = ok && L.getWorld();
    if (ok && w) {
      const dot = cd.dot(w);
      if (dot < Math.cos((etat.fov * 0.5 + 20) * D2R)) ok = false;
      else {
        const alt = w.y;
        if (L.cls !== 'card' && alt < -0.01 && LAYERS.ground) ok = false;
      }
    }
    if (ok) {
      const s = screenOf(w);
      if (!s.front || s.x < -80 || s.x > innerWidth + 20 || s.y < -20 || s.y > innerHeight + 20) ok = false;
      else {
        const off =
          L.cls === 'body'
            ? L.obj.id === 'Moon'
              ? (Math.max(0.26, etat.fov * 0.012) / etat.fov) * innerHeight + 8
              : 12
            : 8;
        const card = L.cls === 'card';
        const lx = s.x + (card ? -6 : off),
          ly = s.y + (card ? -26 : -8);
        // le nom « Kevsmos » n'a pas de fond : une étiquette posée dessus rendait les deux illisibles
        if (onBrand(lx, ly, L)) ok = false;
        else L.el.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`;
      }
    }
    if (ok !== L.on) {
      L.el.style.display = ok ? '' : 'none';
      L.on = ok;
    }
  }
  if (etat.sel) {
    const s = screenOf(objWorld(etat.sel));
    if (s.front && s.x > 0 && s.x < innerWidth && s.y > 0 && s.y < innerHeight && etat.sel.type !== 'cons') {
      ring.style.display = 'block';
      ring.style.transform = `translate(${s.x}px,${s.y}px)`;
    } else ring.style.display = 'none';
  } else ring.style.display = 'none';
}
export function drawGuide() {
  if (!etat.sel || $('#sheet').classList.contains('open')) {
    guide.style.display = 'none';
    return;
  }
  const w = objWorld(etat.sel),
    s = screenOf(w);
  const inView = s.front && s.x > 30 && s.x < innerWidth - 30 && s.y > 90 && s.y < innerHeight - 150;
  if (inView) {
    guide.style.display = 'none';
    return;
  }
  const cx = innerWidth / 2,
    cy = innerHeight / 2;
  let dx = s.x - cx,
    dy = s.y - cy;
  if (!s.front) {
    dx = -dx;
    dy = -dy;
  }
  if (!s.front && Math.hypot(dx, dy) < 1) {
    dx = 1;
  }
  const ang = Math.atan2(dy, dx),
    rx = innerWidth / 2 - 56,
    ry = innerHeight / 2 - 140,
    k = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
  guide.style.display = 'flex';
  guide.style.transform = `translate(${cx + Math.cos(ang) * k - 17}px,${cy + Math.sin(ang) * k - 17}px)`;
  guide.querySelector('svg').style.transform = `rotate(${ang}rad)`;
  guide.querySelector('span').textContent = etat.sel.fr || etat.sel.name || consName(etat.sel.id);
}
