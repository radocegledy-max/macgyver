'use client'

import { useId, useState } from 'react'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { TABULKA, TabulkaBunka } from '@/components/ui/Tabulka'
import { plural } from '@/lib/kalkulacia/format'
import type { KartaVymery, NavrhZmeny, PolozkaVymery } from '@/lib/pohlady/vymery'
import { CipyVyrazu } from './EditorVyrazu'

export type RiadokVymeryProps = {
  vymera: KartaVymery
  upravy: boolean
  /** klik na naviazanú položku – otvorí jej konfigurátor na položke (R52) */
  onPolozka: (p: PolozkaVymery) => void
  /** Premenovať / Upraviť výraz – dialóg (`VsetkyVymery`) */
  onUprav: (druh: 'nazov' | 'vyraz') => void
  onOdstran: () => NavrhZmeny
}

/** „5 položiek“, „4 položky + 1 prepísaná“ – počet naviazaných položiek (prepísané ručne zvlášť). */
function textPouzitia(polozky: readonly PolozkaVymery[]): string {
  const prepisane = polozky.filter((p) => p.prerusena).length
  const aktivne = polozky.length - prepisane
  return plural(aktivne, 'položka', 'položky', 'položiek') + (prepisane > 0 ? ` + ${prepisane} prepísaná` : '')
}

/**
 * Výmera v tabuľke „Viac výmer a úpravy“ – vlastný `<tbody data-vymera>` (riadok výmery a pod ním riadky na celú šírku:
 * naviazané položky, chyba výrazu, dôvod, prečo sa výmera nedá odstrániť). Stĺpce: Názov (a štítok zadaná / odvodená),
 * Kód, Hodnota s jednotkou, Výraz (štítky výmer a operátory), Kde sa používa (tlačidlo s počtom položiek rozbalí ich
 * zoznam – klik na položku otvorí jej konfigurátor), ⋯ (Premenovať, Upraviť výraz, Odstrániť výmeru). Použitú výmeru
 * odstrániť nemožno – dôvod sa ukáže pod riadkom (`role="status"`).
 */
export function RiadokVymery({ vymera: v, upravy, onPolozka, onUprav, onOdstran }: RiadokVymeryProps) {
  const [polozky, setPolozky] = useState(false)
  const [chyba, setChyba] = useState<string | null>(null)
  const id = useId()

  const akcie: PolozkaPonuky[] = [
    { text: 'Premenovať', onClick: () => onUprav('nazov'), rz: 'premenovat' },
    ...(v.odvodena ? [{ text: 'Upraviť výraz', onClick: () => onUprav('vyraz'), rz: 'upravit-vyraz' }] : []),
    {
      text: 'Odstrániť výmeru',
      nebezpecna: true,
      rz: 'odstranit',
      onClick: () => {
        const z = onOdstran()
        setChyba(z.ok ? null : z.chyba)
      },
    },
  ]
  const podRiadkom = 'border-t border-line-2 px-5 py-2.5'

  return (
    <tbody data-vymera={v.kod} className="border-t border-line-2 first-of-type:border-t-0">
      <tr className={TABULKA.riadok}>
        <TabulkaBunka className="min-w-48">
          <span className="block text-[15px] font-bold wrap-break-word">{v.nazov}</span>
          {v.odvodena ? (
            <Chip tone="accent" className="mt-1">
              {v.druh}
            </Chip>
          ) : (
            <span className="block text-[13px] font-medium text-ink-2">{v.druh}</span>
          )}
        </TabulkaBunka>
        <TabulkaBunka className="text-[13px] font-medium text-ink-2">
          <code className="font-[inherit] wrap-anywhere">{v.kod}</code>
        </TabulkaBunka>
        <TabulkaBunka cislo className="font-bold">
          {v.hodnota || '—'} <span className="font-medium text-ink-2">{v.mj}</span>
        </TabulkaBunka>
        <TabulkaBunka className="text-sm">
          {v.odvodena ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <CipyVyrazu casti={v.casti} />
            </span>
          ) : (
            <span className="text-ink-2">—</span>
          )}
        </TabulkaBunka>
        <TabulkaBunka>
          {v.polozky.length > 0 ? (
            <button
              type="button"
              onClick={() => setPolozky((o) => !o)}
              aria-expanded={polozky}
              aria-controls={`${id}-polozky`}
              className="-ml-2 inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-2 text-sm font-bold text-ink transition-colors duration-150 hover:bg-card-2"
            >
              {textPouzitia(v.polozky)}
              <Icon name="dole" size={16} className={cx('text-ink-2 transition-transform duration-200 motion-reduce:transition-none', polozky && 'rotate-180')} />
            </button>
          ) : (
            <span className="text-sm font-medium text-ink-2">nikde</span>
          )}
        </TabulkaBunka>
        <TabulkaBunka className="w-14 pl-0">{upravy && <PonukaAkcii nazov={`Ďalšie akcie – ${v.nazov}`} polozky={akcie} />}</TabulkaBunka>
      </tr>
      {v.chyba && (
        <tr>
          <td colSpan={6} className={podRiadkom}>
            <p className="rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{v.chyba.sprava}</p>
          </td>
        </tr>
      )}
      {polozky && (
        <tr>
          <td colSpan={6} className={cx(podRiadkom, 'bg-pas')}>
            <ul id={`${id}-polozky`} aria-label={`Položky naviazané na výmeru ${v.nazov}`} className="flex flex-col">
              {v.polozky.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => onPolozka(p)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-1 text-left text-sm font-semibold transition-colors duration-150 hover:bg-card-2"
                  >
                    <span className="min-w-0 flex-1">{p.nazov}</span>
                    <span className="shrink-0 text-[13px] font-medium text-ink-2">{p.tag}</span>
                    <Icon name="chevron" size={16} className="shrink-0 text-ink-2" />
                  </button>
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
      <tr>
        <td colSpan={6} role="status" className={chyba ? podRiadkom : 'p-0'}>
          {chyba && <p className="rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">{chyba}</p>}
        </td>
      </tr>
    </tbody>
  )
}
