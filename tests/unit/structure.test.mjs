// Structure du code : fichiers courts, lignes lisibles, bibliothèques importées comme modules (plus de variable globale).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
/** Tous les fichiers .js de src/, sous-dossiers compris. */
const SRC = readdirSync(new URL('src/', root), { recursive: true })
  .map(String)
  .filter(f => f.endsWith('.js'))
  .map(f => 'src/' + f.replace(/\\/g, '/'));

test('code : aucun fichier de plus de 400 lignes', () => {
  assert.ok(SRC.length >= 20, `${SRC.length} fichiers`);
  for (const f of SRC) {
    const n = read(f).split('\n').length;
    assert.ok(n <= 400, `${f} : ${n} lignes`);
  }
});

test('code : aucune ligne de plus de 150 caractères (plus de code compacté)', () => {
  for (const f of SRC)
    read(f)
      .split('\n')
      .forEach((l, i) => assert.ok(l.length <= 150, `${f}:${i + 1} : ${l.length} caractères`));
});

test('code : chaque module est vérifié par TypeScript (// @ts-check)', () => {
  for (const f of SRC) assert.match(read(f), /^\/\/ @ts-check/, f);
});

test('shaders : dans src/shaders/, une instruction par ligne', () => {
  const scene = read('src/scene.js');
  assert.doesNotMatch(scene, /gl_FragColor|gl_Position/, 'plus de GLSL dans scene.js');
  for (const f of SRC.filter(f => f.startsWith('src/shaders/')))
    for (const l of read(f).split('\n')) assert.ok((l.match(/;/g) || []).length <= 3, `${f} : ${l.trim()}`);
});

test('three.js : module importé (carte d’imports), plus de variable globale THREE', () => {
  for (const f of SRC) {
    const code = read(f);
    if (/\bTHREE\./.test(code))
      assert.match(code, /import \* as THREE from 'three';/, `${f} : THREE sans import`);
  }
  const html = read('index.html');
  assert.doesNotMatch(html, /three\.min\.js/, 'plus de balise <script> classique pour three.js');
  const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]);
  assert.equal(map.imports.three, './lib/three.module.min.js');
  assert.ok(
    html.indexOf('type="importmap"') < html.indexOf('rel="modulepreload"'),
    'la carte avant les modules',
  );
  const usesThree = SRC.filter(f => /from 'three'/.test(read(f)));
  assert.ok(usesThree.length >= 5, usesThree.join(', '));
  assert.doesNotMatch(read('src/globals.d.ts'), /declare const THREE/);
});

test('bibliothèques : chaque copie servie (lib/) correspond au paquet npm installé, à la version épinglée', async () => {
  const { VENDOR, vendored } = await import('../../tools/vendor.mjs');
  const pkg = JSON.parse(read('package.json'));
  assert.deepEqual(
    VENDOR.map(v => v.pkg).sort(),
    Object.keys(pkg.dependencies).sort(),
    'toute dépendance est copiée dans lib/',
  );
  for (const v of VENDOR) {
    const meta = JSON.parse(read(`node_modules/${v.pkg}/package.json`));
    assert.equal(meta.version, pkg.dependencies[v.pkg], `${v.pkg} : version installée = version épinglée`);
    assert.ok(
      readFileSync(new URL(v.to, root)).equals(vendored(v)),
      `${v.to} : lancer npm run vendor après une mise à jour de ${v.pkg}`,
    );
  }
});

test('Astronomy Engine et satellite.js : modules importés, plus de balise <script> ni de variable globale', () => {
  const html = read('index.html');
  const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]);
  assert.equal(map.imports['astronomy-engine'], './lib/astronomy.module.min.js');
  assert.equal(map.imports['satellite.js'], './lib/satellite.module.min.js');
  for (const f of Object.values(map.imports)) {
    assert.ok(existsSync(new URL(f, root)), f);
    assert.match(
      html,
      new RegExp(`<link rel="modulepreload" href="${f.slice(2).replace(/\./g, '\\.')}">`),
      `${f} préchargé`,
    );
  }
  assert.doesNotMatch(html, /<script src="lib\//, 'plus aucune bibliothèque en script classique');
  assert.doesNotMatch(read('src/globals.d.ts'), /declare const (Astronomy|satellite)/);
  for (const f of SRC) {
    const code = read(f).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    if (/\bAstronomy\b/.test(code)) assert.match(code, /import \* as Astronomy from 'astronomy-engine';/, f);
    if (/\bsatellite\./.test(code)) assert.match(code, /import \* as satellite from 'satellite.js';/, f);
  }
});
