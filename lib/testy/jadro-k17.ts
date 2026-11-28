/**
 * Malé testovacie definície pre schopnosti jadra kola k17 (docs/KOLO-K17.md U1 – U21) – nie definície 06 – 18 (tie
 * píšu definičné balíky). Jedna definícia `definiciaK17()` má po jednej dlaždici na každé nové pole: plochy práce 01
 * s balením a prepojením, odvodené z dvoch dlaždíc a počet dverí, veci s prepojením (mapovanie s `null`, bez
 * parametra, pevné parametre), vec s voľbou podľa plochy a násobkom parametrom, karty veci s voľbou podľa značky,
 * návrh do miestností s dverami, text do údajov riadku, dlaždice réžie s väzbou na zákazku, štart „Podľa zákazky“,
 * súčet v MJ a zhoda počtov.
 */
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type { VstupGenerovania } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, Krok, Parameter, Rozmiestnenie, SnimkaCeny, Sucast, Uuid, VolbaCeny, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import type { Miestnost } from '@/lib/kalkulacia/typy'
import { miestnostiVzoru } from './konfigurator'

/** Pevné id položky cenníka testovacej definície k17 (`k17(1)` …). */
export function k17(n: number): Uuid {
  return `00000000-0000-4000-8017-${String(n).padStart(12, '0')}`
}

/** Položky cenníka testovacej definície: názov → id. */
export const KATALOG_K17 = {
  dlazba60: k17(1),
  obklad120: k17(2),
  mozaika: k17(3),
  hmota: k17(4),
  silikon: k17(5),
  lista: k17(6),
  umyvadloDoska: k17(7),
  umyvadloZavesne: k17(8),
  bateria: k17(9),
  vesiak: k17(10),
  klima25: k17(11),
  klima35: k17(12),
  klima50: k17(13),
  rura: k17(14),
  plafon: k17(15),
  nastenne: k17(16),
  zavesne: k17(17),
  zarubna: k17(18),
  dohlad: k17(19),
  koordinacia: k17(20),
  osadenieDveri: k17(21),
  linka: k17(22),
} as const

const ZAKLAD_VOLBY = { kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] as string[] }

/** Voľba cenového parametra (katalóg, balenie). */
export function volbaK17(id: string, nazov: string, katalog: Uuid | null, x: Partial<VolbaCeny> = {}): VolbaCeny {
  return { id, nazov, ...ZAKLAD_VOLBY, katalog, rozmer: null, ...x }
}

/** Dlaždica s predvolenými poľami (kusy 1, bez parametrov a súčastí, názov riadku = názov). */
export function dlazdicaK17(x: Partial<Dlazdica> & Pick<Dlazdica, 'id' | 'nazov'>): Dlazdica {
  return {
    ikona: 'ikona',
    mj: 'ks',
    sekcia: null,
    nazovHlavnej: 'Práca',
    mnozstvo: { druh: 'kusy', predvolene: '1' },
    cena: { druh: 'ziadna' },
    parametre: [],
    sucasti: [],
    nazovRiadku: [x.nazov],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

/** Súčasť s predvolenými poľami (hlavné množstvo, zapnutá, položka cenníka). */
export function sucastK17(id: string, nazov: string, katalog: Uuid | null, x: Partial<Sucast> = {}): Sucast {
  return {
    id,
    nazov,
    nazovRiadku: [nazov],
    mj: null,
    sekcia: null,
    cena: katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog },
    mnozstvo: { druh: 'hlavne' },
    zapnuta: true,
    upravitelna: false,
    ...x,
  }
}

const rezerva: Parameter = {
  typ: 'rezerva',
  id: 'rezerva',
  nazov: 'Rezerva',
  podmienka: null,
  predvolena: 'r10',
  vlastna: { text: 'vlastná' },
  volby: [
    { id: 'r0', nazov: '0 %', ...ZAKLAD_VOLBY, neutralna: true, percento: '0' },
    { id: 'r10', nazov: '10 %', ...ZAKLAD_VOLBY, percento: '10' },
  ],
}

/** Výrobok z plôch práce 01 (karty, balenie, rezerva, prepojenie na tú istú prácu). */
function vyrobokZPloch(id: 'dlazba' | 'obklad', volby: VolbaCeny[], inak: string, mapovanie: Record<string, string | null>): Dlazdica {
  return dlazdicaK17({
    id,
    nazov: id === 'dlazba' ? 'Dlažba' : 'Obklad',
    mj: 'm²',
    nazovHlavnej: 'Materiál',
    mnozstvo: { druh: 'plochyPrace', modul: 'stavba-praca', dlazdica: id, ak: null },
    parametre: [
      { typ: 'cena', id: 'vyrobok', nazov: 'Výrobok', podmienka: null, predvolena: inak, pravidlo: null, ukazCenu: false, vlastna: { druh: 'material', text: 'Iný výrobok', znacky: [] }, volby },
      rezerva,
    ],
    nazovRiadku: [{ material: true }, { miestnosti: true }],
    opakovanie: { pridatText: 'ďalší výrobok' },
    kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridané' },
    znacky: ['obklad'],
    prepojenie: { modul: 'stavba-praca', dlazdica: id, podla: 'format', parameter: 'vyrobok', volby: mapovanie, inak, veta: 'V Stavbe – práca sa kladie', tlacidlo: 'Pridať' },
  })
}

/** Testovacia definícia kola k17 (modul 09) – po jednej dlaždici na každé nové pole jadra. */
export function definiciaK17(zmena: Partial<DefiniciaKonfiguratora> = {}): DefiniciaKonfiguratora {
  const K = KATALOG_K17
  const dlazba = vyrobokZPloch('dlazba', [volbaK17('d60', 'Dlažba 60 × 60', K.dlazba60, { balenie: '1.08' })], 'd60', {})
  const obklad = vyrobokZPloch('obklad', [volbaK17('o120', 'Obklad 60 × 120', K.obklad120, { balenie: '1.44' }), volbaK17('moz', 'Mozaika', K.mozaika, { balenie: '1' })], 'o120', { moz: 'moz' })
  const skarovacia = dlazdicaK17({
    id: 'skarovacia',
    nazov: 'Škárovacia hmota',
    mj: 'bal',
    mnozstvo: { druh: 'vypinac' },
    bezHlavnehoRiadku: true,
    sucasti: [sucastK17('hmota', 'Škárovacia hmota', K.hmota, { hlavna: true, upravitelna: true, mnozstvo: { druh: 'kusyDlazdic', znacka: 'obklad', tvary: ['m²', 'm²', 'm²'], delitel: '15' } })],
  })
  const silikon = dlazdicaK17({ id: 'silikon', nazov: 'Silikón', cena: { druh: 'katalog', katalog: K.silikon }, mnozstvo: { druh: 'odvodene', velicina: 'pocetMiestnosti', zDlazdice: 'dlazba', aj: ['obklad'] } })
  const lista = dlazdicaK17({ id: 'lista', nazov: 'Lišta pri dverách', cena: { druh: 'katalog', katalog: K.lista }, mnozstvo: { druh: 'odvodene', velicina: 'dvere', zDlazdice: 'dlazba' } })

  const umyvadlo = dlazdicaK17({
    id: 'umyvadlo',
    nazov: 'Umývadlo',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kupelna' }] },
    bezHlavnehoRiadku: true,
    opakovanie: { pridatText: 'ďalšie umývadlo' },
    parametre: [
      { typ: 'cena', id: 'typ', nazov: 'Typ', podmienka: null, predvolena: 'doska', pravidlo: null, ukazCenu: true, vlastna: { druh: 'nazovCena', text: 'iné umývadlo', znacky: [], placeholder: 'napr. umývadlo podľa výkresu' }, vPrikaze: true, volby: [volbaK17('doska', 'Na dosku', null), volbaK17('zavesne', 'Závesné', null)] },
      { typ: 'info', id: 'bat', nazov: 'Batéria', podmienka: null, predvolena: 'stoj', volby: [{ id: 'stoj', nazov: 'Stojanková', ...ZAKLAD_VOLBY }, { id: 'podom', nazov: 'Podomietková', ...ZAKLAD_VOLBY }] },
      { typ: 'text', id: 'dekor', nazov: 'Dekor', podmienka: null, placeholder: 'napr. biela lesk', udaj: { pole: 'popis', sucasti: ['umyvadlo'] } },
    ],
    sucasti: [
      sucastK17('umyvadlo', 'Umývadlo', null, { hlavna: true, cena: { druh: 'podlaParametra', parameter: 'typ', volby: { doska: K.umyvadloDoska, zavesne: K.umyvadloZavesne }, pravidlo: null, inak: null } }),
      sucastK17('bateria', 'Batéria', K.bateria, { podmienka: { parameter: 'bat', je: ['stoj'] } }),
    ],
    prepojenie: { modul: 'zdravotechnika', dlazdica: 'umyvadlo', podla: 'bat', parameter: 'bat', volby: { stoj: 'stoj', podom: 'podom', bez: null }, inak: 'stoj', parametre: { typ: 'zavesne' }, veta: 'V Zdravotechnike sú umývadlá', tlacidlo: 'Pridať umývadlá' },
    poznamky: [{ text: 'Skrinku pod umývadlo pridáte vo vstavanom nábytku.', odkaz: { modul: 'vstavany-nabytok', text: 'Vstavaný nábytok' } }],
  })
  const vesiak = dlazdicaK17({
    id: 'vesiak',
    nazov: 'Vešiak',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'kupelna' }] },
    bezHlavnehoRiadku: true,
    sucasti: [sucastK17('vesiak', 'Vešiak', K.vesiak, { hlavna: true })],
    prepojenie: { modul: 'stavba-praca', dlazdica: 'vesiak', volby: {}, inak: null, veta: 'V Stavbe – práca sa montujú vešiaky', tlacidlo: 'Pridať vešiaky' },
  })
  const klima = dlazdicaK17({
    id: 'klima',
    nazov: 'Klimatizácia',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ znacka: 'izba', okrem: ['mokra', 'kuchyna'] }, { kazda: true }] },
    bezHlavnehoRiadku: true,
    opakovanie: { pridatText: 'ďalšiu klimatizáciu' },
    parametre: [
      {
        typ: 'cena',
        id: 'vykon',
        nazov: 'Výkon',
        podmienka: null,
        predvolena: 'k35',
        pravidlo: null,
        ukazCenu: true,
        vlastna: null,
        volby: [volbaK17('k25', '2,5 kW', null), volbaK17('k35', '3,5 kW', null), volbaK17('k50', '5,0 kW', null)],
        podlaPlochy: { velicina: 'podlaha', pasma: [{ do: '25', volba: 'k25' }, { do: '35', volba: 'k35' }, { do: null, volba: 'k50' }] },
        cenaPriCipe: 'kus',
      },
      { typ: 'cislo', id: 'trasa', nazov: 'Dĺžka trasy', podmienka: null, jednotka: 'm', predvolene: '5', popis: 'na kus' },
    ],
    sucasti: [
      sucastK17('jednotka', 'Jednotka', null, { hlavna: true, cena: { druh: 'podlaParametra', parameter: 'vykon', volby: { k25: K.klima25, k35: K.klima35, k50: K.klima50 }, pravidlo: null, inak: null } }),
      sucastK17('rura', 'Rúry', K.rura, { mj: 'm', mnozstvo: { druh: 'hlavne', zParametra: 'trasa' } }),
    ],
    navrhMnozstva: { text: 'Do každej izby', velicina: 'miestnostiSoZnackou', znacka: 'izba', okrem: ['mokra', 'kuchyna'], slova: ['do kazdej izby'] },
    frazy: ['klimatizacia', 'klimosku'],
  })
  const svietidlo = dlazdicaK17({
    id: 'svietidlo',
    nazov: 'Svietidlo',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [] },
    opakovanie: { pridatText: 'iné svietidlo' },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Svietidlo',
        podmienka: null,
        predvolena: 'plafon',
        pravidlo: null,
        ukazCenu: true,
        vlastna: null,
        volby: [volbaK17('plafon', 'Plafoniéra', K.plafon), volbaK17('nastenne', 'Nástenné', K.nastenne), volbaK17('zavesne', 'Závesné', K.zavesne)],
      },
    ],
    cena: { druh: 'podlaParametra', parameter: 'typ', volby: {}, pravidlo: null, inak: null },
    kartyVolieb: { parameter: 'typ', nadpis: 'Pridané svietidlá' },
    tvary: ['svietidlo', 'svietidlá', 'svietidiel'],
    prepojenie: {
      modul: 'elektroinstalacia',
      dlazdica: 'svetla',
      podla: 'svietidlo',
      parameter: 'typ',
      volby: { zaves: 'zavesne', bez: null },
      podlaMiestnosti: [{ znacka: 'mokra', volba: 'nastenne' }],
      inak: 'plafon',
      veta: 'V Elektroinštalácii sú svetlá',
      tlacidlo: 'Pridať svietidlá',
    },
  })
  const zarubna = dlazdicaK17({
    id: 'zarubna',
    nazov: 'Zárubňa',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ kazda: true }] },
    bezHlavnehoRiadku: true,
    sucasti: [sucastK17('zarubna', 'Zárubňa', K.zarubna, { hlavna: true })],
    navrhMnozstva: { text: 'Do miestností s dverami', velicina: 'miestnostiSDverami', znacka: null },
  })

  const dohlad = dlazdicaK17({ id: 'dohlad', nazov: 'Dohľad pri osádzaní okien', mj: 'hod', cena: { druh: 'katalog', katalog: K.dohlad }, kZakazke: { obsah: [{ modul: 'okna', co: 'okná' }] }, frazy: ['dohlad pri oknach'] })
  const koordinacia = dlazdicaK17({ id: 'koordinacia', nazov: 'Koordinácia', mj: 'hod', mnozstvo: { druh: 'kusy', predvolene: '4' }, cena: { druh: 'katalog', katalog: K.koordinacia }, kZakazke: { vzdy: true } })

  const krok = (id: string, dlazdice: Dlazdica[]): Krok => ({ id, nazov: id, otazka: `${id}?`, sekcia: id, dlazdice, detaily: null, odporucania: [], vlastnaPraca: true })
  return {
    format: 1,
    modulKod: 'baterie-sanita-obklad-dlazba-radiatory',
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', inde: 'Inde', mjVlastnej: 'hod' },
    kroky: [krok('obklad', [dlazba, obklad]), krok('doplnky', [skarovacia, silikon, lista]), krok('veci', [umyvadlo, vesiak, klima, svietidlo, zarubna]), krok('rezia', [dohlad, koordinacia])],
    rychleStarty: [
      {
        id: 'kupelna',
        nazov: 'Kúpeľňa',
        ikona: 'ikona',
        vyskyty: [{ dlazdica: 'umyvadlo', miestnosti: null, parametre: {}, mnozstvo: null }],
        frazy: ['kupelna so sprchou', 'kupelnu so sprchou'],
      },
      { id: 'zakazka', nazov: 'Podľa zákazky', ikona: 'ikona', vyskyty: [], podlaZakazky: true },
    ],
    prepisPodlaPolozky: true,
    predajZCennika: true,
    udajeDoRiadku: true,
    sucetMnozstva: { mj: 'hod' },
    zhodyPoctov: [{ id: 'osadenie', nazov: 'Osadenie dverí', dlazdice: ['zarubna'], modul: 'stavba-praca', polozky: [KATALOG_K17.osadenieDveri], dlazdicaTam: 'dlazba' }],
    ...zmena,
  }
}

export const DEFINICIA_K17_ID = '17171717-1717-4717-8717-171717171717'

/** Nákup položiek testovacej definície (predaj = nákup × 1,2 – prirážka modulu). */
export const NAKUP_K17: Readonly<Record<keyof typeof KATALOG_K17, string>> = {
  dlazba60: '32',
  obklad120: '45.5',
  mozaika: '135',
  hmota: '15.25',
  silikon: '9.133',
  lista: '10.267',
  umyvadloDoska: '75',
  umyvadloZavesne: '90',
  bateria: '78',
  vesiak: '12',
  klima25: '650',
  klima35: '780',
  klima50: '990',
  rura: '18',
  plafon: '40',
  nastenne: '35',
  zavesne: '60',
  zarubna: '85',
  dohlad: '35',
  koordinacia: '35',
  osadenieDveri: '30',
  linka: '200',
}

/** Snímka cien všetkých položiek testovacej definície. */
export function snimkaK17(): Record<Uuid, SnimkaCeny> {
  const out: Record<Uuid, SnimkaCeny> = {}
  for (const [k, nakup] of Object.entries(NAKUP_K17)) out[KATALOG_K17[k as keyof typeof KATALOG_K17]] = { nakupMj: nakup, cennikovaCena: null, rabat: null, platnostOd: '2026-11-28', priklad: false }
  return out
}

/** Výskyt s predvolenými poľami. */
export function vyskytK17(id: string, x: Partial<Vyskyt> = {}): Vyskyt {
  return { id, parametre: {}, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, ...x }
}

/** Výskyt veci s kusmi po miestnostiach (`{ m5: 1 }`, „Inde“). */
export function vecK17(id: string, kusy: Record<string, number>, inde = 0, x: Partial<Vyskyt> = {}): Vyskyt {
  const rozmiestnenie: Rozmiestnenie = { miestnosti: Object.fromEntries(Object.entries(kusy).map(([k, n]) => [k, String(n)])), inde: String(inde) }
  return vyskytK17(id, { rozmiestnenie, ...x })
}

/** Voľby testovacej definície so zapnutými dlaždicami (id dlaždice → výskyty). */
export function konfigK17(dlazdice: Record<string, Vyskyt[]> = {}, x: Partial<KonfigModulu> = {}): KonfigModulu {
  return {
    definiciaId: DEFINICIA_K17_ID,
    dlazdice: Object.fromEntries(Object.entries(dlazdice).map(([id, vyskyty]) => [id, { zapnuta: true, vyskyty }])),
    vlastneVolby: {},
    vlastneDlazdice: [],
    prepisyCien: {},
    ceny: snimkaK17(),
    ...x,
  }
}

/** Vypnutý zdroj 01 (plochy práce nie sú) – generovanie testovacej definície bez chyby `chybaZdroj`. */
export const BEZ_01: Readonly<Record<string, ZdrojPrac>> = { 'stavba-praca': { zapnuty: false, definicia: null, konfig: null } }

/** Vstup generátora testovacej definície (miestnosti vzoru, predvolené konštanty, zdroje predvolene bez 01). */
export function vstupK17(konfig: KonfigModulu, zdroje: Readonly<Record<string, ZdrojPrac>> = BEZ_01, definicia = definiciaK17(), miestnosti: Miestnost[] = miestnostiVzoru()): VstupGenerovania {
  return { definicia, konfig, miestnosti, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje }
}
