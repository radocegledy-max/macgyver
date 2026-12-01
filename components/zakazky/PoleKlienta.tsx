'use client'

import { useEffect, useId, useMemo, useState, type ComponentProps } from 'react'
import { cx } from '@/components/ui/cx'
import { Pole } from '@/components/ui/Pole'
import { navrhyKlientov, popisKlienta, type KlientZakazky } from '@/lib/data/klienti'
import { plural } from '@/lib/kalkulacia/format'
import { klientiZakaziek } from '@/lib/data/zakazky'

type PoleKlientaProps = Omit<ComponentProps<typeof Pole>, 'value' | 'onChange' | 'popis'> & {
  popis: string
  value: string
  onChange: (meno: string) => void
  /** výber klienta z predošlej zákazky – volajúci prevezme meno, adresu a kontakty */
  onVyber: (klient: KlientZakazky) => void
  /** klient, ktorý už je v poliach (meno a adresa) – neponúka sa */
  okrem?: Pick<KlientZakazky, 'meno' | 'adresa'> | null
}

/**
 * Pole Klient s našepkávaním klientov z predošlých zákaziek firmy (kolo k24 a-B6): zoznam (`klientiZakaziek`) sa načíta
 * pri zobrazení poľa; od 2 znakov sú pod poľom najviac 5 návrhov (meno, adresa a telefón) ako tlačidlá – rovnako ako
 * návrhy z cenníka pri vlastnej položke. Nič sa nepredvyplní bez výberu; po výbere návrhy zmiznú, kým človek meno
 * nezmení. Počet návrhov povie čítačke tichá živá oblasť (`aria-live`, nie druhý `role=status` v dialógu).
 */
export function PoleKlienta({ popis, value, onChange, onVyber, okrem = null, className, ...pole }: PoleKlientaProps) {
  const id = useId()
  const [klienti, setKlienti] = useState<KlientZakazky[]>([])
  const [vybrane, setVybrane] = useState<string | null>(null)
  useEffect(() => {
    let platne = true
    klientiZakaziek()
      .then((k) => {
        if (platne) setKlienti(k)
      })
      // bez zoznamu (sieť, prihlásenie) je to obyčajné pole
      .catch(() => {})
    return () => {
      platne = false
    }
  }, [])
  const navrhy = useMemo(() => (vybrane === value ? [] : navrhyKlientov(klienti, value, { okrem })), [klienti, value, okrem, vybrane])

  return (
    <div className={cx('flex min-w-0 flex-col gap-2', className)}>
      <Pole popis={popis} value={value} onChange={(e) => onChange(e.currentTarget.value)} aria-describedby={`${id}-stav`} {...pole} />
      {/* živá oblasť bez roly status – riadok stavu dialógu (role=status) ostáva jediný */}
      <p id={`${id}-stav`} aria-live="polite" aria-atomic="true" className="sr-only">
        {navrhy.length > 0 ? `${plural(navrhy.length, 'klient', 'klienti', 'klientov')} z predošlých zákaziek pod poľom` : ''}
      </p>
      {navrhy.length > 0 && (
        <div data-rz="navrhy-klienta">
          <p className="stitok-stlpca text-ink-2">Klienti z predošlých zákaziek</p>
          <ul aria-label="Klienti z predošlých zákaziek" className="mt-1.5 overflow-hidden rounded-card border border-line bg-card">
            {navrhy.map((k) => (
              <li key={`${k.meno}|${k.adresa}`} className="border-t border-line-2 first:border-t-0">
                <button
                  type="button"
                  onClick={() => {
                    setVybrane(k.meno)
                    onVyber(k)
                  }}
                  className="flex min-h-12 w-full flex-col justify-center px-4 py-2 text-left transition-colors duration-150 hover:bg-vybrany"
                >
                  <span className="block text-[15px] font-bold leading-5 wrap-break-word">{k.meno}</span>
                  <span className="block text-[13px] text-ink-2 wrap-break-word">{popisKlienta(k)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
