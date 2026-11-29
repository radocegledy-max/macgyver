/**
 * Kolo k20, balík B1 (docs/KOLO-K20.md §4): nálezy druhého prechodu očami v dynamickom konfigurátore.
 * - A3 – práce, ktoré skript alebo štart pridal v zákazke bez miestností, keď zákazka miestnosti už má: pás „… nemajú
 *   miestnosti“ + „Priradiť miestnosti“ (jeden krok – predvolené miestnosti dlaždice, ako prvý výskyt novej dlaždice);
 * - B2 – dve odporúčania na tú istú dlaždicu sú jedno (to, ktoré pridá viac vecí), kľúč odporúčania je jedinečný.
 * Fáza C: práce na kusy s návrhom, ktoré po takom skripte ostali 0 ks – pás „… majú 0 ks“ + „Doplniť podľa návrhu“.
 */
import { describe, expect, it } from 'vitest'

import { vypocitajModul, type Modul, type Rozpocet } from '@/lib/kalkulacia'
import { konfigZRychlehoStartu, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, KonfigModulu, Krok } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { spustiSkript, type KontextSpustenia } from '@/lib/agent/spustenie'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01, snimka01 } from '@/lib/testy/konfigurator'
import { definicia12, prazdnyKonfig12, PRIRAZKA_12 } from '@/lib/testy/drez'
import { konfigVyrobkov, definiciaVyrobkov, vyskytV } from '@/lib/testy/vyrobky'
import { DEFINICIA_03_ID, definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import { doplnKusyPodlaNavrhu, nastavKusy, prepniMiestnost, priradMiestnostiVyskytom, pridajVyskyt, zapniDlazdicu, type KontextAkcie } from './akcie'
import { odporucaniaKroku, pasBezKusov, pasBezMiestnosti, pasNovejMiestnosti, vyskytyBezKusov, vyskytyBezMiestnosti, type ZakladPohladu } from './pohlad'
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

  it('`iba`: iba výskyty bez miestností pri poslednej zmene miestností – ručne vyprázdnený výskyt pás nevyvolá', () => {
    const k = bezMiestnosti()
    const pri = new Set(vyskytyBezMiestnosti(z(k)).map((c) => c.vyskyt))
    expect(pasBezMiestnosti(z(k), pri)?.veta).toBe(pasBezMiestnosti(z(k))?.veta)
    // iba omietka a dlažba
    const dve = new Set([k.dlazdice.omietka!.vyskyty[0]!.id, k.dlazdice.dlazba!.vyskyty[0]!.id])
    expect(vyskytyBezMiestnosti(z(k), dve).map((c) => [c.dlazdica, c.kody])).toEqual([
      ['omietka', VSETKY],
      ['dlazba', ['m5', 'm6']],
    ])
    // Kompletná nad miestnosťami, rozpočtár odoberie omietke všetky miestnosti – pri otvorení mala miestnosti
    const sMiestnostami = konfigZRychlehoStartu(d, kompletna, prazdnyKonfig(), M, V, idVyskytov('m'))
    const pri2 = new Set(vyskytyBezMiestnosti(z(sMiestnostami)).map((c) => c.vyskyt))
    expect(pri2.size).toBe(0)
    const om = sMiestnostami.dlazdice.omietka!
    const prazdna: KonfigModulu = { ...sMiestnostami, dlazdice: { ...sMiestnostami.dlazdice, omietka: { ...om, vyskyty: om.vyskyty.map((v, i) => (i === 0 ? { ...v, miestnosti: [] } : v)) } } }
    expect(pasBezMiestnosti(z(prazdna), pri2)).toBeNull()
    // bez `iba` (napr. po novom otvorení konfigurátora) sa hlási
    expect(pasBezMiestnosti(z(prazdna))?.veta).toBe('Stará omietka nemá miestnosti.')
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

// ---------------------------------------------------------------------------------------------------------------
// B2 – dve odporúčania na tú istú dlaždicu
// ---------------------------------------------------------------------------------------------------------------

describe('B2 – dve odporúčania na tú istú dlaždicu sú jedno, kľúč je jedinečný', () => {
  /** Krok so štyrmi odporúčaniami: dve na omietku (jedno pridá aj stierkovanie a maľbu), jedno na kontajner a jedno na omietku s podmienkou, ktorá neplatí. */
  function sOdporucaniami(): { def: DefiniciaKonfiguratora; krok: Krok } {
    const kroky = d.kroky.map((k, i) =>
      i === 0
        ? {
            ...k,
            odporucania: [
              { podmienka: { nie: { dlazdica: 'omietka' } }, text: 'Prvé – iba omietka.', dlazdica: 'omietka', tlacidlo: 'Pridať omietku' },
              { podmienka: { nie: { dlazdica: 'kontajner' } }, text: 'Kontajner.', dlazdica: 'kontajner' },
              {
                podmienka: { nie: { dlazdica: 'omietka' } },
                text: 'Druhé – omietka, stierkovanie a maľba.',
                dlazdica: 'omietka',
                aj: [{ dlazdica: 'stierkovanie', miestnosti: null, parametre: {}, mnozstvo: null }, { dlazdica: 'malba', miestnosti: null, parametre: {}, mnozstvo: null }],
              },
              { podmienka: { dlazdica: 'kontajner' }, text: 'Tretie – neplatí.', dlazdica: 'omietka', aj: [{ dlazdica: 'nivelizacia', miestnosti: null, parametre: {}, mnozstvo: null }] },
            ],
          }
        : k,
    )
    const def = { ...d, kroky }
    return { def, krok: kroky[0]! }
  }
  const zaklad = (def: DefiniciaKonfiguratora, konfig: KonfigModulu): ZakladPohladu => ({ definicia: def, konfig, miestnosti: M, vypocet: V, prirazka: '0.2', cenyDefinicie: snimka01() })

  it('ukáže sa to, ktoré pridá viac vecí, na mieste prvého; kľúče sú jedinečné', () => {
    const { def, krok } = sOdporucaniami()
    const o = odporucaniaKroku(zaklad(def, prazdnyKonfig()), krok)
    expect(o.map((x) => [x.kluc, x.dlazdica, x.text, x.tlacidlo])).toEqual([
      ['2', 'omietka', 'Druhé – omietka, stierkovanie a maľba.', null],
      ['1', 'kontajner', 'Kontajner.', null],
    ])
    expect(new Set(o.map((x) => x.kluc)).size).toBe(o.length)
    expect(o[0]?.oznam).toBe('Pridané: Stará omietka, Stierkovanie a Maľba')
  })

  it('rovnaký počet vecí: prvé v definícii; po pridaní obe zmiznú naraz', () => {
    const { def, krok } = sOdporucaniami()
    // stierkovanie aj maľba už sú – druhé by pridalo iba omietku (1 vec = ako prvé) → ostane prvé
    const ka: KontextAkcie = { definicia: def, miestnosti: M, vypocet: V, noveId: idVyskytov('b') }
    const k = ['stierkovanie', 'malba'].reduce((x, id) => zapniDlazdicu(ka, x, id).konfig, prazdnyKonfig())
    expect(odporucaniaKroku(zaklad(def, k), krok).map((x) => [x.kluc, x.text, x.tlacidlo])).toEqual([
      ['0', 'Prvé – iba omietka.', 'Pridať omietku'],
      ['1', 'Kontajner.', null],
    ])
    // omietka pridaná – na omietku nič neostane, kontajner áno
    const sOmietkou = zapniDlazdicu(ka, k, 'omietka').konfig
    expect(odporucaniaKroku(zaklad(def, sOmietkou), krok).map((x) => x.dlazdica)).toEqual(['kontajner'])
  })

  it('12 Drez: Zdravotechnika (drez a batéria) aj Vstavaný nábytok (drez, batéria a kôš) = jedno odporúčanie – z linky', () => {
    const d12 = definicia12()
    const krok = d12.kroky[0]!
    expect(krok.odporucania.filter((o) => o.dlazdica === 'drez')).toHaveLength(2)
    const zdravotechnika = { zapnuty: true, definicia: definicia03(), konfig: konfig03({ drez: [vec('x', { m2: 1 })] }) }
    const nabytok = { zapnuty: true, definicia: definiciaVyrobkov('vstavany-nabytok'), konfig: konfigVyrobkov('vstavany-nabytok', { linka: [vyskytV('l')] }) }
    const z12 = (ine: ZakladPohladu['ine'], konfig = prazdnyKonfig12()): ZakladPohladu => ({ definicia: d12, konfig, miestnosti: M, vypocet: V, prirazka: PRIRAZKA_12, cenyDefinicie: {}, ine })
    // iba jeden zdroj – jeho odporúčanie (dnešný stav)
    expect(odporucaniaKroku(z12({ zdravotechnika }), krok).map((x) => [x.text, x.tlacidlo])).toEqual([['V Zdravotechnike sa montuje kuchynský drez – drez a batéria sa rátajú tu.', 'Pridať drez a batériu']])
    expect(odporucaniaKroku(z12({ 'vstavany-nabytok': nabytok }), krok).map((x) => [x.text, x.tlacidlo])).toEqual([['Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.', null]])
    // oba zdroje: jedno odporúčanie – to s viac vecami (drez, batéria a kôš), jeden tvar tlačidla („Pridať“)
    const oba = odporucaniaKroku(z12({ zdravotechnika, 'vstavany-nabytok': nabytok }), krok)
    expect(oba.map((x) => [x.kluc, x.text, x.tlacidlo, x.oznam])).toEqual([['1', 'Vo Vstavanom nábytku je kuchynská linka – drez, batéria a kôš sa rátajú tu.', null, 'Pridané: Drez, Batéria a Odpadkový kôš pod drez']])
    // po pridaní drezu: ani jedno na drez, ukáže sa kôš (ak ešte nie je)
    const ka: KontextAkcie = { definicia: d12, miestnosti: M, vypocet: V, noveId: idVyskytov('d') }
    const sDrezom = zapniDlazdicu(ka, prazdnyKonfig12(), 'drez').konfig
    expect(odporucaniaKroku(z12({ zdravotechnika, 'vstavany-nabytok': nabytok }, sDrezom), krok).map((x) => x.dlazdica)).toEqual(['kos'])
  })
})

// ---------------------------------------------------------------------------------------------------------------
// Fáza C – práce na kusy s 0 ks po skripte v zákazke bez miestností
// ---------------------------------------------------------------------------------------------------------------

describe('fáza C – práce na kusy s návrhom, ktoré ostali 0 ks', () => {
  it('štart bez miestností dá Parapetom, Špaletám a Interiérovým dverám 0 ks; bez miestností pás nie je', () => {
    const k = bezMiestnosti()
    const nuly = ['parapety', 'spalety', 'intDvere'].filter((id) => k.dlazdice[id]?.vyskyty[0]?.kusy === '0')
    expect(nuly).toEqual(['parapety', 'spalety', 'intDvere'])
    expect(vyskytyBezKusov(z(k, []))).toEqual([])
    expect(pasBezKusov(z(k, []))).toBeNull()
  })

  it('zákazka s miestnosťami: pás s návrhom; Doplniť = jedna zmena, potom pás nie je; iné dlaždice sa nemenia', () => {
    const k = bezMiestnosti()
    const ciele = vyskytyBezKusov(z(k))
    expect(ciele.map((c) => [c.dlazdica, c.kusy])).toEqual([
      ['parapety', String(M.reduce((s, m) => s + m.okna, 0))],
      ['spalety', String(M.reduce((s, m) => s + m.okna, 0))],
      ['intDvere', String(M.filter((m) => m.znacky.includes('izba')).length)],
    ])
    const pas = pasBezKusov(z(k))!
    expect(pas.veta).toBe('Parapety, Špalety a parapety okien a Interiérové dvere majú 0\u00a0ks.')
    expect(pas.tlacidlo).toBe('Doplniť podľa návrhu')
    expect(pas.nazovPristupny).toBe(`Parapety (podľa okien: ${ciele[0]!.kusy}), Špalety a parapety okien (podľa okien: ${ciele[1]!.kusy}) a Interiérové dvere (podľa miestností: ${ciele[2]!.kusy})`)
    expect(pas.oznam).toBe('Doplnené podľa návrhu: Parapety, Špalety a parapety okien a Interiérové dvere')
    const po = doplnKusyPodlaNavrhu(k, pas.ciele)
    expect(pasBezKusov(z(po))).toBeNull()
    expect(po.dlazdice.parapety!.vyskyty[0]!.kusy).toBe(ciele[0]!.kusy)
    expect(po.dlazdice.intDvere!.vyskyty[0]!.kusy).toBe(ciele[2]!.kusy)
    expect(po.dlazdice.omietka).toEqual(k.dlazdice.omietka)
    // neznámy výskyt sa preskočí
    expect(doplnKusyPodlaNavrhu(k, [{ dlazdica: 'parapety', vyskyt: 'nie-je', kusy: '3' }])).toEqual(k)
  })

  it('jedna práca: „…: zatiaľ 0 ks.“; návrh 0 (bez okien) ani ručný počet pás nevyvolajú; ďalší výskyt sa nehlási', () => {
    const k = bezMiestnosti()
    const ibaDvere = doplnKusyPodlaNavrhu(k, vyskytyBezKusov(z(k)).filter((c) => c.dlazdica !== 'intDvere'))
    expect(pasBezKusov(z(ibaDvere))?.veta).toBe('Interiérové dvere: zatiaľ 0\u00a0ks.')
    // miestnosti bez okien: návrh okien je 0 – Parapety a Špalety sa nehlásia
    const bezOkien = M.map((m) => ({ ...m, okna: 0 }))
    expect(vyskytyBezKusov(z(k, bezOkien)).map((c) => c.dlazdica)).toEqual(['intDvere'])
    // ručne zadaný počet (najmenej 1) pás nevyvolá
    const vyskyt = k.dlazdice.intDvere!.vyskyty[0]!.id
    expect(vyskytyBezKusov(z(nastavKusy(ibaDvere, 'intDvere', vyskyt, '2')))).toEqual([])
    // druhý výskyt s 0 ks (iba prvý výskyt dlaždice ako pri páse bez miestností)
    const ka: KontextAkcie = { definicia: d, miestnosti: M, vypocet: V, noveId: idVyskytov('p') }
    const druhy = pridajVyskyt(ka, doplnKusyPodlaNavrhu(k, vyskytyBezKusov(z(k))), 'parapety').konfig
    const s = druhy.dlazdice.parapety!
    const sNulou = { ...druhy, dlazdice: { ...druhy.dlazdice, parapety: { ...s, vyskyty: s.vyskyty.map((v, i) => (i === 1 ? { ...v, kusy: '0' } : v)) } } }
    expect(vyskytyBezKusov(z(sNulou))).toEqual([])
  })
})
