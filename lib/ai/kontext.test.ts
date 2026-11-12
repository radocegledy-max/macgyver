import { describe, expect, it } from 'vitest'

import { polozka, upravPolozku } from '@/lib/testy/data'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { citliveRetazce, kontextModulu, maskujPoziadavku, maskujText, textKontextu, ZASTUPNY_TEXT } from './kontext'

describe('kontext pre model a súkromie', () => {
  it('kontext je iba z rozpočtu: bez poznámok položiek, s výsledkami enginu', () => {
    let r = vzorovaZakazka()
    r = upravPolozku(r, 'stavba-praca', 9, { internaPoznamka: 'tajná poznámka', poznamka: 'pre klienta p. Nováka' })
    const text = textKontextu(r, 'stavba-praca')
    expect(text).toContain('<zakazka>')
    expect(text).toContain('<otvoreny_modul>')
    expect(text).not.toContain('tajná poznámka')
    expect(text).not.toContain('Nováka')
    const k = kontextModulu(r, 'stavba-praca')!
    expect(k.sucty).toEqual({ naklad: '7411.32', predaj: '8893.58', zisk: '1482.26' })
    const p25 = k.polozky.find((p) => p.id === polozka(r, 'stavba-praca', 25).id)!
    expect(p25).toMatchObject({ vazba: 'steny', mnozstvo: '72.8', nakupMj: '0.8', rezim: 'inherit', stav: [] })
    expect(k.polozky.filter((p) => p.stav.includes('bez ceny'))).toHaveLength(4)
    expect(kontextModulu(r, 'neexistuje')).toBeNull()
  })

  it('citlivé reťazce: celé meno aj jeho slová, adresa po častiach, e-mail, telefón aj bez medzier, názov zákazky', () => {
    const c = citliveRetazce({
      nazovZakazky: 'Byt Mrkvička',
      meno: 'Ing. Jozef Mrkvička',
      adresa: 'Hlavná 12, Bratislava',
      email: 'jozef@example.sk',
      telefon: '+421 900 123 456',
    })
    expect(c).toEqual(
      expect.arrayContaining(['Ing. Jozef Mrkvička', 'Jozef', 'Mrkvička', 'Hlavná 12, Bratislava', 'Hlavná 12', 'Bratislava', 'jozef@example.sk', '+421 900 123 456', '+421900123456', 'Byt Mrkvička']),
    )
    expect(c).not.toContain('Ing.')
    expect(citliveRetazce({})).toEqual([])
  })

  it('maskovanie požiadavky: texty aj vnorené výsledky nástrojov; base64 dáta dokumentu ostávajú', () => {
    const c = citliveRetazce({ meno: 'Jozef Mrkvička', email: 'jozef@example.sk' })
    expect(maskujText('Polica pre p. MRKVIČKA (jozef@example.sk)', c)).toBe(`Polica pre p. ${ZASTUPNY_TEXT} (${ZASTUPNY_TEXT})`)
    const poziadavka = {
      role: 'user',
      content: [
        { type: 'text', text: 'Jozef Mrkvička chce obklad' },
        { type: 'tool_result', tool_use_id: 't', content: '{"predmet":"Kúpeľňa Mrkvička"}' },
        { type: 'document', source: { type: 'base64', data: 'Mrkvička' } },
      ],
    }
    const m = maskujPoziadavku(poziadavka, c)
    expect(JSON.stringify(m.content.slice(0, 2))).not.toContain('Mrkvička')
    expect(m.content[2]).toEqual(poziadavka.content[2])
    expect(maskujPoziadavku(poziadavka, [])).toBe(poziadavka)
  })
})
