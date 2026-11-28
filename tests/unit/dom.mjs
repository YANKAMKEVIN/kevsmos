// Faux navigateur pour tester l'interface sous Node (happy-dom) : la vraie page index.html (sans ses scripts),
// les bibliothèques de calcul, le catalogue, puis les vrais modules d'interface. three.js est importé
// depuis node_modules ; aucun moteur WebGL n'est créé (createRenderer n'est appelé que par main.js).
// Chaque fichier de test tourne dans son propre processus : un faux navigateur neuf par fichier.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { Window } from 'happy-dom';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');

/** Monte le faux navigateur et charge les modules ; options : stockage initial, taille d'écran. */
export async function bootDom({ storage = {}, width = 1280, height = 800 } = {}) {
  globalThis.window = globalThis;
  for (const f of ['lib/astronomy.browser.min.js', 'lib/satellite.min.js', 'data/histoires.js'])
    vm.runInThisContext(read(f), { filename: f });

  const win = new Window({ url: 'http://127.0.0.1/index.html', width, height });
  const html = read('index.html');
  win.document.body.innerHTML = html
    .slice(html.indexOf('<body>') + 6, html.indexOf('</body>'))
    .replace(/<script[\s\S]*?<\/script>/g, '');
  for (const [k, v] of Object.entries(storage)) win.localStorage.setItem(k, v);

  const share = [
    'document',
    'localStorage',
    'innerWidth',
    'innerHeight',
    'devicePixelRatio',
    'matchMedia',
    'screen',
    'HTMLElement',
    'HTMLCanvasElement',
    'Event',
    'KeyboardEvent',
    'PointerEvent',
    'WheelEvent',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ];
  for (const k of share) Object.defineProperty(globalThis, k, { configurable: true, get: () => win[k] });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: win.navigator });
  globalThis.addEventListener = win.addEventListener.bind(win);
  globalThis.removeEventListener = win.removeEventListener.bind(win);
  globalThis.dispatchEvent = win.dispatchEvent.bind(win);
  globalThis.window = globalThis;
  globalThis.happyWindow = win;

  const m = {
    util: await import('../../src/util.js'),
    state: await import('../../src/state.js'),
    save: await import('../../src/save.js'),
    astro: await import('../../src/astro.js'),
    catalog: await import('../../src/catalog.js'),
    camera: await import('../../src/camera.js'),
    scene: await import('../../src/scene.js'),
    controls: await import('../../src/controls.js'),
    panels: await import('../../src/panels.js'),
    pick: await import('../../src/pick.js'),
    search: await import('../../src/search.js'),
    labels: await import('../../src/labels.js'),
    timebar: await import('../../src/timebar.js'),
    sats: await import('../../src/sats.js'),
  };
  const { etat } = m.state;
  etat.DATA = JSON.parse(read('data/sky.json'));
  m.scene.build();
  m.scene.updateFrame(m.astro.simDate()); // positions du Soleil, de la Lune et des planètes, comme la 1re image
  m.scene.resize();
  m.controls.lookYP();
  m.camera.camera.updateMatrixWorld();
  return { ...m, etat, win, $: s => win.document.querySelector(s) };
}

/** Clic sur un élément (événement qui remonte, comme un vrai clic). */
export const click = el => el.dispatchEvent(new happyWindow.MouseEvent('click', { bubbles: true }));
/** Saisie dans un champ, avec l'événement input. */
export function type(el, value) {
  el.value = value;
  el.dispatchEvent(new happyWindow.Event('input', { bubbles: true }));
}
/** Appui sur une touche du clavier, envoyé depuis l'élément (par défaut le corps de la page). */
export const key = (k, el = happyWindow.document.body) =>
  el.dispatchEvent(new happyWindow.KeyboardEvent('keydown', { key: k, bubbles: true }));
/** Laisse passer les minuteurs courts (focus différé, messages). */
export const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
