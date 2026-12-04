'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip, type ChipTone } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import {
  NAZVY_STAVOV_PROJEKTU,
  NAZVY_TYPOV_STAVBY,
  type PrehladRozsiahlehoProjektu,
  type StavProjektu,
} from '@/lib/projekty'
import { synchronizujRepozitaroveProjekty } from '@/lib/projekty/akcie'
import { DialogNovehoProjektu } from './DialogNovehoProjektu'

export type ArchivProjektovProps = {
  projekty: readonly PrehladRozsiahlehoProjektu[]
  firmy: readonly FirmaNaVyber[]
  upravy: boolean
}

type FilterStavu = 'vsetky' | StavProjektu

const FILTRE_STAVU: readonly { kluc: FilterStavu; nazov: string }[] = [
  { kluc: 'vsetky', nazov: 'Všetky' },
  { kluc: 'nacenovanie', nazov: 'Naceňovanie' },
  { kluc: 'analyza_podkladov', nazov: 'Analýza' },
  { kluc: 'v_realizacii', nazov: 'Realizácia' },
  { kluc: 'archiv', nazov: 'Archív' },
]

export function tonStavuProjektu(stav: StavProjektu): ChipTone {
  switch (stav) {
    case 'nacenovanie':
      return 'accent'
    case 'analyza_podkladov':
      return 'upozornenie'
    case 'v_realizacii':
    case 'zrealizovane':
      return 'uspech'
    default:
      return 'neutral'
  }
}

export function ArchivProjektov({ projekty, firmy, upravy }: ArchivProjektovProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [otvorenyNovy, setOtvorenyNovy] = useState(() => searchParams.get('novy') === '1')
  const [hladanie, setHladanie] = useState('')
  const [filterStav, setFilterStav] = useState<FilterStavu>('vsetky')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const kpi = useMemo(() => {
    let plocha = 0
    let naklad = d('0')
    let predaj = d('0')
    let miestnosti = 0
    for (const p of projekty) {
      plocha += p.celkovaPlochaM2
      miestnosti += p.pocetMiestnosti
      naklad = naklad.plus(d(p.nakladBezDph))
      predaj = predaj.plus(d(p.predajBezDph))
    }
    const priemerNaM2 = plocha > 0 ? predaj.div(d(String(plocha))).toFixed(2) : '0.00'
    return {
      pocet: projekty.length,
      plocha: Math.round(plocha * 100) / 100,
      miestnosti,
      naklad: naklad.toFixed(2),
      predaj: predaj.toFixed(2),
      priemerNaM2,
    }
  }, [projekty])

  const filtrovane = useMemo(() => {
    const q = hladanie
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()

    return projekty.filter((p) => {
      if (filterStav !== 'vsetky' && p.stav !== filterStav) return false
      if (!q) return true
      const pole = `${p.cislo} ${p.nazov} ${p.lokalita} ${p.podtitul} ${p.repozitar ?? ''} ${NAZVY_TYPOV_STAVBY[p.typStavby]}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
      return pole.includes(q)
    })
  }, [projekty, filterStav, hladanie])

  const synchronizuj = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Synchronizujem Heksov roh a Polikliniku z repozitárov…' })
    const v = await synchronizujRepozitaroveProjekty()
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    setHlasenie({ druh: 'ok', text: v.sprava })
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-5" data-rz="archiv-projektov">
      <HlavickaObrazovky
        nadpis="Rozsiahle projekty"
        popis="Archív viacpodlažných stavieb, kliník a komplexných rekonštrukcií s výkazom výmer z 3D/DXF/IFC podkladov a agentom Milanom."
        akcie={
          upravy && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" onClick={() => void synchronizuj()}>
                Synchronizovať repozitáre
              </Button>
              <Button onClick={() => setOtvorenyNovy(true)} aria-haspopup="dialog">
                <Icon name="plus" />
                Nový projekt
              </Button>
            </div>
          )
        }
      />

      <RiadokStavu hlasenie={hlasenie} />

      {/* Geppetto .apple-kpi-strip: 4 súhrnné ukazovatele archívu v jednej čistej karte */}
      <section
        aria-label="Súhrn archívu rozsiahlych projektov"
        data-rz="projekty-kpi"
        className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-card border border-line bg-card sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-5 py-4 sm:border-b sm:border-r sm:border-line lg:border-b-0 lg:border-r-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Projekty v archíve</span>
          <strong className="num mt-1 block text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {kpi.pocet}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            {plural(kpi.miestnosti, 'priestor', 'priestory', 'priestorov')} v evidencii
          </span>
        </div>

        <div className="px-5 py-4 sm:border-b sm:border-line lg:border-b-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Podlahová plocha spolu</span>
          <strong className="num mt-1 block text-[26px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {kpi.plocha.toLocaleString('sk-SK')} m²
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            Z 3D modelov, DXF a pôdorysov
          </span>
        </div>

        <div className="px-5 py-4 sm:border-r sm:border-line lg:border-r-0">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Celkový náklad bez DPH</span>
          <strong className="num mt-1 block text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink">
            {eur(kpi.naklad)}
          </strong>
          <span className="mt-1 block text-[12.5px] font-medium text-ink-2">
            Cenník MacGyver + subdodávky
          </span>
        </div>

        <div className="px-5 py-4">
          <span className="block text-[12px] font-semibold tracking-[0.02em] text-ink-2">Predajný rozpočet bez DPH</span>
          <strong className="num mt-1 block text-[24px] font-bold leading-tight tracking-[-0.02em] text-accent-ink">
            {eur(kpi.predaj)}
          </strong>
          <span className="num mt-1 block text-[12.5px] font-medium text-ink-2">
            Priemer {eur(kpi.priemerNaM2)} / m² bez DPH
          </span>
        </div>
      </section>

      {/* Jednoriadková ovládacia lišta: Apple Mail vyhľadávanie + Apple Segmented Control */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
          <Icon name="hladat" size={16} className="pointer-events-none absolute left-3 text-ink-3" />
          <input
            type="search"
            value={hladanie}
            onChange={(e) => setHladanie(e.target.value)}
            placeholder="Hľadať stavbu, lokalitu alebo repozitár…"
            aria-label="Hľadať v archíve projektov"
            className="min-h-11 w-full rounded-[10px] border border-line bg-card pl-9 pr-3 text-[14.5px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none lg:min-h-9 lg:text-[13.5px]"
          />
        </div>

        <div
          role="radiogroup"
          aria-label="Filter stavu projektov"
          className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-card-2 p-1 [scrollbar-width:none]"
        >
          {FILTRE_STAVU.map((f) => (
            <button
              key={f.kluc}
              type="button"
              role="radio"
              aria-checked={filterStav === f.kluc}
              onClick={() => setFilterStav(f.kluc)}
              className={cx(
                'min-h-9 shrink-0 rounded-[8px] px-3 text-[12.5px] font-bold transition-colors duration-150 lg:min-h-[30px]',
                filterStav === f.kluc ? 'bg-card text-ink shadow-xs' : 'text-ink-2 hover:text-ink',
              )}
            >
              {f.nazov}
            </button>
          ))}
        </div>
      </div>

      {/* Zoznam kariet rozsiahlych projektov */}
      {filtrovane.length === 0 ? (
        <div className="rounded-card border border-line bg-card p-8 text-center">
          <p className="text-[15px] font-bold text-ink">Žiadny projekt nezodpovedá filtru</p>
          <p className="mt-1 text-sm text-ink-2">Zruš filter alebo založ nový rozsiahly projekt.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4" data-rz="zoznam-rozsiahlych-projektov">
          {filtrovane.map((p) => (
            <article
              key={p.id}
              data-rz={`projekt-karta-${p.slug}`}
              className="overflow-hidden rounded-card border border-line bg-card transition-colors duration-150 hover:border-accent/40"
            >
              <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num text-xs font-extrabold tracking-[0.04em] text-ink-2">{p.cislo}</span>
                    <Chip tone={tonStavuProjektu(p.stav)}>{NAZVY_STAVOV_PROJEKTU[p.stav]}</Chip>
                    <Chip tone="neutral">{NAZVY_TYPOV_STAVBY[p.typStavby]}</Chip>
                    {p.repozitar && <Chip tone="accent">{p.repozitar}</Chip>}
                  </div>

                  <h2 className="mt-2 text-[20px] font-bold leading-snug tracking-[-0.02em] text-ink">
                    <Link href={TRASY.projekt(p.slug)} className="hover:text-accent-ink">
                      {p.nazov}
                    </Link>
                  </h2>

                  {p.podtitul && <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{p.podtitul}</p>}

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] font-medium text-ink-2 num">
                    {p.lokalita && <span className="font-semibold text-ink">{p.lokalita}</span>}
                    {p.lokalita && <span aria-hidden="true">·</span>}
                    <span>{plural(p.pocetPodlazi, 'podlažie', 'podlažia', 'podlaží')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{plural(p.pocetMiestnosti, 'miestnosť', 'miestnosti', 'miestností')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-ink">{p.celkovaPlochaM2.toLocaleString('sk-SK')} m²</span>
                    <span aria-hidden="true">·</span>
                    <span>{plural(p.pocetPodkladov, 'podklad', 'podklady', 'podkladov')}</span>
                    <span aria-hidden="true">·</span>
                    <span>Cenník MacGyver {p.podielCennikaMacGyverPct} %</span>
                  </div>
                </div>

                <div className="flex flex-col items-end justify-between gap-3 border-t border-line-2 pt-3.5 lg:shrink-0 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
                  <div className="w-full text-right">
                    <span className="block text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-2">
                      Predajný rozpočet bez DPH
                    </span>
                    <strong className="num mt-0.5 block text-[22px] font-bold leading-tight text-ink">
                      {eur(p.predajBezDph)}
                    </strong>
                    <span className="num mt-0.5 block text-[12.5px] text-ink-2">
                      {eur(p.predajNaM2BezDph)} / m² · Náklad {eur(p.nakladBezDph)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {p.prehliadkaUrl && (
                      <a
                        href={p.prehliadkaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-line bg-card-2 px-3 text-[13px] font-bold text-ink transition-colors duration-150 hover:bg-pas lg:min-h-8"
                      >
                        <span>3D prehliadka</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    )}
                    <Link
                      href={TRASY.projekt(p.slug)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] bg-accent px-3.5 text-[13.5px] font-bold text-na-akcente transition-colors duration-150 hover:bg-accent-hover lg:min-h-8"
                    >
                      <span>Otvoriť projekt</span>
                      <Icon name="sipkaVpravo" size={15} strokeWidth={2.2} />
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {upravy && (
        <DialogNovehoProjektu
          otvoreny={otvorenyNovy}
          onZavri={() => {
            setOtvorenyNovy(false)
            if (searchParams.get('novy') === '1') router.replace(TRASY.projekty, { scroll: false })
          }}
          firmy={firmy}
        />
      )}
    </div>
  )
}
