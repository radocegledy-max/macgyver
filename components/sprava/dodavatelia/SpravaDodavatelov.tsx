'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { BoxTabulky, PrazdnySpravy, TABULKA } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { RIADOK_CIN } from '@/components/ui/Tabulka'
import { plural } from '@/lib/kalkulacia/format'
import { obrazovkaSpravy } from '@/lib/pohlady/sprava'
import type { Dodavatel } from '@/lib/sprava/typy'
import { PanelDodavatela } from './PanelDodavatela'
import { FILTRE_DODAVATELOV, poctyDodavatelov, spojenieDodavatela, textPoloziek, textPrazdnehoVyberu, textRabatu, vyberDodavatelov, type FilterDodavatelov } from './texty'

type Panel = { druh: 'novy' } | { druh: 'detail'; id: string } | null

/** Najmenšia šírka tabuľky dodávateľov – pod ňou sa posúva vo vlastnom boxe. */
const MIN_SIRKA = 760

/**
 * Správa · Dodávatelia (Vzhľad B §4.7): nadpis s vetou a jediným hlavným činom „Nový dodávateľ“, hľadanie a výber
 * stavu v jednom riadku a **tabuľka v boxe** – Dodávateľ (názov, pod ním IČO), Kontakt (osoba, e-mail · telefón),
 * Rabat, Položky v cenníku, Stav (štítok). Celý riadok otvára panel dodávateľa – Admin v ňom upravuje, deaktivuje
 * a maže (bez položiek), Rozpočtár iba číta. Prázdny zoznam aj prázdny výber sú tichý box.
 */
export function SpravaDodavatelov({ dodavatelia: pociatocni, upravy }: { dodavatelia: Dodavatel[]; upravy: boolean }) {
  const [dodavatelia, setDodavatelia] = useState(pociatocni)
  const [filter, setFilter] = useState<FilterDodavatelov>('vsetci')
  const [dopyt, setDopyt] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const hladanie = useRef<HTMLInputElement>(null)
  const nove = useRef<HTMLButtonElement>(null)
  // po zmazaní: focus na hľadanie (prázdny zoznam: na „Nový dodávateľ“) až PO prekreslení – panel je vtedy zatvorený
  // (obsah pod modálnym dialógom je inert a focus doň nejde) a riadok zmizol; requestAnimationFrame pred prekreslením
  // pri zaťaženom prehliadači focus stratil (riadok zanikol s ním → body)
  const [poZmazani, setPoZmazani] = useState(0)
  useEffect(() => {
    if (poZmazani > 0) (hladanie.current ?? nove.current)?.focus()
  }, [poZmazani])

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
            <p className="mt-1.5 text-[13px] font-medium text-ink-2" data-rz="iba-citanie">
              Iba na čítanie – upravuje administrátor.
            </p>
          )
        }
        akcie={
          upravy && (
            <Button ref={nove} onClick={() => setPanel({ druh: 'novy' })} aria-haspopup="dialog">
              <Icon name="plus" />
              Nový dodávateľ
            </Button>
          )
        }
      />

      {dodavatelia.length > 0 && (
        <div className="mt-6 flex flex-wrap items-end gap-3" data-rz="filtre-dodavatelov">
          <label className="relative block min-w-0 flex-[1_1_260px]">
            <span className="sr-only">Hľadať dodávateľa (názov, IČO, kontakt)</span>
            <Icon name="hladat" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" />
            <input
              ref={hladanie}
              type="search"
              value={dopyt}
              onChange={(e) => setDopyt(e.target.value)}
              placeholder="Hľadať názov, IČO, kontakt"
              className={cx(TRIEDA_POLA, 'pl-10')}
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
                {f.kluc === 'vsetci' ? 'Všetky stavy' : f.nazov} ({pocty[f.kluc]})
              </option>
            ))}
          </VyberPola>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} className="mt-3" />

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
        <PrazdnySpravy className="mt-4" nadpis={textPrazdnehoVyberu(filter, odlozenyDopyt)} text="Skúste iné slovo alebo zmeňte výber stavu." />
      ) : (
        <BoxTabulky
          nazov="Tabuľka dodávateľov"
          minSirka={MIN_SIRKA}
          className="mt-4"
          data-rz="tabulka-dodavatelov"
          pata={
            <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2 num">
              {vybrani.length === dodavatelia.length
                ? plural(dodavatelia.length, 'dodávateľ', 'dodávatelia', 'dodávateľov')
                : `${vybrani.length} z ${plural(dodavatelia.length, 'dodávateľa', 'dodávateľov', 'dodávateľov')}`}
            </p>
          }
        >
          <table className={TABULKA.tabulka} aria-label="Dodávatelia">
            <thead>
              <tr>
                <th scope="col" className={TABULKA.hlavicka}>
                  Dodávateľ
                </th>
                <th scope="col" className={TABULKA.hlavicka}>
                  Kontakt
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-24 text-right')}>
                  Rabat
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-40 text-right')}>
                  Položky v cenníku
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-32')}>
                  Stav
                </th>
              </tr>
            </thead>
            <tbody>
              {vybrani.map((d) => (
                <RiadokDodavatela key={d.id} d={d} onOtvor={() => setPanel({ druh: 'detail', id: d.id })} />
              ))}
            </tbody>
          </table>
        </BoxTabulky>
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
            // riadok zmizol – focus na hľadanie, nie na začiatok stránky (efekt po prekreslení)
            setPoZmazani((n) => n + 1)
          }}
        />
      )}
    </>
  )
}

/**
 * Riadok tabuľky dodávateľov: celý riadok otvára panel (čin = tlačidlo s názvom v prvej bunke s neviditeľnou plochou
 * cez riadok – `RIADOK_CIN`); neaktívny dodávateľ má tichý názov a štítok „neaktívny“.
 */
function RiadokDodavatela({ d, onOtvor }: { d: Dodavatel; onOtvor: () => void }) {
  const spojenie = spojenieDodavatela(d)
  const rabat = textRabatu(d.predvolenyRabat)
  return (
    <tr data-dodavatel={d.nazov} data-aktivny={d.aktivny ? 'ano' : 'nie'} className={cx(TABULKA.riadok, TABULKA.aktivny)}>
      <td className={cx(TABULKA.bunka, 'py-2.5')}>
        <button type="button" onClick={onOtvor} aria-haspopup="dialog" className={cx(RIADOK_CIN, 'flex min-h-11 w-full min-w-0 flex-col justify-center')}>
          <span className={cx('block text-[15px] font-bold leading-snug [overflow-wrap:anywhere]', d.aktivny ? 'text-ink' : 'text-ink-2')}>{d.nazov}</span>
          {d.ico && <span className="block text-[13px] font-medium text-ink-2 num">IČO {d.ico}</span>}
        </button>
      </td>
      <td className={cx(TABULKA.bunka, 'py-2.5')}>
        {d.kontakt || spojenie ? (
          <>
            {d.kontakt && <span className="block font-semibold [overflow-wrap:anywhere]">{d.kontakt}</span>}
            {spojenie && <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere]">{spojenie}</span>}
          </>
        ) : (
          <span className="text-ink-2">—</span>
        )}
      </td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo, rabat ? 'font-bold' : 'text-ink-2')}>{rabat ?? '—'}</td>
      <td className={cx(TABULKA.bunka, TABULKA.cislo, d.pocetPoloziek === 0 ? 'text-ink-2' : 'font-bold')}>{textPoloziek(d.pocetPoloziek)}</td>
      <td className={TABULKA.bunka}>{d.aktivny ? <Chip tone="uspech">aktívny</Chip> : <Chip tone="neutral">neaktívny</Chip>}</td>
    </tr>
  )
}
