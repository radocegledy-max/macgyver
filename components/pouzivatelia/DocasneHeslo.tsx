'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Upozornenie } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'

export type ZobrazeneHeslo = { meno: string; email: string; heslo: string; druh: 'nove' | 'reset' }

/**
 * Dočasné heslo zobrazené **raz** (po založení používateľa alebo po resete hesla) – blok nad zoznamom: heslo väčším
 * písmom, Kopírovať a upozornenie, že pri prvom prihlásení si ho používateľ musí zmeniť. Po „Hotovo“ heslo zmizne
 * a znova sa nedá zobraziť (server ho neuložil). Focus ide na blok, aby ho čítačka hneď prečítala; blok sa nezavrie
 * omylom (Esc ani klik vedľa) – iba tlačidlom.
 */
export function DocasneHeslo({ udaje, onHotovo }: { udaje: ZobrazeneHeslo; onHotovo: () => void }) {
  const id = useId()
  const blok = useRef<HTMLElement>(null)
  const [skopirovane, setSkopirovane] = useState<'ano' | 'chyba' | null>(null)

  useEffect(() => {
    blok.current?.focus()
  }, [])

  const kopiruj = async () => {
    try {
      await navigator.clipboard.writeText(udaje.heslo)
      setSkopirovane('ano')
    } catch {
      setSkopirovane('chyba')
    }
  }

  return (
    <section ref={blok} tabIndex={-1} aria-labelledby={`${id}-nadpis`} data-rz="docasne-heslo" className="mt-6 max-w-[760px] rounded-card border border-line bg-card px-5 py-[18px] md:px-6">
      <h2 id={`${id}-nadpis`} className="text-lg font-extrabold leading-[1.3] text-ink">
        {udaje.druh === 'nove' ? `Používateľ ${udaje.meno} je založený` : `Nové dočasné heslo pre ${udaje.meno}`}
      </h2>
      <p className="mt-1 text-sm font-medium text-ink-2">
        Prihlasovací e-mail: <span className="font-semibold text-ink [overflow-wrap:anywhere]">{udaje.email}</span>
      </p>
      <p className="mt-4 text-sm font-bold text-ink" id={`${id}-heslo-popis`}>
        Dočasné heslo
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        <output aria-labelledby={`${id}-heslo-popis`} data-rz="heslo" className="flex min-h-11 min-w-0 select-all items-center break-all rounded-xl bg-accent-soft px-4 py-2 text-lg font-extrabold tracking-wide text-accent-ink num">
          {udaje.heslo}
        </output>
        <Button variant="secondary" size="md" onClick={() => void kopiruj()}>
          {skopirovane === 'ano' ? 'Skopírované' : 'Kopírovať'}
        </Button>
      </div>
      <div role="status">{skopirovane === 'chyba' && <p className="mt-2 text-sm font-medium text-ink-2">Prehliadač kopírovanie nepovolil – heslo označte a skopírujte ručne.</p>}</div>
      <Upozornenie className="mt-4">
        Heslo sa zobrazí iba teraz. Odovzdajte ho používateľovi osobne alebo iným kanálom ako e-mail s adresou prihlásenia. Pri prvom prihlásení si ho musí
        zmeniť{udaje.druh === 'reset' ? ' – staré heslo už neplatí a jeho prihlásenia zanikli' : ''}.
      </Upozornenie>
      <Button variant="secondary" onClick={onHotovo} className="mt-5">
        Hotovo, heslo som odovzdal
      </Button>
    </section>
  )
}
