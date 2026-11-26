'use client'

import { cx } from '@/components/ui/cx'
import { Icon, ikonaDlazdice } from '@/components/ui/Icon'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'

/** Id editora stĺpca pod mriežkou (`aria-controls` hlavičky stĺpca a tlačidla veci na mobile). */
export const ID_EDITORA_STLPCA = 'editor-stlpca'

/** Selektor tlačidla hlavičky stĺpca (focus po zavretí editora, po Vrátiť z odobratia stĺpca). */
export const selHlavickyStlpca = (kluc: string) => `[data-rz="hlavicka-stlpca"][data-stlpec="${CSS.escape(kluc)}"]`

export type HlavickaStlpcaProps = {
  /** kľúč stĺpca (`<vec>:<poradie>`) */
  kluc: string
  ikona: string
  /** „Zásuvky · sadrokartón“ */
  nazov: string
  /** „25 ks · 743,57 €“ / „od 29,74 € za kus“ */
  popis: string
  /** id výskytu stĺpca (skok zvonka, agent) */
  vyskyt: string
  dlazdica: string
  otvoreny: boolean
  /** ďalší stĺpec veci má ✕ (odobratie s oznamom a Vrátiť) */
  odobratelny: boolean
  /** Čitateľ: hlavička bez tlačidla */
  upravy: boolean
  onPrepni: () => void
  onOdober: () => void
}

/**
 * Hlavička stĺpca mriežky (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5 `HlavickaStlpca`, ukážka `.gr-hb`): tlačidlo
 * `aria-expanded` s ikonou, názvom a „od 29,74 € za kus“ / „25 ks · 743,57 €“ – otvorí editor stĺpca pod mriežkou,
 * druhý klik ho zavrie; ďalší stĺpec tej istej veci má ✕. Text a čísla sú z pohľadu (`mriezka`).
 */
export function HlavickaStlpca({ kluc, ikona, nazov, popis, vyskyt, dlazdica, otvoreny, odobratelny, upravy, onPrepni, onOdober }: HlavickaStlpcaProps) {
  const ref = useZvyraznenie<HTMLSpanElement>(`hs:${kluc}`, popis)
  const obsah = (
    <>
      <span className="flex items-center justify-center gap-1.5 text-center text-[13.5px] font-extrabold leading-tight">
        <Icon name={ikonaDlazdice(ikona)} size={18} className="shrink-0 text-accent-ink" />
        <span>{nazov}</span>
      </span>
      <span ref={ref} className={cx('rounded-[5px] px-0.5 text-xs font-semibold whitespace-nowrap num', otvoreny ? 'text-accent-ink' : 'text-ink-2')} data-rz="popis-stlpca">
        {popis}
      </span>
    </>
  )
  return (
    <div className="relative flex items-stretch justify-center">
      {upravy ? (
        <button
          type="button"
          aria-expanded={otvoreny}
          aria-controls={otvoreny ? ID_EDITORA_STLPCA : undefined}
          onClick={onPrepni}
          data-rz="hlavicka-stlpca"
          data-stlpec={kluc}
          data-dlazdica={dlazdica}
          data-vyskyt={vyskyt}
          className={cx(
            'flex min-h-[58px] w-full min-w-[112px] flex-col items-center justify-end gap-0.5 rounded-[10px] border px-1.5 py-1.5 text-ink transition-colors duration-150',
            otvoreny ? 'border-accent bg-accent-soft text-accent-ink' : 'border-transparent hover:border-ramik',
            odobratelny && 'pr-[30px]',
          )}
        >
          {obsah}
        </button>
      ) : (
        <div className="flex min-h-[58px] w-full min-w-[112px] flex-col items-center justify-end gap-0.5 px-1.5 py-1.5" data-rz="hlavicka-stlpca" data-stlpec={kluc}>
          {obsah}
        </div>
      )}
      {upravy && odobratelny && (
        <button
          type="button"
          onClick={onOdober}
          aria-label={`Odobrať stĺpec ${nazov}`}
          title="Odobrať stĺpec"
          data-rz="odobrat-stlpec"
          className="absolute right-0.5 top-1 grid size-7 place-items-center rounded-lg text-ink-2 transition-colors duration-150 after:absolute after:-inset-2 after:content-[''] hover:bg-card hover:text-ink"
        >
          <Icon name="zavriet" size={14} />
        </button>
      )}
    </div>
  )
}
