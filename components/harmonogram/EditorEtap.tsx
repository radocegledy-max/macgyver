'use client'

import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import { formatujDatumKratky, type VypocitanaEtapa } from '@/lib/harmonogram'
import { modulPodlaKodu } from '@/lib/moduly'

export type EditorEtapProps = {
  etapy: readonly VypocitanaEtapa[]
  upravy: boolean
  zvyraznenaProfesia: string | null
  onUprav: (etapa: VypocitanaEtapa) => void
  onZmenTrvanie: (id: string, zmena: -1 | 1) => void
  onPosun: (id: string, smer: -1 | 1) => void
  onZmaz: (id: string) => void
  onPridaj: () => void
}

/**
 * Tabuľkový prehľad etáp a nadväzností s rýchlym doladením trvania (− / + prac. dni), jasnými štítkami väzieb
 * („Po: …“, „Súbežne: …“), označením kritickej cesty a prepojením na ikonu konfigurátora.
 */
export function EditorEtap({
  etapy,
  upravy,
  zvyraznenaProfesia,
  onUprav,
  onZmenTrvanie,
  onPosun,
  onZmaz,
  onPridaj,
}: EditorEtapProps) {
  const nazovPodlaId = new Map(etapy.map((e) => [e.id, e.nazov]))

  return (
    <section aria-labelledby="harmonogram-etapy-nadpis" data-rz="editor-etap">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 id="harmonogram-etapy-nadpis" className="text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
          Etapy a nadväznosti ({etapy.length})
        </h2>
        {upravy && (
          <Button variant="secondary" size="sm" onClick={onPridaj} data-rz="pridat-etapu">
            <Icon name="plus" size={15} />
            Pridať etapu
          </Button>
        )}
      </div>

      <Tabulka
        nazov="Etapy harmonogramu a nadväznosti"
        minSirka={760}
        pata={
          upravy ? (
            <Button variant="quiet" size="tight" onClick={onPridaj}>
              <Icon name="plus" size={15} />
              Pridať etapu
            </Button>
          ) : undefined
        }
      >
        <TabulkaHlavicka>
          <TabulkaStlpec>Profesia a etapa</TabulkaStlpec>
          <TabulkaStlpec>Nadväznosti</TabulkaStlpec>
          <TabulkaStlpec cislo className="w-36">
            Trvanie
          </TabulkaStlpec>
          <TabulkaStlpec cislo className="w-36">
            Termín
          </TabulkaStlpec>
          {upravy && (
            <TabulkaStlpec className="w-32">
              <span className="sr-only">Akcie</span>
            </TabulkaStlpec>
          )}
        </TabulkaHlavicka>
        <tbody>
          {etapy.map((e, idx) => {
            const stlmene = zvyraznenaProfesia !== null && e.profesia.kod !== zvyraznenaProfesia
            const cisloModulu = e.modulKod ? modulPodlaKodu(e.modulKod)?.cislo : undefined
            return (
              <TabulkaRiadok
                key={e.id}
                data-etapa-riadok={e.id}
                className={cx(stlmene && 'opacity-40', e.vCykle && 'bg-error-soft/45')}
              >
                <TabulkaBunka>
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="grid h-7 min-w-[92px] shrink-0 place-items-center rounded-[7px] px-2 text-[10.5px] font-extrabold uppercase tracking-[0.03em]"
                      style={{ backgroundColor: e.profesia.farbaPozadia, color: e.profesia.farbaTextu }}
                    >
                      {e.profesia.nazov}
                    </span>
                    {cisloModulu !== undefined && <IkonaKonfiguratora cislo={cisloModulu} velkost="xs" />}
                    <div className="min-w-0">
                      <span className="block text-[14.5px] font-bold leading-snug text-ink">{e.nazov}</span>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {e.jeKriticka && !e.vCykle && (
                          <span className="text-[11px] font-bold text-accent-ink">kritická cesta</span>
                        )}
                        {e.vyrobnaLehotaTyzdn > 0 && (
                          <span className="text-[11px] font-semibold text-ink-2">
                            · výroba {e.vyrobnaLehotaTyzdn} týžd.
                          </span>
                        )}
                        {e.vCykle && <Chip tone="chyba">cyklus v nadväznosti</Chip>}
                      </div>
                    </div>
                  </div>
                </TabulkaBunka>

                <TabulkaBunka>
                  {e.pevnyStart ? (
                    <Chip tone="upozornenie">Pevný štart {formatujDatumKratky(e.pevnyStart)}</Chip>
                  ) : e.nadvaznosti.length === 0 ? (
                    <span className="text-[13px] font-medium text-ink-2">Začiatok stavby</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {e.nadvaznosti.map((n, i) => {
                        const ciel = nazovPodlaId.get(n.predchodcaId) ?? n.predchodcaId
                        const posun =
                          n.posunDni === 0 ? '' : n.posunDni > 0 ? ` (+${n.posunDni} d)` : ` (${n.posunDni} d)`
                        return (
                          <span
                            key={`${n.predchodcaId}-${i}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-card-2 px-2 py-0.5 text-[12px] font-semibold text-ink-2"
                          >
                            <span className="font-extrabold text-ink">{n.typ === 'FS' ? 'Po:' : 'Súbežne:'}</span>
                            <span className="max-w-[170px] truncate">{ciel}</span>
                            {posun && <span className="font-bold text-accent-ink num">{posun}</span>}
                          </span>
                        )
                      })}
                    </div>
                  )}
                </TabulkaBunka>

                <TabulkaBunka cislo>
                  {upravy ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Skrátiť ${e.nazov} o 1 deň`}
                        disabled={e.trvanieDni <= 1}
                        onClick={() => onZmenTrvanie(e.id, -1)}
                        className="grid size-8 place-items-center rounded-lg border border-line bg-card text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-35"
                      >
                        −
                      </button>
                      <span className="min-w-[52px] text-center text-[13.5px] font-extrabold text-ink num">
                        {e.trvanieDni} {e.trvanieDni === 1 ? 'deň' : e.trvanieDni <= 4 ? 'dni' : 'dní'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Predĺžiť ${e.nazov} o 1 deň`}
                        onClick={() => onZmenTrvanie(e.id, 1)}
                        className="grid size-8 place-items-center rounded-lg border border-line bg-card text-ink-2 transition-colors hover:bg-card-2 hover:text-ink"
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="font-bold num">
                      {e.trvanieDni} {e.trvanieDni === 1 ? 'deň' : e.trvanieDni <= 4 ? 'dni' : 'dní'}
                    </span>
                  )}
                </TabulkaBunka>

                <TabulkaBunka cislo className="whitespace-nowrap text-[13.5px] font-bold text-ink">
                  {e.datumOd === e.datumDo
                    ? formatujDatumKratky(e.datumOd)
                    : `${formatujDatumKratky(e.datumOd)} – ${formatujDatumKratky(e.datumDo)}`}
                </TabulkaBunka>

                {upravy && (
                  <TabulkaBunka className="pl-1">
                    <div className="flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        aria-label={`Posunúť ${e.nazov} vyššie`}
                        disabled={idx === 0}
                        onClick={() => onPosun(e.id, -1)}
                        className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-30"
                      >
                        <Icon name="chevron" size={14} className="-rotate-90" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Posunúť ${e.nazov} nižšie`}
                        disabled={idx === etapy.length - 1}
                        onClick={() => onPosun(e.id, 1)}
                        className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-30"
                      >
                        <Icon name="chevron" size={14} className="rotate-90" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Upraviť etapu ${e.nazov}`}
                        onClick={() => onUprav(e)}
                        className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-card-2 hover:text-ink"
                      >
                        <Icon name="ceruzka" size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Zmazať etapu ${e.nazov}`}
                        disabled={etapy.length <= 1}
                        onClick={() => onZmaz(e.id)}
                        className="grid size-8 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-error-soft hover:text-error disabled:opacity-30"
                      >
                        <Icon name="zavriet" size={15} />
                      </button>
                    </div>
                  </TabulkaBunka>
                )}
              </TabulkaRiadok>
            )
          })}
        </tbody>
      </Tabulka>
    </section>
  )
}
