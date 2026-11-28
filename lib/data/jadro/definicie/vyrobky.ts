/**
 * Spoločný vzor „výrobok do miestnosti“ konfigurátorov 06 Kamenárstvo, 08 Kovovýroba, 13 Vstavaný nábytok,
 * 15 Čalúnenie a 16 Mobiliár (docs/KONFIGURATOR-VYROBKY.md §2.2 – §2.4) – iba pomocníci definícií, bez databázy.
 *
 * Typ výrobku = **vec** (zdroj `kusyVMiestnostiach`, bez hlavného riadku – ako WC a radiátor 03): kusy po miestnostiach
 * a „Inde“, prvý kus do miestnosti podľa značky. Cenu výrobku určí jeden cenový parameter **„Ako naceniť“** (`ako`):
 * - **odhad** („Odhad podľa dĺžky“) – súčasti s príkladom ceny za bm × číslo výskytu (`hlavne.zParametra`, J-N5-3),
 * - **výrobok z cenníka firmy** – voľba so značkou `kus` (cenu nesie mapa súčasti `kus`),
 * - **„+ suma podľa výkresu“** – vlastná voľba s názvom a cenou za kus (značka `kus`, cena pod kľúčom voľby).
 *
 * Súčasť `kus` (celý výrobok, ks) platí pri voľbe so značkou `kus`, súčasti odhadu pri ostatných (`ODHAD`); neuplatnená
 * súčasť nič nevyrobí ani sa neukáže. Poradie súčastí: `kus` prvá (Správa pri „Uložiť do Správy“ berie MJ a sekciu
 * prvej súčasti s cenou podľa voľby), súčasti odhadu majú pevnú položku (mapu vlastnej voľby dostane iba `kus`).
 *
 * Pravidlo predvolených volieb (§2.4): konkrétny výrobok firmy (číslo výkresu, značka a model) nie je nikdy predvolený;
 * predvolený je odhad, ak typ ho má, inak typ firmy („HÁČIKY“, „Zrkadlo“), inak žiadna voľba (riadok „bez ceny“).
 */
import type { Cislo } from '@/lib/kalkulacia'
import type {
  CastSablony,
  Cena,
  Dlazdica,
  Id,
  Krok,
  MiestoKusu,
  ParameterCeny,
  ParameterCislo,
  ParameterText,
  PodmienkaVyskytu,
  Sucast,
  TextyDefinicie,
  Uuid,
  VolbaCeny,
  VolbaZaklad,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import type { OdkazyNaplnenia } from '../naplnenie/typy'

/** Značka voľby „celá suma za kus“ (výrobok z cenníka firmy, suma podľa výkresu). */
export const ZNACKA_KUS = 'kus'
/** Výskyt je nacenený celou sumou za kus (výrobok z cenníka alebo podľa výkresu). */
export const JE_KUS: PodmienkaVyskytu = { parameter: 'ako', znacka: ZNACKA_KUS }
/** Výskyt je nacenený odhadom (súčasti s príkladom ceny × číslo výskytu). */
export const ODHAD: PodmienkaVyskytu = { nie: JE_KUS }

export const M: CastSablony = { miestnosti: true }
export const MAT: CastSablony = { material: true }

/** Izby na spanie: izba, ktorá nie je obývačka, kuchyňa ani mokrá (šatník, komoda, posteľ → Spálňa – J-N5-2). */
export const IZBY_SPALNE: MiestoKusu = { znacka: 'izba', okrem: ['obyvacka', 'kuchyna', 'mokra'] }

/** Texty definícií výrobkov (ako 03). */
export const TEXTY_VYROBKOV: TextyDefinicie = {
  vsetkyMiestnosti: 'celý byt',
  vlastneMnozstvo: 'vlastné množstvo',
  bezMiestnosti: 'bez miestnosti',
  vlastnaPraca: 'Vlastná položka',
  inde: 'Inde',
}

export function volba(id: Id, nazov: string, x: Partial<VolbaZaklad> = {}): VolbaZaklad {
  return { id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], ...x }
}

/** Voľba „Odhad podľa dĺžky“ (neutrálna – v krátkom popise výskytu sa neukáže). */
export function vOdhad(nazov = 'Odhad podľa dĺžky'): VolbaCeny {
  return { ...volba('odhad', nazov, { neutralna: true }), katalog: null, rozmer: null }
}

/** Voľba výrobku z cenníka firmy (celá suma za kus) – cenu nesie mapa súčasti `kus`. */
export function vKus(id: Id, nazov: string): VolbaCeny {
  return { ...volba(id, nazov, { znacky: [ZNACKA_KUS] }), katalog: null, rozmer: null }
}

/** Voľba výrobku bez značky (mobiliár – jediná súčasť `kus` bez podmienky). */
export function vVyrobok(id: Id, nazov: string): VolbaCeny {
  return { ...volba(id, nazov), katalog: null, rozmer: null }
}

/**
 * Cenový parameter „Ako naceniť“: odhad (ak je), výrobky firmy, „+ suma podľa výkresu“ (`vzor` = vzor v poli názvu,
 * J-N5-8); pri čipe cena celého výrobku (J-N5-7).
 */
export function ako(volby: VolbaCeny[], predvolena: Id | null, vzor: string): ParameterCeny {
  return {
    typ: 'cena',
    id: 'ako',
    nazov: 'Ako naceniť',
    podmienka: null,
    predvolena,
    // bez predvolenej voľby nič nezvolené (nie prvá voľba) – riadok „bez ceny“, kým rozpočtár nevyberie (§2.4)
    ...(predvolena === null ? { bezPredvolenej: true as const } : {}),
    pravidlo: null,
    ukazCenu: true,
    cenaPriCipe: 'kus',
    vlastna: { druh: 'nazovCena', text: 'suma podľa výkresu', znacky: [ZNACKA_KUS], placeholder: vzor },
    volby,
  }
}

/** Parameter „Výrobok“ kúpeného nábytku (16): výrobky firmy ako čipy s cenou, „+ iný …“ (názov a cena); nič nezvolené. */
export function vyrobok(volby: VolbaCeny[], text: string, vzor: string): ParameterCeny {
  return {
    typ: 'cena',
    id: 'vyrobok',
    nazov: 'Výrobok',
    podmienka: null,
    predvolena: null,
    bezPredvolenej: true,
    pravidlo: null,
    ukazCenu: true,
    vlastna: { druh: 'nazovCena', text, znacky: [], placeholder: vzor },
    volby,
  }
}

export const cenaKat = (katalog: Uuid | null): Cena => (katalog === null ? { druh: 'ziadna' } : { druh: 'katalog', katalog })

/** Mapa voľba → položka bez chýbajúcich položiek (voľba bez položky = riadok bez ceny). */
export function bezNull(mapa: Readonly<Record<Id, Uuid | null>>): Record<Id, Uuid> {
  return Object.fromEntries(Object.entries(mapa).filter((x): x is [Id, Uuid] => x[1] !== null))
}

/**
 * Súčasť „celý výrobok“ (ks) – výrobok z cenníka podľa voľby parametra `parameter` alebo suma podľa výkresu;
 * `podmienka` = iba pri voľbe so značkou `kus` (typ s odhadom), null = vždy (typ bez odhadu).
 */
export function kus(
  nazov: string,
  sekcia: string,
  mapa: Readonly<Record<Id, Uuid | null>>,
  podmienka: PodmienkaVyskytu | null,
  x: Partial<Sucast> = {},
  parameter: Id = 'ako',
): Sucast {
  return {
    id: 'kus',
    nazov,
    nazovRiadku: [MAT, M],
    mj: null,
    sekcia,
    cena: { druh: 'podlaParametra', parameter, volby: bezNull(mapa), pravidlo: null, inak: null },
    mnozstvo: { druh: 'hlavne' },
    zapnuta: true,
    upravitelna: false,
    ...(podmienka === null ? {} : { podmienka }),
    ...x,
  }
}

/** Súčasť odhadu – príklad ceny za MJ × číslo výskytu `parameter` (J-N5-3), iba pri odhade. */
export function zDlzky(id: Id, nazov: string, sekcia: string, katalog: Uuid | null, x: Partial<Sucast> = {}, parameter: Id = 'dlzka'): Sucast {
  return {
    id,
    nazov,
    nazovRiadku: [MAT, M],
    mj: 'bm',
    sekcia,
    cena: cenaKat(katalog),
    mnozstvo: { druh: 'hlavne', zParametra: parameter },
    zapnuta: true,
    upravitelna: false,
    podmienka: ODHAD,
    ...x,
  }
}

/** Súčasť odhadu na kus (výrez) – jeden na kus výrobku, iba pri odhade. */
export function naKus(id: Id, nazov: string, sekcia: string, katalog: Uuid | null, x: Partial<Sucast> = {}): Sucast {
  return { id, nazov, nazovRiadku: [MAT, M], mj: 'ks', sekcia, cena: cenaKat(katalog), mnozstvo: { druh: 'hlavne' }, zapnuta: true, upravitelna: false, podmienka: ODHAD, ...x }
}

/** Číslo výskytu (dĺžka v m) – viditeľné iba pri odhade. */
export function dlzka(nazov: string, predvolene: Cislo, popis: string, x: Partial<ParameterCislo> = {}): ParameterCislo {
  return { typ: 'cislo', id: 'dlzka', nazov, jednotka: 'm', predvolene, popis, podmienka: ODHAD, ...x }
}

/** Materiál / dekor do „Materiál / popis“ v ponuke (J-N5-1); v krátkom popise výskytu sa neukáže. */
export function popis(nazov: string, placeholder: string): ParameterText {
  return { typ: 'text', id: 'popis', nazov, placeholder, podmienka: null, udaj: { pole: 'popis' } }
}

export type VstupVeci = Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'parametre' | 'sucasti'> & {
  /** miesto prvého kusu (kritériá v poradí; žiadne nesedí = „Inde“) */
  miesto: MiestoKusu[]
  /** „ďalšiu kuchynskú linku“ – text za „+ Pridať “ */
  opakovanie: string
} & Omit<Partial<Dlazdica>, 'opakovanie' | 'mnozstvo'>

/** Vec: kusy po miestnostiach, bez hlavného riadku (všetky riadky sú súčasti), MJ ks, „+ Pridať ďalšiu …“. */
export function vec(x: VstupVeci): Dlazdica {
  const { miesto, opakovanie, ...zvysok } = x
  return {
    mj: 'ks',
    sekcia: null,
    nazovHlavnej: 'Výrobok',
    mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: miesto },
    cena: { druh: 'ziadna' },
    bezHlavnehoRiadku: true,
    nazovRiadku: [x.nazov],
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...zvysok,
    opakovanie: { pridatText: opakovanie },
  }
}

/** Dlaždica s hlavným riadkom = jedna položka cenníka (montáž, doprava) – názov riadku = názov položky. */
export function polozkova(id: Id, nazov: string, ikona: string, polozka: string, katalog: Uuid | null, mj: string, mnozstvo: Dlazdica['mnozstvo'], x: Partial<Dlazdica> = {}): Dlazdica {
  return {
    id,
    nazov,
    ikona,
    mj,
    sekcia: null,
    nazovHlavnej: nazov,
    mnozstvo,
    cena: cenaKat(katalog),
    parametre: [],
    sucasti: [],
    nazovRiadku: [polozka],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
    ...x,
  }
}

export function krok(x: Pick<Krok, 'id' | 'nazov' | 'otazka' | 'sekcia' | 'dlazdice'> & Partial<Krok>): Krok {
  return { detaily: null, odporucania: [], vlastnaPraca: false, ...x }
}

export function vs(dlazdica: Id, x: Partial<VyskytStartu> = {}): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x }
}

/** Dĺžka z dlhšej strany miestnosti výskytu (štart „podľa dĺžky kuchyne“ – J-N5-4). */
export const Z_MIESTNOSTI = { z: 'dlhsiaStranaMiestnosti' } as const

/** Sekcia riadkov modulu: sekcia prvej položky firmy, ktorú cenník má (z databázy), inak `zaloha`; najviac 200 znakov. */
export function sekciaModulu(k: Pick<OdkazyNaplnenia, 'sekcia'>, nazvy: readonly string[], zaloha: string): string {
  for (const n of nazvy) {
    const s = k.sekcia(n)?.trim() ?? ''
    if (s !== '') return s.slice(0, 200)
  }
  return zaloha
}
