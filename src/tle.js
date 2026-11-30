// @ts-check
/** Choix des orbites des satellites, sans DOM ni réseau réel (testé sous Node) :
 * cache de moins de 6 h, sinon CelesTrak (8 s au plus), sinon le cache même ancien, plutôt qu'un ciel sans stations. */

/** Durée pendant laquelle le cache est pris sans demander au réseau. */
export const TLE_FRESH_MS = 6 * 3600e3;
/** Au-delà, on abandonne la requête (réseau très lent ou coupé sans le dire) et on garde l'ancien cache. */
export const TLE_TIMEOUT_MS = 8000;

/**
 * @typedef {{t:number, d:string}} TleCache
 * @typedef {{txt:string|null, t:number, src:'cache'|'reseau'|'ancien'|null}} TleChoice
 * @param {TleCache|null} cache orbites gardées (texte et date de téléchargement)
 * @param {(signal: AbortSignal) => Promise<string>} fetchText télécharge le texte TLE (rejette en cas d'échec)
 * @param {{now?:number, timeoutMs?:number}} [o]
 * @returns {Promise<TleChoice>}
 */
export async function chooseTle(cache, fetchText, { now = Date.now(), timeoutMs = TLE_TIMEOUT_MS } = {}) {
  if (cache && now - cache.t >= 0 && now - cache.t < TLE_FRESH_MS)
    return { txt: cache.d, t: cache.t, src: 'cache' };
  const ctl = new AbortController();
  /** @type {ReturnType<typeof setTimeout>|undefined} */
  let timer;
  try {
    const txt = await Promise.race([
      fetchText(ctl.signal),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          ctl.abort();
          reject(new Error('délai dépassé'));
        }, timeoutMs);
      }),
    ]);
    if (typeof txt !== 'string' || !/^1 \d{5}/m.test(txt)) throw new Error('réponse sans orbite');
    return { txt, t: now, src: 'reseau' };
  } catch {
    return cache ? { txt: cache.d, t: cache.t, src: 'ancien' } : { txt: null, t: 0, src: null };
  } finally {
    clearTimeout(timer);
  }
}

/** Âge des orbites en mots (« 7 h », « 2 jours ») ; null si elles ont moins de 6 h. */
export function tleAge(t, now = Date.now()) {
  if (!t) return null;
  const h = (now - t) / 3600e3;
  if (!(h >= 6)) return null;
  if (h < 48) return Math.round(h) + ' h';
  return Math.round(h / 24) + ' jours';
}
