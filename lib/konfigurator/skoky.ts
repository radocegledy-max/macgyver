/**
 * Žiadosti o skok v konfigurátore modulu zvonka (paleta Ctrl K, kontrola pred odoslaním na obrazovke Ponuka, Výmery
 * zákazky, asistent): `jumpTo` a `nextMiss` z Main:1671–1678 pre každý z 18 modulov (R52).
 *
 * Otvorený je vždy najviac jeden konfigurátor – ten sa prihlási ako spracovateľ so svojím kódom. Žiadosť pre otvorený
 * modul spracuje hneď. Žiadosť pre iný modul čaká – konfigurátor toho modulu ju prevezme po otvorení (s oneskorením
 * na prechod dlaždice, ako `jumpTo` v prototype) a volajúci zatiaľ otvorí trasu modulu.
 */
import type { Rozpocet } from '@/lib/kalkulacia'
import { generujModul } from '@/lib/kalkulacia/konfigurator/generuj'
import { zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'

export type ZiadostKonfiguratora =
  /**
   * odroluje na riadok, otvorí jeho sekciu a zvýrazní ho; `fokus` = aj focus do Nákup / MJ (Doplniť cenu);
   * `vymery` = otvorí pri položke výber „z výmery“ (návrat z Výmer zákazky)
   */
  | { druh: 'polozka'; id: string; fokus: boolean; vymery?: boolean }
  /** ďalšia položka bez ceny (cyklicky); `odZaciatku` = od prvej */
  | { druh: 'bezCeny'; odZaciatku: boolean }
  /**
   * ďalšia položka s upozornením – bez ceny alebo bez množstva (cyklicky; focus do Množstva, ak chýba, inak do
   * Nákup / MJ); `odZaciatku` = od prvej (kontrola pred odoslaním na obrazovke Ponuka, `openStavbaMiss`)
   */
  | { druh: 'upozornenie'; odZaciatku: boolean }
  /** nová položka na konci sekcie (R23, akcia palety) */
  | { druh: 'pridat'; sekciaId: string }
  /** otvorí panel zostavy v pohľade Konfigurátor (návrat z Výmer zákazky po „Doplniť výmery“) */
  | { druh: 'zostava'; id: string }
  /**
   * dynamický konfigurátor: otvorí krok výskytu, rozbalí výskyt a odroluje naň; `pole: 'cena'` = focus do poľa ceny
   * (doplnenie ceny zo spodnej lišty, z Kontroly pred odoslaním, z palety)
   */
  | { druh: 'vyskyt'; vyskyt: string; pole?: 'cena' }
  /**
   * dynamický konfigurátor (kolo k23 a-B8): otvorí krok a v ňom formulár vlastnej položky („Vlastná práca“) s názvom
   * `nazov` – „Pridať položku“ zo súvislosti; rozpočet sa nemení, kým rozpočtár nepridá
   */
  | { druh: 'vlastna'; krok: string; nazov: string }

/** Cieľ skoku na položku modulu: výskyt dynamického konfigurátora (generovaný riadok) alebo tabuľka (pôvodná položka). */
export type CielPolozky =
  | {
      druh: 'vyskyt'
      vyskyt: string
      dlazdica: string
      /** krok výskytu (z definície alebo vlastnej práce); null = definícia nie je k dispozícii */
      krok: string | null
      /** súčasť, ktorej riadok to je; null = hlavný riadok */
      sucast: string | null
      ziadost: ZiadostKonfiguratora
    }
  | { druh: 'tabulka'; polozkaId: string; ziadost: ZiadostKonfiguratora }

/**
 * Kam skočiť na položku `polozkaId` modulu `kodModulu` (čisté – bez obsluhy): generovaný riadok (`konfigKluc`) →
 * výskyt a jeho krok (krok podľa pripnutej definície z `definicie` alebo vlastnej práce), inak tabuľkový pohľad.
 * Zlúčený riadok (`k-<uuid>:<sekcia>`, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4) → výskyt jeho prvej časti
 * (generátor nad pripnutou definíciou z `definicie`; bez nej tabuľka). `pole: 'cena'` sa prenesie do žiadosti výskytu
 * (focus do ceny). null = položka v module nie je.
 */
export function cielPolozky(
  rozpocet: Rozpocet,
  kodModulu: string,
  polozkaId: string,
  moznosti: { definicie?: Readonly<Record<string, DefiniciaKonfiguratora>>; pole?: 'cena' } = {},
): CielPolozky | null {
  const modul = rozpocet.moduly.find((m) => m.kod === kodModulu)
  const p = modul?.polozky.find((x) => x.id === polozkaId)
  if (!modul || !p) return null
  if (p.konfigKluc === null || !modul.konfig) return { druh: 'tabulka', polozkaId, ziadost: { druh: 'polozka', id: polozkaId, fokus: moznosti.pole === 'cena' } }
  const kluc = klucPrvejCasti(rozpocet, modul.konfig, p.konfigKluc, moznosti.definicie) ?? p.konfigKluc
  const i = kluc.lastIndexOf(':')
  const vyskyt = kluc.slice(0, i)
  const cast = kluc.slice(i + 1)
  const dlazdica = Object.keys(modul.konfig.dlazdice)
    .sort()
    .find((id) => modul.konfig?.dlazdice[id]?.vyskyty.some((v) => v.id === vyskyt))
  if (dlazdica === undefined) return { druh: 'tabulka', polozkaId, ziadost: { druh: 'polozka', id: polozkaId, fokus: moznosti.pole === 'cena' } }
  const definicia = moznosti.definicie?.[modul.konfig.definiciaId]
  const krokDefinicie = definicia?.kroky.find((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((d) => d.id === dlazdica))?.id
  const krok = krokDefinicie ?? modul.konfig.vlastneDlazdice.find((v) => v.id === dlazdica)?.krok ?? null
  return {
    druh: 'vyskyt',
    vyskyt,
    dlazdica,
    krok,
    sucast: cast === 'hl' ? null : cast,
    ziadost: moznosti.pole ? { druh: 'vyskyt', vyskyt, pole: moznosti.pole } : { druh: 'vyskyt', vyskyt },
  }
}

/** Kľúč prvej časti zlúčeného riadku (`k-…`) z generátora nad pripnutou definíciou; iný kľúč alebo bez definície null. */
function klucPrvejCasti(
  rozpocet: Rozpocet,
  konfig: NonNullable<Rozpocet['moduly'][number]['konfig']>,
  konfigKluc: string,
  definicie: Readonly<Record<string, DefiniciaKonfiguratora>> | undefined,
): string | null {
  if (!konfigKluc.startsWith('k-')) return null
  const definicia = definicie?.[konfig.definiciaId]
  if (!definicia) return null
  const g = generujModul({ definicia, konfig, miestnosti: rozpocet.miestnosti, vypocet: rozpocet.vypocetMiestnosti, zdroje: zdrojeGenerovania(rozpocet, definicie, definicia) })
  return g.riadky.find((r) => r.konfigKluc === konfigKluc)?.zlozenie?.[0]?.kluc ?? null
}

type Spracovatel = { kod: string; fn: (ziadost: ZiadostKonfiguratora) => void }
type Cakajuca = { kod: string; ziadost: ZiadostKonfiguratora }

let spracovatel: Spracovatel | null = null
let cakajuca: Cakajuca | null = null

/**
 * Odošle žiadosť pre modul `kod`. Vráti true, ak ju otvorený konfigurátor toho modulu hneď spracoval; false = čaká
 * na otvorenie modulu (volajúci otvorí jeho trasu). Novšia čakajúca žiadosť nahradí staršiu.
 */
export function poziadajModul(kod: string, ziadost: ZiadostKonfiguratora): boolean {
  if (spracovatel?.kod === kod) {
    spracovatel.fn(ziadost)
    return true
  }
  cakajuca = { kod, ziadost }
  return false
}

/** Konfigurátor modulu `kod` sa prihlási ako spracovateľ; vráti odhlásenie (iba vlastnej registrácie). */
export function registrujModul(kod: string, fn: Spracovatel['fn']): () => void {
  const s: Spracovatel = { kod, fn }
  spracovatel = s
  return () => {
    if (spracovatel === s) spracovatel = null
  }
}

/**
 * Čakajúca žiadosť pre modul `kod` (a zabudne ju). Žiadosť pre iný modul je zastaraná (jej modul sa neotvoril) –
 * zahodí sa, aby sa nevykonala pri jeho neskoršom otvorení.
 */
export function prevezmiCakajucu(kod: string): ZiadostKonfiguratora | null {
  const c = cakajuca
  cakajuca = null
  return c && c.kod === kod ? c.ziadost : null
}

/**
 * Vráti prevzatú, ešte nevykonanú žiadosť (konfigurátor sa odpojil skôr – StrictMode, rýchle zatvorenie): znova čaká
 * na otvorenie modulu, ak medzitým neprišla novšia.
 */
export function vratCakajucu(kod: string, ziadost: ZiadostKonfiguratora): void {
  cakajuca ??= { kod, ziadost }
}
