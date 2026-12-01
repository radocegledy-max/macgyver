'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Upozornenie } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { textKopirovaniaPrihlasenia, VETA_ODOVZDANIA_HESLA } from './texty'

export type ZobrazeneHeslo = { meno: string; email: string; heslo: string; druh: 'nove' | 'reset' }

/** Adresa aplikácie z `APP_URL` (`adresaAplikacie` v lib/auth/cesty.ts): celá do schránky, ľudsky na obrazovku. */
export type AdresaAplikacie = { url: string; text: string }

/**
 * Dočasné heslo zobrazené **raz** (po založení používateľa alebo po resete hesla) – blok nad zoznamom: heslo väčším
 * písmom, Kopírovať a upozornenie, že pri prvom prihlásení si ho používateľ musí zmeniť. Po „Hotovo“ heslo zmizne
 * a znova sa nedá zobraziť (server ho neuložil). Focus ide na blok, aby ho čítačka hneď prečítala; blok sa nezavrie
 * omylom (Esc ani klik vedľa) – iba tlačidlom.
 *
 * Kolo k24 a-B5: blok má aj adresu aplikácie (kde sa nový človek prihlási) a „Kopírovať prihlásenie“ (adresa, e-mail
 * a heslo v troch riadkoch); veta, ako heslo odovzdať, je jednoduchá. Rovnako po resete hesla.
 */
export function DocasneHeslo({ udaje, adresa = null, onHotovo }: { udaje: ZobrazeneHeslo; adresa?: AdresaAplikacie | null; onHotovo: () => void }) {
  const id = useId()
  const blok = useRef<HTMLElement>(null)
  const [skopirovane, setSkopirovane] = useState<'heslo' | 'prihlasenie' | 'chyba' | null>(null)

  useEffect(() => {
    blok.current?.focus()
  }, [])

  const kopiruj = async (co: 'heslo' | 'prihlasenie') => {
    try {
      await navigator.clipboard.writeText(co === 'heslo' ? udaje.heslo : textKopirovaniaPrihlasenia(udaje, adresa))
      setSkopirovane(co)
    } catch {
      setSkopirovane('chyba')
    }
  }

  return (
    <section ref={blok} tabIndex={-1} aria-labelledby={`${id}-nadpis`} data-rz="docasne-heslo" className="mt-6 max-w-[760px] rounded-card border border-line bg-card px-5 py-[18px] md:px-6">
      <h2 id={`${id}-nadpis`} className="text-lg font-extrabold leading-[1.3] text-ink">
        {udaje.druh === 'nove' ? `Používateľ ${udaje.meno} je založený` : `Nové dočasné heslo pre ${udaje.meno}`}
      </h2>
      {adresa && (
        <p className="mt-1 text-sm font-medium text-ink-2" data-rz="adresa-aplikacie">
          Adresa aplikácie: <span className="font-semibold text-ink [overflow-wrap:anywhere]">{adresa.text}</span>
        </p>
      )}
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
        <Button variant="secondary" size="md" onClick={() => void kopiruj('heslo')}>
          {skopirovane === 'heslo' ? 'Skopírované' : 'Kopírovať'}
        </Button>
        <Button variant="secondary" size="md" onClick={() => void kopiruj('prihlasenie')} data-rz="kopirovat-prihlasenie">
          {skopirovane === 'prihlasenie' ? 'Prihlásenie skopírované' : 'Kopírovať prihlásenie'}
        </Button>
      </div>
      <div role="status">{skopirovane === 'chyba' && <p className="mt-2 text-sm font-medium text-ink-2">Prehliadač kopírovanie nepovolil – heslo označte a skopírujte ručne.</p>}</div>
      <Upozornenie className="mt-4">
        Heslo sa zobrazí iba teraz. {VETA_ODOVZDANIA_HESLA} Pri prvom prihlásení si ho musí zmeniť
        {udaje.druh === 'reset' ? ' – staré heslo už neplatí a jeho prihlásenia zanikli' : ''}.
      </Upozornenie>
      <Button variant="secondary" onClick={onHotovo} className="mt-5">
        Hotovo, heslo som odovzdal
      </Button>
    </section>
  )
}
