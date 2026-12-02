'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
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
import { zhrnutieDashboardu } from './zhrnutie'

export type DashboardPrehladProps = {
  pouzivatelMeno: string
  zakazky: Zakazka[]
  pocetPoloziekCennika: number
  pocetDodavatelov: number
  aktivnaId: string | null
  upravy: boolean
  admin?: boolean
  vidiSpravu: boolean
  firmy: readonly FirmaNaVyber[]
  skripty: readonly SkriptNovejZakazky[]
}

/**
 * Hlavný Dashboard MacGyver by Správcovia (`/` – Jozef Apple HIG × Apple Health craft):
 * - Jediná hlavná primárna akcia obrazovky („Nová zákazka“ na pravej hrane v dosahu palca),
 * - Rýchle pokračovanie v otvorenej zákazke ako čistá zoskupená karta,
 * - 4 prehľadné KPI dlaždice s tónovanými Apple squircle ikonami a vizuálnym pomerom odoslaných ponúk,
 * - Tvrdé oddelenie pracovných dát (Posledné zákazky + Práca) od nastavenia a číselníkov (Správa a číselníky).
 */
export function DashboardPrehlad({
  pouzivatelMeno,
  zakazky,
  pocetPoloziekCennika,
  pocetDodavatelov,
  aktivnaId,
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

  // Vizuálny podiel odoslaných/schválených ponúk z objemu aktívnych rozpočtov (0–100 %)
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
    <>
      <HlavickaObrazovky
        nadpis="Dashboard"
        popis={`Vitaj späť, ${prveMeno}. Prehľad rozpočtov, ponúk a dodávateľov.`}
        akcie={
          upravy && (
            <Button onClick={() => setZalozenie('prazdna')} aria-haspopup="dialog">
              <Icon name="plus" />
              Nová zákazka
            </Button>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} className="mt-4" />

      {/* Otvorená zákazka – čistá zoskupená karta s 1-klikovým pokračovaním (bez druhého primárneho tlačidla) */}
      {aktivnaKarta && (
        <section
          aria-label="Otvorená zákazka"
          data-rz="dashboard-aktivna"
          className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-card border border-accent-2 bg-card px-5 py-4"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-accent-ink">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                Otvorená zákazka
              </span>
              <StitokStavu stav={aktivnaKarta.stav} verzia={rozpracovanaVerzia(aktivnaKarta)} />
            </div>
            <p className="mt-1.5 truncate text-[16px] font-extrabold text-ink">{aktivnaKarta.nazov}</p>
            <p className="mt-0.5 text-sm font-medium text-ink-2">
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
            <Button variant="quiet" disabled={pracuje} onClick={() => router.push(TRASY.konfiguratory)}>
              Konfigurátory
            </Button>
            <Button variant="secondary" disabled={pracuje} onClick={() => void otvor(aktivnaKarta)}>
              {cielOtvorenia(aktivnaKarta.bezDph) === 'ponuka' ? 'Otvoriť ponuku' : 'Pokračovať'}
              <Icon name="sipkaVpravo" size={16} strokeWidth={2.2} />
            </Button>
          </div>
        </section>
      )}

      {/* 4 Apple Health-style KPI dlaždice */}
      <section aria-label="Súhrnné ukazovatele" data-rz="dashboard-kpi" className="mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-card border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="stitok-stlpca text-ink-2">Aktívne zákazky</span>
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-ink">
              <Icon name="zoznam" size={16} strokeWidth={1.85} />
            </span>
          </div>
          <p className="num mt-3 text-[28px] font-extrabold leading-none tracking-[-0.02em] text-ink">{suhrn.pocetAktivnych}</p>
          <p className="mt-2 text-xs font-medium text-ink-2">
            {plural(suhrn.pocetRozpracovanych, 'rozpracovaná', 'rozpracované', 'rozpracovaných')} · {suhrn.pocetOdoslanych} odosl.
          </p>
        </div>

        <div className="rounded-card border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="stitok-stlpca text-ink-2">Objem bez DPH</span>
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-ink">
              <Icon name="vrstvy" size={16} strokeWidth={1.85} />
            </span>
          </div>
          <p className="num mt-3 truncate text-[22px] font-extrabold leading-none tracking-[-0.02em] text-ink sm:text-[26px]">
            {eur(suhrn.objemAktivnychBezDph)}
          </p>
          <p className="mt-2 text-xs font-medium text-ink-2">Aktívne rozpočty spolu</p>
        </div>

        <div className="rounded-card border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="stitok-stlpca text-ink-2">Odoslané ponuky</span>
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-profit-soft text-profit">
              <Icon name="fajka" size={15} strokeWidth={2.4} />
            </span>
          </div>
          <p className="num mt-3 truncate text-[22px] font-extrabold leading-none tracking-[-0.02em] text-ink sm:text-[26px]">
            {eur(suhrn.objemOdoslanychBezDph)}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-card-2">
              <span className="block h-full rounded-full bg-profit transition-all duration-300" style={{ width: `${podielOdoslanych}%` }} />
            </span>
            <span className="text-xs font-bold text-ink-2 num">{podielOdoslanych} %</span>
          </div>
        </div>

        <div className="rounded-card border border-line bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="stitok-stlpca text-ink-2">Cenník a moduly</span>
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-card-2 text-ink-2">
              <Icon name="dlazba" size={16} strokeWidth={1.85} />
            </span>
          </div>
          <p className="num mt-3 text-[28px] font-extrabold leading-none tracking-[-0.02em] text-ink">{pocetPoloziekCennika}</p>
          <p className="mt-2 text-xs font-medium text-ink-2">
            {MODULY.length} modulov · {plural(pocetDodavatelov, 'dodávateľ', 'dodávatelia', 'dodávateľov')}
          </p>
        </div>
      </section>

      {/* Dáta (vľavo) vs Rýchle akcie & Správa (vpravo) – prísne oddelené sekcie */}
      <div className="mt-7 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section aria-labelledby="dash-posledne" className="lg:col-span-2">
          <div className="mb-2 flex items-center justify-between gap-3 px-1">
            <h2 id="dash-posledne" className="stitok-stlpca text-ink-2">
              Posledné zákazky
            </h2>
            <Link
              href={TRASY.zakazky}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-bold text-accent-ink transition-colors duration-150 hover:bg-card-2"
            >
              Všetky
              <Icon name="chevron" size={14} strokeWidth={2.4} />
            </Link>
          </div>

          {suhrn.posledne.length === 0 ? (
            <div className="rounded-card border border-line bg-card p-6 text-center">
              <p className="font-bold text-ink">Zatiaľ nemáš žiadnu zákazku</p>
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
                      disabled={pracuje}
                      onClick={() => void otvor(k)}
                      className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[15px] font-bold text-ink">{k.nazov}</span>
                          {jeVzorFirmy(k.id) && <Chip tone="neutral">{STITOK_VZORU}</Chip>}
                          {k.aktivna && <Chip tone="accent">otvorená</Chip>}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-ink-2">
                          <span>{popisRiadkuZakazky(k)}</span>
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
                        <p className="num text-[15px] font-extrabold text-ink">{k.bezDph !== null ? eur(k.bezDph) : '—'}</p>
                        <p className="mt-0.5 hidden text-xs text-ink-3 sm:block">{k.zmenene}</p>
                      </div>
                      <Icon name="chevron" size={16} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div className="grid content-start gap-6">
          <section aria-labelledby="dash-praca">
            <h2 id="dash-praca" className="stitok-stlpca mb-2 px-1 text-ink-2">
              Práca
            </h2>
            <div className="overflow-hidden rounded-card border border-line bg-card">
              <ul className="divide-y divide-line-2">
                {upravy && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setZalozenie('prazdna')}
                      className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                        <Icon name="plus" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-ink">Nová zákazka</span>
                        <span className="block text-xs text-ink-2">Prázdna, zo vzoru, z Excelu alebo AI</span>
                      </span>
                      <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                    </button>
                  </li>
                )}

                <li>
                  <Link
                    href={TRASY.zakazky}
                    className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                  >
                    <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                      <Icon name="zoznam" size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-bold text-ink">Evidencia zákaziek</span>
                      <span className="block text-xs text-ink-2">Vyhľadávanie, stavy a archív</span>
                    </span>
                    <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                  </Link>
                </li>
              </ul>
            </div>
          </section>

          {vidiSpravu && (
            <section aria-labelledby="dash-sprava">
              <h2 id="dash-sprava" className="stitok-stlpca mb-2 px-1 text-ink-2">
                Správa a číselníky
              </h2>
              <div className="overflow-hidden rounded-card border border-line bg-card">
                <ul className="divide-y divide-line-2">
                  {admin && (
                    <li>
                      <Link
                        href="/sprava/firma"
                        className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                      >
                        <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent-ink">
                          <Icon name="domov" size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-bold text-ink">Firmy a dodávatelia ponuky</span>
                          <span className="block text-xs text-ink-2">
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
                      className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                        <Icon name="zoznam" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-ink">Položky a ceny</span>
                        <span className="block text-xs text-ink-2">{plural(pocetPoloziekCennika, 'položka', 'položky', 'položiek')} v cenníku</span>
                      </span>
                      <Icon name="chevron" size={15} className="shrink-0 text-ink-3" />
                    </Link>
                  </li>

                  <li>
                    <Link
                      href={TRASY.sprava}
                      className="flex min-h-[58px] w-full items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-pas focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus"
                    >
                      <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-card-2 text-ink-2">
                        <Icon name="nastroj" size={17} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-ink">Všetky nastavenia Správy</span>
                        <span className="block text-xs text-ink-2">Konfigurátory, dodávatelia, používatelia</span>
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
    </>
  )
}
