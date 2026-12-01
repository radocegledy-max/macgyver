import { describe, expect, it } from 'vitest'
import { hodnotaHistorie, popisPola, zmeneneVCasti } from '@/components/sprava/historia/popisy'
import { castiDefinicie } from '@/lib/data/sprava/definicie'
import { SABLONY_MIESTNOSTI_01 } from '@/lib/data/jadro/definicie/stavba-praca'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterCislo, PravidloSpotreby, SablonaMiestnosti, Sucast } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definiciaK17 } from '@/lib/testy/jadro-k17'
import { definiciaK25Kurenie, definiciaK25Material, definiciaK25Prace, KATALOG_K25, snimkaK25 } from '@/lib/testy/jadro-k25'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia05 } from '@/lib/testy/podlaha'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definicia17 } from '@/lib/testy/klimatizacie'
import { cislaPrace, kodZakladu, mmZM, mZMm, novyNasobok, RASTER_PREDVOLENY, zakladZKodu, zmenBalenie, zmenParameterCisla, zmenRaster, zmenRiadokV, type RiadokSpotreby } from './formular'
import { nahladPasiem, pridajPasmo, zapniPodlaPlochy } from './k17'
import {
  chybyRozsahu,
  hranicaPasma,
  jednotkaPasiem,
  maPasmaVykonu,
  nastavCenuZCennika,
  nastavRozsahCisla,
  nastavVelicinuPasiem,
  nastavVykonNaM3,
  odoberNavrh,
  pridajNavrh,
  sVykonomNaM3,
  textVykonuNaM3,
  veciSPasmamiVykonu,
  vetaRozsahu,
  VOLBY_CENY_Z_CENNIKA,
  VYKON_NA_M3_PREDVOLENY,
  zmenVykonNaM3,
} from './k25'
import { MIESTNOST_NAHLADU, nahladSpotreby } from './nahlad'
import { textParametra, textPravidla, textRastra, textRozsahu } from './texty'
import { miestoDlazdice, nahradDlazdicu, vsetkyDlazdice } from './upravy'

/**
 * Editor konfigurátora – kolo k25 (balík B2, docs/KOLO-K25.md R3 – R8): násobok „podľa čísla pri práci“, riadok
 * v jednotke spotreby, raster (mm ↔ m), číselný parameter s rozsahom a návrhmi, pásma plochy / objemu / výkonu,
 * potrebný výkon na m³, cena z cenníka dodávateľa, náhľad vety (raster na miestnosti 5 × 4 m, „vychádza X € na m²“)
 * a bajtovo rovnaká definícia bez nových polí.
 */

const nb = (t: string) => t.replace(/[  ]/g, ' ')
const dl = (def: DefiniciaKonfiguratora, id: string): Dlazdica => miestoDlazdice(def, id)!.dlazdica
const riadok = (d: Dlazdica, id: string) => d.sucasti.find((s) => s.id === id) as RiadokSpotreby
const text = (r: ReturnType<typeof nahladSpotreby>) => r.map((x) => nb(`${x.variant ? `${x.variant}: ` : ''}${x.casti.map((c) => (c.tucne ? `*${c.text}*` : c.text)).join('')}${x.vychadza ? ` · ${x.vychadza}` : ''}`))
const SABLONA: SablonaMiestnosti[] = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [], vNovejZakazke: false }))

const prace = definiciaK25Prace()
const material = definiciaK25Material()
const kurenie = definiciaK25Kurenie()
const poter = dl(prace, 'poter')
const nivelacia = dl(prace, 'nivelacia')
const sdk = dl(prace, 'sdk')

describe('násobok „podľa čísla pri práci“ (R5)', () => {
  it('nový násobok: prvý číselný parameter práce s jeho jednotkou; práca bez čísla nič', () => {
    expect(cislaPrace(poter).map((p) => p.id)).toEqual(['hrubka'])
    expect(novyNasobok('cisloPrace', poter)).toEqual({ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'cm' })
    expect(novyNasobok('cisloPrace', nivelacia)).toEqual({ druh: 'cisloPrace', parameter: 'hrubka', jednotka: 'mm' })
    expect(novyNasobok('cisloPrace', sdk)).toBeNull()
    expect(novyNasobok('cisloPrace', null)).toBeNull()
    expect(cislaPrace(null)).toEqual([])
  })

  it('iný parameter: jednotka sa doplní z parametra, pri neznámom ostane', () => {
    const dve: Dlazdica = { ...poter, parametre: [...poter.parametre, { typ: 'cislo', id: 'vrstvy', nazov: 'Vrstvy', podmienka: null, jednotka: 'ks', predvolene: '2', popis: '' }] }
    const n = { druh: 'cisloPrace' as const, parameter: 'hrubka', jednotka: 'cm' }
    expect(zmenParameterCisla(n, 'vrstvy', dve)).toEqual({ druh: 'cisloPrace', parameter: 'vrstvy', jednotka: 'ks' })
    expect(zmenParameterCisla(n, 'nie-je', dve)).toEqual({ druh: 'cisloPrace', parameter: 'nie-je', jednotka: 'cm' })
  })

  it('popis v zozname riadkov: „20 kg na m² × číslo pri práci (cm) · vrece 25 kg · s rezervou“', () => {
    const s = riadok(dl(material, 'mat-poter'), 'estrich')
    expect(nb(textPravidla(s.mnozstvo, dl(material, 'mat-poter'), s.mj))).toBe('20 kg na m² × číslo pri práci (cm) · vrece 25 kg · s rezervou')
  })
})

describe('raster – rady profilov a body závesov (R6)', () => {
  it('kód základu a predvolené hodnoty 500 / 100 / 800 mm; smer a rozostupy ostanú pri zmene druhu', () => {
    expect(RASTER_PREDVOLENY).toEqual({ smer: 'dlhsia', rozostup: '0.5', odSteny: '0.1', rozostupBodov: '0.8' })
    const dlzka = zakladZKodu('r:dlzka', { druh: 'mnozstvo' })
    expect(dlzka).toEqual({ druh: 'raster', smer: 'dlhsia', rozostup: '0.5', odSteny: '0.1', meria: 'dlzka' })
    expect(kodZakladu(dlzka)).toBe('r:dlzka')
    const kratsia = { ...dlzka, smer: 'kratsia' as const, rozostup: '0.8' }
    const body = zakladZKodu('r:body', kratsia)
    expect(body).toEqual({ druh: 'raster', smer: 'kratsia', rozostup: '0.8', odSteny: '0.1', meria: 'body', rozostupBodov: '0.8' })
    expect(kodZakladu(body)).toBe('r:body')
    // späť na dĺžku: rozostup bodov zmizne (patrí iba k bodom – overDefiniciu)
    expect(zakladZKodu('r:rady', body)).toEqual({ druh: 'raster', smer: 'kratsia', rozostup: '0.8', odSteny: '0.1', meria: 'rady' })
    // raster → veličina miestností: výber značiek sa nezachová (raster ho nemá)
    expect(zakladZKodu('m:strop', body)).toEqual({ druh: 'miestnosti', velicina: 'strop', vyber: null })
  })

  it('zmena rastra (rozmery v m); iný základ bez zmeny; rozostup bodov iba pri bodoch', () => {
    const s = riadok(dl(material, 'mat-sdk'), 'cd-hlavne')
    const z = zmenRaster(s, { smer: 'kratsia', rozostup: '0.6', odSteny: '0.15' })
    expect(z.mnozstvo.zaklad).toEqual({ druh: 'raster', smer: 'kratsia', rozostup: '0.6', odSteny: '0.15', meria: 'dlzka' })
    expect(zmenRaster(s, { rozostupBodov: '0.9' }).mnozstvo.zaklad).not.toHaveProperty('rozostupBodov')
    const zavesy = riadok(dl(material, 'mat-sdk'), 'zavesy')
    expect(zmenRaster(zavesy, { rozostupBodov: '0.9' }).mnozstvo.zaklad).toMatchObject({ meria: 'body', rozostupBodov: '0.9' })
    const ud = riadok(dl(material, 'mat-sdk'), 'ud')
    expect(zmenRaster(ud, { rozostup: '1' })).toBe(ud)
  })

  it('mm v editore ↔ m v dokumente', () => {
    expect([mmZM('0.5'), mmZM('0.1'), mmZM('0.8'), mmZM('1.234'), mmZM('0')]).toEqual(['500', '100', '800', '1234', '0'])
    expect([mZMm('500'), mZMm('100'), mZMm('800'), mZMm('1234'), mZMm('0')]).toEqual(['0.5', '0.1', '0.8', '1.234', '0'])
  })

  it('popis rastra v zozname riadkov v mm', () => {
    const sdkMat = dl(material, 'mat-sdk')
    expect(nb(textRastra(riadok(sdkMat, 'cd-hlavne').mnozstvo.zaklad as never))).toBe('rady pozdĺž dlhšej strany po 500 mm, 100 mm od steny')
    expect(nb(textRastra(riadok(sdkMat, 'zavesy').mnozstvo.zaklad as never))).toBe('rady pozdĺž kratšej strany po 800 mm, 100 mm od steny · závesy po 800 mm')
    const cd = riadok(sdkMat, 'cd-hlavne')
    expect(nb(textPravidla(cd.mnozstvo, sdkMat, cd.mj))).toBe('1 m na m · rady pozdĺž dlhšej strany po 500 mm, 100 mm od steny · bm 4 m · v rozpočte v bm')
  })
})

describe('v rozpočte: v baleniach / v jednotke spotreby (R4)', () => {
  const ud = riadok(dl(material, 'mat-sdk'), 'ud')
  const estrich = riadok(dl(material, 'mat-poter'), 'estrich')

  it('v jednotke spotreby: pole riadokV a MJ riadku z číselníka; v baleniach pole preč a MJ späť na „bal“', () => {
    const kg = zmenRiadokV(estrich, true, 'kg')
    expect(kg.mnozstvo.riadokV).toBe('jednotke')
    expect(kg.mj).toBe('kg')
    // bez MJ (jednotka nie je v číselníku) ostane MJ riadku
    expect(zmenRiadokV(estrich, true).mj).toBe('vrece')
    const spat = zmenRiadokV(kg, false)
    expect(spat.mnozstvo).not.toHaveProperty('riadokV')
    expect(spat.mj).toBe('bal')
    // MJ iná ako jednotka spotreby ostane (UD v bm, spotreba v m)
    expect(zmenRiadokV(ud, false).mj).toBe('bm')
    // bez zmeny: už v baleniach; bez balenia sa nedá
    expect(zmenRiadokV(estrich, false)).toBe(estrich)
    const bezBalenia = zmenBalenie(ud, null)
    expect(zmenRiadokV(bezBalenia, true)).toBe(bezBalenia)
  })

  it('vypnuté balenie zruší aj riadok v jednotke spotreby (overenie by ho odmietlo)', () => {
    const bez = zmenBalenie(ud, null)
    expect(bez.mnozstvo.balenie).toBeNull()
    expect(bez.mnozstvo).not.toHaveProperty('riadokV')
    expect(bez.mj).toBe('m')
    // riadok bez riadokV – ten istý tvar ako doteraz
    expect(zmenBalenie(estrich, null).mnozstvo).toEqual({ ...estrich.mnozstvo, balenie: null })
  })
})

describe('číselný parameter – rozsah a návrhy pri poli (R5)', () => {
  const hrubka = poter.parametre[0] as ParameterCislo
  const bez: ParameterCislo = { typ: 'cislo', id: 'h', nazov: 'Hrúbka', podmienka: null, jednotka: 'cm', predvolene: '5', popis: '' }

  it('najmenej / najviac: prázdne pole = bez rozsahu (pole preč)', () => {
    expect(nastavRozsahCisla(bez, { min: '3', max: '8' })).toEqual({ ...bez, min: '3', max: '8' })
    expect(nastavRozsahCisla(hrubka, { min: null })).not.toHaveProperty('min')
    expect(nastavRozsahCisla(hrubka, { max: null })).not.toHaveProperty('max')
    expect(nastavRozsahCisla(bez, {})).toEqual(bez)
  })

  it('návrhy pri poli: pridať (popis orezaný), odobrať – posledný = pole preč', () => {
    const s = pridajNavrh(bez, { hodnota: '4.5', popis: '  bežný poter  ' })
    expect(s.navrhy).toEqual([{ hodnota: '4.5', popis: 'bežný poter' }])
    const dva = pridajNavrh(s, { hodnota: '6', popis: 'podlahové kúrenie' })
    expect(odoberNavrh(dva, 0).navrhy).toEqual([{ hodnota: '6', popis: 'podlahové kúrenie' }])
    expect(odoberNavrh(s, 0)).toEqual(bez)
  })

  it('overenie ľudsky: „Predvolená 10 cm je mimo 3 – 8 cm.“, najmenej > najviac, návrh mimo a dvakrát', () => {
    expect(chybyRozsahu(hrubka)).toEqual({ navrhy: {} })
    expect(nb(chybyRozsahu({ ...hrubka, predvolene: '10' }).predvolene ?? '')).toBe('Predvolená 10 cm je mimo 3 – 8 cm.')
    expect(nb(chybyRozsahu({ ...hrubka, min: '9' }).max ?? '')).toBe('Najmenej 9 cm je viac ako najviac 8 cm.')
    expect(nb(chybyRozsahu({ ...bez, min: '3', predvolene: '2.5' }).predvolene ?? '')).toBe('Predvolená 2,5 cm je menej ako najmenej 3 cm.')
    expect(nb(chybyRozsahu({ ...bez, max: '8', predvolene: '9' }).predvolene ?? '')).toBe('Predvolená 9 cm je viac ako najviac 8 cm.')
    const navrhy = chybyRozsahu({ ...hrubka, navrhy: [{ hodnota: '5', popis: 'a' }, { hodnota: '12', popis: 'b' }, { hodnota: '5.0', popis: 'c' }] }).navrhy
    expect(Object.fromEntries(Object.entries(navrhy).map(([k, v]) => [k, nb(v)]))).toEqual({ 1: 'Návrh 12 cm je mimo 3 – 8 cm.', 2: 'Návrh 5 cm je pri poli dvakrát.' })
    // nula v rozsahu je chyba pola („musí byť viac ako 0“) – rozsah sa vtedy neráta
    expect(chybyRozsahu({ ...bez, min: '0', max: '8', predvolene: '9' }).predvolene).toBeDefined()
    expect(chybyRozsahu({ ...bez, jednotka: '', min: '1', predvolene: '0.5' }).predvolene).toBe('Predvolená 0,5 je menej ako najmenej 1.')
  })

  it('tie isté pravidlá ako overDefiniciu: chyba v editore ⇔ chyba overenia', () => {
    const def = (p: ParameterCislo) => nahradDlazdicu(prace, { ...poter, parametre: [p] })
    for (const p of [hrubka, { ...hrubka, predvolene: '10' }, { ...hrubka, min: '9' }, { ...hrubka, navrhy: [{ hodnota: '12', popis: 'x' }] }, { ...hrubka, navrhy: [{ hodnota: '4', popis: 'x' }, { hodnota: '4', popis: 'y' }] }]) {
      const c = chybyRozsahu(p)
      expect(overDefiniciu(def(p)).ok, JSON.stringify(p)).toBe(!c.max && !c.predvolene && Object.keys(c.navrhy).length === 0)
    }
  })

  it('texty: rozsah pri poli a v zozname parametrov', () => {
    expect(nb(textRozsahu('3', '8', 'cm'))).toBe('3 – 8 cm')
    expect(nb(textRozsahu('3', undefined, 'cm'))).toBe('najmenej 3 cm')
    expect(nb(textRozsahu(undefined, '8', ''))).toBe('najviac 8')
    expect(textRozsahu(undefined, undefined, 'cm')).toBe('')
    expect(nb(textParametra(hrubka))).toBe('Číslo v cm · 3 – 8 cm')
    expect(textParametra(bez)).toBe('Číslo v cm')
    expect(nb(vetaRozsahu(hrubka))).toContain('Rozpočtár uvidí pri poli „3 – 8 cm“.')
    expect(vetaRozsahu(bez)).toContain('Bez rozsahu')
  })
})

describe('pásma pri veci – plocha, objem, výkon (R7, R8)', () => {
  const radiator = dl(kurenie, 'radiator')
  const typ = radiator.parametre[0] as ParameterCeny
  const bezPasiem = { ...typ, podlaPlochy: undefined } as ParameterCeny
  delete (bezPasiem as { podlaPlochy?: unknown }).podlaPlochy

  it('jednotky a predvolené hranice: 25 m² po 10, 30 m³ po 15, 1 000 W po 500', () => {
    expect(['podlaha', 'objem', 'vykon'].map((v) => jednotkaPasiem(v as 'podlaha'))).toEqual(['m²', 'm³', 'W'])
    expect([hranicaPasma('podlaha', 1), hranicaPasma('objem', 1), hranicaPasma('vykon', 2)]).toEqual(['35', '45', '2000'])
    expect(zapniPodlaPlochy(bezPasiem, true).podlaPlochy).toEqual({
      velicina: 'podlaha',
      pasma: [
        { do: '25', volba: 'r700' },
        { do: '35', volba: 'r1000' },
        { do: '45', volba: 'r1400' },
        { do: null, volba: 'r2000' },
      ],
    })
    expect(zapniPodlaPlochy(bezPasiem, true, 'vykon').podlaPlochy?.pasma.map((x) => x.do)).toEqual(['1000', '1500', '2000', null])
    expect(pridajPasmo(zapniPodlaPlochy(bezPasiem, true, 'objem')).podlaPlochy?.pasma.map((x) => x.do)).toEqual(['30', '45', '60', '75', null])
  })

  it('iná veličina: voľby pásiem ostanú, hranice predvolené pre novú jednotku; rovnaká bez zmeny', () => {
    const objem = nastavVelicinuPasiem(typ, 'objem')
    expect(objem.podlaPlochy).toEqual({ velicina: 'objem', pasma: typ.podlaPlochy!.pasma.map((x, i) => ({ do: x.do === null ? null : hranicaPasma('objem', i), volba: x.volba })) })
    expect(nastavVelicinuPasiem(typ, 'vykon')).toBe(typ)
    expect(nastavVelicinuPasiem(bezPasiem, 'objem')).toBe(bezPasiem)
  })

  it('pásma výkonu: veci s nimi a potrebný výkon na m³ pri prvých pásmach', () => {
    expect(maPasmaVykonu(radiator)).toBe(true)
    expect(veciSPasmamiVykonu(kurenie)).toEqual(['Radiátor'])
    const bezVykonu = nastavVykonNaM3(kurenie, false)
    expect(bezVykonu).not.toHaveProperty('vykonNaM3')
    expect(overDefiniciu(bezVykonu).ok).toBe(false)
    const doplnena = sVykonomNaM3(bezVykonu)
    expect(doplnena.vykonNaM3).toEqual(VYKON_NA_M3_PREDVOLENY)
    expect(overDefiniciu(doplnena).ok).toBe(true)
    // definícia s výkonom alebo bez pásiem výkonu ostáva tá istá
    expect(sVykonomNaM3(kurenie)).toBe(kurenie)
    expect(sVykonomNaM3(material)).toBe(material)
  })

  it('potrebný výkon na m³: zapnúť s predvolenými (40 W, novostavba 25 · zateplený 35 · nezateplený 45), zmeniť, vypnúť', () => {
    const bez = nastavVykonNaM3(kurenie, false)
    const zap = nastavVykonNaM3(bez, true)
    expect(zap.vykonNaM3).toEqual({ predvolene: '40', navrhy: [{ hodnota: '25', popis: 'novostavba' }, { hodnota: '35', popis: 'zateplený' }, { hodnota: '45', popis: 'nezateplený' }] })
    expect(nastavVykonNaM3(kurenie, true)).toBe(kurenie)
    expect(zmenVykonNaM3(zap, { predvolene: '35', navrhy: [] }).vykonNaM3).toEqual({ predvolene: '35' })
    expect(zmenVykonNaM3(bez, { predvolene: '35' })).toBe(bez)
    expect(nb(textVykonuNaM3(zap.vykonNaM3!))).toBe('40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45')
  })

  it('náhľad pásiem nad šablónou – plocha, objem a výkon jadrom (výška z Nastavení 2,6 m)', () => {
    const obyv = SABLONA.slice(0, 1)
    expect(nahladPasiem(zapniPodlaPlochy(bezPasiem, true), obyv, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual([{ nazov: 'Obývačka', plocha: '20,00 m²', volba: 'Doskový 22 600 × 700' }])
    const objem = nastavVelicinuPasiem(typ, 'objem')
    expect(nahladPasiem(objem, obyv, VYCHODZI_VYPOCET_MIESTNOSTI).map((x) => nb(`${x.plocha} → ${x.volba}`))).toEqual(['52 m³ → Doskový 22 600 × 1400'])
    expect(nahladPasiem(typ, obyv, VYCHODZI_VYPOCET_MIESTNOSTI, '40').map((x) => nb(`${x.plocha} → ${x.volba}`))).toEqual(['52 m³ × 40 W = 2 080 W → Doskový 22 600 × 1400'])
    expect(nahladPasiem(typ, obyv, VYCHODZI_VYPOCET_MIESTNOSTI, '25').map((x) => nb(`${x.plocha} → ${x.volba}`))).toEqual(['52 m³ × 25 W = 1 300 W → Doskový 22 600 × 1000'])
    // výkon bez W na m³ nemá náhľad
    expect(nahladPasiem(typ, obyv, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual([])
  })
})

describe('cena z cenníka dodávateľa (R3)', () => {
  it('„cenník − rabat je nákup“ = cennikAkoNakup; „predávam za cenníkovú“ = pole preč (dokument bez zmeny)', () => {
    const bez = nastavCenuZCennika(material, 'predaj')
    expect(bez).not.toHaveProperty('cennikAkoNakup')
    expect(nastavCenuZCennika(bez, 'nakup').cennikAkoNakup).toBe(true)
    expect(JSON.stringify(nastavCenuZCennika(definicia01(), 'predaj'))).toBe(JSON.stringify(definicia01()))
  })

  it('príklady na číslach zadávateľa', () => {
    expect(VOLBY_CENY_Z_CENNIKA.map((x) => x.kod)).toEqual(['predaj', 'nakup'])
    expect(VOLBY_CENY_Z_CENNIKA[1]!.priklad).toContain('cenník 4,10 € · rabat 10 % → naša 3,69 € → predaj 4,06 € pri prirážke 10 % (marža 9,09 %)')
  })
})

describe('náhľad vety (jadro) – raster na miestnosti 5 × 4 m a „vychádza X € na m²“', () => {
  const sdkMat = dl(material, 'mat-sdk')
  const ceny = { ceny: snimkaK25(), prirazka: '0.1', definicia: material }

  it('raster: „9 radov po 500 mm × 5 m = 45 m → 12 ks po 4 m = 48 bm“, priečne, závesy, počet radov', () => {
    expect(MIESTNOST_NAHLADU).toMatchObject({ dlzka: '5', sirka: '4' })
    expect(text(nahladSpotreby(sdkMat, riadok(sdkMat, 'cd-hlavne'), sdk))).toEqual(['Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = 45 m → *12 ks po 4 m* = 48 bm'])
    expect(text(nahladSpotreby(sdkMat, riadok(sdkMat, 'cd-priecne'), sdk))).toEqual(['Miestnosť 5 × 4 m: 7 radov po 800 mm × 4 m = 28 m → *7 ks po 4 m* = 28 bm'])
    expect(text(nahladSpotreby(sdkMat, riadok(sdkMat, 'zavesy'), sdk))).toEqual(['Miestnosť 5 × 4 m: 7 radov po 800 mm, závesy po 800 mm → *42 ks*'])
    const rady = { ...riadok(sdkMat, 'zavesy'), mnozstvo: { ...riadok(sdkMat, 'zavesy').mnozstvo, zaklad: zakladZKodu('r:rady', riadok(sdkMat, 'zavesy').mnozstvo.zaklad) } } as Sucast
    expect(text(nahladSpotreby(sdkMat, rady, sdk))).toEqual(['Miestnosť 5 × 4 m: 7 radov po 800 mm → *7 ks*'])
    // pozdĺž kratšej strany (vypocty.txt): 11 radov × 4 m = 44 m → 11 profilov
    const kratsia = zmenRaster(riadok(sdkMat, 'cd-hlavne'), { smer: 'kratsia' })
    expect(text(nahladSpotreby(sdkMat, kratsia, sdk))).toEqual(['Miestnosť 5 × 4 m: 11 radov po 500 mm × 4 m = 44 m → *11 ks po 4 m* = 44 bm'])
  })

  it('raster s rezervou a spotrebou inou ako 1; bez balenia rovno výsledok; raster v kusoch po baleniach', () => {
    const cd = riadok(sdkMat, 'cd-hlavne')
    const sRezervou = { ...cd, mnozstvo: { ...cd.mnozstvo, rezerva: true, spotreba: '1.1' } } as Sucast
    expect(text(nahladSpotreby(sdkMat, sRezervou, sdk))).toEqual(['Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = 45 m × 1,1 m = 49,5 m + 10 % rezerva → *14 ks po 4 m* = 56 bm'])
    const bezBalenia = zmenBalenie(cd, null)
    expect(text(nahladSpotreby(sdkMat, bezBalenia, sdk))).toEqual(['Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = *45 m*'])
    const vKusoch = { ...zmenRiadokV(cd, false), mj: 'ks' }
    expect(text(nahladSpotreby(sdkMat, vKusoch, sdk))).toEqual(['Miestnosť 5 × 4 m: 9 radov po 500 mm × 5 m = 45 m → *12 ks* po 4 m'])
  })

  it('poter × číslo pri práci (predvolená 5 cm) a cena: „vychádza 14,52 € na m²“, „podľa spotreby 2,64 € na m² pri 1 cm“', () => {
    const mat = dl(material, 'mat-poter')
    const r = nahladSpotreby(mat, riadok(mat, 'estrich'), poter, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(r)).toEqual(['Pri 10 m²: 10 m² × 20 kg × 5 cm = 1 000 kg + 10 % rezerva → *44 vriec* po 25 kg · vychádza 14,52 € na m²'])
    expect(nb(r[0]!.cena ?? '')).toBe('podľa spotreby 2,64 € na m² pri 1 cm')
    // bez ceny z cenníka ako nákupu: predaj = cenníková cena (3,3333 €)
    const list = nahladSpotreby(mat, riadok(mat, 'estrich'), poter, VYCHODZI_VYPOCET_MIESTNOSTI, { ...ceny, definicia: nastavCenuZCennika(material, 'predaj') })
    expect(text(list)[0]).toContain('· vychádza 14,67 € na m²')
    // bez cien náhľad ako doteraz
    expect(nahladSpotreby(mat, riadok(mat, 'estrich'), poter)[0]).not.toHaveProperty('cena')
  })

  it('nivelačka 1,7 kg × 3 mm, sieťka bez balenia, položka bez ceny, základ v kusoch bez „na ks“', () => {
    const niv = dl(material, 'mat-nivelacia')
    const r = nahladSpotreby(niv, riadok(niv, 'nivelacka'), nivelacia, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(r)).toEqual(['Pri 10 m²: 10 m² × 1,7 kg × 3 mm = 51 kg + 10 % rezerva → *3 vrecia* po 25 kg · vychádza 3,43 € na m²'])
    expect(nb(r[0]!.cena ?? '')).toBe('podľa spotreby 0,78 € na m² pri 1 mm')
    // bez balenia (platne v m²) – „podľa spotreby“ = spotreba × predaj
    const platne = riadok(sdkMat, 'platne')
    const vM2 = { ...zmenBalenie(platne, null), mnozstvo: { ...zmenBalenie(platne, null).mnozstvo, rezerva: false } } as Sucast
    const p = nahladSpotreby(sdkMat, vM2, sdk, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(p)[0]).toContain('· vychádza 6,60 € na m²')
    expect(nb(p[0]!.cena ?? '')).toBe('podľa spotreby 6,60 € na m²')
    // delenie (výdatnosť): 1 rolka na 30 m
    const paska = riadok(sdkMat, 'paska')
    const delenie = { ...paska, mnozstvo: { ...paska.mnozstvo, delit: true, spotreba: '30', balenie: null }, mj: 'm' } as Sucast
    expect(nb(nahladSpotreby(sdkMat, delenie, sdk, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)[0]!.cena ?? '')).toBe('podľa spotreby 0,22 € na m')
    // riadok v jednotke spotreby (R4): cena položky je za bm – „podľa spotreby“ bez delenia balením
    const cd = nahladSpotreby(sdkMat, riadok(sdkMat, 'cd-hlavne'), sdk, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(cd)[0]).toContain('= 48 bm · vychádza 1,41 € na m')
    expect(nb(cd[0]!.cena ?? '')).toBe('podľa spotreby 1,32 € na m')
    // položka bez ceny – nič
    const bez = { ...riadok(sdkMat, 'ud'), cena: { druh: 'ziadna' as const } }
    expect(nahladSpotreby(sdkMat, bez, sdk, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)[0]!.cena).toBeNull()
    // závesy (ks) – bez „vychádza … na ks“
    const z = nahladSpotreby(sdkMat, riadok(sdkMat, 'zavesy'), sdk, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(z)[0]).not.toContain('vychádza')
    expect(z[0]!.cena).toBeNull()
    // pevný násobok – „podľa spotreby“ sa neukáže (iba „vychádza“)
    const dve = { ...riadok(niv, 'nivelacka'), mnozstvo: { ...riadok(niv, 'nivelacka').mnozstvo, nasobky: [{ druh: 'cislo' as const, hodnota: '2', popis: 'vrstvy' }] } } as Sucast
    const d2 = nahladSpotreby(niv, dve, nivelacia, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(text(d2)[0]).toContain('vychádza')
    expect(d2[0]!.cena).toBeNull()
  })

  it('variant s cenou podľa voľby: cena každého variantu z jeho položky', () => {
    const mat = dl(material, 'mat-poter')
    const variant: ParameterCeny = { typ: 'cena', id: 'v', nazov: 'Výrobok', podmienka: null, predvolena: 'a', pravidlo: null, ukazCenu: false, vlastna: null, volby: [{ id: 'a', nazov: 'Estrich', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: KATALOG_K25.estrich, rozmer: null }, { id: 'b', nazov: 'Bez položky', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }] }
    const sV = { ...mat, parametre: [...mat.parametre, variant] }
    const s = { ...riadok(mat, 'estrich'), cena: { druh: 'podlaParametra' as const, parameter: 'v', volby: {}, pravidlo: null, inak: null }, mnozstvo: { ...(riadok(mat, 'estrich').mnozstvo as PravidloSpotreby), variant: 'v' } }
    const r = nahladSpotreby(sV, s, poter, VYCHODZI_VYPOCET_MIESTNOSTI, ceny)
    expect(r.map((x) => x.variant)).toEqual(['Estrich', 'Bez položky'])
    expect(nb(r[0]!.cena ?? '')).toBe('podľa spotreby 2,64 € na m² pri 1 cm')
    expect(r[1]!.cena).toBeNull()
  })
})

describe('uloženie a História zmien (časti definície)', () => {
  it('cena z cenníka a potrebný výkon sú časti definície – samotná zmena sa uloží; bez nich tvar ako doteraz', () => {
    const bez = castiDefinicie(definicia01())
    expect(bez.get('volby')).toEqual({ prepisPodlaPolozky: false, zlucitRiadky: false, predajZCennika: false })
    expect(bez.has('vykonNaM3')).toBe(false)
    const s = castiDefinicie(nastavCenuZCennika(nastavVykonNaM3(definicia01(), true), 'nakup'))
    expect(s.get('volby')).toMatchObject({ cennikAkoNakup: true })
    expect(s.get('vykonNaM3')).toEqual(VYKON_NA_M3_PREDVOLENY)
  })

  it('História zmien: názov časti a hodnota ľudsky', () => {
    expect(popisPola('konfigurator_definicia', 'vykonNaM3')).toBe('Potrebný výkon na m³')
    expect(hodnotaHistorie('konfigurator_definicia', 'vykonNaM3', VYKON_NA_M3_PREDVOLENY)).toBe('40 W na m³ · novostavba 25 · zateplený 35 · nezateplený 45')
    expect(hodnotaHistorie('konfigurator_definicia', 'volby', { prepisPodlaPolozky: false, cennikAkoNakup: true })).toBe('cenník − rabat je nákup a pridám prirážku')
    expect(zmeneneVCasti({ predvolene: '40' }, { predvolene: '35', navrhy: [] })).toEqual(['predvolený výkon', 'návrhy pri poli'])
  })
})

describe('definícia bez nových polí ostane po otvorení a uložení bajtovo rovnaká', () => {
  const DEFINICIE: [string, () => DefiniciaKonfiguratora][] = [
    ['01', definicia01],
    ['02', definicia02],
    ['03', definicia03],
    ['04', definicia04],
    ['05', definicia05],
    ['k17', definiciaK17],
    ['17', definicia17],
  ]
  for (const [nazov, f] of DEFINICIE) {
    it(`${nazov}: uloženie dlaždice bez zmeny, nastavenia konfigurátora a riadky materiálu nič nepridajú`, () => {
      const def = f()
      const json = JSON.stringify(def)
      for (const { dlazdica } of vsetkyDlazdice(def)) {
        // panel dlaždice ukladá `sVykonomNaM3(definiciaSDlazdicou(…))` – bez zmeny dlaždice tá istá definícia
        expect(JSON.stringify(sVykonomNaM3(nahradDlazdicu(def, { ...dlazdica })))).toBe(json)
        for (const s of dlazdica.sucasti) {
          if (s.mnozstvo.druh !== 'spotreba') continue
          const r = s as RiadokSpotreby
          expect(zmenRiadokV(r, false)).toBe(r)
          if (s.mnozstvo.zaklad.druh !== 'raster') expect(zmenRaster(r, { smer: 'kratsia' })).toBe(r)
        }
        for (const p of dlazdica.parametre) {
          if (p.typ === 'cislo') expect(JSON.stringify(nastavRozsahCisla(p, {}))).toBe(JSON.stringify(p))
        }
      }
      // box „Cena z cenníka dodávateľa“ bez voľby a „Potrebný výkon na m³“ bez zapnutia nemenia nič
      expect(JSON.stringify(nastavCenuZCennika(def, 'predaj'))).toBe(json)
      if (!def.vykonNaM3) expect(JSON.stringify(nastavVykonNaM3(def, false))).toBe(json)
    })
  }
})
