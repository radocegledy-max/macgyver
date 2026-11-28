/**
 * Pohľad obrazovky pre schopnosti kola k17 (docs/KOLO-K17.md U1 – U24, B-obr) nad malou testovacou definíciou
 * `lib/testy/jadro-k17.ts` – texty a čísla tak, ako ich obrazovka ukáže.
 */
import { describe, expect, it } from 'vitest'
import { vypocitajModul } from '@/lib/kalkulacia'
import { generujModul, modulZGenerovania, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, KonfigModulu, ObsahZakazky, PolozkaDefinicie, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { definicia03, konfig03, vec } from '@/lib/testy/zdravotechnika'
import { definicia04, konfig04, vec04 } from '@/lib/testy/elektroinstalacia'
import { definicia01, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia17, konfig17, vstup17 } from '@/lib/testy/klimatizacie'
import { definiciaVyrobkov, konfigVyrobkov, vecV, vstupVyrobkov } from '@/lib/testy/vyrobky'
import { BEZ_01, definiciaK17, dlazdicaK17, KATALOG_K17, konfigK17, snimkaK17, sucastK17, vecK17, vstupK17, vyskytK17 } from '@/lib/testy/jadro-k17'
import {
  akuzativ,
  hlavnyRiadok,
  jePocetSNavrhom,
  naKusRiadku,
  pasMiestnosti,
  teloHned,
  textKusov,
  textSpoluVeci,
  vetaNavrhu,
  blokKarty,
  cenaHlavicky,
  cenaZaKus,
  cenyVolieb,
  cipyPloch,
  doplnenieZakazky,
  idPodlaKluca,
  kartyVolieb,
  mjVlastnejVolby,
  mnozstvoModulu,
  odkialRiadku,
  pasPrepojenia,
  bezCenyKlucov,
  kluceVyskytuVeci,
  popisyStlpcov,
  rozpisOdkial,
  vecBezVyberu,
  rychleStarty,
  skupinaPohladu,
  suhrny,
  textZapnutejVMj,
  vetaBezVolby,
  vetaHlavneho,
  vetaNaTrase,
  vetaPodlaPlochy,
  vetaRezervy,
  vetaVazby,
  vetyPloch,
  vetyVyskytu,
  vzorTextu,
  zoznamRozpoctu,
  type ZakladPohladu,
} from './pohlad'

const NB = / /g
const t = (x: string) => x.replace(NB, ' ')
const m = miestnostiVzoru()
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
const D = definiciaK17()
const z = (konfig: KonfigModulu, x: Partial<ZakladPohladu> = {}): ZakladPohladu => ({
  definicia: D,
  konfig,
  miestnosti: m,
  vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
  prirazka: '0.2',
  cenyDefinicie: snimkaK17(),
  zdroje: BEZ_01,
  ...x,
})
/** Generovanie a engine nad voľbami (riadky modulu = generované riadky, id = kľúč). */
function modul(konfig: KonfigModulu, zdroje: Readonly<Record<string, ZdrojPrac>> = BEZ_01, definicia = D) {
  const gen = generujModul(vstupK17(konfig, zdroje, definicia))
  const mod = modulZGenerovania(gen, '0.2')
  const vm = vypocitajModul(mod, { vymery: null, sadzbaDph: '0' })
  const ids = idPodlaKluca(mod.polozky)
  return { gen, mod, vm, ids, suhrny: suhrny(definicia, gen, ids, vm) }
}

/** 01: dlažba pl1 (Kúpeľňa + WC), pl2 (Chodba); obklad ob1 (Kúpeľňa) a mozaika s vlastným množstvom ob2. */
const zdroje01 = (zapnuty = true): Record<string, ZdrojPrac> => ({
  'stavba-praca': {
    zapnuty,
    definicia: definicia01(),
    konfig: prazdnyKonfig({
      dlazdice: {
        dlazba: { zapnuta: true, vyskyty: [vyskytK17('pl1', { miestnosti: ['m5', 'm6'] }), vyskytK17('pl2', { miestnosti: ['m7'], parametre: { format: 'f30x30' } })] },
        obklad: { zapnuta: true, vyskyty: [vyskytK17('ob1', { miestnosti: ['m5'] }), vyskytK17('ob2', { parametre: { format: 'moz' }, vlastne: '2.5' })] },
      },
    }),
  },
})

describe('U12 – súčty v MJ (réžia v hodinách)', () => {
  it('vypnutá kusová dlaždica v MJ súčtu „4 hod · 168 €“, zapnutá „4 hod · 168,00 €“, krok „5 hod · 210 €“, rozpočet a lišta v hodinách', () => {
    expect(t(cenaHlavicky(z(konfigK17()), dl(D, 'koordinacia'), null).text)).toBe('4 hod · 168 €')
    expect(t(cenaHlavicky(z(konfigK17()), dl(D, 'dohlad'), null).text)).toBe('1 hod · 42 €')
    const k = konfigK17({ koordinacia: [vyskytK17('ko')], dohlad: [vyskytK17('do')] })
    const r = modul(k)
    expect(t(r.suhrny.kroky.rezia?.text ?? '')).toBe('5 hod · 210 €')
    expect(t(textZapnutejVMj(D, dl(D, 'koordinacia'), '4', r.suhrny.dlazdice.koordinacia!) ?? '')).toBe('4 hod · 168,00 €')
    expect(textZapnutejVMj({}, dl(D, 'koordinacia'), '4', r.suhrny.dlazdice.koordinacia!)).toBeNull()
    const zoznam = zoznamRozpoctu(D, r.gen, r.mod.polozky, r.vm)
    expect(zoznam.kroky.map((x) => [x.krok, x.mnozstvo && t(x.mnozstvo)])).toEqual([['rezia', '5 hod']])
    expect(t(zoznam.mnozstvo ?? '')).toBe('5 hod')
    expect(t(mnozstvoModulu(D, r.mod.polozky) ?? '')).toBe('5 hod')
    expect(mnozstvoModulu({}, r.mod.polozky)).toBeNull()
    // krok bez riadkov v MJ súčtu ostáva „počet · suma“
    const veci = modul(konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }))
    expect(t(veci.suhrny.kroky.veci?.text ?? '')).toMatch(/^1 · \d+ €$/)
    expect(zoznamRozpoctu(D, veci.gen, veci.mod.polozky, veci.vm).mnozstvo).toBeUndefined()
  })
})

describe('U11 – väzba na zákazku: štart „Podľa zákazky“, pás doplnenia, tichá veta', () => {
  const okna: ObsahZakazky = { okna: { nazov: 'Okná', polozky: [{ predmet: 'Okno', sekcia: 'Okná' }] } }
  it('karta štartu: hodiny a „Podľa: Okná“; bez iného obsahu čo štart pridá', () => {
    const s = rychleStarty(z(konfigK17(), { obsah: okna })).find((x) => x.id === 'zakazka')
    expect(s && [t(s.popis), s.podla]).toEqual(['5 hod · 210 €', 'Podľa: Okná'])
    const prazdna = rychleStarty(z(konfigK17(), { obsah: {} })).find((x) => x.id === 'zakazka')
    expect(prazdna && [t(prazdna.popis), prazdna.podla]).toEqual(['4 hod · 168 €', 'V zákazke zatiaľ nie je nič iné – pribudne iba Koordinácia.'])
    // bez obsahu (iný konfigurátor) štart „Podľa zákazky“ nič nepridá – bez riadku „Podľa:“
    expect(rychleStarty(z(konfigK17())).find((x) => x.id === 'zakazka')?.podla).toBeUndefined()
    expect(rychleStarty(z(konfigK17(), { obsah: okna })).find((x) => x.id === 'kupelna')?.podla).toBeUndefined()
  })

  it('pás doplnenia: chýbajúca dlaždica s platnou väzbou, odhad v hodinách a eurách; odobratá sa neponúkne', () => {
    const k = konfigK17({ koordinacia: [vyskytK17('ko')] })
    const p = doplnenieZakazky(z(k, { obsah: okna }))
    expect(p && [p.dlazdice, t(p.veta), t(p.tlacidlo), t(p.nazovPristupny)]).toEqual([['dohlad'], 'Podľa zákazky ešte chýba: Dohľad pri osádzaní okien (okná) · 1 hod.', 'Pridať · 42 €', 'podľa zákazky: Dohľad pri osádzaní okien · 1 hod'])
    expect(doplnenieZakazky(z(k, { obsah: {} }))).toBeNull()
    expect(doplnenieZakazky(z(k))).toBeNull()
    const odobrata: KonfigModulu = { ...k, dlazdice: { ...k.dlazdice, dohlad: { zapnuta: false, vyskyty: [vyskytK17('do')] } } }
    expect(doplnenieZakazky(z(odobrata, { obsah: okna }))).toBeNull()
    // dve dlaždice: obsahy zákazky v zátvorke (kolo k19 C1) a „Doplniť“
    const d2 = definiciaK17()
    dl(d2, 'koordinacia').kZakazke = { obsah: [{ modul: 'dvere', co: 'dvere' }] }
    const dve = doplnenieZakazky(z(konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }), { definicia: d2, obsah: { ...okna, dvere: { nazov: 'Dvere', polozky: [{ predmet: 'Dvere', sekcia: '' }] } } }))
    expect(dve && [t(dve.veta), t(dve.tlacidlo)]).toEqual(['Podľa zákazky (okná, dvere) ešte chýba: Dohľad pri osádzaní okien a Koordinácia · 5 hod.', 'Doplniť · 210 €'])
  })

  it('tichá veta zapnutej dlaždice, ktorej väzba neplatí; „vždy“ a platná väzba bez vety', () => {
    expect(vetaVazby({ obsah: {} }, dl(D, 'dohlad'))).toBe('V zákazke zatiaľ chýba, čoho sa to týka: okná.')
    expect(vetaVazby({ obsah: okna }, dl(D, 'dohlad'))).toBeNull()
    expect(vetaVazby({ obsah: {} }, dl(D, 'koordinacia'))).toBeNull()
    expect(vetaVazby({}, dl(D, 'dohlad'))).toBeNull()
    expect(vetaVazby({ obsah: {} }, { kZakazke: { obsah: [{ modul: 'okna', co: 'okná' }, { modul: 'dvere', co: 'dvere' }, { modul: 'x', co: 'x' }] } })).toBe('V zákazke zatiaľ chýba, čoho sa to týka: okná, dvere alebo x.')
  })
})

describe('U10 – karty veci', () => {
  it('cena za kus celého výrobku, „pridaná · zatiaľ nikde“, kusy a suma; blok s kusmi po miestnostiach', () => {
    const prazdne = kartyVolieb(z(konfigK17()), dl(D, 'svietidlo'), { vyskyty: {} }, {})
    expect(prazdne.map((k) => [k.volba, t(k.cena), k.suma, k.stitok.text])).toEqual([
      ['plafon', '48,00 € / ks', null, 'z cenníka'],
      ['nastenne', '42,00 € / ks', null, 'z cenníka'],
      ['zavesne', '72,00 € / ks', null, 'z cenníka'],
    ])
    const bez = konfigK17({ svietidlo: [vecK17('s1', {}, 0, { parametre: { typ: 'plafon' } })] })
    const r0 = modul(bez)
    expect(kartyVolieb(z(bez), dl(D, 'svietidlo'), r0.gen, r0.suhrny.vyskyty)[0]?.suma).toBe('pridaná · zatiaľ nikde')
    const b0 = blokKarty(z(bez), dl(D, 'svietidlo'), bez.dlazdice.svietidlo!.vyskyty[0]!, r0.gen.vyskyty.s1!, r0.suhrny.vyskyty.s1)
    expect([b0.mnozstvo, b0.meta, b0.maMiestnost, b0.bezMnozstva]).toEqual([null, 'zatiaľ nikde', false, 'zatiaľ nikde'])
    const s = konfigK17({ svietidlo: [vecK17('s1', { m1: 2, m3: 1 }, 0, { parametre: { typ: 'plafon' } })] })
    const r = modul(s)
    expect(t(kartyVolieb(z(s), dl(D, 'svietidlo'), r.gen, r.suhrny.vyskyty)[0]?.suma ?? '')).toBe('3 ks · 144,00 €')
    const b = blokKarty(z(s), dl(D, 'svietidlo'), s.dlazdice.svietidlo!.vyskyty[0]!, r.gen.vyskyty.s1!, r.suhrny.vyskyty.s1)
    expect([t(b.kde), b.mnozstvo && t(b.mnozstvo), t(b.meta), b.maMiestnost]).toEqual(['Obývačka 2×, Spálňa', '3 ks', '3 ks · spolu 144,00 €', true])
  })
})

describe('U16 – cena celého výrobku pri čipe', () => {
  it('jednotka + rúry pri trase výskytu; bez výskytu predvolená trasa', () => {
    const p = dl(D, 'klima').parametre.find((x) => x.id === 'vykon') as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
    const k = konfigK17()
    expect(Object.fromEntries(Object.entries(cenyVolieb(z(k), dl(D, 'klima'), p)).map(([a, b]) => [a, t(b)]))).toEqual({ k25: '888,00 €', k35: '1 044,00 €', k50: '1 296,00 €' })
    const v: Vyskyt = vecK17('k1', { m1: 1 }, 0, { parametre: { trasa: '10' } })
    expect(t(cenyVolieb(z(k), dl(D, 'klima'), p, v).k25 ?? '')).toBe('996,00 €')
  })
})

describe('U7 – veta podľa plochy a „Zmeniť na …“', () => {
  it('predvolená voľba nesedí s plochou → čip; zvolená sedí → „Podľa plochy …“; bez kusu v miestnosti nič', () => {
    const k = konfigK17()
    const v = vetaPodlaPlochy(z(k), dl(D, 'klima'), vecK17('k1', { m1: 1 }))
    expect(v && [t(v.text), v.zmenit && t(v.zmenit.text)]).toEqual(['Obývačka má 21,84 m² – zvyčajne sa tam dáva 2,5 kW.', 'Zmeniť na 2,5 kW'])
    const ok = vetaPodlaPlochy(z(k), dl(D, 'klima'), vecK17('k1', { m1: 1, m3: 1 }, 0, { parametre: { vykon: 'k25' } }))
    expect(ok && [t(ok.text), ok.zmenit]).toEqual(['Podľa plochy: Obývačka 21,84 m² a Spálňa 13,60 m² – 2,5 kW.', null])
    expect(vetaPodlaPlochy(z(k), dl(D, 'klima'), vecK17('k1', {}, 2))).toBeNull()
    expect(vetaPodlaPlochy(z(k), dl(D, 'umyvadlo'), vecK17('u1', { m5: 1 }))).toBeNull()
    const bezRozmeru = m.map((x) => (x.kod === 'm1' ? { ...x, dlzka: null, sirka: null } : x))
    expect(t(vetaPodlaPlochy(z(k, { miestnosti: bezRozmeru }), dl(D, 'klima'), vecK17('k1', { m1: 1 }))?.text ?? '')).toBe('Obývačka nemá rozmery – výkon sa podľa plochy nedá navrhnúť.')
    // rôzne pásma (rozdelenie výskytu odložené – K9): veta bez čipu
    const velka = m.map((x) => (x.kod === 'm3' ? { ...x, dlzka: '7', sirka: '6' } : x))
    const mix = vetaPodlaPlochy(z(k, { miestnosti: velka }), dl(D, 'klima'), vecK17('k1', { m1: 1, m3: 1 }, 0, { parametre: { vykon: 'k25' } }))
    expect(mix && [t(mix.text), mix.zmenit]).toEqual(['Spálňa má 42,00 m² – zvyčajne sa tam dáva 5,0 kW.', null])
  })
})

describe('U6 – násobok číselným parametrom', () => {
  it('tichá veta riadku „2 ks × 5 m (dĺžka trasy)“ a riadok v skupine veci; veta hlavného so základom z parametra', () => {
    const k = konfigK17({ klima: [vecK17('k1', { m1: 1, m3: 1 }, 0, { parametre: { vykon: 'k25' } })] })
    const r = modul(k)
    const rura = r.gen.vyskyty.k1!.sucasti.find((s) => s.id === 'rura')!
    expect(t(vetaNaTrase(rura, '2') ?? '')).toBe('2 ks × 5 m (dĺžka trasy)')
    const s = skupinaPohladu(z(k), dl(D, 'klima'), k.dlazdice.klima!.vyskyty[0]!, r.gen.vyskyty.k1!)
    expect(s.riadky.find((x) => x.id === 'rura')?.naTrase && t(s.riadky.find((x) => x.id === 'rura')!.naTrase!)).toBe('2 ks × 5 m (dĺžka trasy)')
    expect(s.riadky.find((x) => x.id === 'jednotka')?.naTrase).toBeUndefined()
    const zlab = vetaHlavneho(dl(D, 'klima'), { ...rura, zHlavneho: { zaklad: '10', sRezervou: '10', delitel: { hodnota: '2', povodne: '2', upravene: false } }, mnozstvo: '5', mj: 'ks' }, { druh: 'hlavne', zParametra: 'trasa', delitel: '2', textDelitela: 'žľab má' })
    expect(zlab && [t(zlab.pocet), t(zlab.zaklad), zlab.delitel?.pred]).toEqual(['5 ks', 'dĺžka trasy spolu 10 m', 'žľab má'])
    expect(vetaNaTrase({ zParametra: rura.zParametra, zHlavneho: { zaklad: '10', sRezervou: '10' } }, '2')).toBeNull()
  })
})

describe('U4 – pás prepojenia za krok', () => {
  const ine03: Record<string, ZdrojPrac> = {
    zdravotechnika: { zapnuty: true, definicia: definicia03(), konfig: konfig03({ umyvadlo: [vec('z1', { m5: 1, m6: 1 }), vec('z2', { m5: 1 }, 0, { parametre: { bat: 'podom' } })] }) },
  }
  const ine04: Record<string, ZdrojPrac> = {
    elektroinstalacia: { zapnuty: true, definicia: definicia04(), konfig: konfig04({ svetla: [vec04('s1', { m1: 2, m2: 3, m5: 1 }, 0)] }) },
  }
  const krok = D.kroky.find((k) => k.id === 'veci')!
  it('veci s počtami po miestnostiach a tvarom zdroja; viac dlaždíc = vety za sebou a „Pridať to isté“', () => {
    const p = pasPrepojenia(z(konfigK17(), { ine: ine03 }), krok)
    expect(p && [p.dlazdice, t(p.veta), p.tlacidlo]).toEqual([['umyvadlo'], 'V Zdravotechnike sú umývadlá v miestnostiach Kúpeľňa 2 a WC 1 (3 ks).', 'Pridať umývadlá'])
    const s = pasPrepojenia(z(konfigK17(), { ine: ine04 }), krok)
    expect(s && t(s.veta)).toMatch(/^V Elektroinštalácii sú svetlá v miestnostiach Obývačka 2, Kuchyňa 3 a Kúpeľňa 1 \(6 \S+\)\.$/)
    const obe = pasPrepojenia(z(konfigK17(), { ine: { ...ine03, ...ine04 } }), krok)
    expect(obe && [obe.dlazdice, obe.tlacidlo]).toEqual([['umyvadlo', 'svietidlo'], 'Pridať to isté'])
    // už pridané kusy: „aj v …“
    const uz = pasPrepojenia(z(konfigK17({ umyvadlo: [vecK17('u1', { m5: 1 })] }), { ine: ine03 }), krok)
    expect(uz && t(uz.veta)).toBe('V Zdravotechnike sú umývadlá aj v miestnosti WC (1 ks).')
  })

  it('plochy práce: miestnosti a m² plôch bez výrobku', () => {
    const p = pasPrepojenia(z(konfigK17(), { zdroje: zdroje01(), ine: zdroje01() }), D.kroky.find((k) => k.id === 'obklad')!)
    expect(p && [p.dlazdice, p.tlacidlo]).toEqual([['dlazba', 'obklad'], 'Pridať to isté'])
    expect(t(p?.veta ?? '')).toMatch(/^V Stavbe – práca sa kladie v miestnostiach Kúpeľňa, WC a Chodba \(\d+,\d\d m²\)\. V Stavbe – práca sa kladie v miestnosti Kúpeľňa \(\d+,\d\d m²\)\.$/)
  })
})

describe('U1 + U2 – plochy práce a balenie', () => {
  it('čipy plôch: vybraná, voľná, v inom výrobku tlmene; vety a pole m²; veta rezervy s balením', () => {
    const k = konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] }), vyskytK17('d2', { parametre: { vyrobok: 'x' }, plochy: ['pl2'] })] })
    const zz = z(k, { zdroje: zdroje01() })
    const c = cipyPloch(zz, dl(D, 'dlazba'), k.dlazdice.dlazba!.vyskyty[0]!)
    expect(c.map((x) => [x.plocha, x.vybrana, x.inde?.vyskyt ?? null])).toEqual([
      ['pl1', true, null],
      ['pl2', false, 'd2'],
    ])
    expect(t(c[1]!.doplnok)).toMatch(/ · teraz /)
    const r = modul(k, zdroje01())
    const v = r.gen.vyskyty.d1!
    expect(vetaRezervy(v)?.map((x) => t(x.text)).join('')).toBe('5,67 m² + 10 % = 6,24 m² → 6 balení po 1,08 m² = 6,48 m²')
    expect(t(odkialRiadku(D, r.gen, { vyskyt: 'd1', dlazdica: 'dlazba', sucast: null }) ?? '')).toBe('5,67 m² + 10 %, balenie 1,08 m²')
    const b = blokKarty(zz, dl(D, 'dlazba'), k.dlazdice.dlazba!.vyskyty[0]!, v, r.suhrny.vyskyty.d1)
    expect([t(b.kde), b.maMiestnost, b.bezMnozstva]).toEqual(['Kúpeľňa, WC', true, 'bez plôch'])
    expect(vetyPloch(zz, dl(D, 'dlazba'), k.dlazdice.dlazba!.vyskyty[0]!, v, 'Dlažba 60 × 60')).toEqual({ vybrat: null, zanikle: null, rozmer: null, pole: null })
    const nic = vyskytK17('d3', { parametre: { vyrobok: 'd60' } })
    expect(vetyPloch(zz, dl(D, 'dlazba'), nic, v, 'Dlažba 60 × 60').vybrat).toBe('Ťuknite na plochu zo Stavby – práca, kam Dlažba 60 × 60 pôjde.')
    expect(vetyPloch(zz, dl(D, 'dlazba'), { ...nic, vlastne: '3' }, v, 'X').pole).toMatch(/^Zadané ručne/)
    expect(vetyPloch(zz, dl(D, 'dlazba'), nic, { mj: 'm²', zanikle: 1 }, 'X').zanikle).toBe('Jedna plocha zo Stavby – práca už nie je – nič sa z nej neráta.')
    expect(t(vetyPloch(zz, dl(D, 'dlazba'), nic, { mj: 'm²', zanikle: 2 }, 'X').zanikle ?? '')).toBe('2 plochy zo Stavby – práca už nie sú – nič sa z nich neráta.')
    expect(vetyPloch(z(k, { zdroje: zdroje01(false) }), dl(D, 'dlazba'), nic, v, 'X').pole).toBe('Konfigurátor Stavba – práca je v tejto zákazke vypnutý – plochy sa nedajú zistiť. Zadajte, koľko m² sa kúpi:')
    expect(vetyPloch(z(k, { zdroje: { 'stavba-praca': { zapnuty: true, definicia: definicia01(), konfig: prazdnyKonfig() } } }), dl(D, 'dlazba'), nic, v, 'X').pole).toBe('V Stavbe – práca zatiaľ nie je žiadna plocha – zadajte, koľko m² sa kúpi:')
    expect(vetyPloch(zz, dl(D, 'silikon'), nic, v, 'X')).toEqual({ vybrat: null, zanikle: null, rozmer: null, pole: null })
  })
})

describe('U23 – súprava „za okno“', () => {
  it('predvolená voľba na kusy inej dlaždice: cena položky za jeden kus; iná súprava ako doteraz', () => {
    const montaz = dlazdicaK17({
      id: 'montaz',
      nazov: 'Montáž',
      bezHlavnehoRiadku: true,
      mnozstvo: { druh: 'vypinac' },
      parametre: [{ typ: 'info', id: 'ako', nazov: 'Ako sa ráta', podmienka: null, predvolena: 'za', volby: [{ id: 'za', nazov: 'Za každé', kratko: null, nazovVRiadku: null, neutralna: true, znacky: [] }, { id: 'set', nazov: 'Spolu', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }] }],
      sucasti: [
        sucastK17('za', 'Montáž za kus', KATALOG_K17.zarubna, { mnozstvo: { druh: 'kusyDlazdic', znacka: 'okno', tvary: ['okno', 'okná', 'okien'] }, podmienka: { parameter: 'ako', je: ['za'] } }),
        sucastK17('set', 'Montáž spolu', KATALOG_K17.vesiak, { podmienka: { parameter: 'ako', je: ['set'] } }),
      ],
    })
    const d = definiciaK17({ kroky: [{ id: 'k', nazov: 'k', otazka: 'k?', sekcia: 'k', dlazdice: [montaz], detaily: null, odporucania: [], vlastnaPraca: false }] })
    expect(t(cenaZaKus(z(konfigK17(), { definicia: d }), montaz).text)).toBe('102,00 € za okno')
    // predvolená voľba s vlastným riadkom (paušál – 03 Rozvody): cena súpravy ako doteraz
    const pausal = { ...montaz, parametre: [{ ...(montaz.parametre[0] as Extract<Dlazdica['parametre'][number], { typ: 'info' }>), predvolena: 'set' }] }
    const d2 = definiciaK17({ kroky: [{ ...(d.kroky[0] as DefiniciaKonfiguratora['kroky'][number]), dlazdice: [pausal] }] })
    expect(t(cenaZaKus(z(konfigK17(), { definicia: d2 }), pausal).text)).toBe('14,40 €')
  })
})

describe('U15, U13, O-5, O-3 – vety s odkazom, vzor textu, voľba bez ceny, MJ vlastnej voľby', () => {
  const POLOZKY: Record<string, PolozkaDefinicie> = { [KATALOG_K17.umyvadloDoska]: { nazov: 'Umývadlo na dosku', mj: 'ks', aktivna: true, udaje: { popis: 'biela keramika' } } }
  it('veta s odkazom na iný konfigurátor; vzor textu z údajov zvoleného výrobku', () => {
    const v = vyskytK17('u1', { parametre: {} })
    expect(vetyVyskytu(z(konfigK17()), dl(D, 'umyvadlo'), v)).toEqual([{ text: 'Skrinku pod umývadlo pridáte vo vstavanom nábytku.', odkaz: { href: expect.stringContaining('vstavany-nabytok') as unknown as string, text: 'Vstavaný nábytok' } }])
    const dekor = dl(D, 'umyvadlo').parametre.find((p) => p.id === 'dekor') as Extract<Dlazdica['parametre'][number], { typ: 'text' }>
    expect(vzorTextu(z(konfigK17()), dl(D, 'umyvadlo'), v, dekor, POLOZKY)).toBe('biela keramika')
    expect(vzorTextu(z(konfigK17()), dl(D, 'umyvadlo'), { parametre: { typ: 'zavesne' } }, dekor, POLOZKY)).toBe('napr. biela lesk')
    expect(vzorTextu(z(konfigK17()), dl(D, 'umyvadlo'), v, { ...dekor, udaj: undefined }, POLOZKY)).toBe('napr. biela lesk')
  })

  it('súčasť s cenou podľa nezvolenej voľby: veta; zvolená voľba bez vety; MJ ceny vlastnej voľby zo súčasti', () => {
    const d = definiciaK17()
    const u = dl(d, 'umyvadlo')
    const typ = u.parametre.find((p) => p.id === 'typ') as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>
    typ.predvolena = null
    typ.bezPredvolenej = true
    expect(vetaBezVolby(u, { parametre: {} }, konfigK17(), 'umyvadlo')).toBe('Vyberte niektorú voľbu vyššie – kým nie je vybraná, riadok je bez ceny.')
    expect(vetaBezVolby(u, { parametre: { typ: 'doska' } }, konfigK17(), 'umyvadlo')).toBeNull()
    expect(vetaBezVolby(u, { parametre: {} }, konfigK17(), 'bateria')).toBeNull()
    expect(mjVlastnejVolby(dl(D, 'klima'), 'vykon')).toBe('ks')
    expect(mjVlastnejVolby({ mj: 'ks', sucasti: [sucastK17('k', 'K', null, { mj: 'bm', cena: { druh: 'podlaParametra', parameter: 'v', volby: {}, pravidlo: null, inak: null } })] }, 'v')).toBe('bm')
  })
})

describe('prechod nad skutočnými definíciami (D1 – D4): vec s tvarmi, hlavná súčasť pri veci, počet dverí, pás miestností', () => {
  it('tvary veci mimo mriežky: „1 pás“, „2 m na pás“, 4. pád; vec s hlavnou súčasťou nie je doplnok; dvere s návrhom', () => {
    expect(akuzativ('klimatizácia')).toBe('klimatizáciu')
    expect(akuzativ('kazetová klimatizácia')).toBe('kazetovú klimatizáciu')
    expect(akuzativ('pás')).toBe('pás')
    expect(t(textKusov('2', ['pás', 'pásy', 'pásov']))).toBe('2 pásy')
    expect(t(textKusov('2'))).toBe('2 ks')
    expect(t(textKusov('2.5', ['pás', 'pásy', 'pásov']))).toBe('2,5 ks')
    expect(naKusRiadku({ mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [] } }, { naKus: { krat: '2', povodne: '2', upravene: false }, mnozstvo: '2', mj: 'm' }, ['pás', 'pásy', 'pásov'])?.jednotka).toBe('m na pás')
    expect(teloHned(dl(D, 'umyvadlo'))).toBe(false)
    expect(teloHned(dl(D, 'skarovacia'))).toBe(true)
    expect(jePocetSNavrhom(dl(D, 'lista'))).toBe(true)
    const k = konfigK17({ dlazba: [vyskytK17('d1', { parametre: { vyrobok: 'd60' }, plochy: ['pl1'] })], lista: [vyskytK17('l1')] })
    const r = modul(k, zdroje01())
    expect(t(vetaNavrhu(D, dl(D, 'lista'), r.gen.vyskyty.l1!)?.text ?? '')).toMatch(/^Návrh: \d+$/)
    expect(vetaNavrhu(D, dl(D, 'lista'), { ...r.gen.vyskyty.l1!, vlastne: true })).toEqual({ upravene: true, text: 'zadané ručne' })
    expect(odkialRiadku(D, r.gen, { vyskyt: 'l1', dlazdica: 'lista', sucast: null })).toBe('návrh')
    // 09 (odvodené počty) bez plôch v páse; 17 s voľbou podľa plochy s plochami
    expect(pasMiestnosti(definiciaK17({ kroky: D.kroky.filter((x) => x.id === 'doplnky') })).plochy).toBe(false)
    expect(pasMiestnosti(definiciaK17({ kroky: D.kroky.filter((x) => x.id === 'veci') })).plochy).toBe(true)
  })

  it('hlavný riadok karty so súčasťami má iba svoju sumu; päta „Spolu za 1 klimatizáciu“', () => {
    const d = definiciaK17()
    const sv = dl(d, 'svietidlo')
    sv.sucasti = [sucastK17('tienidlo', 'Tienidlá', KATALOG_K17.zavesne, { mnozstvo: { druh: 'hlavne', krat: '2' } })]
    const k = konfigK17({ svietidlo: [vecK17('s1', { m1: 1 }, 0, { parametre: { typ: 'plafon' } })] })
    const r = modul(k, BEZ_01, d)
    const h = hlavnyRiadok(z(k, { definicia: d }), sv, k.dlazdice.svietidlo!.vyskyty[0]!, r.gen.vyskyty.s1!, r.suhrny.vyskyty.s1)
    expect(t(h.suma)).toBe('48,00 €')
    const kl = { ...dl(D, 'klima'), tvary: ['klimatizácia', 'klimatizácie', 'klimatizácií'] as [string, string, string] }
    const dk = definiciaK17({ kroky: D.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((y) => (y.id === 'klima' ? kl : y)) })) })
    const kk = konfigK17({ klima: [vecK17('k1', { m1: 1 }, 0, { parametre: { vykon: 'k25' } })] })
    const rk = modul(kk, BEZ_01, dk)
    expect(t(textSpoluVeci(z(kk, { definicia: dk }), kl, kk.dlazdice.klima!.vyskyty[0]!, rk.gen.vyskyty.k1!))).toBe('Spolu za 1 klimatizáciu · 888,00 € za klimatizáciu')
  })
})

describe('„odkiaľ“ zlúčeného riadku pri veci mimo mriežky (fáza C – 17 Klimatizácie)', () => {
  it('ako riadok výskytu „Obývačka · 2,5 kW“ (miestnosti, voľby), výskyty oddelené bodkočiarkou – bez holého čísla', () => {
    const D17 = definicia17()
    const k = konfig17({ klima: [vecK17('k1', { m1: 1 }, 0, { parametre: { vykon: 'k25' } }), vecK17('k2', { m3: 1, m4: 1 }, 0, { parametre: { vykon: 'k35' } })] })
    const gen = generujModul(vstup17(k))
    const rura = gen.riadky.find((r) => r.sucast === 'rura14' && (r.zlozenie?.length ?? 0) > 1)!
    const popisy = popisyStlpcov(D17, k)
    expect(t(rozpisOdkial(D17, gen, rura.zlozenie!, popisy))).toBe('Obývačka · 2,5 kW; Spálňa, Detská izba · 3,5 kW')
    const jednotka = gen.riadky.find((r) => r.vyskyt === 'k1' && r.zlozenie?.length === 1)!
    expect(t(rozpisOdkial(D17, gen, jednotka.zlozenie!, popisy))).toBe('Obývačka · 2,5 kW')
    // bez volieb vo výskyte iba miestnosti, aj tak oddelené bodkočiarkou
    expect(t(rozpisOdkial(D17, gen, rura.zlozenie!, new Map()))).toBe('Obývačka; Spálňa, Detská izba')
  })
})

describe('vec bez vybraného výrobku (fáza C – 16 Mobiliár): „bez ceny“ namiesto „0,00 €“', () => {
  it('všetky riadky bez ceny = bez ceny; s výrobkom suma; vec bez parametra bez predvolenej voľby sa nemení (01 – 05)', () => {
    const D16 = definiciaVyrobkov('mobiliar')
    const sedacka = dl(D16, 'sedacka')
    const p = sedacka.parametre.find((x) => x.typ === 'cena' && x.bezPredvolenej === true)!
    expect(vecBezVyberu(sedacka)).toBe(true)
    expect(vecBezVyberu(dl(definicia03(), 'umyvadlo'))).toBe(false)
    const stav = (parametre: Record<string, HodnotaParametra>) => {
      const k = konfigVyrobkov('mobiliar', { sedacka: [vecV('s1', { m1: 1 }, parametre)] })
      const gen = generujModul(vstupVyrobkov('mobiliar', k))
      const mod = modulZGenerovania(gen, '0')
      const vm = vypocitajModul(mod, { vymery: null, sadzbaDph: '0' })
      return bezCenyKlucov(kluceVyskytuVeci(k, gen, 's1'), idPodlaKluca(mod.polozky), vm)
    }
    expect(stav({})).toBe(true)
    const volba = (p as Extract<Dlazdica['parametre'][number], { typ: 'cena' }>).volby[0]!.id
    expect(stav({ [p.id]: volba })).toBe(false)
    expect(bezCenyKlucov([], new Map(), { polozky: {} } as never)).toBe(false)
  })
})
