import type { ReactNode, Ref } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

/**
 * Vzhľad čipu voľby (predloha dynamického konfigurátora `.chip`): výška 40 px, odsadenie 13 px, plný polomer, rámik
 * poľa, 13 px / 700; prejdenie = rámik akcentom. Cieľ dotyku 44 px dáva neviditeľný presah 2 px hore a dole
 * (`after`). Zdieľajú ho rádio `Volba`, prepínacie čipy (Kde, „aj stropy“, návrh množstva) a „+ vlastný …“.
 */
export const CIP =
  'relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-[13px] text-[13px] font-bold whitespace-nowrap transition-colors duration-150 after:absolute after:-inset-y-[3px] after:inset-x-0 after:content-[""]'

/** Nevybraný čip: biela plocha, rámik poľa, tmavý text. */
export const CIP_VOLNY = 'border-ramik bg-card text-ink hover:border-accent'

/** Vybraný čip (rádio zvolené, prepínač zapnutý): akcentová plocha, rámik akcentom, text `accent-ink`. */
export const CIP_VYBRANY = 'border-accent bg-accent-soft text-accent-ink'

/** „+ vlastný …“: čiarkovaný rámik, priehľadná plocha, text akcentom. */
export const CIP_PRIDAT = 'border-dashed border-ramik-2 bg-transparent text-accent-ink hover:border-accent'

/** Doplnok v čipe („+5 %“, „3,64 €“): 12 px / 600, tichý; vo vybranom čipe farbou textu čipu. */
export const DOPLNOK_CIPU = 'text-xs font-semibold text-ink-2 num'

export type VolbaProps = {
  /** názov skupiny rádií (všetky voľby jedného parametra jedného výskytu) */
  name: string
  value: string
  /** voľba je zvolená */
  checked: boolean
  /** výber voľby (klik, Medzera, šípky v skupine) */
  onVyber: () => void
  /** text voľby („60 × 60“, „Diagonálne“) – zároveň prístupný názov rádia */
  children: ReactNode
  /** tichý doplnok za textom („+15 %“, „4,18 €“) – súčasť prístupného názvu */
  doplnok?: ReactNode
  /** iba na čítanie (Čitateľ, odoslaná verzia) */
  disabled?: boolean
  id?: string
  /** `data-rz` pre testy (na čipe) */
  rz?: string
  ref?: Ref<HTMLInputElement>
  /** doplnkové triedy čipu (dlhý názov výrobku na mobile – zalomenie, kolo k17) */
  className?: string
}

/**
 * Voľba parametra ako čip (docs/KONFIGURATOR-DYNAMICKY.md §6.2, §6.6): **natívne rádio** skryté v `label` s tvarom čipu –
 * šípky v skupine, Medzera a čítačka fungujú bez kódu („60 × 60, prepínač, zvolené, 2 z 6“). Skupinu tvorí
 * `fieldset` s `legend` (popis parametra) a rovnaké `name`. Focus má obrys na celom čipe. Zvolený čip má akcentovú
 * plochu a rámik akcentom; doplnok („+5 %“, „3,64 €“) je tichý.
 *
 * ```tsx
 * <fieldset><legend>Kladenie</legend>
 *   <Volba name="klad-v1" value="rovno" checked={h === 'rovno'} onVyber={() => zvol('rovno')}>Rovno</Volba>
 *   <Volba name="klad-v1" value="diag" checked={h === 'diag'} onVyber={() => zvol('diag')} doplnok="+15 %">Diagonálne</Volba>
 * </fieldset>
 * ```
 */
export function Volba({ name, value, checked, onVyber, children, doplnok, disabled, id, rz, ref, className }: VolbaProps) {
  return (
    <label
      data-rz={rz}
      data-zvolena={checked || undefined}
      className={cx(
        CIP,
        checked ? CIP_VYBRANY : CIP_VOLNY,
        'cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus',
        disabled && 'cursor-default opacity-60 hover:border-ramik',
        disabled && checked && 'opacity-100 hover:border-accent',
        className,
      )}
    >
      <input
        ref={ref}
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          if (e.currentTarget.checked) onVyber()
        }}
        className="sr-only"
      />
      {checked && <Icon name="fajka" size={13} strokeWidth={2.8} className="shrink-0 text-accent-ink" />}
      <span>{children}</span>
      {doplnok !== undefined && doplnok !== null && doplnok !== '' && <span className={cx(DOPLNOK_CIPU, checked && 'text-accent-ink')}>{doplnok}</span>}
    </label>
  )
}
