// @ts-check
/** Villes proposées et lieu par défaut selon le fuseau horaire. */

/* ---------- Lieux ---------- */
/** Villes : nom, pays, latitude, longitude. @type {[string,string,number,number][]} */
export const CITIES = [
  ['Douala', 'Cameroun', 4.05, 9.7],
  ['Yaoundé', 'Cameroun', 3.87, 11.52],
  ['Bafoussam', 'Cameroun', 5.48, 10.42],
  ['Paris', 'France', 48.857, 2.352],
  ['Lyon', 'France', 45.76, 4.84],
  ['Marseille', 'France', 43.3, 5.37],
  ['Toulouse', 'France', 43.6, 1.44],
  ['Lille', 'France', 50.63, 3.06],
  ['Bruxelles', 'Belgique', 50.85, 4.35],
  ['Genève', 'Suisse', 46.2, 6.14],
  ['Montréal', 'Canada', 45.5, -73.57],
  ['Québec', 'Canada', 46.81, -71.21],
  ['Abidjan', "Côte d'Ivoire", 5.36, -4.01],
  ['Dakar', 'Sénégal', 14.69, -17.44],
  ['Kinshasa', 'RD Congo', -4.32, 15.31],
  ['Brazzaville', 'Congo', -4.26, 15.24],
  ['Libreville', 'Gabon', 0.39, 9.45],
  ['Lomé', 'Togo', 6.13, 1.22],
  ['Cotonou', 'Bénin', 6.37, 2.39],
  ['Bamako', 'Mali', 12.64, -8],
  ['Ouagadougou', 'Burkina Faso', 12.37, -1.52],
  ['Lagos', 'Nigeria', 6.52, 3.38],
  ['Casablanca', 'Maroc', 33.57, -7.59],
  ['Tunis', 'Tunisie', 36.8, 10.18],
  ['Alger', 'Algérie', 36.75, 3.06],
  ['Antananarivo', 'Madagascar', -18.88, 47.51],
  ['Saint-Denis', 'La Réunion', -20.88, 55.45],
  ['Fort-de-France', 'Martinique', 14.6, -61.07],
  ['Pointe-à-Pitre', 'Guadeloupe', 16.24, -61.53],
  ['Cayenne', 'Guyane', 4.92, -52.31],
  ['Nouméa', 'Nouvelle-Calédonie', -22.27, 166.44],
  ['Papeete', 'Polynésie', -17.53, -149.57],
  ['Londres', 'Royaume-Uni', 51.5, -0.12],
  ['New York', 'États-Unis', 40.71, -74.0],
  ['Johannesburg', 'Afrique du Sud', -26.2, 28.05],
  ['Sydney', 'Australie', -33.87, 151.21],
];
/** Fuseau horaire -> nom de la ville proposée par défaut
 * (nom, et non position dans CITIES : ajouter une ville ne décale rien). @type {Record<string,string>} */
export const TZ_CITY = {
  'Africa/Douala': 'Douala',
  'Europe/Paris': 'Paris',
  'Europe/Brussels': 'Bruxelles',
  'Europe/Zurich': 'Genève',
  'America/Montreal': 'Montréal',
  'America/Toronto': 'Montréal',
  'America/Quebec': 'Québec',
  'Africa/Abidjan': 'Abidjan',
  'Africa/Dakar': 'Dakar',
  'Africa/Kinshasa': 'Kinshasa',
  'Africa/Brazzaville': 'Brazzaville',
  'Africa/Libreville': 'Libreville',
  'Africa/Lome': 'Lomé',
  'Africa/Porto-Novo': 'Cotonou',
  'Africa/Bamako': 'Bamako',
  'Africa/Ouagadougou': 'Ouagadougou',
  'Africa/Lagos': 'Lagos',
  'Africa/Casablanca': 'Casablanca',
  'Africa/Tunis': 'Tunis',
  'Africa/Algiers': 'Alger',
  'Indian/Antananarivo': 'Antananarivo',
  'Indian/Reunion': 'Saint-Denis',
  'America/Martinique': 'Fort-de-France',
  'America/Guadeloupe': 'Pointe-à-Pitre',
  'America/Cayenne': 'Cayenne',
  'Pacific/Noumea': 'Nouméa',
  'Pacific/Tahiti': 'Papeete',
  'Europe/London': 'Londres',
  'America/New_York': 'New York',
  'Africa/Johannesburg': 'Johannesburg',
  'Australia/Sydney': 'Sydney',
};
/** Lieu par défaut : la ville du fuseau horaire (celui du navigateur si z est absent), Paris sinon.
 * @param {string} [z] @returns {{name:string,lat:number,lon:number}} */
export function defaultPlace(z) {
  let name = 'Paris';
  try {
    z = z ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (z && Object.hasOwn(TZ_CITY, z)) name = TZ_CITY[z];
  } catch (e) {}
  const c = CITIES.find(c => c[0] === name) || CITIES[3];
  return { name: c[0], lat: c[2], lon: c[3] };
}
