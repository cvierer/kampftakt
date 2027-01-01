/**
 * Markiert das Dokument für die Spielleitung. Die Kampfsteuerung in der
 * Kopfzeile und das Einstellungszahnrad sind ohne diese Klasse ausgeblendet.
 *
 * @param {boolean} isGm
 */
export function syncGmRoleClass(isGm) {
  document.documentElement.classList.toggle('v4-is-gm', Boolean(isGm))
}
