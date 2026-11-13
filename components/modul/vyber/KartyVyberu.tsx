'use client'

import Link from 'next/link'
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { GhostRowPolozky } from '@/components/modul/GhostRow'
import { buttonClass } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { cx } from '@/components/ui/cx'
import { NahladObrazka, VacsiNahlad, ZastupnyNahlad } from '@/components/ui/Obrazok'
import { useRoll } from '@/lib/anim/useRoll'
import { jednotkaNovejVymery, jeMjVymery, najdiVCenniku, predajCennika, rovnakaJednotkaVymery } from '@/lib/cennik'
import type { ObrazokPolozky } from '@/lib/cennik/obrazok'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky, Vymera } from '@/lib/kalkulacia'
import { eur, fcislo, fd, fq, mjL, NB } from '@/lib/kalkulacia'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { stitkyRiadku, udajeRiadku, type DruhStitku } from '@/lib/konfigurator/riadok'
import type { CielPridania, KartaVyberu } from '@/lib/konfigurator/vyber'
import { TRASY } from '@/lib/moduly'
import { trasaSpravy } from '@/lib/pohlady/sprava'
import { upravPolozku, vratVazbu } from '@/lib/operacie'
import { ulozDoCennika } from '@/lib/sprava/akcie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useObchod } from '@/lib/store/react'
import { ItemDetail } from '../ItemDetail'
import { ATRIBUT_TLACIDLA_DETAILU, useKonfigurator } from '../KonfiguratorKontext'
import { oznamCitacke } from '../oznamenie'
import { useDataVyberu } from './DataVyberu'
import { Stepper } from './Stepper'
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

/** MJ výmery, keď ju výmera nemá (ako stránka Výmery). */
const MJ_VYMERY = 'm2'

/** Štítky pod vybranou položkou: iba stavy, ktoré treba vyriešiť (ceny a režimy sú v Podrobnostiach). */
const STITKY_VYBERU: ReadonlySet<DruhStitku> = new Set(['prepisane', 'vratitVazbu', 'mimoSuctu', 'zapocitat', 'doplnitCenu'])

/** Akcia v tvare odkazu farbou skupiny (Pridať ďalšiu, Podrobnosti, z výmery). */
const AKCIA = 'inline-flex h-11 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-(--g-ink) hover:bg-card-2'

/** Údaje položky pod názvom – krátke polia v jednom tichom riadku, popis zvlášť (ako riadok Tabuľky, R54). */
export function UdajePolozky({ kod, udaje }: { kod: string; udaje: Readonly<Record<string, string>> }) {
  const u = udajeRiadku(kod, udaje)
  return (
    <>
      {u.kratke.length > 0 && (
        <p data-udaje="kratke" className="mt-0.5 text-[13px] leading-5 text-ink-2 wrap-anywhere">
          {u.kratke.map((x, i) => (
            <Fragment key={x.pole}>
              {i > 0 && <span className="text-ink-3"> · </span>}
              <span className="text-ink-3">{x.popis}</span> {x.hodnota}
            </Fragment>
          ))}
        </p>
      )}
      {u.popis !== null && <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-ink-2 wrap-anywhere">{u.popis}</p>}
    </>
  )
}

/**
 * Predaj / MJ výrazne, pod ním nákup a dodávateľ (interné, menším písmom). Ceny za MJ ako bežné sumy na 2 desatinné
 * miesta (`eur`); presné hodnoty na 4 miesta sú v Podrobnostiach a v Tabuľke, súčty riadkov počíta engine z presných.
 */
function Cena({
  predajMj,
  nakupMj,
  mj,
  dodavatel,
  staraCena = null,
}: {
  predajMj: Cislo | null
  nakupMj: Cislo | null
  mj: string
  dodavatel: string
  /** cena platí dlhšie, než je nastavené (Správa → Ceny a prirážky): od kedy a prah v mesiacoch */
  staraCena?: { od: string; mesiacov: number } | null
}) {
  const interne = [nakupMj === null ? null : `nákup ${eur(nakupMj)}`, dodavatel || null].filter(Boolean).join(' · ')
  return (
    <div className="ml-auto min-w-0 text-right">
      {predajMj === null ? (
        <p className="flex h-6 justify-end">
          <Chip tone="missing">bez ceny</Chip>
        </p>
      ) : (
        <p className="font-display text-[17px] font-bold leading-6 whitespace-nowrap num">
          {eur(predajMj)}
          <span className="font-sans text-[13px] font-medium text-ink-2"> / {mjL(mj)}</span>
        </p>
      )}
      {interne && <p className="text-xs leading-5 text-ink-3 wrap-anywhere num">{interne}</p>}
      {staraCena && (
        <p className="mt-0.5 flex justify-end">
          <Chip tone="neutral" data-rz="stara-cena" title={`Cena je staršia než ${staraCena.mesiacov} mesiacov – overte ju u dodávateľa.`}>
            <span className="sr-only">Stará cena – </span>cena z {fd(staraCena.od)}
          </Chip>
        </p>
      )}
    </div>
  )
}

/**
 * „⋯“ pri karte z cenníka (Admin): ponuka so skratkou „Upraviť v cenníku“ (otvorí panel položky v Správe → Cenník).
 * Rozpočtár ju nevidí. Esc a klik mimo zavrú, focus sa vráti na tlačidlo.
 */
function ViacKarty({ polozkaId, nazov }: { polozkaId: string; nazov: string }) {
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  const koren = useRef<HTMLDivElement>(null)
  const tlacidlo = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!otvorene) return
    const klik = (e: MouseEvent) => {
      if (!koren.current?.contains(e.target as Node)) setOtvorene(false)
    }
    document.addEventListener('mousedown', klik)
    return () => document.removeEventListener('mousedown', klik)
  }, [otvorene])
  useEsc(otvorene, PRIORITA_ESC.detail, () => {
    setOtvorene(false)
    tlacidlo.current?.focus()
  })
  return (
    <div ref={koren} className="relative shrink-0" data-rz="viac-karty">
      <button
        ref={tlacidlo}
        type="button"
        aria-expanded={otvorene}
        aria-controls={otvorene ? `${id}-p` : undefined}
        aria-label={`Ďalšie akcie – ${nazov}`}
        onClick={() => setOtvorene((o) => !o)}
        className="grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card"
      >
        <Icon name="viac" size={18} />
      </button>
      {otvorene && (
        <div id={`${id}-p`} className="absolute right-0 top-full z-20 mt-1 w-56 rounded-2xl bg-card p-2 elev-pop">
          <Link
            href={`${trasaSpravy('cennik')}?polozka=${encodeURIComponent(polozkaId)}`}
            data-rz="upravit-v-cenniku"
            className="flex min-h-11 w-full items-center rounded-xl px-2 text-left text-sm font-medium hover:bg-card-2"
          >
            Upraviť v cenníku
          </Link>
          <p className="px-2 pb-1 text-xs text-ink-2">Názov, údaje, cena a história – v Správe.</p>
        </div>
      )}
    </div>
  )
}

function Suma({ hodnota, mimoSuctu }: { hodnota: Cislo | null; mimoSuctu: boolean }) {
  const ref = useRoll<HTMLSpanElement>(hodnota, eur)
  return (
    <span ref={ref} className={cx('font-display text-base font-bold whitespace-nowrap num', mimoSuctu && 'text-ink-3')}>
      {eur(hodnota)}
    </span>
  )
}

/** Rozmer náhľadu na karte: 56 px pod 768 px (karta bez pretečenia pri 390 px), inak 80 px; cieľ dotyku ≥ 44 px. */
const NAHLAD_KARTY = 'size-14 rounded-xl @tab:size-20'

/**
 * Náhľad obrázka na karte (ak ho má aspoň jedna karta zobrazeného zoznamu): s obrázkom tlačidlo, ktoré otvorí väčší
 * náhľad (klik, Enter, medzerník), bez obrázka tichý zástupný štvorec, aby sa karty kroku zarovnali. To isté pravidlo
 * a ten istý prvok majú riadky panela zostavy (`trieda` = menší rozmer).
 */
export function NahladKarty({ obrazok, nazov, trieda = NAHLAD_KARTY }: { obrazok: ObrazokPolozky | null; nazov: string; trieda?: string }) {
  const [otvoreny, setOtvoreny] = useState(false)
  if (!obrazok) return <ZastupnyNahlad className={trieda} />
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Zväčšiť obrázok – ${nazov}`}
        data-rz="zvacsit-obrazok"
        onClick={() => setOtvoreny(true)}
        className="shrink-0 rounded-xl"
      >
        <NahladObrazka obrazok={obrazok} className={trieda} />
      </button>
      {otvoreny && <VacsiNahlad obrazok={obrazok} nazov={nazov} onZavri={() => setOtvoreny(false)} />}
    </>
  )
}

/**
 * Hlavička karty: názov a údaje; s náhľadom (`nahlad`) obrázok alebo zástupný štvorec vľavo. Bez náhľadu presne
 * doterajšie rozloženie (karty kroku bez obrázkov sa nemenia).
 */
function TextKarty({ nahlad, obrazok, nazov, children }: { nahlad: boolean; obrazok: ObrazokPolozky | null; nazov: string; children: ReactNode }) {
  if (!nahlad) return <div className="min-w-0 flex-1 basis-52">{children}</div>
  return (
    <div className="flex min-w-0 flex-1 basis-64 items-start gap-3 @tab:gap-4">
      <NahladKarty obrazok={obrazok} nazov={nazov} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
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
      className="font-semibold text-ink underline underline-offset-2"
    >
      {moznosti.length > 0 ? 'Pridať výmeru' : 'Výmery zákazky'}
    </Link>
  )
  return (
    <div id={id} role="group" aria-label="Výmery zákazky" data-rz="vymery-polozky" className="mt-2 flex flex-wrap items-center gap-2">
      {moznosti.length > 0 ? (
        moznosti.map((m) => (
          <button
            key={m.kod}
            type="button"
            onClick={() => onVyber(m.kod)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-(--g-soft) px-3 text-sm text-(--g-ink)"
          >
            <span className="font-medium">{m.nazov}</span>
            <span className="font-semibold num">
              {fcislo(m.hodnota, 2, 2)}
              {NB}
              {mjL(m.mj)}
            </span>
          </button>
        ))
      ) : (
        <p className="text-[13px] text-ink-2">
          {spolocne.zoznamVymer.length === 0 ? 'Zákazka zatiaľ nemá výmery.' : `Zákazka nemá výmeru v ${mjL(polozka.mj)}.`} {odkaz}
        </p>
      )}
      {moznosti.length > 0 && <span className="px-1 text-[13px]">{odkaz}</span>}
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
 * Vybraná položka (jedna položka zákazky): stepper množstva alebo naviazané množstvo ako čip (zrušenie jedným
 * klikom), „z výmery“ pri m², m, bm, suma riadku naživo, Podrobnosti (detail riadku – ten istý komponent ako
 * v Tabuľke) a Odobrať. Pod ním štítky stavu, duchový riadok návrhu AI a detail.
 */
export function RiadokVybranej({ polozka: p, nazov, spolocne, cenaCennika }: RiadokVybranejProps) {
  const obchod = useObchod()
  const { kod, upravy, vykonaj, detail, prepniDetail, animujRozbalenie, skocNaPolozku } = useKonfigurator()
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

  const otvoreny = detail === p.id
  const naviazana = p.vazba !== null && v.naviazana
  const miestnost = p.udaje.miestnost?.trim()
  const stitky = stitkyRiadku(p, v, spolocne.nazovVymery, upravy).filter((s) => STITKY_VYBERU.has(s.druh))
  // iná cena ako v cenníku (v zobrazení na centy) – riadok ukáže cenu položky
  const inaCena = cenaCennika !== undefined && v.predajMj !== null && eur(cenaCennika) !== eur(v.predajMj)

  const prepni = () => {
    let otvorit = false
    flushSync(() => {
      otvorit = prepniDetail(p.id)
    })
    const el = ref.current?.querySelector('[data-detail]')
    if (otvorit && el) animujRozbalenie(el)
  }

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
    <div ref={ref} data-row={p.id} className="mt-2 rounded-xl bg-card p-1.5 @tab:pl-2.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {miestnost && (
          <Chip tone="neutral" className="max-w-full wrap-anywhere">
            Miestnosť {miestnost}
          </Chip>
        )}
        {naviazana ? (
          <span className="inline-flex h-11 max-w-full items-center rounded-xl bg-(--g-soft) pl-3 text-sm text-(--g-ink)">
            <span className="min-w-0 truncate font-medium">↔ {spolocne.nazovVymery(p.vazba as string)}</span>
            <span className="ml-2 font-semibold whitespace-nowrap num">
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
                className="ml-1 grid size-11 shrink-0 place-items-center rounded-xl hover:bg-card"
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
        {upravy && !naviazana && jeMjVymery(p.mj) && (
          <button
            type="button"
            data-rz="z-vymery"
            aria-expanded={vymeryOtvorene}
            aria-controls={vymeryOtvorene ? idVymer : undefined}
            onClick={() => {
              const otvorit = !vymeryOtvorene
              flushSync(() => setVymeryOtvorene(otvorit))
              // focus na prvú výmeru (alebo odkaz na Výmery) – klávesnica nemusí prejsť cez Podrobnosti a Odobrať
              if (otvorit) document.getElementById(idVymer)?.querySelector<HTMLElement>('button, a')?.focus()
            }}
            className={AKCIA}
          >
            z výmery
          </button>
        )}
        <span className="ml-auto flex items-center gap-x-1">
          <span className="px-1 text-right">
            <Suma hodnota={v.bezCeny ? null : v.predaj} mimoSuctu={v.mimoSuctu} />
            {inaCena && (
              <span className="block text-xs leading-4 text-ink-2 whitespace-nowrap num">
                × {eur(v.predajMj)}
              </span>
            )}
          </span>
          <button
            type="button"
            {...{ [ATRIBUT_TLACIDLA_DETAILU]: '' }}
            aria-expanded={otvoreny}
            onClick={prepni}
            className="inline-flex h-11 items-center gap-1 rounded-xl px-2 text-[13px] font-semibold text-ink-2 hover:bg-card-2"
          >
            Podrobnosti<span className="sr-only"> – {nazov}</span>
            <Icon name="chevron" size={14} className={otvoreny ? '-rotate-90' : 'rotate-90'} />
          </button>
          {upravy && (
            <button
              type="button"
              onClick={() => akcie.odober(p)}
              className="inline-flex h-11 items-center rounded-xl px-2 text-[13px] font-semibold text-ink-2 hover:bg-card-2"
            >
              Odobrať<span className="sr-only"> {nazov}</span>
            </button>
          )}
        </span>
      </div>
      {vymeryOtvorene && <ZoznamVymer id={idVymer} polozka={p} spolocne={spolocne} onVyber={(k) => naviaz(k)} />}
      {stitky.length > 0 && (
        <p className="mt-1 flex flex-wrap items-center gap-1.5">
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
      {otvoreny && (
        <ItemDetail
          polozka={p}
          vysledok={v}
          prirazkaModulu={spolocne.prirazka}
          vymery={spolocne.vymery}
          nazovVymery={spolocne.nazovVymery}
          poOdstraneni={() => akcie.fokusPoOdobrati(p)}
          rozlozenie="karta"
        />
      )}
    </div>
  )
}

export type KartaCennikaProps = {
  karta: KartaVyberu
  /** kam pridať (krok karty) */
  ciel: CielPridania
  spolocne: SpolocneKariet
  /** úroveň nadpisu karty (vo výsledkoch hľadania pod nadpisom sekcie 4) */
  uroven?: 3 | 4
  /** miesto na náhľad obrázka (aspoň jedna karta zobrazeného zoznamu má obrázok) */
  nahlad?: boolean
}

/**
 * Položka cenníka ako riadok-karta: názov, tichý riadok údajov, predaj / MJ (nákup a dodávateľ menšie – interné).
 * Nevybraná: „Pridať“. Vybraná (farba skupiny): jej položky v zákazke (stepper, suma, Podrobnosti, Odobrať)
 * a „Pridať ďalšiu“ (tá istá položka napr. do inej miestnosti).
 */
export function KartaCennika({ karta, ciel, spolocne, uroven = 3, nahlad = false }: KartaCennikaProps) {
  const Nadpis = uroven === 4 ? 'h4' : 'h3'
  const { kod, upravy } = useKonfigurator()
  const data = useDataVyberu()
  const akcie = useAkcieVyberu()
  const p = karta.polozka
  const predaj = predajCennika(p.cena, spolocne.prirazka)
  const vybrana = karta.instancie.length > 0
  const posledna = karta.instancie.at(-1)
  return (
    <li data-karta={p.id} className={cx('rounded-2xl p-3 @tab:p-4', vybrana ? 'bg-(--g-soft)' : 'bg-card-2')}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <TextKarty nahlad={nahlad} obrazok={p.obrazok} nazov={p.nazov}>
          <Nadpis className="text-[15px] font-semibold leading-6 wrap-break-word">{p.nazov}</Nadpis>
          <UdajePolozky kod={kod} udaje={p.udaje} />
        </TextKarty>
        <Cena
          predajMj={predaj.predajMj}
          nakupMj={predaj.nakupMj}
          mj={p.mj}
          dodavatel={p.dodavatel?.nazov ?? ''}
          staraCena={p.staraCena && p.cenaPlatiOd && data.cennik?.staraCena ? { od: p.cenaPlatiOd, mesiacov: data.cennik.staraCena.mesiacov } : null}
        />
        {upravy && !vybrana && (
          <button
            type="button"
            data-rz="pridat"
            onClick={() => akcie.pridajZCennika(ciel, p)}
            className={buttonClass({ variant: 'primary', size: 'sm', className: 'shrink-0' })}
          >
            <Icon name="plus" size={14} />
            Pridať<span className="sr-only"> {p.nazov}</span>
          </button>
        )}
        {data.spravaCennika && <ViacKarty polozkaId={p.id} nazov={p.nazov} />}
      </div>
      {karta.instancie.map((i) => (
        <RiadokVybranej key={i.id} polozka={i} nazov={i.predmet || p.nazov} spolocne={spolocne} cenaCennika={predaj.predajMj} />
      ))}
      {upravy && vybrana && (
        <button type="button" onClick={() => akcie.pridajZCennika(ciel, p, posledna?.id)} className={cx(AKCIA, 'mt-1 -mb-1')}>
          <Icon name="plus" size={14} />
          Pridať ďalšiu<span className="sr-only"> {p.nazov}</span>
        </button>
      )}
    </li>
  )
}

/** „Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“ pri položke mimo cenníka (server založí položku alebo cenu). */
function UlozitDoCennika({ polozka, maCenu }: { polozka: Polozka; maCenu: boolean }) {
  const obchod = useObchod()
  const { kod, vykonaj, korenRef } = useKonfigurator()
  const data = useDataVyberu()
  const [stav, setStav] = useState<{ druh: 'nic' | 'uklada' } | { druh: 'chyba'; text: string }>({ druh: 'nic' })
  const existujuca = najdiVCenniku(polozka, [...data.cennikPodlaId.values()])
  if (!data.ulozitDoCennika || data.bezPravaCennika || data.cennik === null) return null
  if (existujuca && !maCenu) return null

  const uloz = async () => {
    setStav({ druh: 'uklada' })
    // server číta položku z databázy – najprv musí byť uložená
    await obchod.cakajNaUlozenie()
    const v = await ulozDoCennika({
      verziaId: data.verziaId,
      modulKod: kod,
      polozkaId: polozka.id,
      ciel: existujuca ? { druh: 'existujuca', katalogPolozkaId: existujuca.id } : { druh: 'nova', katalogPolozkaId: globalThis.crypto.randomUUID() },
    })
    if (!v.ok) {
      if (v.dovod === 'pristup') data.nastavBezPravaCennika()
      setStav({ druh: 'chyba', text: v.sprava })
      oznamCitacke(korenRef.current, v.sprava)
      return
    }
    setStav({ druh: 'nic' })
    vykonaj(v.operacie)
    oznamCitacke(korenRef.current, existujuca ? 'Cena je uložená v cenníku.' : 'Položka je uložená v cenníku.')
  }

  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <button type="button" disabled={stav.druh === 'uklada'} onClick={() => void uloz()} className={cx(AKCIA, 'disabled:opacity-50')}>
        {stav.druh === 'uklada' ? 'Ukladá sa…' : existujuca ? 'Aktualizovať cenník touto cenou' : 'Uložiť do cenníka'}
      </button>
      {stav.druh === 'chyba' && <span className="text-[13px] font-medium text-error">{stav.text}</span>}
    </span>
  )
}

/**
 * Položka zákazky, ktorá nie je kartou cenníka tohto kroku (import, AI, ručne pridaná, alebo z inej sekcie cenníka):
 * hore v sekcii ako vybraná; mimo cenníka s tichým označením a „Uložiť do cenníka“.
 */
export function KartaMimo({
  polozka: p,
  mimoCennika,
  cennik,
  spolocne,
  nahlad = false,
}: {
  polozka: Polozka
  mimoCennika: boolean
  cennik: PolozkaKonfiguratora | null
  spolocne: SpolocneKariet
  /** miesto na náhľad obrázka (ako `KartaCennika`) */
  nahlad?: boolean
}) {
  const { kod, upravy } = useKonfigurator()
  const v = spolocne.vysledky[p.id]
  const nazov = p.predmet || 'Nová položka'
  return (
    <li data-karta-mimo={p.id} className="rounded-2xl bg-(--g-soft) p-3 @tab:p-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <TextKarty nahlad={nahlad} obrazok={cennik?.obrazok ?? null} nazov={nazov}>
          <h3 className={cx('text-[15px] font-semibold leading-6 wrap-break-word', !p.predmet && 'text-ink-2')}>{nazov}</h3>
          <UdajePolozky kod={kod} udaje={cennik?.udaje ?? p.udaje} />
          {mimoCennika && upravy && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2">
              <span className="text-xs font-medium text-ink-3">mimo cenníka</span>
              <UlozitDoCennika polozka={p} maCenu={v ? !v.bezCeny : false} />
            </p>
          )}
          {/* odkaz na položku cenníka, ktorú tento konfigurátor neponúka (archivovaná alebo z iného konfigurátora) – zákazka
              ju má ďalej so svojou cenou */}
          {!mimoCennika && cennik === null && p.katalogPolozkaId !== null && (
            <p className="mt-1 text-xs font-medium text-ink-3" data-rz="archivovana-v-cenniku">
              v cenníku tohto konfigurátora nie je (archivovaná alebo z iného) – cena ostáva zo zákazky
            </p>
          )}
        </TextKarty>
        <Cena predajMj={v?.predajMj ?? null} nakupMj={v?.nakupMj ?? null} mj={p.mj} dodavatel={p.dodavatel} />
      </div>
      <RiadokVybranej polozka={p} nazov={nazov} spolocne={spolocne} />
    </li>
  )
}

export { SEL_VYBERU }
