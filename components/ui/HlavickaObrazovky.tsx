import type { ReactNode } from 'react'
import { cx } from './cx'

export type HlavickaObrazovkyProps = {
  /** tichý riadok nad nadpisom (14 px / 600, `ink-2`), napr. „09 Batérie a sanita · krok 3 z 7“ – môže byť aj tlačidlo */
  nadtitul?: ReactNode
  /** nadpis obrazovky – otázka alebo úloha (`h1`, 30 px / 700) */
  nadpis: ReactNode
  /** jedna veta pod nadpisom (`ink-2`) */
  popis?: ReactNode
  /** vpravo od nadpisu (napr. hlavné tlačidlo „Nová zákazka“); na mobile sa zalomí pod nadpis */
  akcie?: ReactNode
  /** id nadpisu (pre `aria-labelledby` sekcie) */
  id?: string
  className?: string
}

/**
 * Hlavička obrazovky Konceptu 3 (predloha `.h1`, `.sub`): voliteľný tichý riadok, nadpis 30 px / 700 s riadkovaním
 * 1,2 a jedna veta pod ním. Jedna otázka alebo úloha na obrazovku (§1).
 *
 * ```tsx
 * <HlavickaObrazovky nadpis="Čo sa bude v tejto zákazke robiť?" popis="Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr." />
 * <HlavickaObrazovky nadpis="Zákazky" akcie={<Button>Nová zákazka</Button>} />
 * ```
 */
export function HlavickaObrazovky({ nadtitul, nadpis, popis, akcie, id, className }: HlavickaObrazovkyProps) {
  const text = (
    <div className="min-w-0">
      {nadtitul && <div className="mb-1.5 text-sm font-semibold text-ink-2">{nadtitul}</div>}
      <h1 id={id} className="text-[30px] font-bold leading-[1.2] tracking-[-0.01em] text-ink">
        {nadpis}
      </h1>
      {popis && <p className="mt-2 text-base text-ink-2">{popis}</p>}
    </div>
  )
  if (!akcie) return <header className={className}>{text}</header>
  return (
    <header className={cx('flex flex-wrap items-center justify-between gap-4', className)}>
      {text}
      <div className="flex flex-wrap items-center gap-3">{akcie}</div>
    </header>
  )
}
