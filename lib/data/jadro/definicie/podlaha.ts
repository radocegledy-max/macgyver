/**
 * Definícia konfigurátora 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md §2.6, §7.2 – §7.6; schválená ukážka
 * `ukazka-05-podlaha.html`) – rozpočtár povie, aká podlaha pôjde do ktorých miestností; m² s rezervou na prerez,
 * podložka v baleniach, soklové lišty z obvodu miestností a prechodové lišty sa dopočítajú samy. Zdroj pre seed
 * (`definicie-seed.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom** (ako 01 – 04): `kat('…')` – položka cenníka `podlaha` (aktívna, názov po
 * `trim()`), chýbajúca → voľba / riadok bez ceny; `nova('…')` – nová položka (`NOVE_POLOZKY_05`), seed ju založí s cenou
 * „príklad“. Sekcia krokov = najčastejšia sekcia použitých položiek cenníka (`sekcia(…)` – v seede z DB; všetky štyri
 * položky firmy sú v sekcii „Materiál“), záloha „Materiál“.
 *
 * Podlahy sú karty volieb (`kartyVolieb` – jedna voľba = najviac jeden výskyt), rezerva výskytu z miestností, podložka
 * iba pod podlahy so značkou voľby `podlozka` (`kusyDlazdic.ak`), soklové lišty z obvodu bez dverí s rezervou a dĺžkou
 * lišty, prechodové lišty s živým návrhom „o jednu menej než miestností“; návrh podláh z plávajúcej podlahy konfigurátora
 * 01 (`prepojenie`). Definícia viaže prepis ceny na položku (`prepisPodlaPolozky`), položky s vlastnou prirážkou si ju
 * nechajú (`predajZCennika`), rozpočet naživo ide po sekciách bez zlučovania (`rozpocetPoSekciach`) a údaje položky
 * (výrobca, dekor, rozmer, kód) idú do riadku ponuky (`udajeDoRiadku`). Čisté dáta bez DB – testy ich skladajú
 * s vlastným prekladom názvov na id.
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  CastSablony,
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  NavrhMiestnosti,
  Odporucanie,
  PodmienkaStavu,
  PodmienkaVyskytu,
  Prepojenie,
  RychlyStart,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  VolbaZaklad,
  VyberMiestnosti,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaCennika, OdkazyKatalogu } from './stavba-praca'

export const KOD_MODULU_05 = 'podlaha'

/** Sekcia riadkov, keď ju položky cenníka nemajú (cenník firmy má všetky štyri položky v „Materiál“). */
export const SEKCIA_05 = 'Materiál'

/** Značka voľby podlahy, ktorá potrebuje podložku (R5) – podložka ráta iba m² takých podláh. */
export const ZNACKA_PODLOZKA = 'podlozka'

/** Nová položka 05: cena „príklad“ (nákup a predaj pri prirážke modulu 20 %) a údaje pre kartu a ponuku (§7.3). */
export type NovaPolozka05 = NovaPolozkaCennika & { prikladNakup: Cislo; udaje: Readonly<Record<string, string>> }

/** 2 nové položky cenníka (§7.3) – sekcia „Materiál“, MJ m2, bez vlastnej prirážky, cena „príklad“, údaje z ukážky. */
export const NOVE_POLOZKY_05: readonly NovaPolozka05[] = [
  { nazov: 'Podlaha vinylová SPC, klik sys.', mj: 'm2', sekcia: SEKCIA_05, prikladNakup: '24', prikladPredaj: '28.8', udaje: { popis: 'Dub prírodný', rozmer: '1220x180x5' } },
  { nazov: 'Podlaha drevená trojvrstvová', mj: 'm2', sekcia: SEKCIA_05, prikladNakup: '41', prikladPredaj: '49.2', udaje: { popis: 'Dub', rozmer: '2200x180x14' } },
]

/** Názvy položiek cenníka 05 firmy (`kat(…)`). */
export const POLOZKY_05 = {
  laminat: 'Podlaha laminátová HOME Classic, klik sys.',
  podlozka: 'Podložka Silenzio Duo',
  sokel: 'Soklová lišta',
  prechod: 'Lišta prechodová',
} as const

/** Odkazy na cenník a sekcie položiek (seed: databáza, testy: pevná mapa). */
export type OdkazyKatalogu05 = Omit<OdkazyKatalogu, 'nova'> & {
  nova(polozka: NovaPolozka05): Uuid | null
  /** sekcia položky cenníka podľa názvu (`katalog_polozka.sekcia`); null = položka nie je alebo sekciu nemá */
  sekcia(nazov: string): string | null
}

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const MAT: CastSablony = { material: true }

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, katalog: Uuid | null, x: Partial<VolbaZaklad> = {}): VolbaCeny {
  return { ...volba(id, nazov, x), katalog, rozmer: null }
}

function vRez(id: string, nazov: string, percento: string, x: Partial<VolbaZaklad> = {}): VolbaPriplatku {
  return { ...volba(id, nazov, x), percento }
}

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

const cenaKat = (katalog: Uuid | null): Cena => (katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog })

type DlazdicaVstup = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj' | 'mnozstvo' | 'nazovRiadku'> & Partial<Dlazdica>

function dlazdica(x: DlazdicaVstup): Dlazdica {
  return {
    sekcia: null,
    nazovHlavnej: 'Materiál',
    cena: { druh: 'ziadna' },
    parametre: [],
    sucasti: [],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

/** Izby: miestnosť so značkou `izba`, ktorá nie je `mokra` ani `kuchyna` (R10, UKS 3). */
export const IZBY_05: VyberMiestnosti = { druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }
/** Celý byt okrem kúpeľne a WC: miestnosť, ktorá nie je `mokra`. */
export const BEZ_MOKRYCH_05: VyberMiestnosti = { druh: 'bezZnaciek', znacky: ['mokra'] }

/** Prepojenie na plávajúcu podlahu 01 (§7.6): laminát / vinyl / drevená; vlastný typ 01 sa nenavrhuje (`inak: null`). */
export const PREPOJENIE_05: Prepojenie = {
  modul: 'stavba-praca',
  dlazdica: 'plavajuca',
  podla: 'typ',
  parameter: 'vyrobok',
  volby: { lam: 'laminat', vin: 'vinyl', drev: 'drevena' },
  inak: null,
  veta: 'V Stavbe – práca sa kladie plávajúca podlaha',
  tlacidlo: '{volby} do tých istých miestností',
  frazy: ['podlaha ako pokladka', 'podlaha podla stavby'],
}

/** Definícia 05 s odkazmi na cenník a sekciami položiek podľa `k`. */
export function definiciaPodlaha(k: OdkazyKatalogu05): DefiniciaKonfiguratora {
  const nova = (nazov: string) => k.nova(NOVE_POLOZKY_05.find((p) => p.nazov === nazov) as NovaPolozka05)
  const potrebuje: PodmienkaVyskytu = { parameter: 'vyrobok', znacka: ZNACKA_PODLOZKA }

  // 1) Podlaha – karty výrobkov, miestnosti s plochou, rezerva výskytu, vypínateľný hlavný riadok (Vyskyt.hlavnyVypnuty)
  const podlaha = dlazdica({
    id: 'podlaha',
    nazov: 'Podlaha',
    ikona: 'parkety',
    mj: 'm²',
    nazovHlavnej: 'Podlaha',
    znacky: ['podlaha'],
    mnozstvo: { druh: 'miestnosti', cleny: [{ id: 'plocha', velicina: 'podlaha', parameter: null, podmienka: null }], predvoleneMiestnosti: { druh: 'ziadne' }, odhadPriVlastnom: null },
    parametre: [
      {
        typ: 'cena',
        id: 'vyrobok',
        nazov: 'Podlaha',
        podmienka: null,
        predvolena: 'laminat',
        pravidlo: null,
        ukazCenu: false,
        // „+ Iná podlaha“ potrebuje podložku ako laminát (UKS 10); Správa to zmení po „Uložiť do Správy“
        vlastna: { druh: 'nazovCena', text: 'Iná podlaha', znacky: [ZNACKA_PODLOZKA] },
        volby: [
          vCena('laminat', 'Laminát HOME Classic', k.kat(POLOZKY_05.laminat), { kratko: 'laminát', znacky: [ZNACKA_PODLOZKA] }),
          vCena('vinyl', 'Vinyl SPC, klik', nova('Podlaha vinylová SPC, klik sys.'), { kratko: 'vinyl' }),
          vCena('drevena', 'Drevená trojvrstvová', nova('Podlaha drevená trojvrstvová'), { kratko: 'drevená', znacky: [ZNACKA_PODLOZKA] }),
        ],
      },
      {
        typ: 'rezerva',
        id: 'rezerva',
        nazov: 'Rezerva na prerez',
        podmienka: null,
        predvolena: 'r5',
        vlastna: { text: 'vlastná' },
        volby: [vRez('r5', '5 % · rovné kladenie', '5', { kratko: '5 %', neutralna: true }), vRez('r10', '10 % · šikmo alebo členité miestnosti', '10', { kratko: '10 %' })],
      },
    ],
    nazovRiadku: [MAT, M],
    opakovanie: { pridatText: 'ďalšiu podlahu' },
    skupinaMiestnosti: 'podlaha',
    kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridané podlahy' },
    navrhyMiestnosti: [
      { id: 'izby', text: 'Izby', vyber: IZBY_05, slova: ['izby', 'izieb', 'izbach'] },
      { id: 'byt', text: 'Celý byt okrem kúpeľne a WC', vyber: BEZ_MOKRYCH_05, slova: ['cely byt okrem kupelne a wc'] },
      { id: 'pokladka', text: 'Ako pokládka v Stavbe – práca', vyber: { druh: 'podlaPrepojenia' } },
    ] satisfies NavrhMiestnosti[],
    prepojenie: PREPOJENIE_05,
    poznamky: [
      { ak: potrebuje, text: 'Pod túto podlahu patrí podložka – pridáte ju v ďalšom kroku.', kym: { nie: { dlazdica: 'podlozka' } } },
      { ak: { nie: potrebuje }, text: 'Podložka je súčasťou podlahy.' },
    ],
  })

  // 2) Podložka – bez hlavného riadku; balenia z m² podláh s rezervou, ktoré podložku potrebujú (R5, R6)
  const podlozka = dlazdica({
    id: 'podlozka',
    nazov: 'Podložka pod podlahu',
    ikona: 'podlozka',
    mj: 'bal',
    nazovHlavnej: 'Podložka',
    mnozstvo: { druh: 'vypinac' },
    bezHlavnehoRiadku: true,
    nazovRiadku: ['Podložka pod podlahu'],
    sucasti: [
      {
        id: 'podlozka',
        nazov: 'Podložka',
        nazovRiadku: [MAT],
        mj: null,
        sekcia: null,
        cena: cenaKat(k.kat(POLOZKY_05.podlozka)),
        // 15 m² v balení – predpoklad koordinátora (§7.3, §10.1 bod 7), Admin ho zmení v Správe
        mnozstvo: { druh: 'kusyDlazdic', znacka: 'podlaha', tvary: ['m²', 'm²', 'm²'], delitel: '15', ak: potrebuje, textDelitela: 'jedno vystačí na', textMimo: 'má podložku v sebe' },
        zapnuta: true,
        upravitelna: true,
        hlavna: true,
      },
    ],
  })

  // 3) Soklové lišty – obvod bez dverí miestností podláh (živo, s vynechanými), rezerva 5 % a dĺžka lišty 2,4 m (R7)
  const sokel = dlazdica({
    id: 'sokel',
    nazov: 'Soklové lišty',
    ikona: 'lista',
    mj: 'm',
    nazovHlavnej: 'Soklová lišta',
    mnozstvo: { druh: 'odvodene', velicina: 'obvodBezDveri', zDlazdice: 'podlaha' },
    bezHlavnehoRiadku: true,
    nazovRiadku: ['Soklové lišty'],
    sucasti: [
      {
        id: 'lista',
        nazov: 'Soklová lišta',
        nazovRiadku: [MAT],
        mj: 'ks',
        sekcia: null,
        cena: cenaKat(k.kat(POLOZKY_05.sokel)),
        mnozstvo: { druh: 'hlavne', rezerva: '5', delitel: '2.4', textDelitela: 'lišta má' },
        zapnuta: true,
        upravitelna: true,
        hlavna: true,
      },
    ],
  })

  // 4) Prechodové lišty – živý návrh „počet miestností podláh − 1“ (R8); vlastné množstvo = „upravené“
  const prechod = dlazdica({
    id: 'prechod',
    nazov: 'Prechodové lišty',
    ikona: 'prechod',
    mj: 'ks',
    nazovHlavnej: 'Lišta prechodová',
    cena: cenaKat(k.kat(POLOZKY_05.prechod)),
    nazovRiadku: [MAT],
    mnozstvo: {
      druh: 'odvodene',
      velicina: 'pocetMiestnosti',
      zDlazdice: 'podlaha',
      menej: '1',
      popis: 'o jednu menej než miestností s novou podlahou',
      popisJedna: 'Jedna miestnosť – prechodová lišta zvyčajne netreba.',
    },
  })

  const nazvy = [POLOZKY_05.laminat, POLOZKY_05.podlozka, POLOZKY_05.sokel, POLOZKY_05.prechod, ...NOVE_POLOZKY_05.map((p) => p.nazov)]
  const sekcia = najcastejsia(nazvy.map((n) => k.sekcia(n)?.trim() ?? '').filter((x) => x !== '')) ?? SEKCIA_05

  const odporucanie: Odporucanie = {
    podmienka: { vsetky: [{ dlazdica: 'podlaha', sMiestnostou: true }, { nie: { dlazdica: 'podlozka' } }, { nie: { dlazdica: 'sokel' } }, { nie: { dlazdica: 'prechod' } }] },
    text: 'K novej podlahe patrí podložka a lišty.',
    dlazdica: 'podlozka',
    aj: [vs('sokel'), vs('prechod')],
    tlacidlo: 'Pridať všetky tri',
    frazy: ['podlozku a listy', 'podlozka a listy'],
  }

  const kroky: Krok[] = [
    { id: 'podlaha', nazov: 'Podlaha', otazka: 'Aká podlaha kam pôjde?', sekcia: sekcia.slice(0, 200), dlazdice: [podlaha], detaily: null, odporucania: [], vlastnaPraca: false },
    {
      id: 'doplnky',
      nazov: 'Podložka a lišty',
      otazka: 'Čo treba pod podlahu a okolo nej?',
      sekcia: sekcia.slice(0, 200),
      dlazdice: [podlozka, sokel, prechod],
      detaily: null,
      odporucania: [odporucanie],
      vlastnaPraca: true,
    },
  ]

  return {
    format: 1,
    modulKod: KOD_MODULU_05,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka' },
    kroky,
    rychleStarty: RYCHLE_STARTY_05,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    rozpocetPoSekciach: true,
    udajeDoRiadku: true,
  }
}

/** Najčastejšia hodnota (pri zhode prvá); prázdne = null. */
function najcastejsia(hodnoty: readonly string[]): string | null {
  const pocty = new Map<string, number>()
  for (const h of hodnoty) pocty.set(h, (pocty.get(h) ?? 0) + 1)
  let out: string | null = null
  let n = 0
  for (const [h, p] of pocty) {
    if (p > n) {
      out = h
      n = p
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§7.4) – podlaha do miestností podľa výberu alebo podľa pokládky v 01, k nej tri doplnky
// ---------------------------------------------------------------------------------------------------------------

const S_PODLAHOU: PodmienkaStavu = { dlazdica: 'podlaha' }
const DOPLNKY: VyskytStartu[] = [vs('podlozka', { ak: S_PODLAHOU }), vs('sokel', { ak: S_PODLAHOU }), vs('prechod', { ak: S_PODLAHOU })]

export const RYCHLE_STARTY_05: RychlyStart[] = [
  {
    id: 'izby',
    nazov: 'Laminát do izieb',
    ikona: 'domov',
    vyskyty: [vs('podlaha', { miestnosti: IZBY_05, parametre: { vyrobok: 'laminat' } }), ...DOPLNKY],
    bezMiesta: 'Zákazka nemá izby.',
  },
  {
    id: 'byt',
    nazov: 'Laminát v celom byte okrem kúpeľne a WC',
    ikona: 'parkety',
    vyskyty: [vs('podlaha', { miestnosti: BEZ_MOKRYCH_05, parametre: { vyrobok: 'laminat' } }), ...DOPLNKY],
    bezMiesta: 'Zákazka nemá miestnosti mimo kúpeľne a WC.',
  },
  {
    id: 'pokladka',
    nazov: 'Podlaha ako pokládka v Stavbe – práca',
    ikona: 'prepoj',
    vyskyty: [vs('podlaha', { podlaPrepojenia: true }), ...DOPLNKY],
    bezMiesta: 'V Stavbe – práca sa podlaha nekladie.',
  },
]
