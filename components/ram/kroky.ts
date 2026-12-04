/**
 * Kroky zákazky (Koncept 3 §3, Vzhľad B §3): `1 Konfigurátory · 2 Výmery · 3 Skladanie · 4 Ponuka`. Čisté funkcie pre
 * bočný panel, pás krokov na mobile, prvý riadok obsahu a spodnú lištu – ktorá trasa patrí do zákazky, ktorý krok je
 * aktívny, kam vedie „Skladanie“, tiché údaje krokov a kontext obrazovky.
 */
import { cisloKonfiguratora, zZo } from '@/lib/konfigurator/skladanie'
import { TRASY } from '@/lib/moduly'

export type CisloKroku = 1 | 2 | 3 | 4 | 5

export type Krok = { cislo: CisloKroku; nazov: string }

export const KROKY: readonly Krok[] = [
  { cislo: 1, nazov: 'Konfigurátory' },
  { cislo: 2, nazov: 'Výmery' },
  { cislo: 3, nazov: 'Skladanie' },
  { cislo: 4, nazov: 'Ponuka' },
  { cislo: 5, nazov: 'Harmonogram' },
]

/**
 * Aktívny krok podľa trasy: `/konfiguratory` → 1, `/vymery` → 2, `/modul/[kod]` → 3, `/ponuka` → 4, `/harmonogram` → 5
 * (`/zhrnutie` presmeruje na `/ponuka`); iná trasa (Dashboard, Zákazky, údaje zákazky, Správa, účet, sprievodca) nie je
 * v zákazke → `null`.
 */
export function krokPodlaTrasy(cesta: string): CisloKroku | null {
  if (cesta === TRASY.konfiguratory) return 1
  if (cesta === TRASY.vymery) return 2
  if (cesta.startsWith('/modul/')) return 3
  if (cesta === TRASY.ponuka || cesta.startsWith(`${TRASY.ponuka}/`)) return 4
  if (cesta === TRASY.harmonogram || cesta.startsWith(`${TRASY.harmonogram}/`)) return 5
  return null
}

/** Trasa je obrazovkou zákazky (bočný panel „v zákazke“, pás krokov na mobile). */
export function jeTrasaZakazky(cesta: string): boolean {
  return krokPodlaTrasy(cesta) !== null
}

/** Čo „Skladanie“ potrebuje vedieť o module (časť `Modul` z obchodu rozpočtu). */
export type ModulPreKroky = { kod: string; zapnuty: boolean }

/**
 * Kód prvého zapnutého konfigurátora v poradí modulov (výsledok enginu `poradieModulov`); žiadny zapnutý → `null`.
 */
export function prvyZapnutyKonfigurator(moduly: readonly ModulPreKroky[], poradie: readonly string[]): string | null {
  const zapnute = new Set(moduly.filter((m) => m.zapnuty).map((m) => m.kod))
  return poradie.find((kod) => zapnute.has(kod)) ?? moduly.find((m) => m.zapnuty)?.kod ?? null
}

/**
 * Zapnuté konfigurátory pred a za konfigurátorom `kod` v poradí modulov (výsledok enginu `poradieModulov`) – obrazovka
 * vypnutého konfigurátora má Späť a „Ďalej: Okná“ ako ostatné (kolo k22 C6); null = taký nie je (Výmery / Ponuka).
 */
export function susediaKonfiguratora(kod: string, moduly: readonly ModulPreKroky[], poradie: readonly string[]): { predosly: string | null; dalsi: string | null } {
  const zapnute = new Set(moduly.filter((m) => m.zapnuty && m.kod !== kod).map((m) => m.kod))
  const i = poradie.indexOf(kod)
  if (i < 0) return { predosly: null, dalsi: null }
  return { predosly: poradie.slice(0, i).filter((k) => zapnute.has(k)).at(-1) ?? null, dalsi: poradie.slice(i + 1).find((k) => zapnute.has(k)) ?? null }
}

/** Adresa kroku: „Skladanie“ = prvý zapnutý konfigurátor, bez neho krok 1. */
export function adresaKroku(cislo: CisloKroku, prvyKonfigurator: string | null): string {
  switch (cislo) {
    case 1:
      return TRASY.konfiguratory
    case 2:
      return TRASY.vymery
    case 3:
      return prvyKonfigurator ? TRASY.modul(prvyKonfigurator) : TRASY.konfiguratory
    case 4:
      return TRASY.ponuka
    case 5:
      return TRASY.harmonogram
  }
}

/** Stav kroku v bočnom paneli a páse krokov: pred aktuálnym hotový (fajka), aktuálny (plný kruh), za ním budúci (obrys). */
export type StavKroku = 'hotovy' | 'aktualny' | 'dalsi'

export function stavKroku(cislo: CisloKroku, aktivny: CisloKroku): StavKroku {
  return cislo < aktivny ? 'hotovy' : cislo === aktivny ? 'aktualny' : 'dalsi'
}

/** Tvar podľa počtu: 1 · 2 – 4 · 0 a 5+ (bez čísla – číslo pridá volajúci). */
function tvar(n: number, jeden: string, dvaAzStyri: string, inak: string): string {
  return n === 1 ? jeden : n >= 2 && n <= 4 ? dvaAzStyri : inak
}

/** Tichý údaj kroku 1: „1 vybraný“, „3 vybrané“, „5 vybraných“; nič vybrané → prázdny. */
export function textVybranych(pocet: number): string {
  return pocet > 0 ? `${pocet} ${tvar(pocet, 'vybraný', 'vybrané', 'vybraných')}` : ''
}

/**
 * Tichý údaj kroku 2 (kolo k19 C3): miestnosti zákazky („1 miestnosť“, „3 miestnosti“, „9 miestností“), vyplnené ďalšie
 * výmery iba navyše („7 miestností · 7 výmer“); bez miestností iba výmery („3 výmery“); nič → prázdny.
 */
export function textKrokuVymery(miestnosti: number, vymery: number): string {
  const m = miestnosti > 0 ? `${miestnosti} ${tvar(miestnosti, 'miestnosť', 'miestnosti', 'miestností')}` : ''
  const v = vymery > 0 ? `${vymery} ${tvar(vymery, 'výmera', 'výmery', 'výmer')}` : ''
  return [m, v].filter(Boolean).join(' · ')
}

/**
 * Tichý text pod zoznamom konfigurátorov v bočnom paneli, keď ďalšie nevidno (kolo k19 C5): „a ďalší 1“, „a ďalšie 3“,
 * „a ďalších 11“; nič skryté → prázdny.
 */
export function textDalsichKonfiguratorov(pocet: number): string {
  return pocet > 0 ? `a ${tvar(pocet, 'ďalší', 'ďalšie', 'ďalších')} ${pocet}` : ''
}

/**
 * Počet vyplnených výmer zákazky: zadané výmery (bez výrazu) s hodnotou inou než 0 – odvodené (Podlahy spolu) sa
 * nepočítajú, nulu zakladá krok 2 ako chýbajúci operand.
 */
export function pocetVyplnenychVymer(vymery: readonly { kod: string; vyraz: string | null }[], hodnoty: Readonly<Record<string, string | null>>): number {
  return vymery.filter((v) => {
    if (v.vyraz !== null) return false
    const h = hodnoty[v.kod]
    return h !== null && h !== undefined && Number(h) !== 0
  }).length
}

/**
 * Otvorený konfigurátor pre kontext Skladania: `poradie` medzi zapnutými konfigurátormi zákazky (0 = nie je medzi
 * nimi), `pocet` zapnutých, `cislo` a `nazov` konfigurátora (01 – 18 ako bočný panel – kolo k22 C6).
 */
export type KonfiguratorKontextu = { poradie: number; pocet: number; cislo?: number | undefined; nazov?: string | undefined }

/**
 * Poradie v kontexte Skladania (kolo k22 C6): „6. zo 17“ – radová číslovka, aby sa nepomýlila s číslom konfigurátora;
 * pod 768 px je to celý viditeľný kontext (kolo k19 C4 – zvyšok ostáva v `title` a pre čítačku); bez poradia null.
 */
export function kratkyKontextSkladania(konfigurator: KonfiguratorKontextu | null | undefined): string | null {
  return konfigurator && konfigurator.poradie > 0 ? `${konfigurator.poradie}. ${zZo(konfigurator.pocet)} ${konfigurator.pocet}` : null
}

/** Časť kontextu Skladania pred poradím: „Skladanie · 07 Okná“ (číslo a názov ako bočný panel); bez nich „Skladanie“. */
export function predponaKontextuSkladania(konfigurator: KonfiguratorKontextu | null | undefined): string {
  return konfigurator?.cislo !== undefined && konfigurator.nazov ? `Skladanie · ${cisloKonfiguratora(konfigurator.cislo)} ${konfigurator.nazov}` : 'Skladanie'
}

/** Iniciály používateľa do kruhu v bočnom paneli: „Peter V.“ → „PV“, „E2E Rozpočtár“ → „ER“, „admin“ → „A“. */
export function inicialy(meno: string): string {
  const slova = meno.trim().split(/\s+/).filter(Boolean)
  return slova
    .slice(0, 2)
    .map((s) => s[0]?.toLocaleUpperCase('sk-SK') ?? '')
    .join('')
}

/**
 * Tichý kontext v prvom riadku obsahu (Vzhľad B §3), keď ho obrazovka nedá sama: krok zákazky („Výmery · krok 2 zo 4“),
 * konfigurátor v skladaní („Skladanie · 07 Okná · 6. zo 17“ – číslo konfigurátora ako bočný panel a poradie medzi
 * zapnutými, kolo k22 C6), časť Správy („Správa · Cenník“), účet. Zákazky a ostatné trasy kontext nemajú (prázdny reťazec).
 */
export function kontextTrasy(
  cesta: string,
  { konfigurator, skupinaSpravy }: { konfigurator?: KonfiguratorKontextu | null; skupinaSpravy?: string | null } = {},
): string {
  const krok = krokPodlaTrasy(cesta)
  if (krok === 3) {
    const poradie = kratkyKontextSkladania(konfigurator)
    return poradie ? `${predponaKontextuSkladania(konfigurator)} · ${poradie}` : 'Skladanie'
  }
  if (krok !== null) return `${KROKY[krok - 1]?.nazov ?? ''} · krok ${krok} z 5`
  if (cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)) return skupinaSpravy ? `Správa · ${skupinaSpravy}` : 'Správa'
  if (cesta === TRASY.ucet) return 'Účet'
  if (cesta.startsWith(`${TRASY.zakazky}/`)) return 'Zákazky · údaje zákazky'
  return ''
}

