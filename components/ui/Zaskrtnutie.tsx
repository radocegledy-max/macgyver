import type { ComponentProps, Ref } from 'react'
import { cx } from './cx'

export type ZaskrtnutieProps = Omit<ComponentProps<'input'>, 'type' | 'className' | 'children' | 'aria-label'> & {
  /**
   * Prístupný názov (pole nemá viditeľný štítok – je v riadku tabuľky): názov veci, ktorej sa výber týka, napr.
   * „Penetrovanie maliarske, steny“ alebo „V ponuke – Penetrovanie maliarske, steny“. Čítačka k nemu povie
   * „začiarkavacie políčko, začiarknuté / nezačiarknuté“ – stav do názvu nepíš.
   */
  popis: string
  /** triedy obalu (cieľ dotyku 44 × 44 px) */
  className?: string
  /** `data-rz` pre testy (na `input`) */
  rz?: string
  ref?: Ref<HTMLInputElement>
}

/**
 * Zaškrtnutie Vzhľadu B (§4.4, predloha `.ck` / `.ckb`): **natívny checkbox** s vlastným vzhľadom – štvorec 22 px,
 * polomer 7 px; prázdny = biela plocha s rámikom 1,5 px (`zaskrtnutie`, ≥ 3 : 1 – WCAG 1.4.11), zaškrtnutý = plný
 * akcent s fajkou (vzhľad má každý `input[type="checkbox"]` v aplikácii – app/globals.css; checkbox so štítkom vedľa
 * stačí dať do `label`). Tento prvok je checkbox bez viditeľného štítku (riadok tabuľky): cieľ dotyku je celý obal
 * 44 × 44 px (`label`) – klik kamkoľvek v ňom prepne; podporuje aj `indeterminate` (cez `ref`).
 *
 * Prečo checkbox a nie tlačidlo s `aria-pressed` (ako v predlohe): výber položky do ponuky je stav „vybraná /
 * nevybraná“, nie čin – čítačka oznámi stav sama, názov sa pri prepnutí nemení (pri `aria-pressed` by „Pridať X“ /
 * „Odobrať X“ menili názov aj stav naraz), Medzera ho prepne a funguje aj vo formulári. Focus = globálny obrys
 * akcentom okolo štvorca.
 *
 * Ovládaj ho ako bežný checkbox: `checked` + `onChange` (prípadne `disabled` pre rolu Len na čítanie).
 *
 * ```tsx
 * <Zaskrtnutie popis={polozka.nazov} checked={vybrana} onChange={(e) => e.target.checked ? pridaj() : odober()} />
 * <Zaskrtnutie popis={`Vybrať – ${p.nazov}`} checked={v} onChange={…} disabled={!upravy} />
 * ```
 */
export function Zaskrtnutie({ popis, className, rz, ref, ...rest }: ZaskrtnutieProps) {
  return (
    <label className={cx('inline-grid size-11 shrink-0 cursor-pointer place-items-center has-[:disabled]:cursor-default', className)}>
      <input ref={ref} type="checkbox" aria-label={popis} data-rz={rz} {...rest} />
    </label>
  )
}
