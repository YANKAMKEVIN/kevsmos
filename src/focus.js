// @ts-check
/** Clavier : focus dans les fenêtres (panneaux et fiche). À l'ouverture, le focus entre dans la fenêtre ;
 * Tab y reste ; à la fermeture, il revient sur le bouton qui l'avait ouverte. */

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Éléments atteignables au clavier dans `root`, dans l'ordre (ceux qui sont affichés).
 * @param {Element} root @returns {HTMLElement[]} */
export function focusables(root) {
  return /** @type {HTMLElement[]} */ ([...root.querySelectorAll(FOCUSABLE)]).filter(
    e => e.getClientRects().length > 0 && !e.closest('[inert]'),
  );
}

/** @type {HTMLElement|null} */
let opener = null;

/** Retient l'élément qui a le focus (le bouton qui ouvre une fenêtre), sauf s'il est déjà dans une fenêtre. */
export function rememberOpener() {
  const a = /** @type {HTMLElement|null} */ (document.activeElement);
  if (a && a !== document.body && !a.closest('.panel, #sheet')) opener = a;
}

/** Rend le focus au bouton retenu s'il est encore affiché ; sinon ne fait rien. */
export function restoreFocus() {
  const o = opener;
  opener = null;
  if (o && o.isConnected && o.getClientRects().length > 0 && !o.closest('[inert]')) o.focus();
}

/** Garde Tab et Maj+Tab dans `root` : du dernier élément on revient au premier, et inversement.
 * @param {KeyboardEvent} e @param {Element} root @returns {boolean} vrai si l'appui a été pris */
export function trapTab(e, root) {
  if (e.key !== 'Tab') return false;
  const f = focusables(root);
  if (!f.length) return false;
  const first = f[0],
    last = f[f.length - 1],
    a = document.activeElement;
  const inside = a instanceof HTMLElement && root.contains(a);
  if (!inside || (e.shiftKey ? a === first : a === last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
    return true;
  }
  return false;
}
