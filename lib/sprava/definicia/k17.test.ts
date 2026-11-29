/**
 * Editor Správy pre polia kola k17 (docs/KOLO-K17.md U1 – U22): úpravy definície nových polí ľudskou rečou (plochy
 * práce, balenie, odvodené z viacerých dlaždíc, prepojenie pre veci, násobok parametrom, pásma podľa plochy, „okrem“,
 * väzba na zákazku, súčty v MJ, text do údajov, vety s odkazom, frázy, zhoda počtov, „+ Výrobok z cenníka“), náhľady
 * cez engine a to, že 01 – 05 nové polia nevidia (tvar, nie kód).
 */
import { describe, expect, it } from 'vitest'
import { SABLONY_MIESTNOSTI_01, ZNACKY_MIESTNOSTI } from '@/lib/data/jadro/definicie/stavba-praca'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterInfo, ParameterText, PravidloSucasti, Prepojenie, SablonaMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu } from '@/lib/konfigurator/dynamicky/definicia'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definiciaK17, dlazdicaK17 as novaDlazdicaK17, KATALOG_K17, snimkaK17, sucastK17, volbaK17 } from '@/lib/testy/jadro-k17'
import { definicia01 } from '@/lib/testy/konfigurator'
import { definicia02 } from '@/lib/testy/material'
import { definicia05 } from '@/lib/testy/podlaha'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { chybyDefinicie, textChyby } from './chyby'
import {
  dlazdicaK17,
  dlazdiceNaKusy,
  dlazdiceSMiestnostami,
  dlazdiceTam,
  druhVazby,
  hodnotaMapovania,
  hodnotaPredvolenejK17,
  ktorePolozky,
  maBalenieVolieb,
  maPoliaK17,
  mjDlazdic,
  nahladPasiem,
  nahladZParametra,
  naPlochyPrace,
  nastavAj,
  nastavBalenieVolby,
  nastavCenuPriCipe,
  nastavDlazdicuTam,
  nastavDruhVazby,
  nastavKedyVety,
  nastavKtorePolozky,
  nastavMapovanieVolby,
  nastavMjVlastnej,
  nastavObsahy,
  nastavOdkazVety,
  nastavOkremMiesta,
  nastavOkremNavrhu,
  nastavOkremObsahu,
  nastavParameterTu,
  nastavPasmo,
  nastavPevnyParameter,
  nastavPlaceholder,
  nastavPodla,
  nastavPodlaMiestnosti,
  nastavPredvolenuK17,
  nastavSlovaNavrhu,
  nastavSucetMnozstva,
  nastavUdaj,
  nastavUkazCenu,
  nastavVPrikaze,
  nastavZhody,
  nastavZParametra,
  novaVetaVzdy,
  odkazyZInych,
  novaZhoda,
  novePrepojenieK17,
  novyObsah,
  odoberPasmo,
  parametreCisla,
  parametreTu,
  polozkyZhod,
  pracaPloch,
  pridajPasmo,
  pridajVyrobokZCennika,
  sucastiCenyPodlaVolby,
  textKratZParametra,
  textObsahu,
  textVazby,
  textZhody,
  zapniPodlaPlochy,
  zdrojePloch,
  zmenDlazdicuTam,
  zmenModulZhody,
} from './k17'
import { cenaDlazdice, kartyNahladu, zavisiOdPrac, zavisiOdZakazky } from './nahlad'
import { NAVRHY_MNOZSTVA, textMiestaKusu, textPravidla, textZdroja, VELICINY_ODVODENE, ZDROJE_MNOZSTVA } from './texty'
import { frazyZTextu, miestoDlazdice, nahradDlazdicu, ulozKartu, ulozPravidloDoDefinicie, vsetkyDlazdice } from './upravy'
import type { ZdrojDefinicieSpravy } from './zdroje'

const SABLONA: SablonaMiestnosti[] = SABLONY_MIESTNOSTI_01.map((m, i) => ({ id: `s${i}`, kod: `${i + 1}`, nazov: m.nazov, poradie: i + 1, dlzka: m.dlzka, sirka: m.sirka, dvere: m.dvere, okna: m.okna, znacky: [...(ZNACKY_MIESTNOSTI[m.nazov] ?? [])], vNovejZakazke: false }))

const def = definiciaK17()
/** Pevné medzery formátu sk-SK na obyčajné (porovnanie textov). */
const nb = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ')
const dl = (id: string, d: DefiniciaKonfiguratora = def): Dlazdica => miestoDlazdice(d, id)!.dlazdica
const ZDROJ_01: ZdrojDefinicieSpravy = { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }
const ZDROJ_02: ZdrojDefinicieSpravy = { kod: 'stavba-material', nazov: 'Stavba – materiál', definicia: definicia02() }
const ZDROJ_03: ZdrojDefinicieSpravy = { kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }
const ZDROJ_09: ZdrojDefinicieSpravy = { kod: 'baterie-sanita-obklad-dlazba-radiatory', nazov: 'Sanita', definicia: def }

describe('kedy editor ukáže polia k17 (tvar definície)', () => {
  it('testovacia definícia k17 ich má, 01 – 05 nie', () => {
    expect(maPoliaK17(def)).toBe(true)
    for (const d of [definicia01(), definicia02(), definicia03(), definicia04(), definicia05()]) expect(maPoliaK17(d)).toBe(false)
  })

  it('každé nové pole dlaždice stačí samo', () => {
    const z = novaDlazdicaK17({ id: 'x', nazov: 'X' })
    expect(dlazdicaK17(z)).toBe(false)
    expect(dlazdicaK17({ ...z, frazy: ['x'] })).toBe(true)
    expect(dlazdicaK17({ ...z, kZakazke: { vzdy: true } })).toBe(true)
    expect(dlazdicaK17({ ...z, mnozstvo: { druh: 'odvodene', velicina: 'dvere', zDlazdice: 'a' } })).toBe(true)
    expect(dlazdicaK17({ ...z, mnozstvo: { druh: 'odvodene', velicina: 'obvod', zDlazdice: 'a', aj: ['b'] } })).toBe(true)
    expect(dlazdicaK17({ ...z, mnozstvo: { druh: 'odvodene', velicina: 'obvod', zDlazdice: 'a' } })).toBe(false)
    expect(dlazdicaK17({ ...z, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'izba', okrem: ['mokra'] }] } })).toBe(true)
    expect(dlazdicaK17({ ...z, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'izba' }] } })).toBe(false)
    expect(dlazdicaK17({ ...z, navrhMnozstva: { text: 'x', velicina: 'miestnostiSDverami', znacka: null } })).toBe(true)
    expect(dlazdicaK17({ ...z, navrhMnozstva: { text: 'x', velicina: 'okna', znacka: null, slova: ['x'] } })).toBe(true)
    expect(dlazdicaK17({ ...z, poznamky: [{ text: 'vždy' }] })).toBe(true)
    expect(dlazdicaK17({ ...z, parametre: [{ typ: 'text', id: 't', nazov: 'T', podmienka: null, placeholder: '', udaj: { pole: 'popis' } }] })).toBe(true)
    const cena: ParameterCeny = { typ: 'cena', id: 'p', nazov: 'P', podmienka: null, predvolena: null, pravidlo: null, ukazCenu: true, vlastna: null, volby: [] }
    for (const x of [{ cenaPriCipe: 'kus' as const }, { vPrikaze: true as const }, { vlastna: { druh: 'nazovCena' as const, text: 'x', znacky: [], placeholder: 'napr.' } }]) {
      expect(dlazdicaK17({ ...z, parametre: [{ ...cena, ...x }] })).toBe(true)
    }
    // kolo k22 C5: „bez predvolenej voľby“ má každý nový parameter s cenou – sama polia k17 neukáže
    expect(dlazdicaK17({ ...z, parametre: [{ ...cena, bezPredvolenej: true }] })).toBe(false)
    expect(dlazdicaK17({ ...z, parametre: [{ typ: 'priplatok', id: 'q', nazov: 'Q', podmienka: null, predvolena: null, volby: [], vlastna: { druh: 'percento', text: 'x', znacky: [], placeholder: 'napr.' } }] })).toBe(true)
    expect(dlazdicaK17({ ...z, parametre: [cena] })).toBe(false)
    expect(dlazdicaK17({ ...z, sucasti: [sucastK17('s', 'S', null, { mnozstvo: { druh: 'hlavne', zParametra: 'c' } })] })).toBe(true)
    expect(dlazdicaK17({ ...z, prepojenie: { modul: 'm', dlazdica: 'd', podla: 'a', parameter: 'b', volby: { a: 'b' }, inak: null, veta: 'v', tlacidlo: 't' } })).toBe(false)
    expect(dlazdicaK17({ ...z, prepojenie: { modul: 'm', dlazdica: 'd', podla: 'a', parameter: 'b', volby: { a: null }, inak: null, veta: 'v', tlacidlo: 't' } })).toBe(true)
  })

  it('aj definícia s poľami celku alebo štartu', () => {
    const d01 = definicia01()
    expect(maPoliaK17({ ...d01, sucetMnozstva: { mj: 'm²' } })).toBe(true)
    expect(maPoliaK17({ ...d01, zhodyPoctov: [] })).toBe(true)
    expect(maPoliaK17({ ...d01, texty: { ...d01.texty, mjVlastnej: 'hod' } })).toBe(true)
    expect(maPoliaK17({ ...d01, rychleStarty: [{ ...d01.rychleStarty[0]!, frazy: ['x'] }] })).toBe(true)
  })
})

describe('U1 – plochy práce iného konfigurátora', () => {
  it('zdroje plôch: iný konfigurátor, ktorý sám nepočíta, a jeho práce z miestností', () => {
    const z = zdrojePloch([ZDROJ_01, ZDROJ_02, ZDROJ_09], def.modulKod)
    expect(z.map((x) => x.zdroj.kod)).toEqual(['stavba-praca'])
    expect(z[0]!.prace.every((m) => m.dlazdica.mnozstvo.druh === 'miestnosti')).toBe(true)
    expect(z[0]!.prace.length).toBeGreaterThan(0)
    expect(pracaPloch([ZDROJ_01], { modul: 'stavba-praca', dlazdica: 'nic' })).toBeNull()
  })

  it('prepnutie na plochy: karty, bez skupiny, odpočtov a návrhu; prepojenie inam zmizne', () => {
    const praca = zdrojePloch([ZDROJ_01], def.modulKod)[0]!.prace[0]!.dlazdica
    const z = novaDlazdicaK17({ id: 'v', nazov: 'Výrobok', mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'p', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null }, skupinaMiestnosti: 'pod', navrhMnozstva: { text: 'x', velicina: 'okna', znacka: null } })
    const p = naPlochyPrace({ ...z, prepojenie: { modul: 'okna', dlazdica: 'x', volby: {}, inak: null, veta: 'v', tlacidlo: 't' } }, 'stavba-praca', praca)
    expect(p.mnozstvo).toEqual({ druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: praca.id, ak: null })
    expect(p.skupinaMiestnosti).toBeNull()
    expect(p.navrhMnozstva).toBeNull()
    expect(p.prepojenie).toBeUndefined()
    expect(p.kartyVolieb?.parameter).toBe(p.parametre[0]!.id)
    expect(p.parametre[0]!.typ).toBe('cena')
    expect(p.opakovanie).not.toBeNull()
    expect(p.mj).toBe(praca.mj)
    // dlaždica s cenovým parametrom ho použije; podmienka ostáva pri tej istej práci, prepojenie na ňu ostáva
    const dlazba = dl('dlazba')
    const ina = naPlochyPrace({ ...dlazba, mnozstvo: { ...(dlazba.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'plochyPrace' }>), ak: { parameter: 'format', je: ['x'] } } }, 'stavba-praca', { id: 'dlazba', mj: 'm²' })
    expect(ina.mnozstvo).toMatchObject({ ak: { parameter: 'format', je: ['x'] } })
    expect(ina.prepojenie).toBeDefined()
    expect(ina.parametre).toHaveLength(dlazba.parametre.length)
  })

  it('texty: zdroj množstva po ľudsky, zdroj sa ponúka v zozname', () => {
    expect(ZDROJE_MNOZSTVA.find((z) => z.druh === 'plochyPrace')?.nazov).toBe('Plochy z iného konfigurátora')
    const praca = zdrojePloch([ZDROJ_01], def.modulKod)[0]!.prace[0]!.dlazdica
    expect(textZdroja({ druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: praca.id, ak: null }, def, [ZDROJ_01])).toBe(`plochy práce ${praca.nazov} (Stavba – práca)`)
    expect(textZdroja({ druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: praca.id, ak: { parameter: 'x', je: ['y'] } }, def, [ZDROJ_01])).toContain('iba niektoré')
    expect(textZdroja({ druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'nic', ak: null }, def, [ZDROJ_01])).toBe('plochy práce, ktorá už nie je')
  })

  it('cena na karte dlaždice z plôch: od najlacnejšej karty za MJ; štart z plôch závisí od prác', () => {
    expect(nb(cenaDlazdice(dl('obklad'), { ceny: snimkaK17(), prirazka: '0.2', texty: def.texty, predajZCennika: true }).text)).toBe('od 54,60 € / m²')
    expect(nb(cenaDlazdice(dl('dlazba'), { ceny: snimkaK17(), prirazka: '0.2', texty: def.texty }).text)).toBe('38,40 € / m²')
    expect(cenaDlazdice({ ...dl('dlazba'), parametre: [] }, { ceny: {}, prirazka: '0.2', texty: def.texty }).bezCeny).toBe(true)
    expect(zavisiOdPrac(def, { id: 'r', nazov: 'R', ikona: 'i', vyskyty: [{ dlazdica: 'dlazba', miestnosti: null, parametre: {}, mnozstvo: null }] })).toBe(true)
    expect(zavisiOdZakazky(def.rychleStarty[1]!)).toBe(true)
    expect(zavisiOdZakazky(def.rychleStarty[0]!)).toBe(false)
  })
})

describe('U2 – balenie voľby', () => {
  it('m² v balení pri karte a pri „+ … z cenníka“', () => {
    const v = volbaK17('a', 'A', null)
    expect(nastavBalenieVolby(v, '1.44').balenie).toBe('1.44')
    expect('balenie' in nastavBalenieVolby({ ...v, balenie: '2' }, null)).toBe(false)
    expect(maBalenieVolieb(dl('dlazba'))).toBe(true)
    expect(maBalenieVolieb(dl('umyvadlo'))).toBe(false)
    const k = ulozKartu(def, 'obklad', { katalog: KATALOG_K17.linka, nazov: 'Nový obklad', kratko: null, znacky: [], balenie: '1.2' })
    expect('definicia' in k && dl('obklad', k.definicia).parametre[0]).toMatchObject({ volby: expect.arrayContaining([expect.objectContaining({ nazov: 'Nový obklad', balenie: '1.2' })]) })
    const u = ulozKartu(def, 'obklad', { katalog: KATALOG_K17.obklad120, nazov: 'Obklad 60 × 120', kratko: null, znacky: [], balenie: null }, 'o120')
    expect('definicia' in u && (dl('obklad', u.definicia).parametre[0] as ParameterCeny).volby[0]!.balenie).toBeUndefined()
    const bez = ulozKartu(def, 'obklad', { katalog: KATALOG_K17.obklad120, nazov: 'Obklad 60 × 120', kratko: null, znacky: [] }, 'o120')
    expect('definicia' in bez && (dl('obklad', bez.definicia).parametre[0] as ParameterCeny).volby[0]!.balenie).toBe('1.44')
  })
})

describe('U3 – odvodené z viacerých dlaždíc a počet dverí', () => {
  it('dlaždice z miestností aj z plôch práce; „aj“ bez hlavnej a duplicít', () => {
    expect(dlazdiceSMiestnostami(def, 'silikon').map((x) => x.id)).toEqual(['dlazba', 'obklad'])
    const m = dl('silikon').mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'odvodene' }>
    expect(nastavAj(m, ['obklad', 'obklad', 'dlazba']).aj).toEqual(['obklad'])
    expect('aj' in nastavAj(m, [])).toBe(false)
    expect(VELICINY_ODVODENE.some((v) => v.velicina === 'dvere')).toBe(true)
    expect(textZdroja(dl('lista').mnozstvo, def)).toBe('počet dverí miestností s dlaždicou Dlažba')
  })
})

describe('U4 – prepojenie pre veci a plochy', () => {
  const ina03: ZdrojDefinicieSpravy = ZDROJ_03
  it('dlaždice tam podľa tvaru tu: vec ← veci a kusy, plochy ← tá istá práca, miestnosti ← miestnosti s voľbami', () => {
    const tamVec = dlazdiceTam(dl('umyvadlo'), ina03)
    expect(tamVec.length).toBeGreaterThan(0)
    expect(tamVec.every((x) => ['kusy', 'kusyVMiestnostiach', 'vypinac'].includes(x.dlazdica.mnozstvo.druh))).toBe(true)
    expect(dlazdiceTam(dl('dlazba'), ZDROJ_01).map((x) => x.dlazdica.id)).toEqual(['dlazba'])
    expect(dlazdiceTam(dl('dlazba'), ina03)).toEqual([])
    expect(dlazdiceTam({ mnozstvo: { druh: 'miestnosti', cleny: [], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null } }, ZDROJ_01).every((x) => x.dlazdica.mnozstvo.druh === 'miestnosti' && x.parametre.length > 0)).toBe(true)
  })

  it('nové prepojenie: vec s voľbou mapuje podľa názvov, vec bez voľby navrhne každý výskyt', () => {
    const p = novePrepojenieK17(dl('umyvadlo'), ina03)!
    expect(p.modul).toBe('zdravotechnika')
    expect(p.parameter).toBe('typ')
    const vesiak = novePrepojenieK17({ ...dl('vesiak'), parametre: [] }, ina03)!
    expect(vesiak.parameter).toBeUndefined()
    expect(vesiak.volby).toEqual({})
    expect(vesiak.inak).toBeNull()
    expect(novePrepojenieK17(dl('umyvadlo'), { ...ina03, definicia: { ...ina03.definicia, kroky: [] } })).toBeNull()
    // dlaždica tam bez voľby – parameter tu ostáva, voľba „ostatné“ = prvá
    const bezVolby = novePrepojenieK17(dl('umyvadlo'), { kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: { ...definicia01(), kroky: [{ id: 'k', nazov: 'K', otazka: 'K?', sekcia: 'K', dlazdice: [novaDlazdicaK17({ id: 'umyvadlo', nazov: 'Umývadlo' })], detaily: null, odporucania: [], vlastnaPraca: false }] } })!
    expect(bezVolby).toMatchObject({ parameter: 'typ', volby: {}, inak: 'doska' })
    expect(bezVolby.podla).toBeUndefined()
  })

  it('parameter tu, „podľa“, mapovanie s „nenavrhovať“ a „ako ostatné“', () => {
    const u = dl('umyvadlo')
    const pr = u.prepojenie!
    expect(parametreTu(u).map((p) => p.id)).toEqual(['typ', 'bat'])
    expect(parametreTu(dl('svietidlo')).map((p) => p.id)[0]).toBe('typ')
    const bez = nastavParameterTu(pr, u, null)
    expect(bez).toMatchObject({ volby: {}, inak: null })
    expect(bez.parameter).toBeUndefined()
    expect(bez.podla).toBeUndefined()
    const typ = nastavParameterTu({ ...pr, parametre: { typ: 'zavesne', bat: 'stoj' } }, u, 'typ')
    expect(typ).toMatchObject({ parameter: 'typ', inak: 'doska', podla: 'bat', parametre: { bat: 'stoj' } })
    expect(nastavParameterTu({ ...pr, parametre: { typ: 'zavesne' } }, u, 'typ').parametre).toBeUndefined()
    expect(nastavParameterTu(pr, { parametre: [] }, 'x').inak).toBeNull()
    expect(hodnotaMapovania(pr, 'stoj')).toBe('stoj')
    expect(hodnotaMapovania(pr, 'bez')).toBe('')
    expect(hodnotaMapovania(pr, 'iny')).toBe('-')
    expect(hodnotaMapovania({ ...pr, inak: null }, 'iny')).toBe('')
    expect(nastavMapovanieVolby(pr, 'stoj', '').volby.stoj).toBeNull()
    expect('stoj' in nastavMapovanieVolby(pr, 'stoj', '-').volby).toBe(false)
    expect('stoj' in nastavMapovanieVolby({ ...pr, inak: null }, 'stoj', '').volby).toBe(false)
    expect(nastavMapovanieVolby(pr, 'podom', 'zavesne').volby.podom).toBe('zavesne')
    const tam = dlazdiceTam(u, ina03)[0]!
    expect(nastavPodla(pr, u, tam, null)).toMatchObject({ volby: {} })
    expect(nastavPodla(pr, u, tam, null).podla).toBeUndefined()
    expect(nastavPodla(pr, u, undefined, 'x')).toMatchObject({ podla: 'x', volby: {} })
    const zmena = zmenDlazdicuTam(pr, u, tam)
    expect(zmena.dlazdica).toBe(tam.dlazdica.id)
    expect(zmenDlazdicuTam(bez, u, tam).volby).toEqual({})
    expect(zmenDlazdicuTam(pr, u, { ...tam, parametre: [] }).podla).toBeUndefined()
  })

  it('pravidlá podľa značky miestnosti a pevné voľby navrhnutých vecí', () => {
    const pr: Prepojenie = dl('svietidlo').prepojenie!
    expect(nastavPodlaMiestnosti(pr, [{ znacka: 'kuchyna', volba: 'plafon' }]).podlaMiestnosti).toEqual([{ znacka: 'kuchyna', volba: 'plafon' }])
    expect(nastavPodlaMiestnosti(pr, []).podlaMiestnosti).toBeUndefined()
    const s = nastavPevnyParameter(pr, 'x', true)
    expect(s.parametre).toEqual({ x: true })
    expect(nastavPevnyParameter(s, 'x', undefined).parametre).toBeUndefined()
  })

  it('upravená definícia ostáva platná (overenie jadra)', () => {
    const u = dl('umyvadlo')
    const pr = nastavPodlaMiestnosti(nastavMapovanieVolby(u.prepojenie!, 'podom', ''), [{ znacka: 'mokra', volba: 'podom' }])
    const d = nahradDlazdicu(def, { ...u, prepojenie: pr })
    expect(overDefiniciu(d).ok).toBe(true)
  })
})

describe('U6 – násobok číselným parametrom', () => {
  it('výber čísla, text pravidla a veta náhľadu cez engine', () => {
    const k = dl('klima')
    expect(parametreCisla(k).map((p) => p.id)).toEqual(['trasa'])
    const p: Extract<PravidloSucasti, { druh: 'hlavne' }> = { druh: 'hlavne' }
    expect(nastavZParametra(p, 'trasa').zParametra).toBe('trasa')
    expect('zParametra' in nastavZParametra({ druh: 'hlavne', zParametra: 'trasa' }, null)).toBe(false)
    expect(textPravidla({ druh: 'hlavne', zParametra: 'trasa' }, k)).toBe('Dĺžka trasy na kus')
    expect(textPravidla({ druh: 'hlavne', zParametra: 'trasa', krat: '2', delitel: '1.5' }, k)).toBe('2 × Dĺžka trasy na kus · jeden kus na 1,5 ks')
    expect(textPravidla({ druh: 'hlavne', zParametra: 'nic' }, k)).toBe('číslo, ktoré už nie je na kus')
    expect(nahladZParametra(k, 'rura', def.texty)).toBe('2 kusy × 5 m (dĺžka trasy) = 10 m')
    const krat = { ...k, sucasti: k.sucasti.map((s) => (s.id === 'rura' ? { ...s, mnozstvo: { druh: 'hlavne' as const, zParametra: 'trasa', krat: '1.5' } } : s)) }
    expect(nahladZParametra(krat, 'rura', def.texty)).toBe('2 kusy × 5 m (dĺžka trasy) × 1,5 = 15 m')
    expect(nahladZParametra(k, 'jednotka', def.texty)).toBeNull()
    expect(nahladZParametra(k, 'nic', def.texty)).toBeNull()
    expect(nahladZParametra({ ...k, parametre: [] }, 'rura', def.texty)).toBeNull()
    // kusová dlaždica (nie vec): 2 ks × číslo
    const kusy = novaDlazdicaK17({ id: 'k', nazov: 'K', mj: 'ks', parametre: [{ typ: 'cislo', id: 'd', nazov: 'Dĺžka', podmienka: null, jednotka: 'm', predvolene: '3', popis: '' }], sucasti: [sucastK17('s', 'S', null, { mj: 'm', mnozstvo: { druh: 'hlavne', zParametra: 'd' } })] })
    expect(nahladZParametra(kusy, 's', def.texty)).toBe('2 kusy × 3 m (dĺžka) = 6 m')
  })

  it('„Uložiť do Správy“ – číslo s násobkom do pravidla: násobok aj ostatné polia ostávajú', () => {
    const v = ulozPravidloDoDefinicie(def, { dlazdica: 'klima', sucast: 'rura', krat: '1.5', delitel: null })
    if ('chyba' in v) throw new Error(v.chyba)
    expect(dl('klima', v.definicia).sucasti[1]!.mnozstvo).toEqual({ druh: 'hlavne', zParametra: 'trasa', krat: '1.5' })
    const s = ulozPravidloDoDefinicie(v.definicia, { dlazdica: 'klima', sucast: 'rura', krat: '1', delitel: null })
    expect('definicia' in s && dl('klima', s.definicia).sucasti[1]!.mnozstvo).toEqual({ druh: 'hlavne', zParametra: 'trasa' })
  })

  it('„Uložiť do Správy“ – veta čísla s násobkom', () => {
    const k = dl('klima')
    expect(textKratZParametra(k, k.sucasti[1]!, '1.5')).toBe('Rúry – 1,5 m na 1 m (dĺžka trasy):')
    expect(textKratZParametra(k, k.sucasti[0]!, '1.5')).toBeNull()
    expect(textKratZParametra({ ...k, parametre: [] }, k.sucasti[1]!, '2')).toBe('Rúry – 2 m na 1 jednotku (číslo):')
  })
})

describe('U7 – voľba podľa plochy miestnosti', () => {
  const vykon = dl('klima').parametre[0] as ParameterCeny
  const bez: ParameterCeny = { ...vykon, podlaPlochy: undefined }
  delete bez.podlaPlochy
  it('zapnutie dá pásma po voľbách, posledné „väčšia“; vypnutie pole odoberie', () => {
    expect(zapniPodlaPlochy(bez, true).podlaPlochy).toEqual({ velicina: 'podlaha', pasma: [{ do: '25', volba: 'k25' }, { do: '35', volba: 'k35' }, { do: null, volba: 'k50' }] })
    expect('podlaPlochy' in zapniPodlaPlochy(vykon, false)).toBe(false)
    const jedna: ParameterInfo = { typ: 'info', id: 'i', nazov: 'I', podmienka: null, predvolena: null, volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }] }
    expect(zapniPodlaPlochy(jedna, true).podlaPlochy?.pasma).toEqual([{ do: null, volba: 'a' }])
  })

  it('pásma: zmena, pridanie pred posledné, odobratie (posledné ostáva)', () => {
    const z = nastavPasmo(vykon, 0, { do: '20', volba: 'k35' })
    expect(z.podlaPlochy?.pasma[0]).toEqual({ do: '20', volba: 'k35' })
    expect(nastavPasmo(vykon, 2, { do: '99' }).podlaPlochy?.pasma[2]).toEqual({ do: null, volba: 'k50' })
    expect(nastavPasmo(bez, 0, { do: '1' })).toBe(bez)
    expect(pridajPasmo(vykon).podlaPlochy?.pasma.map((x) => x.do)).toEqual(['25', '35', '45', null])
    expect(pridajPasmo({ ...vykon, podlaPlochy: { velicina: 'podlaha', pasma: [{ do: null, volba: 'k50' }] } }).podlaPlochy?.pasma).toEqual([{ do: '25', volba: 'k50' }, { do: null, volba: 'k50' }])
    expect(pridajPasmo(bez)).toBe(bez)
    expect(odoberPasmo(vykon, 0).podlaPlochy?.pasma.map((x) => x.do)).toEqual(['35', null])
    expect(odoberPasmo(vykon, 2)).toBe(vykon)
    expect(odoberPasmo(bez, 0)).toBe(bez)
  })

  it('náhľad nad šablónami miestností firmy', () => {
    const n = nahladPasiem(vykon, SABLONA, VYCHODZI_VYPOCET_MIESTNOSTI)
    expect(n.length).toBeGreaterThan(0)
    expect(n[0]).toMatchObject({ nazov: SABLONA[0]!.nazov })
    expect(n[0]!.plocha).toMatch(/m²$/)
    expect(nahladPasiem(bez, SABLONA, VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual([])
    expect(nahladPasiem(vykon, [{ ...SABLONA[0]!, dlzka: null }], VYCHODZI_VYPOCET_MIESTNOSTI)).toEqual([])
  })
})

describe('U8 – „okrem“, U9 – miestnosti s dverami, U18 – slová a frázy', () => {
  it('miesto prvého kusu a návrh so značkou', () => {
    expect(nastavOkremMiesta({ znacka: 'izba' }, ['mokra', 'izba'])).toEqual({ znacka: 'izba', okrem: ['mokra'] })
    expect(nastavOkremMiesta({ znacka: 'izba', okrem: ['x'] }, [])).toEqual({ znacka: 'izba' })
    expect(nastavOkremMiesta({ kazda: true }, ['x'])).toEqual({ kazda: true })
    const n = dl('klima').navrhMnozstva!
    expect(nastavOkremNavrhu(n, ['kuchyna']).okrem).toEqual(['kuchyna'])
    expect('okrem' in nastavOkremNavrhu({ ...n, znacka: null }, ['kuchyna'])).toBe(false)
    expect(nastavSlovaNavrhu(n, ['do izieb']).slova).toEqual(['do izieb'])
    expect('slova' in nastavSlovaNavrhu(n, [])).toBe(false)
    expect(textMiestaKusu({ znacka: 'izba', okrem: ['mokra', 'kuchyna'] })).toBe('miestnosť so značkou izba okrem mokra, kuchyna')
  })

  it('návrh „Miestnosti s dverami“ v zozname; frázy dlaždice až 20', () => {
    expect(NAVRHY_MNOZSTVA.some((n) => n.velicina === 'miestnostiSDverami')).toBe(true)
    const text = Array.from({ length: 25 }, (_, i) => `Fráza ${i}`).join(', ')
    expect(frazyZTextu(text)).toHaveLength(10)
    expect(frazyZTextu(text, 120, 20)).toHaveLength(20)
    expect(frazyZTextu('Gauč, POHOVKA')).toEqual(['gauc', 'pohovka'])
  })
})

describe('U11 – väzba dlaždice na zákazku', () => {
  const z = novaDlazdicaK17({ id: 'x', nazov: 'X' })
  it('druh väzby a obsahy', () => {
    expect(druhVazby(undefined)).toBe('ziadna')
    expect(druhVazby({ vzdy: true })).toBe('vzdy')
    expect(druhVazby({ obsah: [] })).toBe('obsah')
    expect(nastavDruhVazby(z, 'vzdy', 'okna').kZakazke).toEqual({ vzdy: true })
    expect(nastavDruhVazby(z, 'obsah', 'okna').kZakazke).toEqual({ obsah: [{ modul: 'okna', co: 'okná' }] })
    expect(nastavDruhVazby({ ...z, kZakazke: { obsah: [{ modul: 'dvere', co: 'dvere' }] } }, 'obsah', 'okna').kZakazke).toEqual({ obsah: [{ modul: 'dvere', co: 'dvere' }] })
    expect(nastavDruhVazby({ ...z, kZakazke: { vzdy: true } }, 'ziadna', 'okna').kZakazke).toBeUndefined()
    expect(nastavObsahy(z, [novyObsah('okna')]).kZakazke).toEqual({ obsah: [{ modul: 'okna', co: 'okná' }] })
    expect(nastavObsahy({ ...z, kZakazke: { vzdy: true } }, []).kZakazke).toBeUndefined()
    expect(novyObsah('neznamy')).toEqual({ modul: 'neznamy', co: 'neznamy' })
  })

  it('ktoré položky: všetky, slovo v názve, sekcia; okrem; vety', () => {
    const o = novyObsah('okna')
    expect(ktorePolozky(o)).toBe('vsetky')
    const p = nastavKtorePolozky(o, 'predmet')
    expect(p.predmet).toEqual(['okna'])
    expect(ktorePolozky(p)).toBe('predmet')
    const s = nastavKtorePolozky(p, 'sekcia')
    expect(s).toMatchObject({ sekcia: ['okna'] })
    expect(s.predmet).toBeUndefined()
    expect(ktorePolozky(s)).toBe('sekcia')
    expect(nastavKtorePolozky(s, 'vsetky')).toEqual(o)
    expect(nastavKtorePolozky({ modul: 'okna', co: '***' }, 'predmet').predmet).toEqual([])
    expect(nastavOkremObsahu(o, ['demont']).okrem).toEqual(['demont'])
    expect('okrem' in nastavOkremObsahu({ ...o, okrem: ['x'] }, [])).toBe(false)
    expect(textObsahu(o)).toBe('Okná – akákoľvek položka')
    expect(textObsahu({ modul: 'stavba-praca', predmet: ['dlazb', 'obklad'], okrem: ['demont'], co: 'dlažba' })).toBe('Stavba – práca – položky so slovom dlazb, obklad, okrem demont')
    expect(textObsahu({ modul: 'x', sekcia: ['obk'], co: 'c' })).toBe('konfigurátor, ktorý už nie je – sekcia obk')
    expect(textVazby(undefined)).toBe('Ponúkne sa, iba keď ju rozpočtár pridá sám.')
    expect(textVazby({ vzdy: true })).toContain('ku každej zákazke')
    expect(textVazby({ obsah: [o, { modul: 'dvere', co: 'dvere' }] })).toBe('Hodí sa, keď je v zákazke: okná (Okná – akákoľvek položka) alebo dvere (Dvere – akákoľvek položka).')
  })
})

describe('U12 – súčty v MJ, U21 – MJ vlastnej položky, U13 – text do údajov', () => {
  it('súčet a MJ', () => {
    expect(mjDlazdic(def)).toEqual(['m²', 'bal', 'ks', 'hod'])
    expect(nastavSucetMnozstva(def, 'ks').sucetMnozstva).toEqual({ mj: 'ks' })
    expect(nastavSucetMnozstva(def, null).sucetMnozstva).toBeUndefined()
    expect(nastavMjVlastnej(def.texty, null).mjVlastnej).toBeUndefined()
    expect(nastavMjVlastnej(def.texty, ' ').mjVlastnej).toBeUndefined()
    expect(nastavMjVlastnej(def.texty, 'm').mjVlastnej).toBe('m')
  })

  it('text: pole údajov, iba pri riadkoch', () => {
    const dekor = dl('umyvadlo').parametre[2] as ParameterText
    expect(nastavUdaj(dekor, null).udaj).toBeUndefined()
    expect(nastavUdaj(dekor, 'vyrobca').udaj).toEqual({ pole: 'vyrobca', sucasti: ['umyvadlo'] })
    expect(nastavUdaj(dekor, 'popis', []).udaj).toEqual({ pole: 'popis' })
    expect(nastavUdaj(dekor, 'popis', null).udaj).toEqual({ pole: 'popis' })
    expect(nastavUdaj({ ...dekor, udaj: undefined }, 'typ').udaj).toEqual({ pole: 'typ' })
  })
})

describe('U15 – vety v bloku, U16 – U18 – parametre', () => {
  it('veta vždy, pri voľbe a s odkazom', () => {
    const v = novaVetaVzdy()
    expect(v.ak).toBeUndefined()
    expect(nastavKedyVety({ ...v, ak: { parameter: 'a', je: ['b'] } }, null).ak).toBeUndefined()
    expect(nastavKedyVety(v, { parameter: 'a', je: ['b'] }).ak).toEqual({ parameter: 'a', je: ['b'] })
    expect(nastavOdkazVety(v, { modul: 'okna', text: 'Okná' }).odkaz).toEqual({ modul: 'okna', text: 'Okná' })
    expect(nastavOdkazVety({ ...v, odkaz: { modul: 'okna', text: 'x' } }, null).odkaz).toBeUndefined()
  })

  it('cena celého výrobku pri čipe, voľby v príkaze, nič predoznačené, vzor vlastnej voľby', () => {
    const p = dl('umyvadlo').parametre[0] as ParameterCeny
    expect(nastavCenuPriCipe({ ...p, ukazCenu: false }, true)).toMatchObject({ ukazCenu: true, cenaPriCipe: 'kus' })
    expect(nastavCenuPriCipe({ ...p, cenaPriCipe: 'kus' }, false).cenaPriCipe).toBeUndefined()
    expect(nastavUkazCenu({ ...p, cenaPriCipe: 'kus' }, false)).not.toHaveProperty('cenaPriCipe')
    expect(nastavUkazCenu(p, true).ukazCenu).toBe(true)
    expect(nastavVPrikaze(p, false).vPrikaze).toBeUndefined()
    expect(nastavVPrikaze({ ...p, vPrikaze: undefined }, true).vPrikaze).toBe(true)
    expect(nastavPredvolenuK17(p, '')).toMatchObject({ predvolena: null, bezPredvolenej: true })
    expect(nastavPredvolenuK17({ ...p, bezPredvolenej: true }, '-')).toMatchObject({ predvolena: null })
    expect(nastavPredvolenuK17({ ...p, bezPredvolenej: true }, '-').bezPredvolenej).toBeUndefined()
    expect(nastavPredvolenuK17(p, 'zavesne')).toMatchObject({ predvolena: 'zavesne' })
    expect(hodnotaPredvolenejK17({ ...p, bezPredvolenej: true, predvolena: null })).toBe('')
    expect(hodnotaPredvolenejK17({ ...p, predvolena: null })).toBe('-')
    expect(hodnotaPredvolenejK17(p)).toBe('doska')
    expect(nastavPlaceholder(p, 'napr. iný').vlastna?.placeholder).toBe('napr. iný')
    expect(nastavPlaceholder(p, ' ').vlastna?.placeholder).toBeUndefined()
    expect(nastavPlaceholder({ ...p, vlastna: null }, 'x')).toEqual({ ...p, vlastna: null })
    expect(overDefiniciu(nahradDlazdicu(def, { ...dl('umyvadlo'), parametre: [nastavPredvolenuK17(p, ''), ...dl('umyvadlo').parametre.slice(1)] })).ok).toBe(true)
  })
})

describe('U19 – zhoda počtov', () => {
  it('nová, zmena konfigurátora, odkaz, veta, položky na overenie', () => {
    expect(dlazdiceNaKusy(def).map((x) => x.id)).toEqual(['skarovacia', 'umyvadlo', 'vesiak', 'klima', 'svietidlo', 'zarubna', 'dohlad', 'koordinacia'])
    const n = novaZhoda(def, 'okna')
    expect(n).toMatchObject({ nazov: 'Škárovacia hmota', dlazdice: ['skarovacia'], modul: 'okna', polozky: [] })
    expect(n.id).not.toBe(def.zhodyPoctov![0]!.id)
    expect(novaZhoda({ ...def, kroky: [] }, 'okna')).toMatchObject({ nazov: 'Porovnanie', dlazdice: [] })
    const z = def.zhodyPoctov![0]!
    expect(zmenModulZhody(z, 'okna')).toMatchObject({ modul: 'okna', polozky: [] })
    expect(zmenModulZhody(z, 'okna').dlazdicaTam).toBeUndefined()
    expect(nastavDlazdicuTam(z, null).dlazdicaTam).toBeUndefined()
    expect(nastavDlazdicuTam(z, 'dvere').dlazdicaTam).toBe('dvere')
    expect(nastavZhody(def, []).zhodyPoctov).toBeUndefined()
    expect(nastavZhody(definicia01(), [z]).zhodyPoctov).toEqual([z])
    expect(textZhody(z, def, { [KATALOG_K17.osadenieDveri]: { nazov: 'Osadenie dverí' } })).toBe('Porovná kusy Zárubňa so súčtom riadkov Osadenie dverí v konfigurátore Stavba – práca. Keď sa líšia, agent a Kontrola pred odoslaním to povedia – riadky sa nemenia.')
    expect(textZhody({ ...z, dlazdice: ['nic'], modul: 'x' }, def, {})).toContain('dlaždica, ktorá už nie je')
    expect(textZhody({ ...z, polozky: [] }, def, {})).toBe('Doplňte dlaždice tu a položky v konfigurátore Stavba – práca – inak nie je čo porovnať.')
    expect(polozkyZhod(def)).toEqual([KATALOG_K17.osadenieDveri])
    expect(polozkyZhod(definicia01())).toEqual([])
  })
})

describe('N5 S-7 – „+ Výrobok z cenníka“', () => {
  const kus = sucastK17('kus', 'Linka podľa výkresu alebo cenníka', null, { hlavna: true, podmienka: { parameter: 'typ', znacka: 'kus' }, cena: { druh: 'podlaParametra', parameter: 'typ', volby: {}, pravidlo: null, inak: null } })
  const montaz = sucastK17('montaz', 'Montáž', null, { podmienka: { vsetky: [{ parameter: 'typ', je: ['odhad'] }, { nie: { parameter: 'typ', je: ['x'] } }] }, cena: { druh: 'podlaParametra', parameter: 'typ', volby: {}, pravidlo: null, inak: null } })
  const linka = novaDlazdicaK17({
    id: 'linka',
    nazov: 'Kuchynská linka',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kuchyna' }] },
    bezHlavnehoRiadku: true,
    parametre: [{ typ: 'cena', id: 'typ', nazov: 'Výrobok', podmienka: null, predvolena: null, pravidlo: null, ukazCenu: true, vlastna: null, volby: [volbaK17('odhad', 'Odhad podľa dĺžky', null)] }],
    sucasti: [kus, montaz, sucastK17('doprava', 'Doprava', KATALOG_K17.vesiak)],
  })

  it('nová voľba s položkou v mape vybraných riadkov, značky podmienok a „je voľba“', () => {
    expect(sucastiCenyPodlaVolby(linka, 'typ').map((s) => s.id)).toEqual(['kus', 'montaz'])
    const v = pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: 'Linka Nobilia', sucasti: ['kus', 'montaz'] })
    if ('chyba' in v) throw new Error(v.chyba)
    const p = v.dlazdica.parametre[0] as ParameterCeny
    expect(p.volby[1]).toMatchObject({ id: v.volba, nazov: 'Linka Nobilia', znacky: ['kus'], katalog: null })
    expect(v.dlazdica.sucasti[0]!.cena).toMatchObject({ volby: { [v.volba]: KATALOG_K17.linka } })
    expect(v.dlazdica.sucasti[1]!.podmienka).toEqual({ vsetky: [{ parameter: 'typ', je: ['odhad', v.volba] }, { nie: { parameter: 'typ', je: ['x'] } }] })
    expect(v.dlazdica.sucasti[2]).toEqual(linka.sucasti[2])
    // iba jeden riadok – druhý bez zmeny
    const jeden = pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: 'Linka', sucasti: ['kus'] })
    expect('dlazdica' in jeden && jeden.dlazdica.sucasti[1]).toEqual(montaz)
    // podmienka „niektorá“ a „je“ bez inej voľby
    const s3 = sucastK17('s3', 'S3', null, { podmienka: { niektora: [{ parameter: 'typ', je: ['odhad'] }, { parameter: 'ine', je: ['a'] }] }, cena: { druh: 'podlaParametra', parameter: 'typ', volby: {}, pravidlo: null, inak: null } })
    const tri = pridajVyrobokZCennika({ ...linka, sucasti: [s3] }, 'typ', { katalog: KATALOG_K17.linka, nazov: 'L', sucasti: ['s3'] })
    expect('dlazdica' in tri && tri.dlazdica.sucasti[0]!.podmienka).toEqual({ niektora: [{ parameter: 'typ', je: ['odhad', 'l'] }, { parameter: 'ine', je: ['a'] }] })
  })

  it('ľudské vety, prečo to nejde', () => {
    expect(pridajVyrobokZCennika(linka, 'nic', { katalog: KATALOG_K17.linka, nazov: 'X', sucasti: ['kus'] })).toEqual({ chyba: 'Parameter s cenou už v dlaždici nie je – načítajte stránku znova.' })
    expect(pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: ' ', sucasti: ['kus'] })).toEqual({ chyba: 'Doplňte názov výrobku – rozpočtár ho uvidí pri voľbe.' })
    expect(pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: 'odhad podľa dĺžky', sucasti: ['kus'] })).toEqual({ chyba: 'Voľba „odhad podľa dĺžky“ už v parametri Výrobok je – zvoľte iný názov.' })
    expect(pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: 'X', sucasti: [] })).toEqual({ chyba: 'Vyberte aspoň jeden riadok, ktorý výrobok ocení.' })
    const v = pridajVyrobokZCennika(linka, 'typ', { katalog: KATALOG_K17.linka, nazov: 'X', sucasti: ['kus'] })
    if ('chyba' in v) throw new Error(v.chyba)
    expect(pridajVyrobokZCennika(v.dlazdica, 'typ', { katalog: KATALOG_K17.linka, nazov: 'Y', sucasti: ['kus'] })).toEqual({ chyba: 'Položku cenníka už ponúka iná voľba v riadku „Linka podľa výkresu alebo cenníka“ – vyberte inú položku.' })
  })
})

describe('odkazy iných konfigurátorov na dlaždicu', () => {
  it('výrobok na plochy, návrh a odkaz zhody počtov bránia odstrániť dlaždicu zdroja', () => {
    const z = [ZDROJ_09, { kod: 'okna', nazov: 'Okná', definicia: { ...definicia01(), modulKod: 'okna', zhodyPoctov: [{ id: 'z', nazov: 'Parapety', dlazdice: [], modul: 'stavba-praca', polozky: [], dlazdicaTam: 'parapety' }] } }]
    expect(odkazyZInych(z, 'stavba-praca', 'dlazba')).toEqual(['Sanita – výrobok Dlažba', 'Sanita – porovnanie Osadenie dverí'])
    expect(odkazyZInych(z, 'stavba-praca', 'vesiak')).toEqual(['Sanita – návrh pri Vešiak'])
    expect(odkazyZInych(z, 'stavba-praca', 'parapety')).toEqual(['Okná – porovnanie Parapety'])
    expect(odkazyZInych(z, 'stavba-praca', 'nic')).toEqual([])
    expect(odkazyZInych(z, def.modulKod, 'dlazba')).toEqual([])
  })
})

describe('karty veci a chyby po ľudsky', () => {
  it('karta veci má cenu za kus (všetky riadky s voľbou)', () => {
    const k = kartyNahladu(dl('svietidlo'), { ceny: snimkaK17(), prirazka: '0.2', predajZCennika: true, polozky: {}, pravidla: [], texty: def.texty })
    expect(k.map((x) => nb(x.cena))).toEqual(['48,00 € za kus', '42,00 € za kus', '72,00 € za kus'])
    expect(nb(kartyNahladu(dl('svietidlo'), { ceny: snimkaK17(), prirazka: '0.2', predajZCennika: false, polozky: {}, pravidla: [] })[0]!.cena)).toBe('48,00 € za kus')
    expect(nb(cenaDlazdice(dl('svietidlo'), { ceny: snimkaK17(), prirazka: '0.2', texty: def.texty }).text)).toBe('od 42,00 € za kus')
  })

  it('miesto chyby: väzba, frázy, súčty, porovnanie; vety k17 kde to opraviť', () => {
    const ine = [ZDROJ_01, { ...ZDROJ_03, definicia: definicia03() }]
    const bezKariet = nahradDlazdicu(def, { ...dl('dlazba'), kartyVolieb: undefined })
    delete (miestoDlazdice(bezKariet, 'dlazba')!.dlazdica as Partial<Dlazdica>).kartyVolieb
    expect(chybyDefinicie(bezKariet, def).map(textChyby)).toContain('obklad › Dlažba › ako sa ukážu výskyty: Výrobok na plochy práce potrebuje karty výrobkov – zapnite ich v Základe › Viac výskytov › Ako sa ukážu výskyty.')
    expect(chybyDefinicie({ ...def, sucetMnozstva: { mj: 'm' } }, def).map(textChyby)).toContain('súčty v jednotkách: Žiadna dlaždica nemá MJ „m“ – súčet v MJ by bol prázdny.')
    const z = { ...def.zhodyPoctov![0]!, dlazdice: ['dlazba'] }
    expect(chybyDefinicie({ ...def, zhodyPoctov: [z] }, def).map(textChyby)).toContain('porovnanie Osadenie dverí: Dlaždica „Dlažba“ sa neráta na kusy – počet sa nedá porovnať.')
    expect(chybyDefinicie({ ...def, zhodyPoctov: [z, z] }, def).some((c) => c.miesto === 'porovnanie počtov')).toBe(true)
    const vazba = nahradDlazdicu(def, { ...dl('dohlad'), kZakazke: { obsah: [{ modul: def.modulKod, co: 'x' }] } })
    expect(chybyDefinicie(vazba, def).find((c) => c.dlazdica === 'dohlad')).toMatchObject({ cast: 'zaklad', miesto: 'rezia › Dohľad pri osádzaní okien › kedy sa hodí k zákazke' })
    const frazy = nahradDlazdicu(def, { ...dl('dohlad'), frazy: ['a', 'a'] })
    expect(chybyDefinicie(frazy, def).find((c) => c.dlazdica === 'dohlad')).toMatchObject({ cast: 'zaklad', miesto: 'rezia › Dohľad pri osádzaní okien › ďalšie mená pre agenta' })
    const bezVazby = { ...def, kroky: def.kroky.map((k) => ({ ...k, dlazdice: k.dlazdice.map((x) => ({ ...x, kZakazke: undefined })) })) }
    expect(chybyDefinicie(JSON.parse(JSON.stringify(bezVazby)), def).map(textChyby)).toContain('rýchly štart Podľa zákazky: Štart „Podľa zákazky“ potrebuje aspoň jednu dlaždicu, ktorá sa hodí k zákazke (Základ › Kedy sa hodí k zákazke).')
    expect(chybyDefinicie(def, null, ine).length).toBeGreaterThanOrEqual(0)
    expect(vsetkyDlazdice(def).length).toBeGreaterThan(0)
  })
})
