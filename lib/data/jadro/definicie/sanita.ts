/**
 * Definícia konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory (docs/KONFIGURATOR-SANITA.md §2.1 – §2.2,
 * §4; kolo k17, rozhodnutia docs/KOLO-K17.md) – rozpočtár povie, aká dlažba a obklad sa kúpia na plochy zo Stavby –
 * práca a čo sa namontuje do kúpeľne a na WC; balenia, škáry, lišty a sady predmetov (umývadlo s piletou, sifónom
 * a batériou …) sa poskladajú z cenníka samy. Zdroj pre naplnenie pri nasadení (`naplnenie/sanita.ts`) – revízia 1.
 *
 * Na položky cenníka sa odkazuje **názvom**: `k.kat('…')` – aktívna položka cenníka 09 (aj nové položky
 * `NOVE_POLOZKY_09`, naplnenie im dá id vopred), chýbajúca → voľba / riadok bez ceny. Sekcia riadku = sekcia dlaždice
 * (sekcia hlavnej položky cenníka, záloha `SEKCIE_09`) – nie sekcia položky súčasti (zlúčená „Súprava kotviaca“ je
 * v cenníku v „Umývadlá / Batérie“, riadok WC patrí do „WC“).
 *
 * Tvar (nie kód modulu) určuje správanie: dlažba a obklad sú karty výrobkov nad plochami práce 01 (`plochyPrace`,
 * balenie voľby, rezerva výskytu, prepojenie na tú istú prácu), škárovacia hmota ráta m² dlaždíc so značkou `obklad`,
 * silikón a lišta pri dverách sú odvodené z miestností plôch, predmety sú veci po miestnostiach so súčasťami (typ
 * batérie mení súčasti podmienkou, typ výrobku cenou hlavnej súčasti podľa parametra) a prepojením na 03 / 01.
 * Prepis ceny platí pre položku (`prepisPodlaPolozky`), položky s vlastnou cenou si ju nechajú (`predajZCennika`),
 * rozpočet naživo ide po sekciách cenníka (`rozpocetPoSekciach`) a údaje výrobku idú do ponuky (`udajeDoRiadku`).
 * Čisté dáta bez DB – testy ich skladajú s pevnými id (`lib/testy/sanita.ts`).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  CastSablony,
  Cena,
  DefiniciaKonfiguratora,
  Dlazdica,
  Krok,
  MiestoKusu,
  Odporucanie,
  Parameter,
  PodmienkaStavu,
  PodmienkaVyskytu,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaPriplatku,
  VolbaZaklad,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { NovaPolozkaModulu, OdkazyNaplnenia } from '../naplnenie/typy'
import { KOD_MODULU_01 } from './stavba-praca'
import { KOD_MODULU_03, ZNACKA_WC } from './zdravotechnika'

export const KOD_MODULU_09 = 'baterie-sanita-obklad-dlazba-radiatory'

/** Sekcie cenníka 09 (Excel hárok Bateria_sanita_dlažba) – záloha, keď hlavná položka dlaždice sekciu nemá. */
export const SEKCIE_09 = {
  obklad: 'Dlažba / Obklad',
  umyvadla: 'Umývadlá / Batérie',
  sprcha: 'Sprchový kút / Batéria',
  vana: 'Vaňa / Batéria',
  wc: 'WC',
  radiator: 'Radiátor / Ventilátor',
  doplnky: 'Doplnky',
} as const

/** Značka dlaždíc s plochou (dlažba, obklad) – škárovacia hmota ráta ich m² (`kusyDlazdic`). */
export const ZNACKA_OBKLAD = 'obklad'

/** Názvy položiek cenníka 09 (`k.kat(…)`): položky firmy, obnovené (§4.1) a nové s cenou „príklad“ (§4.2). */
export const POLOZKY_09 = {
  dlazba: 'Dlažba',
  skarovacia: 'Škárovacia hmota',
  silikon: 'Silikón',
  jolly: 'Ukončovacie profily jolly',
  listaL: 'Ukonč. lista L na dver. otvor',
  umyvadloDoska: 'Umývadlo na dosku',
  pileta: 'Pileta umývadlová',
  sifon: 'Polsifón nábytkový',
  modulUmyvadla: 'Modul podom. pre umývadlo',
  bateriaPodom: 'Batéria umývadlová podom.',
  dvere: 'Sprchové dvere posuvné',
  prah: 'Prahová lišta',
  zlab: 'Podlahový žľab',
  rost: 'Rošt pre podlahový žľab',
  set: 'Sprchový set podomietkový',
  hlavica: 'Sprchová hlavica',
  vana: 'Vaňa',
  podstavec: 'Podstavec k vani',
  sifonVane: 'Sifón vaňový automat',
  paska: 'Páska k vani',
  bateriaVane: 'Vaňová batéria',
  modulWc: 'Modul podomietkový',
  izolacia: 'Súprava zvukovej izolácie',
  tlacidlo: 'Tlačítko ovládacie',
  sedatko: 'Sedátko pomalé sklápanie',
  zavesneWc: 'Závesné WC',
  radiator: 'Radiátor rebrík',
  tyc: 'Vykurovacia tyč HT2',
  zaslepka: 'Záslepka',
  revizne: 'Revízne dvierka',
  ventilator: 'Ventilátor axiálny s časov.',
  vesiaky: 'Vešiaky',
  policka: 'Polička do sprchy pod obklad',
  // obnovené riadky Excelu, ktoré import zlúčil s inými (§4.1 – cena firmy, zdroj import)
  obklad120: 'Obklad 60 × 120 cm',
  mozaika: 'Mozaika 30 × 30 (5 × 15) cm',
  kotvaUmyvadla: 'Súprava kotviaca k umývadlu',
  kotvaWc: 'Súprava kotviaca k WC',
  // nové typy s cenou „príklad“ (§4.2)
  umyvadloZavesne: 'Umývadlo závesné',
  umyvadloNabytkove: 'Umývadlo nábytkové',
  bateriaStoj: 'Batéria umývadlová stojanková',
  walkin: 'Sprchová stena walk-in',
  vanicka: 'Sprchová vanička so sifónom',
  bateriaNast: 'Sprchová batéria nástenná so sprchovou súpravou',
  kombi: 'WC kombi so sedátkom',
} as const

const P = POLOZKY_09
const S = SEKCIE_09

/** Odkiaľ je cena obnovenej položky (riadok Excelu vzoru, ktorý import zlúčil s iným). */
const zExcelu = (riadok: number) => `ROZPOCET_VZOR_opraveny.xlsx, hárok Bateria_sanita_dlažba, riadok ${riadok}`

/**
 * 11 nových položiek cenníka 09: 4 obnovené s cenou firmy z Excelu vzoru (§4.1, J-N1-8 – vlastnú prirážku im
 * naplnenie dopočíta z predaja) a 7 nových typov s cenou „príklad“ (predaj = nákup × 1,2, §4.2).
 */
export const NOVE_POLOZKY_09: readonly NovaPolozkaModulu[] = [
  {
    nazov: P.obklad120,
    mj: 'm2',
    sekcia: S.obklad,
    cena: { druh: 'firmy', nakup: '39.368', predaj: '45.5', zdrojPopis: zExcelu(8) },
    udaje: { vyrobca: 'RAKO', popis: 'svetlo béžová', rozmer: '600 x 1200', kodProduktu: 'DAKV1793' },
  },
  {
    nazov: P.mozaika,
    mj: 'm2',
    sekcia: S.obklad,
    cena: { druh: 'firmy', nakup: '116.95', predaj: '135', zdrojPopis: zExcelu(9) },
    udaje: { vyrobca: 'ALFA LUX', popis: 'biela matná', rozmer: '30x30 (5x15)', kodProduktu: 'T222817' },
  },
  {
    nazov: P.kotvaUmyvadla,
    mj: 'set',
    sekcia: S.umyvadla,
    cena: { druh: 'firmy', nakup: '10.34', predaj: '13.792', zdrojPopis: zExcelu(23) },
    udaje: { vyrobca: 'WERIT', rozmer: '135x175', kodProduktu: '1733001000000' },
  },
  {
    nazov: P.kotvaWc,
    mj: 'set',
    sekcia: S.wc,
    cena: { druh: 'firmy', nakup: '25.75', predaj: '32.6', zdrojPopis: zExcelu(52) },
    udaje: { vyrobca: 'WERIT', popis: 'do jadra', kodProduktu: '1733009010000' },
  },
  { nazov: P.umyvadloZavesne, mj: 'ks', sekcia: S.umyvadla, cena: { druh: 'priklad', nakup: '75', predaj: '90' } },
  { nazov: P.umyvadloNabytkove, mj: 'ks', sekcia: S.umyvadla, cena: { druh: 'priklad', nakup: '90', predaj: '108' } },
  { nazov: P.bateriaStoj, mj: 'ks', sekcia: S.umyvadla, cena: { druh: 'priklad', nakup: '65', predaj: '78' } },
  { nazov: P.walkin, mj: 'ks', sekcia: S.sprcha, cena: { druh: 'priklad', nakup: '290', predaj: '348' } },
  { nazov: P.vanicka, mj: 'ks', sekcia: S.sprcha, cena: { druh: 'priklad', nakup: '130', predaj: '156' } },
  { nazov: P.bateriaNast, mj: 'ks', sekcia: S.sprcha, cena: { druh: 'priklad', nakup: '95', predaj: '114' } },
  { nazov: P.kombi, mj: 'ks', sekcia: S.wc, cena: { druh: 'priklad', nakup: '150', predaj: '180' } },
]

/** Položky firmy bez ceny, ktoré definícia potrebuje – dostanú cenu „príklad“ (§4.3, K4). */
export const PRIKLADY_09: Readonly<Record<string, { nakup: Cislo; predaj: Cislo }>> = {
  [P.jolly]: { nakup: '9', predaj: '10.8' },
  [P.revizne]: { nakup: '30', predaj: '36' },
}

// ---------------------------------------------------------------------------------------------------------------
// Pomocníci
// ---------------------------------------------------------------------------------------------------------------

const M: CastSablony = { miestnosti: true }
const MAT: CastSablony = { material: true }

function volba(id: string, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

function vCena(id: string, nazov: string, katalog: Uuid | null, x: Partial<VolbaCeny> = {}): VolbaCeny {
  return { ...volba(id, nazov), katalog, rozmer: null, ...x }
}

function vRez(id: string, nazov: string, percento: string, x: Partial<VolbaZaklad> = {}): VolbaPriplatku {
  return { ...volba(id, nazov, x), percento }
}

function vs(dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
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

type DlazdicaVstup = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj' | 'sekcia' | 'mnozstvo' | 'nazovRiadku'> & Partial<Dlazdica>

function dlazdica(x: DlazdicaVstup): Dlazdica {
  return {
    nazovHlavnej: x.nazov,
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

/** Rezerva na prerez dlažby a obkladu: 5 · 10 (predvolená, rovné kladenie) · 15 % · vlastná (§4.5). */
const REZERVA_09: Parameter = {
  typ: 'rezerva',
  id: 'rezerva',
  nazov: 'Rezerva na prerez',
  podmienka: null,
  predvolena: 'r10',
  vlastna: { text: 'vlastná' },
  volby: [
    vRez('r5', '5 %', '5', { kratko: '5 %' }),
    vRez('r10', '10 % · rovné kladenie', '10', { kratko: '10 %', neutralna: true }),
    vRez('r15', '15 % · diagonálne alebo členité', '15', { kratko: '15 %' }),
  ],
}

// ---------------------------------------------------------------------------------------------------------------
// Definícia
// ---------------------------------------------------------------------------------------------------------------

/** Definícia 09 s odkazmi na cenník a sekciami položiek podľa `k`. */
export function definiciaSanita(k: OdkazyNaplnenia): DefiniciaKonfiguratora {
  const cena = (nazov: string): Cena => {
    const id = k.kat(nazov)
    return id === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog: id }
  }
  /** Sekcia dlaždice = sekcia jej hlavnej položky cenníka, inak záloha. */
  const sekcia = (nazov: string, zaloha: string): string => {
    const s = k.sekcia(nazov)?.trim() ?? ''
    return (s === '' ? zaloha : s).slice(0, 200)
  }
  /** Cena hlavnej súčasti veci podľa voľby typu (voľby bez položky – cenu nesie mapa, vzor radiátora 03). */
  const podlaTypu = (parameter: string, volby: Record<string, string>): Cena => {
    const mapa: Record<string, Uuid> = {}
    for (const [v, nazov] of Object.entries(volby)) {
      const id = k.kat(nazov)
      if (id !== null) mapa[v] = id
    }
    return { druh: 'podlaParametra', parameter, volby: mapa, pravidlo: null, inak: null }
  }

  /** Súčasť veci: riadok s položkou cenníka (názov riadku = názov položky + miestnosti), 1 na kus. */
  function riadok(id: string, nazov: string, polozka: string | null, x: Partial<Sucast> = {}): Sucast {
    return {
      id,
      nazov,
      nazovRiadku: [MAT, M],
      mj: null,
      sekcia: null,
      cena: polozka === null ? { druh: 'ziadna' } : cena(polozka),
      mnozstvo: { druh: 'hlavne' },
      zapnuta: true,
      upravitelna: false,
      ...x,
    }
  }

  type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'sekcia' | 'sucasti'> & Partial<Dlazdica> & { kde: MiestoKusu[] }

  /** Vec po miestnostiach: bez hlavného riadku (všetky riadky sú súčasti s prepínačom), MJ ks. */
  function vec({ kde, ...x }: VstupVeci): Dlazdica {
    return dlazdica({ mj: 'ks', nazovHlavnej: 'Výrobok', mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: kde }, nazovRiadku: [x.nazov], bezHlavnehoRiadku: true, ...x })
  }

  /** Vec s jedným riadkom (ventilátor, vešiak …): hlavná súčasť = položka cenníka. */
  function jednoducha(id: string, nazov: string, ikona: string, polozka: string, zaloha: string, x: Partial<Dlazdica> = {}): Dlazdica {
    return vec({ id, nazov, ikona, sekcia: sekcia(polozka, zaloha), kde: [{ znacka: 'kupelna' }], sucasti: [riadok(id, nazov, polozka, { hlavna: true })], ...x })
  }

  // --- 1) Dlažba a obklad – karty výrobkov nad plochami práce 01 (J-N1-1, J-N1-2) -------------------------------
  // karty bez krátkeho názvu – pás a oznam povedia celé meno („Dlažba 60 × 60 na tie isté plochy“, §2.1)
  const vyrobok = (nazov: string, predvolena: string, vlastna: string, volby: VolbaCeny[]): Parameter => ({
    typ: 'cena',
    id: 'vyrobok',
    nazov,
    podmienka: null,
    predvolena,
    pravidlo: null,
    ukazCenu: false,
    // „+ Iná dlažba“ – názov, m² v balení a cena za m² (vlastný variant materiálu pri kartách)
    vlastna: { druh: 'material', text: vlastna, znacky: [] },
    volby,
  })

  const dlazba = dlazdica({
    id: 'dlazba',
    nazov: 'Dlažba',
    ikona: 'dlazba',
    mj: 'm²',
    sekcia: sekcia(P.dlazba, S.obklad),
    znacky: [ZNACKA_OBKLAD],
    mnozstvo: { druh: 'plochyPrace', modul: KOD_MODULU_01, dlazdica: 'dlazba', ak: null },
    parametre: [vyrobok('Dlažba', 'dlazba60', 'Iná dlažba', [vCena('dlazba60', 'Dlažba 60 × 60', k.kat(P.dlazba), { balenie: '1.08' })]), REZERVA_09],
    nazovRiadku: [MAT, M],
    opakovanie: { pridatText: 'ďalšiu dlažbu' },
    kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridaná dlažba' },
    // všetky formáty pokládky 01 → Dlažba 60 × 60 (jediná karta firmy)
    prepojenie: {
      modul: KOD_MODULU_01,
      dlazdica: 'dlazba',
      podla: 'format',
      parameter: 'vyrobok',
      volby: {},
      inak: 'dlazba60',
      veta: 'V Stavbe – práca sa kladie dlažba',
      tlacidlo: '{volby} na tie isté plochy',
      frazy: ['dlazba podla stavby', 'dlazba a obklad podla stavby'],
    },
  })

  const obklad = dlazdica({
    id: 'obklad',
    nazov: 'Obklad',
    ikona: 'obklad',
    mj: 'm²',
    sekcia: sekcia(P.obklad120, S.obklad),
    znacky: [ZNACKA_OBKLAD],
    mnozstvo: { druh: 'plochyPrace', modul: KOD_MODULU_01, dlazdica: 'obklad', ak: null },
    parametre: [
      vyrobok('Obklad', 'obklad120', 'Iný obklad', [
        vCena('obklad120', 'Obklad 60 × 120', k.kat(P.obklad120), { balenie: '1.44' }),
        vCena('mozaika', 'Mozaika 30 × 30', k.kat(P.mozaika), { balenie: '1' }),
      ]),
      REZERVA_09,
    ],
    nazovRiadku: [MAT, M],
    opakovanie: { pridatText: 'ďalší obklad' },
    kartyVolieb: { parameter: 'vyrobok', nadpis: 'Pridaný obklad' },
    // mozaika v 01 → Mozaika, ostatné formáty → Obklad 60 × 120
    prepojenie: {
      modul: KOD_MODULU_01,
      dlazdica: 'obklad',
      podla: 'format',
      parameter: 'vyrobok',
      volby: { moz: 'mozaika' },
      inak: 'obklad120',
      veta: 'V Stavbe – práca sa obkladá',
      tlacidlo: '{volby} na tie isté plochy',
      frazy: ['obklad podla stavby'],
    },
  })

  // --- 2) Škáry a lišty – z m² a miestností dlažby a obkladu (J-N1-3) ---------------------------------------------
  const skarovacia = dlazdica({
    id: 'skarovacia',
    nazov: 'Škárovacia hmota',
    ikona: 'skarovanie',
    mj: 'ks',
    sekcia: sekcia(P.skarovacia, S.obklad),
    mnozstvo: { druh: 'vypinac' },
    bezHlavnehoRiadku: true,
    nazovRiadku: ['Škárovacia hmota'],
    sucasti: [
      {
        id: 'hmota',
        nazov: 'Škárovacia hmota',
        nazovRiadku: [MAT],
        mj: null,
        sekcia: null,
        cena: cena(P.skarovacia),
        // 1 balenie na 15 m² dlažby a obkladu (Excel: 2 ks na 26,40 m² – §4.5, predpoklad), Admin ho zmení v Správe
        mnozstvo: { druh: 'kusyDlazdic', znacka: ZNACKA_OBKLAD, tvary: ['m²', 'm²', 'm²'], delitel: '15', textDelitela: 'jedno balenie vystačí na' },
        zapnuta: true,
        upravitelna: true,
        hlavna: true,
      },
    ],
  })

  const silikon = dlazdica({
    id: 'silikon',
    nazov: 'Silikón',
    ikona: 'silikon',
    mj: 'ks',
    sekcia: sekcia(P.silikon, S.obklad),
    cena: cena(P.silikon),
    nazovRiadku: [MAT],
    mnozstvo: { druh: 'odvodene', velicina: 'pocetMiestnosti', zDlazdice: 'dlazba', aj: ['obklad'], popis: 'jedna kartuša na každú miestnosť s dlažbou alebo obkladom' },
  })

  const listaL = dlazdica({
    id: 'listaL',
    nazov: 'Lišta pri dverách',
    ikona: 'lista',
    mj: 'ks',
    sekcia: sekcia(P.listaL, S.obklad),
    cena: cena(P.listaL),
    nazovRiadku: [MAT],
    mnozstvo: { druh: 'odvodene', velicina: 'dvere', zDlazdice: 'dlazba', popis: 'jedna na každé dvere miestností s dlažbou' },
  })

  const jolly = dlazdica({
    id: 'jolly',
    nazov: 'Jolly profily',
    ikona: 'jolly',
    mj: 'ks',
    sekcia: sekcia(P.jolly, S.obklad),
    cena: cena(P.jolly),
    nazovRiadku: [MAT],
    mnozstvo: { druh: 'kusy', predvolene: '2' },
    poznamky: [{ text: 'Kovový profil na vonkajšie hrany obkladu (2,5 m).' }],
  })

  const odporucanie: Odporucanie = {
    podmienka: {
      vsetky: [
        { niektora: [{ dlazdica: 'dlazba', sMiestnostou: true }, { dlazdica: 'obklad', sMiestnostou: true }] },
        { nie: { dlazdica: 'skarovacia' } },
        { nie: { dlazdica: 'silikon' } },
        { nie: { dlazdica: 'listaL' } },
      ],
    },
    text: 'K dlažbe a obkladu patrí škárovacia hmota, silikón a lišty pri dverách.',
    dlazdica: 'skarovacia',
    aj: [vs('silikon'), vs('listaL')],
    tlacidlo: 'Pridať všetky tri',
    frazy: ['skary a listy', 'skarovaciu hmotu a listy'],
  }

  // --- 3) Kúpeľňa a WC – sady predmetov (R1): typ výrobku cenou hlavnej súčasti, batéria / odtok súčasťami ---------
  const podom: PodmienkaVyskytu = { parameter: 'bat', je: ['podom'] }
  const umyvadlo = vec({
    id: 'umyvadlo',
    nazov: 'Umývadlo',
    ikona: 'umyvadlo',
    sekcia: sekcia(P.umyvadloDoska, S.umyvadla),
    kde: [{ znacka: 'kupelna' }, { znacka: ZNACKA_WC }],
    opakovanie: { pridatText: 'ďalšie umývadlo s iným nastavením' },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Umývadlo',
        podmienka: null,
        predvolena: 'doska',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iné umývadlo', znacky: [] },
        volby: [vCena('doska', 'Na dosku', null, { kratko: 'na dosku' }), vCena('zavesne', 'Závesné', null, { kratko: 'závesné' }), vCena('nabytkove', 'Nábytkové', null, { kratko: 'nábytkové' })],
      },
      {
        typ: 'info',
        id: 'bat',
        nazov: 'Batéria',
        podmienka: null,
        predvolena: 'stoj',
        // id volieb ako 03 (prepojenie na tie isté id – §2.2)
        volby: [volba('stoj', 'Stojanková', { kratko: 'stojanková batéria' }), volba('podom', 'Podomietková', { kratko: 'podomietková batéria' }), volba('bez', 'Bez batérie', { kratko: 'bez batérie' })],
      },
    ],
    sucasti: [
      riadok('umyvadlo', 'Umývadlo', null, { hlavna: true, cena: podlaTypu('typ', { doska: P.umyvadloDoska, zavesne: P.umyvadloZavesne, nabytkove: P.umyvadloNabytkove }) }),
      riadok('pileta', 'Pileta', P.pileta),
      riadok('sifon', 'Polsifón', P.sifon),
      riadok('batStoj', 'Batéria stojanková', P.bateriaStoj, { podmienka: { parameter: 'bat', je: ['stoj'] } }),
      riadok('batPodom', 'Batéria podomietková', P.bateriaPodom, { podmienka: podom }),
      riadok('modul', 'Modul do steny', P.modulUmyvadla, { podmienka: podom }),
      riadok('kotva', 'Kotviaca súprava', P.kotvaUmyvadla, { podmienka: podom }),
    ],
    prepojenie: {
      modul: KOD_MODULU_03,
      dlazdica: 'umyvadlo',
      podla: 'bat',
      parameter: 'bat',
      volby: { stoj: 'stoj', podom: 'podom', bez: 'bez' },
      inak: 'stoj',
      veta: 'V Zdravotechnike sa montuje umývadlo',
      tlacidlo: 'Pridať to isté',
      frazy: ['predmety podla zdravotechniky'],
    },
    poznamky: [{ ak: podom, text: 'K podomietkovej batérii patrí modul do steny a kotviaca súprava.' }],
  })

  const zlab: PodmienkaVyskytu = { parameter: 'odtok', je: ['zlab'] }
  const set: PodmienkaVyskytu = { parameter: 'bat', je: ['set'] }
  const sprcha = vec({
    id: 'sprcha',
    nazov: 'Sprchový kút',
    ikona: 'sprcha',
    sekcia: sekcia(P.dvere, S.sprcha),
    kde: [{ znacka: 'kupelna' }],
    opakovanie: { pridatText: 'ďalší sprchový kút s iným nastavením' },
    parametre: [
      {
        typ: 'cena',
        id: 'zastena',
        nazov: 'Zástena',
        podmienka: null,
        predvolena: 'posuvne',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iná zástena', znacky: [] },
        volby: [vCena('posuvne', 'Posuvné dvere', null, { kratko: 'posuvné dvere' }), vCena('walkin', 'Walk-in stena', null, { kratko: 'walk-in stena' })],
      },
      { typ: 'info', id: 'odtok', nazov: 'Odtok', podmienka: null, predvolena: 'zlab', volby: [volba('zlab', 'Podlahový žľab', { kratko: 'žľab' }), volba('vanicka', 'Sprchová vanička', { kratko: 'vanička' })] },
      { typ: 'info', id: 'bat', nazov: 'Batéria', podmienka: null, predvolena: 'set', volby: [volba('set', 'Podomietkový set', { kratko: 'podomietkový set' }), volba('nastenna', 'Nástenná batéria', { kratko: 'nástenná batéria' })] },
    ],
    sucasti: [
      riadok('zastena', 'Zástena', null, { hlavna: true, cena: podlaTypu('zastena', { posuvne: P.dvere, walkin: P.walkin }) }),
      // cena v cenníku je kópia ceny dverí (E7) – vypnutá v „Ešte sa hodí“, kým ju Admin nepotvrdí (§8 bod 2)
      riadok('prah', 'Prahová lišta', P.prah, { podmienka: zlab, zapnuta: false }),
      riadok('zlab', 'Podlahový žľab', P.zlab, { podmienka: zlab }),
      riadok('rost', 'Rošt', P.rost, { podmienka: zlab }),
      riadok('vanicka', 'Sprchová vanička', P.vanicka, { podmienka: { parameter: 'odtok', je: ['vanicka'] } }),
      riadok('set', 'Sprchový set', P.set, { podmienka: set }),
      riadok('hlavica', 'Sprchová hlavica', P.hlavica, { podmienka: set }),
      riadok('batNast', 'Nástenná batéria', P.bateriaNast, { podmienka: { parameter: 'bat', je: ['nastenna'] } }),
    ],
    prepojenie: { modul: KOD_MODULU_03, dlazdica: 'sprcha', volby: {}, inak: null, veta: 'V Zdravotechnike sa montuje sprchový kút', tlacidlo: 'Pridať to isté' },
  })

  const vana = vec({
    id: 'vana',
    nazov: 'Vaňa',
    ikona: 'vana',
    sekcia: sekcia(P.vana, S.vana),
    kde: [{ znacka: 'kupelna' }],
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Vaňa',
        podmienka: null,
        predvolena: 'akryl',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iná vaňa', znacky: [] },
        volby: [vCena('akryl', 'Akrylátová 130 × 70', null, { kratko: 'akrylátová', neutralna: true })],
      },
    ],
    sucasti: [
      riadok('vana', 'Vaňa', null, { hlavna: true, cena: podlaTypu('typ', { akryl: P.vana }) }),
      riadok('podstavec', 'Podstavec', P.podstavec),
      riadok('sifon', 'Sifón', P.sifonVane),
      riadok('paska', 'Páska', P.paska),
      riadok('bateria', 'Vaňová batéria', P.bateriaVane),
    ],
    prepojenie: { modul: KOD_MODULU_03, dlazdica: 'vana', volby: {}, inak: null, veta: 'V Zdravotechnike sa montuje vaňa', tlacidlo: 'Pridať to isté' },
  })

  const nieKombi: PodmienkaVyskytu = { nie: { parameter: 'typ', je: ['kombi'] } }
  const wc = vec({
    id: 'wc',
    nazov: 'WC',
    ikona: 'wc',
    sekcia: sekcia(P.zavesneWc, S.wc),
    // prvý kus na WC, inak do kúpeľne, inak „Inde“ (ako 03)
    kde: [{ znacka: ZNACKA_WC }, { znacka: 'kupelna' }],
    opakovanie: { pridatText: 'ďalšie WC s iným nastavením' },
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'WC',
        podmienka: null,
        predvolena: 'zavesne',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iné WC', znacky: [] },
        volby: [vCena('zavesne', 'Závesné', null, { kratko: 'závesné' }), vCena('kombi', 'Kombi', null, { kratko: 'kombi' })],
      },
    ],
    sucasti: [
      riadok('misa', 'WC', null, { hlavna: true, cena: podlaTypu('typ', { zavesne: P.zavesneWc, kombi: P.kombi }) }),
      riadok('modul', 'Modul do steny', P.modulWc, { podmienka: nieKombi }),
      riadok('kotva', 'Kotviaca súprava', P.kotvaWc, { podmienka: nieKombi }),
      riadok('izolacia', 'Zvuková izolácia', P.izolacia, { podmienka: nieKombi }),
      riadok('tlacidlo', 'Splachovacie tlačidlo', P.tlacidlo, { podmienka: nieKombi }),
      riadok('sedatko', 'Sedátko', P.sedatko, { podmienka: nieKombi }),
    ],
    prepojenie: { modul: KOD_MODULU_03, dlazdica: 'wc', volby: {}, inak: null, parametre: { typ: 'zavesne' }, veta: 'V Zdravotechnike sa montuje WC závesné', tlacidlo: 'Pridať to isté' },
  })

  // --- 4) Radiátor a doplnky --------------------------------------------------------------------------------------
  const radiator = vec({
    id: 'radiator',
    nazov: 'Rebríkový radiátor',
    ikona: 'rebrik',
    sekcia: sekcia(P.radiator, S.radiator),
    kde: [{ znacka: 'kupelna' }],
    parametre: [
      {
        typ: 'cena',
        id: 'typ',
        nazov: 'Radiátor',
        podmienka: null,
        predvolena: 'rebrik',
        pravidlo: null,
        ukazCenu: true,
        vlastna: { druh: 'nazovCena', text: 'iný radiátor', znacky: [] },
        volby: [vCena('rebrik', 'Rebríkový 600 × 790', null, { kratko: '600 × 790', neutralna: true })],
      },
      { typ: 'prepinac', id: 'tyc', nazov: 'S elektrickou tyčou', podmienka: null, kratko: 's elektrickou tyčou' },
    ],
    sucasti: [
      riadok('radiator', 'Radiátor', null, { hlavna: true, cena: podlaTypu('typ', { rebrik: P.radiator }) }),
      riadok('tyc', 'Vykurovacia tyč', P.tyc, { podmienka: { parameter: 'tyc', zapnuty: true } }),
      riadok('zaslepka', 'Záslepka', P.zaslepka),
    ],
    // elektrický rebríkový radiátor v 03 → radiátor s tyčou
    prepojenie: { modul: KOD_MODULU_03, dlazdica: 'rebrik', volby: {}, inak: null, parametre: { tyc: true }, veta: 'V Zdravotechnike je elektrický rebríkový radiátor', tlacidlo: 'Pridať to isté' },
  })
  const ventilator = jednoducha('ventilator', 'Ventilátor', 'ventilator', P.ventilator, S.radiator)
  const vesiak = jednoducha('vesiak', 'Vešiak', 'vesiak', P.vesiaky, S.doplnky, {
    prepojenie: { modul: KOD_MODULU_01, dlazdica: 'vesiak', volby: {}, inak: null, veta: 'V Stavbe – práca sa osádzajú vešiaky', tlacidlo: 'Pridať to isté' },
  })
  const policka = jednoducha('policka', 'Polička do sprchy', 'policka', P.policka, S.doplnky, {
    prepojenie: { modul: KOD_MODULU_01, dlazdica: 'policka', volby: {}, inak: null, veta: 'V Stavbe – práca sa osádza polička pod obklad', tlacidlo: 'Pridať to isté' },
  })
  const revizne = jednoducha('revizne', 'Revízne dvierka', 'revizne', P.revizne, S.radiator)

  const krok = (x: Omit<Krok, 'sekcia' | 'detaily' | 'odporucania'> & Partial<Krok>, zaloha: string): Krok => ({
    sekcia: (najcastejsia(x.dlazdice.map((dl) => dl.sekcia).filter((s): s is string => s !== null)) ?? zaloha).slice(0, 200),
    detaily: null,
    odporucania: [],
    ...x,
  })

  return {
    format: 1,
    modulKod: KOD_MODULU_09,
    texty: { vsetkyMiestnosti: 'celý byt', vlastneMnozstvo: 'vlastné množstvo', bezMiestnosti: 'bez miestnosti', vlastnaPraca: 'Vlastná položka', inde: 'Inde' },
    kroky: [
      krok({ id: 'obklad', nazov: 'Dlažba a obklad', otazka: 'Aká dlažba a obklad sa kúpia?', dlazdice: [dlazba, obklad], vlastnaPraca: false }, S.obklad),
      krok({ id: 'doplnky', nazov: 'Škáry a lišty', otazka: 'Čo ešte treba k dlažbe a obkladu?', dlazdice: [skarovacia, silikon, listaL, jolly], odporucania: [odporucanie], vlastnaPraca: true }, S.obklad),
      krok({ id: 'kupelna', nazov: 'Kúpeľňa a WC', otazka: 'Čo sa namontuje do kúpeľne a na WC?', dlazdice: [umyvadlo, sprcha, vana, wc], vlastnaPraca: true }, S.umyvadla),
      krok({ id: 'radiator', nazov: 'Radiátor a doplnky', otazka: 'Čo ešte patrí do kúpeľne?', dlazdice: [radiator, ventilator, vesiak, policka, revizne], vlastnaPraca: true }, S.radiator),
    ],
    rychleStarty: RYCHLE_STARTY_09,
    prepisPodlaPolozky: true,
    predajZCennika: true,
    rozpocetPoSekciach: true,
    udajeDoRiadku: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchle štarty (§2.2) – dlažba a obklad na plochy 01 podľa prepojenia, predmety na predvolené miesta (03: „Inde“)
// ---------------------------------------------------------------------------------------------------------------

const S_PLOCHOU: PodmienkaStavu = { niektora: [{ dlazdica: 'dlazba' }, { dlazdica: 'obklad' }] }
const PREPOJ = { podlaPrepojenia: true } as const

/** Dlažba a obklad podľa Stavby – práca a k nim škáry a lišty (iba keď sa niečo kladie). */
const OBKLADY: VyskytStartu[] = [
  vs('dlazba', PREPOJ),
  vs('obklad', PREPOJ),
  vs('skarovacia', { ak: S_PLOCHOU }),
  vs('silikon', { ak: S_PLOCHOU }),
  vs('listaL', { ak: { dlazdica: 'dlazba' } }),
]

export const RYCHLE_STARTY_09: RychlyStart[] = [
  {
    id: 'sprcha',
    nazov: 'Kúpeľňa so sprchou',
    ikona: 'sprcha',
    vyskyty: [...OBKLADY, vs('umyvadlo'), vs('sprcha'), vs('wc'), vs('radiator'), vs('ventilator')],
    frazy: ['kupelna so sprchou', 'kupelnu so sprchou'],
  },
  {
    id: 'vana',
    nazov: 'Kúpeľňa s vaňou',
    ikona: 'vana',
    vyskyty: [...OBKLADY, vs('umyvadlo'), vs('vana'), vs('wc'), vs('radiator'), vs('ventilator')],
    frazy: ['kupelna s vanou', 'kupelnu s vanou'],
  },
  {
    id: 'zdravotechnika',
    nazov: 'Ako zdravotechnika',
    ikona: 'prepoj',
    vyskyty: [vs('umyvadlo', PREPOJ), vs('sprcha', PREPOJ), vs('vana', PREPOJ), vs('wc', PREPOJ), vs('radiator', PREPOJ)],
    bezMiesta: 'V Zdravotechnike zatiaľ nie je nič, k čomu by patril predmet.',
    frazy: ['ako zdravotechnika', 'podla zdravotechniky'],
  },
]
