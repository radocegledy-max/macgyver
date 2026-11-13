/**
 * Zadanie sprievodcu na obrazovke (čistá logika bez Reactu): ktoré polia sú hneď viditeľné a ktoré pod „Ďalšie údaje“,
 * a tichý súhrn zadania nad plánom („Byt · 68 m² · kompletná rekonštrukcia · stredný štandard“).
 */
import { NB } from '@/lib/kalkulacia/format'
import { kladneCislo, MOZNOSTI, zvolenyNavrh, type FormularSprievodcu, type PoleFormulara } from '@/lib/sprievodca/formular'

/** Povinné polia (`overFormular`) – sú hneď viditeľné; ostatné sú zbalené pod „Ďalšie údaje (nepovinné)“. */
export const POVINNE_POLIA: ReadonlySet<PoleFormulara> = new Set(['typ', 'rozsah', 'plocha', 'standard'])

/** Pole je pod „Ďalšie údaje“ (chyba v ňom musí rozbaliť túto časť, aby naň mohol ísť focus). */
export function jeDalsiePole(pole: PoleFormulara | 'pdf'): boolean {
  return pole === 'pdf' || !POVINNE_POLIA.has(pole)
}

/** Nepovinné pole má vyplnenú hodnotu – „Ďalšie údaje“ sa pri úprave zadania ukážu rozbalené. */
export function maDalsieUdaje(f: FormularSprievodcu, nazovPdf: string | null): boolean {
  return nazovPdf !== null || (Object.keys(f) as PoleFormulara[]).some((k) => !POVINNE_POLIA.has(k) && f[k].trim() !== '')
}

const malym = (t: string) => `${t.charAt(0).toLocaleLowerCase('sk')}${t.slice(1)}`
const velkym = (t: string) => `${t.charAt(0).toLocaleUpperCase('sk')}${t.slice(1)}`

/**
 * Súhrn zadania jedným riadkom: typ · plocha · rozsah · štandard (· PDF výkres). Návrhy z tlačidiel („Kompletná
 * rekonštrukcia“) sú vo vnútri vety malým písmenom, vlastný text ostáva, ako ho používateľ napísal; prvé slovo
 * veľkým. Plocha v slovenskom tvare s pevnou medzerou pred m².
 */
export function suhrnZadania(f: Pick<FormularSprievodcu, 'typ' | 'plocha' | 'rozsah' | 'standard'>, nazovPdf: string | null = null): string {
  const navrh = (moznosti: readonly string[], text: string) => (zvolenyNavrh(moznosti, text) ? malym(text.trim()) : text.trim())
  const plocha = kladneCislo(f.plocha)
  const standard = navrh(MOZNOSTI.standard, f.standard)
  const casti = [
    f.typ.trim(),
    plocha === null ? f.plocha.trim() : `${plocha.replace('.', ',')}${NB}m²`,
    navrh(MOZNOSTI.rozsah, f.rozsah),
    standard && (/štandard/i.test(standard) ? standard : `${standard} štandard`),
    nazovPdf ? 'PDF výkres' : '',
  ].filter(Boolean)
  return velkym(casti.join(' · '))
}
