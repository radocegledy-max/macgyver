'use client'

import {
  formatujDatumDiktatorSk,
  formatujKratkyDatumDiktatorSk,
  popisNadvaznostiDiktatora,
  type ProjektDiktatora,
  type VypocetDiktatora,
} from '@/lib/diktator'

export type GanttDiktatoraProps = {
  projekt: ProjektDiktatora
  vypocet: VypocetDiktatora
}

/**
 * Sekcia 3A Diktátora: Celkový harmonogram (Gantt + Súhrnná tabuľka).
 * Dôsledne zobrazuje `[Číslo projektu] · Zodpovedná osoba` priamo na ploche (bez orezania `…`,
 * pri úzkych pruhoch vynesené čitateľne vedľa pruhu) aj v súhrnnej tabuľke.
 */
export function GanttDiktatora({ projekt, vypocet }: GanttDiktatoraProps) {
  const spanTotal = Math.max(1, vypocet.celkovoDni)

  return (
    <section aria-label="Celkový harmonogram (Gantt)" data-rz="diktator-gantt" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
          Celkový harmonogram (Gantt) — [{projekt.cislo || '—'}] {projekt.nazov}
        </h2>
        <span className="num text-[12.5px] font-semibold text-ink-2">
          {formatujDatumDiktatorSk(vypocet.projektStartIso, false)} → {formatujDatumDiktatorSk(vypocet.projektKoniecIso, false)} (
          {vypocet.celkovoDni} d)
        </span>
      </div>

      <div className="overflow-x-auto rounded-card border border-line bg-card p-4">
        <div className="flex min-w-[700px] flex-col gap-2.5">
          {/* Hlavička mierky dní */}
          <div className="grid grid-cols-[260px_minmax(0,1fr)] gap-3 border-b border-line pb-2 text-[11.5px] font-semibold text-ink-2">
            <div>Krok · Číslo projektu · Zodpovedná osoba</div>
            <div className="flex items-center justify-between gap-2">
              <span className="num">Štart: {formatujKratkyDatumDiktatorSk(vypocet.projektStartIso)}</span>
              <span className="num">{vypocet.celkovoDni} dní celkom</span>
              <span className="num">Koniec: {formatujKratkyDatumDiktatorSk(vypocet.projektKoniecIso)}</span>
            </div>
          </div>

          {vypocet.vypocitaneKroky.map((cs) => {
            const leftPct = Math.max(0, (cs.normStart / spanTotal) * 100)
            const widthPct = Math.max(4, Math.min(100 - leftPct, ((cs.normKoniecExcl - cs.normStart) / spanTotal) * 100))
            const voVnutri = widthPct >= 38
            const predPruhom = !voVnutri && leftPct > 55
            const primarnyText = `[${projekt.cislo || '—'}] ${cs.vyriesenaOsobaMeno}`
            const sekundarnyText = `${cs.trvanieDni} d · ${formatujKratkyDatumDiktatorSk(cs.startIso)} – ${formatujKratkyDatumDiktatorSk(cs.koniecIso)}`

            return (
              <div
                key={cs.id}
                className="grid min-h-[50px] grid-cols-[260px_minmax(0,1fr)] items-center gap-3 border-b border-line-2 pb-2 last:border-b-0 last:pb-0"
              >
                {/* Ľavý stĺpec: krok + číslo projektu + zodpovedná osoba */}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
                    <span
                      className="num inline-flex size-5 shrink-0 items-center justify-center rounded-[6px] border text-[11px] font-extrabold"
                      style={{
                        backgroundColor: cs.farbaMeta.bg,
                        color: cs.farbaMeta.text,
                        borderColor: cs.farbaMeta.border,
                      }}
                    >
                      {cs.poradie}
                    </span>
                    <span className={cs.stav === 'splnena' ? 'line-through opacity-70' : undefined}>{cs.nazov}</span>
                  </div>
                  <div className="num mt-0.5 text-[11.5px] font-semibold text-ink-2">
                    [{projekt.cislo || '—'}] · {cs.vyriesenaOsobaMeno}
                  </div>
                </div>

                {/* Pravá časová os Ganttu – nikdy neorezáva číslo projektu ani zodpovednú osobu */}
                <div className="relative h-10 rounded-[10px] border border-line bg-card-2/60">
                  <div
                    className="absolute bottom-[3px] top-[3px] flex items-center justify-between gap-2 rounded-[8px]"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: cs.farbaMeta.bg,
                      color: cs.farbaMeta.text,
                      border: cs.jeKriticky ? `2px solid ${cs.farbaMeta.solid}` : `1px solid ${cs.farbaMeta.border}`,
                      padding: voVnutri ? '0 10px' : '0 6px',
                    }}
                  >
                    {voVnutri && (
                      <>
                        <span className="num whitespace-nowrap text-[12px] font-bold">{primarnyText}</span>
                        <span className="num whitespace-nowrap text-[11px] font-semibold opacity-90">{sekundarnyText}</span>
                      </>
                    )}
                  </div>

                  {!voVnutri && (
                    <div
                      className="num pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11.5px] font-bold"
                      style={
                        predPruhom
                          ? { right: `${100 - leftPct + 1.2}%`, textAlign: 'right' }
                          : { left: `${leftPct + widthPct + 1.2}%` }
                      }
                    >
                      <span style={{ color: cs.farbaMeta.solid }}>{primarnyText}</span> ·{' '}
                      <span className="font-semibold text-ink-2">{sekundarnyText}</span>
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {/* Súhrnná tabuľka harmonogramu */}
          <div className="mt-2 overflow-x-auto border-t border-line pt-3">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-[11.5px] font-bold text-ink-2">
                  <th className="px-2 py-2">Krok</th>
                  <th className="px-2 py-2">Číslo projektu</th>
                  <th className="px-2 py-2">Zodpovedná osoba</th>
                  <th className="px-2 py-2">Nadväznosť</th>
                  <th className="px-2 py-2">Rozsah</th>
                  <th className="px-2 py-2">Začiatok</th>
                  <th className="px-2 py-2">Koniec</th>
                  <th className="px-2 py-2">Kritická cesta</th>
                </tr>
              </thead>
              <tbody>
                {vypocet.vypocitaneKroky.map((cs) => (
                  <tr key={cs.id} className="border-b border-line-2 last:border-b-0">
                    <td className="px-2 py-2 font-semibold text-ink">
                      <span
                        aria-hidden="true"
                        className="mr-1.5 inline-block size-2.5 rounded-full align-middle"
                        style={{ backgroundColor: cs.farbaMeta.solid }}
                      />
                      {cs.poradie}. {cs.nazov}
                    </td>
                    <td className="num px-2 py-2 font-bold text-ink">{projekt.cislo || '—'}</td>
                    <td className="px-2 py-2 font-semibold text-ink">{cs.vyriesenaOsobaMeno}</td>
                    <td className="px-2 py-2 text-ink-2">{popisNadvaznostiDiktatora(cs, projekt.kroky)}</td>
                    <td className="num px-2 py-2 font-bold text-ink">{cs.trvanieDni} d</td>
                    <td className="num px-2 py-2 text-ink">{formatujDatumDiktatorSk(cs.startIso)}</td>
                    <td className="num px-2 py-2 text-ink">{formatujDatumDiktatorSk(cs.koniecIso)}</td>
                    <td className="px-2 py-2">
                      {cs.jeKriticky ? (
                        <span className="inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent-ink">
                          Kritický (0 d)
                        </span>
                      ) : (
                        <span className="num inline-flex rounded-full bg-card-2 px-2 py-0.5 text-[11px] font-bold text-ink-2">
                          Rezerva +{cs.rezervaDni} d
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}
