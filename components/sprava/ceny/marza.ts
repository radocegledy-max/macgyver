/**
 * Marža pri prirážke v Správe (kolo k25, R2): aplikácia ráta prirážku na nákup (predaj = nákup × (1 + prirážka)); kto
 * rozmýšľa v marži, vidí pri každej prirážke aj maržu z predaja – „prirážka 25 % · marža 20 %“. Maržu počíta
 * `marzaZPrirazky` (lib/kalkulacia/marza.ts), tu sú iba texty – aj naživo z textu poľa, kým ho správca píše.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { NB, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { marzaZPrirazky } from '@/lib/kalkulacia/marza'
import { podielZPercent } from '@/lib/sprava/vstupy'

/** Najvyššia prirážka v poliach Správy (1 000 % – ako schémy prirážok konfigurátora a položky). */
const MAX_PRIRAZKA_PERCENT = 1000

/** Podiel v percentách na 0 – 2 desatinné miesta: „20 %“, „9,09 %“, „16,67 %“. */
export function percenta(podiel: Cislo): string {
  return `${prirazkaVPoli(podiel)}${NB}%`
}

/** „marža 20 %“; bez prirážky (null) alebo pri prirážke −100 % (predaj 0) null. */
export function textMarze(prirazka: Cislo | null): string | null {
  const m = prirazka === null ? null : marzaZPrirazky(prirazka)
  return m === null ? null : `marža ${percenta(m)}`
}

/** „prirážka 25 % · marža 20 %“ (prirážka −100 % bez marže). */
export function textPrirazkyAMarze(prirazka: Cislo): string {
  const marza = textMarze(prirazka)
  return marza ? `prirážka ${percenta(prirazka)} · ${marza}` : `prirážka ${percenta(prirazka)}`
}

/** Prirážka z textu poľa v % („25“, „12,5“, „25 %“) → podiel; prázdne, záporné alebo neplatné číslo → null. */
export function prirazkaZPola(text: string): Cislo | null {
  const v = podielZPercent(text.replace(/%/g, ''), MAX_PRIRAZKA_PERCENT)
  return v.ok ? v.hodnota : null
}

/**
 * Marža pri poli prirážky naživo: z čísla, ktoré správca práve píše; prázdne pole = `zastupna` (spoločná hodnota,
 * ktorú pole vtedy znamená). Neplatné číslo alebo bez hodnoty → null (pri poli nič). „marža z predaja 20 %“.
 */
export function marzaPola(text: string, zastupna: Cislo | null = null): string | null {
  const prirazka = text.trim() === '' ? zastupna : prirazkaZPola(text)
  const marza = textMarze(prirazka)
  return marza ? marza.replace(/^marža /, 'marža z predaja ') : null
}

/** Krátka marža pod poľom v riadku tabuľky: „marža 20 %“ (prázdne pole = zástupná hodnota). */
export function marzaVRiadku(text: string, zastupna: Cislo | null = null): string | null {
  return textMarze(text.trim() === '' ? zastupna : prirazkaZPola(text))
}
