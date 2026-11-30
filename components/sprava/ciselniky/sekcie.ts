/**
 * Veta po uložení sekcie šablóny (kolo k23 b-A2): kde sa premenovala – v cenníku (počet položiek) a v krokoch definície
 * konfigurátora. Čistá funkcia.
 */
import { vKonfiguratore } from '@/lib/agent/texty'
import { plural } from '@/lib/kalkulacia/format'

/** „A“, „A a B“, „A, B a C“. */
const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x[x.length - 1]}`)

/**
 * „Sekcia je uložená ako „Upratovanie a doprava“. V cenníku sa premenovala pri 3 položkách a v Stavbe – práca v kroku
 * Na záver.“ – bez položiek „V Stavbe – práca sa premenovala v kroku Na záver.“, bez krokov ako doteraz.
 */
export function vetaPremenovaniaSekcie(nazov: string, polozky: number, konfigurator: string, kroky: readonly string[]): string {
  const konf = vKonfiguratore(konfigurator)
  const vKrokoch = `${kroky.length === 1 ? 'v kroku' : 'v krokoch'} ${zoznam(kroky)}`
  const vCenniku = `pri ${plural(polozky, 'položke', 'položkách', 'položkách')}`
  const kde =
    polozky > 0 && kroky.length > 0
      ? ` V cenníku sa premenovala ${vCenniku} a ${konf} ${vKrokoch}.`
      : polozky > 0
        ? ` V cenníku sa premenovala aj ${vCenniku}.`
        : kroky.length > 0
          ? ` ${konf.charAt(0).toLocaleUpperCase('sk')}${konf.slice(1)} sa premenovala ${vKrokoch}.`
          : ''
  return `Sekcia je uložená ako „${nazov}“.${kde}`
}
