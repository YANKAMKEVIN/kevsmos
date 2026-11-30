// Sous Node, les modules de src/ importent 'three', 'astronomy-engine' et 'satellite.js' comme dans la page :
// ce crochet applique la carte d'imports de index.html, pour que les tests chargent exactement les copies
// servies dans lib/ (et non les paquets de node_modules). Chargé par `node --import` (voir package.json).
import { register } from 'node:module';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const html = readFileSync(new URL('index.html', root), 'utf8');
const imports = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports;
const map = Object.fromEntries(Object.entries(imports).map(([k, v]) => [k, new URL(v, root).href]));

register(
  'data:text/javascript,' +
    encodeURIComponent(
      `const map = ${JSON.stringify(map)};
export async function resolve(spec, ctx, next) {
  return map[spec] ? { url: map[spec], shortCircuit: true, format: 'module' } : next(spec, ctx);
}`,
    ),
);
