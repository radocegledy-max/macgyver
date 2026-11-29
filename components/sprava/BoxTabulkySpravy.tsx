'use client'

import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { BoxTabulky as BoxTabulkyB } from '@/components/ui/Tabulka'

export type BoxTabulkyProps = HTMLAttributes<HTMLDivElement> & {
  /** prístupný názov posuvnej oblasti (napr. „Tabuľka položiek cenníka“) */
  nazov: string
  children: ReactNode
  /** najmenšia šírka obsahu – pod ňou sa tabuľka posúva vo vlastnom boxe (px) */
  minSirka?: number
  /** pätka boxu pod tabuľkou (stránkovanie, tiché činy) – neposúva sa s tabuľkou */
  pata?: ReactNode
}

/**
 * Výška posuvnej oblasti, keď tabuľka pokračuje vpravo (vidno iba časť), inak null – sleduje posun aj zmenu veľkosti
 * oblasti a obsahu (nová strana, iná šírka okna).
 */
function useNaznakPosunu(box: RefObject<HTMLDivElement | null>): number | null {
  const [vyska, setVyska] = useState<number | null>(null)
  useEffect(() => {
    const oblast = box.current?.querySelector<HTMLElement>(':scope > [role="region"]')
    if (!oblast) return
    const zmeraj = () => {
      const vpravo = oblast.scrollLeft + oblast.clientWidth < oblast.scrollWidth - 1
      setVyska(vpravo ? oblast.clientHeight : null)
    }
    zmeraj()
    oblast.addEventListener('scroll', zmeraj, { passive: true })
    const pozorovatel = new ResizeObserver(zmeraj)
    pozorovatel.observe(oblast)
    if (oblast.firstElementChild) pozorovatel.observe(oblast.firstElementChild)
    return () => {
      oblast.removeEventListener('scroll', zmeraj)
      pozorovatel.disconnect()
    }
  }, [box])
  return vyska
}

/**
 * Box tabuľky Správy = `BoxTabulky` z components/ui (predloha `.box`: biela plocha, rámik 1 px, polomer 12 px,
 * vodorovný posun vo vlastnom boxe, `pata` pod tabuľkou) s posuvnou oblasťou ako zastávkou klávesu Tab s názvom
 * (`zastavka` = `nazov`, `role="region"`, WCAG 2.1.1). Pri focuse oblasti dostane obrys celý box (vnútri by ho orezal
 * polomer). Box je `relative` – texty `sr-only` (absolútne) v bunkách stránku nerozťahujú.
 *
 * Kolo k20 C8: keď tabuľka pokračuje vpravo, má pravý okraj posuvnej oblasti tichý prechod do plochy boxu a v riadku
 * hlavičky malú šípku v krúžku (`naznak-posunu`); po posune na koniec zmizne. Kliky prechádzajú
 * (`pointer-events-none`), čítačky ho nevidia (oblasť má názov a posúva sa klávesmi). `className` dostane obal
 * (okraje, `@container` pre stĺpce podľa šírky boxu).
 */
export function BoxTabulky({ nazov, children, minSirka, pata, className, ...rest }: BoxTabulkyProps) {
  const box = useRef<HTMLDivElement>(null)
  const vyska = useNaznakPosunu(box)
  return (
    <div className={cx('relative', className)}>
      <BoxTabulkyB
        ref={box}
        zastavka={nazov}
        minSirka={minSirka}
        pata={pata}
        className="relative has-[>[role=region]:focus-visible]:outline-2 has-[>[role=region]:focus-visible]:outline-offset-2 has-[>[role=region]:focus-visible]:outline-focus"
        {...rest}
      >
        {children}
      </BoxTabulkyB>
      {vyska !== null && (
        <span
          aria-hidden="true"
          data-rz="naznak-posunu"
          className={cx('pointer-events-none absolute right-px top-px w-12 rounded-tr-[11px] bg-linear-to-l from-card to-transparent', !pata && 'rounded-br-[11px]')}
          style={{ height: vyska }}
        >
          {/* šípka v riadku hlavičky – vidno ju, aj keď je pri okraji v riadkoch prázdne miesto */}
          <span className="absolute right-1.5 top-2.5 grid size-6 place-items-center rounded-full bg-card text-ink-2 ramik-pola">
            <Icon name="chevron" size={14} strokeWidth={2.4} />
          </span>
        </span>
      )}
    </div>
  )
}
