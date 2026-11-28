/**
 * Súčty v MJ (docs/KONFIGURATOR-REZIA.md J-N6-5, `DefiniciaKonfiguratora.sucetMnozstva`): koľko hodín (alebo inej MJ)
 * je v module, v kroku alebo vo výsledku generátora – rozpočtár vidí „52 hod · 1 820 €“, nie iba eurá. Čisté funkcie
 * nad decimal.js; texty robí pohľad.
 */
import type { Desatinne } from '../desatinne'
import { cislo, d, NULA } from '../desatinne'
import { norm } from '../format'
import type { Cislo, Polozka, Rozpocet } from '../typy'
import { vyhodnotVymery } from '../vymery'
import type { GenerovanyRiadok, Id } from './typy'

/** MJ na porovnanie: malé písmená bez diakritiky, „m²“ = „m2“, bez bodiek a medzier („hod.“ = „hod“). */
export function rovnakaMjKonfiguratora(a: string, b: string): boolean {
  const n = (mj: string) => norm(mj.trim()).replace('²', '2').replace(/[.\s]/g, '')
  return n(a) === n(b)
}

/**
 * Súčet množstiev položiek v MJ `mj` (generované aj ručné): iba započítané s množstvom (množstvo naviazané na výmeru sa
 * vyhodnotí; chybná väzba = bez množstva). Presne (bez zaokrúhlenia – množstvá majú najviac 3 desatinné miesta).
 */
export function sucetMnozstiev(polozky: readonly Polozka[], mj: string, vymery: Rozpocet['vymery'] = []): Cislo {
  let vyhodnotene: ReturnType<typeof vyhodnotVymery> | null = null
  let out: Desatinne = NULA
  for (const p of polozky) {
    if (!p.zapocitana || !rovnakaMjKonfiguratora(p.mj, mj)) continue
    let q: string | null = p.mnozstvo
    if (p.vazba !== null && !p.vazbaPrerusena) {
      vyhodnotene ??= vyhodnotVymery([...vymery])
      const v = vyhodnotene.vymery[p.vazba]
      q = v && !v.chyba ? v.hodnota : null
    }
    if (q !== null) out = out.plus(d(q))
  }
  return cislo(out)
}

/** Súčet množstiev generovaných riadkov v MJ `mj` (pri `krok` iba riadkov kroku) – hlavička kroku, pás krokov, lišta. */
export function sucetRiadkovVMj(riadky: readonly Pick<GenerovanyRiadok, 'mj' | 'mnozstvo' | 'krok'>[], mj: string, krok?: Id): Cislo {
  let out: Desatinne = NULA
  for (const r of riadky) if ((krok === undefined || r.krok === krok) && rovnakaMjKonfiguratora(r.mj, mj)) out = out.plus(d(r.mnozstvo))
  return cislo(out)
}
