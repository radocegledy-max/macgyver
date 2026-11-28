/**
 * Schéma a `overDefiniciu` pre nové polia kola k17 (docs/KOLO-K17.md U1 – U21) nad malou testovacou definíciou
 * (`lib/testy/jadro-k17.ts`): definícia prejde so zdrojmi 01, 03, 04 aj bez nich, zod nestratí žiadne nové pole a každé
 * krížové pravidlo má svoju hlášku. Kanonický tvar `Vyskyt.plochy` (konfig.nastav ho nesmie zahodiť).
 */
import { describe, expect, it } from 'vitest'
import type { DefiniciaKonfiguratora, Dlazdica, ParameterCeny, ParameterText, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigModuluSchema, normalizujKonfig, normalizujVyskyt } from '@/lib/operacie'
import { definicia01, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia04 } from '@/lib/testy/elektroinstalacia'
import { definicia03 } from '@/lib/testy/zdravotechnika'
import { definiciaK17, KATALOG_K17 } from '@/lib/testy/jadro-k17'
import { definiciaSchema, mjDefinicie, overDefiniciu } from './definicia'

const ZDROJE: Record<string, DefiniciaKonfiguratora> = { 'stavba-praca': definicia01(), zdravotechnika: definicia03(), elektroinstalacia: definicia04() }
const chyby = (d: unknown, zdroje: Record<string, DefiniciaKonfiguratora> | null = ZDROJE) => {
  const v = overDefiniciu(d, zdroje ? { zdroje } : {})
  return v.ok ? [] : v.chyby.map((c) => c.sprava)
}
const kopia = () => structuredClone(definiciaK17())
const dl = (d: DefiniciaKonfiguratora, id: string) => d.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === id) as Dlazdica
const cena = (d: DefiniciaKonfiguratora, dlazdica: string, id: string) => dl(d, dlazdica).parametre.find((p) => p.id === id) as ParameterCeny

describe('schéma a kanonický tvar nových polí', () => {
  it('testovacia definícia prejde so zdrojmi 01, 03, 04 aj bez nich', () => {
    expect(chyby(definiciaK17())).toEqual([])
    expect(chyby(definiciaK17(), null)).toEqual([])
  })

  it('zod nestratí žiadne nové pole (parse = vstup)', () => {
    const d = definiciaK17()
    expect(definiciaSchema.parse(structuredClone(d))).toEqual(d)
    const v = overDefiniciu(structuredClone(d))
    expect(v.ok && v.definicia).toEqual(d)
  })

  it('schéma: prázdne „okrem“, „aj“, frázy a slová väzby, neznáme pole údaja, `null` v mapovaní prepojenia', () => {
    const okrem = kopia()
    ;(dl(okrem, 'klima').mnozstvo as { predvolene: { okrem?: string[] }[] }).predvolene[0]!.okrem = []
    expect(chyby(okrem)).toHaveLength(1)
    const aj = kopia()
    ;(dl(aj, 'silikon').mnozstvo as { aj: string[] }).aj = []
    expect(chyby(aj)).toHaveLength(1)
    const pole = kopia()
    ;((dl(pole, 'umyvadlo').parametre[2] as ParameterText).udaj as { pole: string }).pole = 'miestnost'
    expect(chyby(pole)).toHaveLength(1)
    const fraza = kopia()
    fraza.rychleStarty[0]!.frazy = [' ']
    expect(chyby(fraza)).toEqual(['Text nesmie byť prázdny.'])
    const nul = kopia()
    expect(dl(nul, 'umyvadlo').prepojenie?.volby.bez).toBeNull()
  })

  it('`Vyskyt.plochy` – zod aj kanonický tvar (zoradené, bez duplicít, prázdne zanikne)', () => {
    const v: Vyskyt = { id: 'v1', parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, plochy: ['pl2', 'pl1', 'pl2'] }
    expect(normalizujVyskyt(v).plochy).toEqual(['pl1', 'pl2'])
    expect('plochy' in normalizujVyskyt({ ...v, plochy: [] })).toBe(false)
    const konfig = prazdnyKonfig({ dlazdice: { dlazba: { zapnuta: true, vyskyty: [v] } } })
    expect(konfigModuluSchema.safeParse(normalizujKonfig(konfig)).success).toBe(true)
    expect(konfigModuluSchema.safeParse({ ...konfig, dlazdice: { dlazba: { zapnuta: true, vyskyty: [{ ...v, plochy: ['k-x'] }] } } }).success).toBe(false)
  })

  it('MJ vlastnej práce je medzi MJ definície (server ju overí v číselníku)', () => {
    expect(mjDefinicie(definiciaK17())).toContain('hod')
    expect(mjDefinicie(definiciaK17({ texty: { vsetkyMiestnosti: 'a', vlastneMnozstvo: 'b', bezMiestnosti: 'c', mjVlastnej: 'kpl' } }))).toContain('kpl')
  })
})

describe('U1 – plochy práce iného konfigurátora', () => {
  it('iný modul, karty, bez skupiny miestností, odpočtov a návrhu; prepojenie na tú istú prácu', () => {
    const d = kopia()
    const x = dl(d, 'dlazba')
    x.mnozstvo = { druh: 'plochyPrace', modul: d.modulKod, dlazdica: 'dlazba', ak: null }
    delete x.kartyVolieb
    x.skupinaMiestnosti = 'podlaha'
    x.odpocty = [{ ak: null, clen: 'a', odcitaj: { dlazdica: 'dlazba', ak: null, cleny: ['a'] }, popis: 'x' }]
    x.navrhMnozstva = { text: 'podľa okien', velicina: 'okna', znacka: null }
    expect(chyby(d, null)).toEqual(
      expect.arrayContaining([
        'Plochy práce musia byť z iného konfigurátora.',
        'Dlaždica „Dlažba“ z plôch práce potrebuje karty volieb.',
        'Plochy práce nemajú skupinu miestností – jednu plochu má najviac jeden výrobok.',
        'Plochy práce nemajú odpočty.',
        'Plochy práce nemajú návrh množstva.',
        'Prepojenie dlaždice z plôch práce musí ísť na tú istú prácu, z ktorej sa berú plochy.',
      ]),
    )
  })

  it('so zdrojmi: konfigurátor s dlaždicami, nezávislý, práca existuje a ráta sa z miestností, podmienka nad prácou', () => {
    const bez = kopia()
    dl(bez, 'dlazba').mnozstvo = { druh: 'plochyPrace', modul: 'kamenarstvo', dlazdica: 'dlazba', ak: null }
    dl(bez, 'dlazba').prepojenie = undefined
    delete dl(bez, 'dlazba').prepojenie
    expect(chyby(bez)).toEqual(['Konfigurátor „kamenarstvo“ nemá dlaždice – plochy nie je z čoho vziať.'])
    const zavisly = kopia()
    expect(chyby(zavisly, { ...ZDROJE, 'stavba-praca': { ...definicia01(), kroky: [...definicia01().kroky, { ...definiciaK17().kroky[0]!, id: 'navyse' }] } })).toContain(
      'Konfigurátor „stavba-praca“ sám počíta z iného konfigurátora – plochy z neho brať nemožno.',
    )
    const neznama = kopia()
    dl(neznama, 'obklad').mnozstvo = { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'nic', ak: null }
    dl(neznama, 'obklad').prepojenie!.dlazdica = 'nic'
    expect(chyby(neznama)).toContain('Konfigurátor „stavba-praca“ nemá prácu „nic“.')
    const kusy = kopia()
    dl(kusy, 'obklad').mnozstvo = { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'vesiak', ak: null }
    dl(kusy, 'obklad').prepojenie!.dlazdica = 'vesiak'
    expect(chyby(kusy)).toContain('Práca „Vešiak na uteráky“ sa nepočíta z miestností – plochy z nej nevzniknú.')
    const ak = kopia()
    dl(ak, 'dlazba').mnozstvo = { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'dlazba', ak: { parameter: 'format', je: ['nic'] } }
    expect(chyby(ak)).toEqual(['Parameter „Formát“ nemá voľbu „nic“.'])
  })

  it('materiál k práci nesmie počítať z konfigurátora, ktorý sám berie plochy (hĺbka 1)', () => {
    const d = structuredClone(ZDROJE['stavba-praca'] as DefiniciaKonfiguratora)
    const skupina = { ...dl(definiciaK17(), 'skarovacia'), id: 'mat', mnozstvo: { druh: 'zPrace' as const, modul: 'baterie-sanita-obklad-dlazba-radiatory', dlazdica: 'dlazba', ak: null }, bezHlavnehoRiadku: false }
    skupina.sucasti = [{ ...skupina.sucasti[0]!, hlavna: undefined, mnozstvo: { druh: 'pevne', mnozstvo: '1' } }]
    delete skupina.sucasti[0]!.hlavna
    d.modulKod = 'stavba-material'
    d.kroky = [{ ...d.kroky[0]!, dlazdice: [skupina], odporucania: [], detaily: null }]
    d.rychleStarty = []
    expect(chyby(d, { 'baterie-sanita-obklad-dlazba-radiatory': definiciaK17() })).toContain(
      'Konfigurátor „baterie-sanita-obklad-dlazba-radiatory“ sám počíta z iného konfigurátora – materiál z neho počítať nemôže.',
    )
  })

  it('rezerva, kusy dlaždíc s deliteľom a vlastný materiál pri kartách sú pri plochách dovolené', () => {
    const d = kopia()
    delete (dl(d, 'skarovacia').sucasti[0]!.mnozstvo as { delitel?: string }).delitel
    expect(chyby(d)).toEqual([
      'Dlaždica „Dlažba“ so značkou „obklad“ sa neráta na kusy – počet kusov z nej nevznikne.',
      'Dlaždica „Obklad“ so značkou „obklad“ sa neráta na kusy – počet kusov z nej nevznikne.',
    ])
    const material = kopia()
    delete dl(material, 'dlazba').kartyVolieb
    dl(material, 'dlazba').mnozstvo = { druh: 'miestnosti', cleny: [], predvoleneMiestnosti: { druh: 'vsetky' }, odhadPriVlastnom: null }
    delete dl(material, 'dlazba').prepojenie
    expect(chyby(material)).toEqual(['Vlastný materiál sa dá pridať iba pri variante materiálu.'])
  })
})

describe('U3 – odvodené z viacerých dlaždíc a počet dverí', () => {
  it('`aj` existujú, rátajú sa z miestností alebo plôch, bez duplicít; zdroj môžu byť plochy práce', () => {
    const d = kopia()
    ;(dl(d, 'silikon').mnozstvo as { aj: string[] }).aj = ['obklad', 'nic', 'vesiak', 'dlazba']
    expect(chyby(d)).toEqual([
      'Dlaždica odvodeného množstva „dlazba“ je v definícii dvakrát.',
      'Odvodené množstvo odkazuje na neznámu dlaždicu „nic“.',
      'Dlaždica „Vešiak“ sa neráta z miestností – odvodené množstvo z nej nevznikne.',
    ])
    const z = kopia()
    ;(dl(z, 'lista').mnozstvo as { zDlazdice: string }).zDlazdice = 'vesiak'
    expect(chyby(z)).toEqual(['Odvodené množstvo musí odkazovať na dlaždicu s množstvom z miestností.'])
    const menej = kopia()
    ;(dl(menej, 'lista').mnozstvo as { menej?: string }).menej = '1'
    expect(chyby(menej)).toEqual(['„O koľko menej“ patrí iba k počtu miestností.'])
  })
})

describe('U4 – prepojenie pre veci', () => {
  it('bez parametra tu: bez „podľa“, mapovania, „inak“ a pravidiel značiek', () => {
    const d = kopia()
    const pr = dl(d, 'vesiak').prepojenie!
    pr.podla = 'bat'
    pr.volby = { a: 'b' }
    expect(chyby(d, null)).toEqual(['Prepojenie podľa voľby tam potrebuje parameter tu.', 'Prepojenie bez parametra tu nemá mapovanie volieb.'])
    const inak = kopia()
    dl(inak, 'vesiak').prepojenie!.inak = 'x'
    expect(chyby(inak, null)).toEqual(['Prepojenie bez parametra tu nemá mapovanie volieb.'])
  })

  it('s parametrom: voľby mapovania, „inak“ a pravidiel značiek existujú, značky jedinečné, mapovanie iba s „podľa“', () => {
    const d = kopia()
    const pr = dl(d, 'svietidlo').prepojenie!
    pr.volby = { zaves: 'nic', bez: null }
    pr.podlaMiestnosti = [
      { znacka: 'mokra', volba: 'nastenne' },
      { znacka: 'mokra', volba: 'ina' },
    ]
    expect(chyby(d, null)).toEqual(['Parameter „Svietidlo“ nemá voľbu „nic“.', 'Parameter „Svietidlo“ nemá voľbu „ina“.', 'Značka miestnosti „mokra“ je v definícii dvakrát.'])
    const bezPodla = kopia()
    delete dl(bezPodla, 'svietidlo').prepojenie!.podla
    expect(chyby(bezPodla, null)).toEqual(['Mapovanie volieb potrebuje parameter tam („podľa“).'])
    const len = kopia()
    delete dl(len, 'svietidlo').prepojenie!.podla
    dl(len, 'svietidlo').prepojenie!.volby = {}
    expect(chyby(len)).toEqual([])
  })

  it('pevné parametre existujú a neobsahujú parameter mapovania; dlaždica na kusy bez veci prepojenie nemá', () => {
    const d = kopia()
    dl(d, 'umyvadlo').prepojenie!.parametre = { nic: 'a', bat: 'stoj' }
    expect(chyby(d, null)).toEqual(['Dlaždica „Umývadlo“ nemá parameter „nic“.', 'Pevné parametre nesmú obsahovať „bat“ – ten určuje mapovanie.'])
    const zla = kopia()
    dl(zla, 'umyvadlo').prepojenie!.parametre = { typ: 'nic' }
    expect(chyby(zla, null)).toEqual(['Parameter „Typ“ nemá voľbu „nic“.'])
    const kusy = kopia()
    dl(kusy, 'koordinacia').prepojenie = { ...dl(kusy, 'vesiak').prepojenie! }
    expect(chyby(kusy, null)).toEqual(['Prepojenie patrí k dlaždici z miestností alebo k veci po miestnostiach.'])
  })

  it('so zdrojmi: kusy s kusmi, miestnosti s miestnosťami; „podľa“ tam iba keď je', () => {
    const d = kopia()
    dl(d, 'vesiak').prepojenie!.dlazdica = 'dlazba'
    expect(chyby(d)).toEqual(['Prepojenie spája miestnosti s miestnosťami alebo kusy s kusmi – „Dlažba“ sa ráta z miestností.'])
    const pl = kopia()
    dl(pl, 'dlazba').mnozstvo = { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: 'vesiak', ak: null }
    dl(pl, 'dlazba').prepojenie!.dlazdica = 'vesiak'
    expect(chyby(pl)).toEqual(
      expect.arrayContaining(['Prepojenie spája miestnosti s miestnosťami alebo kusy s kusmi – „Vešiak na uteráky“ sa ráta na kusy.']),
    )
    const tam = kopia()
    dl(tam, 'umyvadlo').prepojenie!.volby = { nic: 'stoj' }
    expect(chyby(tam)).toEqual(['Parameter „Batéria“ v konfigurátore „zdravotechnika“ nemá voľbu „nic“.'])
  })
})

describe('U6 – U9, U13, U15 – U18 – voľby, miesta, údaje, vety, frázy', () => {
  it('U6: násobok parametrom iba nad číselným parametrom', () => {
    const d = kopia()
    ;(dl(d, 'klima').sucasti[1]!.mnozstvo as { zParametra: string }).zParametra = 'vykon'
    expect(chyby(d)).toEqual(['Množstvo súčasti „Rúry“ odkazuje na parameter „vykon“, ktorý nie je číslo.'])
  })

  it('U7: voľba podľa plochy – iba vec, jeden parameter, pásma vzostupne s posledným „nad“, voľby existujú', () => {
    const d = kopia()
    cena(d, 'klima', 'vykon').podlaPlochy = { velicina: 'podlaha', pasma: [{ do: '35', volba: 'k25' }, { do: '25', volba: 'nic' }, { do: '40', volba: 'k50' }] }
    expect(chyby(d)).toEqual([
      'Posledné pásmo musí byť „nad“ (bez hornej hranice).',
      'Pásma musia ísť vzostupne.',
      'Parameter „Výkon“ nemá voľbu „nic“.',
    ])
    const dve = kopia()
    dl(dve, 'klima').parametre.push({ typ: 'info', id: 'druh', nazov: 'Druh', podmienka: null, predvolena: 'a', volby: [{ id: 'a', nazov: 'A', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] }], podlaPlochy: { velicina: 'podlaha', pasma: [{ do: null, volba: 'a' }] } })
    expect(chyby(dve)).toEqual(['Dlaždica „Klimatizácia“ smie mať voľbu podľa plochy najviac v jednom parametri.'])
    const nieVec = kopia()
    ;(dl(nieVec, 'dlazba').parametre[0] as ParameterCeny).podlaPlochy = { velicina: 'podlaha', pasma: [{ do: null, volba: 'd60' }] }
    expect(chyby(nieVec)).toEqual(['Voľba podľa plochy patrí iba k veci po miestnostiach.'])
  })

  it('U8: „okrem“ bez prieniku so značkou, v návrhu iba so značkou', () => {
    const d = kopia()
    ;(dl(d, 'klima').mnozstvo as { predvolene: { okrem?: string[] }[] }).predvolene[0]!.okrem = ['izba']
    dl(d, 'klima').navrhMnozstva!.okrem = ['izba']
    dl(d, 'zarubna').navrhMnozstva!.okrem = ['mokra']
    expect(chyby(d)).toEqual([
      'Miesto kusu nesmie mať značku „izba“ aj medzi „okrem“.',
      'Návrh nesmie mať značku „izba“ aj medzi „okrem“.',
      '„Okrem“ v návrhu potrebuje značku miestnosti.',
    ])
    const dve = kopia()
    ;(dl(dve, 'klima').mnozstvo as { predvolene: unknown[] }).predvolene = [{ znacka: 'izba', okrem: ['mokra'] }, { znacka: 'izba' }, { znacka: 'izba', okrem: ['mokra'] }]
    expect(chyby(dve)).toEqual(['Miesto prvého kusu „miestnosť so značkou izba okrem mokra“ je v definícii dvakrát.'])
  })

  it('U10: karty veci bez zvyčajných počtov a návrhov „Naraz:“', () => {
    const d = kopia()
    dl(d, 'svietidlo').zvycajne = { pravidla: [], inak: '1' }
    dl(d, 'svietidlo').navrhyMiestnosti = [{ id: 'izby', text: 'Izby', vyber: { druh: 'vsetky' } }]
    expect(chyby(d)).toEqual(['Karty s kusmi nemajú zvyčajné počty – kusy sa pridávajú na kartách.', 'Návrhy „Naraz:“ pri kartách s kusmi zatiaľ nie sú – kusy sa pridávajú na karte.'])
  })

  it('U13: text do údajov riadku – súčasti existujú, jedno pole raz', () => {
    const d = kopia()
    const t = dl(d, 'umyvadlo').parametre[2] as ParameterText
    t.udaj = { pole: 'popis', sucasti: ['nic'] }
    dl(d, 'umyvadlo').parametre.push({ ...structuredClone(t), id: 'dekor2', udaj: { pole: 'popis' } })
    expect(chyby(d)).toEqual(['Údaj odkazuje na neznámu súčasť „nic“.', 'Dva texty dlaždice „Umývadlo“ idú do toho istého údaja riadku „popis“.'])
    const ine = kopia()
    dl(ine, 'umyvadlo').parametre.push({ ...structuredClone(dl(ine, 'umyvadlo').parametre[2] as ParameterText), id: 'dekor2', udaj: { pole: 'popis', sucasti: ['bateria'] } })
    expect(chyby(ine)).toEqual([])
  })

  it('U15: veta bez podmienky smie byť, odkaz iba na iný známy konfigurátor', () => {
    const d = kopia()
    dl(d, 'umyvadlo').poznamky = [
      { text: 'a', odkaz: { modul: d.modulKod, text: 'tu' } },
      { text: 'b', odkaz: { modul: 'nic', text: 'nikde' } },
      { ak: { parameter: 'nic', je: ['a'] }, text: 'c' },
    ]
    expect(chyby(d)).toEqual(['Podmienka odkazuje na neznámy parameter „nic“ dlaždice „Umývadlo“.', 'Odkaz vety musí odkazovať na iný konfigurátor.', 'Odkaz vety odkazuje na neznámy konfigurátor „nic“.'])
  })

  it('U16, U18: cena kusu pri čipe s cenou pri čipoch; voľby v príkaze iba pri veci; frázy jedinečné', () => {
    const d = kopia()
    cena(d, 'klima', 'vykon').ukazCenu = false
    cena(d, 'dlazba', 'vyrobok').vPrikaze = true
    dl(d, 'klima').frazy = ['a', 'a']
    d.rychleStarty[0]!.frazy = ['b', 'b']
    dl(d, 'klima').navrhMnozstva!.slova = ['c', 'c']
    expect(chyby(d).sort()).toEqual([
      'Slovo návrhu „c“ je v definícii dvakrát.',
      'Cena celého kusu pri čipe potrebuje „pri čipoch ukázať cenu“.',
      'Fráza „a“ je v definícii dvakrát.',
      'Voľby v príkaze agenta patria iba k veci po miestnostiach.',
      'Fráza „b“ je v definícii dvakrát.',
    ].sort())
  })
})

describe('U11, U12, U19 – väzba na zákazku, súčet v MJ, zhoda počtov', () => {
  it('U11: väzba na iný známy konfigurátor so slovami s písmenom; štart „Podľa zákazky“ bez výskytov a s dlaždicou s väzbou', () => {
    const d = kopia()
    dl(d, 'dohlad').kZakazke = { obsah: [{ modul: d.modulKod, co: 'tu' }, { modul: 'nic', co: 'x' }, { modul: 'okna', predmet: ['–'], sekcia: ['okn'], okrem: ['?'], co: 'okná' }] }
    expect(chyby(d)).toEqual([
      'Väzba na zákazku musí odkazovať na iný konfigurátor.',
      'Väzba na zákazku odkazuje na neznámy konfigurátor „nic“.',
      'Slovo väzby musí mať aspoň jedno písmeno alebo číslicu.',
      'Slovo väzby musí mať aspoň jedno písmeno alebo číslicu.',
    ])
    const start = kopia()
    start.rychleStarty[1] = { ...start.rychleStarty[1]!, vyskyty: [{ dlazdica: 'dohlad', miestnosti: null, parametre: {}, mnozstvo: null }], vsetkyZPrace: { znacka: null } }
    expect(chyby(start)).toEqual([
      'Rýchly štart „ku všetkým prácam“ nemá vlastné výskyty.',
      'Štart „Podľa zákazky“ nemá vlastné výskyty – pridá dlaždice s väzbou na zákazku.',
      'Štart „Podľa zákazky“ nemôže byť zároveň „ku všetkým prácam“.',
    ])
    const bez = kopia()
    delete dl(bez, 'dohlad').kZakazke
    delete dl(bez, 'koordinacia').kZakazke
    expect(chyby(bez)).toEqual(['Štart „Podľa zákazky“ potrebuje aspoň jednu dlaždicu s väzbou na zákazku.'])
  })

  it('U12: súčet v MJ potrebuje dlaždicu s tou MJ', () => {
    expect(chyby(definiciaK17({ sucetMnozstva: { mj: 'm³' } }))).toEqual(['Žiadna dlaždica nemá MJ „m³“ – súčet v MJ by bol prázdny.'])
  })

  it('U19: zhoda počtov – jedinečné id, iný známy konfigurátor, dlaždice na kusy, so zdrojmi dlaždica tam', () => {
    const zhoda = definiciaK17().zhodyPoctov![0]!
    const d = definiciaK17({
      zhodyPoctov: [
        { ...zhoda, dlazdice: ['zarubna', 'zarubna', 'nic', 'dlazba'], polozky: [KATALOG_K17.osadenieDveri, KATALOG_K17.osadenieDveri] },
        { ...zhoda, modul: 'nic', dlazdicaTam: 'nic' },
        { ...zhoda, id: 'b', modul: 'baterie-sanita-obklad-dlazba-radiatory' },
      ],
    })
    expect(chyby(d)).toEqual([
      'Zhoda počtov „osadenie“ je v definícii dvakrát.',
      'Dlaždica „zarubna“ je v definícii dvakrát.',
      'Položka „00000000-0000-4000-8017-000000000021“ je v definícii dvakrát.',
      'Zhoda počtov odkazuje na neznámu dlaždicu „nic“.',
      'Dlaždica „Dlažba“ sa neráta na kusy – počet sa nedá porovnať.',
      'Zhoda počtov odkazuje na neznámy konfigurátor „nic“.',
      'Konfigurátor „nic“ nemá dlaždicu „nic“ – odkaz by viedol nikam.',
      'Zhoda počtov musí odkazovať na iný konfigurátor.',
    ])
    expect(chyby(definiciaK17({ zhodyPoctov: [{ ...zhoda, dlazdicaTam: 'nic' }] }))).toEqual(['Konfigurátor „stavba-praca“ nemá dlaždicu „nic“ – odkaz by viedol nikam.'])
    expect(chyby(definiciaK17({ zhodyPoctov: [{ ...zhoda, dlazdicaTam: 'nic' }] }), null)).toEqual([])
  })
})
