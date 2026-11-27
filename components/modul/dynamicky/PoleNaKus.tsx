'use client'

import type { ReactNode } from 'react'
import { Chip } from '@/components/ui/Chip'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { parseNum } from '@/lib/kalkulacia'
import type { Dlazdica, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavCisloSucasti } from '@/lib/konfigurator/dynamicky/akcie'
import { doPolaMnozstva, type NaKusPohladu, type VetaDelitela } from '@/lib/konfigurator/dynamicky/pohlad'
import { useDynamicky } from './KontextDynamicky'
import { ODKAZ_POLA } from './PoleCeny'
import { PoleCisla } from './PoleCisla'

/**
 * Pole čísla pravidla súčasti v zákazke (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §5 `PoleNaKus`): „[4] m na kus“ pri
 * kábli veci, „[2] ks“ pri RCD, malé pole deliteľa „1 na každé [4] zásuvky“. Zmena hneď prepočíta (naživo, jedno
 * písanie = jedno Vrátiť – `PoleCisla`); hodnota z definície prepis zruší („pôvodné“). Upravené číslo má akcentovú
 * plochu. Čitateľ vidí číslo ako text.
 */
export function PoleNaKus({
  hodnota,
  jednotka,
  upravene,
  nazov,
  maly = false,
  desatinne = false,
  onCislo,
  rz,
}: {
  hodnota: string
  /** „m na kus“, „ks“; pri deliteli bez jednotky */
  jednotka?: string
  upravene: boolean
  /** prístupný názov („Metre na jeden kus – Kábel k zásuvke“) */
  nazov: string
  /** malé pole deliteľa vo vete */
  maly?: boolean
  /** desatinné číslo vo vete (05 – „jedno vystačí na [12,5] m²“, „lišta má [2,4] m“): pole s čiarkou, širšie ako malé */
  desatinne?: boolean
  onCislo: (hodnota: string) => void
  rz?: string
}) {
  const { upravy } = useDynamicky()
  if (!upravy)
    return (
      <span className="font-bold text-ink num" data-rz={rz}>
        {hodnota}
        {jednotka && ` ${jednotka}`}
      </span>
    )
  return (
    <PoleCisla
      hodnota={hodnota}
      onPotvrd={(t) => {
        const q = parseNum(t)
        if (q !== null) onCislo(q)
      }}
      jednotka={jednotka}
      nazov={nazov}
      sirka={maly ? 'w-[30px]' : 'w-[40px]'}
      stred
      upravene={upravene}
      inputMode={maly && !desatinne ? 'numeric' : 'decimal'}
      className={maly || desatinne ? 'px-1.5' : undefined}
      rz={rz}
    />
  )
}

/**
 * Riadok stavu upraveného čísla: štítok „upravené“, „pôvodne 4 m na kus“, „pôvodné“ (prepis zanikne – jedno Vrátiť) a pre
 * Admina „Uložiť do Správy“ (slot `UlozitDoSpravy` – „4 m na kus sa uloží do Správy …“).
 */
export function StavPravidla({ povodne, onPovodne, ulozenie, nazov }: { povodne: string; onPovodne: () => void; ulozenie: ReactNode; nazov: string }) {
  const { upravy } = useDynamicky()
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-ink-2 num" data-rz="stav-pravidla">
      <Chip tone="neutral" data-rz="stitok-pravidla">
        upravené
      </Chip>
      <span>{povodne}</span>
      {upravy && (
        <button type="button" className={ODKAZ_POLA} onClick={onPovodne} data-rz="povodne-pravidlo">
          pôvodné<span className="sr-only"> – {nazov}</span>
        </button>
      )}
      {upravy && ulozenie}
    </span>
  )
}

/** Hodnota do poľa „na kus“ („4“, „2,5“). */
const doPola = (x: string) => doPolaMnozstva(x).replace(/,00$/, '').replace(/(,\d)0$/, '$1')

/**
 * „[4] m na kus → 100 m ×“ (vec) alebo „[2] ks ×“ (dlaždica s jedným kusom) v riadku „Z čoho sa to skladá“; pod
 * riadkom stav pri upravenom čísle. Zmena = `nastavCisloSucasti` jadra.
 */
export function NaKus({ dl, vyskyt, sucast, nazovRiadku, n }: { dl: Dlazdica; vyskyt: Vyskyt; sucast: string; nazovRiadku: string; n: NaKusPohladu }) {
  const { konfig, zmen, akcia } = useDynamicky()
  const ref = useZvyraznenie<HTMLSpanElement>(`nk:${vyskyt.id}:${sucast}`, n.vysledok ?? '')
  return (
    <>
      <PoleNaKus
        hodnota={doPola(n.hodnota)}
        jednotka={n.jednotka}
        upravene={n.upravene}
        nazov={`${n.vysledok ? 'Množstvo na jeden kus' : 'Množstvo'} – ${nazovRiadku}`}
        onCislo={(q) => zmen(nastavCisloSucasti(akcia, konfig, dl.id, vyskyt.id, sucast, q))}
        rz="pole-na-kus"
      />
      {n.vysledok && (
        <span ref={ref} className="-mx-1 whitespace-nowrap rounded-md px-1" data-rz="na-kus-vysledok">
          → {n.vysledok} <span aria-hidden="true">×</span>
        </span>
      )}
      {!n.vysledok && <span aria-hidden="true">×</span>}
    </>
  )
}

/**
 * Veta dopočítaného riadku s deliteľom (§5): „**7 ks** – 1 na každé [4] zásuvky · máte 25“; pri nule „Zatiaľ žiadne
 * zásuvky – dopočítajú sa, keď ich pridáte.“ Zmena deliteľa = `nastavCisloSucasti` jadra; blik pri zmene počtu.
 */
export function VetaDelitela({ dl, vyskyt, sucast, nazovRiadku, v }: { dl: Dlazdica; vyskyt: Vyskyt; sucast: string; nazovRiadku: string; v: VetaDelitela }) {
  const { konfig, zmen, akcia } = useDynamicky()
  const ref = useZvyraznenie<HTMLSpanElement>(`vd:${vyskyt.id}:${sucast}`, `${v.pocet ?? ''}|${v.mate}`)
  if (v.nula)
    return (
      <span className="text-[13px] text-ink-2" data-rz="veta-delitela">
        {v.nula}
      </span>
    )
  return (
    <span ref={ref} className="-mx-1 inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md px-1 text-[13px] text-ink-2 num" data-rz="veta-delitela">
      {/* medzery medzi časťami flexu sa nekreslia, ale text vety ich má (čítačka, kopírovanie) */}
      <b className="font-extrabold text-ink">{v.pocet}</b> <span>– {v.pred}</span>{' '}
      <PoleNaKus hodnota={doPola(v.delitel)} upravene={v.upravene} nazov={`${v.nazovPola} – ${nazovRiadku}`} maly={!v.desatinne} desatinne={v.desatinne === true} onCislo={(q) => zmen(nastavCisloSucasti(akcia, konfig, dl.id, vyskyt.id, sucast, q))} rz="pole-delitela" />{' '}
      <span>{v.po}</span> <span aria-hidden="true">·</span> <span>{v.mate}</span>
    </span>
  )
}
