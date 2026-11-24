'use client'

import { useId } from 'react'
import { cx } from '@/components/ui/cx'
import { TRIEDA_STITKU } from '@/components/ui/Pole'
import { Volba } from '@/components/ui/Volba'
import { firmyVoVybere, nazovFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'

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
  /** triedy popisu navyše */
  triedaPopisu?: string
  disabled?: boolean
  className?: string
  rz?: string
}

/**
 * Výber firmy, ktorá ponuku vystavuje (kolo k9) – rádiá ako čipy `Volba` vo `fieldset` s `legend`: zmena jedným klikom
 * (šípky v skupine, Medzera), bez potvrdzovania. Ukazuje sa iba pri `ukazatVyberFirmy` (dve a viac aktívnych firiem) –
 * o tom rozhoduje volajúci. Dlhý názov firmy sa v čipe skráti (celý ostáva v prístupnom názve). Neaktívna firma
 * zákazky má doplnok „neaktívna“. Nová zákazka, úprava zákazky a riadok „Ponuku vystavuje“ na Ponuke.
 */
export function VyberFirmy({ firmy, value, onVyber, aktualnaId, popis = 'Ponuku vystavuje', rozlozenie = 'pod', triedaPopisu, disabled, className, rz = 'vyber-firmy' }: VyberFirmyProps) {
  const name = useId()
  return (
    <fieldset className={cx('m-0 min-w-0 border-0 p-0', className)} data-rz={rz}>
      <legend
        className={cx(
          rozlozenie === 'riadok' ? 'mb-1.5 p-0 text-[14px] font-semibold text-ink-2 sm:float-left sm:mb-0 sm:mr-3 sm:flex sm:min-h-10 sm:items-center' : cx(TRIEDA_STITKU, 'mb-1.5 p-0'),
          triedaPopisu,
        )}
      >
        {popis}
      </legend>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {firmyVoVybere(firmy, aktualnaId).map((f) => (
          <Volba
            key={f.id}
            name={name}
            value={f.id}
            checked={f.id === value}
            onVyber={() => onVyber(f.id)}
            disabled={disabled}
            doplnok={f.aktivna ? undefined : 'neaktívna'}
            rz="firma"
          >
            <span className="block max-w-[15rem] truncate">{nazovFirmy(f)}</span>
          </Volba>
        ))}
      </div>
    </fieldset>
  )
}
