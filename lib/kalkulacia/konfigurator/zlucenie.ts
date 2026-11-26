/**
 * Zlúčené riadky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §3.4) – definícia so `zlucitRiadky`: riadky s tou istou
 * položkou cenníka, sekciou a cenou sú v rozpočte jeden riadok (všetky krabice z bytu = jeden riadok).
 *
 * - zoskupujú sa riadky **s položkou cenníka**, ktoré nie sú z vlastnej položky zákazky, podľa (položka, sekcia, MJ,
 *   režim, nákup, pevná cena, cenníková cena, rabat, vlastná prirážka, vzorka);
 * - skupina = jeden riadok s kľúčom `k-<uuid položky>:<slug sekcie>` (aj skupina s jedinou časťou – pridanie ďalšej
 *   veci nezmení id riadku ani jeho poznámky), predmet = názov položky zo snímky (chýba = predmet prvej časti),
 *   množstvo = súčet častí, krok / dlaždica / výskyt / súčasť = prvej časti, `zlozenie` = časti;
 * - ďalšia skupina s tou istou položkou a sekciou, ale inou cenou, ostane nezlúčená (riadky s kľúčmi častí); rovnaký
 *   slug dvoch rôznych sekcií tej istej položky dostane „-2“, „-3“ … podľa poradia;
 * - zlúčené riadky idú na miesto prvej časti, ostatné riadky ostávajú v poradí generátora.
 *
 * Sumy vecí, krokov a odhady sa rátajú z častí (`castiRiadkov` – časti s cenami zlúčeného riadku): riadky sa
 * nezaokrúhľujú, preto Σ qᵢ × p = (Σ qᵢ) × p a súčet častí = zlúčený riadok.
 */
import { cislo, d, NULA } from '../desatinne'
import { norm } from '../format'
import type { CastRiadku, GenerovanyRiadok, KonfigModulu, Uuid, VysledokGenerovania } from './typy'

/** Najviac znakov časti kľúča za dvojbodkou (CHECK `polozka_konfig_kluc_check`). */
const MAX_SLUG = 60
const MAX_PREDMET = 500

/** Sekcia ako časť kľúča: bez diakritiky, malé písmená, nealfanumerické → „-“, najviac 60 znakov (prázdna = „sekcia“). */
export function slugSekcie(sekcia: string, pripona = ''): string {
  const zaklad = norm(sekcia).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sekcia'
  // zaklad nezačína „-“, preto ostane neprázdny aj po skrátení (prípona má najviac pár znakov)
  return `${zaklad.slice(0, MAX_SLUG - pripona.length).replace(/-+$/, '')}${pripona}`
}

/** Kľúč zlúčeného riadku: `k-<uuid položky>:<slug sekcie>` (`pripona` = „-2“ pri zhode slugov dvoch sekcií). */
export function klucZluceneho(katalog: Uuid, sekcia: string, pripona = ''): string {
  return `k-${katalog}:${slugSekcie(sekcia, pripona)}`
}

/** Polia, ktoré musia byť v skupine rovnaké (inak by časti mali rôzne ceny). */
const kluceSkupiny = (r: GenerovanyRiadok) =>
  JSON.stringify([r.katalogPolozkaId, r.sekcia, r.mj, r.rezim, r.nakupMj, r.pevnaCena, r.cennikovaCena, r.rabat, r.vlastnaPrirazka ?? null, r.vzorka])

const cast = (r: GenerovanyRiadok): CastRiadku => ({ kluc: r.konfigKluc, vyskyt: r.vyskyt, dlazdica: r.dlazdica, krok: r.krok, sucast: r.sucast, mnozstvo: r.mnozstvo })

/**
 * Zlúči riadky s tou istou položkou cenníka, sekciou a cenou (§3.4). Vlastné položky zákazky (`vlastneDlazdice`)
 * a riadky bez položky sa nezlučujú. Vstup sa nemení.
 */
export function zlucRiadky(riadky: readonly GenerovanyRiadok[], konfig: Pick<KonfigModulu, 'vlastneDlazdice' | 'ceny'>): GenerovanyRiadok[] {
  const vlastne = new Set(konfig.vlastneDlazdice.map((v) => v.id))
  const skupiny = new Map<string, GenerovanyRiadok[]>()
  for (const r of riadky) {
    if (r.katalogPolozkaId === null || vlastne.has(r.dlazdica)) continue
    const k = kluceSkupiny(r)
    skupiny.set(k, [...(skupiny.get(k) ?? []), r])
  }
  // kľúč skupiny: prvá skupina položky a sekcie v poradí; slug inej sekcie tej istej položky sa nesmie zraziť
  const slugy = new Map<string, string>()
  const kluce = new Map<string, string>()
  const obsadene = new Set<string>()
  for (const [k, casti] of skupiny) {
    const prva = casti[0] as GenerovanyRiadok
    const katalog = prva.katalogPolozkaId as Uuid
    const sekcia = `${katalog}\u0000${prva.sekcia}`
    if (slugy.has(sekcia)) continue
    let pripona = ''
    for (let i = 2; obsadene.has(klucZluceneho(katalog, prva.sekcia, pripona)); i++) pripona = `-${i}`
    const kluc = klucZluceneho(katalog, prva.sekcia, pripona)
    obsadene.add(kluc)
    slugy.set(sekcia, kluc)
    kluce.set(k, kluc)
  }
  const out: GenerovanyRiadok[] = []
  const hotove = new Set<string>()
  for (const r of riadky) {
    const k = r.katalogPolozkaId === null || vlastne.has(r.dlazdica) ? null : kluceSkupiny(r)
    const kluc = k === null ? undefined : kluce.get(k)
    if (k === null || kluc === undefined) {
      out.push(r)
      continue
    }
    if (hotove.has(k)) continue
    hotove.add(k)
    const casti = skupiny.get(k) as GenerovanyRiadok[]
    const nazov = konfig.ceny[r.katalogPolozkaId as Uuid]?.nazov
    out.push({
      ...r,
      konfigKluc: kluc,
      predmet: (nazov ?? r.predmet).slice(0, MAX_PREDMET),
      mnozstvo: cislo(casti.reduce((s, x) => s.plus(d(x.mnozstvo)), NULA)),
      zlozenie: casti.map(cast),
    })
  }
  return out
}

/**
 * Zlúčené riadky späť na časti (sumy vecí, krokov a odhady): časť = riadok s cenami zlúčeného riadku, kľúčom,
 * výskytom, súčasťou a množstvom časti; nezlúčené riadky ostávajú. Bez zlúčenia vráti tie isté riadky.
 */
export function castiRiadkov(gen: Pick<VysledokGenerovania, 'riadky'>): GenerovanyRiadok[] {
  return gen.riadky.flatMap((r) => {
    if (!r.zlozenie) return [r]
    const zaklad: GenerovanyRiadok = { ...r }
    delete zaklad.zlozenie
    return r.zlozenie.map((c) => ({ ...zaklad, konfigKluc: c.kluc, krok: c.krok, dlazdica: c.dlazdica, vyskyt: c.vyskyt, sucast: c.sucast, mnozstvo: c.mnozstvo }))
  })
}
