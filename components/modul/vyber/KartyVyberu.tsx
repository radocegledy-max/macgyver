'use client'

import Link from 'next/link'
import { useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { GhostRowPolozky } from '@/components/modul/GhostRow'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { KartaPolozky } from '@/components/ui/KartaPolozky'
import { cx } from '@/components/ui/cx'
import { NahladObrazka, VacsiNahlad, ZastupnyNahlad } from '@/components/ui/Obrazok'
import { Stepper } from '@/components/ui/Stepper'
import { jednotkaNovejVymery, jeMjVymery, predajCennika, rovnakaJednotkaVymery } from '@/lib/cennik'
import type { ObrazokPolozky } from '@/lib/cennik/obrazok'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky, Vymera } from '@/lib/kalkulacia'
import { eur, fcislo, fd, fq, mjL, NB } from '@/lib/kalkulacia'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { stitkyRiadku, udajeRiadku, type DruhStitku } from '@/lib/konfigurator/riadok'
import { textInternych } from '@/lib/konfigurator/skladanie'
import type { CielPridania, KartaVyberu } from '@/lib/konfigurator/vyber'
import { TRASY } from '@/lib/moduly'
import { upravPolozku, vratVazbu } from '@/lib/operacie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useObchod } from '@/lib/store/react'
import { ATRIBUT_TLACIDLA_DETAILU, useKonfigurator } from '../KonfiguratorKontext'
import { useDataVyberu } from './DataVyberu'
import { SEL_VYBERU, useAkcieVyberu } from './useAkcieVyberu'

/** Spoločné údaje kariet kroku (z obchodu a enginu). */
export type SpolocneKariet = {
  prirazka: Cislo
  /** výsledky položiek modulu (engine) */
  vysledky: Readonly<Record<string, VysledokPolozky>>
  /** vyhodnotené výmery zákazky (engine) */
  vymery: VyhodnoteneVymery
  zoznamVymer: readonly Vymera[]
  nazovVymery: (kod: string) => string
}

/** Mriežka kariet kroku (predloha `.items`: od 260 px, medzera 14 px). */
export const MRIEZKA_KARIET = 'grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5'

/** MJ výmery, keď ju výmera nemá (ako stránka Výmery). */
const MJ_VYMERY = 'm2'

/** Štítky pod vybranou položkou: iba stavy, ktoré treba vyriešiť (ceny a režimy sú v Podrobnostiach). */
const STITKY_VYBERU: ReadonlySet<DruhStitku> = new Set(['prepisane', 'vratitVazbu', 'mimoSuctu', 'zapocitat', 'doplnitCenu'])

/** Tiché tlačidlo na karte (z výmery, Upraviť). */
const TICHE = 'inline-flex min-h-11 items-center rounded-xl px-2 text-[15px] font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink'

/**
 * Tichý riadok údajov karty (predloha `p.meta`: „RAKO · 600 × 600 mm · svetlo béžová“): hodnoty krátkych údajov
 * položky oddelené „ · “ (bez miestnosti – tá je štítkom vybranej položky); ak žiadne nie sú, začiatok popisu (najviac
 * 2 riadky). Bez údajov prázdne (výšku drží karta).
 */
export function UdajeKarty({ kod, udaje }: { kod: string; udaje: Readonly<Record<string, string>> }) {
  const vsetky = udajeRiadku(kod, udaje)
  // miestnosť patrí položke zákazky – na vybranej karte je štítok „Miestnosť …“, v tichom riadku by bola druhýkrát
  const u = { ...vsetky, kratke: vsetky.kratke.filter((x) => x.pole !== 'miestnost') }
  const text = u.kratke.length > 0 ? u.kratke.map((x) => x.hodnota).join(' · ') : u.popis
  if (!text) return null
  return (
    <span data-udaje="kratke" className="line-clamp-2 min-w-0 wrap-anywhere" title={u.kratke.map((x) => `${x.popis} ${x.hodnota}`).join(' · ') || undefined}>
      {text}
    </span>
  )
}

/**
 * Plocha obrázka na karte (96 px, predloha `.ph`) – tlačidlo, ktoré otvorí väčší náhľad (klik, Enter, medzerník; Esc
 * ho zavrie a focus sa vráti). Plochu majú všetky karty kroku, keď má obrázok aspoň jedna (`maPlochuObrazka`);
 * karta bez obrázka má vtedy tichú zástupnú plochu (`plochaKarty`).
 */
export function PlochaObrazka({ obrazok, nazov }: { obrazok: ObrazokPolozky; nazov: string }) {
  const [otvoreny, setOtvoreny] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Zväčšiť obrázok – ${nazov}`}
        data-rz="zvacsit-obrazok"
        onClick={() => setOtvoreny(true)}
        className="block w-full rounded-[10px]"
      >
        <NahladObrazka obrazok={obrazok} className="h-24 w-full rounded-[10px]" />
      </button>
      {otvoreny && <VacsiNahlad obrazok={obrazok} nazov={nazov} onZavri={() => setOtvoreny(false)} />}
    </>
  )
}

/** Obsah plochy obrázka na karte (`KartaPolozky.obrazok`): bez plochy nič, bez obrázka zástupná plocha. */
export function plochaKarty(nahlad: boolean, obrazok: ObrazokPolozky | null, nazov: string) {
  if (!nahlad) return undefined
  return obrazok ? <PlochaObrazka obrazok={obrazok} nazov={nazov} /> : (true as const)
}

/** Malý náhľad obrázka v riadku (panel zostavy): s obrázkom tlačidlo na väčší náhľad, bez neho tichý štvorec. */
export function NahladKarty({ obrazok, nazov, trieda = 'size-14 rounded-xl' }: { obrazok: ObrazokPolozky | null; nazov: string; trieda?: string }) {
  const [otvoreny, setOtvoreny] = useState(false)
  if (!obrazok) return <ZastupnyNahlad className={cx(trieda, 'bg-card-2')} />
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label={`Zväčšiť obrázok – ${nazov}`} data-rz="zvacsit-obrazok" onClick={() => setOtvoreny(true)} className="shrink-0 rounded-xl">
        <NahladObrazka obrazok={obrazok} className={trieda} />
      </button>
      {otvoreny && <VacsiNahlad obrazok={obrazok} nazov={nazov} onZavri={() => setOtvoreny(false)} />}
    </>
  )
}

/**
 * „z výmery“: výmery zákazky s hodnotou a zhodnou jednotkou (dĺžka m = bm) ako tlačidlá; pod nimi (alebo namiesto
 * nich) odkaz na Výmery zákazky s návratom na túto položku – nová výmera tam dostane jednotku položky.
 */
function ZoznamVymer({ polozka, spolocne, onVyber, id }: { polozka: Polozka; spolocne: SpolocneKariet; onVyber: (kod: string) => void; id: string }) {
  const { kod } = useKonfigurator()
  const moznosti = [...spolocne.zoznamVymer]
    .sort((a, b) => a.poradie - b.poradie)
    .flatMap((v) => {
      const h = spolocne.vymery.vymery[v.kod]?.hodnota ?? null
      const mj = v.mj.trim() || MJ_VYMERY
      return h !== null && (polozka.mj.trim() === '' || rovnakaJednotkaVymery(polozka.mj, mj)) ? [{ kod: v.kod, nazov: v.nazov, hodnota: h, mj }] : []
    })
  const odkaz = (
    <Link
      href={TRASY.vymeryZKonfiguratora(kod, { polozka: polozka.id, mj: jednotkaNovejVymery(polozka.mj) })}
      data-rz="pridat-vymeru"
      className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-2 hover:underline"
    >
      {moznosti.length > 0 ? 'Pridať výmeru' : 'Výmery zákazky'}
    </Link>
  )
  return (
    <div id={id} role="group" aria-label="Výmery zákazky" data-rz="vymery-polozky" className="flex flex-col items-stretch gap-1.5">
      {moznosti.map((m) => (
        <button
          key={m.kod}
          type="button"
          onClick={() => onVyber(m.kod)}
          className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-left text-sm ramik-pola transition-colors duration-150 hover:bg-accent-soft"
        >
          <span className="min-w-0 font-medium wrap-anywhere">{m.nazov}</span>
          <span className="shrink-0 font-semibold num">
            {fcislo(m.hodnota, 2, 2)}
            {NB}
            {mjL(m.mj)}
          </span>
        </button>
      ))}
      <p className="text-sm text-ink-2">
        {moznosti.length === 0 && (spolocne.zoznamVymer.length === 0 ? 'Zákazka zatiaľ nemá výmery. ' : `Zákazka nemá výmeru v ${mjL(polozka.mj)}. `)}
        {odkaz}
      </p>
    </div>
  )
}

export type RiadokVybranejProps = {
  polozka: Polozka
  nazov: string
  spolocne: SpolocneKariet
  /** predaj / MJ z cenníka; ak sa predaj položky líši, riadok ukáže jej cenu („× 130,00 €“) */
  cenaCennika?: Cislo | null
}

/**
 * Vybraná položka na karte (jedna položka zákazky): miestnosť, stepper množstva alebo naviazané množstvo ako čip
 * „z výmery …“ (zrušenie jedným klikom), suma riadku z enginu, tiché „z výmery“ pri m², m, bm a „Upraviť“
 * (Podrobnosti v dialógu); pod tým štítky stavu, ktoré treba vyriešiť, a duchový riadok návrhu AI.
 */
export function RiadokVybranej({ polozka: p, nazov, spolocne, cenaCennika }: RiadokVybranejProps) {
  const obchod = useObchod()
  const { kod, upravy, vykonaj, detail, prepniDetail, skocNaPolozku } = useKonfigurator()
  const akcie = useAkcieVyberu()
  const ref = useRef<HTMLDivElement>(null)
  const idVymer = useId()
  const [vymeryOtvorene, setVymeryOtvorene] = useState(false)
  useEsc(vymeryOtvorene, PRIORITA_ESC.detail, () => {
    flushSync(() => setVymeryOtvorene(false))
    ref.current?.querySelector<HTMLElement>('[data-rz="z-vymery"]')?.focus()
  })
  const v = spolocne.vysledky[p.id]
  if (!v) return null

  const naviazana = p.vazba !== null && v.naviazana
  const miestnost = p.udaje.miestnost?.trim()
  const stitky = stitkyRiadku(p, v, spolocne.nazovVymery, upravy).filter((s) => STITKY_VYBERU.has(s.druh))
  // iná cena ako v cenníku (v zobrazení na centy) – riadok ukáže cenu položky
  const inaCena = cenaCennika !== undefined && v.predajMj !== null && eur(cenaCennika) !== eur(v.predajMj)

  const akciaStitku = (druh: DruhStitku) => {
    const r = obchod.stav().rozpocet
    if (druh === 'vratitVazbu') vykonaj(vratVazbu(r, kod, p.id))
    else if (druh === 'zapocitat') vykonaj(upravPolozku(r, kod, p.id, { zapocitana: true }))
    else if (druh === 'doplnitCenu') skocNaPolozku(p.id, { fokus: true })
  }

  const naviaz = (kodVymery: string | null) => {
    setVymeryOtvorene(false)
    akcie.naviaz(p, kodVymery)
    // naviazané množstvo je čip so zrušením; po zrušení je tu znova stepper
    const ciel = kodVymery === null ? `[data-k="q:${CSS.escape(p.id)}"]` : '[data-rz="zrusit-vazbu"]'
    ref.current?.querySelector<HTMLElement>(ciel)?.focus()
  }

  return (
    <div ref={ref} data-row={p.id} className="flex flex-col gap-1.5 [&+&]:mt-3 [&+&]:border-t [&+&]:border-line [&+&]:pt-3">
      {miestnost && (
        <p>
          <Chip className="max-w-full wrap-anywhere">Miestnosť {miestnost}</Chip>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
        {naviazana ? (
          <span data-rz="vazba-karty" className="inline-flex min-h-11 min-w-0 max-w-full items-center rounded-xl bg-accent-soft pl-3 text-sm text-accent-ink">
            <span className="min-w-0 py-1.5 font-medium leading-5 wrap-break-word">z výmery {spolocne.nazovVymery(p.vazba as string)}</span>
            <span className="ml-2 shrink-0 font-semibold whitespace-nowrap num">
              {fq(v.mnozstvo, p.mj) || '—'}
              {NB}
              {mjL(p.mj)}
            </span>
            {upravy ? (
              <button
                type="button"
                data-rz="zrusit-vazbu"
                onClick={() => naviaz(null)}
                aria-label={`Zrušiť väzbu na výmeru – ${nazov}`}
                className="ml-0.5 grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-150 hover:bg-accent-2"
              >
                <Icon name="zavriet" size={14} />
              </button>
            ) : (
              <span className="w-3" />
            )}
          </span>
        ) : (
          <Stepper
            kluc={`q:${p.id}`}
            hodnota={fq(v.mnozstvo, p.mj)}
            mj={mjL(p.mj)}
            nazov={nazov}
            bezMnozstva={v.bezMnozstva}
            readOnly={!upravy}
            onKrok={(smer, text) => akcie.krok(p, smer, text, v.mnozstvo)}
            onPotvrd={(text) => akcie.zapisMnozstvo(p, text)}
          />
        )}
        <span className="ml-auto text-right">
          {/* bez ceny: štítok je už pri cene karty a „Doplniť cenu“ pod ňou – suma riadku iba tichá pomlčka */}
          <span className={cx('block font-bold whitespace-nowrap num', (v.mimoSuctu || v.bezCeny) && 'text-ink-3')}>{v.bezCeny ? '—' : eur(v.predaj)}</span>
          {inaCena && (
            <span className="block text-xs leading-4 text-ink-2 whitespace-nowrap num">
              × {eur(v.predajMj)}
            </span>
          )}
        </span>
      </div>
      <div className="-mx-2 flex flex-wrap items-center gap-x-1">
        {upravy && !naviazana && jeMjVymery(p.mj) && (
          <button
            type="button"
            data-rz="z-vymery"
            aria-expanded={vymeryOtvorene}
            aria-controls={vymeryOtvorene ? idVymer : undefined}
            onClick={() => {
              const otvorit = !vymeryOtvorene
              flushSync(() => setVymeryOtvorene(otvorit))
              // focus na prvú výmeru (alebo odkaz na Výmery)
              if (otvorit) document.getElementById(idVymer)?.querySelector<HTMLElement>('button, a')?.focus()
            }}
            className={TICHE}
          >
            z výmery<span className="sr-only"> – {nazov}</span>
          </button>
        )}
        <button
          type="button"
          data-rz="upravit"
          {...{ [ATRIBUT_TLACIDLA_DETAILU]: '' }}
          aria-haspopup="dialog"
          aria-expanded={detail === p.id}
          onClick={() => prepniDetail(p.id)}
          className={cx(TICHE, 'ml-auto')}
        >
          {upravy ? 'Upraviť' : 'Podrobnosti'}
          <span className="sr-only"> – {nazov}</span>
        </button>
      </div>
      {vymeryOtvorene && <ZoznamVymer id={idVymer} polozka={p} spolocne={spolocne} onVyber={(k) => naviaz(k)} />}
      {stitky.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5">
          {stitky.map((s) =>
            s.tlacidlo ? (
              <button key={s.druh} type="button" onClick={() => akciaStitku(s.druh)} className={s.trieda}>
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
      <GhostRowPolozky polozkaId={p.id} mj={mjL(p.mj)} />
    </div>
  )
}

/** Interný riadok vybranej položky z výsledku enginu (režim ceny položky zákazky). */
function interneVybranej(p: Polozka, v: VysledokPolozky | undefined): string {
  return textInternych({
    rezim: v?.bezCeny && p.nakupMj === null ? 'bezCeny' : p.rezim,
    nakupMj: v?.nakupMj ?? null,
    prirazka: v?.pouzitaPrirazka ?? null,
    rabat: p.rabat,
    dodavatel: p.dodavatel,
  })
}

export type KartaCennikaProps = {
  karta: KartaVyberu
  /** kam pridať (krok karty) */
  ciel: CielPridania
  spolocne: SpolocneKariet
  /** úroveň nadpisu karty (vo výsledkoch hľadania pod nadpisom sekcie 4) */
  uroven?: 3 | 4
  /** plocha obrázka (aspoň jedna karta zobrazeného zoznamu má obrázok – `maPlochuObrazka`) */
  nahlad?: boolean
  /** interné údaje (nákup, prirážka / rabat, dodávateľ) tichým riadkom pod cenou */
  interne?: boolean
}

/**
 * Karta položky cenníka (predloha `.item`): obrázok alebo zástupná plocha, názov, tichý riadok údajov, predaj / MJ,
 * **Pridať**. Vybraná (modrý rámik): jej položky v zákazke – stepper, suma riadku, „Upraviť“. Pri starej cene tichý
 * štítok „cena z …“, bez ceny štítok „bez ceny“.
 */
export function KartaCennika({ karta, ciel, spolocne, uroven = 3, nahlad = false, interne = false }: KartaCennikaProps) {
  const { kod, upravy } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const p = karta.polozka
  const predaj = predajCennika(p.cena, spolocne.prirazka)
  const vybrana = karta.instancie.length > 0
  const prva = karta.instancie[0]
  const stara = p.staraCena && p.cenaPlatiOd && data.cennik?.staraCena ? { od: p.cenaPlatiOd, mesiacov: data.cennik.staraCena.mesiacov } : null
  // interný riadok: z vybranej položky (jej režim a cena), inak z cenníka; pri položke bez ceny iba dodávateľ
  const interny = !interne
    ? undefined
    : prva
      ? interneVybranej(prva, spolocne.vysledky[prva.id])
      : predaj.rezim === 'bezCeny'
        ? p.dodavatel?.nazov
        : textInternych({ rezim: predaj.rezim, nakupMj: predaj.nakupMj, prirazka: predaj.prirazka, rabat: p.cena?.rabat ?? null, dodavatel: p.dodavatel?.nazov })
  return (
    <KartaPolozky
      as="li"
      data-karta={p.id}
      vybrana={vybrana}
      obrazok={plochaKarty(nahlad, p.obrazok, p.nazov)}
      nazov={<span className="wrap-break-word">{p.nazov}</span>}
      nadpisUroven={uroven}
      udaje={<UdajeKarty kod={kod} udaje={p.udaje} />}
      stitky={
        stara ? (
          <Chip data-rz="stara-cena" title={`Cena je staršia než ${stara.mesiacov} mesiacov – overte ju u dodávateľa.`}>
            <span className="sr-only">Stará cena – </span>cena z {fd(stara.od)}
          </Chip>
        ) : undefined
      }
      cena={predaj.predajMj === null ? <Chip tone="missing">bez ceny</Chip> : eur(predaj.predajMj)}
      jednotka={predaj.predajMj === null ? undefined : mjL(p.mj)}
      podCenou={interny ? <span data-rz="interne-karty">{interny}</span> : undefined}
    >
      {vybrana ? (
        karta.instancie.map((i) => <RiadokVybranej key={i.id} polozka={i} nazov={i.predmet || p.nazov} spolocne={spolocne} cenaCennika={predaj.predajMj} />)
      ) : upravy ? (
        <Button variant="secondary" size="md" data-rz="pridat" onClick={() => akcie.pridajZCennika(ciel, p)} className="w-full">
          Pridať<span className="sr-only"> {p.nazov}</span>
        </Button>
      ) : null}
    </KartaPolozky>
  )
}

/**
 * Položka zákazky, ktorá nie je kartou cenníka tohto kroku (import, AI, ručne pridaná, z inej sekcie cenníka
 * alebo archivovaná v cenníku): medzi kartami ako vybraná, mimo cenníka s tichým štítkom (uložiť ju do cenníka sa
 * dá v Podrobnostiach).
 */
export function KartaMimo({
  polozka: p,
  mimoCennika,
  cennik,
  spolocne,
  nahlad = false,
  interne = false,
}: {
  polozka: Polozka
  mimoCennika: boolean
  cennik: PolozkaKonfiguratora | null
  spolocne: SpolocneKariet
  nahlad?: boolean
  interne?: boolean
}) {
  const { kod, upravy } = useKonfigurator()
  const v = spolocne.vysledky[p.id]
  const nazov = p.predmet || 'Nová položka'
  const archivovana = !mimoCennika && cennik === null && p.katalogPolozkaId !== null
  return (
    <KartaPolozky
      as="li"
      data-karta-mimo={p.id}
      vybrana
      obrazok={plochaKarty(nahlad, cennik?.obrazok ?? null, nazov)}
      nazov={<span className={cx('wrap-break-word', !p.predmet && 'text-ink-2')}>{nazov}</span>}
      udaje={<UdajeKarty kod={kod} udaje={cennik?.udaje ?? p.udaje} />}
      stitky={
        (mimoCennika || archivovana) && upravy ? (
          <Chip
            data-rz={archivovana ? 'archivovana-v-cenniku' : 'mimo-cennika'}
            title={archivovana ? 'V cenníku tohto konfigurátora nie je (archivovaná alebo z iného) – cena ostáva zo zákazky.' : undefined}
          >
            mimo cenníka
          </Chip>
        ) : undefined
      }
      cena={v?.predajMj == null ? <Chip tone="missing">bez ceny</Chip> : eur(v.predajMj)}
      jednotka={v?.predajMj == null ? undefined : mjL(p.mj)}
      podCenou={interne ? <span data-rz="interne-karty">{interneVybranej(p, v)}</span> : undefined}
    >
      <RiadokVybranej polozka={p} nazov={nazov} spolocne={spolocne} />
    </KartaPolozky>
  )
}

export { SEL_VYBERU }
