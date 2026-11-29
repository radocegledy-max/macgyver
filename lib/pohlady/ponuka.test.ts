import { beforeAll, describe, expect, it } from 'vitest'
import { vzorovaZakazkaZExcelu } from '@/lib/import'
import { vypocitajZakazku, type Rozpocet } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, NB } from '@/lib/kalkulacia/format'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { BEZ_KONFIGURATOROV } from '@/lib/konfigurator/ciel'
import { textTerminu } from '@/lib/klient/zostav'
import { citajSubor } from '@/lib/testy/data'
import { KLASICKA, POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import {
  ADRESA_NAHLADU,
  ADRESA_XLSX,
  adresaPdf,
  adresaPdfVerzie,
  adresaTabulky,
  datumZCasu,
  nalezyHlavicky,
  obsahPonuky,
  oznacenieKonfiguratora,
  popisModulovPonuky,
  popisRiadku,
  POZNAMKA_PRENESENIA,
  sadzbaVPoli,
  skokBrzdy,
  suhrnTextov,
  terminVSuhrne,
  adresaTextovKonfiguratora,
  VETA_TEXTU_TERMINU,
  VETA_TEXTU_TERMINU_SPRAVA,
  vetaStavuVerzie,
  vetaTerminuVPonuke,
  zmenaPrenesenia,
  zmenaSadzby,
  zmenaVPonuke,
} from './ponuka'

const t = (x: string) => x.replaceAll(NB, ' ')

let vzor: Rozpocet
beforeAll(async () => {
  vzor = (await vzorovaZakazkaZExcelu(citajSubor('docs/zdroj/ROZPOCET_VZOR_opraveny.xlsx'))).rozpocet
})

function po(r: Rozpocet, operacie: Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(v.chyba.sprava)
  return v.rozpocet
}

describe('adresy exportov a obrazoviek', () => {
  it('PDF celej ponuky, konfigurátora a vydanej verzie; XLSX; náhľad a tabuľka', () => {
    expect(adresaPdf()).toBe('/api/export/pdf')
    expect(adresaPdf('stavba-praca')).toBe('/api/export/pdf?modul=stavba-praca')
    expect(adresaPdfVerzie('5a0e1c2d-7f3b-4c1a-9e2d-000000000001')).toBe('/api/export/pdf?verzia=5a0e1c2d-7f3b-4c1a-9e2d-000000000001')
    expect(ADRESA_XLSX).toBe('/api/export/xlsx')
    expect(ADRESA_NAHLADU).toBe('/ponuka?nahlad=1')
    expect(adresaTabulky('dvere')).toBe('/modul/dvere?pohlad=tabulka')
  })
})

describe('obsah ponuky vzorovej zákazky', () => {
  it('18 konfigurátorov v poradí (réžia medzi nimi, bez skupín), sumy z enginu, zlaté súčty a interné údaje celku', () => {
    const v = vypocitajZakazku(vzor)
    const o = obsahPonuky(vzor, v)
    expect(o.riadky.map((m) => m.cislo)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1))
    expect(o.vPonuke.at(-1)).toMatchObject({ cislo: 18, nazov: 'Režijné náklady', predaj: '1820.00', naklad: '910.00', zisk: '910.00' })
    expect(o.vypnute).toEqual([])
    expect(o.vPonuke).toHaveLength(18)
    expect(o.riadky.find((m) => m.kod === 'stavba-praca')).toMatchObject({
      predaj: '8893.58',
      naklad: '7411.32',
      zisk: '1482.26',
      prirazka: v.moduly['stavba-praca']?.prirazka,
      prirazkaModulu: '0.2',
      prazdny: false,
    })
    expect(o.sucty).toEqual({
      platitelDph: true,
      bezDph: '66131.21',
      // zo zaokrúhlených konfigurátorov by vyšlo 66 131,20 € (kolo k19 B1 – riadok „Zaokrúhlenie“ ako v Náhľade a PDF)
      zaokruhlenie: '0.01',
      dph: '15210.18',
      sDph: '81341.39',
      textDph: `DPH 23${NB}%`,
      prenesenie: false,
      zisk: '10659.20',
      prirazka: v.prirazka,
      marza: v.marza,
    })
    // mimo súčtu je v tichom riadku (Zhrnutie to ukazovalo pri module)
    const baterie = o.riadky.find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')
    expect(baterie?.mimoSuctu).toBe(6)
    expect(t(popisRiadku(baterie!))).toBe(`${baterie?.pocetPoloziek} položiek · 6 mimo súčtu`)
    expect(t(popisRiadku({ pocetPoloziek: 1, mimoSuctu: 0 }))).toBe('1 položka')
    expect(oznacenieKonfiguratora({ cislo: 1, nazov: 'Stavba – práca' })).toBe('01 Stavba – práca')
  })

  it('upozornenia, ktoré brzdia ponuku: bez ceny / bez množstva s prvou takou položkou', () => {
    const v = vypocitajZakazku(vzor)
    const o = obsahPonuky(vzor, v)
    const stavba = o.brzdy.find((b) => b.kod === 'stavba-praca')
    expect(stavba && t(stavba.text)).toBe('4 položky bez ceny')
    expect(stavba).toMatchObject({ bezCeny: true, ine: false, ciel: 'upozornenie' })
    expect(v.moduly['stavba-praca']?.polozky[stavba?.polozkaId as string]?.bezCeny).toBe(true)
    // jeden riadok na konfigurátor, aj keď má položky bez ceny aj bez množstva
    const klima = o.brzdy.find((b) => b.kod === 'klimatizacie')
    expect(klima && t(klima.text)).toBe('6 položiek bez ceny · 36 bez množstva')
    expect(o.brzdy.filter((b) => b.kod === 'klimatizacie')).toHaveLength(1)
    // skok na prvú položku bez ceny alebo bez množstva v poradí modulu (v Klimatizáciách nemajú množstvo všetky)
    const k = v.moduly.klimatizacie!
    expect(klima?.polozkaId).toBe(k.poradiePoloziek[0])
    expect(klima?.bezCeny).toBe(k.polozky[k.poradiePoloziek[0]!]?.bezCeny)
    // každý konfigurátor s upozornením (bez ceny, bez množstva aj iné) má práve jeden riadok
    const kody = o.brzdy.map((b) => b.kod)
    expect(new Set(kody).size).toBe(kody.length)
    for (const kod of Object.keys(v.moduly)) {
      const r = v.moduly[kod]
      expect(kody.includes(kod), kod).toBe(Boolean(r && r.upozornenia.length > 0))
    }
    // iné upozornenia s položkou (tu mimo súčtu po doplnení cien a množstiev) → „Skontrolovať“ v konfigurátore
    const baterie = vzor.moduly.find((m) => m.kod === 'baterie-sanita-obklad-dlazba-radiatory')!
    const doplnene = { ...baterie, polozky: baterie.polozky.map((p) => ({ ...p, nakupMj: p.nakupMj ?? '1', mnozstvo: p.mnozstvo ?? '1', vazba: null })) }
    const r2 = { ...vzor, moduly: vzor.moduly.map((m) => (m.kod === baterie.kod ? doplnene : m)) }
    const v2 = vypocitajZakazku(r2)
    expect(v2.moduly[baterie.kod]?.upozornenia.some((u) => u.kod === 'mimoSuctu')).toBe(true)
    expect(obsahPonuky(r2, v2).brzdy.find((b) => b.kod === baterie.kod)).toMatchObject({ ine: true, ciel: 'polozka', ibaPriklad: false })
    // jediné upozornenie = ceny „príklad“ (konfigurátor materiálu alebo prác): ponuka je úplná, treba ich iba overiť
    const vysledok = v2.moduly[baterie.kod]!
    const priklad = { kod: 'cenaPriklad' as const, zavaznost: 'varovanie' as const, sprava: '2 položky majú cenu „príklad“ – overte ich.', polozkaId: doplnene.polozky[0]!.id }
    const v3 = { ...v2, moduly: { ...v2.moduly, [baterie.kod]: { ...vysledok, upozornenia: [priklad] } } }
    expect(obsahPonuky(r2, v3).brzdy.find((x) => x.kod === baterie.kod)).toMatchObject({ ine: true, ibaPriklad: true, text: priklad.sprava, polozkaId: priklad.polozkaId })
    const v4 = { ...v2, moduly: { ...v2.moduly, [baterie.kod]: { ...vysledok, upozornenia: [priklad, ...vysledok.upozornenia] } } }
    expect(obsahPonuky(r2, v4).brzdy.find((x) => x.kod === baterie.kod)).toMatchObject({ ibaPriklad: false })
  })

  it('iné upozornenia: súčet splátok → splátky v Textoch ponuky, prirážka pod minimom → prirážka alebo položka', () => {
    // Okná bez upozornení → súčet splátok 90 % (upozornenie celého modulu)
    const okna = vzor.moduly.find((m) => m.kod === 'okna')!
    const splatky = okna.platby.map((p, i) => (i === 0 ? { ...p, podiel: d(p.podiel).minus('0.1').toString() } : p))
    const r = { ...vzor, moduly: vzor.moduly.map((m) => (m.kod === 'okna' ? { ...m, platby: splatky } : m)) }
    const o = obsahPonuky(r, vypocitajZakazku(r))
    const b = o.brzdy.find((x) => x.kod === 'okna')
    expect(b).toMatchObject({ polozkaId: null, bezCeny: false, ine: true, ciel: 'splatky' })
    expect(b && t(b.text)).toMatch(/^Súčet splátok je 90 %/)
    // minimálna prirážka 50 % → viac upozornení v Oknách, skok na prvú dotknutú položku
    const v2 = vypocitajZakazku(vzor, { minimalnaPrirazka: '0.5' })
    const b2 = obsahPonuky(vzor, v2).brzdy.find((x) => x.kod === 'okna')
    expect(b2 && t(b2.text)).toMatch(/^\d+ upozorneni[ae]$/)
    expect(b2).toMatchObject({ ciel: 'polozka', polozkaId: v2.moduly.okna?.upozornenia.find((u) => u.polozkaId)?.polozkaId })
    // Okná, všetky položky dedia prirážku modulu 10 % pri minime 15 % → iba prirážka modulu pod minimom → dialóg prirážky
    const r3 = {
      ...vzor,
      moduly: vzor.moduly.map((m) => (m.kod === 'okna' ? { ...m, prirazka: '0.1', polozky: m.polozky.map((p) => ({ ...p, rezim: 'inherit' as const })) } : m)),
    }
    const v3 = vypocitajZakazku(r3, { minimalnaPrirazka: '0.15' })
    expect(v3.moduly.okna?.upozornenia.map((u) => u.kod)).toEqual(['prirazkaModuluPodMinimom'])
    expect(obsahPonuky(r3, v3).brzdy.find((x) => x.kod === 'okna')).toMatchObject({ ciel: 'prirazka', polozkaId: null, ine: true })
    // iné upozornenie celého modulu bez položky (napr. chyba výmery bez položky) → otvoriť konfigurátor
    const v4 = { ...v3, moduly: { ...v3.moduly, okna: { ...v3.moduly.okna!, upozornenia: [{ kod: 'chybaVymery' as const, zavaznost: 'chyba' as const, sprava: 'x' }] } } }
    expect(obsahPonuky(r3, v4).brzdy.find((x) => x.kod === 'okna')).toMatchObject({ ciel: 'modul', text: 'x' })
  })

  it('vypnutý konfigurátor („v ponuke“ = modul.zapnuty): mimo súčtov aj kontroly, je medzi vypnutými s predajom', () => {
    const krok = po(vzor, zmenaVPonuke('stavba-praca', false))
    const v = vypocitajZakazku(krok)
    const o = obsahPonuky(krok, v)
    expect(o.vypnute.map((m) => [m.kod, m.predaj])).toEqual([['stavba-praca', '8893.58']])
    expect(o.vPonuke.some((m) => m.kod === 'stavba-praca')).toBe(false)
    expect(o.brzdy.some((b) => b.kod === 'stavba-praca')).toBe(false)
    // súčet bez DPH počíta engine z nezaokrúhlených modulov (66 131,21 − 8 893,58 ≈ 57 237,62)
    expect(o.sucty.bezDph).toBe('57237.62')
    expect(zmenaVPonuke('dvere', true)).toEqual([{ typ: 'modul.uprav', modul: 'dvere', zmeny: { zapnuty: true } }])
  })

  it('konfigurátor bez položiek sa nevypisuje ani zapnutý, ani vypnutý', () => {
    const r = { ...vzor, moduly: vzor.moduly.map((m) => (m.kod === 'okna' ? { ...m, polozky: [] } : m.kod === 'dvere' ? { ...m, polozky: [], zapnuty: false } : m)) }
    const o = obsahPonuky(r, vypocitajZakazku(r))
    expect(o.riadky.find((m) => m.kod === 'okna')?.prazdny).toBe(true)
    expect(o.vPonuke.some((m) => m.kod === 'okna' || m.kod === 'dvere')).toBe(false)
    expect(o.vypnute).toEqual([])
  })

  it('popis súčtu modulov ako v PDF', () => {
    expect(t(popisModulovPonuky([1, 2, 17]))).toBe('Moduly 1 – 17 spolu bez DPH')
    expect(popisModulovPonuky([3])).toBe('Modul 3 spolu bez DPH')
    // neplatiteľ DPH (kolo k10)
    expect(t(popisModulovPonuky([1, 2, 17], false))).toBe('Moduly 1 – 17 spolu')
    expect(popisModulovPonuky([3], false)).toBe('Modul 3 spolu')
  })
})

describe('hlavička, stav verzie a texty', () => {
  it('veta stavu: odoslaná (aj staršia), staršia rozpracovaná, odoslateľná = nič', () => {
    expect(datumZCasu('2026-11-13T09:05:00.000Z')).toBe('13. 11. 2026')
    expect(vetaStavuVerzie({ cislo: 1, uzamknuta: true, uzamknutaKedy: '2026-11-13T09:05:00.000Z', posledna: true })).toBe(
      'Verzia 1 je uzamknutá ako odoslaná (13. 11. 2026). PDF pošlite klientovi – stiahnete ho tlačidlom Stiahnuť ponuku (PDF).',
    )
    expect(vetaStavuVerzie({ cislo: 1, uzamknuta: true, uzamknutaKedy: null, posledna: false })).toBe(
      'Verzia 1 je uzamknutá ako odoslaná. Zmeny sa robia v najnovšej verzii zákazky.',
    )
    expect(vetaStavuVerzie({ cislo: 2, uzamknuta: false, uzamknutaKedy: null, posledna: false })).toMatch(/^Prezeráte staršiu verziu 2/)
    expect(vetaStavuVerzie({ cislo: 3, uzamknuta: false, uzamknutaKedy: null, posledna: true })).toBeNull()
  })

  it('nálezy hlavičky: klient, adresa, údaje firmy so zástupnými textmi', () => {
    expect(nalezyHlavicky({ klient: false, adresa: false, firma: [] })).toEqual([])
    expect(nalezyHlavicky({ klient: true, adresa: true, firma: ['[LOGO FIRMY]', '[IČO]'] })).toEqual([
      { kluc: 'klient', text: 'Chýba meno klienta – v PDF bude [KLIENT].' },
      { kluc: 'adresa', text: 'Chýba adresa klienta – v PDF bude [ADRESA].' },
      { kluc: 'firma', text: 'Chýbajú údaje firmy a logo' },
    ])
    expect(nalezyHlavicky({ klient: false, adresa: false, firma: ['[IČO]'] })).toEqual([{ kluc: 'firma', text: 'Chýbajú údaje firmy' }])
    expect(nalezyHlavicky({ klient: false, adresa: false, firma: ['[LOGO FIRMY]'] })).toEqual([{ kluc: 'firma', text: 'Chýba logo firmy' }])
  })

  it('nálezy hlavičky (kolo k9): prenesenie daňovej povinnosti bez platne overeného IČ DPH klienta – jedna veta s činom', () => {
    const bez = { klient: false, adresa: false, firma: [] }
    // bez prenesenia sa IČ DPH nekontroluje; s prenesením a platným overením tiež nič
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'neoverene' })).toEqual([])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'platne' }, true)).toEqual([])
    expect(nalezyHlavicky(bez, true)).toEqual([])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'neoverene' }, true)).toEqual([
      { kluc: 'icDph', text: 'Prenesenie daňovej povinnosti – IČ DPH klienta nie je overené vo VIES.', cin: 'Overiť vo VIES' },
    ])
    expect(nalezyHlavicky({ ...bez, icDphKlienta: 'neplatne' }, true)).toEqual([
      { kluc: 'icDph', text: 'Prenesenie daňovej povinnosti – IČ DPH klienta nie je vo VIES platné.', cin: 'Skontrolovať IČ DPH' },
    ])
    expect(nalezyHlavicky({ klient: true, adresa: false, firma: [], icDphKlienta: 'chyba' }, true)).toEqual([
      { kluc: 'klient', text: 'Chýba meno klienta – v PDF bude [KLIENT].' },
      { kluc: 'icDph', text: 'Prenesenie daňovej povinnosti – IČ DPH klienta chýba.', cin: 'Doplniť IČ DPH' },
    ])
  })

  it('súhrn textov konfigurátora: poznámky, termín, splátky', () => {
    const stavba = vzor.moduly.find((m) => m.kod === 'stavba-praca')!
    expect(t(suhrnTextov(stavba))).toMatch(/^(\d+ poznám(ka|ky|ok)|bez poznámok) · termín dohodou · \d+ splát(ka|ky|ok)$/)
    // chýbajúci dátum: to, čo dostane klient v PDF (kolo k22 B3)
    expect(t(suhrnTextov({ poznamky: [], termin: { rezim: 'datumy', od: '2026-12-01', do: null, text: '' }, platby: [] }))).toBe(
      'bez poznámok · termín 1. 12. 2026 – [UKONČENIE] · bez splátok',
    )
    expect(t(suhrnTextov({ poznamky: ['a'], termin: { rezim: 'datumy', od: null, do: '2027-01-15', text: '' }, platby: [{ podiel: '1', udalost: 'x' }] }))).toBe(
      '1 poznámka · termín [ZAČIATOK] – 15. 1. 2027 · 1 splátka',
    )
  })

  it('kolo k22 B3: termín v súhrne aj po rozbalení = text termínu v PDF (textTerminu)', () => {
    const dohoda = { rezim: 'dohoda' as const, od: null, do: null, text: '' }
    const sTextom = { ...dohoda, text: ' cca. 5 týždňov ' }
    expect(terminVSuhrne(dohoda)).toBe('termín dohodou')
    expect(terminVSuhrne(sTextom)).toBe('termín cca. 5 týždňov')
    // text má v PDF prednosť aj pred dátumami
    expect(terminVSuhrne({ ...sTextom, rezim: 'datumy', od: '2027-03-01', do: '2027-04-30' })).toBe('termín cca. 5 týždňov')
    expect(terminVSuhrne({ ...dohoda, rezim: 'datumy', od: '2027-03-01', do: '2027-04-30' })).toBe(`termín ${textTerminu({ ...dohoda, rezim: 'datumy', od: '2027-03-01', do: '2027-04-30' })}`)
    expect(t(suhrnTextov({ poznamky: [], termin: sTextom, platby: [] }))).toBe('bez poznámok · termín cca. 5 týždňov · bez splátok')
    // dlhý text sa v súhrne skráti, celý je po rozbalení
    const dlhy = terminVSuhrne({ ...dohoda, text: 'Realizácia do 8 týždňov od podpisu zmluvy a zaplatenia zálohy, podľa dostupnosti materiálu' })
    expect(dlhy).toMatch(/^termín Realizácia do 8 týždňov .*…$/)
    expect(dlhy.length).toBeLessThanOrEqual('termín '.length + 60)
    // súhrn každého konfigurátora vzoru = jeho text v PDF
    for (const m of vzor.moduly) {
      const pdf = textTerminu(m.termin)
      expect(terminVSuhrne(m.termin)).toBe(pdf === 'Termín bude určený vzájomnou dohodou.' ? 'termín dohodou' : `termín ${pdf}`)
    }

    expect(vetaTerminuVPonuke(dohoda)).toBe('V ponuke bude: „Termín bude určený vzájomnou dohodou.“')
    expect(vetaTerminuVPonuke(sTextom)).toBe('V ponuke bude: „cca. 5 týždňov“')
    expect(vetaTerminuVPonuke({ ...sTextom, rezim: 'datumy' })).toBe('V ponuke bude text termínu „cca. 5 týždňov“, nie dátumy.')
    expect(vetaTerminuVPonuke({ ...dohoda, rezim: 'datumy', od: '2027-03-01' })).toBeNull()
    expect(VETA_TEXTU_TERMINU).toBe('Text termínu sa v zákazke nedá zmeniť.')
    expect(VETA_TEXTU_TERMINU_SPRAVA).toBe('Predvolený text pre nové zákazky nastavuje administrátor v Správe.')
    expect(adresaTextovKonfiguratora('podlaha')).toBe('/sprava/konfiguratory/podlaha?zalozka=texty')
  })
})

describe('DPH zákazky a prenesenie daňovej povinnosti (R21, doteraz na Zhrnutí)', () => {
  it('prenesenie: DPH 0 %, suma s DPH = základ, pole sadzby ukazuje sadzbu zákazky, poznámka s paragrafom', () => {
    const r = po(vzor, zmenaPrenesenia(vzor, true))
    const o = obsahPonuky(r, vypocitajZakazku(r))
    expect(o.sucty).toMatchObject({ prenesenie: true, textDph: `DPH 0${NB}%` })
    expect([eur(o.sucty.dph), eur(o.sucty.sDph)]).toEqual([`0,00${NB}€`, `66${NB}131,21${NB}€`])
    expect(sadzbaVPoli(r.sadzbaDph)).toBe('23')
    expect(t(POZNAMKA_PRENESENIA)).toContain('§ 69 ods. 12 písm. j) zákona č. 222/2004 Z. z.')
    expect(zmenaPrenesenia(r, true)).toEqual([])
  })

  it('zmena sadzby z poľa v % (čiarka, „%“), neplatná hodnota so slovenskou hláškou', () => {
    const z = zmenaSadzby(vzor, '20 %')
    expect(z).toEqual({ ok: true, operacie: [{ typ: 'rozpocet.uprav', zmeny: { sadzbaDph: '0.2' } }] })
    const r = po(vzor, z.ok ? z.operacie : [])
    const o = obsahPonuky(r, vypocitajZakazku(r))
    expect(o.sucty.textDph).toBe(`DPH 20${NB}%`)
    expect(eur(o.sucty.sDph)).toBe(`79${NB}357,45${NB}€`)
    expect(zmenaSadzby(vzor, '23')).toEqual({ ok: true, operacie: [] })
    expect(zmenaSadzby(vzor, '19,5')).toMatchObject({ ok: true, operacie: [{ zmeny: { sadzbaDph: '0.195' } }] })
    expect(zmenaSadzby(vzor, 'xx')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť číslo v percentách, napr. „23“.' })
    expect(zmenaSadzby(vzor, '')).toMatchObject({ ok: false })
    expect(zmenaSadzby(vzor, '-5')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť od 0 do 100 %.' })
    expect(zmenaSadzby(vzor, '120')).toEqual({ ok: false, chyba: 'Sadzba DPH musí byť od 0 do 100 %.' })
  })
})

describe('skok z Kontroly pred odoslaním v dynamickom konfigurátore (§6.5, cez cielPolozky)', () => {
  const z = zakazkaSVolbami()
  const brzda = (r: Rozpocet) => obsahPonuky(r, vypocitajZakazku(r)).brzdy.find((b) => b.kod === 'stavba-praca')!
  /** rozpočet, v ktorom je prvá položka s problémom generovaný riadok (pôvodná položka má cenu) */
  const bezPovodnej = { ...z.rozpocet, moduly: z.rozpocet.moduly.map((m) => (m.kod === 'stavba-praca' ? { ...m, polozky: m.polozky.filter((p) => p.id !== POVODNA) } : m)) }

  it('„bez ceny“ pri generovanom riadku → konfigurátor na kroku výskytu, výskyt a pole ceny', () => {
    const b = brzda(bezPovodnej)
    expect(t(b.text)).toBe('3 položky bez ceny')
    const dvere = z.riadok('intDvere')
    expect(b.polozkaId).toBe(dvere.id)
    const vyskyt = z.rozpocet.moduly[0]!.konfig!.dlazdice.intDvere!.vyskyty[0]!.id
    expect(skokBrzdy(bezPovodnej, b, z.konfiguratory)).toEqual({
      druh: 'vyskyt',
      ziadost: { druh: 'vyskyt', vyskyt, pole: 'cena' },
      adresa: '/modul/stavba-praca?krok=3',
    })
  })

  it('pôvodná položka → tabuľkový pohľad (ďalšia položka s upozornením od začiatku = táto); iné upozornenie → riadok', () => {
    const b = brzda(z.rozpocet)
    expect(b.polozkaId).toBe(POVODNA)
    expect(skokBrzdy(z.rozpocet, b, z.konfiguratory)).toEqual({
      druh: 'tabulka',
      ziadost: { druh: 'upozornenie', odZaciatku: true },
      adresa: '/modul/stavba-praca?pohlad=tabulka',
    })
    expect(skokBrzdy(z.rozpocet, { ...b, ciel: 'polozka', bezCeny: false }, z.konfiguratory)).toEqual({
      druh: 'tabulka',
      ziadost: { druh: 'polozka', id: POVODNA, fokus: false },
      adresa: '/modul/stavba-praca?pohlad=tabulka',
    })
  })

  it('klasický konfigurátor, nález bez položky a iné ciele → null (doterajší skok obrazovky Ponuka)', () => {
    const b = brzda(z.rozpocet)
    expect(skokBrzdy(z.rozpocet, { ...b, kod: 'podlaha', polozkaId: KLASICKA }, z.konfiguratory)).toBeNull()
    expect(skokBrzdy(z.rozpocet, { ...b, polozkaId: null }, z.konfiguratory)).toBeNull()
    expect(skokBrzdy(z.rozpocet, { ...b, ciel: 'splatky' }, z.konfiguratory)).toBeNull()
    expect(skokBrzdy(z.rozpocet, { ...b, kod: 'nie' }, z.konfiguratory)).toBeNull()
    expect(skokBrzdy(vzor, brzda(vzor), BEZ_KONFIGURATOROV)).toBeNull()
  })
})
