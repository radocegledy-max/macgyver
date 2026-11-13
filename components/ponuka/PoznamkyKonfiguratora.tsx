'use client'

import { useEffect, useId, useRef } from 'react'
import { PoleTextu } from '@/components/modul/Pole'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { odstranPoznamku, pridajPoznamku } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useUpravyKonfiguratora } from './useUpravyKonfiguratora'

const PRAZDNE: readonly string[] = []

/** Pole textu v Koncepte 3: biela plocha s rámikom poľa, polomer 12 px; iba na čítanie tichá plocha. */
export const POLE_TEXTU = 'block min-h-12 w-full resize-none rounded-xl bg-card px-3.5 py-3 text-[15px] leading-6 ramik-pola field-sizing-content read-only:bg-card-2'

/**
 * Poznámky konfigurátora v Textoch ponuky (doterajšia karta Poznámky z modulu, Main:581–588): pole pre každú
 * poznámku – zápis pri opustení poľa (`note:<index>`), Esc zahodí –, krížik ju odstráni a „Pridať poznámku“ pridá
 * prázdnu (focus do nej; po odobratí na „Pridať poznámku“). Každá zmena je operácia (jedno Vrátiť zmenu); iba na
 * čítanie bez tlačidiel. Klient poznámky vidí v ponuke pod konfigurátorom.
 */
export function PoznamkyKonfiguratora({ kod, nazov }: { kod: string; /** názov konfigurátora do prístupných názvov polí */ nazov: string }) {
  const { upravy, zapis, vykonaj } = useUpravyKonfiguratora(kod)
  const obchod = useObchod()
  const id = useId()
  const poznamky = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.poznamky ?? PRAZDNE)
  const ref = useRef<HTMLElement>(null)
  // po pridaní sa focus presunie do novej poznámky, po odobratí na „Pridať poznámku“
  const fokus = useRef<string | null>(null)
  useEffect(() => {
    const ciel = fokus.current
    if (!ciel) return
    fokus.current = null
    ref.current?.querySelector<HTMLElement>(ciel)?.focus()
  }, [poznamky.length])

  const pridaj = () => {
    fokus.current = `[data-k="note:${poznamky.length}"]`
    vykonaj(pridajPoznamku(obchod.stav().rozpocet, kod))
  }
  const odstran = (i: number) => {
    fokus.current = '[data-rz="pridat-poznamku"]'
    vykonaj(odstranPoznamku(obchod.stav().rozpocet, kod, i))
  }

  return (
    <section ref={ref} aria-labelledby={`${id}-n`} data-rz="poznamky-konfiguratora">
      <h3 id={`${id}-n`} className="text-[15px] font-semibold">
        Poznámky
      </h3>
      {poznamky.length === 0 && !upravy && <p className="mt-1 text-sm text-ink-2">Bez poznámok.</p>}
      {poznamky.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {poznamky.map((text, i) => (
            <li key={i} className="flex items-start gap-1">
              <label className="block min-w-0 flex-1">
                <span className="sr-only">
                  Poznámka {i + 1} – {nazov}
                </span>
                <PoleTextu kluc={`note:${i}`} hodnota={text} rows={2} readOnly={!upravy} onPotvrd={(t) => zapis(`note:${i}`, t)} className={POLE_TEXTU} />
              </label>
              {upravy && (
                <Button variant="quiet" size="icon" aria-label={`Odstrániť poznámku ${i + 1}`} onClick={() => odstran(i)}>
                  <Icon name="zavriet" size={16} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {upravy && (
        <Button variant="quiet" size="tight" data-rz="pridat-poznamku" className="-ml-2 mt-1" onClick={pridaj}>
          <Icon name="plus" size={16} />
          Pridať poznámku
        </Button>
      )}
    </section>
  )
}
