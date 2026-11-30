// Copie les bibliothèques (dépendances npm, versions épinglées dans package.json) dans lib/ :
// GitHub Pages sert le dépôt tel quel, sans étape de construction ni node_modules.
// La page les importe comme modules grâce à la carte d'imports de index.html
// ('three' → lib/three.module.min.js, 'astronomy-engine' → lib/astronomy.module.min.js,
// 'satellite.js' → lib/satellite.module.min.js).
// three.js publie déjà son module minifié : il est copié tel quel. Astronomy Engine et satellite.js ne publient
// leur module ES qu'en clair : il est minifié par esbuild (version épinglée, résultat reproductible).
// Un test unitaire refait l'opération et vérifie que les copies servies sont identiques.
import { readFileSync, writeFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const root = new URL('..', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');

/** @type {{from:string, to:string, pkg:string, minify:boolean}[]} */
export const VENDOR = [
  {
    from: 'node_modules/three/build/three.module.min.js',
    to: 'lib/three.module.min.js',
    pkg: 'three',
    minify: false,
  },
  {
    from: 'node_modules/astronomy-engine/esm/astronomy.js',
    to: 'lib/astronomy.module.min.js',
    pkg: 'astronomy-engine',
    minify: true,
  },
  {
    from: 'node_modules/satellite.js/dist/satellite.es.js',
    to: 'lib/satellite.module.min.js',
    pkg: 'satellite.js',
    minify: true,
  },
];

/** Contenu attendu de la copie servie (Buffer). */
export function vendored({ from, pkg, minify }) {
  if (!minify) return readFileSync(new URL(from, root));
  const meta = JSON.parse(read(`node_modules/${pkg}/package.json`));
  const banner = `/*! ${pkg} ${meta.version} | licence ${meta.license} | ${meta.homepage || meta.repository?.url || ''} */`;
  const out = transformSync(read(from), {
    minify: true,
    format: 'esm',
    target: 'es2020',
    legalComments: 'none',
    banner,
  });
  return Buffer.from(out.code);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const v of VENDOR) {
    const buf = vendored(v);
    writeFileSync(new URL(v.to, root), buf);
    console.log(`${v.from} → ${v.to} (${(buf.length / 1024).toFixed(0)} Ko)`);
  }
}
