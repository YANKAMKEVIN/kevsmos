// @ts-check
/** Appli installable et hors ligne : enregistre le service worker (sw.js, à la racine du site). */

/**
 * Enregistre le service worker si le navigateur le permet (https ou localhost).
 * Sans lui, l'appli marche comme avant, mais seulement avec du réseau.
 * @param {Navigator} [nav] @param {Location} [loc]
 * @returns {Promise<boolean>} vrai si l'enregistrement a réussi
 */
export async function registerOffline(nav = navigator, loc = location) {
  if (!nav || !('serviceWorker' in nav) || !/^https?:$/.test(loc.protocol)) return false;
  try {
    await nav.serviceWorker.register('sw.js');
    return true;
  } catch {
    return false;
  }
}
