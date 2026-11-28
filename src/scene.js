// @ts-check
/** Scène WebGL : fond de ciel, étoiles, sol, lignes, planètes, Lune, Soleil, satellites. */
import * as THREE from 'three';
import { $, D2R, V3 } from './util.js';
import { camera } from './camera.js';
import { SKY_FRAGMENT, SKY_VERTEX, GROUND_FRAGMENT, GROUND_VERTEX } from './shaders/ciel.js';
import { MOON_FRAGMENT, MOON_VERTEX, SUN_FRAGMENT, SUN_VERTEX } from './shaders/disques.js';
import {
  MESSIER_FRAGMENT,
  MESSIER_VERTEX,
  PLANET_FRAGMENT,
  PLANET_VERTEX,
  SAT_FRAGMENT,
  SAT_VERTEX,
  STAR_FRAGMENT,
  STAR_VERTEX,
} from './shaders/points.js';
import { etat } from './state.js';
import {
  BODIES,
  GC,
  GL,
  M,
  NGP,
  orient,
  computeBodies,
  SAT_MAX,
  bvRGB,
  eqVec,
  litBySun,
  planets,
  satLook,
  sunEci,
  toEq,
} from './astro.js';
import { parseCatalog } from './catalog.js';
import { makeLabels } from './labels.js';
import { buildSearch } from './search.js';
import { LAYERS } from './panels.js';
import { pixelRatio } from './loop.js';

export { camera };

/* ---------- Scène ---------- */
export const canvas = $('#c');
/** Densité de pixels du rendu (plafonnée pour le mobile, voir loop.js). */
const PR = pixelRatio(
  devicePixelRatio,
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
);
/** Moteur WebGL, créé au démarrage par createRenderer() : le reste de la scène se construit sans WebGL.
 * @type {THREE.WebGLRenderer} */
export let renderer;
/** Crée le moteur WebGL sur le canvas du ciel (une seule fois). */
export function createRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(PR);
  resize();
  return renderer;
}
export const scene = new THREE.Scene();
const sky = new THREE.Group();
sky.matrixAutoUpdate = false;
scene.add(sky);
export const bgMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uSun: { value: new V3(0, -1, 0) },
    uToEq: { value: toEq },
    uNgp: { value: NGP },
    uGc: { value: GC },
    uGl: { value: GL },
    uMw: { value: 1 },
  },
  vertexShader: SKY_VERTEX,
  fragmentShader: SKY_FRAGMENT,
});
const bg = new THREE.Mesh(new THREE.SphereGeometry(100, 64, 32), bgMat);
bg.renderOrder = 0;
scene.add(bg);
export const starMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uS: { value: 1 },
    uT: { value: 0 },
    uDay: { value: 0 },
    uPR: { value: PR },
    uLim: { value: 6.5 },
  },
  vertexShader: STAR_VERTEX,
  fragmentShader: STAR_FRAGMENT,
  vertexColors: true,
});

/* sol */
export const groundMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: THREE.BackSide,
  uniforms: { uA: { value: 0.96 }, uSun: { value: new V3(0, -1, 0) } },
  vertexShader: GROUND_VERTEX,
  fragmentShader: GROUND_FRAGMENT,
});
const gnd = new THREE.Mesh(
  new THREE.SphereGeometry(60, 96, 48, 0, Math.PI * 2, Math.PI / 2 - 0.06, Math.PI / 2 + 0.06),
  groundMat,
);
gnd.renderOrder = 20;
scene.add(gnd);
/* lignes */
const lineMat = new THREE.LineBasicMaterial({
  color: 0x7fb8ff,
  transparent: true,
  opacity: 0.32,
  depthTest: false,
  depthWrite: false,
});
const selLineMat = new THREE.LineBasicMaterial({
  color: 0x8fe6ff,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
});
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(planets.length * 3), 3));
pGeo.setAttribute(
  'color',
  new THREE.BufferAttribute(new Float32Array(planets.flatMap(p => new THREE.Color(p.col).toArray())), 3),
);
pGeo.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(planets.length), 1));
export const ptMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  uniforms: { uS: { value: 1 }, uPR: { value: PR }, uDay: { value: 0 } },
  vertexShader: PLANET_VERTEX,
  fragmentShader: PLANET_FRAGMENT,
});
const pPts = new THREE.Points(pGeo, ptMat);
pPts.frustumCulled = false;
pPts.renderOrder = 6;
scene.add(pPts);
export const moonMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  uniforms: { uL: { value: new V3(1, 0, 0) }, uDay: { value: 0 } },
  vertexShader: MOON_VERTEX,
  fragmentShader: MOON_FRAGMENT,
});
export const moon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), moonMat);
moon.renderOrder = 8;
moon.frustumCulled = false;
scene.add(moon);
const sunMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: SUN_VERTEX,
  fragmentShader: SUN_FRAGMENT,
});
export const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunMat);
sun.renderOrder = 7;
sun.frustumCulled = false;
scene.add(sun);
const sGeo = new THREE.BufferGeometry();
sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SAT_MAX * 3), 3));
sGeo.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(SAT_MAX), 1));
sGeo.setDrawRange(0, 0);
const sMat = new THREE.ShaderMaterial({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uPR: { value: PR } },
  vertexShader: SAT_VERTEX,
  fragmentShader: SAT_FRAGMENT,
});
const sPts = new THREE.Points(sGeo, sMat);
sPts.frustumCulled = false;
sPts.renderOrder = 9;
scene.add(sPts);
export function build() {
  parseCatalog();
  const S = etat.DATA.stars,
    n = S.length,
    pos = new Float32Array(n * 3),
    col = new Float32Array(n * 3),
    mag = new Float32Array(n),
    ph = new Float32Array(n);
  S.forEach((s, i) => {
    const v = eqVec(s[0], s[1], 50);
    pos.set([v.x, v.y, v.z], i * 3);
    col.set(bvRGB(s[3]), i * 3);
    mag[i] = s[2];
    ph[i] = Math.random();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aM', new THREE.BufferAttribute(mag, 1));
  g.setAttribute('aP', new THREE.BufferAttribute(ph, 1));
  const pts = new THREE.Points(g, starMat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  sky.add(pts);
  const lp = [];
  for (const id in etat.DATA.lines)
    for (const seg of etat.DATA.lines[id])
      for (let i = 0; i < seg.length - 1; i++) {
        const a = eqVec(seg[i][0], seg[i][1], 50),
          b = eqVec(seg[i + 1][0], seg[i + 1][1], 50);
        lp.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  etat.lines = new THREE.LineSegments(lg, lineMat);
  etat.lines.frustumCulled = false;
  etat.lines.renderOrder = 2;
  sky.add(etat.lines);
  const mg = new THREE.BufferGeometry();
  mg.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      etat.messier.flatMap(m => eqVec(m.ra, m.dec, 50).toArray()),
      3,
    ),
  );
  const mm = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPR: { value: PR }, uDay: starMat.uniforms.uDay, uS: starMat.uniforms.uS },
    vertexShader: MESSIER_VERTEX,
    fragmentShader: MESSIER_FRAGMENT,
  });
  const mp = new THREE.Points(mg, mm);
  mp.frustumCulled = false;
  mp.renderOrder = 3;
  sky.add(mp);
  makeLabels();
  buildSearch();
  etat.ready = true;
}
export function updateFrame(date) {
  const t = orient(date);
  sky.matrix.copy(M);
  sky.matrixWorldNeedsUpdate = true;
  if (
    Math.abs(date - etat.lastBodyT) > (etat.playing ? 1 : 15000) ||
    performance.now() - etat.lastBodyReal > 1000
  ) {
    etat.lastBodyT = +date;
    etat.lastBodyReal = performance.now();
    updateBodies(t);
  }
}
function updateBodies(t) {
  const pa = pGeo.attributes.position.array,
    sa = pGeo.attributes.aS.array;
  computeBodies(t);
  BODIES.forEach((b, i) => {
    if (i >= 2) {
      const j = i - 2;
      pa[j * 3] = b.world.x * 40;
      pa[j * 3 + 1] = b.world.y * 40;
      pa[j * 3 + 2] = b.world.z * 40;
      sa[j] = Math.max(4, Math.min(24, 10 - 2.6 * b.mag));
    }
  });
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.aS.needsUpdate = true;
  etat.sunWorld.copy(BODIES[0].world);
  bgMat.uniforms.uSun.value.copy(etat.sunWorld);
  groundMat.uniforms.uSun.value.copy(etat.sunWorld);
  const day = Math.min(1, Math.max(0, (etat.sunWorld.y + 0.12) / 0.2));
  starMat.uniforms.uDay.value = Math.pow(day, 0.7) * 0.97;
  ptMat.uniforms.uDay.value = day;
  moonMat.uniforms.uDay.value = day;
}
export function placeDisc(mesh, dir, angDeg, R, k) {
  mesh.position.copy(dir).multiplyScalar(R);
  mesh.quaternion.copy(camera.quaternion);
  mesh.scale.setScalar(R * Math.tan(angDeg * D2R) * k);
}
export function showConsLines(id) {
  if (etat.selLines) {
    sky.remove(etat.selLines);
    etat.selLines.geometry.dispose();
    etat.selLines = null;
  }
  if (!id || !etat.DATA.lines[id]) return;
  const lp = [];
  for (const seg of etat.DATA.lines[id])
    for (let i = 0; i < seg.length - 1; i++) {
      const a = eqVec(seg[i][0], seg[i][1], 50),
        b = eqVec(seg[i + 1][0], seg[i + 1][1], 50);
      lp.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  etat.selLines = new THREE.LineSegments(g, selLineMat);
  etat.selLines.frustumCulled = false;
  etat.selLines.renderOrder = 25;
  sky.add(etat.selLines);
}
export function updateSats(date) {
  if (!etat.sats.length) {
    sGeo.setDrawRange(0, 0);
    return;
  }
  if (etat.satFrame++ % 2) return;
  const s = sunEci(date),
    pa = sGeo.attributes.position.array,
    la = sGeo.attributes.aL.array;
  let n = 0;
  for (const o of etat.sats) {
    const l = satLook(o, date);
    o.vis = null;
    if (!l || l.el < -0.02 || !LAYERS.sats) continue;
    o.lit = litBySun(l.p, s);
    o.h = l.h;
    o.vis = true;
    o.world.set(Math.sin(l.az) * Math.cos(l.el), Math.sin(l.el), -Math.cos(l.az) * Math.cos(l.el));
    if (!o.main && !o.lit) continue;
    pa[n * 3] = o.world.x * 40;
    pa[n * 3 + 1] = o.world.y * 40;
    pa[n * 3 + 2] = o.world.z * 40;
    la[n] = o.main ? (o.lit ? 2 : 1.6) : 1;
    n++;
  }
  sGeo.setDrawRange(0, n);
  sGeo.attributes.position.needsUpdate = true;
  sGeo.attributes.aL.needsUpdate = true;
}
export function resize() {
  if (renderer) renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
