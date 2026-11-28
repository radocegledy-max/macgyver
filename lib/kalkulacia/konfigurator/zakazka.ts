/**
 * Väzba dlaždice na obsah zákazky (docs/KONFIGURATOR-REZIA.md §3.1, J-N6-1): čo majú ostatné konfigurátory zákazky
 * (zapnuté moduly, ich započítané položky s kladným množstvom – generované aj ručné) a či podľa toho platí väzba
 * `Dlazdica.kZakazke`. Iba na čítanie – riadky od toho nezávisia (štart „Podľa zákazky“, pás doplnenia, súvislosti).
 *
 * Slová väzby sú začiatky slov bez diakritiky (rovnaká sémantika ako pravidlá súvislostí `zodpoveda`,
 * lib/ai/suvislosti.ts): „dlazb“ sedí na „Pokládka dlažby“, „montaz“ nesedí na „Demontáž“.
 */
import { d } from '../desatinne'
import { norm } from '../format'
import type { Rozpocet } from '../typy'
import { vyhodnotVymery } from '../vymery'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, ObsahModulu, ObsahZakazky, RychlyStart, VazbaNaZakazku, VysledokVazby } from './typy'

/** Malé písmená bez diakritiky, čokoľvek okrem písmen a číslic = medzera, jedna medzera („Pokládka dlažby“ → „pokladka dlazby“). */
export function normalizujSlovo(text: string): string {
  return norm(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Niektoré zo slov je začiatkom slova textu (slová aj text normalizované; prázdne slovo nesedí nikdy). */
export function zodpovedaZaciatku(text: string, slova: readonly string[]): boolean {
  const t = ` ${normalizujSlovo(text)}`
  return slova.some((s) => {
    const x = normalizujSlovo(s)
    return x !== '' && t.includes(` ${x}`)
  })
}

/**
 * Obsah ostatných konfigurátorov zákazky: iba zapnuté moduly z `kody` (poradie zákazky), ich položky `zapocitana`
 * s množstvom > 0 (množstvo naviazané na výmeru sa vyhodnotí) – predmet a názov sekcie. Modul bez takej položky je
 * v obsahu s prázdnym zoznamom (väzba naň neplatí).
 */
export function obsahZakazky(r: Pick<Rozpocet, 'moduly' | 'vymery'>, kody: readonly string[]): ObsahZakazky {
  const chcene = new Set(kody)
  const out: Record<string, { nazov: string; polozky: { predmet: string; sekcia: string }[] }> = {}
  let vymery: ReturnType<typeof vyhodnotVymery> | null = null
  const mnozstvo = (p: Rozpocet['moduly'][number]['polozky'][number]): string | null => {
    if (p.vazba === null || p.vazbaPrerusena) return p.mnozstvo
    vymery ??= vyhodnotVymery(r.vymery)
    const v = vymery.vymery[p.vazba]
    return v && !v.chyba ? v.hodnota : null
  }
  for (const m of r.moduly) {
    if (!m.zapnuty || !chcene.has(m.kod)) continue
    const sekcie = new Map(m.sekcie.map((s) => [s.id, s.nazov]))
    const polozky: { predmet: string; sekcia: string }[] = []
    for (const p of m.polozky) {
      const q = p.zapocitana ? mnozstvo(p) : null
      if (q === null || !d(q).gt(0)) continue
      polozky.push({ predmet: p.predmet, sekcia: sekcie.get(p.sekciaId) ?? '' })
    }
    out[m.kod] = { nazov: m.nazov, polozky }
  }
  return out
}

/** Sedí obsah modulu: modul je v obsahu a niektorá jeho položka spĺňa predmet, sekciu a „okrem“. */
function sediObsah(o: ObsahModulu, obsah: ObsahZakazky): boolean {
  const m = obsah[o.modul]
  if (!m) return false
  return m.polozky.some(
    (p) =>
      (o.predmet === undefined || zodpovedaZaciatku(p.predmet, o.predmet)) &&
      (o.sekcia === undefined || zodpovedaZaciatku(p.sekcia, o.sekcia)) &&
      (o.okrem === undefined || !zodpovedaZaciatku(p.predmet, o.okrem)),
  )
}

/** Vyhodnotí väzbu nad obsahom zákazky: `vzdy` platí vždy (bez zdrojov), inak aspoň jeden obsah (OR) – zdroje v poradí. */
export function platiVazba(v: VazbaNaZakazku, obsah: ObsahZakazky): VysledokVazby {
  if ('vzdy' in v) return { plati: true, zdroje: [] }
  const zdroje = v.obsah.filter((o) => sediObsah(o, obsah)).map((o) => ({ modul: o.modul, co: o.co }))
  return { plati: zdroje.length > 0, zdroje }
}

/** Kódy modulov, na ktoré odkazujú väzby dlaždíc definície (bez duplicít, v poradí definície) – čo treba sledovať. */
export function modulyVazieb(def: Pick<DefiniciaKonfiguratora, 'kroky'>): string[] {
  const out = new Set<string>()
  for (const k of def.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      const v = dl.kZakazke
      if (v && 'obsah' in v) v.obsah.forEach((o) => out.add(o.modul))
    }
  }
  return [...out]
}

/**
 * Obsah zákazky pre definíciu (`ZakladPohladu.obsah`, `KontextAkcie.obsah` – vedľa `ine`): obsah modulov, na ktoré
 * odkazujú väzby jej dlaždíc (`modulyVazieb`). Definícia bez väzieb = prázdny obsah.
 */
export function obsahDefinicie(r: Pick<Rozpocet, 'moduly' | 'vymery'>, def: Pick<DefiniciaKonfiguratora, 'kroky'>): ObsahZakazky {
  return obsahZakazky(r, modulyVazieb(def))
}

/** Dlaždica, ktorú zákazka podľa obsahu potrebuje a modul ju ešte nemá: id, názov a obsahy, ktoré väzbu splnili. */
export type DlazdicaNaDoplnenie = { id: Id; nazov: string; zdroje: VysledokVazby['zdroje'] }

/**
 * Dlaždice na doplnenie (pás doplnenia, J-N6-3): dlaždice s väzbou na zákazku, ktorá platí, ktoré nie sú skryté a nemajú
 * v module žiadny stav (`konfig.dlazdice` – odobratá či vypnutá dlaždica sa už neponúkne), v poradí krokov.
 */
export function dlazdiceNaDoplnenie(definicia: Pick<DefiniciaKonfiguratora, 'kroky'>, konfig: Pick<KonfigModulu, 'dlazdice'>, obsah: ObsahZakazky): DlazdicaNaDoplnenie[] {
  const out: DlazdicaNaDoplnenie[] = []
  for (const k of definicia.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])] as Dlazdica[]) {
      if (!dl.kZakazke || dl.skryta || Object.hasOwn(konfig.dlazdice, dl.id)) continue
      const v = platiVazba(dl.kZakazke, obsah)
      if (v.plati) out.push({ id: dl.id, nazov: dl.nazov, zdroje: v.zdroje })
    }
  }
  return out
}

/**
 * Syntetický štart doplnenia (`pridajZoStartu` – akcia `doplnPodlaZakazky` aj odhad pásu): predvolený výskyt každej
 * dlaždice na doplnenie; nič na doplnenie = null.
 */
export function startDoplnenia(definicia: Pick<DefiniciaKonfiguratora, 'kroky'>, konfig: Pick<KonfigModulu, 'dlazdice'>, obsah: ObsahZakazky): RychlyStart | null {
  const dlazdice = dlazdiceNaDoplnenie(definicia, konfig, obsah)
  if (dlazdice.length === 0) return null
  return { id: 'doplnenie-zakazky', nazov: '', ikona: '', vyskyty: dlazdice.map((x) => ({ dlazdica: x.id, miestnosti: null, parametre: {}, mnozstvo: null })) }
}
