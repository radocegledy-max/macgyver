'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { NovaZakazka, type SkriptNovejZakazky, type ZdrojZakazky } from '@/components/zakazky/NovaZakazka'
import { popisRiadkuZakazky, StitokStavu } from '@/components/zakazky/RiadokZakazky'
import { HESLO_NASTAVENE } from '@/lib/auth/cesty'
import type { PrehladZakazky as Zakazka } from '@/lib/data/typy'
import { jeVzorFirmy, STITOK_VZORU } from '@/lib/data/vzor'
import { aktivujZakazku } from '@/lib/data/zakazky'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, plural } from '@/lib/kalkulacia/format'
import { MODULY, TRASY } from '@/lib/moduly'
import { rozpracovanaVerzia } from '@/lib/pohlady/evidencia'
import { cielOtvorenia, kartaZakazky, type KartaZakazky } from '@/lib/pohlady/zakazky'
import type { PrehladRozsiahlehoProjektu } from '@/lib/projekty'
import { zhrnutieDashboardu } from './zhrnutie'

export type AktivnyKonfiguratorDashboard = {
  kod: string
  cislo: number
  nazov: string
  pocetPoloziek: number
}

export type DashboardPrehladProps = {
  pouzivatelMeno: string
  zakazky: Zakazka[]
  rozsiahleProjekty?: readonly PrehladRozsiahlehoProjektu[]
  pocetPoloziekCennika: number
  pocetDodavatelov: number
  pocetProjektovDiktatora?: number
  aktivnaId: string | null
  aktivneKonfiguratory?: readonly AktivnyKonfiguratorDashboard[]
  upravy: boolean
  admin?: boolean
  vidiSpravu: boolean
  firmy: readonly FirmaNaVyber[]
  skripty: readonly SkriptNovejZakazky[]
}

const MAX_CIPOV_KONFIGURATOROV = 8

/**
 * Hlavný Dashboard MacGyver by Správcovia (`/` – Geppetto Apple HIG systém):
 * - Horná uvítacia / pracovná hero karta (Geppetto `.shop-hero`) s 1-klikovým pokračovaním v otvorenej zákazke
 *   a rýchlymi čipmi jej zapnutých konfigurátorov s izometrickými ikonami zo starého MacGyvera,
 * - Zjednotený 4-stĺpcový KPI pás v jednej bielej 16 px karte s vlasovými čiarami (Geppetto `.apple-kpi-strip`),
 * - Tvrdé oddelenie pracovných dát (Posledné zákazky) od rýchlych akcií a číselníkov Správy (`.apple-sec` + `.apple-group`).
 */
export function DashboardPrehlad({
  pouzivatelMeno,
  zakazky,
  rozsiahleProjekty = [],
  pocetPoloziekCennika,
  pocetDodavatelov,
  pocetProjektovDiktatora = 0,
  aktivnaId,
  aktivneKonfiguratory = [],
  upravy,
  admin = false,
  vidiSpravu,
  firmy,
  skripty,
}: DashboardPrehladProps) {
  const router = useRouter()
  const parametre = useSearchParams()
  const karty = useMemo(() => zakazky.map((z) => kartaZakazky(z, aktivnaId)), [zakazky, aktivnaId])
  const suhrn = useMemo(() => zhrnutieDashboardu(karty, 6), [karty])
  const aktivnaKarta = useMemo(() => karty.find((k) => k.aktivna) ?? null, [karty])
  const pocetAktivnychFiriem = useMemo(() => firmy.filter((f) => f.aktivna).length, [firmy])

  const podielOdoslanych = useMemo(() => {
    const celkom = d(suhrn.objemAktivnychBezDph)
    if (celkom.lte(0)) return 0
    return Math.min(100, Math.max(0, Math.round(d(suhrn.objemOdoslanychBezDph).div(celkom).mul(100).toNumber())))
  }, [suhrn.objemAktivnychBezDph, suhrn.objemOdoslanychBezDph])

  const [zalozenie, setZalozenie] = useState<ZdrojZakazky | null>(null)
  const hesloNastavene = parametre.get(HESLO_NASTAVENE.kluc) === HESLO_NASTAVENE.hodnota
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() =>
    hesloNastavene ? { druh: 'ok', text: upravy ? 'Heslo je nastavené. Začni tlačidlom Nová zákazka.' : 'Heslo je nastavené.' } : null,
  )

  useEffect(() => {
    if (hesloNastavene) router.replace(TRASY.dashboard, { scroll: false })
  }, [hesloNastavene, router])

  const pracuje = hlasenie?.druh === 'pracuje'

  const otvor = async (k: KartaZakazky) => {
    setHlasenie({ druh: 'pracuje', text: 'Otvára sa zákazka…' })
    const v = await aktivujZakazku(k.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    router.push(cielOtvorenia(k.bezDph) === 'ponuka' ? TRASY.ponuka : TRASY.konfiguratory)
  }

  const prveMeno = pouzivatelMeno.trim().split(/\s+/)[0] || pouzivatelMeno

  return (
    <div className="flex flex-col gap-5">
      <HlavickaObrazovky
        nadpis="Dashboard"
        popis={`Vitaj späť, ${prveMeno}. Prehľad zákaziek, rozpočtov a cenových ponúk.`}
        akcie={
          upravy && (
            <Button onClick={() => setZalozenie('prazdna')} aria-haspopup="dialog">
              <Icon name="plus" />
              Nová zákazka
            </Button>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      {/* Geppetto .shop-hero karta otvorenej zákazky */}
      {aktivnaKarta && (
        <section
          aria-label="Otvorená zákazka"
          data-rz="dashboard-aktivna"
          className="rounded-card border border-accent-2 bg-accent-soft px-5 py-5 sm:px-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-accent-ink">
                  Otvorená zákazka · <span className="num">{aktivnaKarta.cislo}</span>
                </span>
                <StitokStavu stav={aktivnaKarta.stav} verzia={rozpracovanaVerzia(aktivnaKarta)} />
              </div>
              <h2 className="mt-1.5 truncate text-[20px] font-bold leading-snug tracking-[-0.02em] text-ink sm:text-[22px]">
                {aktivnaKarta.nazov}
              </h2>
              <p className="mt-1 text-sm font-medium text-ink-2">
                {popisRiadkuZakazky(aktivnaKarta)}
                {aktivnaKarta.firma.nazov && <> · {aktivnaKarta.firma.nazov}</>}
                {aktivnaKarta.bezDph !== null && (
                  <>
                    {' · '}
                    <span className="num font-bold text-ink">{eur(aktivnaKarta.bezDph)}</span> bez DPH
                  </>
                )}
              </p>
            </div>
            <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" disabled={pracuje} onClick={() => router.push(TRASY.konfiguratory)}>
                Konfigurátory
              </Button>
              <Button variant="secondary" disabled={pracuje} onClick={() => void otvor(aktivnaKarta)}>
                {cielOtvorenia(aktivnaKarta.bezDph) === 'ponuka' ? 'Otvoriť ponuku' : 'Pokračovať'}
                <Icon name="sipkaVpravo" size={16} strokeWidth={2.2} />
              </Button>
            </div>
          </div>

          {aktivneKonfiguratory.length > 0 && (
            <div
              data-rz="dashboard-konfiguratory"
              className="mt-4 flex flex-wrap items-center gap-2 border-t border-accent-2/80 pt-3.5"
            >
              {aktivneKonfiguratory.slice(0, MAX_CIPOV_KONFIGURATOROV).map((m) => (
                <Link
                  key={m.kod}
                  href={TRASY.modul(m.kod)}
                  title={`${m.nazov}${m.pocetPoloziek > 0 ? ` (${plural(m.pocetPoloziek, 'položka', 'položky', 'položiek')})` : ''}`}
                  className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-[10px] border border-line bg-card px-2.5 py-1 text-[13px] font-semibold text-ink transition-colors duration-150 hover:border-accent/40 hover:bg-pas"
                >
                  <IkonaKonfiguratora cislo={m.cislo} velkost="xs" />
                  <span className="max-w-[180px] truncate">{m.nazov}</span>
                  {m.pocetPoloziek > 0 && (
                    <span className="shrink-0 text-[11.5px] font-bold text-ink-2 num">{m.pocetPoloziek}</span>
                  )}
                </Link>
              ))}
              {aktivneKonfiguratory.length > MAX_CIPOV_KONFIGURATOROV && (
                <Link
                  href={TRASY.konfiguratory}
                  className="inline-flex min-h-9 items-center gap-1 rounded-[10px] border border-accent-2 bg-card/75 px-3 py-1 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-card"
                >
                  +{aktivneKonfiguratory.length - MAX_CIPOV_KONFIGURATOROV} ďalších
                  <Icon name="chevron" size={13} strokeWidth={2.4} />
                </Link>
              )}
            </div>
          )}
        </section>
      )}

      {/* Geppetto .apple-kpi-strip: jedna zjednotená biela 16 px karta rozdelená vlasovými čiarami */}
      <section
        aria-label="Súhrnné ukazovatele"
        data-rz="dashboard-kpi"
        className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-card border border-line bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-5 py-4 sm:border-b sm:border-r sm:border-line lg:border-b-0 lg:border-r-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Aktívne zákazky</span>
          <strong className="num mt-1 block text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {suhrn.pocetAktivnych}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {plural(suhrn.pocetRozpracovanych, 'rozpracovaná', 'rozpracované', 'rozpracovaných')} · {suhrn.pocetOdoslanych} odosl.
          </span>
        </div>

        <div className="px-5 py-4 sm:border-b sm:border-line lg:border-b-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Objem bez DPH</span>
          <strong className="num mt-1 block truncate text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {eur(suhrn.objemAktivnychBezDph)}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">Aktívne rozpočty spolu</span>
        </div>

        <div className="px-5 py-4 sm:border-r sm:border-line lg:border-r-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold tracking-[0.02em] text-ink-2">Odoslané ponuky</span>
            <span className="num text-[12px] font-bold text-ink-2">{podielOdoslanych} %</span>
          </div>
          <strong className="num mt-1 block truncate text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {eur(suhrn.objemOdoslanychBezDph)}
          </strong>
          <div aria-hidden="true" className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-card-2">
            <span
              className={
                podielOdoslanych >= 50
                  ? 'block h-full rounded-full bg-profit transition-all duration-200'
                  : podielOdoslanych > 0
                    ? 'block h-full rounded-full bg-accent transition-all duration-200'
                    : 'block h-full rounded-full bg-card-3'
              }
              style={{ width: `${podielOdoslanych}%` }}
            />
          </div>
        </div>

        <div className="px-5 py-4">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Cenník a firmy</span>
          <strong className="num mt-1 block text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {pocetPoloziekCennika}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {MODULY.length} modulov · {plural(pocetAktivnychFiriem, 'firma', 'firmy', 'firiem')} · {pocetDodavatelov} dodáv.
          </span>
        </div>
      </section>

      {/* Dáta (vľavo) vs Rýchle akcie & Správa (vpravo) – Geppetto .apple-sec + .apple-group */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section aria-labelledby="dash-posledne" className="flex flex-col gap-2 lg:col-span-2">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 id="dash-posledne" className="text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              Posledné zákazky
            </h2>
            <Link
              href={TRASY.zakazky}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-card-2"
            >
              Všetky
              <Icon name="chevron" size={14} strokeWidth={2.4} />
            </Link>
          </div>

          {suhrn.posledne.length === 0 ? (
            <div className="rounded-card border border-line bg-card p-7 text-center">
              <p className="text-[15px] font-bold text-ink">Zatiaľ nemáš žiadnu zákazku</p>
              <p className="mt-1 text-sm text-ink-2">
                {upravy ? 'Vytvor prvý rozpočet tlačidlom Nová zákazka.' : 'Keď rozpočtár založí zákazku, zobrazí sa tu.'}
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2" data-rz="dashboard-posledne">
                {suhrn.posledne.map((k) => (
                  <li key={k.id}>
                    <button
                      type="button"
                      data-ui="apple-row"
                      disabled={pracuje}
                      onClick={() => void otvor(k)}
                      className="flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-5"
                    >
                      <span
                        aria-hidden="true"
                        className={
                          k.aktivna
                            ? 'hidden size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink sm:grid'
                            : 'hidden size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2 sm:grid'
                        }
                      >
                        <Icon name="zoznam" size={17} strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[15px] font-semibold text-ink">{k.nazov}</span>
                          {jeVzorFirmy(k.id) && <Chip tone="neutral">{STITOK_VZORU}</Chip>}
                          {k.aktivna && <Chip tone="accent">otvorená</Chip>}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-2">
                          <span className="num">{popisRiadkuZakazky(k)}</span>
                          {k.firma.nazov && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{k.firma.nazov}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <StitokStavu stav={k.stav} verzia={rozpracovanaVerzia(k)} />
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="num text-[15px] font-bold text-ink">{k.bezDph !== null ? eur(k.bezDph) : '—'}</p>
                        <p className="mt-0.5 hidden text-xs text-ink-3 sm:block">{k.zmenene}</p>
                      </div>
                      <Icon name="chevron" size={16} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rozsiahleProjekty.length > 0 && (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3 px-1">
                <h2 className="text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
                  Rozsiahle projekty · Archív stavieb
                </h2>
                <Link
                  href={TRASY.projekty}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-card-2"
                >
                  Archív ({rozsiahleProjekty.length})
                  <Icon name="chevron" size={14} strokeWidth={2.4} />
                </Link>
              </div>
              <div className="overflow-hidden rounded-card border border-line bg-card">
                <ul className="divide-y divide-line-2" data-rz="dashboard-rozsiahle-projekty">
                  {rozsiahleProjekty.slice(0, 4).map((p) => (
                    <li key={p.id}>
                      <Link
                        href={TRASY.projekt(p.slug)}
                        data-ui="apple-row"
                        className="flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3 transition-colors duration-150 hover:bg-pas sm:px-5"
                      >
                        <span
                          aria-hidden="true"
                          className="hidden size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink sm:grid"
                        >
                          <Icon name="budova" size={17} strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[15px] font-semibold text-ink">{p.nazov}</span>
                            <Chip tone="accent">{p.celkovaPlochaM2.toLocaleString('sk-SK')} m²</Chip>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2 num">
                            <span>{p.cislo}</span>
                            {p.lokalita && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{p.lokalita}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{plural(p.pocetMiestnosti, 'miestnosť', 'miestnosti', 'miestností')}</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right num">
                          <p className="text-[15px] font-bold text-ink">{eur(p.predajBezDph)}</p>
                          <p className="mt-0.5 hidden text-xs text-ink-3 sm:block">{eur(p.predajNaM2BezDph)} / m²</p>
                        </div>
                        <Icon name="chevron" size={16} className="shrink-0 text-ink-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>

        <div className="flex flex-col gap-5">
          <section aria-labelledby="dash-praca" className="flex flex-col gap-2">
            <h2 id="dash-praca" className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
              Práca
            </h2>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {upravy && (
                  <li>
                    <button
                      type="button"
                      data-ui="apple-row"
                      onClick={() => setZalozenie('prazdna')}
                      className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                        <Icon name="plus" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-semibold text-ink">Nová zákazka</span>
                        <span className="block text-[12.5px] text-ink-2">Prázdna, zo vzoru, z Excelu alebo AI</span>
                      </span>
                      <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                )}

                <li>
                  <Link
                    href={TRASY.zakazky}
                    data-ui="apple-row"
                    className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                      <Icon name="zoznam" size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">Evidencia zákaziek</span>
                      <span className="block text-[12.5px] text-ink-2">Tabuľka, nástenka stavov a archív</span>
                    </span>
                    <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                  </Link>
                </li>

                <li>
                  <Link
                    href={TRASY.projekty}
                    data-ui="apple-row"
                    className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                      <Icon name="budova" size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">Rozsiahle projekty</span>
                      <span className="block text-[12.5px] text-ink-2">Heksov roh, Poliklinika a agent Milan</span>
                    </span>
                    <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                  </Link>
                </li>

                <li>
                  <Link
                    href={TRASY.diktator}
                    data-ui="apple-row"
                    className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                      <Icon name="kalendar" size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] font-semibold text-ink">Diktátor</span>
                      <span className="block text-[12.5px] text-ink-2">
                        {pocetProjektovDiktatora > 0
                          ? `${plural(pocetProjektovDiktatora, 'aktívny projekt', 'aktívne projekty', 'aktívnych projektov')} · Gantt a plynulý kalendár`
                          : 'Termínovanie projektov, Gantt a plynulý kalendár'}
                      </span>
                    </span>
                    <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              </ul>
            </div>
          </section>

          {vidiSpravu && (
            <section aria-labelledby="dash-sprava" className="flex flex-col gap-2">
              <h2 id="dash-sprava" className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
                Správa a číselníky
              </h2>
              <div className="overflow-hidden rounded-card border border-line bg-card">
                <ul className="divide-y divide-line-2">
                  {admin && (
                    <li>
                      <Link
                        href="/sprava/firma"
                        data-ui="apple-row"
                        className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                      >
                        <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                          <Icon name="domov" size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14.5px] font-semibold text-ink">Firmy a dodávatelia ponuky</span>
                          <span className="block text-[12.5px] text-ink-2">
                            {plural(pocetAktivnychFiriem, 'aktívna firma', 'aktívne firmy', 'aktívnych firiem')} · číselník
                          </span>
                        </span>
                        <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                      </Link>
                    </li>
                  )}

                  <li>
                    <Link
                      href="/sprava/cennik"
                      data-ui="apple-row"
                      className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                        <Icon name="zoznam" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-semibold text-ink">Položky a ceny</span>
                        <span className="block text-[12.5px] text-ink-2">{plural(pocetPoloziekCennika, 'položka', 'položky', 'položiek')} v cenníku</span>
                      </span>
                      <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>

                  <li>
                    <Link
                      href={TRASY.sprava}
                      data-ui="apple-row"
                      className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                        <Icon name="nastroj" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-semibold text-ink">Číselníky a nastavenia</span>
                        <span className="block text-[12.5px] text-ink-2">Konfigurátory, dodávatelia, používatelia</span>
                      </span>
                      <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>
                </ul>
              </div>
            </section>
          )}
        </div>
      </div>

      {upravy && (
        <NovaZakazka
          otvoreny={zalozenie !== null}
          onZavri={() => setZalozenie(null)}
          firmy={firmy}
          admin={admin}
          zdrojNaZaciatku={zalozenie ?? 'prazdna'}
          skripty={skripty}
        />
      )}
    </div>
  )
}
