import { useId, type HTMLAttributes, type ReactNode, type Ref } from 'react'
import { cx } from '@/components/ui/cx'
import { NADPIS_CASTI } from '@/components/ui/Nadpisy'

/**
 * Spoločné prvky nastavovacích obrazoviek (Firmy a ponuka, AI, nastavenie konfigurátora, Môj účet, sprievodca) vo
 * Vzhľade B (§2, §4.7, §4.8) – v tom istom systéme ako spoločné prvky Správy (`components/sprava/prvky.tsx`):
 * **časť s boxom** (nadpis časti 18 px / 800 a tichá veta nad boxom, box = biela plocha, rámik 1 px, polomer 12 px),
 * jeho telo (odsadenie 20 px) a **pätka formulára** `PataFormulara` z components/ui (linka `line-2`, stav vľavo, Uložiť vpravo, „Neuložené
 * zmeny“, riadok stavu), riadok „popis – hodnota“ a tiché upozornenie. Polia sú `Pole` / `TextovePole` / `VyberPola`
 * z components/ui (štítok nad poľom). Široké obrazovky dávajú vedľajšie časti do úzkeho stĺpca vpravo
 * (`STLPCE_NASTAVENI`, ako Ponuka od 1 280 px).
 *
 * ```tsx
 * <BoxCasti id="udaje-firmy" nadpis="Údaje firmy" popis="Hlavička a päta každej ponuky.">
 *   <form aria-label="Údaje firmy" onSubmit={…}>
 *     <TeloBoxu className="grid gap-5">…polia…</TeloBoxu>
 *     <PataFormulara tlacidlo="Uložiť údaje firmy" hlasenie={h} zmenene={z} />
 *   </form>
 * </BoxCasti>
 * ```
 */

/** Hlavný a úzky vedľajší stĺpec nastavovacej obrazovky (od 1 280 px vedľa seba, inak pod sebou). */
export const STLPCE_NASTAVENI = 'grid items-start gap-x-5 gap-y-8 xl:grid-cols-[minmax(0,1fr)_340px]'

/** Šírka formulárového boxu v jednom stĺpci (polia nie sú cez celú šírku obsahu). */
export const SIRKA_FORMULARA = 'max-w-[760px]'

export type BoxCastiProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** nadpis časti (18 px / 800) – zároveň prístupný názov sekcie */
  nadpis: ReactNode
  /** jedna tichá veta pod nadpisom */
  popis?: ReactNode
  /** vpravo od nadpisu (prepínač, vedľajšie tlačidlo); na úzkej obrazovke pod ním */
  akcie?: ReactNode
  /** úroveň nadpisu (v záložke alebo pod `h2` obrazovky `h3`) */
  uroven?: 2 | 3
  /** obsah boxu: `TeloBoxu` (+ `PataFormulara` z components/ui), tabuľka od okraja po okraj alebo formulár s nimi; bez neho iba nadpis */
  children?: ReactNode
  ref?: Ref<HTMLElement>
}

/**
 * Časť nastavení: nadpis (18 px / 800), tichá veta a akcie nad boxom, pod nimi box s obsahom. Box obsah orezáva do
 * polomeru (hlavička tabuľky hore, pätka dole); ponuka ⋯ (`PonukaAkcii`) je `fixed`, box ju neoreže.
 * Obsah dodáva vlastné odsadenie (`TeloBoxu`), aby tabuľka a pätka formulára išli od okraja po okraj boxu.
 */
export function BoxCasti({ nadpis, popis, akcie, uroven = 2, children, className, ref, ...rest }: BoxCastiProps) {
  const id = useId()
  const Nadpis = uroven === 2 ? 'h2' : 'h3'
  return (
    <section ref={ref} aria-labelledby={`${id}-n`} className={cx('min-w-0 scroll-mt-24', className)} {...rest}>
      <div className={cx(akcie !== undefined && 'flex flex-wrap items-end justify-between gap-x-6 gap-y-3')}>
        <div className="min-w-0 max-w-3xl">
          <Nadpis id={`${id}-n`} className={NADPIS_CASTI}>
            {nadpis}
          </Nadpis>
          {popis && <p className="mt-1 text-[13px] font-medium text-ink-2">{popis}</p>}
        </div>
        {akcie !== undefined && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{akcie}</div>}
      </div>
      {children !== undefined && <div className="mt-3.5 overflow-hidden rounded-card border border-line bg-card">{children}</div>}
    </section>
  )
}

const ODSADENIE_HORE = { 0: 'pt-0', 2: 'pt-2', 3: 'pt-3', 4: 'pt-4', 5: 'pt-5' } as const

export type TeloBoxuProps = HTMLAttributes<HTMLDivElement> & {
  /** odsadenie hore v jednotkách 4 px (predvolene 20 px) */
  hore?: keyof typeof ODSADENIE_HORE
  /** odsadenie dole 20 px (bez neho 0 – pod telom je ďalšia časť boxu) */
  dole?: boolean
}

/**
 * Telo boxu časti: odsadenie 20 px. Zvislé odsadenie sa mení iba cez `hore` a `dole` (`cx` triedy nenahrádza –
 * `className` je iba na doplnky ako mriežka alebo šírka).
 */
export function TeloBoxu({ hore = 5, dole = true, className, ...rest }: TeloBoxuProps) {
  return <div className={cx('px-5', ODSADENIE_HORE[hore], dole ? 'pb-5' : 'pb-0', className)} {...rest} />
}

/** Riadok „popis – hodnota“ (stav AI, súhrny) s linkou pod sebou. */
export function RiadokUdaja({ popis, children, className }: { popis: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-line py-3 last:border-b-0', className)}>
      <dt className="text-sm text-ink-2">{popis}</dt>
      <dd className="text-[15px] font-semibold text-ink">{children}</dd>
    </div>
  )
}

/** Tiché upozornenie (chýbajúce údaje firmy, AI vypnutá) – plocha upozornenia, tmavý text. */
export function Upozornenie({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-warn-soft px-4 py-3 text-[14px] font-medium text-warn-ink', className)}>{children}</div>
}
