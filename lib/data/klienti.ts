/**
 * Klienti z predošlých zákaziek firmy (kolo k24 a-B6) – našepkávanie v poli Klient (Nová zákazka, Údaje zákazky).
 * Klient je súčasť zákazky (`zakazka_klient`), nie samostatný záznam: zoznam vznikne z klientov zákaziek (najnovšia
 * zmena prvá), rovnaký klient (meno a adresa) raz. Výber prevezme kontakty; nič sa nepredvyplní bez výberu a zmena
 * kontaktu sa do iných zákaziek nezapíše. Čisté funkcie bez servera – číta ich server aj prehliadač.
 */
import type { ViesJson } from '@/lib/vies/typy'

export type KlientZakazky = {
  meno: string
  adresa: string
  email: string
  telefon: string
  ico: string
  dic: string
  icDph: string
  /** posledné overenie IČ DPH vo VIES – iba k tomu istému IČ DPH */
  vies: ViesJson | null
}

/** Od koľkých znakov mena našepkávať. */
export const OD_ZNAKOV_KLIENTA = 2
/** Najviac návrhov pod poľom. */
export const NAJVIAC_NAVRHOV_KLIENTA = 5

const KONTAKTY = [
  ['telefon', 'telefón'],
  ['email', 'e-mail'],
  ['ico', 'IČO'],
  ['dic', 'DIČ'],
  ['icDph', 'IČ DPH'],
] as const

/** Text na porovnanie: bez diakritiky, malé písmená, jedna medzera. */
function bezDiakritiky(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Kľúč klienta: meno a adresa (veľkosť písmen a medzery nerozhodujú, diakritika áno – „Hruby“ je iný zápis). */
function klucKlienta(k: Pick<KlientZakazky, 'meno' | 'adresa'>): string {
  const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim()
  return `${norm(k.meno)}\u0000${norm(k.adresa)}`
}

/**
 * Zoznam klientov z klientov zákaziek zoradených od najnovšej zmeny: bez mena vynechaný, rovnaký klient raz (meno
 * a adresa z najnovšej zákazky), chýbajúci kontakt doplnený zo staršej zákazky toho istého klienta (výsledok VIES ide
 * s IČ DPH, ku ktorému patrí).
 */
export function zoznamKlientov(riadky: readonly KlientZakazky[]): KlientZakazky[] {
  const podla = new Map<string, KlientZakazky>()
  for (const r of riadky) {
    const meno = r.meno.trim()
    if (!meno) continue
    const kluc = klucKlienta(r)
    const k = podla.get(kluc)
    if (!k) {
      podla.set(kluc, { ...r, meno, adresa: r.adresa.trim(), vies: r.icDph.trim() ? r.vies : null })
      continue
    }
    for (const [pole] of KONTAKTY) {
      if (!k[pole].trim() && r[pole].trim()) {
        k[pole] = r[pole]
        if (pole === 'icDph') k.vies = r.vies
      }
    }
  }
  return [...podla.values()]
}

/**
 * Návrhy pod poľom Klient: od {@link OD_ZNAKOV_KLIENTA} znakov, meno obsahuje napísaný text (bez diakritiky), najprv
 * tí, ktorých meno alebo niektoré jeho slovo ním začína; najviac {@link NAJVIAC_NAVRHOV_KLIENTA}. `okrem` = klient,
 * ktorý už je v poliach (meno a adresa) – ten sa neponúka.
 */
export function navrhyKlientov(
  klienti: readonly KlientZakazky[],
  text: string,
  { okrem = null }: { okrem?: Pick<KlientZakazky, 'meno' | 'adresa'> | null } = {},
): KlientZakazky[] {
  const hladane = bezDiakritiky(text)
  if (hladane.length < OD_ZNAKOV_KLIENTA) return []
  const vylucit = okrem ? klucKlienta(okrem) : null
  const zhody = klienti.filter((k) => klucKlienta(k) !== vylucit && bezDiakritiky(k.meno).includes(hladane))
  const zacina = (k: KlientZakazky) => bezDiakritiky(k.meno).split(' ').some((slovo) => slovo.startsWith(hladane)) || bezDiakritiky(k.meno).startsWith(hladane)
  return [...zhody.filter(zacina), ...zhody.filter((k) => !zacina(k))].slice(0, NAJVIAC_NAVRHOV_KLIENTA)
}

/** Tichý riadok návrhu: adresa a telefón (inak e-mail) – „Hlavná 1, Senec · 0905 123 456“; bez nich „bez adresy“. */
export function popisKlienta(k: KlientZakazky): string {
  return [k.adresa.trim() || 'bez adresy', k.telefon.trim() || k.email.trim() || null].filter(Boolean).join(' · ')
}

const zoznamSA = (casti: readonly string[]) => (casti.length < 2 ? casti.join('') : `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`)

/**
 * Čo výber prevezme okrem mena a adresy (Nová zákazka má iba tieto dve polia): „Z predošlej zákazky sa prevezme aj
 * telefón, e-mail a IČO.“; bez ďalších kontaktov `null`.
 */
export function vetaPrevzatychKontaktov(k: KlientZakazky): string | null {
  const nazvy = KONTAKTY.filter(([pole]) => k[pole].trim()).map(([, nazov]) => nazov)
  return nazvy.length > 0 ? `Z predošlej zákazky sa prevezme aj ${zoznamSA(nazvy)}.` : null
}
