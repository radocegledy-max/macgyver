'use client'

import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { PrazdnySpravy } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { RiadokZoznamu, ZoznamRiadkov } from '@/components/ui/RiadokZoznamu'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { Dodavatel } from '@/lib/sprava/typy'
import { PanelDodavatela } from './PanelDodavatela'
import { FILTRE_DODAVATELOV, poctyDodavatelov, popisDodavatela, textPoloziek, textPrazdnehoVyberu, vyberDodavatelov, type FilterDodavatelov } from './texty'

type Panel = { druh: 'novy' } | { druh: 'detail'; id: string } | null

/**
 * Správa · Dodávatelia (Koncept 3 §4.7): hľadanie a výber stavu v jednom riadku, zoznam riadkov (názov, pod ním IČO ·
 * rabat · stav, vpravo počet položiek v cenníku). Klik na riadok otvorí panel dodávateľa – Admin v ňom upravuje,
 * deaktivuje a maže (bez položiek), Rozpočtár iba číta. „Nový dodávateľ“ je jediný hlavný čin obrazovky.
 */
export function SpravaDodavatelov({ dodavatelia: pociatocni, upravy }: { dodavatelia: Dodavatel[]; upravy: boolean }) {
  const [dodavatelia, setDodavatelia] = useState(pociatocni)
  const [filter, setFilter] = useState<FilterDodavatelov>('vsetci')
  const [dopyt, setDopyt] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const hladanie = useRef<HTMLInputElement>(null)
  const nove = useRef<HTMLButtonElement>(null)

  const odlozenyDopyt = useDeferredValue(dopyt)
  const pocty = useMemo(() => poctyDodavatelov(dodavatelia), [dodavatelia])
  const vybrani = useMemo(() => vyberDodavatelov(dodavatelia, filter, odlozenyDopyt), [dodavatelia, filter, odlozenyDopyt])
  const otvoreny = panel?.druh === 'detail' ? (dodavatelia.find((d) => d.id === panel.id) ?? null) : null

  const nahrad = (d: Dodavatel) =>
    setDodavatelia((zoznam) => {
      const novy = zoznam.some((x) => x.id === d.id) ? zoznam.map((x) => (x.id === d.id ? d : x)) : [...zoznam, d]
      return novy.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))
    })

  return (
    <>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('dodavatelia')}
        pod={
          !upravy && (
            <p className="mt-3 text-sm text-ink-2" data-rz="iba-citanie">
              Iba na čítanie – upravuje administrátor.
            </p>
          )
        }
        akcie={
          upravy && (
            <Button ref={nove} onClick={() => setPanel({ druh: 'novy' })} aria-haspopup="dialog">
              Nový dodávateľ
            </Button>
          )
        }
      />

      {dodavatelia.length > 0 && (
        <div className="mt-7 flex flex-wrap items-end gap-3" data-rz="filtre-dodavatelov">
          <label className="relative block min-w-0 flex-[1_1_260px]">
            <span className="sr-only">Hľadať dodávateľa (názov, IČO, kontakt)</span>
            <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
            <input
              ref={hladanie}
              type="search"
              value={dopyt}
              onChange={(e) => setDopyt(e.target.value)}
              placeholder="Hľadať dodávateľa"
              className={cx(TRIEDA_POLA, 'pl-11')}
            />
          </label>
          <VyberPola
            popis={<span className="sr-only">Stav dodávateľa</span>}
            value={filter}
            onChange={(e) => setFilter(e.currentTarget.value as FilterDodavatelov)}
            className="w-full sm:w-56"
            data-rz="filter-stavu"
          >
            {FILTRE_DODAVATELOV.map((f) => (
              <option key={f.kluc} value={f.kluc}>
                {f.nazov} ({pocty[f.kluc]})
              </option>
            ))}
          </VyberPola>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} className="mt-4" />

      {dodavatelia.length === 0 ? (
        <PrazdnySpravy
          className="mt-6"
          nadpis="Zatiaľ tu nie je žiadny dodávateľ"
          text={
            upravy
              ? 'Pridajte firmy, od ktorých nakupujete materiál a služby. Potom ich priradíte k položkám cenníka.'
              : 'Dodávateľov pridáva administrátor. Keď nejakého pridá, uvidíte ho tu.'
          }
        />
      ) : vybrani.length === 0 ? (
        <p role="status" className="mt-6 text-ink-2">
          {textPrazdnehoVyberu(filter, odlozenyDopyt)}
        </p>
      ) : (
        <ZoznamRiadkov aria-label="Dodávatelia" className="mt-4">
          {vybrani.map((d) => (
            <RiadokZoznamu
              key={d.id}
              nazov={d.nazov}
              popis={popisDodavatela(d) || undefined}
              vpravo={<span className={d.pocetPoloziek === 0 ? 'font-normal text-ink-2' : undefined}>{textPoloziek(d.pocetPoloziek)}</span>}
              onClick={() => setPanel({ druh: 'detail', id: d.id })}
              liProps={{ 'data-dodavatel': d.nazov, 'data-aktivny': d.aktivny ? 'ano' : 'nie' }}
            />
          ))}
        </ZoznamRiadkov>
      )}

      {panel && (panel.druh === 'novy' || otvoreny) && (
        <PanelDodavatela
          key={panel.druh === 'novy' ? 'novy' : panel.id}
          dodavatel={panel.druh === 'novy' ? null : otvoreny}
          upravy={upravy}
          nazvy={dodavatelia.map((d) => ({ id: d.id, nazov: d.nazov }))}
          onZavri={() => setPanel(null)}
          onUlozeny={(d, sprava, zavriet) => {
            nahrad(d)
            setHlasenie({ druh: 'ok', text: sprava })
            if (zavriet) setPanel(null)
          }}
          onZmazany={(d) => {
            setPanel(null)
            setDodavatelia((zoznam) => zoznam.filter((x) => x.id !== d.id))
            setHlasenie({ druh: 'ok', text: `Dodávateľ „${d.nazov}“ je zmazaný.` })
            // riadok zmizol – focus na hľadanie (prázdny zoznam: na „Nový dodávateľ“), nie na začiatok stránky
            requestAnimationFrame(() => (hladanie.current ?? nove.current)?.focus())
          }}
        />
      )}
    </>
  )
}
