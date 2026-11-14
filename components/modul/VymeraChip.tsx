'use client'

import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import type { Polozka, VysledokVymery, Vymera } from '@/lib/kalkulacia'
import { fcislo } from '@/lib/kalkulacia'
import { castiVyrazu, pocetVazieb, textPoctuVazieb } from '@/lib/konfigurator/vymery'
import { TRASY } from '@/lib/moduly'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { Pole } from './Pole'
import { useKonfigurator } from './KonfiguratorKontext'

/** Hodnota výmery v čipe (Main:1748: 2 desatinné miesta); bez hodnoty alebo pri chybe výrazu prázdne. */
function hodnotaVymery(v: VysledokVymery | undefined): string {
  return v?.hodnota == null ? '' : fcislo(v.hodnota, 2, 2)
}

export type VymeraChipProps = {
  vymera: Vymera
  vysledok: VysledokVymery | undefined
  /** všetky výmery zákazky (názvy pre čipy výrazu) */
  vymery: readonly Vymera[]
  /** položky, ktorých väzby sa počítajú („4 položky · 1 prepísaná“) */
  polozky: readonly Polozka[]
  aktivna: boolean
  upravy: boolean
  onAktivna: (aktivna: boolean) => void
  onPotvrd: (text: string) => void
}

/**
 * Čip výmery (Main:441–459): zadaná výmera s poľom v m², odvodená ako výraz z čipov („Steny + Stropy − Zelená =
 * 95,60 m²“), počet naviazaných položiek. Hover a focus v poli zvýraznia čip (rámik akcentom) aj naviazané riadky.
 */
export function VymeraChip({ vymera, vysledok, vymery, polozky, aktivna, upravy, onAktivna, onPotvrd }: VymeraChipProps) {
  const hodnota = hodnotaVymery(vysledok)
  return (
    <li
      onMouseEnter={() => onAktivna(true)}
      onMouseLeave={(e) => {
        // focus v poli výmery drží zvýraznenie (Main:1847)
        if (!e.currentTarget.contains(document.activeElement)) onAktivna(false)
      }}
      className={cx('rounded-card bg-card px-3.5 py-2.5 transition-shadow duration-150', aktivna ? 'ramik-vybrany' : 'ramik')}
    >
      <span className="block text-[13px] font-bold text-ink-2">{vymera.nazov}</span>
      {vymera.vyraz === null ? (
        <label className="mt-1 flex items-center gap-1.5">
          <span className="sr-only">{vymera.nazov} v m²</span>
          <Pole
            kluc={`v:${vymera.kod}`}
            hodnota={hodnota}
            readOnly={!upravy}
            onPotvrd={onPotvrd}
            onFocus={() => onAktivna(true)}
            onBlur={() => onAktivna(false)}
            className="h-11 w-[88px] rounded-xl bg-card px-2.5 text-right text-[15px] font-bold ramik-pola num read-only:bg-card-2 read-only:shadow-none"
          />
          <span className="text-[13px] text-ink-2">m²</span>
        </label>
      ) : (
        <span className="mt-1 flex min-h-11 flex-wrap items-center gap-1 text-sm">
          {castiVyrazu(vymera.vyraz, vymery).map((c, i) =>
            c.druh === 'vymera' ? (
              <span key={i} className="rounded-lg bg-accent-soft px-2 py-0.5 text-xs font-extrabold text-accent-ink">
                {c.text}
              </span>
            ) : (
              <span key={i} className="text-ink-2">
                {c.text}
              </span>
            ),
          )}
          <span className="text-ink-2">=</span>
          <span className="text-[15px] font-bold num">{hodnota}</span>
          <span className="text-ink-2">m²</span>
        </span>
      )}
      <span className="mt-1 block text-[13px] text-ink-2">{textPoctuVazieb(pocetVazieb(polozky, vymera.kod))}</span>
    </li>
  )
}

/** Výmery bytu (Main:432–462): nadpis, odkaz na Výmery zákazky a čipy všetkých výmer zákazky. */
export function VymeryBytu() {
  const { kod, upravy, zapis, aktivnaVymera, nastavAktivnuVymeru } = useKonfigurator()
  const vymery = useRozpocet((s) => s.rozpocet.vymery)
  const polozky = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.polozky ?? PRAZDNE)
  const vysledky = useVysledok((v) => v.vymery.vymery)
  const zoradene = [...vymery].sort((a, b) => a.poradie - b.poradie)
  return (
    <section className="mt-6" aria-labelledby="rz-vym">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rz-vym" className="text-lg font-extrabold">
          Výmery bytu
        </h2>
        <Link href={TRASY.vymery} className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-bold text-accent hover:bg-card-2">
          Výmery zákazky
          <Icon name="sipkaVpravo" size={14} strokeWidth={2.4} />
        </Link>
      </div>
      <ul className="mt-1 flex flex-wrap gap-2">
        {zoradene.map((v) => (
          <VymeraChip
            key={v.kod}
            vymera={v}
            vysledok={vysledky[v.kod]}
            vymery={vymery}
            polozky={polozky}
            aktivna={aktivnaVymera === v.kod}
            upravy={upravy}
            onAktivna={(a) => nastavAktivnuVymeru(a ? v.kod : null)}
            onPotvrd={(t) => zapis(`v:${v.kod}`, t)}
          />
        ))}
      </ul>
    </section>
  )
}

const PRAZDNE: readonly Polozka[] = []
