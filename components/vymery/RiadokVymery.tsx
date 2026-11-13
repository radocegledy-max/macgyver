'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole } from '@/components/ui/Pole'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import type { KartaVymery, NavrhZmeny, PolozkaVymery } from '@/lib/pohlady/vymery'
import { CipyVyrazu, EditorVyrazu } from './EditorVyrazu'

export type RiadokVymeryProps = {
  vymera: KartaVymery
  upravy: boolean
  /** klik na naviazanú položku – otvorí jej konfigurátor na položke (R52) */
  onPolozka: (p: PolozkaVymery) => void
  onNazov: (text: string) => NavrhZmeny
  /** uloženie výrazu odvodenej výmery; vráti chybu na zobrazenie pri poli */
  onVyraz: (text: string) => NavrhZmeny
  onOdstran: () => NavrhZmeny
  /** výmery na vloženie do výrazu */
  cipy: { kod: string; text: string }[]
}

type Uprava = 'nazov' | 'vyraz' | null

/**
 * Riadok výmery vo „Viac výmer a úpravy“ (doterajšia karta výmery v novom vzhľade – linka nad riadkom, bez tieňa a
 * farby skupiny): názov, druh (zadaná / odvodená s výrazom), hodnota s jednotkou, ponuka ⋯ (Premenovať, Upraviť výraz,
 * Odstrániť výmeru) a tichý rozbaľovač naviazaných položiek – klik na položku otvorí jej konfigurátor.
 *
 * Úprava (názov, výraz) sa otvorí pod riadkom; Enter uloží, Esc zruší. Použitú výmeru odstrániť nemožno – dôvod sa
 * ukáže pri riadku (`role="status"`).
 */
export function RiadokVymery({ vymera: v, upravy, onPolozka, onNazov, onVyraz, onOdstran, cipy }: RiadokVymeryProps) {
  const [uprava, setUprava] = useState<Uprava>(null)
  const [polozky, setPolozky] = useState(false)
  const [nazov, setNazov] = useState(v.nazov)
  const [chybaNazvu, setChybaNazvu] = useState<string | null>(null)
  const [chyba, setChyba] = useState<string | null>(null)
  const id = useId()

  const otvor = (u: Uprava) => {
    setUprava(u)
    setChyba(null)
    setChybaNazvu(null)
    setNazov(v.nazov)
  }
  const ulozNazov = () => {
    const z = onNazov(nazov)
    if (z.ok) setUprava(null)
    else setChybaNazvu(z.chyba)
  }

  const akcie: PolozkaPonuky[] = [
    { text: 'Premenovať', onClick: () => otvor('nazov'), rz: 'premenovat' },
    ...(v.odvodena ? [{ text: 'Upraviť výraz', onClick: () => otvor('vyraz'), rz: 'upravit-vyraz' }] : []),
    {
      text: 'Odstrániť výmeru',
      nebezpecna: true,
      rz: 'odstranit',
      onClick: () => {
        otvor(null)
        const z = onOdstran()
        if (!z.ok) setChyba(z.chyba)
      },
    },
  ]

  return (
    <li data-vymera={v.kod} className="border-t border-line py-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 pt-2.5">
          <h3 className="font-semibold wrap-break-word">{v.nazov}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
            {v.odvodena ? (
              <>
                <span>odvodená:</span>
                <CipyVyrazu casti={v.casti} />
              </>
            ) : (
              'zadaná'
            )}
          </p>
        </div>
        <p className="shrink-0 py-2.5 text-right font-semibold num">
          {v.hodnota || '—'} <span className="font-normal text-ink-2">{v.mj}</span>
        </p>
        {upravy && <PonukaAkcii nazov={`Upraviť výmeru ${v.nazov}`} polozky={akcie} />}
      </div>
      {v.chyba && uprava !== 'vyraz' && <p className="mt-1 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{v.chyba.sprava}</p>}

      {v.polozky.length > 0 ? (
        <button
          type="button"
          onClick={() => setPolozky((o) => !o)}
          aria-expanded={polozky}
          aria-controls={`${id}-polozky`}
          className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-sm font-semibold text-ink-2 transition-colors duration-150 hover:text-ink"
        >
          {v.pocet}
          <Icon name="dole" size={16} className={cx('transition-transform duration-200 motion-reduce:transition-none', polozky && 'rotate-180')} />
        </button>
      ) : (
        <p className="text-sm text-ink-2">Žiadna naviazaná položka</p>
      )}
      {polozky && (
        <ul id={`${id}-polozky`} aria-label={`Položky naviazané na výmeru ${v.nazov}`} className="mb-1 flex flex-col">
          {v.polozky.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPolozka(p)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1 text-left text-sm transition-colors duration-150 hover:bg-card-2"
              >
                <span className="min-w-0 flex-1">{p.nazov}</span>
                <span className="shrink-0 text-[13px] text-ink-2">{p.tag}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {upravy && uprava === 'nazov' && (
        <form
          noValidate
          className="mt-2 flex flex-wrap items-end gap-2 rounded-card bg-card-2 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            ulozNazov()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setUprava(null)
            }
          }}
        >
          <Pole
            popis="Nový názov výmery"
            autoFocus
            value={nazov}
            chyba={chybaNazvu ?? undefined}
            onChange={(e) => {
              setNazov(e.target.value)
              setChybaNazvu(null)
            }}
            className="min-w-0 flex-[1_1_240px]"
          />
          <Button type="submit" variant="secondary" size="md">
            Uložiť názov
          </Button>
          <Button variant="quiet" size="md" onClick={() => setUprava(null)}>
            Zrušiť
          </Button>
        </form>
      )}
      {upravy && uprava === 'vyraz' && v.odvodena && (
        <div className="mt-2 rounded-card bg-card-2 p-4">
          <EditorVyrazu
            pociatocny={v.vyraz ?? ''}
            cipy={cipy}
            popis="Výraz"
            tlacidlo="Uložiť výraz"
            autoFocus
            onUloz={(text) => {
              const z = onVyraz(text)
              if (z.ok) setUprava(null)
              return z
            }}
            onZrus={() => setUprava(null)}
          />
        </div>
      )}
      <div role="status">{chyba && <p className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{chyba}</p>}</div>
    </li>
  )
}
