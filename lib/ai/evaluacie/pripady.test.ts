import { describe, expect, it } from 'vitest'

import { vypocitajZakazku } from '@/lib/kalkulacia'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { navrhCiela, rozoberPrikaz } from '../prikaz'
import type { NavrhCeny, VysledokNavrhovCien } from '../typy'

import { rozpoznajPrikaz } from '@/lib/agent/prikaz'
import { cielePrechodov } from '@/lib/agent/obrazovky'

import { PRIPADY_AGENTA, PRIPADY_CIEN, PRIPADY_PORADCU, vyhodnotAgenta, vyhodnotCeny, vyhodnotPrikaz } from './pripady'

describe('evaluácie mimo Stavby – prípady a ich vyhodnotenie (bez API)', () => {
  it('prípady poradcu idú cez AI: deterministický rozbor cieľa ich nerozpozná', () => {
    for (const p of PRIPADY_PORADCU) expect(rozoberPrikaz(p.prikaz)).toBeNull()
    expect(PRIPADY_PORADCU.map((p) => p.modul)).toEqual(['stavba-praca', 'baterie-sanita-obklad-dlazba-radiatory', 'vstavany-nabytok'])
  })

  it('prípady agenta idú cez AI: skript ani pravidlo ich nerozpozná; cieľ sa vyhodnotí z enginu', () => {
    const r = vzorovaZakazka()
    for (const p of PRIPADY_AGENTA) {
      const k = { obrazovka: p.obrazovka as 'vymery', vZakazke: true, skripty: [], konfiguratory: r.moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })), miestnosti: ['Kúpeľňa', 'Obývačka'], ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }) }
      expect(rozpoznajPrikaz(p.prikaz, k)).toEqual({ druh: 'nic' })
    }
    const p = PRIPADY_AGENTA.find((x) => x.kod === 'agent-ciel-nabytok')!
    const c = navrhCiela(r, 'vstavany-nabytok', { druh: 'zisk', hodnota: '4000', zmena: 'na' })
    if (!c.ok) throw new Error(c.sprava)
    const kontroly = vyhodnotAgenta(p, { stav: 'navrh', navrh: { ...c.navrh, id: 'n1', vysvetlenie: 'Upravím prirážku podlahy.' }, riadky: c.riadky, odovodnenie: c.odovodnenie, ai: true })
    expect(kontroly.filter((k) => !k.ok)).toEqual([])
    expect(vyhodnotAgenta(p, { stav: 'odpoved', text: 'x' })).toEqual([{ nazov: 'návrh vznikol', ok: false, detail: 'odpoved: x' }])
    const m = PRIPADY_AGENTA.find((x) => x.kod === 'agent-kupelna')!
    const ziadne = vyhodnotAgenta(m, { stav: 'navrh', navrh: { ...c.navrh, id: 'n2' }, riadky: [], odovodnenie: '', ai: true })
    expect(ziadne.filter((k) => !k.ok).map((k) => k.nazov)).toEqual(expect.arrayContaining(['pridá očakávanú miestnosť s rozmermi', 'zapne calunenie', 'rozdiel počíta engine']))
  })

  it('cieľový zisk: vyhodnotenie z rozdielu enginu (návrh, ktorý by AI dostala z nástroja)', () => {
    const p = PRIPADY_PORADCU.find((x) => x.kod === 'poradca-nabytok-zisk')!
    const c = navrhCiela(vzorovaZakazka(), p.modul, { druh: 'zisk', hodnota: '4500', zmena: 'na' })
    if (!c.ok) throw new Error(c.sprava)
    const kontroly = vyhodnotPrikaz(p, { stav: 'navrh', navrh: { ...c.navrh, id: 'n1' }, riadky: c.riadky, odovodnenie: c.odovodnenie, ai: true })
    expect(kontroly.filter((k) => !k.ok)).toEqual([
      // engine píše sumu do odôvodnenia (to smie); model ju do vysvetlenia písať nemá – kontrola je na texte modelu
      expect.objectContaining({ nazov: 'text bez peňažných súm' }),
    ])
    expect(kontroly.find((k) => k.nazov.startsWith('zisk modulu'))).toMatchObject({ ok: true, detail: '4500.00' })
    const zly = vyhodnotPrikaz(p, { stav: 'chyba', sprava: 'x' })
    expect(zly).toEqual([{ nazov: 'návrh vznikol', ok: false, detail: 'chyba: x' }])
  })

  it('návrh cien: položky prípadu sú vo vzore bez ceny; cena iného výrobku alebo bez zdroja neprejde', () => {
    const r = vzorovaZakazka()
    for (const p of PRIPADY_CIEN) {
      const m = r.moduly.find((x) => x.kod === p.modul)!
      const v = vypocitajZakazku(r).moduly[p.modul]!
      for (const predmet of p.bezZdroja) {
        const polozka = m.polozky.find((x) => x.predmet === predmet)
        expect(polozka && v.polozky[polozka.id]?.bezCeny).toBe(true)
      }
    }
    const p = PRIPADY_CIEN[0]!
    const bez = (predmet: string): NavrhCeny => ({ polozkaId: predmet, predmet, mj: 'ks', stav: 'bezZdroja', navrh: null, nakupMj: null, predajMj: null, rozdielPredaja: null, zdroj: null, alternativy: [] })
    const ok: VysledokNavrhovCien = { modul: p.modul, navrhy: p.bezZdroja.map(bez), ai: { stav: 'ok' } }
    expect(vyhodnotCeny(p, ok).every((k) => k.ok)).toBe(true)
    const kos: NavrhCeny = {
      ...bez('KOŠOVÝ SYSTÉM S KRYTOM FLEXON II 60/2'),
      stav: 'navrh',
      nakupMj: '91.25',
      zdroj: { typ: 'katalog', popis: 'k', katalogPolozkaId: 'k', katalogCenaId: 'c', nazov: 'Košový systém s krytom', mj: 'ks', nakupMj: '91.25', platnostOd: '2026-11-12' },
    }
    const zle = vyhodnotCeny(p, { ...ok, navrhy: [...ok.navrhy.slice(0, 5), kos] })
    expect(zle.filter((k) => !k.ok).map((k) => [k.nazov, k.detail])).toEqual([
      ['iný výrobok rovnakého druhu nie je zdroj (položky ostali bez ceny)', 'KOŠOVÝ SYSTÉM S KRYTOM FLEXON II 60/2 ← Košový systém s krytom'],
    ])
    expect(vyhodnotCeny(p, { ...ok, ai: { stav: 'nedostupne', sprava: 'x' } }).find((k) => !k.ok)?.nazov).toBe('AI párovanie bežalo')
  })
})
