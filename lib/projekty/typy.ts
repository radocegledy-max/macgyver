/**
 * Dátové typy a Zod schémy pre Archív rozsiahlych projektov a rozpočtárskeho agenta Milana.
 *
 * Rozsiahly projekt reprezentuje viacpodlažnú stavbu alebo komplexný areál (napr. Heksov roh, Poliklinika Lučenec),
 * ktorý má vlastnú štruktúru podlaží, kompletný katalóg miestností s rozlíšením projektovej a modelovej výmery,
 * evidované podklady (DXF, IFC, SVG, PDF, 3D model s SHA-256), technický audit neistôt a kompletný položkový rozpočet
 * s jasným označením zdroja každej ceny: Cenník MacGyver / Ponuka subdodávateľa / Orientačný trhový odhad.
 */
import { z } from '@/lib/zod'

export const TYPY_STAVBY = [
  'klinika_administrativa',
  'poliklinika_zdravotnictvo',
  'bytovy_dom',
  'komercna_budova',
  'priemysel_sklad',
  'ine',
] as const
export type TypStavby = (typeof TYPY_STAVBY)[number]

export const NAZVY_TYPOV_STAVBY: Readonly<Record<TypStavby, string>> = {
  klinika_administrativa: 'Klinika a administratíva',
  poliklinika_zdravotnictvo: 'Poliklinika a zdravotníctvo',
  bytovy_dom: 'Bytový dom',
  komercna_budova: 'Komerčná budova',
  priemysel_sklad: 'Priemysel a sklad',
  ine: 'Iná komplexná stavba',
}

export const STAVY_PROJEKTU = [
  'analyza_podkladov',
  'nacenovanie',
  'v_realizacii',
  'zrealizovane',
  'archiv',
] as const
export type StavProjektu = (typeof STAVY_PROJEKTU)[number]

export const NAZVY_STAVOV_PROJEKTU: Readonly<Record<StavProjektu, string>> = {
  analyza_podkladov: 'Analýza podkladov',
  nacenovanie: 'Naceňovanie',
  v_realizacii: 'V realizácii',
  zrealizovane: 'Zrealizované',
  archiv: 'Archív',
}

/** Tri jasne odlíšené zdroje jednotkových cien v rozpočte veľkých stavieb (voľba A3). */
export const ZDROJE_CENY_PROJEKTU = ['macgyver_cennik', 'subdodavatel', 'trhovy_odhad'] as const
export type ZdrojCenyProjektu = (typeof ZDROJE_CENY_PROJEKTU)[number]

export const NAZVY_ZDROJOV_CENY: Readonly<Record<ZdrojCenyProjektu, string>> = {
  macgyver_cennik: 'Cenník MacGyver',
  subdodavatel: 'Subdodávateľ',
  trhovy_odhad: 'Orientačný odhad',
}

/** Miera overenia výmery z podkladov projektu. */
export const ISTOTY_VYMERY = ['overena_projektom', 'odvodena_z_3d_modelu', 'odhad_podla_typu'] as const
export type IstotaVymery = (typeof ISTOTY_VYMERY)[number]

export const NAZVY_ISTOTY_VYMERY: Readonly<Record<IstotaVymery, string>> = {
  overena_projektom: 'Overené projektom',
  odvodena_z_3d_modelu: 'Odvodené z 3D modelu',
  odhad_podla_typu: 'Typový odhad z plôch',
}

/** Funkčné zaradenie miestnosti pre automatický výkaz výmer a profesií. */
export const FUNKCIE_MIESTNOSTI = [
  'ambulancia',
  'zakrokovna_rtg',
  'lekaren',
  'recepcia_foyer',
  'cakaren',
  'kancelaria',
  'hygiena_wc',
  'zazemie_kuchynka',
  'chodba_schodisko',
  'vytah_sachta',
  'pivnica_technicka',
  'ostatne',
] as const
export type FunkciaMiestnosti = (typeof FUNKCIE_MIESTNOSTI)[number]

export const NAZVY_FUNKCII_MIESTNOSTI: Readonly<Record<FunkciaMiestnosti, string>> = {
  ambulancia: 'Ambulancia / ordinácia',
  zakrokovna_rtg: 'Zákrokovňa / RTG / diagnostika',
  lekaren: 'Lekáreň a výdaj',
  recepcia_foyer: 'Recepcia a foyer',
  cakaren: 'Čakáreň',
  kancelaria: 'Kancelária a správa',
  hygiena_wc: 'Hygiena a WC',
  zazemie_kuchynka: 'Zázemie personálu / šatňa',
  chodba_schodisko: 'Chodba a schodisko',
  vytah_sachta: 'Výťah a šachta',
  pivnica_technicka: 'Pivnica / technická miestnosť',
  ostatne: 'Ostatný priestor',
}

export const STANDARDY_NACENENIA = ['zakladny', 'klinika_komercny', 'nadstandard'] as const
export type StandardNacenenia = (typeof STANDARDY_NACENENIA)[number]

export const NAZVY_STANDARDOV: Readonly<Record<StandardNacenenia, string>> = {
  zakladny: 'Základný komerčný štandard',
  klinika_komercny: 'Klinický a administratívny štandard',
  nadstandard: 'Prémiový nadštandard (atyp & dizajn)',
}

export const ROZSAHY_NACENENIA = [
  'kompletna_rekonstrukcia',
  'hruba_stavba_a_profesie',
  'interier_fitout',
] as const
export type RozsahNacenenia = (typeof ROZSAHY_NACENENIA)[number]

export const NAZVY_ROZSAHOV: Readonly<Record<RozsahNacenenia, string>> = {
  kompletna_rekonstrukcia: 'Kompletná rekonštrukcia + TZB + interiér',
  hruba_stavba_a_profesie: 'Stavebná časť + TZB bez interiéru',
  interier_fitout: 'Interiérový fit-out, povrchy a vybavenie',
}

/** Podlažie budovy so výškovou úrovňou, svetlou výškou a stavom zarovnania. */
export type PodlazieProjektu = {
  id: string
  kod: string
  nazov: string
  urovenM: number
  svetlaVyskaM: number
  podhladVyskaM: number | null
  pocetMiestnosti: number
  projektovaPlochaM2: number | null
  modelovaPlochaM2: number | null
  efektivnaPlochaM2: number
  obvodM: number | null
  stavPodorysu: string
  prehliadkaUrl: string | null
}

/** Miestnosť alebo priestor budovy z katalógu projektu. */
export type MiestnostProjektu = {
  id: string
  podlazieId: string
  cislo: string | null
  nazov: string
  funkcia: FunkciaMiestnosti
  projektovaPlochaM2: number | null
  modelovaPlochaM2: number | null
  efektivnaPlochaM2: number
  obvodM: number | null
  svetlaVyskaM: number | null
  geometriaOverena: boolean
  poznamkaPresnosti: string | null
  prehliadkaId: string | null
}

/** Súhrn konštrukčných a interiérových prvkov vyťažený z 3D modelu / DXF / IFC / QA reportov. */
export type KonstrukcnySuhrnProjektu = {
  celkomObjektovModelu: number
  stenyPocet: number
  stlpyPocet: number
  stropneDoskyPocet: number
  podhladyAKlenbyPocet: number
  sdkZonyPocet: number
  klenbyPocet: number
  dverneOtvoryPocet: number
  dverneKridlaPocet: number
  oknaPocet: number
  schodiskoveRamenaPocet: number
  vytahyPocet: number
  interieroveZostavyPocet: number
  interieroveKusyPocet: number
  tapetyMotivyPocet: number
  zastavkyPrehliadkyPocet: number
}

/** Evidovaný zdrojový podklad projektu (DXF, IFC, SVG, PDF, 3D model, ponuka subdodávateľa, technická správa). */
export type PodkladProjektu = {
  id: string
  druh: 'dxf' | 'ifc' | 'pdf' | 'svg' | 'model_3d' | 'ponuka_subdodavatela' | 'technicka_sprava' | 'ine'
  nazov: string
  suborAleboCesta: string
  url: string | null
  velkostBajtov: number | null
  sha256: string | null
  rola: string
  overene: boolean
  pridaneKedy: string
}

/** Zistené technické obmedzenie alebo rozpočtové riziko z auditu podkladov. */
export type RizikoPodkladov = {
  id: string
  zavaznost: 'vysoka' | 'stredna' | 'info'
  oblast: string
  popis: string
  dopadNaRozpocet: string
}

/** Kompletná technická a priestorová štruktúra rozsiahleho projektu. */
export type StrukturaProjektu = {
  zdrojovyRepozitar: string | null
  hlavnyZdroj: string
  hlavnyZdrojSha256: string | null
  modelSha256: string | null
  podlazia: PodlazieProjektu[]
  miestnosti: MiestnostProjektu[]
  konstrukcie: KonstrukcnySuhrnProjektu
  rizika: RizikoPodkladov[]
}

/** Jedna položka rozpočtu rozsiahleho projektu. Ceny a množstvá sú kanonické desatinné reťazce (decimal.js). */
export type PolozkaRozpoctuProjektu = {
  id: string
  kod: string
  predmet: string
  popis: string
  podlazieId: string | null
  mj: string
  mnozstvo: string
  vzorecVymery: string
  istotaVymery: IstotaVymery
  nakupMj: string
  prirazka: string
  zdrojCeny: ZdrojCenyProjektu
  zdrojPopis: string
  dodavatel: string
  katalogPolozkaId: string | null
  modulKodMacGyver: string | null
  internaPoznamka: string
  zapocitana: boolean
}

/** Etapa / profesia rozpočtu rozsiahleho projektu (napr. 01 Búracie a murárske práce, 04 Silnoprúd, VZT...). */
export type EtapaRozpoctuProjektu = {
  id: string
  cislo: string
  kod: string
  nazov: string
  modulKodMacGyver: string | null
  zapnuta: boolean
  prirazkaDefault: string
  polozky: PolozkaRozpoctuProjektu[]
}

/** Celý rozpočtový dokument rozsiahleho projektu. */
export type RozpocetProjektu = {
  verzia: number
  standard: StandardNacenenia
  rozsah: RozsahNacenenia
  sadzbaDph: string
  rezervaPodiel: string
  poslednaSynchronizaciaCennika: string | null
  poznamkyPreKlienta: string[]
  terminRealizacie: string
  platobnePodmienky: string
  etapy: EtapaRozpoctuProjektu[]
}

/** Záznam v histórii konverzácie / zásahov agenta Milana nad projektom. */
export type ZaznamAgentaProjektu = {
  id: string
  kedy: string
  rezim: 'bez_ai' | 'ai'
  prikaz: string
  odpoved: string
  zmenaPredajaBezDph: string | null
}

/** Kompletný záznam rozsiahleho projektu v archíve. */
export type RozsiahlyProjekt = {
  id: string
  slug: string
  cislo: string
  nazov: string
  podtitul: string
  lokalita: string
  typStavby: TypStavby
  stav: StavProjektu
  firmaId: string | null
  firmaNazov: string | null
  repozitar: string | null
  prehliadkaUrl: string | null
  struktura: StrukturaProjektu
  podklady: PodkladProjektu[]
  rozpocet: RozpocetProjektu
  historiaAgenta: ZaznamAgentaProjektu[]
  poznamka: string
  vytvorene: string
  zmenene: string
}

/** Zhrnutie projektu pre zoznam v Archíve rozsiahlych projektov a Dashboard. */
export type PrehladRozsiahlehoProjektu = {
  id: string
  slug: string
  cislo: string
  nazov: string
  podtitul: string
  lokalita: string
  typStavby: TypStavby
  stav: StavProjektu
  firmaNazov: string | null
  repozitar: string | null
  prehliadkaUrl: string | null
  pocetPodlazi: number
  pocetMiestnosti: number
  celkovaPlochaM2: number
  pocetPodkladov: number
  pocetRizik: number
  nakladBezDph: string
  predajBezDph: string
  predajSDph: string
  predajNaM2BezDph: string
  podielCennikaMacGyverPct: number
  zmenene: string
}

// ---------------------------------------------------------------------------------------------------------------------
// Zod validačné schémy pre bezpečné ukladanie, import podkladov a API
// ---------------------------------------------------------------------------------------------------------------------

export const desatinneCisloSchema = z.string().regex(/^-?\d+(\.\d+)?$/, 'Neplatné desatinné číslo.')

export const polozkaRozpoctuProjektuSchema = z.object({
  id: z.string().min(1).max(80),
  kod: z.string().max(40),
  predmet: z.string().trim().min(1).max(300),
  popis: z.string().max(600),
  podlazieId: z.string().max(40).nullable(),
  mj: z.string().trim().min(1).max(20),
  mnozstvo: desatinneCisloSchema,
  vzorecVymery: z.string().max(400),
  istotaVymery: z.enum(ISTOTY_VYMERY),
  nakupMj: desatinneCisloSchema,
  prirazka: desatinneCisloSchema,
  zdrojCeny: z.enum(ZDROJE_CENY_PROJEKTU),
  zdrojPopis: z.string().max(300),
  dodavatel: z.string().max(160),
  katalogPolozkaId: z.string().uuid().nullable(),
  modulKodMacGyver: z.string().max(60).nullable(),
  internaPoznamka: z.string().max(500),
  zapocitana: z.boolean(),
})

export const etapaRozpoctuProjektuSchema = z.object({
  id: z.string().min(1).max(80),
  cislo: z.string().min(1).max(10),
  kod: z.string().min(1).max(60),
  nazov: z.string().trim().min(1).max(160),
  modulKodMacGyver: z.string().max(60).nullable(),
  zapnuta: z.boolean(),
  prirazkaDefault: desatinneCisloSchema,
  polozky: z.array(polozkaRozpoctuProjektuSchema).max(500),
})

export const rozpocetProjektuSchema = z.object({
  verzia: z.number().int().min(1).max(999),
  standard: z.enum(STANDARDY_NACENENIA),
  rozsah: z.enum(ROZSAHY_NACENENIA),
  sadzbaDph: desatinneCisloSchema,
  rezervaPodiel: desatinneCisloSchema,
  poslednaSynchronizaciaCennika: z.string().nullable(),
  poznamkyPreKlienta: z.array(z.string().max(500)).max(40),
  terminRealizacie: z.string().max(300),
  platobnePodmienky: z.string().max(500),
  etapy: z.array(etapaRozpoctuProjektuSchema).max(40),
})

export const novyProjektVstupSchema = z.object({
  nazov: z.string().trim().min(2, 'Zadaj názov projektu (aspoň 2 znaky).').max(140),
  podtitul: z.string().trim().max(260).optional().default(''),
  lokalita: z.string().trim().max(140).optional().default(''),
  typStavby: z.enum(TYPY_STAVBY).default('klinika_administrativa'),
  firmaId: z.string().uuid().nullable().optional().default(null),
  repozitar: z.string().trim().max(160).nullable().optional().default(null),
  prehliadkaUrl: z.string().trim().max(300).nullable().optional().default(null),
  standard: z.enum(STANDARDY_NACENENIA).default('klinika_komercny'),
  rozsah: z.enum(ROZSAHY_NACENENIA).default('kompletna_rekonstrukcia'),
  celkovaPlochaM2: z.number().min(10).max(200_000).optional(),
  pocetPodlazi: z.number().int().min(1).max(30).optional(),
  surovyPodkladText: z.string().max(250_000).optional().default(''),
  surovyPodkladNazov: z.string().max(200).optional().default(''),
})
export type NovyProjektVstup = z.infer<typeof novyProjektVstupSchema>
