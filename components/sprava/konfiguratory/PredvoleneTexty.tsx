'use client'

import { useRouter } from 'next/navigation'
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { KARTA_SPRAVY, NADPIS_KARTY } from '@/components/nastavenia/spolocne'
import { OznamPoradia, TlacidlaPoradia } from '@/components/sprava/ciselniky/Poradie'
import { posun, textPoradia, type Smer } from '@/components/sprava/ciselniky/poradie'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB } from '@/lib/kalkulacia/format'
import { MAX_POZNAMOK, MAX_SPLATOK } from '@/lib/sprava/vstupy'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { textDohody } from '@/components/modul/TermCard'
import {
  chybyTextov,
  novyKluc,
  poliaTextov,
  sucetPercent,
  textyZmenene,
  vstupTextov,
  zvysokDoSto,
  type PoliaTextov,
} from './formular'
import type { UlozNastavenie } from './NastaveniaKonfiguratora'

/** Blok vnútri karty (Poznámky, Termín, Platobné podmienky) ako karty modulu v zákazke. */
const BLOK = 'min-w-0 rounded-2xl bg-card-2 p-4'
const NADPIS_BLOKU = 'font-display text-base font-bold tracking-tight'
/** Biele pole na sivom bloku (ako poznámka modulu, iba na sivom podklade). */
const POLE = 'block min-h-11 w-full resize-y rounded-xl bg-card px-3 py-2.5 text-sm leading-5'
/** „Pridať poznámku“ / „Pridať splátku“ ako v karte modulu. */
const PRIDAT = 'mt-2 flex h-11 w-full items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-semibold text-(--g-ink) disabled:opacity-50'

/**
 * Predvolené texty novej zákazky (KONCEPT-2 §7.2): poznámky, termín a platobné podmienky, ktoré dostane konfigurátor
 * v každej novej zákazke (prázdnej aj zo sprievodcu). Tvary ako karty modulu v zákazke (Poznámky, Termín, Platobné
 * podmienky); termín iba dohodou s voľným textom – konkrétne dátumy patria zákazke. Splátky v % s kontrolou súčtu
 * 100 %. Jedno tlačidlo uloží všetko; existujúce zákazky sa nemenia.
 */
export function PredvoleneTexty({ n, uloz }: { n: NastavenieKonfiguratora; uloz: UlozNastavenie }) {
  const id = useId()
  const router = useRouter()
  const [f, setF] = useState<PoliaTextov>(() => poliaTextov(n))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [oznam, setOznam] = useState('')
  const koren = useRef<HTMLElement>(null)
  // po pridaní / odobratí / presune riadku sa focus presunie (selektor v karte)
  const fokus = useRef<string | null>(null)
  useLayoutEffect(() => {
    const ciel = fokus.current
    if (!ciel) return
    fokus.current = null
    koren.current?.querySelector<HTMLElement>(ciel)?.focus()
  })
  const zmenene = textyZmenene(f, n)
  const pracuje = hlasenie?.druh === 'pracuje'

  const nastav = (zmena: Partial<PoliaTextov>, bezChyb: string[] = []) => {
    setF((x) => ({ ...x, ...zmena }))
    if (bezChyb.length) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !bezChyb.some((b) => k === b || k.startsWith(`${b}.`)))))
  }

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pracuje) return
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const ch = chybyTextov(f)
    setChyby(ch)
    if (Object.keys(ch).length > 0) {
      setHlasenie({ druh: 'chyba', text: Object.values(ch)[0] as string })
      requestAnimationFrame(() => koren.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await uloz(vstupTextov(f))
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    setF(poliaTextov(o.nastavenie))
    setHlasenie({ druh: 'ok', text: 'Predvolené texty sú uložené. Dostane ich každá nová zákazka.' })
  }

  // poznámky
  const posunPoznamku = (i: number, smer: Smer) => {
    const novy = posun(f.poznamky, i, smer)
    const riadok = f.poznamky[i]
    if (!novy || !riadok) return
    fokus.current = `[data-poradie="${riadok.kluc}"] [data-smer="${smer}"]`
    nastav({ poznamky: novy }, ['poznamky'])
    setOznam(textPoradia(`Poznámka ${i + 1}`, smer === 'hore' ? i - 1 : i + 1, novy.length))
  }
  const pridajPoznamku = () => {
    const kluc = novyKluc()
    fokus.current = `[data-poznamka="${kluc}"] textarea`
    nastav({ poznamky: [...f.poznamky, { kluc, text: '' }] })
  }
  const odoberPoznamku = (i: number) => {
    fokus.current = '[data-rz="pridat-poznamku"]'
    nastav({ poznamky: f.poznamky.filter((_, j) => j !== i) }, ['poznamky'])
    setOznam(`Poznámka ${i + 1} je odobratá.`)
  }

  // splátky
  const pridajSplatku = () => {
    const kluc = novyKluc()
    fokus.current = `[data-splatka="${kluc}"] input`
    nastav({ platby: [...f.platby, { kluc, podiel: zvysokDoSto(f.platby), udalost: '' }] }, ['platby'])
  }
  const odoberSplatku = (i: number) => {
    fokus.current = '[data-rz="pridat-splatku"]'
    nastav({ platby: f.platby.filter((_, j) => j !== i) }, ['platby'])
    setOznam(`${i + 1}. splátka je odobratá.`)
  }
  const sucet = sucetPercent(f.platby)
  const sucetSedi = sucet === null || d(sucet).eq(100)

  return (
    <section id="texty" ref={koren} aria-labelledby={`${id}-n`} className={cx('mt-4 scroll-mt-24', KARTA_SPRAVY)} data-pcard>
      <h2 id={`${id}-n`} className={NADPIS_KARTY}>
        Predvolené texty novej zákazky
      </h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-2">
        Tieto poznámky, termín a splátky dostane konfigurátor v každej novej zákazke – rozpočtár ich v zákazke môže zmeniť. Existujúce zákazky sa nemenia.
      </p>
      <form noValidate aria-labelledby={`${id}-n`} onSubmit={odosli} className="mt-4">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {/* Poznámky */}
          <fieldset className={BLOK} data-rz="predvolene-poznamky">
            <legend className={cx(NADPIS_BLOKU, 'float-left w-full')}>Poznámky</legend>
            <p className="clear-both pt-1 text-xs text-ink-2">Idú klientovi do ponuky pod konfigurátor.</p>
            {f.poznamky.length === 0 ? (
              <p className="mt-3 text-sm text-ink-2">Bez poznámok.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {f.poznamky.map((p, i) => {
                  const chyba = chyby[`poznamky.${i}`]
                  return (
                    <li key={p.kluc} data-poznamka={p.kluc}>
                      <label className="block min-w-0">
                        <span className="sr-only">Poznámka {i + 1}</span>
                        <textarea
                          rows={2}
                          value={p.text}
                          maxLength={4000}
                          aria-invalid={chyba ? true : undefined}
                          aria-describedby={chyba ? `${id}-p${i}` : undefined}
                          onChange={(e) => {
                            const text = e.currentTarget.value
                            nastav({ poznamky: f.poznamky.map((x, j) => (j === i ? { ...x, text } : x)) }, [`poznamky.${i}`])
                          }}
                          className={cx(POLE, chyba && 'ring-2 ring-inset ring-error')}
                        />
                        {chyba && (
                          <span id={`${id}-p${i}`} className="mt-1 block text-xs font-medium text-error">
                            {chyba}
                          </span>
                        )}
                      </label>
                      <span className="flex items-center justify-between">
                        <TlacidlaPoradia
                          nazov={`poznámku ${i + 1}`}
                          kluc={p.kluc}
                          prvy={i === 0}
                          posledny={i === f.poznamky.length - 1}
                          onPosun={(smer) => posunPoznamku(i, smer)}
                          className="-ml-2"
                        />
                        <Button variant="ghost" size="icon" className="-mr-2" aria-label={`Odstrániť poznámku ${i + 1}`} onClick={() => odoberPoznamku(i)}>
                          <Icon name="zavriet" size={14} />
                        </Button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
            <button type="button" data-rz="pridat-poznamku" onClick={pridajPoznamku} disabled={f.poznamky.length >= MAX_POZNAMOK} className={PRIDAT}>
              <Icon name="plus" size={14} />
              Pridať poznámku
            </button>
          </fieldset>

          {/* Termín */}
          <div className={BLOK} data-rz="predvoleny-termin">
            <h3 className={NADPIS_BLOKU}>Termín</h3>
            <p className="pt-1 text-xs text-ink-2">Nová zákazka má termín dohodou. Dátumy sa zadávajú v zákazke.</p>
            <label htmlFor={`${id}-termin`} className="mt-3 block text-xs text-ink-2">
              Text termínu (nepovinné)
            </label>
            <input
              id={`${id}-termin`}
              value={f.termin}
              maxLength={500}
              autoComplete="off"
              placeholder="napr. cca 5 týždňov"
              aria-invalid={chyby.termin ? true : undefined}
              aria-describedby={`${id}-termin-n${chyby.termin ? ` ${id}-termin-c` : ''}`}
              onChange={(e) => nastav({ termin: e.currentTarget.value }, ['termin'])}
              className={cx('mt-1 h-11 w-full rounded-xl bg-card px-3 text-sm', chyby.termin && 'ring-2 ring-inset ring-error')}
            />
            {chyby.termin && (
              <p id={`${id}-termin-c`} className="mt-1 text-xs font-medium text-error">
                {chyby.termin}
              </p>
            )}
            <p id={`${id}-termin-n`} className="mt-2 text-xs text-ink-2">
              V ponuke bude: <span className="text-ink">„{textDohody({ rezim: 'dohoda', od: null, do: null, text: f.termin })}“</span>
            </p>
          </div>

          {/* Platobné podmienky */}
          <fieldset className={cx(BLOK, 'lg:col-span-2')} data-rz="predvolene-splatky">
            <legend className={cx(NADPIS_BLOKU, 'float-left w-full')}>Platobné podmienky</legend>
            <p className="clear-both pt-1 text-xs text-ink-2">Splátky v % zo sumy s DPH. Súčet musí byť 100{NB}%, alebo žiadne splátky.</p>
            {f.platby.length === 0 ? (
              <p className="mt-3 text-sm text-ink-2">Bez splátok.</p>
            ) : (
              <ol className="mt-3 flex max-w-3xl flex-col gap-3">
                {f.platby.map((p, i) => {
                  const chybaPodielu = chyby[`platby.${i}.podiel`]
                  const chybaUdalosti = chyby[`platby.${i}.udalost`]
                  return (
                    <li key={p.kluc} data-splatka={p.kluc}>
                      {/* pod 640 px: podiel a krížik v prvom riadku, text splátky cez celú šírku pod nimi */}
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                        <label className={cx('col-start-1 row-start-1 flex h-11 shrink-0 items-center gap-1 rounded-xl bg-card px-2.5 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus', chybaPodielu && 'ring-2 ring-inset ring-error')}>
                          <span className="sr-only">Podiel {i + 1}. splátky v percentách</span>
                          <input
                            inputMode="decimal"
                            autoComplete="off"
                            value={p.podiel}
                            aria-invalid={chybaPodielu ? true : undefined}
                            aria-describedby={chybaPodielu ? `${id}-s${i}-p` : undefined}
                            onChange={(e) => {
                              const podiel = e.currentTarget.value
                              nastav({ platby: f.platby.map((x, j) => (j === i ? { ...x, podiel } : x)) }, [`platby.${i}.podiel`, 'platby'])
                            }}
                            className="w-14 bg-transparent text-right text-sm font-semibold num focus-visible:outline-none"
                          />
                          <span className="text-sm text-ink-2">%</span>
                        </label>
                        <label className="col-span-3 row-start-2 block min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                          <span className="sr-only">Kedy sa platí {i + 1}. splátka</span>
                          <input
                            autoComplete="off"
                            value={p.udalost}
                            maxLength={300}
                            placeholder="napr. po podpise ZoD"
                            aria-invalid={chybaUdalosti ? true : undefined}
                            aria-describedby={chybaUdalosti ? `${id}-s${i}-u` : undefined}
                            onChange={(e) => {
                              const udalost = e.currentTarget.value
                              nastav({ platby: f.platby.map((x, j) => (j === i ? { ...x, udalost } : x)) }, [`platby.${i}.udalost`])
                            }}
                            className={cx('h-11 w-full rounded-xl bg-card px-3 text-sm', chybaUdalosti && 'ring-2 ring-inset ring-error')}
                          />
                        </label>
                        <Button variant="ghost" size="icon" className="col-start-3 row-start-1 -mr-2 shrink-0" aria-label={`Odstrániť ${i + 1}. splátku`} onClick={() => odoberSplatku(i)}>
                          <Icon name="zavriet" size={14} />
                        </Button>
                      </div>
                      {chybaPodielu && (
                        <p id={`${id}-s${i}-p`} className="mt-1 text-xs font-medium text-error">
                          {chybaPodielu}
                        </p>
                      )}
                      {chybaUdalosti && (
                        <p id={`${id}-s${i}-u`} className="mt-1 text-xs font-medium text-error">
                          {chybaUdalosti}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
            <button type="button" data-rz="pridat-splatku" onClick={pridajSplatku} disabled={f.platby.length >= MAX_SPLATOK} className={cx(PRIDAT, 'max-w-3xl')}>
              <Icon name="plus" size={14} />
              Pridať splátku
            </button>
            {sucet !== null && (
              <p
                data-rz="sucet-splatok"
                className={cx('mt-3 max-w-3xl rounded-xl px-3 py-2 text-sm font-medium', sucetSedi ? 'bg-card text-ink-2' : 'bg-error-soft text-error')}
                role={sucetSedi ? undefined : 'alert'}
              >
                Spolu <span className="num">{fcislo(sucet, 0, 4)}{NB}%</span>
                {sucetSedi ? '' : ' – súčet musí byť 100 %.'}
              </p>
            )}
            {chyby.platby && !chyby.platby.startsWith('Súčet') && <p className="mt-2 text-xs font-medium text-error">{chyby.platby}</p>}
          </fieldset>
        </div>
        <OznamPoradia text={oznam} />
        <RiadokStavu hlasenie={hlasenie} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="submit" size="md" aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            Uložiť texty novej zákazky
          </Button>
          {zmenene && (
            <span className="text-[13px] font-medium text-warn-ink" data-rz="neulozene">
              Neuložené zmeny
            </span>
          )}
        </div>
      </form>
    </section>
  )
}
