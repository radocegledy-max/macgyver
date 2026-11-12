'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'

export type ZobrazeneHeslo = { meno: string; email: string; heslo: string; druh: 'nove' | 'reset' }

/**
 * Dočasné heslo zobrazené **raz** (po založení používateľa alebo po resete hesla): veľké písmo ako záložné kódy 2FA,
 * tlačidlo Kopírovať a upozornenie, že pri prvom prihlásení si ho používateľ musí zmeniť. Po „Hotovo“ heslo zmizne
 * a znova sa nedá zobraziť (server ho neuložil). Focus ide na kartu, aby ho čítačka hneď prečítala.
 */
export function DocasneHeslo({ udaje, onHotovo }: { udaje: ZobrazeneHeslo; onHotovo: () => void }) {
  const id = useId()
  const karta = useRef<HTMLElement>(null)
  const [skopirovane, setSkopirovane] = useState<'ano' | 'chyba' | null>(null)

  useEffect(() => {
    karta.current?.focus()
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
    <section
      ref={karta}
      tabIndex={-1}
      aria-labelledby={`${id}-nadpis`}
      data-rz="docasne-heslo"
      className="mt-6 max-w-2xl rounded-3xl bg-card p-5 elev-card focus:outline-none md:p-6"
    >
      <h2 id={`${id}-nadpis`} className="font-display text-lg font-bold tracking-tight">
        {udaje.druh === 'nove' ? `Používateľ ${udaje.meno} je založený` : `Nové dočasné heslo pre ${udaje.meno}`}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        Prihlasovací e-mail: <span className="font-semibold text-ink">{udaje.email}</span>
      </p>
      <p className="mt-4 text-xs text-ink-2" id={`${id}-heslo-popis`}>
        Dočasné heslo
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <output
          aria-labelledby={`${id}-heslo-popis`}
          data-rz="heslo"
          className="min-w-0 select-all break-all rounded-2xl bg-card-2 px-4 py-2.5 font-mono text-lg font-semibold tracking-wide num"
        >
          {udaje.heslo}
        </output>
        <Button variant="secondary" size="md" onClick={() => void kopiruj()}>
          {skopirovane === 'ano' ? 'Skopírované' : 'Kopírovať'}
        </Button>
      </div>
      <div role="status">
        {skopirovane === 'chyba' && <p className="mt-2 text-xs text-ink-2">Prehliadač kopírovanie nepovolil – heslo označte a skopírujte ručne.</p>}
      </div>
      <p className="mt-4 rounded-xl bg-warn-soft px-3 py-2 text-sm font-medium text-warn-ink">
        Heslo sa zobrazí iba teraz. Odovzdajte ho používateľovi osobne alebo iným kanálom ako e-mail s adresou prihlásenia. Pri
        prvom prihlásení si ho musí zmeniť{udaje.druh === 'reset' ? ' – staré heslo už neplatí a jeho prihlásenia zanikli' : ''}.
      </p>
      <div className="mt-4">
        <Button size="md" onClick={onHotovo}>
          Hotovo, heslo som odovzdal
        </Button>
      </div>
    </section>
  )
}
