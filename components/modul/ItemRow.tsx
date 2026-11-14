'use client'

import { Fragment } from 'react'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky } from '@/lib/kalkulacia'
import { hodnotyRiadku, stitkyRiadku, udajeRiadku, vzhladRiadku, type DruhStitku } from '@/lib/konfigurator/riadok'
import { zvyraznenyRiadok } from '@/lib/konfigurator/vymery'
import { upravPolozku, vratVazbu } from '@/lib/operacie'
import { useObchod } from '@/lib/store/react'
import { GhostRowPolozky } from './GhostRow'
import { ItemCell } from './ItemCell'
import { ItemDetail } from './ItemDetail'
import { ATRIBUT_TLACIDLA_DETAILU, useKonfigurator } from './KonfiguratorKontext'

/** Stĺpce riadku a hlavičky: kontajner < 768 px dva stĺpce (položka cez celý riadok), od 768 px 7 stĺpcov, od 1 024 px 8. */
const STLPCE =
  '@tab:grid-cols-[32px_minmax(0,1fr)_96px_36px_112px_112px_44px] @lap:grid-cols-[32px_minmax(0,1fr)_100px_40px_112px_112px_116px_44px]'
/** Mriežka riadku (Vzhľad B: medzera 8 px, bunky 44 px). */
export const MRIEZKA_RIADKU = `grid grid-cols-2 items-center gap-x-2 gap-y-2 ${STLPCE}`
/** Hlavička stĺpcov (Vzhľad B: plocha `hlavicka`, štítky 11 px / 800 verzálkami, linka nad aj pod). */
export const MRIEZKA_HLAVICKY = `hidden items-center gap-x-2 border-y border-line bg-hlavicka px-3 py-2.5 stitok-stlpca text-ink-2 @tab:grid @tab:px-4 ${STLPCE}`

export type ItemRowProps = {
  polozka: Polozka
  vysledok: VysledokPolozky
  /** poradové číslo v module (1 …) */
  cislo: number
  /** poradie riadku v otvorených sekciách (`data-r`) */
  riadok: number
  prirazkaModulu: Cislo
  vymery: VyhodnoteneVymery
  nazovVymery: (kod: string) => string
}

/**
 * Riadok položky Tabuľky (Vzhľad B: riadok tabuľky v boxe sekcie, oddeľovač `line-2`, čísla vpravo, otvorený detail =
 * plocha `vybrany`): číslo, predmet so štítkami stavu, množstvo, MJ, nákup / MJ (od 1 024 px), predaj / MJ, spolu a ⋯
 * detail; pod ním duchový riadok návrhu a detail. Hodnoty sú z enginu, zápis ide cez `zapisBunku`.
 *
 * Ďalšie údaje položky (R54, dizajn ich nemá) sú tichý text pod názvom, nie stĺpce mriežky: krátke polia v jednom
 * riadku („Miestnosť 1.02 · Výrobca RAKO“, popis poľa tichší než hodnota), materiál / popis na vlastnom riadku orezaný
 * na 2 riadky (celý je v detaile). Písmo a farby ako veta o väzbe v detaile (`text-[13px] text-ink-2`, `text-ink-3`
 * ako číslo riadku). Položka bez údajov ostáva bez zmeny.
 */
export function ItemRow({ polozka: p, vysledok: v, cislo, riadok, prirazkaModulu, vymery, nazovVymery }: ItemRowProps) {
  const obchod = useObchod()
  const { kod, upravy, zapis, vykonaj, detail, prepniDetail, aktivnaVymera, skocNaPolozku } = useKonfigurator()
  const zvyrazneny = zvyraznenyRiadok(p, aktivnaVymera, vymery)
  const vzhlad = vzhladRiadku(p, v, zvyrazneny)
  const hodnoty = hodnotyRiadku(p, v)
  const stitky = stitkyRiadku(p, v, nazovVymery, upravy)
  const udaje = udajeRiadku(kod, p.udaje)
  const otvoreny = detail === p.id
  const nazov = p.predmet || 'Nová položka'

  const akcia = (druh: DruhStitku) => {
    const r = obchod.stav().rozpocet
    if (druh === 'vratitVazbu') vykonaj(vratVazbu(r, kod, p.id))
    else if (druh === 'zapocitat') vykonaj(upravPolozku(r, kod, p.id, { zapocitana: true }))
    else if (druh === 'doplnitCenu') skocNaPolozku(p.id, { fokus: true })
  }

  return (
    <div data-row={p.id} className={cx('border-t border-line-2 px-3 py-2 transition-colors duration-150 first:border-t-0 @tab:px-4', vzhlad.riadok || (otvoreny && 'bg-vybrany'))}>
      <div className={MRIEZKA_RIADKU}>
        <span className="hidden text-[13px] font-bold text-ink-2 num @tab:block">{cislo}</span>
        <div className="col-span-2 min-w-0 @tab:col-span-1">
          <p className={cx('text-[15px] font-bold leading-5 wrap-break-word', !p.predmet && 'text-ink-2')}>{nazov}</p>
          {udaje.kratke.length > 0 && (
            <p data-udaje="kratke" className="mt-0.5 text-[13px] leading-[18px] text-ink-2 wrap-break-word">
              {udaje.kratke.map((u, i) => (
                <Fragment key={u.pole}>
                  {i > 0 && ' · '}
                  {u.popis} <span className="text-ink">{u.hodnota}</span>
                </Fragment>
              ))}
            </p>
          )}
          {udaje.popis !== null && (
            <p data-udaje="popis" className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-ink-2 wrap-break-word">
              {udaje.popis}
            </p>
          )}
          {stitky.length > 0 && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {stitky.map((s) =>
                s.tlacidlo ? (
                  <button key={s.druh} type="button" onClick={() => akcia(s.druh)} className={s.trieda}>
                    {s.text}
                  </button>
                ) : (
                  <span key={s.druh} className={s.trieda}>
                    {s.text}
                  </span>
                ),
              )}
            </p>
          )}
        </div>
        <label className="block">
          <span className="block text-xs font-semibold text-ink-2 @tab:sr-only">Množstvo ({hodnoty.mj})</span>
          <ItemCell
            kluc={`q:${p.id}`}
            riadok={riadok}
            stlpec={0}
            hodnota={hodnoty.mnozstvo}
            popis={`Množstvo – ${nazov}`}
            className={vzhlad.mnozstvo}
            readOnly={!upravy}
            onPotvrd={(t) => zapis(`q:${p.id}`, t)}
          />
        </label>
        <span className="hidden text-[13px] text-ink-2 @tab:block">{hodnoty.mj}</span>
        <label className="hidden @lap:block">
          <span className="sr-only">Nákup / MJ</span>
          <ItemCell
            kluc={`c:${p.id}`}
            riadok={riadok}
            stlpec={1}
            hodnota={hodnoty.nakup}
            popis={`Nákup za MJ – ${nazov}`}
            className={vzhlad.nakup}
            readOnly={vzhlad.nakupVypocitany || !upravy}
            placeholder="—"
            onPotvrd={(t) => zapis(`c:${p.id}`, t)}
          />
        </label>
        <label className="block">
          <span className="block text-xs font-semibold text-ink-2 @tab:sr-only">Predaj / MJ</span>
          <ItemCell
            kluc={`s:${p.id}`}
            riadok={riadok}
            stlpec={2}
            hodnota={hodnoty.predaj}
            popis={`Predaj za MJ – ${nazov}`}
            className={vzhlad.predaj}
            readOnly={!upravy}
            placeholder="—"
            onPotvrd={(t) => zapis(`s:${p.id}`, t)}
          />
        </label>
        <p className={cx('text-right text-[15px] font-extrabold num', vzhlad.spoluMimoSuctu && 'text-ink-2')}>
          <span className="block text-xs font-semibold text-ink-2 @tab:hidden">Spolu</span>
          {hodnoty.spolu}
        </p>
        <button
          type="button"
          {...{ [ATRIBUT_TLACIDLA_DETAILU]: '' }}
          onClick={() => prepniDetail(p.id)}
          aria-expanded={otvoreny}
          aria-label={`Detail položky ${nazov}`}
          className="grid size-11 place-items-center justify-self-end rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          <Icon name="viac" />
        </button>
      </div>
      <GhostRowPolozky polozkaId={p.id} mj={hodnoty.mj} />
      {otvoreny && <ItemDetail polozka={p} vysledok={v} prirazkaModulu={prirazkaModulu} vymery={vymery} nazovVymery={nazovVymery} />}
    </div>
  )
}
