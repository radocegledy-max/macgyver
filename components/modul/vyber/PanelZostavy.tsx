'use client'

import Link from 'next/link'
import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Dialog } from '@/components/ui/Dialog'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { eur, fq, mjL, NB, parseNum, plural, type Cislo, type VysledokPolozky } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { krokMnozstva } from '@/lib/konfigurator/vyber'
import { TRASY } from '@/lib/moduly'
import { naPresnost } from '@/lib/operacie'
import { vRozsahu } from '@/lib/operacie/cisla'
import type { Zostava } from '@/lib/sprava/typy'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import {
  krokPoctu,
  maPocet,
  navrhSPoctom,
  novaPolozkaZRiadku,
  operacieZostavy,
  pocetZTextu,
  predvoleneVolby,
  rozvinZostavu,
  suhrnVyberu,
  textNasobku,
  textPoctu,
  textPridania,
  textUpozornenia,
  textVynechania,
  textZdroja,
  vybraneRiadky,
  vyberRiadok,
  vymeryNavrhu,
  zmenMnozstvo,
  type DoplnenaVymera,
  type RiadokZostavy,
  type VolbyZostavy,
} from '@/lib/zostavy'
import { PoleMnozstva } from '@/components/ui/PoleMnozstva'
import { useKonfigurator } from '../KonfiguratorKontext'
import { useDataVyberu } from './DataVyberu'
import { NahladRiadku, UdajePolozky } from './TabulkaPoloziek'

export type VysledokPridaniaZostavy = { nazov: string; polozky: string[]; /** počet zostáv (pole Počet) */ pocet: number }

/** Tiché tlačidlo v tvare odkazu akcentom. */
const AKCIA = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-[13px] font-bold text-accent-ink hover:bg-card-2'

/** Tlačidlo − / + poľa Počet (tiché tlačidlo v rámiku poľa). */
const TLACIDLO_POCTU =
  'grid size-11 shrink-0 place-items-center rounded-xl text-xl font-bold leading-none text-accent-ink transition-colors duration-150 hover:bg-card-2 aria-disabled:opacity-40 aria-disabled:hover:bg-transparent'

/** Box zoznamu panela (ako tabuľka položiek: rámik 1 px, polomer 12 px, riadky oddelené linkou `line-2`). */
const BOX = 'overflow-hidden rounded-card border border-line bg-card'

/** Hodnota výmery z poľa panela (nezáporné číslo na 3 desatinné miesta); prázdne = null, neplatné = 'chyba'. */
function hodnotaVymery(text: string | undefined): Cislo | null | 'chyba' {
  if (text === undefined || text.trim() === '') return null
  const num = parseNum(text)
  if (num === null || d(num).isNeg()) return 'chyba'
  const h = naPresnost(num, 'vymera')
  return vRozsahu(h, 'vymera') ? h : 'chyba'
}

/** Množstvo z poľa množstva; prázdne = bez množstva, neplatné = bez zmeny (undefined). */
function mnozstvoZPola(text: string): Cislo | null | undefined {
  if (text.trim() === '') return null
  const num = parseNum(text)
  if (num === null || d(num).isNeg()) return undefined
  const q = naPresnost(num, 'mnozstvo')
  return vRozsahu(q, 'mnozstvo') ? q : undefined
}

/**
 * Panel zostavy (dialóg z „Pridať zostavu“ v boxe zostavy nad tabuľkou položiek): riadky zostavy v boxe ako tabuľka
 * položiek – zaškrtnutie (alternatívy ako „jedna zo skupiny“), množstvo podľa pravidla (pole množstva, pri väzbe štítok
 * „z výmery …“, pri koeficiente tichý riadok výpočtu), predajom / MJ
 * a sumou riadku (počíta engine), stavmi riadku a živým súčtom; výmery, ktoré zákazka nemá, sa dajú doplniť priamo
 * tu (pridajú sa so zostavou) alebo na stránke Výmery (návrat do panela). **Počet** (napr. 5 × „Vypínač – komplet“)
 * násobí pevné množstvá a množstvá z cenníka, položky z výmery nie (`navrhSPoctom`). Ak má obrázok aspoň jedna položka
 * zostavy, majú riadky náhľad (inak prázdne miesto) ako tabuľka položiek. „Pridať do ponuky“ = jedna dávka operácií
 * (jedno Späť vráti celú zostavu).
 */
export function PanelZostavy({ zostava, onZavri, onPridana }: { zostava: Zostava; onZavri: () => void; onPridana: (v: VysledokPridaniaZostavy) => void }) {
  const obchod = useObchod()
  const { kod } = useKonfigurator()
  const data = useDataVyberu()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const vymeryZakazky = useRozpocet((s) => s.rozpocet.vymery)
  // firma zákazky nie je platiteľ DPH (kolo k10) – súhrn bez „bez DPH“
  const platitelDph = useVysledok((v) => v.platitelDph)
  const idVymer = useId()

  const kontext = useMemo(
    () => ({ cennik: data.cennikPodlaId, polozkyModulu: modul?.polozky ?? [], vymery: vymeryZakazky, bezneVymery: data.bezneVymery }),
    [data.cennikPodlaId, data.bezneVymery, modul?.polozky, vymeryZakazky],
  )
  // návrh nad výmerami zákazky – z neho sú polia chýbajúcich výmer (nezmiznú počas písania) a predvolené voľby
  const zaklad = useMemo(() => rozvinZostavu(zostava, kontext), [zostava, kontext])
  const [texty, setTexty] = useState<Record<string, string>>({})
  const doplnene = useMemo<DoplnenaVymera[]>(
    () =>
      zaklad.chybajuceVymery.flatMap((ch) => {
        const h = hodnotaVymery(texty[ch.kod])
        return h === null || h === 'chyba' ? [] : [{ ...ch, hodnota: h }]
      }),
    [zaklad.chybajuceVymery, texty],
  )
  const vymery = useMemo(() => vymeryNavrhu(vymeryZakazky, doplnene), [vymeryZakazky, doplnene])
  const [pocet, setPocet] = useState(1)
  const navrhVymer = useMemo(() => (doplnene.length > 0 ? rozvinZostavu(zostava, { ...kontext, vymery }) : zaklad), [doplnene.length, zostava, kontext, vymery, zaklad])
  // N rovnakých zostáv: pevné a cenníkové množstvá × počet (výmery nie) – riadky, súčet aj dávka idú z toho istého návrhu
  const navrh = useMemo(() => navrhSPoctom(navrhVymer, pocet), [navrhVymer, pocet])
  const [volby, setVolby] = useState<VolbyZostavy>(() => predvoleneVolby(zaklad))
  const [chyba, setChyba] = useState<string | null>(null)
  // náhľady obrázkov: ak má obrázok aspoň jedna položka zostavy, miesto naň majú všetky riadky (ako tabuľka položiek)
  const nahlad = navrh.riadky.some((r) => r.polozka.obrazok !== null)

  const vybrane = vybraneRiadky(navrh, volby)
  // polia chýbajúcich výmer: iba tie, ktoré potrebuje zaškrtnutý riadok (alebo sú už vyplnené)
  const potrebne = new Set(vybrane.flatMap((v) => (v.riadok.zdroj.druh === 'vymera' && v.mnozstvo === null ? [v.riadok.zdroj.kod] : [])))
  const polaVymer = zaklad.chybajuceVymery.filter((ch) => potrebne.has(ch.kod) || (texty[ch.kod] ?? '') !== '')
  // výsledky riadkov (aj nezaškrtnutých – predaj / MJ a suma pri zvolenom množstve) a súčet vybraných počíta engine
  const vsetky = vybraneRiadky(navrh, Object.fromEntries(navrh.riadky.map((r) => [r.id, { ...(volby[r.id] ?? {}), vybrana: true }])))
  const vysledky = modul ? suhrnVyberu(modul, vymery, vsetky.map((v) => novaPolozkaZRiadku(v, v.riadok.id))).polozky : {}
  const suhrn = modul ? suhrnVyberu(modul, vymery, vybrane.map((v) => novaPolozkaZRiadku(v, v.riadok.id))) : null
  if (!modul) return null

  const pridaj = () => {
    if (vybrane.length === 0) return
    const p = operacieZostavy(obchod.stav().rozpocet, kod, data.cennik?.sekcie ?? null, vybrane, doplnene, () => globalThis.crypto.randomUUID())
    if (!p) return
    const v = obchod.vykonaj(p.operacie)
    if (!v.ok) {
      setChyba(`Zostavu sa nepodarilo pridať: ${v.chyba}`)
      return
    }
    onPridana({ nazov: zostava.nazov, polozky: p.polozky, pocet })
  }

  // skupiny alternatív v poradí prvej položky; samostatné riadky medzi nimi
  const bloky: ({ druh: 'riadok'; r: RiadokZostavy } | { druh: 'skupina'; kluc: string; nazov: string; riadky: RiadokZostavy[] })[] = []
  for (const r of navrh.riadky) {
    if (r.skupina === null) bloky.push({ druh: 'riadok', r })
    else {
      const b = bloky.find((x) => x.druh === 'skupina' && x.kluc === r.skupina)
      if (b && b.druh === 'skupina') b.riadky.push(r)
      else bloky.push({ druh: 'skupina', kluc: r.skupina, nazov: r.nazovSkupiny ?? r.skupina, riadky: [r] })
    }
  }
  // focus po otvorení: prvé pole chýbajúcej výmery, inak výber prvej položky
  const spolocne = { volby, vysledky, setVolby, navrh, nahlad, pocet, prvy: polaVymer.length === 0 ? (navrh.riadky[0]?.id ?? null) : null }

  return (
    <Dialog
      otvoreny
      nadpis={`Hotová zostava · ${zostava.nazov}`}
      popis={zostava.popis || undefined}
      onZavri={onZavri}
      sirka="siroky"
      rz="panel-zostavy"
      paticka={
        <>
          <div className="min-w-0 flex-1 basis-40" data-rz="suhrn-zostavy">
            <p className="text-[13px] font-medium text-ink-2">{platitelDph ? 'Spolu bez DPH' : 'Spolu'}</p>
            <p className="text-xl font-extrabold leading-7 whitespace-nowrap num">{eur(suhrn?.predaj.zaokruhlene ?? '0')}</p>
            {suhrn && (suhrn.bezCeny > 0 || suhrn.bezMnozstva > 0) && (
              <p className="text-sm font-medium text-warn-ink">
                {[suhrn.bezCeny > 0 ? `${suhrn.bezCeny}${NB}bez ceny` : null, suhrn.bezMnozstva > 0 ? `${suhrn.bezMnozstva}${NB}bez množstva` : null].filter(Boolean).join(' · ')}{' '}
                – do súčtu nevstupujú
              </p>
            )}
          </div>
          <Button data-rz="pridat-zostavu" onClick={pridaj} disabled={vybrane.length === 0} variant="primary" size="md" className="shrink-0">
            {textPridania(vybrane.length)}
          </Button>
          {chyba && (
            <p role="alert" className="w-full text-sm font-medium text-error">
              {chyba}
            </p>
          )}
        </>
      }
    >
      {navrh.vynechane.length > 0 && (
        <div role="note" className="mb-4 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-ink" data-rz="vynechane-zostavy">
          <p className="font-semibold">{plural(navrh.vynechane.length, 'položka sa vynechá', 'položky sa vynechajú', 'položiek sa vynechá')}:</p>
          <ul className="mt-0.5">
            {navrh.vynechane.map((v) => (
              <li key={v.id} className="wrap-anywhere">
                {v.nazov} – {textVynechania(v.dovod)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {polaVymer.length > 0 && (
        <section aria-labelledby={idVymer} className="mb-4 rounded-card border border-line bg-card p-4" data-rz="chybajuce-vymery">
          <h3 id={idVymer} className="text-[15px] font-extrabold">
            Výmery zákazky
          </h3>
          <p className="mt-0.5 text-[13px] text-ink-2">
            Zostava počíta množstvo z výmer, ktoré zákazka ešte nemá. Zadajte ich – pridajú sa do zákazky spolu so zostavou. Inak doplňte množstvá pri
            položkách.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {polaVymer.map((ch, i) => {
              const h = hodnotaVymery(texty[ch.kod])
              return (
                <PoleVymery
                  key={ch.kod}
                  prve={i === 0}
                  nazov={ch.nazov}
                  mj={ch.mj}
                  text={texty[ch.kod] ?? ''}
                  chyba={h === 'chyba' ? 'Zadajte číslo, napr. 72,8.' : null}
                  onZmena={(t) => setTexty((x) => ({ ...x, [ch.kod]: t }))}
                />
              )
            })}
          </div>
          <p className="mt-2 text-[13px] text-ink-2">
            Odvodené výmery a ostatné nastavíte na stránke{' '}
            <Link
              href={TRASY.vymeryZKonfiguratora(kod, { zostava: zostava.id, mj: polaVymer[0]?.mj })}
              data-rz="doplnit-vymery"
              className="font-bold text-accent-ink underline-offset-2 hover:underline"
            >
              Doplniť výmery
            </Link>
            .
          </p>
        </section>
      )}

      {maPocet(navrh) && <PolePoctu pocet={pocet} onPocet={setPocet} veta={textPoctu(navrh)} nazov={zostava.nazov} />}

      {navrh.riadky.length === 0 ? (
        <p className="rounded-card border border-line bg-card px-[18px] py-4 text-ink-2">V zostave nie je nič, čo cenník tohto konfigurátora ponúka.</p>
      ) : (
        <ul className={BOX} aria-label="Položky zostavy">
          {bloky.map((b) =>
            b.druh === 'riadok' ? (
              <RiadokPanela key={b.r.id} r={b.r} {...spolocne} />
            ) : (
              <li key={`s:${b.kluc}`} className="border-t border-line-2 first:border-t-0">
                <SkupinaAlternativ kluc={b.kluc} nazov={b.nazov} riadky={b.riadky} {...spolocne} />
              </li>
            ),
          )}
        </ul>
      )}
    </Dialog>
  )
}

/**
 * Počet zostáv (− / pole / +, klávesy ↑ ↓ + −): celé číslo 1 – 999, platná hodnota sa prejaví hneď (riadky a súčet),
 * neplatnú pole po opustení vráti; Esc v rozpísanom poli vráti hodnotu (inak zavrie panel ako kdekoľvek inde).
 */
function PolePoctu({ pocet, onPocet, veta, nazov }: { pocet: number; onPocet: (n: number) => void; veta: string; nazov: string }) {
  const id = useId()
  const [text, setText] = useState<string | null>(null)
  const zobrazene = text ?? String(pocet)
  const krok = (smer: 1 | -1) => {
    setText(null)
    onPocet(krokPoctu(pocetZTextu(zobrazene) ?? pocet, smer))
  }
  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape' && text !== null && text !== String(pocet)) {
      e.preventDefault()
      setText(null)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      setText(null)
    } else if (e.key === '+' || e.key === 'ArrowUp') {
      e.preventDefault()
      krok(1)
    } else if (e.key === '-' || e.key === 'ArrowDown') {
      e.preventDefault()
      krok(-1)
    }
  }
  const neplatny = text !== null && pocetZTextu(text) === null
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-card px-4 py-3" data-rz="pocet-zostavy">
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="text-[15px] font-extrabold">
          Počet
        </label>
        <div className={cx('flex h-11 items-center rounded-xl bg-card', neplatny ? 'ring-2 ring-inset ring-error' : 'ramik-pola')}>
          {/* pri 1 iba aria-disabled – vypnuté tlačidlo by stratilo focus (klávesnica) */}
          <button type="button" aria-label={`Menej – počet zostáv ${nazov}`} onClick={() => krok(-1)} aria-disabled={(pocet <= 1 && text === null) || undefined} className={TLACIDLO_POCTU}>
            −
          </button>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            value={zobrazene}
            onChange={(e) => {
              const t = e.currentTarget.value
              setText(t)
              const n = pocetZTextu(t)
              if (n !== null) onPocet(n)
            }}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => setText(null)}
            onKeyDown={naKlaves}
            aria-describedby={`${id}-veta`}
            aria-invalid={neplatny || undefined}
            className="h-11 w-14 min-w-0 bg-transparent text-center text-base font-bold num"
          />
          <button type="button" aria-label={`Viac – počet zostáv ${nazov}`} onClick={() => krok(1)} className={TLACIDLO_POCTU}>
            +
          </button>
        </div>
        <span className="text-sm text-ink-2" aria-hidden="true">
          ×
        </span>
      </div>
      <p id={`${id}-veta`} className="min-w-0 flex-1 basis-52 text-[13px] text-ink-2">
        {neplatny ? 'Zadajte celé číslo od 1 do 999. ' : ''}
        {veta}
      </p>
    </div>
  )
}

function PoleVymery({ nazov, mj, text, chyba, prve, onZmena }: { nazov: string; mj: string; text: string; chyba: string | null; prve: boolean; onZmena: (t: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-bold">
        {nazov} ({mjL(mj)})
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        onChange={(e) => onZmena(e.currentTarget.value)}
        placeholder="napr. 72,8"
        {...(prve ? { 'data-autofocus': '' } : {})}
        aria-invalid={chyba ? true : undefined}
        aria-describedby={chyba ? `${id}-c` : undefined}
        className={cx('mt-1 h-11 w-full rounded-xl bg-card px-3 text-base font-bold ramik-pola num', chyba && 'ring-2 ring-inset ring-error')}
      />
      {chyba && (
        <p id={`${id}-c`} className="mt-1 text-sm font-medium text-error">
          {chyba}
        </p>
      )}
    </div>
  )
}

type Spolocne = {
  /** riadok, ktorého výber dostane focus po otvorení panela */
  prvy: string | null
  /** miesto na náhľad obrázka (aspoň jedna položka zostavy má obrázok) */
  nahlad: boolean
  /** počet zostáv (násobok pri riadku) */
  pocet: number
  volby: VolbyZostavy
  vysledky: Readonly<Record<string, VysledokPolozky>>
  setVolby: (f: (v: VolbyZostavy) => VolbyZostavy) => void
  navrh: Parameters<typeof vyberRiadok>[0]
}

/** Alternatívy „vyberte jednu“: prepínače v skupine pod hlavičkou skupiny (ako hlavička tabuľky) + „Žiadnu z nich“. */
function SkupinaAlternativ({ kluc, nazov, riadky, ...s }: Spolocne & { kluc: string; nazov: string; riadky: RiadokZostavy[] }) {
  const id = useId()
  const ziadna = riadky.every((r) => !(s.volby[r.id]?.vybrana ?? r.vybrana))
  return (
    <fieldset data-skupina-zostavy={kluc}>
      <legend className="block w-full border-b border-line bg-hlavicka px-4 py-2.5 stitok-stlpca text-ink-2">Vyberte jednu: {nazov}</legend>
      <ul>
        {riadky.map((r) => (
          <RiadokPanela key={r.id} r={r} skupina={{ meno: id, kluc }} {...s} />
        ))}
        <li className="flex min-h-12 items-center gap-1 border-t border-line-2 px-3">
          <span className="grid size-11 shrink-0 place-items-center">
            <input
              id={`${id}-ziadna`}
              type="radio"
              name={id}
              checked={ziadna}
              onChange={() => s.setVolby((v) => vyberRiadok(s.navrh, v, null, false, kluc))}
              className="size-[18px] accent-accent"
            />
          </span>
          <label htmlFor={`${id}-ziadna`} className="text-[13px] font-semibold text-ink-2">
            Žiadnu z nich
          </label>
        </li>
      </ul>
    </fieldset>
  )
}

/**
 * Riadok panela (tvar riadku tabuľky položiek): zaškrtnutie, náhľad, názov 15 px / 700 a tichý riadok údajov; pod nimi
 * množstvo (pole množstva alebo štítok výmery), predaj / MJ a suma vpravo; tiché riadky zdroja množstva a upozornení.
 * Vybraný riadok má plochu `vybrany`.
 */
function RiadokPanela({ r, skupina, volby, vysledky, setVolby, navrh, prvy, nahlad, pocet }: Spolocne & { r: RiadokZostavy; skupina?: { meno: string; kluc: string } }) {
  const { kod } = useKonfigurator()
  const id = useId()
  const p = r.polozka
  const volba = volby[r.id] ?? { vybrana: r.vybrana }
  const rucne = volba.mnozstvo !== undefined
  const naviazana = !rucne && r.vazba !== null
  const mnozstvo = rucne ? (volba.mnozstvo ?? null) : r.mnozstvo
  const mj = naviazana ? r.mj : p.mj
  const v = vysledky[r.id]
  const zdroj = textZdroja(r.zdroj)
  const upozornenia = r.upozornenia.filter((u) => !(rucne && (u === 'chybaVymera' || u === 'nesuladMj')))
  const nastav = (q: Cislo | null | undefined) => setVolby((x) => zmenMnozstvo(x, r, q))

  return (
    <li
      data-riadok-zostavy={r.id}
      data-vybrany={volba.vybrana || undefined}
      className={cx('border-t border-line-2 px-3 py-2 transition-colors duration-150 first:border-t-0', volba.vybrana && 'bg-vybrany')}
    >
      <div className="flex items-center gap-1">
        {/* cieľ dotyku 44 px okolo zaškrtnutia / prepínača; názov má pole samo (dva štítky – axe label-title-only) */}
        <label htmlFor={id} className="grid size-11 shrink-0 cursor-pointer place-items-center">
          <input
            id={id}
            type={skupina ? 'radio' : 'checkbox'}
            aria-label={p.nazov}
            name={skupina?.meno}
            checked={volba.vybrana}
            onChange={(e) => {
              const zaskrtnute = e.currentTarget.checked
              setVolby((x) => vyberRiadok(navrh, x, r.id, zaskrtnute))
            }}
            aria-describedby={upozornenia.length > 0 ? `${id}-u` : undefined}
            {...(prvy === r.id ? { 'data-autofocus': '' } : {})}
            className={skupina ? 'size-[18px] accent-accent' : undefined}
          />
        </label>
        <div className="flex min-w-0 flex-1 items-center gap-3 py-1">
          {nahlad && <NahladRiadku obrazok={p.obrazok} nazov={p.nazov} />}
          <div className="min-w-0 flex-1">
            <label htmlFor={id} className={cx('block text-[15px] font-bold leading-5 wrap-break-word', !volba.vybrana && 'text-ink-2')}>
              {p.nazov}
            </label>
            <UdajePolozky kod={kod} udaje={p.udaje} className="mt-0.5 text-[13px] leading-[18px] text-ink-2" />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-0.5 sm:pl-[48px]">
        {naviazana ? (
          <span className="inline-flex h-11 max-w-full items-center rounded-xl bg-accent-soft pl-3 text-[13px] text-accent-ink" data-rz="z-vymery-zostavy">
            <span className="min-w-0 truncate font-bold">z výmery {r.zdroj.druh === 'vymera' ? r.zdroj.nazov : r.vazba}</span>
            <span className="ml-2 font-extrabold whitespace-nowrap num">
              {mnozstvo === null ? '—' : fq(mnozstvo, mj)}
              {NB}
              {mjL(mj)}
            </span>
            <button
              type="button"
              onClick={() => nastav(r.mnozstvo)}
              aria-label={`Zadať množstvo ručne – ${p.nazov}`}
              title="Zadať množstvo ručne (bez väzby na výmeru)"
              className="ml-0.5 grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-150 hover:bg-accent-2"
            >
              <Icon name="zavriet" size={14} />
            </button>
          </span>
        ) : (
          <PoleMnozstva
            kluc={`zq:${r.id}`}
            hodnota={fq(mnozstvo, mj)}
            mj={mjL(mj)}
            nazov={p.nazov}
            bezMnozstva={mnozstvo === null && volba.vybrana}
            readOnly={false}
            onKrok={(smer, text) => {
              const z = mnozstvoZPola(text)
              const q = krokMnozstva(z === undefined ? mnozstvo : z, smer)
              if (q === 'bezZmeny') return
              if (q === null) setVolby((x) => vyberRiadok(navrh, x, r.id, false))
              else nastav(q)
            }}
            onPotvrd={(text) => {
              const q = mnozstvoZPola(text)
              if (q === undefined) return
              if (q !== null && d(q).isZero()) setVolby((x) => vyberRiadok(navrh, x, r.id, false))
              else nastav(q)
            }}
          />
        )}
        <span className="ml-auto px-1 text-right">
          <span className="block text-[15px] font-extrabold whitespace-nowrap num">{v?.bezCeny ? <Chip tone="upozornenie">bez ceny</Chip> : eur(v?.predaj ?? null)}</span>
          {v && !v.bezCeny && (
            <span className="block text-xs leading-4 whitespace-nowrap num">
              <strong className="font-bold">{eur(v.predajMj)}</strong> <span className="text-ink-2">/{NB}{mjL(mj)}</span>
            </span>
          )}
        </span>
      </div>
      {(zdroj && !naviazana) || rucne || r.naJednu !== undefined ? (
        <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-2 sm:pl-[48px]">
          {zdroj && !naviazana && !rucne && (
            <span data-rz="vypocet-zostavy">
              {zdroj}
              {r.zdroj.druh === 'vymera' && r.mnozstvo !== null && ' – pri zmene výmery sa neprepočíta'}
            </span>
          )}
          {r.naJednu !== undefined && !rucne && <span data-rz="nasobok-zostavy">{textNasobku(r.naJednu, mj, pocet)}</span>}
          {rucne && <span>Množstvo zadané ručne.</span>}
          {rucne && (
            <button type="button" onClick={() => nastav(undefined)} className={AKCIA}>
              {r.vazba !== null ? 'Naviazať na výmeru' : r.zdroj.druh === 'vymera' ? 'Podľa výmery' : 'Podľa zostavy'}
              <span className="sr-only"> – {p.nazov}</span>
            </button>
          )}
        </p>
      ) : null}
      {upozornenia.length > 0 && (
        <ul id={`${id}-u`} className="mt-0.5 flex flex-col gap-0.5 pb-1 sm:pl-[48px]">
          {upozornenia.map((u) => (
            <li key={u} className={cx('text-[13px]', u === 'uzVPonuke' ? 'text-ink-2' : 'font-semibold text-warn-ink')} data-upozornenie={u}>
              {textUpozornenia(u, r)}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
