/**
 * Vstupy Správy pre šablónu miestností a výpočet plôch (docs/KONFIGURATOR-DYNAMICKY.md §7.3): Zod schémy so
 * slovenskými hláškami pre formulár aj server action (rovnaké pravidlá na oboch stranách, bez serverových
 * závislostí). Čísla sa píšu ako v poliach aplikácie („5,20“, „2“) a ukladajú ako desatinné reťazce s presnosťou
 * stĺpca (rozmery 3 desatinné miesta); dvere a okná sú celé čísla 0 – 99. Pomocníci formulára: hodnoty polí zo
 * záznamu, zmenené polia, značky z definícií konfigurátorov a vlastná značka.
 *
 * Kolo k21 B8: kód šablóny je technický – vo formulári nie je. Nová miestnosť ho dostane z názvu (bez diakritiky ako
 * existujúce šablóny, jedinečný s príponou „-2“ – `kodNovejMiestnosti`), úprava ho nemení; názov novej je povinný.
 */
import { z } from '@/lib/zod'
import type { Cislo } from '@/lib/kalkulacia'
import type { DefiniciaKonfiguratora, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, norm } from '@/lib/kalkulacia/format'
import { RE_ZNACKA, znackaSchema } from '@/lib/operacie/schemy-konfiguratora'
import { cisloZTextu } from './vstupy'
import type { SablonaMiestnosti, VypocetMiestnostiSpravy } from './typy'

/** Najviac dverí a okien miestnosti (ako v DB). */
export const NAJVIAC_KUSOV_SABLONY = 99
/** Najviac značiek šablóny (ako miestnosť zákazky). */
export const NAJVIAC_ZNACIEK = 20

/** Najdlhší kód šablóny (ako v DB). */
export const NAJDLHSI_KOD_MIESTNOSTI = 20

const nazovMiestnosti = z.string().trim().max(200, { error: 'Názov smie mať najviac 200 znakov.' })
/** Názov novej miestnosti: povinný (z neho vznikne kód). */
const nazovNovejMiestnosti = nazovMiestnosti.min(1, { error: 'Zadajte názov miestnosti, napríklad „Pracovňa“.' })

/** Rozmer z poľa (m): prázdny = bez rozmeru, inak nezáporné číslo s najviac 3 desatinnými miestami. */
const poleRozmeru = (nazov: string) =>
  z.string().transform((t, ctx): Cislo | null => {
    const v = cisloZTextu(t, 'mnozstvo')
    if (v.ok) return v.hodnota
    ctx.addIssue({ code: 'custom', message: `${nazov} musí byť nezáporné číslo v metroch, napríklad „3,40“; prázdne = bez rozmeru.` })
    return z.NEVER
  })

/** Počet z poľa: celé číslo 0 – 99; prázdne = 0. */
const polePoctu = (nazov: string) =>
  z.string().transform((t, ctx): number => {
    const v = cisloZTextu(t, 'mnozstvo')
    if (v.ok && (v.hodnota === null || (d(v.hodnota).isInteger() && d(v.hodnota).lte(NAJVIAC_KUSOV_SABLONY)))) return v.hodnota === null ? 0 : d(v.hodnota).toNumber()
    ctx.addIssue({ code: 'custom', message: `${nazov} musí byť celé číslo od 0 do ${NAJVIAC_KUSOV_SABLONY}.` })
    return z.NEVER
  })

const znackySchema = z
  .array(znackaSchema)
  .max(NAJVIAC_ZNACIEK, { error: `Miestnosť smie mať najviac ${NAJVIAC_ZNACIEK} značiek.` })
  .transform((z) => [...new Set(z)])

const poliaSablony = {
  nazov: nazovMiestnosti,
  dlzka: poleRozmeru('Dĺžka'),
  sirka: poleRozmeru('Šírka'),
  dvere: polePoctu('Počet dverí'),
  okna: polePoctu('Počet okien'),
  znacky: znackySchema,
  vNovejZakazke: z.boolean(),
}

/** Polia formulára šablóny miestnosti (texty polí, značky, „v novej zákazke“); kód vo formulári nie je (k21 B8). */
export type PoliaSablonyMiestnosti = {
  nazov: string
  dlzka: string
  sirka: string
  dvere: string
  okna: string
  znacky: string[]
  vNovejZakazke: boolean
}

/** Nová miestnosť šablóny – všetky polia formulára, názov povinný (kód z neho vytvorí server). */
export const novaSablonaMiestnostiSchema = z.strictObject({ ...poliaSablony, nazov: nazovNovejMiestnosti })
export type NovaSablonaMiestnosti = z.output<typeof novaSablonaMiestnostiSchema>

/** Úprava šablóny: iba zmenené polia (aj aktívnosť); kód sa nemení. */
export const zmenySablonyMiestnostiFormularSchema = z
  .strictObject({ ...poliaSablony, aktivna: z.boolean() })
  .partial()
  .refine((z) => Object.keys(z).length > 0, { error: 'Zmena neobsahuje žiadne pole.' })
export type ZmenySablonyMiestnosti = z.output<typeof zmenySablonyMiestnostiFormularSchema>
export type VstupZmienSablonyMiestnosti = z.input<typeof zmenySablonyMiestnostiFormularSchema>

/** Prázdny formulár novej miestnosti (dvere 1, okná 0 ako predvolená šablóna v DB, nie v novej zákazke). */
export const PRAZDNA_SABLONA: PoliaSablonyMiestnosti = { nazov: '', dlzka: '', sirka: '', dvere: '1', okna: '0', znacky: [], vNovejZakazke: false }

/** Kód bez pomlčky na konci, najviac `n` znakov. */
const skratKod = (kod: string, n: number) => kod.slice(0, n).replace(/-+$/, '')

/**
 * Základ kódu z názvu: malé písmená bez diakritiky, slová spojené „-“ (ako existujúce šablóny – „Detská izba“ →
 * „detska-izba“), najviac 20 znakov; názov bez písmen a číslic → „miestnost“.
 */
export function zakladKoduMiestnosti(nazov: string): string {
  return skratKod(znackaZTextu(nazov) ?? 'miestnost', NAJDLHSI_KOD_MIESTNOSTI) || 'miestnost'
}

/**
 * Kód novej miestnosti šablóny z názvu, jedinečný bez ohľadu na veľkosť písmen (`existujuce` = kódy všetkých šablón,
 * aj neaktívnych): pri zhode prípona „-2“, „-3“ … (základ sa skráti, aby kód mal najviac 20 znakov).
 */
export function kodNovejMiestnosti(nazov: string, existujuce: readonly string[]): string {
  const zaklad = zakladKoduMiestnosti(nazov)
  const obsadene = new Set(existujuce.map((k) => k.trim().toLocaleLowerCase('sk')))
  if (!obsadene.has(zaklad)) return zaklad
  for (let i = 2; ; i++) {
    const pripona = `-${i}`
    const kod = `${skratKod(zaklad, NAJDLHSI_KOD_MIESTNOSTI - pripona.length)}${pripona}`
    if (!obsadene.has(kod)) return kod
  }
}

/**
 * Kód šablóny vznikol z jej názvu (je technický – zoznam ani História ho neukazujú): základ z názvu, aj s príponou
 * „-2“ (rovnaký názov viackrát, kolo k21 B8); „9.98“ pri „Komora“ alebo kód bez názvu nie.
 */
export function jeKodZNazvu(kod: string, nazov: string): boolean {
  if (nazov.trim() === '') return false
  const k = kod.trim().toLocaleLowerCase('sk')
  const zaklad = zakladKoduMiestnosti(nazov)
  if (k === zaklad) return true
  const m = /^(.+)-(\d+)$/.exec(k)
  return m !== null && Number(m[2]) >= 2 && m[1] === skratKod(zaklad, NAJDLHSI_KOD_MIESTNOSTI - 1 - (m[2] as string).length)
}

/** Rozmer do poľa („5,20“, „2,375“; bez rozmeru prázdne). */
export function rozmerDoPola(x: Cislo | null): string {
  return x === null ? '' : fcislo(x, 2, 3)
}

/** Polia formulára zo záznamu šablóny. */
export function poliaZoSablony(s: SablonaMiestnosti): PoliaSablonyMiestnosti {
  return {
    nazov: s.nazov,
    dlzka: rozmerDoPola(s.dlzka),
    sirka: rozmerDoPola(s.sirka),
    dvere: String(s.dvere),
    okna: String(s.okna),
    znacky: [...s.znacky],
    vNovejZakazke: s.vNovejZakazke,
  }
}

/** Zmenené polia formulára oproti záznamu (texty polí – server ich prečíta tou istou schémou). */
export function zmenyFormulara(polia: PoliaSablonyMiestnosti, s: SablonaMiestnosti): VstupZmienSablonyMiestnosti {
  const povodne = poliaZoSablony(s)
  const out: VstupZmienSablonyMiestnosti = {}
  for (const k of ['nazov', 'dlzka', 'sirka', 'dvere', 'okna'] as const) {
    if (polia[k].trim() !== povodne[k]) out[k] = polia[k]
  }
  if (polia.znacky.join('\u0000') !== povodne.znacky.join('\u0000')) out.znacky = [...polia.znacky]
  if (polia.vNovejZakazke !== povodne.vNovejZakazke) out.vNovejZakazke = polia.vNovejZakazke
  return out
}

/**
 * Vlastná značka z textu: malé písmená bez diakritiky, medzery a iné znaky → „-“ („Šatník“ → „satnik“, „Pod
 * strechou“ → „pod-strechou“); nič použiteľné → null.
 */
export function znackaZTextu(text: string): string | null {
  const z = norm(text.trim())
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return RE_ZNACKA.test(z) ? z : null
}

function znackyVyberu(v: VyberMiestnosti | null, out: Set<string>): void {
  if (!v) return
  if (v.druh === 'soZnackou' || v.druh === 'bezZnaciek') for (const z of v.znacky) out.add(z)
  else if (v.druh === 'prvaSoZnackou') out.add(v.znacka)
}

/**
 * Značky miestností, na ktoré definícia konfigurátora odkazuje: predvolené miestnosti dlaždíc (aj v detailoch kroku),
 * miestnosti výskytov rýchlych štartov a návrh množstva „podľa miestností so značkou“. Značky volieb („farebna“) nie.
 */
export function znackyMiestnostiDefinicie(def: DefiniciaKonfiguratora): Set<string> {
  const out = new Set<string>()
  for (const k of def.kroky) {
    for (const dl of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) {
      if (dl.mnozstvo.druh === 'miestnosti') znackyVyberu(dl.mnozstvo.predvoleneMiestnosti, out)
      if (dl.navrhMnozstva?.velicina === 'miestnostiSoZnackou' && dl.navrhMnozstva.znacka) out.add(dl.navrhMnozstva.znacka)
    }
  }
  for (const s of def.rychleStarty) for (const v of s.vyskyty) znackyVyberu(v.miestnosti, out)
  return out
}

/** Značky na výber pri šablóne: z definícií a zo šablón, zoradené podľa abecedy (slovensky). */
export function znackyNaVyber(definicie: readonly DefiniciaKonfiguratora[], sablony: readonly Pick<SablonaMiestnosti, 'znacky'>[]): string[] {
  const out = new Set<string>()
  for (const def of definicie) for (const z of znackyMiestnostiDefinicie(def)) out.add(z)
  for (const s of sablony) for (const z of s.znacky) out.add(z)
  return [...out].sort((a, b) => a.localeCompare(b, 'sk'))
}

// ---------------------------------------------------------------------------------------------------------------
// Výpočet plôch
// ---------------------------------------------------------------------------------------------------------------

/** Konštanta výpočtu z poľa: nezáporné číslo (m alebo m²), povinné. */
const poleKonstanty = (nazov: string, jednotka: string) =>
  z.string().transform((t, ctx): Cislo => {
    const v = cisloZTextu(t, 'mnozstvo')
    if (v.ok && v.hodnota !== null) return v.hodnota
    ctx.addIssue({ code: 'custom', message: `${nazov} musí byť nezáporné číslo v ${jednotka}, napríklad „1,6“.` })
    return z.NEVER
  })

export const vypocetMiestnostiFormularSchema = z.strictObject({
  plochaDveri: poleKonstanty('Plocha dverí', 'm²'),
  plochaOkna: poleKonstanty('Plocha okna', 'm²'),
  sirkaDveri: poleKonstanty('Šírka dverí', 'm'),
  vyskaDveri: poleKonstanty('Výška dverí', 'm'),
  vyskaMiestnosti: poleKonstanty('Predvolená výška miestnosti', 'm'),
})
export type VstupVypoctuMiestnosti = z.input<typeof vypocetMiestnostiFormularSchema>
export type PoliaVypoctuMiestnosti = VstupVypoctuMiestnosti

/** Konštanty v poradí formulára s popisom a jednotkou. */
export const POLIA_VYPOCTU: readonly { pole: keyof PoliaVypoctuMiestnosti; popis: string; jednotka: string; napoveda: string }[] = [
  { pole: 'plochaDveri', popis: 'Plocha dverí', jednotka: 'm²', napoveda: 'Odpočíta sa zo stien za každé dvere.' },
  { pole: 'plochaOkna', popis: 'Plocha okna', jednotka: 'm²', napoveda: 'Odpočíta sa zo stien za každé okno.' },
  { pole: 'sirkaDveri', popis: 'Šírka dverí', jednotka: 'm', napoveda: 'Sokel a obklad sa pri dverách prerušia.' },
  { pole: 'vyskaDveri', popis: 'Výška dverí', jednotka: 'm', napoveda: 'Obklad nad dverami sa ráta až od tejto výšky.' },
  { pole: 'vyskaMiestnosti', popis: 'Predvolená výška miestnosti', jednotka: 'm', napoveda: 'Miestnosť bez vlastnej výšky.' },
]

/** Konštanta do poľa („1,6“, „2“, „0,825“). */
export function konstantaDoPola(x: Cislo): string {
  return fcislo(x, 0, 3)
}

/** Polia formulára výpočtu z Nastavení. */
export function poliaVypoctu(v: VypocetMiestnostiSpravy['vypocet']): PoliaVypoctuMiestnosti {
  return {
    plochaDveri: konstantaDoPola(v.plochaDveri),
    plochaOkna: konstantaDoPola(v.plochaOkna),
    sirkaDveri: konstantaDoPola(v.sirkaDveri),
    vyskaDveri: konstantaDoPola(v.vyskaDveri),
    vyskaMiestnosti: konstantaDoPola(v.vyskaMiestnosti),
  }
}
