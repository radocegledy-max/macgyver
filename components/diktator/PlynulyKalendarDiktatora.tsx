'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Segmented } from '@/components/ui/Segmented'
import {
  MESIACE_DIKTATORA_KRATKE,
  MESIACE_DIKTATORA_NOMINATIV,
  zostavPlynuleTyzdne,
  type PolozkaKalendaraDiktatora,
  type ProjektDiktatora,
  type VypocetDiktatora,
} from '@/lib/diktator'
import { nazovSviatkuSk } from '@/lib/harmonogram/sviatky'

export type PlynulyKalendarDiktatoraProps = {
  projekt: ProjektDiktatora
  vypocet: VypocetDiktatora
  dnesIso: string
  vsetkyPolozky?: readonly PolozkaKalendaraDiktatora[]
  onVyberProjekt?: (projektId: string) => void
}

type RozsahKalendara = 'projekt' | 'vsetky'

const DNI_TYZDNA = ['Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa'] as const

/**
 * Sekcia 3B Diktátora: Plynulý viacmesačný kalendár bez lámania mesiacov (štýl Apple macOS Kalendára).
 * Týždne Po–Ne tečú súvislo cez prelom mesiacov s jemným farebným švom a štítkom `1. Mesiac RRRR`.
 * V každej kartičke kroku priamo zobrazuje `[Číslo projektu] · Zodpovedná osoba` a názov kroku.
 */
export function PlynulyKalendarDiktatora({
  projekt,
  vypocet,
  dnesIso,
  vsetkyPolozky = [],
  onVyberProjekt,
}: PlynulyKalendarDiktatoraProps) {
  const [tyzdneSkor, setTyzdneSkor] = useState(0)
  const [tyzdneNeskor, setTyzdneNeskor] = useState(0)
  const [zahrnutDnesok, setZahrnutDnesok] = useState(false)
  const [rozsah, setRozsah] = useState<RozsahKalendara>('projekt')

  const maViacProjektov = useMemo(
    () => new Set(vsetkyPolozky.map((p) => p.projektId)).size > 1,
    [vsetkyPolozky],
  )

  const efektivnyRozsah: RozsahKalendara = maViacProjektov ? rozsah : 'projekt'

  const tyzdne = useMemo(() => {
    let startIso = vypocet.projektStartIso || dnesIso
    let koniecIso = vypocet.projektKoniecIso || dnesIso
    if (efektivnyRozsah === 'vsetky' && vsetkyPolozky.length > 0) {
      for (const p of vsetkyPolozky) {
        if (p.startIso < startIso) startIso = p.startIso
        if (p.koniecIso > koniecIso) koniecIso = p.koniecIso
      }
    }
    return zostavPlynuleTyzdne({
      startIso,
      koniecIso,
      dnesIso,
      zahrnutDnesok,
      tyzdneSkor,
      tyzdneNeskor,
    })
  }, [vypocet.projektStartIso, vypocet.projektKoniecIso, dnesIso, efektivnyRozsah, vsetkyPolozky, zahrnutDnesok, tyzdneSkor, tyzdneNeskor])

  const nadpisRozsahu = useMemo(() => {
    if (tyzdne.length === 0) return ''
    const prvy = tyzdne[0]![0]!
    const posledny = tyzdne[tyzdne.length - 1]![6]!
    const pRok = Number(prvy.slice(0, 4))
    const pMes = Number(prvy.slice(5, 7)) - 1
    const kRok = Number(posledny.slice(0, 4))
    const kMes = Number(posledny.slice(5, 7)) - 1
    const pTxt = `${MESIACE_DIKTATORA_NOMINATIV[pMes] ?? ''} ${pRok}`
    const kTxt = `${MESIACE_DIKTATORA_NOMINATIV[kMes] ?? ''} ${kRok}`
    return pTxt === kTxt ? pTxt : `${pTxt} → ${kTxt}`
  }, [tyzdne])

  const polozkyNaDen = useMemo(() => {
    const mapa = new Map<
      string,
      Array<{
        id: string
        projektId: string
        cislo: string
        osoba: string
        poradie: number
        nazov: string
        bg: string
        text: string
        solid: string
        splnena: boolean
        jeInyProjekt: boolean
      }>
    >()

    const pridaj = (
      den: string,
      polozka: {
        id: string
        projektId: string
        cislo: string
        osoba: string
        poradie: number
        nazov: string
        bg: string
        text: string
        solid: string
        splnena: boolean
        jeInyProjekt: boolean
      },
    ) => {
      const zoznam = mapa.get(den)
      if (zoznam) zoznam.push(polozka)
      else mapa.set(den, [polozka])
    }

    if (efektivnyRozsah === 'projekt') {
      for (const cs of vypocet.vypocitaneKroky) {
        if (!cs.doKalendara) continue
        for (const den of cs.aktivneDni) {
          pridaj(den, {
            id: cs.id,
            projektId: projekt.id,
            cislo: projekt.cislo || '—',
            osoba: cs.vyriesenaOsobaMeno,
            poradie: cs.poradie,
            nazov: cs.nazov,
            bg: cs.farbaMeta.bg,
            text: cs.farbaMeta.text,
            solid: cs.farbaMeta.solid,
            splnena: cs.stav === 'splnena',
            jeInyProjekt: false,
          })
        }
      }
    } else {
      for (const p of vsetkyPolozky) {
        for (const den of p.aktivneDni) {
          pridaj(den, {
            id: p.id,
            projektId: p.projektId,
            cislo: p.cisloProjektu || '—',
            osoba: p.osobaMeno,
            poradie: p.poradieKroku,
            nazov: p.nazovKroku,
            bg: p.farbaMeta.bg,
            text: p.farbaMeta.text,
            solid: p.farbaMeta.solid,
            splnena: p.stav === 'splnena',
            jeInyProjekt: p.projektId !== projekt.id,
          })
        }
      }
    }

    return mapa
  }, [efektivnyRozsah, projekt.cislo, projekt.id, vypocet.vypocitaneKroky, vsetkyPolozky])

  const upraveneOkno = tyzdneSkor > 0 || tyzdneNeskor > 0 || zahrnutDnesok

  return (
    <section aria-label="Plynulý Kalendár projektu" data-rz="diktator-kalendar" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-2">
          <Icon name="kalendar" size={15} className="text-accent-ink" />
          <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-ink-2">
            Plynulý Kalendár — {nadpisRozsahu}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {maViacProjektov && (
            <Segmented
              label="Rozsah kalendára"
              value={efektivnyRozsah}
              onChange={setRozsah}
              options={[
                { value: 'projekt', label: 'Tento projekt' },
                { value: 'vsetky', label: 'Všetky projekty' },
              ]}
            />
          )}
          <Button variant="secondary" size="sm" onClick={() => setTyzdneSkor((w) => w + 2)}>
            ← +2 týž. skôr
          </Button>
          <Button
            variant={zahrnutDnesok ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setZahrnutDnesok((v) => !v)}
          >
            Zahrnúť dnešok
          </Button>
          {upraveneOkno && (
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                setTyzdneSkor(0)
                setTyzdneNeskor(0)
                setZahrnutDnesok(false)
              }}
            >
              Rozsah projektu
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setTyzdneNeskor((w) => w + 2)}>
            +2 týž. neskôr →
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-card border border-line bg-card">
        <div className="min-w-[760px]">
          {/* Hlavička dní v týždni Po–Ne */}
          <div className="grid grid-cols-7 border-b border-line bg-card-2/70">
            {DNI_TYZDNA.map((den, idx) => (
              <div
                key={den}
                className={cx(
                  'px-2.5 py-2 text-[11.5px] font-bold',
                  idx >= 5 ? 'text-ink-2/70' : 'text-ink-2',
                  idx < 6 && 'border-r border-line',
                )}
              >
                {den}
              </div>
            ))}
          </div>

          {/* Plynulý prúd týždňov bez lámania mesiacov */}
          {tyzdne.map((tyzden, wIdx) => (
            <div
              key={tyzden[0]}
              className={cx('grid grid-cols-7', wIdx < tyzdne.length - 1 && 'border-b border-line')}
            >
              {tyzden.map((iso, dIdx) => {
                const denCislo = Number(iso.slice(8, 10))
                const mesIdx = Number(iso.slice(5, 7)) - 1
                const rokCislo = Number(iso.slice(0, 4))
                const prvaBunka = wIdx === 0 && dIdx === 0
                const prvyDenMesiaca = denCislo === 1
                const predDen = dIdx > 0 ? tyzden[dIdx - 1] : null
                const predTyz = wIdx > 0 ? tyzdne[wIdx - 1]?.[dIdx] : null
                const zmenaVlavo = Boolean(predDen && predDen.slice(0, 7) !== iso.slice(0, 7))
                const zmenaHore = Boolean(predTyz && predTyz.slice(0, 7) !== iso.slice(0, 7))

                const vikend = dIdx >= 5
                const sviatok = nazovSviatkuSk(iso)
                const jeDnes = iso === dnesIso
                const jeStart = iso === vypocet.projektStartIso
                const jeTermin = iso === vypocet.projektKoniecIso
                const polozky = polozkyNaDen.get(iso) ?? []

                return (
                  <div
                    key={iso}
                    className={cx(
                      'flex min-h-[108px] flex-col gap-1 p-1.5',
                      dIdx < 6 && 'border-r border-line',
                      zmenaVlavo && 'border-l-2 border-l-accent',
                      zmenaHore && 'border-t-2 border-t-accent',
                      jeDnes ? 'bg-accent-soft/65' : vikend || sviatok ? 'bg-card-2/45' : 'bg-card',
                    )}
                  >
                    {/* Hlavička dňa */}
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      {prvyDenMesiaca || prvaBunka ? (
                        <span
                          className={cx(
                            'num rounded-full px-2 py-0.5 text-[11px] font-extrabold',
                            prvyDenMesiaca ? 'bg-accent text-na-akcente' : 'bg-accent-soft text-accent-ink',
                          )}
                        >
                          {denCislo}. {MESIACE_DIKTATORA_NOMINATIV[mesIdx] ?? ''} {rokCislo}
                        </span>
                      ) : (
                        <span
                          className={cx(
                            'num text-[12px]',
                            jeDnes ? 'font-extrabold text-accent-ink' : vikend ? 'font-semibold text-ink-2/70' : 'font-semibold text-ink-2',
                          )}
                        >
                          {denCislo}. {MESIACE_DIKTATORA_KRATKE[mesIdx] ?? ''}
                        </span>
                      )}

                      <div className="flex flex-wrap items-center gap-0.5">
                        {jeDnes && (
                          <span className="rounded-full bg-accent px-1.5 py-0.5 text-[9.5px] font-extrabold text-na-akcente">
                            DNES
                          </span>
                        )}
                        {jeStart && (
                          <span className="rounded-full bg-profit-soft px-1.5 py-0.5 text-[9.5px] font-extrabold text-profit">
                            ŠTART
                          </span>
                        )}
                        {jeTermin && (
                          <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[9.5px] font-extrabold text-accent-ink">
                            TERMÍN
                          </span>
                        )}
                      </div>
                    </div>

                    {sviatok && (
                      <div className="text-[10.5px] font-semibold leading-tight text-error">
                        Sviatok SR: {sviatok}
                      </div>
                    )}

                    {/* Farebné kartičky krokov – vždy s číslom projektu a zodpovednou osobou */}
                    <div className="flex flex-col gap-1">
                      {polozky.map((item) => {
                        const klikatelne = Boolean(item.jeInyProjekt && onVyberProjekt)
                        return (
                          <div
                            key={item.id}
                            role={klikatelne ? 'button' : undefined}
                            tabIndex={klikatelne ? 0 : undefined}
                            onClick={klikatelne ? () => onVyberProjekt?.(item.projektId) : undefined}
                            onKeyDown={
                              klikatelne
                                ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault()
                                      onVyberProjekt?.(item.projektId)
                                    }
                                  }
                                : undefined
                            }
                            className={cx(
                              'rounded-[7px] px-1.5 py-1 text-[11px] leading-snug [overflow-wrap:anywhere]',
                              item.splnena && 'opacity-70',
                              klikatelne && 'cursor-pointer ring-1 ring-black/5 hover:brightness-95',
                            )}
                            style={{
                              backgroundColor: item.bg,
                              color: item.text,
                              borderLeft: `3px solid ${item.solid}`,
                            }}
                          >
                            <div className="num font-extrabold">
                              [{item.cislo}] · {item.osoba}
                            </div>
                            <div className={cx('font-semibold opacity-95', item.splnena && 'line-through')}>
                              {item.poradie}. {item.nazov}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
