'use client'

import type { ReactNode } from 'react'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { eur, parseNum, type Cislo } from '@/lib/kalkulacia'
import { doPolaCeny, type CenaPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { PoleCisla } from './PoleCisla'

/** Tichý odkaz pri poli („pôvodná“, „prepočítať“, „Odstrániť prácu zo zoznamu“): podčiarknutý, cieľ 44 px. */
export const ODKAZ_POLA =
  '-my-1.5 inline-flex min-h-11 items-center rounded-lg px-1 text-[13px] font-bold text-accent-ink underline decoration-1 underline-offset-[3px] transition-colors duration-150 hover:bg-accent-soft'

/** Text z poľa ceny → predaj (prázdne = „pôvodná“, null; zlé číslo alebo zápor = nič – pole sa vráti). */
export function cenaZPola(text: string): { ok: true; cena: Cislo | null } | { ok: false } {
  if (text.trim() === '') return { ok: true, cena: null }
  const c = parseNum(text)
  return c !== null && vRozsahu(c, 'cena') ? { ok: true, cena: c } : { ok: false }
}

export type PoleCenyProps = {
  cena: CenaPohladu
  /** prístupný názov poľa („Cena za m² – 60 × 60 · Kuchyňa“) */
  nazov: string
  /** `data-k` poľa (skok „bez ceny – doplňte“) */
  kluc: string
  upravy: boolean
  /** so zapnutým „Zobraziť náklad a zisk“ aj pole Nákup / MJ */
  interne: boolean
  /** predaj / MJ pred príplatkom; null = „pôvodná“ */
  onCena: (predaj: Cislo | null) => void
  onNakup: (nakup: Cislo | null) => void
  /** kompaktné (jednoduchá dlaždica: „4 ks × [cena] · štítok“) – bez popisu, príplatkov a „z cenníka“ */
  kompaktne?: boolean
  /** slot „Uložiť do Správy“ (Admin) – pri prepise ceny */
  ulozenie?: ReactNode
  /**
   * časti poľa sú položky zalamovaného riadku rodiča („2 × [cena] štítok pôvodná …“ – riadok montáže veci), nie
   * vlastný blok; predvolene blok
   */
  vRiadku?: boolean
}

/**
 * Pole Cena výskytu (rozhodnutie 1, docs/KONFIGURATOR-DYNAMICKY.md §3.6): predaj / MJ **pred príplatkom** so štítkom
 * pôvodu „z cenníka / príklad / upravené / doplnené / vaša cena / bez ceny“, pri upravenej „pôvodne 42,00 €“ a tichým
 * „pôvodná“ (zmaže prepis), príplatky „+ 15 % diagonálne“ a „= 57,50 € / m²“. Bez ceny má pole plochu upozornenia
 * a „doplňte“. Interné údaje pridajú pole Nákup / MJ. Čitateľ vidí iba text.
 */
export function PoleCeny({ cena, nazov, kluc, upravy, interne, onCena, onNakup, kompaktne = false, ulozenie, vRiadku = false }: PoleCenyProps) {
  const bezCeny = cena.predajMj === null
  const stitok = (!kompaktne || cena.zdroj !== 'cennik') && (
    <Chip tone={cena.stitok.ton} data-rz="stitok-ceny">
      {cena.stitok.text}
    </Chip>
  )
  return (
    <div className={vRiadku ? 'contents' : cx('flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5', kompaktne && 'gap-x-2')} data-rz="pole-ceny">
      {upravy ? (
        <PoleCisla
          hodnota={doPolaCeny(cena.predajMj)}
          onPotvrd={(t) => {
            const c = cenaZPola(t)
            if (c.ok) onCena(c.cena)
          }}
          jednotka={`€ / ${cena.mj}`}
          nazov={nazov}
          upozornenie={bezCeny}
          placeholder="doplňte"
          kluc={kluc}
          rz="cena-vyskytu"
        />
      ) : (
        <span className="font-bold num">{bezCeny ? '—' : `${eur(cena.predajMj)} / ${cena.mj}`}</span>
      )}
      {interne && upravy && (
        <span className="inline-flex items-center gap-1.5">
          <span className="text-[13px] font-semibold text-ink-2">nákup</span>
          <PoleCisla
            hodnota={doPolaCeny(cena.nakupMj)}
            onPotvrd={(t) => {
              const c = cenaZPola(t)
              if (c.ok) onNakup(c.cena)
            }}
            jednotka={`€ / ${cena.mj}`}
            nazov={`Nákup za ${cena.mj} – ${nazov}`}
            placeholder="—"
            rz="nakup-vyskytu"
          />
        </span>
      )}
      {/* cena z cenníka dodávateľa ako nákup (kolo k25 R3) – interné údaje */}
      {interne && cena.zCennika && (
        <span className="basis-full text-[13px] text-ink-2 num" data-rz="cena-z-cennika">
          {cena.zCennika}
        </span>
      )}
      {!kompaktne && (cena.popis || cena.povodne) && (
        <span className="text-[13px] text-ink-2 num">{[cena.popis, cena.povodne].filter(Boolean).join(' · ')}</span>
      )}
      {stitok}
      {upravy && cena.zdroj === 'upravene' && (
        <button type="button" className={ODKAZ_POLA} onClick={() => onCena(null)} data-rz="povodna-cena">
          pôvodná<span className="sr-only"> cena</span>
        </button>
      )}
      {!kompaktne &&
        cena.priplatky.map((p) => (
          <span key={p} className="text-[13px] text-ink-2 num">
            {p}
          </span>
        ))}
      {!kompaktne && cena.poPriplatku && (
        <span className="text-[13px] text-ink-2 num" data-rz="cena-po-priplatku">
          = <b className="font-bold text-ink">{cena.poPriplatku}</b>
        </span>
      )}
      {ulozenie}
    </div>
  )
}
