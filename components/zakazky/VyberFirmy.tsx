'use client'

import Link from 'next/link'
import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_STITKU } from '@/components/ui/Pole'
import { Volba } from '@/components/ui/Volba'
import { firmyVoVybere, nazovFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { trasaSpravy } from '@/lib/pohlady/sprava'

/** Firma, ktorá je vo výbere predvybraná pri novej zákazke: predvolená (ak je aktívna), inak prvá aktívna. */
export function predvolenaFirmaId(firmy: readonly FirmaNaVyber[]): string {
  return (firmy.find((f) => f.predvolena && f.aktivna) ?? firmy.find((f) => f.aktivna))?.id ?? ''
}

export type VyberFirmyProps = {
  /** všetky firmy (`firmyNaVyber`) – výber ponúkne aktívne a k nim aktuálnu firmu zákazky (`firmyVoVybere`) */
  firmy: readonly FirmaNaVyber[]
  /** id vybranej firmy */
  value: string
  onVyber: (id: string) => void
  /** aktuálna firma zákazky (neaktívna ostane vo výbere) */
  aktualnaId?: string | null
  /** popis skupiny (`legend`) */
  popis?: string
  /** `riadok` = popis vľavo od čipov (od 640 px), `pod` = popis nad čipmi ako pri poli formulára */
  rozlozenie?: 'pod' | 'riadok'
  /** ukázať odkaz „Číselník firiem ›“ (pre správcu alebo pri jedinej firme) */
  spravaOdkaz?: boolean
  className?: string
  rz?: string
}

/**
 * Výber dodávateľa ponuky (vystavujúcej firmy) – rádiá ako čipy `Volba` s fajkou vo `fieldset` s `legend`:
 * zmena jedným klikom (šípky v skupine, Medzera), bez potvrdzovania. Viditeľný vždy, keď existuje aspoň jedna firma,
 * aby bolo pri každom zakladaní zákazky aj pri vystavovaní ponuky jasné, kto ponuku vystavuje.
 */
export function VyberFirmy({
  firmy,
  value,
  onVyber,
  aktualnaId,
  popis = 'Dodávateľ ponuky',
  rozlozenie = 'pod',
  spravaOdkaz = false,
  className,
  rz = 'vyber-firmy',
}: VyberFirmyProps) {
  const name = useId()
  const ponuka = firmyVoVybere(firmy, aktualnaId)
  return (
    <fieldset className={cx('m-0 min-w-0 border-0 p-0', className)} data-rz={rz}>
      <legend
        className={
          rozlozenie === 'riadok'
            ? 'mb-1.5 p-0 text-[13px] font-bold text-ink-2 sm:float-left sm:mb-0 sm:mr-3 sm:flex sm:min-h-10 sm:items-center'
            : cx(TRIEDA_STITKU, 'mb-1.5 p-0')
        }
      >
        {popis}
      </legend>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {ponuka.map((f) => {
          const doplnok = !f.aktivna ? 'neaktívna' : !f.platitelDph ? 'bez DPH' : undefined
          return (
            <Volba
              key={f.id}
              name={name}
              value={f.id}
              checked={f.id === value}
              onVyber={() => onVyber(f.id)}
              doplnok={doplnok}
              rz="firma"
            >
              <span className="block max-w-[16rem] truncate">{nazovFirmy(f)}</span>
            </Volba>
          )
        })}
        {spravaOdkaz && (
          <Link
            href={trasaSpravy('firma')}
            className="inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-accent-soft"
          >
            <Icon name="plus" size={14} strokeWidth={2.4} />
            {ponuka.length <= 1 ? 'Pridať ďalšiu firmu' : 'Číselník firiem'}
          </Link>
        )}
      </div>
    </fieldset>
  )
}
