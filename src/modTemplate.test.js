// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { MAX_MOD_LABEL_LEN, MOD_FIELDS, parseModValueInput } from './heroExMods.js'
import { MOD_TEMPLATES } from './modTemplateData.js'
import { createModTemplatePicker } from './modTemplatePicker.js'
import { createModValueRow } from './modValueRow.js'

const ATTRS = ['mu', 'kl', 'inn', 'ch', 'ff', 'ge', 'kk', 'ko']
const fields = {
  werte: MOD_FIELDS.filter((f) => !ATTRS.includes(f)),
  eigenschaften: ATTRS,
}

const byName = (name) => MOD_TEMPLATES.find((t) => t.name === name)

describe('Mod-Vorlagen', () => {
  it('Namen passen ins Feld und sind eindeutig, Felder sind mod-fähig', () => {
    const names = MOD_TEMPLATES.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
    for (const t of MOD_TEMPLATES) {
      expect(t.name.length, t.name).toBeLessThanOrEqual(MAX_MOD_LABEL_LEN)
      expect(t.rows.length, t.name).toBeGreaterThan(0)
      for (const r of t.rows) expect(MOD_FIELDS, t.name).toContain(r.field)
    }
  })

  it('jede Zeile kommt unverändert in der Eingabe an', () => {
    for (const t of MOD_TEMPLATES) {
      for (const r of t.rows) {
        const { row } = createModValueRow({
          fields,
          prefillMod: { ...r, permanent: true },
          onRemove: () => {},
        })
        expect(row.dataset.modField, t.name).toBe(r.field)
        const value = row.querySelector('.init-hero-ex__mod-pop__inp--num-delta').value
        expect(parseModValueInput(value), `${t.name} ${r.field}`).toEqual(
          r.delta === undefined
            ? null
            : { value: r.delta, absolute: r.absolute === true }
        )
        expect(row.querySelector('.init-hero-ex__mod-pop__inp--num-dur').value).toBe('')
      }
    }
  })

  it('enthält 16 Vorlagen mit erwarteten Werten', () => {
    expect(MOD_TEMPLATES).toHaveLength(16)
    const values = (name) =>
      Object.fromEntries(
        byName(name).rows.map((r) => [r.field, r.absolute ? `=${r.delta}` : r.delta])
      )
    expect(values('Dämmerung')).toEqual({ at: -1, pa: -2, a: -2, fk: -2 })
    expect(values('Mondlicht')).toEqual({ at: -3, pa: -3, a: -3, fk: -4 })
    expect(values('Kniend')).toEqual({ at: -1, pa: -1, a: -4 })
    expect(values('Liegend')).toEqual({ at: -3, pa: -3, a: '=0' })
    expect(values('Knietiefes Wasser')).toEqual({ pa: -2, a: -2 })
    expect(values('Gegen 2 Gegner')).toEqual({ pa: -1, a: -1 })
    expect(values('In Überzahl')).toEqual({ at: 1 })
    expect(values('Von hinten')).toEqual({ pa: '=0', a: '=0' })
    expect(values('Benommen / Erschöpft')).toEqual({ at: -2, pa: -2, a: -2, fk: -2, ib: -2 })
    expect(values('Schlamm / Tiefschnee')).toEqual({ at: -2, pa: -2, a: -4 })
    expect(values('Starker Wind')).toEqual({ at: -1, pa: -1, fk: -4 })
    expect(values('Rauch / Nebel')).toEqual({ at: -2, pa: -2, a: -2, fk: -4 })
    expect(values('Enge: Schwungwaffe')).toEqual({ at: -6, pa: -2 })
    expect(values('Enge: kurze Waffe')).toEqual({ at: -2 })
    expect(values('Enge: Stangenwaffe')).toEqual({ pa: -2 })
    expect(values('Wehrlos')).toEqual({ at: '=0', pa: '=0', a: '=0', fk: '=0' })
  })

  it('Liste öffnet, sucht und übergibt die Auswahl', () => {
    const picked = []
    const picker = createModTemplatePicker({ onPick: (t) => picked.push(t) })
    document.body.append(picker.button, picker.panel)
    expect(picker.button.title).toBe('Mod-Vorlage laden')
    expect(picker.isOpen()).toBe(false)

    picker.button.click()
    const options = () => picker.panel.querySelectorAll('.kampf-mod-tpl__option')
    expect(options()).toHaveLength(MOD_TEMPLATES.length)

    const search = picker.panel.querySelector('input')
    search.value = 'mondl'
    search.dispatchEvent(new Event('input'))
    expect(options()).toHaveLength(1)

    options()[0].click()
    expect(picked.map((t) => t.name)).toEqual(['Mondlicht'])
    expect(picker.isOpen()).toBe(false)
    document.body.innerHTML = ''
  })
})
