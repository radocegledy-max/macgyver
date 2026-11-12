'use client'

import Link from 'next/link'
import { useDeferredValue, useId, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { RiadokStavu, Stitok, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { norm, plural } from '@/lib/kalkulacia/format'
import { obrazovkaSpravy, textPoctuDodavatelov } from '@/lib/pohlady/sprava'
import type { Dodavatel } from '@/lib/sprava/typy'
import { HLAVICKA_STLPCOV } from '../ciselniky/spolocne'
import { odkazNaCennik, PanelDodavatela, textWebu, webAdresa } from './PanelDodavatela'

type Filter = 'vsetci' | 'aktivni' | 'neaktivni'

const FILTRE: readonly { kluc: Filter; nazov: string }[] = [
  { kluc: 'vsetci', nazov: 'Všetci' },
  { kluc: 'aktivni', nazov: 'Aktívni' },
  { kluc: 'neaktivni', nazov: 'Neaktívni' },
]
type Panel = { druh: 'novy' } | { druh: 'detail'; id: string } | null

/** Stĺpce od 1 280 px: Dodávateľ · Kontakt · Web · Položky v cenníku · Stav · akcia. */
const STLPCE = 'xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_112px_104px_96px]'

/** Hľadanie v názve, IČO, kontakte, e-maile, telefóne a webe bez diakritiky (všetky slová). */
function zhoda(d: Dodavatel, dopyt: string): boolean {
  const slova = norm(dopyt.trim()).split(/\s+/).filter(Boolean)
  if (slova.length === 0) return true
  const text = norm([d.nazov, d.ico, d.kontakt, d.email, d.telefon, d.web].join(' '))
  return slova.every((s) => text.includes(s))
}

/**
 * Správa · Dodávatelia (Koncept 2 §4): zoznam dodávateľov s počtom položiek v cenníku (odkaz do cenníka), filter
 * aktívni / neaktívni s počtami a hľadanie. Admin zakladá a upravuje v paneli (aj deaktivácia, zmazanie dodávateľa
 * bez položiek); Rozpočtár iba číta – v paneli vidí údaje a položky. Zoznam ako evidencia zákaziek: od 1 280 px
 * stĺpce, pod tým karty.
 */
export function SpravaDodavatelov({ dodavatelia: pociatocni, upravy }: { dodavatelia: Dodavatel[]; upravy: boolean }) {
  const id = useId()
  const [dodavatelia, setDodavatelia] = useState(pociatocni)
  const [filter, setFilter] = useState<Filter>('vsetci')
  const [dopyt, setDopyt] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const hladanie = useRef<HTMLInputElement>(null)
  const { ref } = useNabehStranky<HTMLDivElement>()

  const odlozenyDopyt = useDeferredValue(dopyt)
  const pocty = useMemo(
    () => ({
      vsetci: dodavatelia.length,
      aktivni: dodavatelia.filter((d) => d.aktivny).length,
      neaktivni: dodavatelia.filter((d) => !d.aktivny).length,
    }),
    [dodavatelia],
  )
  const vybrani = useMemo(
    () => dodavatelia.filter((d) => (filter === 'vsetci' || d.aktivny === (filter === 'aktivni')) && zhoda(d, odlozenyDopyt)),
    [dodavatelia, filter, odlozenyDopyt],
  )
  const otvoreny = panel?.druh === 'detail' ? (dodavatelia.find((d) => d.id === panel.id) ?? null) : null

  const nahrad = (d: Dodavatel) =>
    setDodavatelia((zoznam) => {
      const novy = zoznam.some((x) => x.id === d.id) ? zoznam.map((x) => (x.id === d.id ? d : x)) : [...zoznam, d]
      return novy.sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))
    })

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('dodavatelia')}
        pod={
          <>
            <p className="mt-2 text-sm font-semibold" data-rz="pocet-dodavatelov">
              {textPoctuDodavatelov(dodavatelia)}
            </p>
            {!upravy && <p className="mt-1 text-sm text-ink-2">Dodávateľov upravuje administrátor – vy ich vidíte na čítanie.</p>}
          </>
        }
        akcie={
          upravy && (
            <Button variant="primary" size="lg" onClick={() => setPanel({ druh: 'novy' })}>
              <Icon name="plus" />
              Pridať dodávateľa
            </Button>
          )
        }
      />

      {dodavatelia.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-3" data-rz="filtre-dodavatelov">
          {/* filtre ako v Prehľade zákaziek (Main:139–150): počet opacity-80 kvôli kontrastu AA */}
          <div role="group" aria-label="Filter dodávateľov" className="flex flex-wrap gap-1 rounded-2xl bg-card p-1 elev-card">
            {FILTRE.map((f) => {
              const zap = filter === f.kluc
              return (
                <button
                  key={f.kluc}
                  type="button"
                  onClick={() => setFilter(f.kluc)}
                  aria-pressed={zap}
                  className={cx('flex h-11 items-center rounded-xl px-3.5 text-sm font-medium', zap ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')}
                >
                  {f.nazov}
                  <span className="ml-1.5 text-xs font-semibold opacity-80 num">{pocty[f.kluc]}</span>
                </button>
              )
            })}
          </div>
          <label className="relative block w-full md:w-72 xl:ml-auto">
            <span className="sr-only">Hľadať dodávateľa (názov, IČO, kontakt)</span>
            <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              ref={hladanie}
              type="search"
              value={dopyt}
              onChange={(e) => setDopyt(e.target.value)}
              placeholder="Hľadať názov, IČO, kontakt"
              className="h-11 w-full rounded-2xl bg-card pl-11 pr-3 text-sm elev-card"
            />
          </label>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      {dodavatelia.length === 0 ? (
        <section role="status" aria-labelledby={`${id}-prazdne`} className="mt-8 max-w-2xl rounded-3xl bg-card p-5 elev-card md:p-6" data-pcard>
          <h2 id={`${id}-prazdne`} className="font-display text-lg font-bold tracking-tight">
            Zatiaľ tu nie je žiadny dodávateľ
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            {upravy
              ? 'Pridajte firmy, od ktorých nakupujete materiál a služby. Potom ich priradíte k položkám cenníka.'
              : 'Dodávateľov pridáva administrátor. Keď nejakého pridá, uvidíte ho tu.'}
          </p>
        </section>
      ) : (
        <section aria-labelledby={`${id}-zoznam`} className="mt-4 rounded-3xl bg-card p-3 elev-card md:p-5" data-pcard>
          <h2 id={`${id}-zoznam`} className="sr-only">
            Zoznam dodávateľov
          </h2>
          <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'xl:grid', STLPCE)}>
            <span>Dodávateľ</span>
            <span>Kontakt</span>
            <span>Web</span>
            <span>V cenníku</span>
            <span>Stav</span>
            <span />
          </div>
          {vybrani.length === 0 ? (
            <p role="status" className="px-2 py-6 text-sm text-ink-2">
              {odlozenyDopyt.trim() ? `Hľadaniu „${odlozenyDopyt.trim()}“ nezodpovedá žiadny dodávateľ.` : 'V tomto filtri nie je žiadny dodávateľ.'}
            </p>
          ) : (
            <ul aria-label="Dodávatelia">
              {vybrani.map((d) => (
                <RiadokDodavatela key={d.id} d={d} upravy={upravy} onOtvor={() => setPanel({ druh: 'detail', id: d.id })} />
              ))}
            </ul>
          )}
        </section>
      )}

      {panel && (panel.druh === 'novy' || otvoreny) && (
        <PanelDodavatela
          key={panel.druh === 'novy' ? 'novy' : panel.id}
          dodavatel={panel.druh === 'novy' ? null : otvoreny}
          upravy={upravy}
          nazvy={dodavatelia.map((d) => ({ id: d.id, nazov: d.nazov }))}
          onZavri={() => setPanel(null)}
          onUlozeny={(d, sprava) => {
            nahrad(d)
            setHlasenie({ druh: 'ok', text: sprava })
            if (panel.druh === 'novy') setPanel(null)
          }}
          onZmazany={(d) => {
            setPanel(null)
            setDodavatelia((zoznam) => zoznam.filter((x) => x.id !== d.id))
            setHlasenie({ druh: 'ok', text: `Dodávateľ „${d.nazov}“ je zmazaný.` })
            // riadok zmizol – focus na hľadanie (inak by spadol na začiatok stránky)
            requestAnimationFrame(() => hladanie.current?.focus())
          }}
        />
      )}
    </div>
  )
}

function RiadokDodavatela({ d, upravy, onOtvor }: { d: Dodavatel; upravy: boolean; onOtvor: () => void }) {
  const web = webAdresa(d.web)
  const kontakt = d.kontakt || d.email || d.telefon
  return (
    <li data-dodavatel={d.nazov} className={cx('border-b border-line last:border-b-0', !d.aktivny && 'opacity-80')}>
      <div className={cx('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl px-2 py-3 xl:py-2', STLPCE)}>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold leading-5 [overflow-wrap:anywhere]">{d.nazov}</span>
          {d.ico && <span className="block text-xs text-ink-2 num">IČO {d.ico}</span>}
        </span>

        <span className="col-start-2 row-start-1 self-start xl:col-start-6 xl:justify-self-end xl:self-center">
          <Button variant="ghost" size="tight" aria-label={`${upravy ? 'Upraviť' : 'Detail'} – ${d.nazov}`} onClick={onOtvor} aria-haspopup="dialog">
            {upravy ? 'Upraviť' : 'Detail'}
          </Button>
        </span>

        {/* pod 1 280 px riadok údajov pod názvom; od 1 280 px bunky (contents) */}
        <span className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-2 xl:col-span-1 xl:contents">
          <span className="min-w-0 xl:col-start-2 xl:row-start-1">
            {kontakt ? (
              <span className="flex flex-col gap-0.5 xl:text-sm">
                {d.kontakt && <span className="text-ink">{d.kontakt}</span>}
                {(d.email || d.telefon) && (
                  <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                    {d.email && (
                      <a href={`mailto:${d.email}`} className="truncate underline-offset-2 hover:underline">
                        {d.email}
                      </a>
                    )}
                    {d.telefon && (
                      <a href={`tel:${d.telefon.replace(/[^\d+]/g, '')}`} className="whitespace-nowrap underline-offset-2 hover:underline num">
                        {d.telefon}
                      </a>
                    )}
                  </span>
                )}
              </span>
            ) : (
              <span aria-hidden="true" className="hidden xl:inline xl:text-sm">
                —
              </span>
            )}
          </span>
          <span className="min-w-0 xl:col-start-3 xl:row-start-1 xl:text-sm">
            {web ? (
              <a href={web} target="_blank" rel="noopener noreferrer" className="block truncate underline-offset-2 hover:underline">
                {textWebu(d.web)}
                <span className="sr-only"> (otvorí sa v novom okne)</span>
              </a>
            ) : (
              <span aria-hidden="true" className="hidden xl:inline">
                —
              </span>
            )}
          </span>
          <span className="xl:col-start-4 xl:row-start-1 xl:text-sm">
            {d.pocetPoloziek > 0 ? (
              <Link href={odkazNaCennik(d.id)} className="font-semibold text-ink underline underline-offset-2 num" aria-label={`${plural(d.pocetPoloziek, 'položka', 'položky', 'položiek')} v cenníku – ${d.nazov}`}>
                {plural(d.pocetPoloziek, 'položka', 'položky', 'položiek')}
                <span className="xl:hidden"> v cenníku</span>
              </Link>
            ) : (
              <span className="num">
                0 položiek<span className="xl:hidden"> v cenníku</span>
              </span>
            )}
          </span>
          <span className="xl:col-start-5 xl:row-start-1">{d.aktivny ? <Badge tone="profit">aktívny</Badge> : <Stitok>neaktívny</Stitok>}</span>
        </span>
      </div>
    </li>
  )
}
