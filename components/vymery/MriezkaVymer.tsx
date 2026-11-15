'use client'

import { useId, type ReactNode } from 'react'
import { Pole } from '@/components/modul/Pole'
import { cx } from '@/components/ui/cx'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import type { KartaVymery, PoleVymery } from '@/lib/pohlady/vymery'

export type MriezkaVymerProps = {
  polia: readonly PoleVymery[]
  /** odvodené výmery zákazky (výraz z ostatných) – pod poľami ako tichý výsledok */
  odvodene: readonly Pick<KartaVymery, 'kod' | 'nazov' | 'hodnota' | 'mj' | 'chyba'>[]
  upravy: boolean
  /** potvrdenie hodnoty poľa (výmera zákazky aj bežná výmera, ktorú zákazka ešte nemá) */
  onHodnota: (pole: PoleVymery, text: string) => void
  /** nadpis boxu (krok 2 s boxom Miestnosti nad ním: „Ďalšie výmery“) */
  nadpis?: ReactNode
}

/**
 * Polia výmer kroku 2 v boxe (Vzhľad B §4.3): mriežka dvoch (od 768 px) až troch (od 1 280 px) stĺpcov, štítok
 * s názvom výmery nad poľom, pole = číslo (700) a tichá jednotka v rámiku 44 px. Pole sa správa ako bunky konfigurátora
 * (`Pole` – focus označí text, Enter / Tab potvrdí, Esc vráti, slovenské čísla „72,8“; neplatné číslo sa zahodí).
 * Prístupný názov „Plocha stien v m²“. Pod poľami (oddelené linkou) odvodené výmery ako tichý výsledok – „Maľba biela
 * 95,60 m²“; menia sa samy, pole nemajú. Iba na čítanie: polia `readonly` s tichou plochou. S `nadpis` má box hlavičku
 * (15 px / 800) s tichou vetou, pre ktoré konfigurátory výmery sú.
 */
export function MriezkaVymer({ polia, odvodene, upravy, onHodnota, nadpis }: MriezkaVymerProps) {
  const id = useId()
  return (
    <section aria-labelledby={nadpis ? `${id}-n` : undefined} data-rz="box-vymer" className="mt-6 rounded-card bg-card ramik">
      {nadpis && (
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 px-5 pt-4 md:px-6">
          <h2 id={`${id}-n`} className={NADPIS_BLOKU}>
            {nadpis}
          </h2>
          <span className="text-[13px] font-medium text-ink-2">Pre konfigurátory, ktoré ešte nepočítajú z miestností.</span>
        </div>
      )}
      {polia.length > 0 && (
        <div data-rz="polia-vymer" className={cx('grid gap-x-5 gap-y-4 p-5 md:grid-cols-2 md:p-6 xl:grid-cols-3', nadpis !== undefined && 'pt-4 md:pt-4')}>
          {polia.map((p) => (
            <label key={p.kod} data-vymera={p.kod} data-bezna={p.bezna ? '' : undefined} className={cx('flex min-w-0 flex-col gap-1.5', TRIEDA_STITKU)}>
              <span className="wrap-break-word">
                {p.nazov}
                <span className="sr-only"> v {p.mj}</span>
              </span>
              <span className="relative flex items-center">
                <Pole
                  kluc={`v:${p.kod}`}
                  hodnota={p.hodnota}
                  readOnly={!upravy}
                  onPotvrd={(text) => onHodnota(p, text)}
                  className={cx(TRIEDA_POLA, 'pr-14 font-bold num read-only:bg-card-2')}
                />
                <span aria-hidden="true" className="pointer-events-none absolute right-3.5 text-base font-medium text-ink-2">
                  {p.mj}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
      {odvodene.length > 0 && (
        <div data-rz="odvodene-vymery" className={cx('px-5 py-3.5 md:px-6', polia.length > 0 && 'border-t border-line-2')}>
          <p className="stitok-stlpca text-ink-2">Odvodené výmery</p>
          <dl className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {odvodene.map((v) => (
              <div key={v.kod} data-odvodena={v.kod} className="flex items-baseline gap-2">
                <dt className="font-medium text-ink-2">{v.nazov}</dt>
                <dd className="font-bold num">
                  {v.chyba ? <span className="font-medium text-error">nedá sa vypočítať</span> : v.hodnota ? `${v.hodnota} ${v.mj}` : '—'}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  )
}
