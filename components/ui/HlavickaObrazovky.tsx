import type { ReactNode } from 'react'
import { RiadokRamu } from '@/components/ram/RiadokRamu'

export type HlavickaObrazovkyProps = {
  /**
   * Tichý kontext v prvom riadku obsahu (13 px, `ink-2`), napr. „Skladanie · konfigurátor 1 z 3“ alebo odkaz „‹ Zákazky“.
   * Bez neho kontext podľa trasy (krok zákazky, časť Správy). Vpravo v tom istom riadku sú nástroje rámu (Asistent,
   * Vrátiť zmenu, Hľadať).
   */
  nadtitul?: ReactNode
  /** nadpis obrazovky – otázka alebo úloha (`h1`, 30 px / 800, −0,02 em) */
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
 * Hlavička obrazovky Vzhľadu B (§3, predloha): **prvý riadok obsahu** (`RiadokRamu` – tichý kontext vľavo; Asistent,
 * Vrátiť zmenu a Hľadať vpravo), pod ním nadpis 30 px / 800 a jedna veta. Akcie (najviac jedno hlavné tlačidlo) stoja
 * vpravo od nadpisu. Mimo rámu aplikácie (prihlásenie, 404) prvý riadok nie je – iba nadpis a veta.
 *
 * ```tsx
 * <HlavickaObrazovky nadpis="Čo sa bude v tejto zákazke robiť?" popis="Vyberte konfigurátory. Ďalšie pridáte kedykoľvek neskôr." />
 * <HlavickaObrazovky nadpis="Zákazky" akcie={<Button>Nová zákazka</Button>} />
 * <HlavickaObrazovky nadtitul={<Link href="/zakazky">‹ Zákazky</Link>} nadpis={z.nazov} popis="2026-003 · rozpracovaná" />
 * ```
 */
export function HlavickaObrazovky({ nadtitul, nadpis, popis, akcie, id, className }: HlavickaObrazovkyProps) {
  const text = (
    <div className="min-w-0">
      <h1 id={id} className="text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink">
        {nadpis}
      </h1>
      {popis && <p className="mt-1.5 text-base font-medium text-ink-2">{popis}</p>}
    </div>
  )
  return (
    <header className={className}>
      <RiadokRamu kontext={nadtitul} />
      {akcie ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          {text}
          <div className="flex flex-wrap items-center gap-2">{akcie}</div>
        </div>
      ) : (
        <div className="mt-1">{text}</div>
      )}
    </header>
  )
}
