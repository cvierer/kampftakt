// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { keepInputTextFitting } from './fitInputText.js'

/** 10 px je Zeichen bei 20 px Schrift, Feld 50 px breit. */
const measure = (text) => text.length * 10

function mount() {
  const inp = document.createElement('input')
  inp.style.fontWeight = '800'
  document.body.appendChild(inp)
  Object.defineProperty(inp, 'clientWidth', { value: 50 })
  const sheet = document.createElement('style')
  sheet.textContent = 'input { font-size: 20px; padding: 0; }'
  document.head.appendChild(sheet)
  keepInputTextFitting(inp, measure)
  return inp
}

afterEach(() => {
  document.body.innerHTML = ''
  document.head.innerHTML = ''
})

describe('TP-Schrift', () => {
  it('bleibt unverändert, wenn der Text passt', () => {
    const inp = mount()
    inp.value = '1W6+4'
    expect(inp.value).toBe('1W6+4')
    expect(inp.style.fontSize).toBe('')
  })

  it('wird bei zu langem Text kleiner und danach wieder normal', () => {
    const inp = mount()
    inp.value = '2W20+10'
    expect(inp.style.fontSize).toBe('14.2px')
    inp.value = '1W6'
    expect(inp.style.fontSize).toBe('')
  })

  it('passt auch beim Tippen an', () => {
    const inp = mount()
    inp.value = '1W6+4'
    inp.setRangeText('+1', 5, 5)
    inp.dispatchEvent(new Event('input'))
    expect(inp.style.fontSize).toBe('14.2px')
  })
})
