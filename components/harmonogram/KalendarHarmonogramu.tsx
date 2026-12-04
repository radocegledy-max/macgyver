'use client'

import { DNI_TYZDNA_SK, type MesiacKalendara } from '@/lib/harmonogram'
import { cx } from '@/components/ui/cx'

export type KalendarHarmonogramuProps = {
  mesiace: readonly MesiacKalendara[]
  nazovZakazky: string
  cisloZakazky: string
  klient: string | null
  adresa: string | null
  poznamka: string
  /** Zvýraznená profesia z legendy (`null` = všetky naplno). */
  zvyraznenaProfesia: string | null
  /** Klik na etapu v kalendári (otvorí rýchlu úpravu). */
  onVyberEtapu?: (etapaId: string) => void
}

/**
 * Interaktívny mesačný kalendár Harmonogramu prác a dodávok (1 mesiac = 1 čistá A4-like karta).
 * Vizuálne verný tlačovej predlohe: rok a mesiac vľavo, Pondelok prvý deň v týždni v strede, adresa a poznámka o zameraní
 * vpravo, 7 stĺpcov pondelok–nedeľa, sivé víkendy a farebné pruhy profesií vrátane viacerých súbežných profesií v jednom dni.
 */
export function KalendarHarmonogramu({
  mesiace,
  nazovZakazky,
  cisloZakazky,
  klient,
  adresa,
  poznamka,
  zvyraznenaProfesia,
  onVyberEtapu,
}: KalendarHarmonogramuProps) {
  const riadkyObjektu = [klient?.trim(), ...(adresa?.trim().split(/\r?\n|,\s*/).filter(Boolean) ?? [])].filter(
    (x): x is string => Boolean(x),
  )

  return (
    <div className="flex flex-col gap-5" data-rz="kalendar-harmonogramu">
      {mesiace.map((mesiac, idx) => (
        <article
          key={`${mesiac.rok}-${mesiac.mesiac}`}
          data-papier=""
          data-mesiac={`${mesiac.rok}-${String(mesiac.mesiac).padStart(2, '0')}`}
          className="overflow-hidden rounded-card border border-line bg-card p-4 text-ink sm:p-6"
        >
          {/* Hlavička mesiaca verná predlohe A4 */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-3">
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <div>
                <p className="text-[28px] font-bold leading-none tracking-[-0.02em] text-accent-ink num sm:text-[32px]">
                  {mesiac.rok}
                </p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-3">Rok kalendára</p>
              </div>
              <div className="min-w-0">
                <h2 className="text-[28px] font-extrabold leading-none tracking-[-0.01em] text-ink sm:text-[32px]">
                  {mesiac.nazovMesiaca}
                </h2>
                <p className="mt-1 max-w-[340px] truncate text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                  {nazovZakazky}
                </p>
              </div>
            </div>

            <div className="hidden pt-1 text-center xl:block">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink">Pondelok</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-ink-3">Prvý deň v týždni</p>
            </div>

            <div className="ml-auto flex flex-col items-end gap-1.5 text-right">
              <div className="flex flex-wrap items-start justify-end gap-x-5 gap-y-1">
                <div className="text-left text-[11.5px] font-bold leading-snug text-ink">
                  {riadkyObjektu.length > 0 ? (
                    riadkyObjektu.map((r) => <div key={r}>{r}</div>)
                  ) : (
                    <div>Zákazka {cisloZakazky}</div>
                  )}
                </div>
                <div className="text-right text-[11px] font-semibold uppercase leading-snug tracking-[0.04em] text-ink-2">
                  <div>Harmonogram</div>
                  <div>prác a dodávok</div>
                </div>
              </div>
              {poznamka.trim() && (
                <div className="text-right leading-tight">
                  <span className="block text-[10px] font-semibold text-ink-3">poznámka:</span>
                  <span className="block text-[11.5px] font-extrabold text-ink">{poznamka}</span>
                </div>
              )}
            </div>
          </div>

          {/* 7-stĺpcová mriežka Pondelok–Nedeľa (na mobile plynulý vodorovný posun bez stlačenia buniek) */}
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[680px] table-fixed border-collapse">
              <thead>
                <tr>
                  {DNI_TYZDNA_SK.map((den) => (
                    <th
                      key={den}
                      scope="col"
                      className="border-b-2 border-ink px-1.5 pb-2 pt-1 text-center text-[12px] font-bold text-ink"
                    >
                      {den}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mesiac.tyzdne.map((tyzden) => (
                  <tr key={`${mesiac.rok}-${mesiac.mesiac}-t${tyzden.isoTyzden}-${tyzden.dni[0]?.datum}`}>
                    {tyzden.dni.map((den) => (
                      <td
                        key={den.datum}
                        data-datum={den.datum}
                        className={cx(
                          'h-[96px] border border-[#374151] p-0 align-top',
                          den.jeVikend
                            ? 'bg-[#D7DAE0]'
                            : den.sviatokNazov && den.vMesiaci
                              ? 'bg-[#F3F4F8]'
                              : 'bg-white',
                        )}
                      >
                        <div
                          className={cx(
                            'flex min-h-[22px] items-center justify-between gap-1 px-1.5 py-0.5',
                            den.jeVikend && 'bg-white',
                          )}
                        >
                          <span
                            className="truncate text-[10px] font-semibold text-ink-3"
                            title={den.sviatokNazov ?? undefined}
                          >
                            {den.vMesiaci && den.sviatokNazov ? den.sviatokNazov : ''}
                          </span>
                          <span
                            className={cx(
                              'shrink-0 text-[12px] font-bold leading-none num',
                              den.vMesiaci ? 'text-ink' : 'font-medium text-[#9CA3AF]',
                            )}
                          >
                            {String(den.den).padStart(2, '0')}
                          </span>
                        </div>

                        <div className="flex flex-col gap-[2px] pb-1">
                          {den.pruhy.map((pruh, laneIdx) => {
                            if (!pruh) {
                              return <div key={`prazdny-${laneIdx}`} className="min-h-[34px]" aria-hidden="true" />
                            }
                            const stlmene = zvyraznenaProfesia !== null && pruh.profesiaKod !== zvyraznenaProfesia
                            const obsah = pruh.jeMilnik ? (
                              <span className="block truncate text-[10.5px] font-extrabold uppercase tracking-[0.03em]">
                                {pruh.nazov}
                              </span>
                            ) : (
                              <>
                                <span className="block truncate text-[10px] font-extrabold uppercase tracking-[0.02em]">
                                  {pruh.profesiaNazov}
                                </span>
                                <span className="block truncate text-[10.5px] font-semibold">{pruh.nazov}</span>
                              </>
                            )

                            if (onVyberEtapu) {
                              return (
                                <button
                                  key={`${pruh.etapaId}-${laneIdx}`}
                                  type="button"
                                  data-rz="pruh-etapy"
                                  data-etapa={pruh.etapaId}
                                  onClick={() => onVyberEtapu(pruh.etapaId)}
                                  title={`${pruh.profesiaNazov}: ${pruh.nazov}`}
                                  style={{ backgroundColor: pruh.farbaPozadia, color: pruh.farbaTextu }}
                                  className={cx(
                                    'flex min-h-[34px] w-full flex-col items-center justify-center px-1 py-0.5 text-center leading-[1.15] transition-opacity duration-150 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus',
                                    stlmene && 'opacity-25',
                                  )}
                                >
                                  {obsah}
                                </button>
                              )
                            }
                            return (
                              <div
                                key={`${pruh.etapaId}-${laneIdx}`}
                                data-rz="pruh-etapy"
                                data-etapa={pruh.etapaId}
                                title={`${pruh.profesiaNazov}: ${pruh.nazov}`}
                                style={{ backgroundColor: pruh.farbaPozadia, color: pruh.farbaTextu }}
                                className={cx(
                                  'flex min-h-[34px] w-full flex-col items-center justify-center px-1 py-0.5 text-center leading-[1.15] transition-opacity duration-150',
                                  stlmene && 'opacity-25',
                                )}
                              >
                                {obsah}
                              </div>
                            )
                          })}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold text-ink-3">
            <span>Zákazka {cisloZakazky}</span>
            <span>
              Strana {idx + 1} z {mesiace.length}
            </span>
          </div>
        </article>
      ))}
    </div>
  )
}
