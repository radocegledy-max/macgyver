'use client'

import type { ReactNode } from 'react'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { Dlazdica } from '@/lib/kalkulacia/konfigurator/typy'
import type { CenaNahladu } from '@/lib/sprava/definicia/nahlad'
import { IkonaDlazdice } from './prvky'

/** Plocha karty dlaždice – tá istá ako v zákazke (ikona v akcentovom štvorci, názov, cena, kruh vpravo). */
const KARTA = 'flex min-h-[78px] w-full items-center gap-3.5 rounded-card border border-line bg-card px-4 py-3.5 text-left'

/** Obsah karty: ikona, názov, cena („od 60,00 € / m²“), štítok príklad. */
function Obsah({ dl, cena, vpravo, predpona }: { dl: Pick<Dlazdica, 'nazov' | 'ikona' | 'skryta'>; cena: CenaNahladu | null; vpravo: ReactNode; predpona?: string }) {
  return (
    <>
      <span aria-hidden="true" className={cx('grid size-11 shrink-0 place-items-center rounded-xl', dl.skryta ? 'bg-card-2 text-ink-2' : 'bg-accent-soft text-accent-ink')}>
        <IkonaDlazdice ikona={dl.ikona} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block text-[15px] font-bold [overflow-wrap:anywhere]', dl.skryta ? 'text-ink-2' : 'text-ink')}>
          {predpona && <span className="sr-only">{predpona} </span>}
          {dl.nazov}
        </span>
        {cena && (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-ink-2 num" data-rz="cena-dlazdice">
            {cena.text}
            {cena.priklad && <Chip tone="estimate">príklad</Chip>}
            {dl.skryta && (
              <Chip data-rz="skryta-dlazdica" title="Nová zákazka ju neponúka">
                skrytá
              </Chip>
            )}
          </span>
        )}
      </span>
      {vpravo}
    </>
  )
}

/**
 * Karta dlaždice v editore Správy – vyzerá ako dlaždica v zákazke (náhľad). Klik otvorí panel dlaždice; prístupný
 * názov je obsah karty so skrytou predponou („Upraviť dlaždicu Dlažba od 38,00 € / m²“ – viditeľný text je v názve).
 */
export function KartaDlazdice({ dl, cena, onUprav, sPonukou = false }: { dl: Dlazdica; cena: CenaNahladu; onUprav: () => void; sPonukou?: boolean }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onUprav}
      data-dlazdica={dl.nazov}
      className={cx(KARTA, 'transition-colors duration-150 hover:border-accent', sPonukou && 'pr-14')}
    >
      <Obsah
        dl={dl}
        cena={cena}
        predpona="Upraviť dlaždicu"
        vpravo={
          !sPonukou && (
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink-2">
              <Icon name="ceruzka" size={14} />
            </span>
          )
        }
      />
    </button>
  )
}

/** Náhľad karty v paneli (bez tlačidla): „Takto ju uvidí rozpočtár“. */
export function NahladKarty({ dl, cena }: { dl: Pick<Dlazdica, 'nazov' | 'ikona'>; cena: CenaNahladu | null }) {
  return (
    <div className={KARTA} data-rz="nahlad-dlazdice">
      <Obsah
        dl={dl}
        cena={cena}
        vpravo={
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-line text-ink-2">
            <Icon name="plus" size={14} />
          </span>
        }
      />
    </div>
  )
}

/**
 * „Vlastná práca“ (alebo názov z textov definície) na konci kroku (ako v zákazke) – iba na ukážku, zapína sa v nastavení
 * kroku. `mnozstvo` = rozpočtár zadáva množstvo (definícia bez plôch – 02, 03; tá istá podmienka ako `VlastnaPraca`),
 * inak vyberá, odkiaľ sa množstvo vezme.
 */
export function KartaVlastnejPrace({ nazov, mnozstvo = false }: { nazov?: string; mnozstvo?: boolean }) {
  return (
    <div className={cx(KARTA, 'border-dashed')} data-rz="vlastna-praca">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-card-2 text-ink-2">
        <Icon name="plus" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold text-ink">{nazov ?? 'Vlastná práca'}</span>
        <span className="block text-sm font-medium text-ink-2">{mnozstvo ? 'Názov, jednotka, množstvo a cena' : 'Názov, jednotka, cena a odkiaľ množstvo'} – doplní rozpočtár</span>
      </span>
    </div>
  )
}
