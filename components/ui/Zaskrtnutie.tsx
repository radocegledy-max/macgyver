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
 * akcent s bielou fajkou. Cieľ dotyku je celý obal 44 × 44 px (`label`) – klik kamkoľvek v ňom prepne.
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
    <label className={cx('relative inline-grid size-11 shrink-0 cursor-pointer place-items-center has-[:disabled]:cursor-default', className)}>
      <input
        ref={ref}
        type="checkbox"
        aria-label={popis}
        data-rz={rz}
        {...rest}
        className={cx(
          'peer col-start-1 row-start-1 size-[22px] cursor-pointer appearance-none rounded-[7px] bg-card shadow-[inset_0_0_0_1.5px_var(--color-zaskrtnutie)] transition-[background-color,box-shadow] duration-150',
          'checked:bg-accent checked:shadow-none hover:shadow-[inset_0_0_0_1.5px_var(--color-accent)] checked:hover:bg-accent-hover',
          'disabled:cursor-default disabled:opacity-50',
        )}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width={13}
        height={13}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none col-start-1 row-start-1 text-na-akcente opacity-0 peer-checked:opacity-100"
      >
        <path d="m5 12 5 5 9-10" />
      </svg>
    </label>
  )
}
