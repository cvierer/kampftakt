/**
 * Ja/Nein-Abfrage als eigenes Overlay (ohne `window.confirm`).
 * Escape und Klick auf den Hintergrund zählen als „Nein“.
 */

const BACKDROP_CLASS = 'kampf-confirm-backdrop'

export function isConfirmDialogOpen() {
  return Boolean(document.querySelector(`.${BACKDROP_CLASS}`))
}

/**
 * @param {string} message
 * @returns {Promise<boolean>} `true` nur bei „Ja“
 */
export function askYesNo(message) {
  return askChoice(message, [
    { label: 'Ja', value: true, primary: true, attr: 'data-confirm-yes' },
    { label: 'Nein', value: false, focus: true, attr: 'data-confirm-no' },
  ]).then((answer) => answer === true)
}

/**
 * Abfrage mit frei benannten Knöpfen. Escape und Klick auf den Hintergrund
 * liefern `null`.
 *
 * @template T
 * @param {string} message
 * @param {{ label: string, value: T, primary?: boolean, focus?: boolean, attr?: string }[]} choices
 * @returns {Promise<T | null>}
 */
export function askChoice(message, choices) {
  if (isConfirmDialogOpen()) return Promise.resolve(null)

  const backdrop = document.createElement('div')
  backdrop.className = BACKDROP_CLASS
  backdrop.innerHTML = `
    <div class="kampf-confirm" role="alertdialog" aria-modal="true" aria-describedby="kampf-confirm-text">
      <p class="kampf-confirm__text" id="kampf-confirm-text"></p>
      <div class="kampf-confirm__actions"></div>
    </div>
  `
  backdrop.querySelector('.kampf-confirm__text').textContent = message
  const actions = backdrop.querySelector('.kampf-confirm__actions')
  const previousFocus = document.activeElement

  return new Promise((resolve) => {
    const close = (answer) => {
      document.removeEventListener('keydown', onKeyDown, true)
      backdrop.remove()
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
      resolve(answer)
    }
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close(null)
    }

    let focusTarget = null
    for (const choice of choices) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = choice.primary ? 'btn btn--primary' : 'btn'
      btn.textContent = choice.label
      if (choice.attr) btn.setAttribute(choice.attr, '')
      btn.addEventListener('click', () => close(choice.value))
      if (choice.focus) focusTarget = btn
      actions.appendChild(btn)
    }
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(null)
    })
    document.addEventListener('keydown', onKeyDown, true)
    document.body.appendChild(backdrop)
    focusTarget?.focus()
  })
}
