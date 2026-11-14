'use client'

import Link from 'next/link'
import { useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { GhostRowPolozky } from '@/components/modul/GhostRow'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { NahladObrazka, VacsiNahlad } from '@/components/ui/Obrazok'
import { PoleMnozstva } from '@/components/ui/PoleMnozstva'
import { BoxTabulky, TABULKA } from '@/components/ui/Tabulka'
import { Zaskrtnutie } from '@/components/ui/Zaskrtnutie'
import { cx } from '@/components/ui/cx'
import { jeObmedzenyPohyb } from '@/lib/anim/pohyb'
import { navrhPolozky } from '@/lib/asistent/pohlad'
import { jednotkaNovejVymery, jeMjVymery, predajCennika, rovnakaJednotkaVymery } from '@/lib/cennik'
import type { ObrazokPolozky } from '@/lib/cennik/obrazok'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky, Vymera } from '@/lib/kalkulacia'
import { eur, fcislo, fd, fq, mjL, NB } from '@/lib/kalkulacia'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { stitkyRiadku, udajeRiadku, type DruhStitku } from '@/lib/konfigurator/riadok'
import { textInternych } from '@/lib/konfigurator/skladanie'
import type { CielPridania, IneVKroku, KartaVyberu } from '@/lib/konfigurator/vyber'
import { TRASY } from '@/lib/moduly'
import { upravPolozku, vratVazbu } from '@/lib/operacie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { ATRIBUT_TLACIDLA_DETAILU, useKonfigurator } from '../KonfiguratorKontext'
import { useDataVyberu } from './DataVyberu'
import { useAkcieVyberu } from './useAkcieVyberu'

/** Spoločné údaje riadkov tabuľky položiek (z obchodu a enginu). */
export type SpolocneTabulky = {
  prirazka: Cislo
  /** výsledky položiek modulu (engine) */
  vysledky: Readonly<Record<string, VysledokPolozky>>
  /** vyhodnotené výmery zákazky (engine) */
  vymery: VyhodnoteneVymery
  zoznamVymer: readonly Vymera[]
  nazovVymery: (kod: string) => string
}

/** MJ výmery, keď ju výmera nemá (ako stránka Výmery). */
const MJ_VYMERY = 'm2'

/** Štítky pod názvom vybranej položky: iba stavy, ktoré treba vyriešiť (ceny a režimy sú v Podrobnostiach). */
const STITKY_VYBERU: ReadonlySet<DruhStitku> = new Set(['prepisane', 'vratitVazbu', 'mimoSuctu', 'zapocitat', 'doplnitCenu'])

/**
 * Mriežka riadku (predloha `.gr`: 44 px · položka · cena / MJ 130 · množstvo 230 · spolu 120, medzera 16 px, odsadenie
 * 10 × 20 px) + stĺpec Upraviť 44 px. Box je kontajner: **pod 768 px** (mobil, okno 1 024 px) sa riadok zalomí –
 * zaškrtnutie, názov a Upraviť v prvom riadku, cena, množstvo a spolu pod nimi; so zapnutými internými údajmi
 * pribudnú stĺpce Nákup / MJ a Zisk až **od 1 024 px** šírky boxu (užšie sú interné údaje tichým riadkom pod názvom).
 */
function mriezka(interne: boolean): string {
  return cx(
    'grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-x-2 px-3',
    '@tab:grid-cols-[44px_minmax(0,1fr)_130px_230px_120px_44px] @tab:gap-x-4 @tab:pl-5 @tab:pr-3',
    interne && '@lap:grid-cols-[44px_minmax(0,1fr)_112px_124px_210px_100px_116px_44px] @lap:gap-x-3',
  )
}

/** Tlačidlo stavu v riadku („vrátiť väzbu“, „započítať do súčtu“, „Doplniť cenu“): tiché, akcentom, nezvýši riadok. */
const TLACIDLO_STITKU = '-my-3 inline-flex min-h-11 items-center rounded-lg px-1.5 text-[13px] font-bold text-accent-ink transition-colors duration-150 hover:bg-card-2'

/** Bunka, ktorá je stĺpcom iba so zapnutými internými údajmi na šírku (Nákup / MJ, Zisk). */
const INTERNY_STLPEC = 'hidden @lap:block'

/**
 * Tichý riadok údajov položky (predloha „DULUX GN.01.89 biela“): hodnoty krátkych údajov oddelené „ · “ (bez miestnosti
 * – tá je štítkom vybranej položky); ak žiadne nie sú, začiatok popisu (najviac 2 riadky). Bez údajov nič.
 */
export function UdajePolozky({ kod, udaje, className }: { kod: string; udaje: Readonly<Record<string, string>>; className?: string }) {
  const vsetky = udajeRiadku(kod, udaje)
  // miestnosť patrí položke zákazky – vybraný riadok ju má štítkom, v tichom riadku by bola druhýkrát
  const kratke = vsetky.kratke.filter((x) => x.pole !== 'miestnost')
  const text = kratke.length > 0 ? kratke.map((x) => x.hodnota).join(' · ') : vsetky.popis
  if (!text) return null
  return (
    <span data-udaje="kratke" className={cx('line-clamp-2 min-w-0 wrap-anywhere', className)} title={kratke.map((x) => `${x.popis} ${x.hodnota}`).join(' · ') || undefined}>
      {text}
    </span>
  )
}

/**
 * Náhľad obrázka v riadku (40 px v tabuľke položiek, väčší v paneli zostavy): tlačidlo, ktoré otvorí väčší náhľad
 * (Esc ho zavrie a focus sa vráti). Bez obrázka prázdne miesto tej istej šírky (riadky ostanú zarovnané).
 */
export function NahladRiadku({ obrazok, nazov, trieda = 'size-10 rounded-[10px]' }: { obrazok: ObrazokPolozky | null; nazov: string; trieda?: string }) {
  const [otvoreny, setOtvoreny] = useState(false)
  if (!obrazok) return <span aria-hidden="true" className={cx('block shrink-0', trieda)} />
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`Zväčšiť obrázok – ${nazov}`} data-rz="zvacsit-obrazok" onClick={() => setOtvoreny(true)} className={cx('shrink-0', trieda)}>
        <NahladObrazka obrazok={obrazok} className={cx('size-full', trieda)} />
      </button>
      {otvoreny && <VacsiNahlad obrazok={obrazok} nazov={nazov} onZavri={() => setOtvoreny(false)} />}
    </>
  )
}

/** Cena / MJ (predloha: číslo tmavé 700, jednotka tichá); bez ceny štítok. */
function CenaMj({ cena, mj }: { cena: Cislo | null; mj: string }) {
  if (cena === null) return <Chip tone="upozornenie">bez ceny</Chip>
  return (
    <>
      <strong className="font-bold">{eur(cena)}</strong> <span className="text-ink-2">/{NB}{mjL(mj)}</span>
    </>
  )
}

export type TabulkaPoloziekProps = {
  /** prístupný názov tabuľky („Položky – Maliarske“) */
  nazov: string
  /** položky zákazky v kroku, ktoré nie sú riadkom cenníka tohto kroku (mimo cenníka, z inej sekcie) */
  ine?: readonly IneVKroku[]
  /** riadky cenníka kroku s ich položkami v zákazke */
  karty: readonly KartaVyberu[]
  /** kam pridať položku cenníka (krok tabuľky) – pri hľadaní v celom cenníku krok skupiny */
  ciel: CielPridania
  spolocne: SpolocneTabulky
  /** náhľad obrázka (aspoň jedna položka zoznamu má obrázok – `maPlochuObrazka`) */
  nahlad: boolean
  /** stĺpce Nákup / MJ a Zisk (Zobraziť náklad a zisk) */
  interne: boolean
  /** päta boxu (tiché „+ Vlastná položka“, „Hľadať v celom cenníku“) */
  pata?: ReactNode
  className?: string
  rz?: string
}

/**
 * Tabuľka položiek kroku (Vzhľad B §4.4, predloha): box s hlavičkou Položka · Cena / MJ · Množstvo · Spolu a riadkami
 * ≥ 64 px – zaškrtnutie (pridať / odobrať), náhľad 40 px, názov 15 px / 700 s tichým riadkom údajov a štítkami, cena
 * / MJ, pole množstva so štítkom „z výmery“ (nevybraná položka „+ Pridať“), spolu 15 px / 800 a tiché Upraviť.
 * Vybraný riadok má plochu `vybrany`. Sémantika ARIA tabuľky (`table` › `rowgroup` › `row` › `cell`): každá položka
 * je `rowgroup` s riadkom údajov a prípadne riadkom pod ním (výber výmery, návrh asistenta).
 */
export function TabulkaPoloziek({ nazov, ine = [], karty, ciel, spolocne, nahlad, interne, pata, className, rz }: TabulkaPoloziekProps) {
  const m = mriezka(interne)
  return (
    // box tabuľky z components/ui (rámik ako `border` – plocha vybraného riadku ho neprekryje; pätka `TABULKA.pata`)
    <BoxTabulky data-rz={rz} className={cx('@container', className)} pata={pata}>
      <div role="table" aria-label={nazov} className="[&>[role=rowgroup]:nth-child(2)]:border-t-0">
        <div role="rowgroup">
          <div role="row" className={cx(m, TABULKA.hlavicka, 'min-h-9 py-2.5 @max-tab:sr-only')}>
            <span role="columnheader">
              <span className="sr-only">V ponuke</span>
            </span>
            <span role="columnheader">Položka</span>
            {interne && (
              <span role="columnheader" className={cx(INTERNY_STLPEC, 'text-right')}>
                Nákup / MJ
              </span>
            )}
            <span role="columnheader" className="text-right">
              Cena / MJ
            </span>
            <span role="columnheader">Množstvo</span>
            {interne && (
              <span role="columnheader" className={cx(INTERNY_STLPEC, 'text-right')}>
                Zisk
              </span>
            )}
            <span role="columnheader" className="text-right">
              Spolu
            </span>
            <span role="columnheader">
              <span className="sr-only">Upraviť</span>
            </span>
          </div>
        </div>
        {ine.map((x) => (
          <RiadokPolozky
            key={`m:${x.polozka.id}`}
            polozka={x.polozka}
            katalog={x.cennik}
            ine
            mimo={x.mimoCennika ? 'mimo' : x.cennik === null && x.polozka.katalogPolozkaId !== null ? 'archivovana' : null}
            mriezkaRiadku={m}
            spolocne={spolocne}
            nahlad={nahlad}
            interne={interne}
          />
        ))}
        {/* jeden plochý zoznam s kľúčmi: prvý riadok položky cenníka (`k:<id>`) ostáva ten istý prvok pri pridaní aj
            odobratí – zaškrtnutie neodíde z DOM a focus na ňom ostane */}
        {karty.flatMap((k) =>
          k.instancie.length === 0
            ? [<RiadokPolozky key={`k:${k.polozka.id}`} polozka={null} katalog={k.polozka} ciel={ciel} mriezkaRiadku={m} spolocne={spolocne} nahlad={nahlad} interne={interne} />]
            : k.instancie.map((p, i) => (
                <RiadokPolozky
                  key={i === 0 ? `k:${k.polozka.id}` : `p:${p.id}`}
                  polozka={p}
                  katalog={k.polozka}
                  ciel={ciel}
                  poradie={k.instancie.length > 1 ? i + 1 : undefined}
                  mriezkaRiadku={m}
                  spolocne={spolocne}
                  nahlad={nahlad}
                  interne={interne}
                />
              )),
        )}
      </div>
    </BoxTabulky>
  )
}

type RiadokPolozkyProps = {
  /** položka zákazky (vybraný riadok); null = nevybraná položka cenníka */
  polozka: Polozka | null
  /** položka cenníka (riadok cenníka, alebo položka mimo kroku, ktorá je v cenníku inej sekcie) */
  katalog: PolozkaKonfiguratora | null
  /** položka zákazky, ktorá nie je riadkom cenníka kroku (mimo cenníka, z inej sekcie cenníka) */
  ine?: boolean
  /** štítok „mimo cenníka“: `mimo` = bez cenníka, `archivovana` = v cenníku už nie je */
  mimo?: 'mimo' | 'archivovana' | null
  /** kam pridať (riadok cenníka) */
  ciel?: CielPridania
  /** poradie položky zákazky pri viacerých položkách tej istej položky cenníka (prístupné názvy) */
  poradie?: number | undefined
  mriezkaRiadku: string
  spolocne: SpolocneTabulky
  nahlad: boolean
  interne: boolean
}

/**
 * Riadok tabuľky položiek (`rowgroup`): riadok údajov a pod ním výber výmery a duchový riadok návrhu asistenta.
 * Atribúty pre skoky a testy: `data-row` (id položky zákazky), `data-karta` (id položky cenníka), `data-karta-mimo`.
 */
function RiadokPolozky({ polozka: p, katalog, ine = false, mimo = null, ciel, poradie, mriezkaRiadku, spolocne, nahlad, interne }: RiadokPolozkyProps) {
  const obchod = useObchod()
  const { kod, upravy, vykonaj, detail, prepniDetail, skocNaPolozku } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const ref = useRef<HTMLDivElement>(null)
  const idVymer = useId()
  const [vymeryOtvorene, setVymeryOtvorene] = useState(false)
  const navrh = useRozpocet((s) => (p ? navrhPolozky(s.navrhy, p.id) : undefined))
  useEsc(vymeryOtvorene, PRIORITA_ESC.detail, () => {
    flushSync(() => setVymeryOtvorene(false))
    ref.current?.querySelector<HTMLElement>('[data-rz="z-vymery"]')?.focus()
  })

  const v = p ? spolocne.vysledky[p.id] : undefined
  if (p && !v) return null
  if (!p && !katalog) return null

  const zakladNazvu = p ? p.predmet || katalog?.nazov || 'Nová položka' : (katalog?.nazov ?? '')
  const miestnost = p?.udaje.miestnost?.trim() || null
  // prístupný názov riadku: pri viacerých položkách tej istej položky cenníka s miestnosťou alebo poradím
  const nazov = poradie === undefined ? zakladNazvu : miestnost ? `${zakladNazvu} – ${miestnost}` : `${zakladNazvu} (${poradie})`
  const mj = p ? p.mj : (katalog?.mj ?? '')
  const predajK = katalog ? predajCennika(katalog.cena, spolocne.prirazka) : null
  const cena = p ? (v?.predajMj ?? null) : (predajK?.predajMj ?? null)
  const naviazana = p !== null && v !== undefined && p.vazba !== null && v.naviazana
  const stitky = p && v ? stitkyRiadku(p, v, spolocne.nazovVymery, upravy).filter((s) => STITKY_VYBERU.has(s.druh)) : []
  const stara = !p && katalog?.staraCena && katalog.cenaPlatiOd && data.cennik?.staraCena ? { od: katalog.cenaPlatiOd, mesiacov: data.cennik.staraCena.mesiacov } : null
  const vybrany = p !== null

  // interné údaje: nákup / MJ a zvyšok (prirážka / rabat / pevná cena, dodávateľ), zisk riadku
  const nakupMj = p ? (v?.nakupMj ?? null) : (predajK?.nakupMj ?? null)
  const vstupInternych = p
    ? { rezim: v?.bezCeny && p.nakupMj === null ? ('bezCeny' as const) : p.rezim, nakupMj, prirazka: v?.pouzitaPrirazka ?? null, rabat: p.rabat, dodavatel: p.dodavatel }
    : { rezim: predajK?.rezim ?? ('bezCeny' as const), nakupMj, prirazka: predajK?.prirazka ?? null, rabat: katalog?.cena?.rabat ?? null, dodavatel: katalog?.dodavatel?.nazov }
  const zvysokInternych = interne ? (vstupInternych.rezim === 'bezCeny' && !p ? (vstupInternych.dodavatel ?? '') : textInternych({ ...vstupInternych, bezNakupu: true })) : ''
  const zisk = v?.zisk ?? null

  const akciaStitku = (druh: DruhStitku) => {
    if (!p) return
    const r = obchod.stav().rozpocet
    if (druh === 'vratitVazbu') vykonaj(vratVazbu(r, kod, p.id))
    else if (druh === 'zapocitat') vykonaj(upravPolozku(r, kod, p.id, { zapocitana: true }))
    else if (druh === 'doplnitCenu') skocNaPolozku(p.id, { fokus: true })
  }

  const prepniVymery = () => {
    const otvorit = !vymeryOtvorene
    flushSync(() => setVymeryOtvorene(otvorit))
    if (!otvorit) return
    // celý výber výmer do výhľadu (nad spodnú lištu – scroll-padding) a focus na prvú výmeru (alebo odkaz na Výmery)
    const vyber = document.getElementById(idVymer)
    vyber?.scrollIntoView({ block: 'nearest', behavior: jeObmedzenyPohyb() ? 'auto' : 'smooth' })
    vyber?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true })
  }

  const naviaz = (kodVymery: string | null) => {
    if (!p) return
    flushSync(() => setVymeryOtvorene(false))
    akcie.naviaz(p, kodVymery)
    // po zmene väzby focus na štítok „z výmery“ (pri zrušení na pole množstva)
    const sel = kodVymery === null ? `[data-k="q:${CSS.escape(p.id)}"]` : '[data-rz="z-vymery"]'
    ref.current?.querySelector<HTMLElement>(sel)?.focus()
  }

  const zaskrtni = (zaskrtnute: boolean) => {
    if (zaskrtnute && !p && katalog && ciel) akcie.pridajZCennika(ciel, katalog, undefined, { fokus: false })
    else if (!zaskrtnute && p) akcie.odober(p)
  }

  const podRiadkom = p !== null && (vymeryOtvorene || navrh !== undefined)
  const udaje = katalog?.udaje ?? p?.udaje ?? {}
  const udajeR = udajeRiadku(kod, udaje)
  const maUdaje = udajeR.kratke.some((x) => x.pole !== 'miestnost') || udajeR.popis !== null
  const maStitky = (mimo !== null && upravy) || stara !== null || miestnost !== null || stitky.length > 0

  return (
    <div
      ref={ref}
      role="rowgroup"
      data-row={p?.id}
      data-karta={katalog && !ine ? katalog.id : undefined}
      data-karta-mimo={ine && p ? p.id : undefined}
      data-vybrany={vybrany || undefined}
      className={cx('border-t border-line-2 transition-colors duration-150', vybrany && TABULKA.vybrany)}
    >
      <div role="row" className={cx(mriezkaRiadku, 'min-h-16 py-2.5 @tab:py-2.5')}>
        {/* zaškrtnutie: pridať / odobrať (tie isté operácie ako „+ Pridať“ a „Odobrať z ponuky“) */}
        <span role="cell" className="col-start-1 row-start-1 self-start @tab:self-center">
          <Zaskrtnutie popis={nazov} checked={vybrany} disabled={!upravy} onChange={(e) => zaskrtni(e.currentTarget.checked)} rz="vyber-polozky" />
        </span>

        {/* názov, tichý riadok údajov, štítky */}
        <div role="cell" className="col-start-2 row-start-1 flex min-w-0 items-center gap-3 py-1">
          {nahlad && <NahladRiadku obrazok={katalog?.obrazok ?? null} nazov={zakladNazvu} />}
          <div className="min-w-0 flex-1">
            <p data-nazov="" className={cx('text-[15px] font-bold leading-5 wrap-break-word', p && !p.predmet && !katalog && 'text-ink-2')}>
              {zakladNazvu}
            </p>
            {/* tichý riadok údajov a za ním štítky (mimo cenníka, stará cena, miestnosť, stav) – riadok ostáva nízky */}
            {(maUdaje || maStitky) && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-[18px] text-ink-2">
                <UdajePolozky kod={kod} udaje={udaje} />
                {mimo !== null && upravy && (
                  <Chip
                    data-rz={mimo === 'archivovana' ? 'archivovana-v-cenniku' : 'mimo-cennika'}
                    title={mimo === 'archivovana' ? 'V cenníku tohto konfigurátora nie je (archivovaná alebo z iného) – cena ostáva zo zákazky.' : undefined}
                  >
                    mimo cenníka
                  </Chip>
                )}
                {stara && (
                  <Chip data-rz="stara-cena" title={`Cena je staršia než ${stara.mesiacov} mesiacov – overte ju u dodávateľa.`}>
                    <span className="sr-only">Stará cena – </span>cena z {fd(stara.od)}
                  </Chip>
                )}
                {miestnost && <Chip className="max-w-full wrap-anywhere">Miestnosť {miestnost}</Chip>}
                {stitky.map((s) =>
                  s.tlacidlo ? (
                    <button key={s.druh} type="button" data-stitok={s.druh} onClick={() => akciaStitku(s.druh)} className={TLACIDLO_STITKU}>
                      {s.text}
                      <span className="sr-only"> – {nazov}</span>
                    </button>
                  ) : (
                    <Chip key={s.druh} data-stitok={s.druh}>
                      {s.text}
                    </Chip>
                  ),
                )}
              </div>
            )}
            {interne && (
              // interné údaje pri úzkom boxe (na šírku sú to stĺpce Nákup / MJ a Zisk)
              <p data-rz="interne-riadku" className="mt-0.5 text-[13px] leading-[18px] text-ink-2 num @lap:hidden">
                {nakupMj === null ? 'bez nákupnej ceny' : `nákup ${eur(nakupMj)}`}
                {zvysokInternych && ` · ${zvysokInternych}`}
                {zisk !== null && ` · zisk ${eur(zisk)}`}
              </p>
            )}
          </div>
        </div>

        {/* úzky box: cena, množstvo a spolu v jednom riadku pod názvom; na šírku sú to bunky mriežky (`contents`) */}
        <div className="col-span-full row-start-2 -mt-0.5 mb-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 @min-[30rem]:pl-[52px] @tab:contents">
          {interne && (
            <span role="cell" data-rz="nakup-riadku" className={cx(INTERNY_STLPEC, 'text-right num')}>
              <span className="block whitespace-nowrap">{nakupMj === null ? <span className="text-ink-2">—</span> : eur(nakupMj)}</span>
              {zvysokInternych && <span className="block text-xs leading-4 text-ink-2 wrap-anywhere">{zvysokInternych}</span>}
            </span>
          )}
          <span role="cell" className="shrink-0 whitespace-nowrap text-[13px] num @tab:text-right @tab:text-base">
            <CenaMj cena={cena} mj={mj} />
          </span>
          <span role="cell" className="flex min-w-0 items-center gap-2">
            {p && v ? (
              <>
                <PoleMnozstva
                  kluc={`q:${p.id}`}
                  hodnota={fq(v.mnozstvo, p.mj)}
                  mj={mjL(p.mj)}
                  nazov={nazov}
                  bezMnozstva={v.bezMnozstva}
                  readOnly={!upravy}
                  onKrok={(smer, text) => akcie.krok(p, smer, text, v.mnozstvo)}
                  onPotvrd={(text) => akcie.zapisMnozstvo(p, text)}
                  // jedna šírka poľa v stĺpci Množstvo (predloha ~88 px: „72,80 m²“) – číslo vľavo, MJ vpravo
                  className={upravy ? 'min-w-[5.5rem]! justify-between' : undefined}
                />
                {upravy && (naviazana || jeMjVymery(p.mj)) ? (
                  <button
                    type="button"
                    data-rz="z-vymery"
                    data-naviazana={naviazana || undefined}
                    aria-expanded={vymeryOtvorene}
                    aria-controls={vymeryOtvorene ? idVymer : undefined}
                    aria-label={naviazana ? `z výmery ${spolocne.nazovVymery(p.vazba as string)} – ${nazov}` : `z výmery – ${nazov}`}
                    title={naviazana ? `Množstvo je z výmery ${spolocne.nazovVymery(p.vazba as string)}` : 'Vziať množstvo z výmery zákazky'}
                    onClick={prepniVymery}
                    // cieľ dotyku 44 px, viditeľný štítok 24 px (predloha „z výmery“)
                    className="group inline-flex min-h-11 shrink-0 items-center rounded-lg"
                  >
                    <span
                      className={cx(
                        'inline-flex min-h-6 items-center rounded-lg px-2 py-0.5 text-xs font-extrabold transition-colors duration-150',
                        naviazana ? 'bg-accent-soft text-accent-ink group-hover:bg-accent-2' : 'text-ink-2 ring-1 ring-inset ring-ramik group-hover:bg-card-2 group-hover:text-ink',
                      )}
                    >
                      z výmery
                    </span>
                  </button>
                ) : naviazana ? (
                  <Chip tone="accent" title={`Množstvo je z výmery ${spolocne.nazovVymery(p.vazba as string)}`}>
                    z výmery
                  </Chip>
                ) : null}
              </>
            ) : upravy && katalog && ciel ? (
              // predloha: „+ Pridať“ 14 px / 800, odsadenie 14 px; prístupný názov s názvom položky („Pridať Dlažba“)
              <Button variant="pridat" data-rz="pridat" aria-label={`Pridať ${nazov}`} onClick={() => akcie.pridajZCennika(ciel, katalog)} className="px-3.5">
                + Pridať
              </Button>
            ) : null}
          </span>
          {interne && (
            <span role="cell" data-rz="zisk-riadku" className={cx(INTERNY_STLPEC, 'text-right whitespace-nowrap num', zisk === null && 'text-ink-2')}>
              {zisk === null ? '—' : eur(zisk)}
            </span>
          )}
          <span
            role="cell"
            className={cx(
              'ml-auto text-right text-[15px] font-extrabold whitespace-nowrap num @tab:ml-0',
              (!p || v?.bezCeny) && 'font-medium text-ink-2',
              v?.mimoSuctu && 'text-ink-2',
            )}
          >
            {p && v && !v.bezCeny ? eur(v.predaj) : '—'}
          </span>
        </div>

        {/* Upraviť: doterajšie Podrobnosti položky v dialógu */}
        <span role="cell" className="col-start-3 row-start-1 self-start @tab:col-start-auto @tab:row-start-auto @tab:self-center">
          {p && (
            <button
              type="button"
              data-rz="upravit"
              {...{ [ATRIBUT_TLACIDLA_DETAILU]: '' }}
              aria-haspopup="dialog"
              aria-expanded={detail === p.id}
              aria-label={`${upravy ? 'Upraviť' : 'Podrobnosti'} – ${nazov}`}
              title={upravy ? 'Upraviť' : 'Podrobnosti'}
              onClick={() => prepniDetail(p.id)}
              className="grid size-11 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
            >
              <Icon name="ceruzka" size={18} />
            </button>
          )}
        </span>
      </div>

      {podRiadkom && p && (
        <div role="row" className="px-3 pb-3 @tab:pl-[80px] @tab:pr-5">
          <div role="cell" className="flex flex-col gap-2">
            {vymeryOtvorene && <ZoznamVymer id={idVymer} polozka={p} naviazana={naviazana} spolocne={spolocne} onVyber={naviaz} nazov={nazov} />}
            <GhostRowPolozky polozkaId={p.id} mj={mjL(p.mj)} />
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Výber výmery pod riadkom (štítok „z výmery“): výmery zákazky s hodnotou a zhodnou jednotkou (dĺžka m = bm) ako
 * tlačidlá, pri väzbe „Zrušiť väzbu“ a odkaz na Výmery zákazky s návratom na túto položku (nová výmera tam dostane
 * jednotku položky). Esc výber zavrie a focus sa vráti na štítok.
 */
function ZoznamVymer({
  polozka,
  naviazana,
  spolocne,
  onVyber,
  id,
  nazov,
}: {
  polozka: Polozka
  naviazana: boolean
  spolocne: SpolocneTabulky
  onVyber: (kod: string | null) => void
  id: string
  nazov: string
}) {
  const { kod } = useKonfigurator()
  const moznosti = [...spolocne.zoznamVymer]
    .sort((a, b) => a.poradie - b.poradie)
    .flatMap((v) => {
      const h = spolocne.vymery.vymery[v.kod]?.hodnota ?? null
      const mj = v.mj.trim() || MJ_VYMERY
      return h !== null && (polozka.mj.trim() === '' || rovnakaJednotkaVymery(polozka.mj, mj)) ? [{ kod: v.kod, nazov: v.nazov, hodnota: h, mj }] : []
    })
  return (
    <div id={id} role="group" aria-label="Výmery zákazky" data-rz="vymery-polozky" className="rounded-xl bg-card px-3 py-2.5 ramik">
      <p className="text-[13px] font-semibold text-ink-2">Množstvo z výmery zákazky</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {moznosti.map((m) => {
          const aktualna = naviazana && polozka.vazba === m.kod
          return (
            <button
              key={m.kod}
              type="button"
              aria-pressed={aktualna}
              onClick={() => onVyber(m.kod)}
              className={cx(
                'flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-sm transition-colors duration-150',
                aktualna ? 'bg-accent-soft text-accent-ink ramik-vybrany' : 'bg-card ramik-pola hover:bg-card-2',
              )}
            >
              <span className="min-w-0 font-semibold wrap-anywhere">{m.nazov}</span>
              <span className="shrink-0 font-bold num">
                {fcislo(m.hodnota, 2, 2)}
                {NB}
                {mjL(m.mj)}
              </span>
            </button>
          )
        })}
        {naviazana && (
          <Button variant="quiet" size="sm" data-rz="zrusit-vazbu" onClick={() => onVyber(null)} aria-label={`Zrušiť väzbu na výmeru – ${nazov}`}>
            Zrušiť väzbu
          </Button>
        )}
      </div>
      <p className="mt-1.5 text-sm text-ink-2">
        {moznosti.length === 0 && (spolocne.zoznamVymer.length === 0 ? 'Zákazka zatiaľ nemá výmery. ' : `Zákazka nemá výmeru v ${mjL(polozka.mj)}. `)}
        <Link
          href={TRASY.vymeryZKonfiguratora(kod, { polozka: polozka.id, mj: jednotkaNovejVymery(polozka.mj) })}
          data-rz="pridat-vymeru"
          className="inline-flex min-h-11 items-center font-bold text-accent-ink underline-offset-2 hover:underline"
        >
          {moznosti.length > 0 ? 'Pridať výmeru' : 'Výmery zákazky'}
        </Link>
      </p>
    </div>
  )
}
