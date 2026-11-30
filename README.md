# Kevsmos

**Lève ton téléphone vers le ciel. Kevsmos te raconte ce que tu vois.**

Un planétarium de poche, en français, dans le navigateur. Le ciel est calculé pour ton lieu et l'heure exacte : étoiles, constellations, planètes, Lune et Soleil, Voie lactée, et les stations spatiales qui passent au-dessus de toi.

## Ce que fait l'appli

- **Pointer mon téléphone** : la boussole et les capteurs du téléphone orientent le ciel comme une fenêtre. Sur ordinateur ou sans boussole, on explore au doigt ou à la souris (glisser, pincer ou molette pour zoomer, flèches du clavier).
- **Toucher un astre** ouvre sa fiche : son histoire (mythologie et faits astronomiques), sa hauteur et sa direction, son éclat, sa distance, ses heures de lever et de coucher. La Lune donne sa phase et la prochaine pleine lune.
- **Chercher** : Lune, planètes, étoiles nommées, 88 constellations, objets de Messier, ISS et Tiangong. « Viser » tourne la caméra vers l'astre, ou une flèche guide si on est en mode boussole.
- **Voyager dans le temps** : de 12 heures en arrière à 12 heures en avant, en accéléré.
- **Au clavier** : Tab parcourt les boutons, Entrée dans la recherche ouvre le premier résultat, Échap ferme le panneau puis la fiche ; le focus reste dans un panneau ouvert et revient ensuite sur le bouton qui l'a ouvert.
- **Lieu** : ta position, ou une ville de la liste (Douala, Yaoundé, Paris, Montréal, Dakar…). Par défaut, la ville de ton fuseau horaire.
- **Calques** : tracés des constellations, noms, Voie lactée, sol opaque, satellites.

## Lancer l'appli

Les modules JavaScript ne s'ouvrent pas en `file://` : lancez `npm start` puis ouvrez http://localhost:8000 (ou jouez en ligne sur GitHub Pages).

## Sans réseau

Kevsmos s'installe comme une appli (« Ajouter à l'écran d'accueil ») et marche ensuite sans réseau, sous un ciel de campagne : après une première visite, tous ses fichiers sont gardés par le service worker (`sw.js`). En ligne, il prend toujours la dernière version ; sans réseau, ou si le réseau tarde plus de 3 secondes, il sert la copie gardée. Les orbites des satellites sont redemandées toutes les 6 heures ; sans réseau, ou si CelesTrak ne répond pas en 8 secondes, l'appli garde les dernières reçues et la fiche de la station indique leur âge (« Orbite datée de 3 jours, position approchée »). Hors ligne, les polices du système remplacent celles de Google Fonts.

## Technique

- Modules ES sans étape de construction, dans `src/` (fichiers de moins de 400 lignes, mis en forme par Prettier : `npm run format`). Les shaders GLSL sont dans `src/shaders/`.
- three.js, Astronomy Engine et satellite.js sont des dépendances npm (versions épinglées dans `package.json`) importées comme modules : `import { Vector3 } from 'three'`, `import * as Astronomy from 'astronomy-engine'`. La carte d'imports de `index.html` les fait pointer vers `lib/`, copies faites par `npm run vendor` (three.js tel quel ; les deux autres minifiés par esbuild, version épinglée). Un test refait les copies et vérifie qu'elles sont identiques ; sous Node, les tests appliquent la même carte d'imports (`tests/unit/carte-imports.mjs`) et chargent donc les fichiers servis. GitHub Pages sert le dépôt tel quel, sans construction.
- `src/astro.js`, `src/catalog.js`, `src/searchCore.js`, `src/places.js`, `src/tle.js` et `src/loop.js` : calculs du ciel, catalogue, recherche, lieux, orbites et rythme du rendu, sans DOM ni WebGL, testés sous Node. `src/scene.js` : rendu WebGL ; `src/labels.js`, `src/controls.js`, `src/pick.js`, `src/search.js`, `src/panels.js`, `src/timebar.js`, `src/sats.js` : interface.
- Typage `// @ts-check` et JSDoc, vérifié par `npm run types` (TypeScript strict).

## Économie d'énergie (mobile)

- Densité de pixels plafonnée : 2 sur ordinateur, 1,5 sur écran tactile (`src/loop.js`).
- Rendu à la demande : pleine cadence quand la caméra, le temps ou la boussole bougent ; sinon 10 images par seconde (le scintillement des étoiles), ou une par seconde si le système demande moins d'animations.
- Onglet caché : la boucle s'arrête complètement et repart au retour.
- Aucune allocation par image dans la boucle (vecteurs réutilisés) ; boussole et inertie au même rythme quelle que soit la cadence.
- Poids au démarrage : three.js r159 en module (653 Ko, ~165 Ko compressé par GitHub Pages), Astronomy Engine (104 Ko), satellite.js (23 Ko), catalogue (220 Ko, préchargé en parallèle). Un test garde ces poids sous surveillance.
- Sans WebGL, l'accueil le dit clairement au lieu d'afficher une page vide.

## Visuels

Les 13 visuels du dossier `art/` ont été peints avec Codex (prompts dans `tools/art/prompts.json`) :
la nuit sous la Voie lactée de l'accueil, et une image pour la fiche du Soleil, de la Lune, des 7 planètes,
de l'ISS, des étoiles et des objets de Messier (`src/art.js`). Le ciel lui-même reste calculé et dessiné en WebGL.

## Sauvegarde

Le lieu et les calques sont gardés dans `localStorage`, clé `kevsmos.sauvegarde`, avec un numéro de version. Une sauvegarde abîmée ou venant d'une version plus récente est mise de côté (`kevsmos.sauvegarde.abimee`) et l'appli repart des valeurs par défaut. L'ancien format (`kevsmos.place`, `kevsmos.layers`) est repris une fois puis effacé. Les orbites des satellites sont gardées en cache (`kevsmos.tle`) : redemandées après 6 heures, gardées tant que le réseau manque.

## Tests

```bash
npm install
npx playwright install chromium   # une fois
npm run types    # typage
npm run format:check  # mise en forme (refuse le code compacté)
npm run unit     # positions comparées aux références (Meeus, Hipparcos, saisons et lunes 2026), lever et coucher,
                 # coordonnées, satellites (TLE figés), orbites hors ligne, recherche, lieux, fiches, sauvegarde, rythme du rendu,
                 # structure du code, service worker (faux cache), interface sous faux DOM (happy-dom)
npm run smoke    # fumée sur ordinateur, iPhone SE et Pixel 7
npm run partie   # parcours complet à une date fixe : recherche, visée, toucher une planète, lieu, calques, temps, rechargement, iPhone SE
npm run capteurs # Pixel 7 au doigt sans boussole et position refusée, position acceptée, boussole simulée ou refusée,
                 # ciel réellement dessiné, rendu à la demande, onglet caché, navigateur sans WebGL
npm run clavier  # clavier seul (accueil, recherche, fiche, calques, lieu : focus et Échap), boutons de 44 px
                 # et curseur du temps au doigt sur iPhone SE et Pixel 7 debout et couché ; sur petit téléphone
                 # (iPhone SE debout et couché, 320 px) : résultats de recherche jamais tassés, aucune étiquette
                 # sur le nom de l'appli, message éphémère au-dessus de la fiche ouverte
npm run horsligne # appli installée puis réseau coupé et serveur arrêté (ordinateur et Pixel 7),
                 # orbites de 3 jours hors ligne, CelesTrak qui ne répond jamais
npm test         # tout
```

La CI GitHub (`.github/workflows/tests.yml`) lance tout sur chaque PR ; captures dans `test-results/`.

## À décider par Kevin

- three.js allégé (ne garder que ce qui sert) : demande une étape de construction et une publication Pages par GitHub Actions.
- Âge maximal des orbites de satellites gardées hors ligne avant de cacher les stations (aujourd'hui : gardées et datées dans la fiche).
- Fiche d'un astre au nom long sur petit téléphone (« Station spatiale internationale ») : le titre passe sous l'image ; le garder ainsi ou mettre l'image sous le titre pour toutes les fiches.

## Données et licences

Catalogue d'étoiles Hipparcos et tracés des constellations via d3-celestial (BSD), positions par Astronomy Engine (MIT), orbites CelesTrak et satellite.js (MIT), three.js (MIT). Voir `licences/`.
