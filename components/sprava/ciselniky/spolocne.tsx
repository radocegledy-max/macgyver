import { useId, type ComponentProps, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'

/**
 * Spoločné prvky obrazoviek Správy Dodávatelia, Číselníky, Konfigurátory a História zmien – poskladané z prvkov
 * dizajnu: pole so štítkom ako v Nastaveniach (box `h-11 rounded-xl bg-card-2`, Main:298–303) s hláškou pri poli ako
 * v Sprievodcovi (červený obrys, `aria-invalid` + `aria-describedby`), výber ako „Triediť“ v Prehľade zákaziek a
 * hlavička stĺpcov ako tabuľka modulov Zhrnutia (Main:1453).
 */

/** Výber (zákazka, konfigurátor, filter) ako „Triediť“ v Prehľade zákaziek. */
export const VYBER = 'h-11 min-w-0 max-w-full rounded-2xl bg-card px-3 text-sm font-medium elev-card'

/** Výber na sivom podklade (vnútri karty). */
export const VYBER_V_KARTE = 'h-11 min-w-0 max-w-full rounded-xl bg-card-2 px-3 text-sm font-medium'

/** Hlavička stĺpcov zoznamu (od `bp` px, inak skrytá – riadky majú vlastné popisy). */
export const HLAVICKA_STLPCOV = 'hidden items-end gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3'

const BOX =
  'mt-1 flex h-11 items-center gap-1.5 rounded-xl px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus'

/** Pole so štítkom, jednotkou, nápovedou a hláškou pri poli (`chyba`). */
export function PoleSpravy({
  popis,
  jednotka,
  napoveda,
  chyba,
  naSivom = false,
  className,
  ...rest
}: Omit<ComponentProps<'input'>, 'className' | 'id'> & {
  popis: ReactNode
  jednotka?: ReactNode
  napoveda?: ReactNode
  chyba?: string | null
  /** pole na sivom podklade (úprava riadku) – biely box */
  naSivom?: boolean
  className?: string
}) {
  const id = useId()
  const popisy = [chyba ? `${id}-c` : null, napoveda ? `${id}-n` : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs text-ink-2">
        {popis}
      </label>
      <span className={cx(BOX, naSivom ? 'bg-card' : 'bg-card-2', chyba && 'ring-2 ring-inset ring-error')}>
        <input
          id={id}
          autoComplete="off"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={popisy}
          {...rest}
          className="w-full min-w-0 bg-transparent text-sm focus-visible:outline-none"
        />
        {jednotka !== undefined && <span className="shrink-0 text-sm text-ink-2">{jednotka}</span>}
      </span>
      {chyba && (
        <p id={`${id}-c`} className="mt-1 text-xs font-medium text-error">
          {chyba}
        </p>
      )}
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </div>
  )
}

/** Viacriadkové pole (poznámka, texty ponuky) s hláškou pri poli; `naSivom` = biely box na sivom podklade. */
export function TextSpravy({
  popis,
  napoveda,
  chyba,
  naSivom = false,
  className,
  ...rest
}: Omit<ComponentProps<'textarea'>, 'className' | 'id'> & { popis: ReactNode; napoveda?: ReactNode; chyba?: string | null; naSivom?: boolean; className?: string }) {
  const id = useId()
  const popisy = [chyba ? `${id}-c` : null, napoveda ? `${id}-n` : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs text-ink-2">
        {popis}
      </label>
      <textarea
        id={id}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={popisy}
        {...rest}
        className={cx('mt-1 block min-h-11 w-full resize-y rounded-xl px-3 py-2.5 text-sm leading-5', naSivom ? 'bg-card' : 'bg-card-2', chyba && 'ring-2 ring-inset ring-error')}
      />
      {chyba && (
        <p id={`${id}-c`} className="mt-1 text-xs font-medium text-error">
          {chyba}
        </p>
      )}
      {napoveda && (
        <p id={`${id}-n`} className="mt-1 text-xs text-ink-2">
          {napoveda}
        </p>
      )}
    </div>
  )
}

/** Hlášky Zod podľa poľa (prvá pre každé pole) – chyby pri poli z tých istých schém ako na serveri. */
export function chybyPoli(e: { issues: readonly { path: readonly PropertyKey[]; message: string }[] }): Record<string, string> {
  const out: Record<string, string> = {}
  for (const i of e.issues) {
    const pole = String(i.path[0] ?? '')
    if (!(pole in out)) out[pole] = i.message
  }
  return out
}
