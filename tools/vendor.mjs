// Copie three.js (dépendance npm, version épinglée dans package.json) dans lib/ :
// GitHub Pages sert le dépôt tel quel, sans étape de construction ni node_modules.
// La page l'importe comme module grâce à la carte d'imports de index.html ('three' → lib/three.module.min.js).
// Un test unitaire vérifie que la copie est identique au paquet installé.
import { copyFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
export const VENDOR = [['node_modules/three/build/three.module.min.js', 'lib/three.module.min.js']];

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const [from, to] of VENDOR) {
    copyFileSync(new URL(from, root), new URL(to, root));
    console.log(`${from} → ${to}`);
  }
}
