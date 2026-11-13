'use client'

import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'

export type Zalozka<K extends string> = { kluc: K; nazov: ReactNode }

export type ZalozkyProps<K extends string> = {
  /** prístupný názov zoznamu záložiek („Nastavenie konfigurátora“) */
  nazov: string
  zalozky: readonly Zalozka<K>[]
  /** vybraná záložka */
  aktivna: K
  /** výber záložky (klik, Enter, Medzera) */
  onVyber: (kluc: K) => void
  /** základ id (`useId`) – záložka má id `${zaklad}-z-${kluc}`, panel `${zaklad}-p-${kluc}` (`idPanelaZalozky`) */
  zaklad: string
  className?: string
}

/** Id panela záložky (`role="tabpanel"`, `aria-labelledby` = id záložky). */
export function idPanelaZalozky(zaklad: string, kluc: string): string {
  return `${zaklad}-p-${kluc}`
}

/** Id záložky (tlačidla) – pre `aria-labelledby` panela. */
export function idZalozky(zaklad: string, kluc: string): string {
  return `${zaklad}-z-${kluc}`
}

/**
 * Záložky Konceptu 3 (vzor WAI-ARIA „tabs“ s ručnou aktiváciou – panel sa môže načítavať zo servera): tiché texty
 * v riadku s linkou pod sebou, vybraná je čierna s čiarou 2 px. Šípky ← → (dookola), Home a End presúvajú focus,
 * Enter alebo Medzera záložku vyberie; Tab ide z vybranej záložky rovno do panela. Na úzkej obrazovke sa riadok
 * zalomí (nič sa neschová za posun).
 *
 * ```tsx
 * const id = useId()
 * <Zalozky nazov="Nastavenie konfigurátora" zaklad={id} zalozky={Z} aktivna={z} onVyber={setZ} />
 * <div role="tabpanel" id={idPanelaZalozky(id, z)} aria-labelledby={idZalozky(id, z)} tabIndex={0}>…</div>
 * ```
 */
export function Zalozky<K extends string>({ nazov, zalozky, aktivna, onVyber, zaklad, className }: ZalozkyProps<K>) {
  const zoznam = useRef<HTMLDivElement>(null)
  // záložka, ktorá berie Tab (roving tabindex): vybraná, po šípkach tá, na ktorej je focus
  const [fokus, setFokus] = useState<K | null>(null)
  const sTabom = fokus ?? aktivna

  const klaves = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = zalozky.length
    const ciel = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (ciel === null) return
    e.preventDefault()
    const z = zalozky[ciel]
    if (!z) return
    setFokus(z.kluc)
    zoznam.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(idZalozky(zaklad, z.kluc))}`)?.focus()
  }

  return (
    <div ref={zoznam} role="tablist" aria-label={nazov} className={cx('flex flex-wrap gap-x-6 border-b border-line', className)}>
      {zalozky.map((z, i) => {
        const vybrana = z.kluc === aktivna
        return (
          <button
            key={z.kluc}
            type="button"
            role="tab"
            id={idZalozky(zaklad, z.kluc)}
            aria-selected={vybrana}
            aria-controls={idPanelaZalozky(zaklad, z.kluc)}
            tabIndex={z.kluc === sTabom ? 0 : -1}
            onClick={() => {
              setFokus(null)
              if (!vybrana) onVyber(z.kluc)
            }}
            onKeyDown={(e) => klaves(e, i)}
            onBlur={(e) => {
              if (!zoznam.current?.contains(e.relatedTarget as Node | null)) setFokus(null)
            }}
            className={cx(
              '-mb-px inline-flex min-h-12 items-center whitespace-nowrap border-b-2 text-[15px] font-semibold transition-colors duration-150',
              vybrana ? 'border-ink text-ink' : 'border-transparent text-ink-2 hover:text-ink',
            )}
          >
            {z.nazov}
          </button>
        )
      })}
    </div>
  )
}
