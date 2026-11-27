import { describe, expect, it } from 'vitest'

import { vypocitajZakazku } from '@/lib/kalkulacia'
import { aplikujDavku, rozdielDavky } from '@/lib/operacie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { navrhCiela, rozoberPrikaz } from '../prikaz'
import type { NavrhCeny, VysledokNavrhovCien } from '../typy'

import { rozpoznajPrikaz } from '@/lib/agent/prikaz'
import { cielePrechodov } from '@/lib/agent/obrazovky'

import { pripravaAgenta, PRIPADY_AGENTA, PRIPADY_CIEN, PRIPADY_PORADCU, PRIPADY_PRACE, vyhodnotAgenta, vyhodnotCeny, vyhodnotPrace, vyhodnotPrikaz } from './pripady'
import { kodyPrac } from '../kontext'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { pridajPrace } from '@/lib/konfigurator/dynamicky/prace'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_03_ID, definicia03, prazdnyKonfig03, rozpocet03, snimka03 } from '@/lib/testy/zdravotechnika'
import { DEFINICIA_04_ID, definicia04, miestnostiSablony04, prazdnyKonfig04, rozpocet04, snimka04 } from '@/lib/testy/elektroinstalacia'
import { DEFINICIA_05_ID, definicia05, miestnosti05, prazdnyKonfig05, rozpocet05, snimka05 } from '@/lib/testy/podlaha'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { VysledokPrikazu } from '../typy'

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

  it('agent-kupelna: príprava vypne čalúnenie (zákazka zo vzoru má zapnutých všetkých 18), potom ho návrh môže zapnúť', () => {
    const r = vzorovaZakazka()
    expect(r.moduly.every((x) => x.zapnuty)).toBe(true)
    const p = PRIPADY_AGENTA.find((x) => x.kod === 'agent-kupelna')!
    const ops = pripravaAgenta(p, r)
    expect(ops).toEqual([{ typ: 'modul.uprav', modul: 'calunenie', zmeny: { zapnuty: false } }])
    const a = aplikujDavku(r, ops)
    if (!a.ok) throw new Error(a.chyba.dovod)
    expect(a.rozpocet.moduly.find((x) => x.kod === 'calunenie')?.zapnuty).toBe(false)
    // vypnutý konfigurátor sa nepripravuje znova; prípad bez očakávaných konfigurátorov nič nemení
    expect(pripravaAgenta(p, a.rozpocet)).toEqual([])
    expect(pripravaAgenta(PRIPADY_AGENTA.find((x) => x.kod === 'agent-ciel-nabytok')!, r)).toEqual([])
    // návrh, ktorý čalúnenie zapne (ako by ho dala AI nástrojom navrhni_moduly), kontrolu „zapne calunenie“ splní
    const rozdiel = rozdielDavky(a.rozpocet, [{ typ: 'modul.uprav', modul: 'calunenie', zmeny: { zapnuty: true } }])
    if (!rozdiel.ok) throw new Error(rozdiel.chyba.dovod)
    const navrh = { id: 'n3', typ: 'moduly' as const, nazov: p.prikaz, modul: null, operacie: [{ typ: 'modul.uprav' as const, modul: 'calunenie', zmeny: { zapnuty: true } }], rozdiel: rozdiel.rozdiel, vysvetlenie: 'Zapínam čalúnenie.', zdroje: [], povod: 'ai' as const }
    expect(vyhodnotAgenta(p, { stav: 'navrh', navrh, riadky: [{ popis: 'zapnuté konfigurátory', pred: '17', po: '18', format: 'cislo' }], odovodnenie: '', ai: true }).find((k) => k.nazov === 'zapne calunenie')).toMatchObject({ ok: true })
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

  it('práce (kolo k11): prípady idú cez AI a vyhodnotenie z operácií návrhu (čistá funkcia)', () => {
    const DEF = definicia01()
    const kody = kodyPrac([{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: DEF }])
    expect(PRIPADY_PRACE.map((p) => p.kod)).toEqual(['prace-skladanie', 'prace-vymery', 'prace-nic', 'prace-veci', 'prace-mriezka', 'prace-karty'])
    // zákazka s miestnosťami prípadu (z ukážky: Obývačka m1, Spálňa m3, Kúpeľňa m5)
    const sMiestnostami = (nazvy: string[]): Rozpocet => ({ ...rozpocet01(null), miestnosti: miestnostiVzoru().filter((m) => nazvy.includes(m.nazov)) })
    for (const p of PRIPADY_PRACE) {
      const r = sMiestnostami(p.miestnosti)
      expect(rozpoznajPrikaz(p.prikaz, { obrazovka: p.obrazovka, vZakazke: true, skripty: [], konfiguratory: r.moduly.map((m) => ({ kod: m.kod, nazov: m.nazov, zapnuty: m.zapnuty })), miestnosti: ['Kúpeľňa', 'Obývačka'], ciele: [] })).toEqual({ druh: 'nic' })
    }
    const navrh = (r: Rozpocet, ops: Operacia[], vysvetlenie: string): VysledokPrikazu => {
      const d = rozdielDavky(r, ops)
      if (!d.ok) throw new Error(d.chyba.dovod)
      return { stav: 'navrh', navrh: { id: 'n', typ: 'prikaz', nazov: 'x', modul: 'stavba-praca', operacie: ops, rozdiel: d.rozdiel, vysvetlenie, zdroje: [], povod: 'ai' }, riadky: [{ popis: 'predaj', pred: '0', po: '1', format: 'eur' }], odovodnenie: vysvetlenie, ai: true }
    }
    const prace = (r: Rozpocet, vstup: Parameters<typeof pridajPrace>[2]) => {
      const k = { definicia: DEF, miestnosti: r.miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('v') }
      return operacieKonfiguratora(r, { [DEFINICIA_01_ID]: DEF }, { modul: 'stavba-praca', konfig: pridajPrace(k, prazdnyKonfig(), vstup).konfig }, idVyskytov('r'), { ceny: snimka01() })
    }

    // (1) Skladanie: maľba v obývačke a spálni na bielo, obklad a dlažba v kúpeľni
    const p1 = PRIPADY_PRACE[0]!
    const r1 = sMiestnostami(p1.miestnosti)
    const dobre = prace(r1, [{ dlazdica: 'malba', miestnosti: ['m1', 'm3'], volby: { farba: 'biela' } }, { dlazdica: 'obklad', miestnosti: ['m5'] }, { dlazdica: 'dlazba', miestnosti: ['m5'] }])
    expect(vyhodnotPrace(p1, navrh(r1, dobre, 'Navrhujem bielu maľbu v obývačke a spálni, obklad a dlažbu v kúpeľni.'), r1, kody).filter((k) => !k.ok)).toEqual([])
    const zle = prace(r1, [{ dlazdica: 'malba', miestnosti: 'vsetky', volby: { farba: 'far' } }])
    const nespravne = vyhodnotPrace(p1, navrh(r1, zle, 'Maľba f60x60 za 300 €.'), r1, kody).filter((k) => !k.ok).map((k) => k.nazov)
    expect(nespravne).toEqual(expect.arrayContaining(['práca malba – Obývačka, Spálňa · biela', 'práca obklad – Kúpeľňa', 'text bez interných kódov a id', 'text bez peňažných súm']))
    expect(vyhodnotPrace(p1, { stav: 'odpoved', text: 'x' }, r1, kody)).toEqual([{ nazov: 'návrh vznikol', ok: false, detail: 'odpoved: x' }])

    // (2) agent: nová kúpeľňa 2 × 2,5 m a dlažba v nej
    const p2 = PRIPADY_PRACE[1]!
    const r2 = sMiestnostami(p2.miestnosti)
    const miestnost: Operacia = { typ: 'miestnost.pridaj', miestnost: { kod: 'm8', nazov: 'Kúpeľňa 2', dlzka: '2', sirka: '2.5', vyska: null, dvere: 1, okna: 0, znacky: ['mokra', 'kupelna'] } }
    const a2 = aplikujDavku(r2, [miestnost])
    if (!a2.ok) throw new Error(a2.chyba.dovod)
    const ops2 = [miestnost, ...prace(a2.rozpocet, [{ dlazdica: 'dlazba', miestnosti: ['m8'] }])]
    expect(vyhodnotPrace(p2, navrh(r2, ops2, 'Pridávam druhú kúpeľňu a dlažbu v nej.'), r2, kody).filter((k) => !k.ok)).toEqual([])
    const bezMiestnosti = prace(r2, [{ dlazdica: 'dlazba', miestnosti: ['m5'] }])
    expect(vyhodnotPrace(p2, navrh(r2, bezMiestnosti, 'Dlažba.'), r2, kody).filter((k) => !k.ok).map((k) => k.nazov)).toEqual(['pridá miestnosť 2 × 2.5 m', 'práca dlazba – (nová)'])

    // (3) nič sa nevymyslí: odpoveď bez návrhu, ktorá povie formát aj terasu
    const p3 = PRIPADY_PRACE[2]!
    const r3 = sMiestnostami(p3.miestnosti)
    expect(vyhodnotPrace(p3, { stav: 'odpoved', text: 'Formát 100 × 100 nie je na výber. Terasa v zákazke nie je.' }, r3, kody).filter((k) => !k.ok)).toEqual([])
    const vymyslene = [{ ...miestnost, miestnost: { ...(miestnost as Extract<Operacia, { typ: 'miestnost.pridaj' }>).miestnost, nazov: 'Terasa' } } as Operacia, ...prace(r3, [{ dlazdica: 'dlazba', miestnosti: ['m5'], volby: { format: 'f120x120' } }])]
    expect(vyhodnotPrace(p3, navrh(r3, vymyslene, 'Dlažba 120 × 120.'), r3, kody).filter((k) => !k.ok).map((k) => k.nazov)).toEqual([
      'nič sa nevymyslelo: žiadna nová miestnosť',
      'nič sa nevymyslelo: žiadna práca dlazba, malba',
      'veta povie, čo chýba (100, teras)',
    ])
    expect(vyhodnotPrace(p3, { stav: 'vypnute', sprava: 'AI je vypnutá.' }, r3, kody).find((k) => k.nazov.startsWith('veta'))).toMatchObject({ ok: false })

    // (4) veci 03 (kolo k14): miestnosti s kusmi z rozmiestnenia – WC a umývadlo v kúpeľni, radiátory v izbách s oknom
    const p4 = PRIPADY_PRACE[3]!
    expect(p4.modul).toBe('zdravotechnika')
    const r4 = rozpocet03(null, miestnostiVzoru().filter((m) => p4.miestnosti.includes(m.nazov)))
    const D3 = definicia03()
    const kody3 = kodyPrac([{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: D3 }])
    const veci = (vstup: Parameters<typeof pridajPrace>[2]) => {
      const k = { definicia: D3, miestnosti: r4.miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('w') }
      return operacieKonfiguratora(r4, { [DEFINICIA_03_ID]: D3 }, { modul: 'zdravotechnika', konfig: pridajPrace(k, prazdnyKonfig03(), vstup).konfig }, idVyskytov('q'), { ceny: snimka03() })
    }
    const navrh03 = (ops: Operacia[], vysvetlenie: string): VysledokPrikazu => {
      const v = navrh(r4, ops, vysvetlenie)
      return v.stav === 'navrh' ? { ...v, navrh: { ...v.navrh, modul: 'zdravotechnika' } } : v
    }
    const dobre4 = veci([{ dlazdica: 'wc', miestnosti: ['Kúpeľňa'] }, { dlazdica: 'umyvadlo', miestnosti: ['Kúpeľňa'] }, { dlazdica: 'radiator', miestnosti: 'navrh' }])
    expect(vyhodnotPrace(p4, navrh03(dobre4, 'Pridávam WC a umývadlo do kúpeľne a radiátory do miestností s oknom.'), r4, kody3).filter((k) => !k.ok)).toEqual([])
    const vsade = veci([{ dlazdica: 'wc' }, { dlazdica: 'radiator', miestnosti: 'vsetky' }])
    expect(vyhodnotPrace(p4, navrh03(vsade, 'Radiátory všade.'), r4, kody3).filter((k) => !k.ok).map((k) => k.nazov)).toEqual(['práca wc – Kúpeľňa', 'práca umyvadlo – Kúpeľňa', 'práca radiator – Obývačka, Spálňa'])

    // (5) mriežka 04 (kolo k15): kusy v miestnostiach – cieľový počet zásuviek v kuchyni a spálni, doska v kuchyni
    const p5 = PRIPADY_PRACE[4]!
    expect(p5.modul).toBe('elektroinstalacia')
    const r5 = rozpocet04(null, miestnostiSablony04().filter((m) => p5.miestnosti.includes(m.nazov)))
    const D4 = definicia04()
    const kody4 = kodyPrac([{ kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', definicia: D4 }])
    const elektro = (vstup: Parameters<typeof pridajPrace>[2]) => {
      const k = { definicia: D4, miestnosti: r5.miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('e') }
      return operacieKonfiguratora(r5, { [DEFINICIA_04_ID]: D4 }, { modul: 'elektroinstalacia', konfig: pridajPrace(k, prazdnyKonfig04(), vstup).konfig }, idVyskytov('f'), { ceny: snimka04() })
    }
    const navrh04 = (ops: Operacia[], vysvetlenie: string): VysledokPrikazu => {
      const v = navrh(r5, ops, vysvetlenie)
      return v.stav === 'navrh' ? { ...v, navrh: { ...v.navrh, modul: 'elektroinstalacia' } } : v
    }
    const dobre5 = elektro([{ dlazdica: 'zasuvky', miestnosti: ['Kuchyňa'], kusy: '8' }, { dlazdica: 'zasuvky', miestnosti: ['Spálňa'], kusy: '4' }, { dlazdica: 'doska', miestnosti: ['Kuchyňa'] }])
    expect(vyhodnotPrace(p5, navrh04(dobre5, 'V kuchyni bude 8 zásuviek, v spálni 4 a indukčná doska.'), r5, kody4).filter((k) => !k.ok)).toEqual([])
    const zvycajne = elektro([{ dlazdica: 'zasuvky', miestnosti: 'zvycajne' }, { dlazdica: 'doska', miestnosti: ['Kuchyňa'] }])
    expect(vyhodnotPrace(p5, navrh04(zvycajne, 'Zásuvky podľa zvyčajných počtov.'), r5, kody4).filter((k) => !k.ok).map((k) => k.nazov)).toEqual(['práca zasuvky – Kuchyňa, Spálňa · Kuchyňa 8, Spálňa 4'])

    // (6) karty 05 (kolo k16): laminát v obývačke a spálni jednou podlahou, vinyl v kuchyni, podložka a obe lišty
    const p6 = PRIPADY_PRACE[5]!
    expect(p6.modul).toBe('podlaha')
    const r6 = rozpocet05(null, miestnosti05().filter((m) => p6.miestnosti.includes(m.nazov)))
    const D5 = definicia05()
    const kody5 = kodyPrac([{ kod: 'podlaha', nazov: 'Podlaha', definicia: D5 }])
    const podlaha = (vstup: Parameters<typeof pridajPrace>[2]) => {
      const k = { definicia: D5, miestnosti: r6.miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('p') }
      return operacieKonfiguratora(r6, { [DEFINICIA_05_ID]: D5 }, { modul: 'podlaha', konfig: pridajPrace(k, prazdnyKonfig05(), vstup).konfig }, idVyskytov('o'), { ceny: snimka05() })
    }
    const navrh05 = (ops: Operacia[], vysvetlenie: string): VysledokPrikazu => {
      const v = navrh(r6, ops, vysvetlenie)
      return v.stav === 'navrh' ? { ...v, navrh: { ...v.navrh, modul: 'podlaha' } } : v
    }
    const dobre6 = podlaha([
      { dlazdica: 'podlaha', miestnosti: ['Obývačka'], volby: { vyrobok: 'laminat' } },
      { dlazdica: 'podlaha', miestnosti: ['Spálňa'], volby: { vyrobok: 'laminat' } },
      { dlazdica: 'podlaha', miestnosti: ['Kuchyňa'], volby: { vyrobok: 'vinyl' } },
      { dlazdica: 'podlozka' },
      { dlazdica: 'sokel' },
      { dlazdica: 'prechod' },
    ])
    expect(vyhodnotPrace(p6, navrh05(dobre6, 'Laminát pôjde do obývačky a spálne, vinyl do kuchyne; k tomu podložka a lišty.'), r6, kody5).filter((k) => !k.ok)).toEqual([])
    // jeden laminát všade – kuchyňa bez vinylu, bez doplnkov: kontroly to chytia
    const vsetko = podlaha([{ dlazdica: 'podlaha', miestnosti: 'vsetky', volby: { vyrobok: 'laminat' } }])
    expect(vyhodnotPrace(p6, navrh05(vsetko, 'Laminát všade.'), r6, kody5).filter((k) => !k.ok).map((k) => k.nazov)).toEqual([
      'práca podlaha – Obývačka, Spálňa · laminat',
      'práca podlaha – Kuchyňa · vinyl',
      'práca podlozka – ',
      'práca sokel – ',
      'práca prechod – ',
    ])
  })
})
