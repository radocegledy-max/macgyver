/**
 * Kam skočiť na položku konfigurátora zvonka (Kontrola pred odoslaním na Ponuke, paleta Ctrl K, asistent, tabuľkový
 * pohľad) – čisté funkcie nad `cielPolozky` (lib/konfigurator/skoky.ts), docs/KONFIGURATOR-DYNAMICKY.md §6.5:
 *
 * - **generovaný riadok** (`konfigKluc`) → konfigurátor na kroku výskytu (`?krok=<n>`) a žiadosť `vyskyt` (rozbaliť
 *   výskyt, pri „bez ceny“ focus do poľa ceny) – obsluhuje ju obrazovka dynamického konfigurátora;
 * - **pôvodná položka** modulu s definíciou → tabuľkový pohľad (`?pohlad=tabulka`) na riadok – jediné miesto, kde sa
 *   pôvodné položky upravujú (rozhodnutie 3);
 * - **klasický konfigurátor** (bez definície) → doterajší skok do skladania (žiadosť `polozka`).
 *
 * Adresa je pre prípad, keď modul otvorený nie je: žiadosť počká (`poziadajModul`) a konfigurátor ju prevezme po
 * otvorení.
 */
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora } from '@/lib/kalkulacia/konfigurator/typy'
import { TRASY } from '@/lib/moduly'
import { adresaSkladania } from './skladanie'
import { cielPolozky, type ZiadostKonfiguratora } from './skoky'

/** Definície dynamických konfigurátorov aktívnej zákazky na klientovi (z `AktivnyRozpocet`). */
export type KonfiguratoryZakazky = {
  /** definície podľa id revízie – pripnuté v moduloch verzie a aktívne revízie zo Správy */
  definicie: Readonly<Record<string, DefiniciaKonfiguratora>>
  /** aktívna revízia podľa kódu modulu (`nastavenie_modulu.definicia_id`); modul bez definície tu nie je */
  aktivne: Readonly<Record<string, string>>
}

/** Zákazka bez dynamických konfigurátorov (žiadna definícia). */
export const BEZ_KONFIGURATOROV: KonfiguratoryZakazky = { definicie: {}, aktivne: {} }

/**
 * Modul má nové ovládanie (dynamický konfigurátor): má voľby, alebo pre jeho kód existuje aktívna definícia – aj keď
 * má položky zo starého skladania (§6.1, rozhodnutie 3).
 */
export function jeDynamicky(m: Pick<Modul, 'kod' | 'konfig'>, k: Pick<KonfiguratoryZakazky, 'aktivne'>): boolean {
  return m.konfig !== null || k.aktivne[m.kod] !== undefined
}

/** Definícia modulu: pripnutá revízia (voľby), inak aktívna; null = klasický konfigurátor alebo definícia chýba. */
export function definiciaModulu(m: Pick<Modul, 'kod' | 'konfig'>, k: KonfiguratoryZakazky): DefiniciaKonfiguratora | null {
  const id = m.konfig?.definiciaId ?? k.aktivne[m.kod]
  return (id !== undefined && k.definicie[id]) || null
}

/** Adresa kroku definície (`?krok=<n>`, prvý krok bez parametra); neznámy krok = prvý krok konfigurátora. */
export function adresaKroku(kod: string, definicia: DefiniciaKonfiguratora | null, krok: string | null): string {
  const i = definicia && krok !== null ? definicia.kroky.findIndex((x) => x.id === krok) : -1
  return adresaSkladania(kod, { krok: Math.max(i, 0) })
}

export type SkokNaPolozku = {
  /** `vyskyt` = výskyt v dynamickom konfigurátore, `tabulka` = tabuľkový pohľad, `skladanie` = klasický konfigurátor */
  druh: 'vyskyt' | 'tabulka' | 'skladanie'
  /** žiadosť pre konfigurátor modulu (`poziadajModul`) */
  ziadost: ZiadostKonfiguratora
  /** kam otvoriť modul, ak otvorený nie je (žiadosť sa vykoná po otvorení) */
  adresa: string
}

/**
 * Skok na položku `polozkaId` modulu `kod`. `pole: 'cena'` = focus do ceny (výskyt: pole Cena; tabuľka a klasické
 * skladanie: Nákup / MJ). null = položka v module nie je.
 */
export function skokNaPolozku(
  rozpocet: Rozpocet,
  kod: string,
  polozkaId: string,
  k: KonfiguratoryZakazky,
  { pole }: { pole?: 'cena' } = {},
): SkokNaPolozku | null {
  const m = rozpocet.moduly.find((x) => x.kod === kod)
  if (!m) return null
  const ciel = cielPolozky(rozpocet, kod, polozkaId, { definicie: k.definicie, ...(pole ? { pole } : {}) })
  if (!ciel) return null
  if (ciel.druh === 'vyskyt') return { druh: 'vyskyt', ziadost: ciel.ziadost, adresa: adresaKroku(kod, definiciaModulu(m, k), ciel.krok) }
  return jeDynamicky(m, k)
    ? { druh: 'tabulka', ziadost: ciel.ziadost, adresa: adresaSkladania(kod, { pohlad: 'tabulka' }) }
    : { druh: 'skladanie', ziadost: ciel.ziadost, adresa: TRASY.modul(kod) }
}
