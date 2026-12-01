/**
 * Texty rozsahu čísla pri poli a „mimo rozsahu“ (kolo k25, R5 – docs/KOLO-K25.md): „Hrúbka [5] cm · 3 – 8 cm“, veta
 * „Hrúbka 10 cm je mimo 3 – 8 cm – overte.“ pri poli, v materiáli k práci aj v Kontrole pred odoslaním. Čo je mimo,
 * ráta jadro (`mimoRozsahu`, `cislaMimoRozsahu`) – tu sú iba slová.
 */
import { fcislo, NB } from '@/lib/kalkulacia/format'
import type { CisloMimoRozsahu } from '@/lib/kalkulacia/konfigurator'
import type { Cislo } from '@/lib/kalkulacia/typy'

const c = (x: Cislo) => fcislo(x, 0, 3)
const sJednotkou = (x: Cislo, jednotka: string) => (jednotka ? `${c(x)}${NB}${jednotka}` : c(x))

/** Rozsah pri poli: „3 – 8 cm“, „najmenej 3 cm“, „najviac 8 cm“; bez rozsahu null. */
export function textRozsahu(r: { min?: Cislo | null; max?: Cislo | null }, jednotka: string): string | null {
  const min = r.min ?? null
  const max = r.max ?? null
  if (min !== null && max !== null) return `${c(min)} – ${sJednotkou(max, jednotka)}`
  if (min !== null) return `najmenej ${sJednotkou(min, jednotka)}`
  if (max !== null) return `najviac ${sJednotkou(max, jednotka)}`
  return null
}

/** Časť vety za číslom: „je mimo 3 – 8 cm“, „je menej ako 3 cm“, „je viac ako 8 cm“. */
function mimo(x: Pick<CisloMimoRozsahu, 'min' | 'max' | 'jednotka'>): string {
  if (x.min !== null && x.max !== null) return `je mimo ${textRozsahu(x, x.jednotka) as string}`
  return x.min !== null ? `je menej ako ${sJednotkou(x.min, x.jednotka)}` : `je viac ako ${sJednotkou(x.max as Cislo, x.jednotka)}`
}

/** „Hrúbka 10 cm je mimo 3 – 8 cm – overte.“ (pri poli). */
export function vetaMimoRozsahu(x: CisloMimoRozsahu): string {
  return `${x.nazov} ${sJednotkou(x.hodnota, x.jednotka)} ${mimo(x)} – overte.`
}

/** Násobok vo výpočte materiálu: „10 cm je mimo rozsahu práce Poter – overte.“ (rozsah pozná práca, nie materiál). */
export function vetaMimoVMateriali(hodnota: Cislo, jednotka: string, praca: string): string {
  return `${sJednotkou(hodnota, jednotka)} je mimo rozsahu práce ${praca} – overte.`
}
