import { useId, type FormEventHandler, type HTMLAttributes, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'

/**
 * Spoločné prvky obrazoviek Správy v pokojnom vzhľade Konceptu 3 (§2, §4.7): časť stránky s nadpisom (dlhé formuláre
 * sa delia nadpismi častí, nie kartami), tabuľka (hlavička malým sivým textom, riadky s linkou, široká tabuľka sa
 * posúva vo vlastnom boxe), zaškrtávacie pole s vetou, pätka formulára (Uložiť · Neuložené zmeny · stav) a tichý
 * prázdny stav. Polia sú `Pole`, `VyberPola`, `TextovePole` z components/ui.
 */

// ---------------------------------------------------------------------------------------------------------------
// Časť stránky
// ---------------------------------------------------------------------------------------------------------------

export type CastSpravyProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** nadpis časti (h2, 18 px / 700) */
  nadpis: ReactNode
  /** jedna veta pod nadpisom */
  popis?: ReactNode
  /** tlačidlá vpravo od nadpisu (na mobile pod ním) */
  akcie?: ReactNode
  /** úroveň nadpisu – v paneli alebo záložke `h3` */
  uroven?: 2 | 3
  children?: ReactNode
}

/**
 * Časť stránky Správy: nadpis (18 px / 700), voliteľná veta a obsah. Časti za sebou oddeľuje medzera 40 px (prvá
 * bez nej) – žiadna karta okolo.
 */
export function CastSpravy({ nadpis, popis, akcie, uroven = 2, children, className, ...rest }: CastSpravyProps) {
  const id = useId()
  const Nadpis = uroven === 2 ? 'h2' : 'h3'
  return (
    <section aria-labelledby={`${id}-n`} className={cx('mt-10 scroll-mt-24 first:mt-0', className)} {...rest}>
      <div className={cx(akcie !== undefined && 'flex flex-wrap items-end justify-between gap-x-6 gap-y-3')}>
        <div className="min-w-0 max-w-2xl">
          <Nadpis id={`${id}-n`} className="text-lg font-bold leading-7 text-ink">
            {nadpis}
          </Nadpis>
          {popis && <p className="mt-1 text-sm text-ink-2">{popis}</p>}
        </div>
        {akcie !== undefined && <div className="flex flex-wrap items-center gap-2">{akcie}</div>}
      </div>
      {children !== undefined && <div className="mt-4">{children}</div>}
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Tabuľka
// ---------------------------------------------------------------------------------------------------------------

/** Triedy tabuliek Správy: hlavička malým sivým textom, riadky s linkou nad sebou, linka pod poslednou. */
export const TABULKA = {
  /** `<table>` */
  tabulka: 'w-full border-collapse border-b border-line text-left text-[15px]',
  /** `<th scope="col">` v hlavičke */
  hlavicka: 'px-3 pb-2 align-bottom text-[13px] font-medium text-ink-2 first:pl-1 last:pr-1',
  /** riadok tela */
  riadok: 'border-t border-line',
  /** bunka tela */
  bunka: 'px-3 py-3 align-middle first:pl-1 last:pr-1',
  /** číselná bunka (zarovnaná vpravo, tabulárne číslice) */
  cislo: 'text-right num',
} as const

export type BoxTabulkyProps = HTMLAttributes<HTMLDivElement> & {
  /** prístupný názov posuvnej oblasti (napr. „Položky cenníka“) */
  nazov: string
  children: ReactNode
}

/**
 * Box širokej tabuľky: posúva sa vodorovne sám (stránka nepretečie), dá sa naň dostať klávesom Tab a posúvať šípkami
 * (WCAG 2.1.1), má prístupný názov. Je `relative`, aby texty `sr-only` (absolútne) v bunkách nerozťahovali stránku.
 */
export function BoxTabulky({ nazov, children, className, ...rest }: BoxTabulkyProps) {
  return (
    <div role="region" aria-label={nazov} tabIndex={0} className={cx('relative -mx-1 overflow-x-auto px-1 focus-visible:outline-offset-0', className)} {...rest}>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Formulár
// ---------------------------------------------------------------------------------------------------------------

export type ZaskrtnutieProps = {
  popis: ReactNode
  /** veta pod popisom (`aria-describedby`) */
  napoveda?: ReactNode
  checked: boolean
  onChange: (zapnute: boolean) => void
  disabled?: boolean
  className?: string
  rz?: string
}

/** Zaškrtávacie pole s popisom a tichou vetou pod ním (cieľ dotyku 44 px). */
export function Zaskrtnutie({ popis, napoveda, checked, onChange, disabled, className, rz }: ZaskrtnutieProps) {
  const id = useId()
  return (
    <div className={cx('flex gap-3', className)} data-rz={rz}>
      <span className="grid size-11 shrink-0 place-items-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.currentTarget.checked)}
          aria-describedby={napoveda ? `${id}-n` : undefined}
          className="size-5 accent-accent disabled:opacity-50"
        />
      </span>
      <span className="min-w-0 py-2.5">
        <label htmlFor={id} className="block text-[15px] font-semibold leading-6 text-ink">
          {popis}
        </label>
        {napoveda && (
          <span id={`${id}-n`} className="mt-0.5 block text-sm text-ink-2">
            {napoveda}
          </span>
        )}
      </span>
    </div>
  )
}

export type PataFormularaProps = {
  /** text hlavného tlačidla (Uložiť …) */
  tlacidlo: ReactNode
  hlasenie: Hlasenie | null
  /** formulár má neuložené zmeny */
  zmenene?: boolean
  /** ďalšie tlačidlá vedľa (Vrátiť, Zrušiť) */
  dalsie?: ReactNode
  /** vzhľad tlačidla – v Správe najčastejšie vedľajšie (hlavné čierne je jedno na obrazovke) */
  variant?: 'primary' | 'secondary'
}

/** Pätka formulára: Uložiť, „Neuložené zmeny“ a riadok stavu. Tlačidlo počas ukladania nereaguje. */
export function PataFormulara({ tlacidlo, hlasenie, zmenene = false, dalsie, variant = 'primary' }: PataFormularaProps) {
  const pracuje = hlasenie?.druh === 'pracuje'
  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
          {tlacidlo}
        </Button>
        {dalsie}
        {zmenene && (
          <span className="text-sm font-medium text-warn-ink" data-rz="neulozene">
            Neuložené zmeny
          </span>
        )}
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </>
  )
}

export type FormularSpravyProps = Omit<HTMLAttributes<HTMLFormElement>, 'onSubmit'> & {
  onSubmit: FormEventHandler<HTMLFormElement>
  children: ReactNode
}

/** Formulár Správy v jednom stĺpci (najviac 640 px), bez natívnej validácie (hlášky pri poliach). */
export function FormularSpravy({ className, children, ...rest }: FormularSpravyProps) {
  return (
    <form noValidate className={cx('max-w-2xl', className)} {...rest}>
      {children}
    </form>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Prázdny stav
// ---------------------------------------------------------------------------------------------------------------

/** Tichý prázdny stav: veta (a voliteľne čin) na ploche `card-2`. */
export function PrazdnySpravy({ nadpis, text, children, className, rz }: { nadpis?: ReactNode; text?: ReactNode; children?: ReactNode; className?: string; rz?: string }) {
  return (
    <div role="status" className={cx('rounded-card bg-card-2 px-[18px] py-4', className)} data-rz={rz}>
      {nadpis && <p className="font-semibold text-ink">{nadpis}</p>}
      {text && <p className={cx('text-sm text-ink-2', nadpis ? 'mt-1' : undefined)}>{text}</p>}
      {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}
