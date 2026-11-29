/**
 * Kolo k20, balík B1 (docs/KOLO-K20.md §4): nálezy druhého prechodu očami v dynamickom konfigurátore.
 * - A3 – práce, ktoré skript alebo štart pridal v zákazke bez miestností, keď zákazka miestnosti už má: pás „… nemajú
 *   miestnosti“ + „Priradiť miestnosti“ (jeden krok – predvolené miestnosti dlaždice, ako prvý výskyt novej dlaždice).
 */
import { describe, expect, it } from 'vitest'

import { vypocitajModul, type Modul, type Rozpocet } from '@/lib/kalkulacia'
import { konfigZRychlehoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { spustiSkript, type KontextSpustenia } from '@/lib/agent/spustenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_03_ID, definicia03 } from '@/lib/testy/zdravotechnika'
import { prepniMiestnost, priradMiestnostiVyskytom, pridajVyskyt, zapniDlazdicu, type KontextAkcie } from './akcie'
import { pasBezMiestnosti, pasNovejMiestnosti, vyskytyBezMiestnosti } from './pohlad'
import { operacieKonfiguratora, zosuladModul } from './zosuladenie'

const V = { ...VYCHODZI_VYPOCET_MIESTNOSTI }
const M = miestnostiVzoru()
const VSETKY = M.map((m) => m.kod)
const d = definicia01()
const kompletna = d.rychleStarty.find((s) => s.id === 'kompletna')!

/** Štart Kompletná rekonštrukcia v zákazke bez miestností (to isté robí skript – `pridajZoStartu` bez miestností). */
const bezMiestnosti = (): KonfigModulu => konfigZRychlehoStartu(d, kompletna, prazdnyKonfig(), [], V, idVyskytov('s'))
const z = (konfig: KonfigModulu, miestnosti: readonly Miestnost[] = M) => ({ definicia: d, konfig, miestnosti })
const miestnostiVyskytu = (k: KonfigModulu, dlazdica: string, i = 0) => k.dlazdice[dlazdica]?.vyskyty[i]?.miestnosti

// ---------------------------------------------------------------------------------------------------------------
// A3 – práce bez miestností
// ---------------------------------------------------------------------------------------------------------------

describe('A3 – práce bez miestností v zákazke, ktorá miestnosti už má', () => {
  it('štart bez miestností: výskyty z plôch nemajú miestnosti; po pridaní miestností ich nedoplní nič samo', () => {
    const k = bezMiestnosti()
    for (const id of ['omietka', 'stierkovanie', 'nivelizacia', 'plavajuca', 'dlazba', 'obklad', 'malba']) expect(miestnostiVyskytu(k, id), id).toEqual([])
    // bez miestností v zákazke pás nie je – priradiť nie je čo
    expect(vyskytyBezMiestnosti(z(k, []))).toEqual([])
    expect(pasBezMiestnosti(z(k, []))).toBeNull()
    // pás novej miestnosti (k19 A5) sa neukáže – žiadna práca nemá „celý byt“
    expect(pasNovejMiestnosti(z(k))).toBeNull()
  })

  it('pás: prvý výskyt každej dlaždice dostane predvolené miestnosti dlaždice; podlahy sa nebijú', () => {
    const k = bezMiestnosti()
    const ciele = vyskytyBezMiestnosti(z(k))
    expect(ciele.map((c) => [c.dlazdica, c.kody])).toEqual([
      ['omietka', VSETKY],
      ['stierkovanie', VSETKY],
      ['nivelizacia', VSETKY],
      // plávajúca bez mokrých a kuchyne, dlažba v mokrých – skupina miestností „podlaha“, nič sa nepresúva
      ['plavajuca', ['m1', 'm3', 'm4', 'm7']],
      ['dlazba', ['m5', 'm6']],
      ['obklad', ['m5']],
      ['malba', VSETKY],
    ])
    // farebná stena (výber „prvá obývačka“) sa v zákazke bez miestností nevloží – Maľba má jeden výskyt
    expect(k.dlazdice.malba!.vyskyty).toHaveLength(1)
    const pas = pasBezMiestnosti(z(k))!
    expect(pas.veta).toBe('Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti.')
    expect(pas.tlacidlo).toBe('Priradiť miestnosti')
    expect(pas.nazovPristupny).toBe('Stará omietka, Stierkovanie, Nivelizácia, Plávajúca podlaha, Dlažba, Obklad stien a Maľba')
    expect(pas.oznam).toBe('Priradené miestnosti: Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4')

    // Priradiť: jedna zmena volieb, potom pás nie je; výskyty majú miestnosti
    const po = priradMiestnostiVyskytom(d, k, pas.ciele)
    expect(pasBezMiestnosti(z(po))).toBeNull()
    expect(miestnostiVyskytu(po, 'omietka')).toEqual(VSETKY)
    expect(miestnostiVyskytu(po, 'dlazba')).toEqual(['m5', 'm6'])
    expect(miestnostiVyskytu(po, 'plavajuca')).toEqual(['m1', 'm3', 'm4', 'm7'])
    // ostatné dlaždice sa nemenia
    expect(po.dlazdice.kontajner).toEqual(k.dlazdice.kontajner)
  })

  it('všetky práce dostanú všetky miestnosti: „Priradiť všetky miestnosti“; jedna práca: „… nemá miestnosti.“', () => {
    const k = zapniDlazdicu({ definicia: d, miestnosti: [], vypocet: V, noveId: idVyskytov('o') }, prazdnyKonfig(), 'omietka').konfig
    const pas = pasBezMiestnosti(z(k))!
    expect([pas.veta, pas.tlacidlo, pas.oznam]).toEqual(['Stará omietka nemá miestnosti.', 'Priradiť všetky miestnosti', 'Priradené miestnosti: Stará omietka'])
    const dve = zapniDlazdicu({ definicia: d, miestnosti: [], vypocet: V, noveId: idVyskytov('m') }, k, 'malba').konfig
    expect(pasBezMiestnosti(z(dve))?.veta).toBe('Stará omietka a Maľba nemajú miestnosti.')
    // štyri práce: všetky menom
    const styri = ['stierkovanie', 'nivelizacia'].reduce((x, id) => zapniDlazdicu({ definicia: d, miestnosti: [], vypocet: V, noveId: idVyskytov(id) }, x, id).konfig, dve)
    expect(pasBezMiestnosti(z(styri))?.veta).toBe('Stará omietka, Stierkovanie, Nivelizácia a Maľba nemajú miestnosti.')
  })

  it('nehlási sa: výskyt s miestnosťou, s vlastným množstvom, vypnutá dlaždica, ďalší výskyt, ani keď by nedostal nič', () => {
    const k = bezMiestnosti()
    const ka: KontextAkcie = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('x') }
    // vlastné množstvo má množstvo – nečaká na miestnosti
    const vlastne: KonfigModulu = { ...k, dlazdice: Object.fromEntries(Object.entries(k.dlazdice).map(([id, s]) => [id, { ...s, vyskyty: s.vyskyty.map((v) => ({ ...v, vlastne: '10' })) }])) }
    expect(pasBezMiestnosti(z(vlastne))).toBeNull()
    // vypnutá dlaždica (výskyt si pamätá) sa nehlási
    const vypnute: KonfigModulu = { ...k, dlazdice: Object.fromEntries(Object.entries(k.dlazdice).map(([id, s]) => [id, { ...s, zapnuta: false }])) }
    expect(pasBezMiestnosti(z(vypnute))).toBeNull()
    // „+ Pridať ďalšiu“ v zákazke s miestnosťami: nový výskyt je bez miestností – pás sa neukáže
    const omietka = zapniDlazdicu(ka, prazdnyKonfig(), 'omietka').konfig
    const dalsia = pridajVyskyt(ka, omietka, 'omietka')
    expect(miestnostiVyskytu(dalsia.konfig, 'omietka', 1)).toEqual([])
    expect(pasBezMiestnosti(z(dalsia.konfig))).toBeNull()
    // obklad v zákazke bez kúpeľne by nedostal nič – nehlási sa; po pridaní kúpeľne áno (iba kúpeľňa)
    const obklad = zapniDlazdicu({ ...ka, miestnosti: [] }, prazdnyKonfig(), 'obklad').konfig
    const bezKupelne = M.filter((m) => !m.znacky.includes('kupelna'))
    expect(pasBezMiestnosti(z(obklad, bezKupelne))).toBeNull()
    expect(vyskytyBezMiestnosti(z(obklad))).toEqual([{ dlazdica: 'obklad', vyskyt: obklad.dlazdice.obklad!.vyskyty[0]!.id, kody: ['m5'] }])
  })

  it('skupina miestností: miestnosti inej podlahy ostávajú jej – dlažba dostane iba voľné, plná skupina nič', () => {
    const k = bezMiestnosti()
    // plávajúca už je v Kúpeľni (m5) – dlažba dostane iba WC
    const sKupelnou = prepniMiestnost(d, k, 'plavajuca', k.dlazdice.plavajuca!.vyskyty[0]!.id, 'm5').konfig
    expect(miestnostiVyskytu(sKupelnou, 'plavajuca')).toEqual(['m5'])
    const ciele = vyskytyBezMiestnosti(z(sKupelnou))
    expect(ciele.find((c) => c.dlazdica === 'dlazba')?.kody).toEqual(['m6'])
    expect(ciele.some((c) => c.dlazdica === 'plavajuca')).toBe(false)
    // obe mokré miestnosti má iná podlaha – dlažba by nedostala nič, nehlási sa
    const obe = prepniMiestnost(d, sKupelnou, 'plavajuca', k.dlazdice.plavajuca!.vyskyty[0]!.id, 'm6').konfig
    expect(vyskytyBezMiestnosti(z(obe)).some((c) => c.dlazdica === 'dlazba')).toBe(false)
    // priradenie nepresunie miestnosť z inej podlahy
    const po = priradMiestnostiVyskytom(d, sKupelnou, ciele)
    expect([miestnostiVyskytu(po, 'plavajuca'), miestnostiVyskytu(po, 'dlazba')]).toEqual([['m5'], ['m6']])
  })

  it('priradenie s neznámym výskytom ho preskočí; prázdny zoznam = tie isté voľby', () => {
    const k = bezMiestnosti()
    expect(priradMiestnostiVyskytom(d, k, [])).toBe(k)
    expect(priradMiestnostiVyskytom(d, k, [{ dlazdica: 'omietka', vyskyt: 'neznamy', kody: VSETKY }])).toBe(k)
  })

  it('celý tok: skript v zákazke bez miestností → miestnosti → pás → Priradiť (jedna dávka) → suma z enginu', () => {
    const noveId = idVyskytov('s')
    const r0: Rozpocet = { ...rozpocet01(), miestnosti: [] }
    const ks: KontextSpustenia = {
      cenniky: {},
      zostavy: {},
      archivovane: new Set(),
      definicie: { [DEFINICIA_01_ID]: d },
      aktivneDefinicie: { 'stavba-praca': DEFINICIA_01_ID },
      cenyDefinicii: { 'stavba-praca': snimka01() },
      bezneVymery: [],
      noveId,
    }
    const v = spustiSkript(r0, [{ druh: 'rychlyStart', modul: 'stavba-praca', nazov: 'Kompletná rekonštrukcia bytu', start: { druh: 'definicia', id: 'kompletna' } }], ks)
    expect(v.bezMiestnosti).toBe(true)
    const a = aplikujDavku(r0, v.operacie)
    if (!a.ok) throw new Error(a.chyba.sprava)
    const suma = (r: Rozpocet) => vypocitajModul(r.moduly[0] as Modul, { vymery: null, sadzbaDph: '0.23' }).predaj.zaokruhlene
    const pred = suma(a.rozpocet)

    // rozpočtár pridá miestnosti (ako krok Výmery: miestnosti + zosúladenie konfigurátora) – práce ostanú bez nich
    const ops: Operacia[] = M.map((m) => ({ typ: 'miestnost.pridaj', miestnost: { kod: m.kod, nazov: m.nazov, dlzka: m.dlzka, sirka: m.sirka, vyska: m.vyska, dvere: m.dvere, okna: m.okna, znacky: m.znacky } }))
    const b = aplikujDavku(a.rozpocet, ops)
    if (!b.ok) throw new Error(b.chyba.sprava)
    const defs: Readonly<Record<string, DefiniciaKonfiguratora>> = { [DEFINICIA_01_ID]: d }
    const zos = zosuladModul(b.rozpocet, defs, 'stavba-praca', noveId)
    const c = zos.length > 0 ? aplikujDavku(b.rozpocet, zos) : { ok: true as const, rozpocet: b.rozpocet }
    if (!c.ok) throw new Error(c.chyba.sprava)
    const r1 = c.rozpocet
    expect(suma(r1)).toBe(pred)
    const konfig = r1.moduly[0]!.konfig!
    const pas = pasBezMiestnosti(z(konfig, r1.miestnosti))!
    expect(pas.veta).toBe('Stará omietka, Stierkovanie, Nivelizácia a ďalšie 4 nemajú miestnosti.')

    // Priradiť = jedna dávka operácií konfigurátora (jedno Vrátiť); suma vzrastie, pás zmizne
    const davka = operacieKonfiguratora(r1, defs, { modul: 'stavba-praca', konfig: priradMiestnostiVyskytom(d, konfig, pas.ciele) }, noveId, { ceny: snimka01() })
    const r2 = aplikujDavku(r1, davka)
    if (!r2.ok) throw new Error(r2.chyba.sprava)
    expect(Number(suma(r2.rozpocet))).toBeGreaterThan(Number(pred))
    expect(pasBezMiestnosti(z(r2.rozpocet.moduly[0]!.konfig!, r2.rozpocet.miestnosti))).toBeNull()
    // Vrátiť (inverzná dávka) vráti sumu aj pás
    const spat = aplikujDavku(r2.rozpocet, r2.inverzne)
    if (!spat.ok) throw new Error(spat.chyba.sprava)
    expect(suma(spat.rozpocet)).toBe(pred)
    expect(pasBezMiestnosti(z(spat.rozpocet.moduly[0]!.konfig!, spat.rozpocet.miestnosti))?.veta).toBe(pas.veta)
  })

  it('definícia s vecami (03 – kusy po miestnostiach) pás nemá – veci sú pod „Inde“', () => {
    const d3 = definicia03()
    const k3: KonfigModulu = { definiciaId: DEFINICIA_03_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
    const s = konfigZRychlehoStartu(d3, d3.rychleStarty[0]!, k3, [], V, idVyskytov('z'))
    expect(pasBezMiestnosti({ definicia: d3, konfig: s, miestnosti: M })).toBeNull()
  })
})
