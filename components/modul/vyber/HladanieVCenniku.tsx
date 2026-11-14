'use client'

import { useId, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Pole, VyberPola } from '@/components/ui/Pole'
import type { Polozka } from '@/lib/kalkulacia'
import { plural } from '@/lib/kalkulacia/format'
import { cisloKonfiguratora, maPlochuObrazka } from '@/lib/konfigurator/skladanie'
import { hladajVKrokoch, sekciaPredKrokom, type KrokVyberu } from '@/lib/konfigurator/vyber'
import { useRozpocet } from '@/lib/store/react'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDataVyberu } from './DataVyberu'
import { TabulkaPoloziek, type SpolocneTabulky } from './TabulkaPoloziek'

const PRAZDNE: readonly Polozka[] = []

/**
 * „Hľadať v celom cenníku“ (tiché tlačidlo v päte tabuľky položiek): dialóg s hľadaním naprieč všetkými sekciami
 * tohto konfigurátora (názov, kód, výrobca, kód produktu, popis, typ) a filtrom dodávateľa. Výsledky sú tabuľky
 * položiek po sekciách (nadpis = sekcia); zaškrtnutie alebo „+ Pridať“ pridá položku do jej sekcie (sekcia vznikne pri
 * prvom výbere) a riadok ostane v dialógu vybraný s poľom množstva.
 */
export function HladanieVCenniku({ onZavri, spolocne }: { onZavri: () => void; spolocne: SpolocneTabulky }) {
  const { kod, katalog, kroky, interne } = useKonfigurator()
  const data = useDataVyberu()
  const polozky = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.polozky ?? PRAZDNE)
  const id = useId()
  const [dotaz, setDotaz] = useState('')
  const [dodavatel, setDodavatel] = useState('')
  const dodavatelia = data.cennik?.dodavatelia ?? []
  const hladanie = dotaz.trim() !== ''
  const vysledky = hladanie ? hladajVKrokoch(kroky, polozky, data.cennikPodlaId, dotaz, dodavatel) : []
  const pocet = vysledky.reduce((n, s) => n + s.karty.length, 0)
  const nahlad = maPlochuObrazka(vysledky.flatMap((s) => s.karty.map((k) => k.polozka.obrazok)))
  const ciel = (k: KrokVyberu) => ({ sekciaId: k.sekciaId, nazov: k.nazov, za: sekciaPredKrokom(kroky, kroky.indexOf(k)) })

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Hľadať v celom cenníku"
      popis={`Vo všetkých sekciách konfigurátora ${cisloKonfiguratora(katalog.cislo)} ${katalog.nazov}.`}
      sirka="siroky"
      rz="hladanie-cennika"
    >
      <div className="flex flex-wrap items-end gap-3">
        <Pole
          popis="Čo hľadáte"
          type="search"
          value={dotaz}
          onChange={(e) => setDotaz(e.currentTarget.value)}
          placeholder="napr. batéria, RAKO, 600 × 600"
          data-autofocus=""
          className="min-w-0 flex-1 basis-64"
        />
        {dodavatelia.length > 1 && (
          <VyberPola popis="Dodávateľ" value={dodavatel} onChange={(e) => setDodavatel(e.currentTarget.value)} className="min-w-0 basis-52">
            <option value="">Všetci dodávatelia</option>
            {dodavatelia.map((x) => (
              <option key={x.id} value={x.id}>
                {x.aktivny ? x.nazov : `${x.nazov} (neaktívny)`}
              </option>
            ))}
          </VyberPola>
        )}
      </div>
      <p role="status" className="mt-4 text-sm text-ink-2">
        {!hladanie
          ? 'Napíšte názov, výrobcu alebo kód položky.'
          : pocet === 0
            ? 'V cenníku tohto konfigurátora nič také nie je.'
            : plural(pocet, 'výsledok', 'výsledky', 'výsledkov')}
      </p>
      {vysledky.map((s) => (
        <section key={s.krok.id} aria-labelledby={`${id}-${s.krok.id}`} className="mt-5">
          <h3 id={`${id}-${s.krok.id}`} className="mb-2 stitok-stlpca text-ink-2">
            {s.krok.nazov}
            <span className="sr-only"> – sekcia {kroky.indexOf(s.krok) + 1}</span>
          </h3>
          <TabulkaPoloziek nazov={`Výsledky – ${s.krok.nazov}`} karty={s.karty} ciel={ciel(s.krok)} spolocne={spolocne} nahlad={nahlad} interne={interne} />
        </section>
      ))}
    </Dialog>
  )
}
