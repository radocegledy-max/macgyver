import { describe, expect, it } from 'vitest'

import { polozka, upravPolozku } from '@/lib/testy/data'
import { POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { citliveRetazce, kontextModulu, maskujPoziadavku, maskujText, textKontextu, udajePreModel, VETA_NEPLATITELA_PRE_MODEL, ZASTUPNY_TEXT } from './kontext'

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

  it('firma, ktorá nie je platiteľ DPH (kolo k10): kontext povie, že sumy sú konečné, bez sadzby a sumy s DPH', () => {
    const r = { ...vzorovaZakazka(), prenesenieDanovejPovinnosti: true }
    const platitel = JSON.parse(textKontextu(r, null).replace(/^<zakazka>|<\/zakazka>$/g, ''))
    expect(platitel).toMatchObject({ platitelDph: true, sadzbaDph: '0', prenesenieDanovejPovinnosti: true, sucty: { predaj: '66131.21', sDph: '66131.21' } })
    const z = JSON.parse(textKontextu(r, null, false).replace(/^<zakazka>|<\/zakazka>$/g, ''))
    expect(z).toMatchObject({ platitelDph: false, dph: VETA_NEPLATITELA_PRE_MODEL, sucty: { predaj: '66131.21' } })
    expect(Object.keys(z)).not.toContain('sadzbaDph')
    expect(Object.keys(z.sucty)).not.toContain('sDph')
    expect(VETA_NEPLATITELA_PRE_MODEL).toContain('nepíš „s DPH“ ani „bez DPH“')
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
    // firemný odberateľ (kolo k9): IČO, DIČ, IČ DPH (aj bez predpony) a čo vrátil VIES
    const f = citliveRetazce({ ico: '31415926', dic: '2021415926', icDph: 'SK2021415926', viesNazov: 'MRKVIČKA STAVBY s. r. o.', viesAdresa: 'Poľná 7\n821 04 Bratislava' })
    expect(f).toEqual(expect.arrayContaining(['31415926', '2021415926', 'SK2021415926', 'MRKVIČKA STAVBY s. r. o.', 'Poľná 7', '821 04 Bratislava']))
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

  it('moduly 2 – 18: technické údaje (výrobca, kód produktu, rozmer, blok, výkres) a cenník − rabat; bez dodávateľa a poznámok', () => {
    const r = vzorovaZakazka()
    const sanita = kontextModulu(r, 'baterie-sanita-obklad-dlazba-radiatory')!
    const umyvadlo = sanita.polozky.find((p) => p.id === polozka(r, 'baterie-sanita-obklad-dlazba-radiatory', 19).id)!
    expect(umyvadlo).toMatchObject({
      predmet: 'Umývadlo na dosku',
      rezim: 'fixed',
      pevnaCena: expect.any(String),
      udaje: { miestnost: '1.02', vyrobca: 'SAPHO', rozmer: '600x405x140', kodProduktu: 'CA590', popis: expect.stringContaining('bez otvoru') },
    })
    expect(umyvadlo).not.toHaveProperty('rabat')
    // mimo súčtu (ANALYZA E1) je v stave položky
    expect(sanita.polozky.filter((p) => p.stav.includes('mimo súčtu'))).toHaveLength(6)

    const dvere = kontextModulu(r, 'dvere')!
    expect(dvere.polozky.find((p) => p.rezim === 'list')).toMatchObject({ cennikovaCena: '1045', rabat: '0.15', nakupMj: '888.25', predajMj: '1045' })
    // blok, ktorý nie je začiatkom predmetu (zárubňa patrí k posuvným dverám)
    const zarubna = dvere.polozky.find((p) => p.id === polozka(r, 'dvere', 24).id)!
    expect(zarubna.udaje).toMatchObject({ blok: 'Interiérové dvere posuvné do púzdra', kodProduktu: 'CPL 60 biela' })
    // blok = začiatok predmetu sa neopakuje
    expect(dvere.polozky.find((p) => p.id === polozka(r, 'dvere', 15).id)!.udaje).not.toHaveProperty('blok')

    const nabytok = kontextModulu(r, 'vstavany-nabytok')!
    expect(nabytok.polozky.find((p) => p.id === polozka(r, 'vstavany-nabytok', 12).id)!.udaje).toMatchObject({ blok: '02_ KUCHYNSKÁ LINKA VYBAVENIE', kodProduktu: '523118' })
    expect(nabytok.polozky.find((p) => p.id === polozka(r, 'vstavany-nabytok', 52).id)!.udaje).toMatchObject({ vykres: '10_13' })

    // dlhý viacriadkový popis (Okná) je jeden riadok s najviac 240 znakmi
    const okno = kontextModulu(r, 'okna')!.polozky[0]!
    expect(okno.udaje!.popis!.length).toBeLessThanOrEqual(240)
    expect(okno.udaje!.popis).not.toContain('\n')

    // dodávateľ a poznámky do kontextu nejdú
    const text = textKontextu(upravPolozku(r, 'mobiliar', 8, { internaPoznamka: 'volať pánovi Novákovi' }), 'mobiliar')
    expect(text).not.toContain('Novák')
    expect(text).not.toContain('dodavatel')
    expect(udajePreModel({ predmet: 'X', vykres: '', udaje: { cislo: '5', dodavatel: 'Majer' } })).toBeUndefined()
  })
})

describe('dynamický konfigurátor v kontexte (§5.4)', () => {
  it('generovaný riadok má zKonfiguratora: true, ručný nie; kľúč voľby, poznámky ani výskyty do kontextu nejdú', () => {
    const z = zakazkaSVolbami()
    const dlazba = z.riadok('dlazba')
    const r = {
      ...z.rozpocet,
      moduly: z.rozpocet.moduly.map((m) => ({
        ...m,
        polozky: m.polozky.map((p) => (p.id === dlazba.id ? { ...p, poznamka: 'pre p. Nováka', internaPoznamka: 'zavolať Novákovej' } : p)),
      })),
    }
    const k = kontextModulu(r, 'stavba-praca')!
    expect(k.polozky).toHaveLength(32)
    expect(k.polozky.filter((p) => p.zKonfiguratora === true)).toHaveLength(31)
    expect(k.polozky.find((p) => p.id === dlazba.id)).toMatchObject({ predmet: dlazba.predmet, zKonfiguratora: true })
    expect(k.polozky.find((p) => p.id === POVODNA)).not.toHaveProperty('zKonfiguratora')
    const text = textKontextu(r, 'stavba-praca')
    expect(text).not.toContain('Novák')
    expect(text).not.toContain('konfigKluc')
    expect(text).not.toContain(dlazba.konfigKluc!)
    // klasický modul bez zmeny
    expect(kontextModulu(r, 'podlaha')!.polozky[0]).not.toHaveProperty('zKonfiguratora')
  })
})
