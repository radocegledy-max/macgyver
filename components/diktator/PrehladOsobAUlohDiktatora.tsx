'use client'

import { useMemo } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import {
  formatujDatumDiktatorSk,
  formatujKratkyDatumDiktatorSk,
  type ProjektDiktatora,
  type VypocetDiktatora,
  type VypocitanyKrokDiktatora,
} from '@/lib/diktator'
import { inicialy } from '@/lib/paleta'

export type PrehladOsobAUlohDiktatoraProps = {
  projekt: ProjektDiktatora
  vypocet: VypocetDiktatora
  ulozeneVDb: boolean
  zobrazOsoby: boolean
  zobrazUlohy: boolean
  upravy: boolean
  onPrepniStavKroku: (krok: VypocitanyKrokDiktatora) => void
}

/**
 * Sekcia 3C (Zoznam zodpovedných osôb) a 3D (Zoznam úloh projektu) Diktátora.
 */
export function PrehladOsobAUlohDiktatora({
  projekt,
  vypocet,
  ulozeneVDb,
  zobrazOsoby,
  zobrazUlohy,
  upravy,
  onPrepniStavKroku,
}: PrehladOsobAUlohDiktatoraProps) {
  const zoznamOsob = useMemo(() => {
    const mapa = new Map<
      string,
      {
        kluc: string
        meno: string
        funkcia: string
        email: string
        dniSpolu: number
        kroky: VypocitanyKrokDiktatora[]
      }
    >()
    for (const cs of vypocet.vypocitaneKroky) {
      const kluc = cs.vyriesenaOsoba?.id || cs.osobaId || `nepriradene:${cs.vyriesenaOsobaMeno}`
      const existuje = mapa.get(kluc) ?? {
        kluc,
        meno: cs.vyriesenaOsobaMeno,
        funkcia: cs.vyriesenaOsobaFunkcia,
        email: cs.vyriesenaOsobaEmail,
        dniSpolu: 0,
        kroky: [],
      }
      existuje.dniSpolu += cs.trvanieDni
      existuje.kroky.push(cs)
      mapa.set(kluc, existuje)
    }
    return [...mapa.values()]
  }, [vypocet.vypocitaneKroky])

  const ulohyKrokov = useMemo(() => vypocet.vypocitaneKroky.filter((k) => k.doUloh), [vypocet.vypocitaneKroky])

  return (
    <>
      {zobrazOsoby && (
        <section aria-label="Zoznam zodpovedných osôb" data-rz="diktator-osoby" className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 px-1">
            <Icon name="pouzivatel" size={15} className="text-accent-ink" />
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
              Zoznam zodpovedných osôb ({zoznamOsob.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {zoznamOsob.map((osoba) => (
              <div key={osoba.kluc} className="flex flex-col gap-3 rounded-card border border-line bg-card p-4">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-accent-soft text-[12.5px] font-extrabold text-accent-ink"
                    >
                      {osoba.meno === 'Nepriradené' ? '?' : inicialy(osoba.meno)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-bold text-ink">{osoba.meno}</div>
                      <div className="truncate text-[12px] text-ink-2">
                        {osoba.funkcia || 'Zodpovedná osoba'}
                        {osoba.email ? ` · ${osoba.email}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="num shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-[12px] font-bold text-accent-ink">
                    {osoba.dniSpolu} d
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {osoba.kroky.map((cs) => (
                    <div
                      key={cs.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-[12px]"
                      style={{
                        backgroundColor: cs.farbaMeta.bg,
                        color: cs.farbaMeta.text,
                        borderLeft: `3px solid ${cs.farbaMeta.solid}`,
                      }}
                    >
                      <span className="font-bold">
                        [{projekt.cislo}] {cs.poradie}. {cs.nazov}
                      </span>
                      <span className="num font-semibold">
                        {formatujKratkyDatumDiktatorSk(cs.startIso)} – {formatujKratkyDatumDiktatorSk(cs.koniecIso)} (
                        {cs.trvanieDni} d)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {zobrazUlohy && (
        <section aria-label="Zoznam úloh projektu" data-rz="diktator-ulohy" className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 px-1">
            <Icon name="fajka" size={14} className="text-accent-ink" />
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
              Zoznam úloh (Taskov) projektu ({ulohyKrokov.length})
            </h2>
          </div>

          <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-card">
            {ulohyKrokov.length === 0 ? (
              <div className="px-4 py-4 text-[13.5px] text-ink-2">
                Žiadny krok nemá zapnuté ukladanie do zoznamu úloh — zapni ho v parametroch kroku vyššie.
              </div>
            ) : (
              ulohyKrokov.map((cs) => {
                const hotovo = cs.stav === 'splnena'
                return (
                  <div key={cs.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-[260px] flex-1 items-start gap-3">
                      <button
                        type="button"
                        disabled={!upravy}
                        onClick={() => onPrepniStavKroku(cs)}
                        aria-label={
                          hotovo
                            ? `Označiť úlohu ${cs.nazovUlohy} ako otvorenú`
                            : `Označiť úlohu ${cs.nazovUlohy} ako splnenú`
                        }
                        className={cx(
                          'mt-0.5 grid size-6 shrink-0 place-items-center rounded-[7px] border-2 transition-colors',
                          hotovo
                            ? 'border-profit bg-profit text-white'
                            : 'border-line bg-card text-transparent hover:border-accent',
                          !upravy && 'cursor-default opacity-60',
                        )}
                      >
                        <Icon name="fajka" size={13} strokeWidth={2.8} />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className={cx('text-[13.5px] font-bold', hotovo ? 'text-ink-2 line-through' : 'text-ink')}>
                          {cs.nazovUlohy}
                        </div>
                        {cs.popis && <div className="mt-0.5 text-[12.5px] text-ink-2">{cs.popis}</div>}
                        <div className="num mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-2">
                          <span>
                            Zodpovedná osoba: <strong className="text-ink">{cs.vyriesenaOsobaMeno}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Okno: {formatujDatumDiktatorSk(cs.startIso, false)} – {formatujDatumDiktatorSk(cs.koniecIso, false)}
                          </span>
                          {cs.cakaNaPredchodcu && !hotovo && (
                            <span className="rounded-full bg-error-soft px-2 py-0.5 text-[10.5px] font-bold text-error">
                              Čaká na dokončenie predchádzajúceho kroku
                            </span>
                          )}
                          <span
                            className={cx(
                              'rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                              ulozeneVDb ? 'bg-profit-soft text-profit' : 'bg-card-2 text-ink-2',
                            )}
                          >
                            {ulozeneVDb ? 'Uložené v projekte' : 'Zapíše sa po uložení projektu'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="num shrink-0 text-right">
                      <div className="text-[11px] font-semibold text-ink-2">Termín splnenia</div>
                      <div className={cx('text-[13px] font-bold', cs.jePoTermine ? 'text-error' : 'text-ink')}>
                        {formatujDatumDiktatorSk(cs.koniecIso)}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>
      )}
    </>
  )
}
