/**
 * Typy verejného API lib/data (prehľad zákaziek, verzie). Čísla sú desatinné reťazce s bodkou, časy ISO 8601.
 */
import type { StavVerzie, StavZakazky } from '@/lib/db/typy'
import type { ViesJson } from '@/lib/vies/typy'

/** Súčty zákazky z enginu (zaokrúhlené na centy). */
export type SumyZakazky = {
  naklad: string
  bezDph: string
  dph: string
  sDph: string
  /** firma verzie je platiteľ DPH (kolo k10); false = jedna suma „Spolu“ (= `bezDph`) */
  platitelDph: boolean
  zisk: string
  /** počet zapnutých modulov */
  pocetModulov: number
  pocetSUpozornenim: number
}

/** Karta zákazky v Prehľade zákaziek. */
export type PrehladZakazky = {
  id: string
  /** číslo zákazky „RRRR-NNN“ (rok založenia a poradie v roku) */
  cislo: string
  nazov: string
  stav: StavZakazky
  /**
   * Osobné údaje klienta (iba pre obrazovky zákaziek, nikdy pre AI); null = nevyplnené. IČO, DIČ, IČ DPH a `vies`
   * (overenie IČ DPH) iba pri firemnom odberateľovi.
   */
  klient: {
    meno: string | null
    adresa: string | null
    email: string | null
    telefon: string | null
    ico: string | null
    dic: string | null
    icDph: string | null
    vies: ViesJson | null
  }
  /** firma, ktorá ponuku vystavuje (názov „Firma bez názvu“, keď je prázdny) */
  firma: { id: string; nazov: string }
  /** posledná verzia zákazky (tá sa otvorí po aktivovaní) */
  verzia: { id: string; cislo: number; stav: StavVerzie; uzamknuta: boolean } | null
  pocetVerzii: number
  sumy: SumyZakazky | null
  /** posledná zmena zákazky alebo jej rozpočtu (AuditLog) */
  zmenene: { kedy: string; kto: string | null }
  /** kedy bola zákazka archivovaná (ISO); null = je v prehľade */
  archivovana: string | null
  verziaRiadku: number
  /** AI asistent pre zákazku (vypínač v úprave zákazky, iba Admin) */
  aiPovolene: boolean
}

/** Verzia v zozname verzií zákazky. */
export type PrehladVerzie = {
  id: string
  cislo: number
  stav: StavVerzie
  uzamknuta: { kedy: string; kto: string | null } | null
  vytvorene: { kedy: string; kto: string | null }
  zdrojovaVerziaId: string | null
  /** číslo ponuky `<číslo zákazky>/<číslo verzie>` – uložené pri odoslaní, inak odvodené; null iba bez zákazky */
  cisloPonuky: string | null
  sumy: SumyZakazky
}
