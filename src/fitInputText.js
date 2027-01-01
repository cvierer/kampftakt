/**
 * Verkleinert die Schrift eines Eingabefelds nur dann, wenn der Text sonst
 * nicht hineinpasst (z. B. TP „2W20+10“). Passt er, gilt die CSS-Größe.
 */

let canvasContext

/** Textbreite in px; `null`, wenn die Umgebung nicht messen kann. */
function measureWithCanvas(text, style) {
  if (canvasContext === undefined) {
    canvasContext = document.createElement('canvas').getContext?.('2d') ?? null
  }
  if (!canvasContext) return null
  canvasContext.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const spacing = parseFloat(style.letterSpacing) || 0
  return canvasContext.measureText(text).width + spacing * text.length
}

/**
 * @param {HTMLInputElement} inp
 * @param {(text: string, style: CSSStyleDeclaration) => number | null} [measure]
 */
export function fitInputText(inp, measure = measureWithCanvas) {
  inp.style.removeProperty('font-size')
  if (!inp.value) return
  const style = getComputedStyle(inp)
  const available =
    inp.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0)
  // Noch nicht im Layout: der ResizeObserver holt das nach.
  if (!(available > 0)) return
  const width = measure(inp.value, style)
  const size = parseFloat(style.fontSize)
  if (!(width > available) || !(size > 0)) return
  const fitted = Math.floor(((size * available) / width) * 10) / 10
  inp.style.setProperty('font-size', `${fitted}px`)
}

/**
 * Hält die Schrift passend: beim Tippen, bei jedem Setzen von `value` durch den
 * Code, bei Größenänderungen und nach dem Laden der Webfonts.
 *
 * @param {HTMLInputElement} inp
 * @param {Parameters<typeof fitInputText>[1]} [measure]
 */
export function keepInputTextFitting(inp, measure) {
  const native = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(inp),
    'value'
  )
  const fit = () => fitInputText(inp, measure)
  Object.defineProperty(inp, 'value', {
    configurable: true,
    get() {
      return native.get.call(this)
    },
    set(next) {
      native.set.call(this, next)
      fit()
    },
  })
  inp.addEventListener('input', fit)
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(inp)
  void document.fonts?.ready?.then(fit)
}
