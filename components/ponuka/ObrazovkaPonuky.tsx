'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode, type Ref } from 'react'
import { StavUkladania } from '@/components/modul/StavUkladania'
import { useSkokVModule } from '@/components/modul/useSkokVModule'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button, buttonClass } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { UpravaZakazky } from '@/components/zakazky/UpravaZakazky'
import { VydanePonuky } from '@/components/zakazky/VydanePonuky'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { odosliVerziu, vytvorNovuVerziu } from '@/lib/data/verzie'
import { eur } from '@/lib/kalkulacia/format'
import type { PonukaPreKlienta } from '@/lib/klient/typy'
import { textDatumu } from '@/lib/klient/zobrazenie'
import { poziadajModul } from '@/lib/konfigurator/skoky'
import { cisloNaDveMiesta, TRASY } from '@/lib/moduly'
import { trasaSpravy } from '@/lib/pohlady/sprava'
import type { PolozkaPalety } from '@/lib/paleta'
import type { VydanaPonuka } from '@/lib/pohlady/evidencia'
import { nahladPonuky } from '@/lib/pohlady/nahlad-ponuky'
import { ADRESA_XLSX, adresaPdf, obsahPonuky, textPoctuVPonuke, zmenaVPonuke, type Brzda, type RiadokObsahu } from '@/lib/pohlady/ponuka'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { formatujCas } from '@/lib/store/texty'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { NahladPonuky } from './NahladPonuky'

/** Hlavička ponuky na obrazovke (bez loga a údajov firmy – tie sú v náhľade a v PDF). */
export type HlavickaObrazovky = {
  zakazka: string
  klient: string
  adresa: string
  cisloPonuky: string
  /** „YYYY-MM-DD“ */
  datum: string
  platnostDo: string
  platnostDni: number
}

export type VerziaPonuky = {
  id: string
  cislo: number
  uzamknuta: boolean
  /** ISO 8601; null = neodoslaná */
  uzamknutaKedy: string | null
  /** najnovšia verzia zákazky (iba tá sa dá odoslať) */
  posledna: boolean
}

/**
 * Texty ponuky (úvod, záver) z Nastavení (Správa · Firma a ponuka) – stránka ich dodá z podkladov ponuky
 * (`nacitajPodkladyPonuky().texty`); prázdne texty obrazovka nekreslí.
 */
export type TextyPonuky = { uvod: string; zaver: string } | null

/**
 * Čo v hlavičke ponuky chýba (kontrola pred odoslaním): meno a adresa klienta zákazky, údaje firmy zo Správy (zástupné
 * texty `[NÁZOV FIRMY]` …, ktoré by klient v PDF dostal).
 */
export type ChybaHlavicky = { klient: boolean; adresa: boolean; firma: readonly string[] }

export type ObrazovkaPonukyProps = {
  hlavicka: HlavickaObrazovky
  verzia: VerziaPonuky
  /** zákazka pre úpravu údajov klienta (panel z Prehľadu zákaziek) */
  karta: KartaZakazky
  vydane: VydanaPonuka[]
  /** rola smie meniť zákazky (Admin, Rozpočtár) */
  upravy: boolean
  /** Admin – vo formulári klienta aj vypínač AI */
  admin: boolean
  texty?: TextyPonuky
  /** chýbajúce údaje hlavičky – vynechané = nekontroluje sa */
  chybaHlavicky?: ChybaHlavicky
  /**
   * hlavička a texty uzamknutej verzie sú zo snímky z času odoslania; false pri uzamknutej verzii = odoslaná pred
   * zavedením snímok (hlavička je z aktuálnych údajov)
   */
  zoSnimky?: boolean
}

const KARTA = 'rounded-3xl bg-card p-5 elev-card md:p-6'

/** Riadky kontroly hlavičky: čo chýba a čo by klient namiesto toho v PDF dostal. */
function textyChybHlavicky(c: ChybaHlavicky): { kluc: 'klient' | 'adresa' | 'firma'; nazov: string; text: string }[] {
  const out: { kluc: 'klient' | 'adresa' | 'firma'; nazov: string; text: string }[] = []
  if (c.klient) out.push({ kluc: 'klient', nazov: 'Hlavička ponuky', text: 'Chýba meno klienta – v PDF bude [KLIENT].' })
  if (c.adresa) out.push({ kluc: 'adresa', nazov: 'Hlavička ponuky', text: 'Chýba adresa klienta – v PDF bude [ADRESA].' })
  if (c.firma.length > 0) {
    out.push({ kluc: 'firma', nazov: 'Údaje firmy', text: `V PDF bude zástupný text ${c.firma.join(', ')} – doplní ich administrátor v Správe.` })
  }
  return out
}
const NADPIS = 'font-display text-lg font-bold tracking-tight'

function Karta({ nadpis, akcia, children, className, rz }: { nadpis: string; akcia?: ReactNode; children: ReactNode; className?: string; rz?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={`${id}-n`} data-pcard data-rz={rz} className={cx(KARTA, className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 id={`${id}-n`} className={`${NADPIS} py-2.5`}>
          {nadpis}
        </h2>
        {akcia}
      </div>
      {children}
    </section>
  )
}

/**
 * Stiahnutie súboru (PDF, XLSX): server kreslí z uloženého stavu – pri rozpracovaných zmenách sa najprv počká na
 * uloženie, až potom sa súbor stiahne. Bez JavaScriptu je to obyčajný odkaz.
 */
function OdkazStiahnutia({ href, children, className, ...rest }: { href: string; children: ReactNode; className: string; 'aria-label'?: string }) {
  const obchod = useObchod()
  const naKlik = async (e: MouseEvent<HTMLAnchorElement>) => {
    if (obchod.stav().ukladanie.cakajuce === 0) return
    e.preventDefault()
    try {
      await obchod.cakajNaUlozenie()
    } finally {
      window.location.assign(href)
    }
  }
  return (
    <a href={href} onClick={(e) => void naKlik(e)} className={className} {...rest}>
      {children}
    </a>
  )
}

type StavNahladu = { zmena: unknown; ponuka: PonukaPreKlienta | null; chyba: string | null }

/** Náhľad celej ponuky zo servera (po uložení zmien); pri ďalšej zmene ostáva posledný s `aria-busy`. */
function NahladZoServera({ zmena }: { zmena: unknown }) {
  const obchod = useObchod()
  const [stav, setStav] = useState<StavNahladu>({ zmena: undefined, ponuka: null, chyba: null })
  const pockaj = useEffectEvent(async () => {
    try {
      await obchod.cakajNaUlozenie()
    } catch {
      // uloženie zlyhalo – náhľad ukáže posledný uložený stav (chybu ukazuje stav ukladania)
    }
  })
  useEffect(() => {
    let platne = true
    void (async () => {
      await pockaj()
      try {
        const o = await nahladPonuky()
        if (!platne) return
        setStav((s) => (o.ok ? { zmena, ponuka: o.ponuka, chyba: null } : { zmena, ponuka: s.ponuka, chyba: o.sprava }))
      } catch {
        if (platne) setStav((s) => ({ zmena, ponuka: s.ponuka, chyba: 'Náhľad ponuky sa nepodarilo načítať. Skúste to znova.' }))
      }
    })()
    return () => {
      platne = false
    }
  }, [zmena])
  const nacitava = !Object.is(stav.zmena, zmena)
  return (
    <>
      {stav.chyba && (
        <p role="alert" className="mb-4 rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {stav.chyba}
        </p>
      )}
      {stav.ponuka ? (
        <NahladPonuky ponuka={stav.ponuka} nacitava={nacitava} />
      ) : (
        <div aria-busy={nacitava || undefined} className="grid min-h-56 place-items-center rounded-3xl bg-card p-5 elev-card">
          <p role="status" className="text-sm text-ink-2">
            {nacitava ? 'Načítava sa náhľad ponuky…' : ''}
          </p>
        </div>
      )}
    </>
  )
}

/**
 * Jedna správa o verzii, ktorá sa už nedá odoslať (odoslaná alebo staršia), hneď pod nadpisom – s ďalším krokom
 * „Vytvoriť novú verziu“ (iba najnovšia odoslaná verzia a rola, ktorá smie meniť). Nahrádza žltý pruh stavu
 * ukladania aj kartu „Odoslanie klientovi“, aby tá istá veta nebola na troch miestach. `role="status"`: po odoslaní
 * ju čítačka oznámi.
 */
function PruhVerzie({
  verzia,
  upravy,
  pracuje,
  onNovaVerzia,
  pruhRef,
}: {
  verzia: VerziaPonuky
  upravy: boolean
  pracuje: boolean
  onNovaVerzia: () => void
  pruhRef: Ref<HTMLDivElement>
}) {
  const odoslana = verzia.uzamknuta
  const zobrazit = odoslana || !verzia.posledna
  return (
    <div role="status" data-rz="pruh-verzie">
      {zobrazit && (
        <div
          ref={pruhRef}
          tabIndex={-1}
          className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn-ink"
        >
          <p className="min-w-0 flex-1 basis-64">
            {odoslana ? (
              <>
                <span className="font-semibold">
                  Verzia {verzia.cislo} je odoslaná{verzia.uzamknutaKedy ? ` ${formatujCas(verzia.uzamknutaKedy)}` : ''}.
                </span>{' '}
                Ostáva presne taká, akú dostal klient.{' '}
                {verzia.posledna ? (upravy ? 'Zmeny urobíte v novej verzii.' : '') : 'Zmeny sa robia v poslednej verzii zákazky.'}
              </>
            ) : (
              <>
                <span className="font-semibold">Prezeráte staršiu verziu {verzia.cislo}.</span> Je iba na čítanie – odoslať sa dá iba najnovšia
                verzia zákazky.
              </>
            )}
          </p>
          {odoslana && verzia.posledna && upravy && (
            <Button variant="plain" size="md" className="shrink-0" disabled={pracuje} onClick={onNovaVerzia}>
              Vytvoriť novú verziu
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Obrazovka Ponuka (Koncept 2 §5) pre aktívnu zákazku a verziu – generovanie ponuky je tu hlavná vec:
 * - hlavička ponuky (klient, adresa, číslo ponuky, dátum, platnosť, verzia) s úpravou údajov klienta,
 * - obsah: konfigurátory s predajom bez DPH a prepínačom „v ponuke“ (= `modul.zapnuty`, operácia `modul.uprav` cez
 *   obchod – Späť, AuditLog, živé súčty), réžia zvlášť, súčty bez DPH / DPH / s DPH, PDF jednotlivého konfigurátora,
 * - kontrola pred odoslaním (bez ceny, bez množstva, inak ostatné upozornenia konfigurátora – presunutá sem z rozcestníka)
 *   so skokom na prvú takú položku v konfigurátore,
 * - náhľad tak, ako pôjde klientovi (objekt pre klienta zo servera – bez nákupu, prirážky, zisku a dodávateľa),
 * - výrazné akcie: Stiahnuť ponuku (PDF), Rozpočet (XLSX), Odoslať verziu (uzamkne ju, s potvrdením),
 * - vydané ponuky tejto zákazky (odoslané verzie s PDF).
 * Rozloženie: od 1 024 px obsah vľavo a hlavička, odoslanie, kontrola a vydané ponuky vpravo; pod tým pod sebou.
 */
export function ObrazovkaPonuky({ hlavicka: h, verzia, karta, vydane, upravy, admin, texty = null, chybaHlavicky, zoSnimky = false }: ObrazovkaPonukyProps) {
  const router = useRouter()
  const id = useId()
  const obchod = useObchod()
  const rozpocet = useRozpocet((s) => s.rozpocet)
  const vysledok = useVysledok((v) => v)
  const menitelna = useRozpocet((s) => s.rezim === 'uprava')
  const obsah = useMemo(() => obsahPonuky(rozpocet, vysledok), [rozpocet, vysledok])
  // konfigurátory bez položiek do ponuky nejdú – nezahlcujú zoznam, sú zbalené pod ním s odkazom do konfigurátora
  const prazdne = useMemo(() => [...obsah.moduly, ...obsah.rezia].filter((r) => r.prazdny), [obsah])
  const modulySPolozkami = obsah.moduly.filter((r) => !r.prazdny)
  const reziaSPolozkami = obsah.rezia.filter((r) => !r.prazdny)
  const zmenaNahladu = useMemo(() => [rozpocet, vysledok], [rozpocet, vysledok])
  const { skocNaPolozku } = useSkokVModule()
  const [pohlad, setPohlad] = useState<'obsah' | 'nahlad'>('obsah')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [potvrdit, setPotvrdit] = useState(false)
  const odoslat = useRef<HTMLButtonElement>(null)
  // úprava klienta otvorená (s poľom, na ktoré ide focus – „Doplniť“ v kontrole hlavičky)
  const [uprava, setUprava] = useState<false | 'nazov' | 'meno' | 'adresa'>(false)
  const { ref } = useNabehStranky<HTMLDivElement>()
  // po odoslaní ide focus na pruh odoslanej verzie (tlačidlo „Odoslať a uzamknúť“ zmizne)
  const pruh = useRef<HTMLDivElement>(null)
  const fokusNaPruh = useRef(false)
  useEffect(() => {
    if (fokusNaPruh.current && verzia.uzamknuta) {
      fokusNaPruh.current = false
      pruh.current?.focus()
    }
  }, [verzia.uzamknuta])
  const pracuje = hlasenie?.druh === 'pracuje'
  // verziu, ktorá sa ešte dá odoslať (najnovšia, neodoslaná), ukazuje karta odoslania a kontrola pred odoslaním;
  // odoslanú alebo staršiu verziu opisuje jeden pruh pod nadpisom (PruhVerzie)
  const smieOdoslatVerziu = verzia.posledna && !verzia.uzamknuta
  const smieOdoslat = upravy && smieOdoslatVerziu
  // hlavička: čo by klient v PDF dostal ako zástupný text (iba kým sa verzia dá odoslať)
  const chybyHlavicky = verzia.uzamknuta || !chybaHlavicky ? [] : textyChybHlavicky(chybaHlavicky)
  const prazdnaPonuka = obsah.vPonuke === 0
  const maUpozornenia = obsah.brzdy.length > 0 || chybyHlavicky.length > 0 || prazdnaPonuka

  // „Doplniť“: prvá položka bez ceny alebo bez množstva v poradí konfigurátora – focus do Množstva, ak chýba, inak do
  // Nákup / MJ (kontrola „čo treba doriešiť“ z rozcestníka, R52); „Skontrolovať“: prvá položka s iným upozornením
  const doplnit = (b: Brzda) => {
    if (b.ine) return b.polozkaId ? skocNaPolozku(b.kod, b.polozkaId) : router.push(TRASY.modul(b.kod), { scroll: false })
    if (!poziadajModul(b.kod, { druh: 'upozornenie', odZaciatku: true })) router.push(TRASY.modul(b.kod), { scroll: false })
  }

  const prepni = (r: RiadokObsahu, vPonuke: boolean) => {
    const v = obchod.vykonaj(zmenaVPonuke(r.kod, vPonuke))
    setHlasenie(v.ok ? null : { druh: 'chyba', text: v.chyba })
  }

  const odosli = async () => {
    setPotvrdit(false)
    setHlasenie({ druh: 'pracuje', text: `Odosiela sa verzia ${verzia.cislo}…` })
    try {
      await obchod.cakajNaUlozenie()
    } catch {
      // chyba siete – stav ukladania ju ukáže; neodoslané zmeny by v uzamknutej verzii chýbali
    }
    if (obchod.stav().ukladanie.cakajuce > 0) {
      return setHlasenie({ druh: 'chyba', text: 'Rozpracované zmeny sa nepodarilo uložiť – verziu zatiaľ neodosielam. Skúste uloženie znova.' })
    }
    const o = await odosliVerziu(verzia.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    // správu o odoslaní ukáže (a oznámi) pruh odoslanej verzie po obnovení – nie ďalší riadok stavu
    setHlasenie(null)
    fokusNaPruh.current = true
    router.refresh()
  }

  const novaVerzia = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(karta.id)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    router.refresh()
  }

  // paleta Ctrl K: akcie ponuky
  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () => [
      { id: 'ponuka-pdf', tag: '€', nazov: 'Stiahnuť ponuku (PDF)', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { akcia: () => window.location.assign(adresaPdf()) } },
      { id: 'ponuka-nahlad', tag: '€', nazov: 'Náhľad ponuky pre klienta', druh: 'Akcia · Ponuka', skupina: 'rezia', odZnakov: 1, ciel: { akcia: () => setPohlad('nahlad') } },
    ],
    [],
  )
  usePolozkyPalety(polozkyPalety)

  const riadok = (r: RiadokObsahu) => (
    <li key={r.kod} data-g={r.skupina} data-modul={r.kod} className="border-b border-line last:border-b-0">
      <div className="grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-1.5 md:grid-cols-[auto_28px_minmax(0,1fr)_128px_auto]">
        <input
          id={`${id}-${r.kod}`}
          type="checkbox"
          checked={r.vPonuke}
          disabled={!menitelna}
          onChange={(e) => prepni(r, e.currentTarget.checked)}
          aria-describedby={r.upozornenie || r.prazdny ? `${id}-${r.kod}-u` : undefined}
          className="col-start-1 row-span-2 row-start-1 size-5 shrink-0 accent-(--g-ink) disabled:cursor-default md:row-span-1"
        />
        <span className="hidden text-[13px] text-ink-3 num md:col-start-2 md:row-start-1 md:block">{cisloNaDveMiesta(r.cislo)}</span>
        <label
          htmlFor={`${id}-${r.kod}`}
          className={cx(
            'col-start-2 row-span-2 row-start-1 min-w-0 cursor-pointer text-sm font-medium leading-5 md:col-start-3 md:row-span-1',
            !r.vPonuke && 'text-ink-2',
          )}
        >
          <span className="sr-only">V ponuke – </span>
          <span className="md:hidden">{r.cislo} · </span>
          {r.nazov}
          {(r.upozornenie || r.prazdny) && (
            <span id={`${id}-${r.kod}-u`} className="block text-xs font-normal text-ink-2">
              {r.prazdny ? 'bez položiek – do PDF nepôjde' : r.upozornenie}
            </span>
          )}
        </label>
        <span className={cx('col-start-3 row-start-1 text-right text-sm font-semibold num md:col-start-4', !r.vPonuke && 'text-ink-2 line-through decoration-ink-3')}>
          {eur(r.predaj)}
        </span>
        <OdkazStiahnutia
          href={adresaPdf(r.kod)}
          aria-label={`PDF konfigurátora ${r.nazov}`}
          className={buttonClass({ variant: 'link', size: 'tight', className: 'col-start-3 row-start-2 justify-self-end md:col-start-5 md:row-start-1' })}
        >
          <Icon name="sipkaDole" size={14} strokeWidth={2.4} />
          PDF
        </OdkazStiahnutia>
      </div>
    </li>
  )

  return (
    <div ref={ref} data-rz="ponuka">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-2">
            Zákazka {h.zakazka} · verzia {verzia.cislo}
            {verzia.uzamknuta && <span className="font-semibold text-warn-ink"> · odoslaná</span>}
          </p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Ponuka pre klienta</h1>
          <p className="mt-2 text-sm text-ink-2" data-rz="pocet-v-ponuke">
            {textPoctuVPonuke(obsah.vPonuke)} · spolu {eur(obsah.sucty.sDph)} s DPH
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
          <OdkazStiahnutia href={adresaPdf()} className={buttonClass({ variant: 'primary', size: 'lg' })}>
            <Icon name="sipkaDole" size={16} strokeWidth={2.4} />
            Stiahnuť ponuku (PDF)
          </OdkazStiahnutia>
          {upravy && (
            <OdkazStiahnutia href={ADRESA_XLSX} className={buttonClass({ variant: 'raised', size: 'lg' })}>
              <Icon name="sipkaDole" size={16} strokeWidth={2.4} />
              Rozpočet (XLSX)
            </OdkazStiahnutia>
          )}
        </div>
      </div>

      <PruhVerzie verzia={verzia} upravy={upravy} pracuje={pracuje} onNovaVerzia={() => void novaVerzia()} pruhRef={pruh} />
      <StavUkladania bezVerzie={verzia.uzamknuta || !verzia.posledna} />
      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <Segmented
            label="Zobrazenie ponuky"
            value={pohlad}
            onChange={setPohlad}
            options={[
              { value: 'obsah', label: 'Obsah ponuky' },
              { value: 'nahlad', label: 'Náhľad pre klienta' },
            ]}
            className="mb-4 max-w-md"
          />
          {pohlad === 'nahlad' ? (
            <NahladZoServera zmena={zmenaNahladu} />
          ) : (
            <section aria-labelledby={`${id}-obsah`} data-pcard data-rz="obsah-ponuky" className="rounded-3xl bg-card p-3 elev-card md:p-5">
              <h2 id={`${id}-obsah`} className="px-2 font-display text-lg font-bold tracking-tight">
                Čo ponuka obsahuje
              </h2>
              <p className="px-2 text-sm text-ink-2">
                Zaškrtnuté konfigurátory idú do ponuky aj do súčtov. Vypnutý konfigurátor ostane v zákazke, klient ho nedostane.
              </p>
              <div aria-hidden="true" className="mt-3 hidden grid-cols-[20px_28px_minmax(0,1fr)_128px_76px] gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 md:grid">
                <span />
                <span>#</span>
                <span>Konfigurátor</span>
                <span className="text-right">Predaj bez DPH</span>
                <span />
              </div>
              {modulySPolozkami.length > 0 ? (
                <ul aria-label="Konfigurátory v ponuke">{modulySPolozkami.map(riadok)}</ul>
              ) : (
                <p data-rz="prazdna-ponuka" className="mt-3 rounded-2xl bg-card-2 px-4 py-3 text-sm text-ink-2">
                  Ponuka zatiaľ nemá žiadnu položku. Vyberte konfigurátor na{' '}
                  <Link href={TRASY.rozcestnik} className="font-semibold text-ink underline underline-offset-2">
                    rozcestníku
                  </Link>{' '}
                  a pridajte položky z cenníka.
                </p>
              )}
              {reziaSPolozkami.length > 0 && (
                <>
                  <h3 className="mt-5 px-2 font-display text-base font-bold tracking-tight">Režijné náklady</h3>
                  <ul aria-label="Režijné náklady v ponuke">{reziaSPolozkami.map(riadok)}</ul>
                </>
              )}
              {prazdne.length > 0 && (
                <details data-rz="bez-poloziek" className="group mt-4 rounded-2xl bg-card-2 px-4">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
                    <Icon name="chevron" size={14} className="rotate-90 transition-transform group-open:-rotate-90" />
                    Bez položiek – do ponuky nepôjdu ({prazdne.length})
                  </summary>
                  <ul aria-label="Konfigurátory bez položiek" className="flex flex-wrap gap-2 pb-3">
                    {prazdne.map((r) => (
                      <li key={r.kod} data-g={r.skupina}>
                        <Link
                          href={TRASY.modul(r.kod)}
                          scroll={false}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-medium hover:text-(--g-ink)"
                        >
                          <span className="text-ink-3 num">{cisloNaDveMiesta(r.cislo)}</span>
                          {r.nazov}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <dl data-rz="sucty-ponuky" className="mt-4 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-2xl bg-card-2 px-4 py-4 text-sm">
                <dt className="text-ink-2">Spolu bez DPH</dt>
                <dd className="text-right font-semibold num">{eur(obsah.sucty.bezDph)}</dd>
                <dt className="text-ink-2">{obsah.sucty.textDph}</dt>
                <dd className="text-right font-semibold num">{eur(obsah.sucty.dph)}</dd>
                <dt className="font-display text-lg font-bold">Spolu s DPH</dt>
                <dd className="text-right font-display text-lg font-bold num">{eur(obsah.sucty.sDph)}</dd>
              </dl>
            </section>
          )}
        </div>

        <div className="grid min-w-0 gap-4">
          <Karta
            nadpis="Hlavička ponuky"
            rz="hlavicka-ponuky"
            akcia={
              upravy &&
              !uprava && (
                <Button variant="link" size="tight" className="-mr-2" onClick={() => setUprava('nazov')}>
                  Upraviť klienta
                </Button>
              )
            }
          >
            {uprava && upravy ? (
              <UpravaZakazky
                karta={karta}
                admin={admin}
                nadpis={false}
                fokus={uprava}
                className="mt-1"
                poznamka={verzia.uzamknuta ? `Odoslaná verzia ${verzia.cislo} sa nezmení – nové údaje klienta budú až v novej verzii ponuky.` : undefined}
                onHotovo={(sprava) => {
                  setUprava(false)
                  if (sprava) setHlasenie({ druh: 'ok', text: verzia.uzamknuta ? `${sprava} Odoslaná verzia ${verzia.cislo} ostáva bez zmeny.` : sprava })
                }}
              />
            ) : (
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
                <dt className="text-ink-2">Klient</dt>
                <dd className={cx('font-semibold', !verzia.uzamknuta && chybaHlavicky?.klient && 'text-warn-ink')}>{h.klient}</dd>
                <dt className="text-ink-2">Adresa</dt>
                <dd className={cx('font-semibold', !verzia.uzamknuta && chybaHlavicky?.adresa && 'text-warn-ink')}>{h.adresa}</dd>
                <dt className="text-ink-2">Číslo ponuky</dt>
                <dd className="font-semibold">{h.cisloPonuky}</dd>
                <dt className="text-ink-2">Dátum</dt>
                <dd className="font-semibold num">{textDatumu(h.datum)}</dd>
                <dt className="text-ink-2">Platnosť do</dt>
                <dd className="font-semibold num">
                  {textDatumu(h.platnostDo)} <span className="font-normal text-ink-2">({h.platnostDni} dní)</span>
                </dd>
                <dt className="text-ink-2">Verzia</dt>
                <dd className="font-semibold num">{verzia.cislo}</dd>
              </dl>
            )}
            {verzia.uzamknuta && !uprava && (
              <p data-rz="hlavicka-snimka" className="mt-3 text-xs text-ink-2">
                {zoSnimky
                  ? 'Údaje firmy, klienta a texty sú z času odoslania. Zmena klienta sa prejaví až v novej verzii.'
                  : 'Verzia je odoslaná pred ukladaním hlavičky – údaje firmy, klienta a texty sú aktuálne.'}
              </p>
            )}
            {texty && (texty.uvod || texty.zaver) && (
              <div className="mt-4 border-t border-line pt-3 text-sm">
                {texty.uvod && <p className="whitespace-pre-line text-ink-2">{texty.uvod}</p>}
                {texty.zaver && <p className="mt-2 whitespace-pre-line text-ink-2">{texty.zaver}</p>}
              </div>
            )}
          </Karta>

          {smieOdoslatVerziu && (
            <Karta nadpis="Odoslanie klientovi" rz="odoslanie">
              <p className="text-sm text-ink-2">
                Odoslaním sa verzia {verzia.cislo} uzamkne – položky, ceny, výmery ani DPH v nej už nepôjde zmeniť a zákazka prejde do stavu
                Odoslaná. PDF si môžete stiahnuť pred odoslaním aj po ňom.
              </p>
              {maUpozornenia && <p className="mt-2 text-sm font-medium text-warn-ink">Ponuka má upozornenia – pred odoslaním ich skontrolujte.</p>}
              {smieOdoslat ? (
                potvrdit ? (
                  // Zrušiť aj Esc vrátia focus na „Odoslať verziu“ (potvrdenie ho nahradilo)
                  <Potvrdenie
                    otazka={`Odoslať verziu ${verzia.cislo} klientovi a uzamknúť ju?`}
                    popis="Uzamknutie sa nedá vrátiť. Ďalšie zmeny urobíte v novej verzii (kópii)."
                    onZrus={() => setPotvrdit(false)}
                    navrat={() => odoslat.current}
                    className="mt-3"
                  >
                    <Button size="md" autoFocus onClick={() => void odosli()}>
                      Odoslať a uzamknúť
                    </Button>
                    <Button variant="plain" size="md" onClick={() => setPotvrdit(false)}>
                      Zrušiť
                    </Button>
                  </Potvrdenie>
                ) : (
                  <Button ref={odoslat} size="xl" className="mt-3" disabled={pracuje} onClick={() => setPotvrdit(true)}>
                    Odoslať verziu {verzia.cislo}
                  </Button>
                )
              ) : (
                <p className="mt-2 text-sm text-ink-2">Verziu odosiela Admin alebo Rozpočtár.</p>
              )}
            </Karta>
          )}

          {smieOdoslatVerziu && (
          <Karta nadpis="Kontrola pred odoslaním" rz="brzdy-ponuky">
            {(chybyHlavicky.length > 0 || prazdnaPonuka) && (
              <ul className="-mt-1 mb-2" aria-label="Hlavička a obsah ponuky" data-rz="kontrola-hlavicky">
                {prazdnaPonuka && !verzia.uzamknuta && (
                  <li className="border-b border-line py-1.5 text-sm last:border-b-0">
                    <span className="font-medium">Obsah ponuky</span>
                    <span className="block text-xs font-semibold text-warn-ink">Ponuka zatiaľ nemá žiadnu položku.</span>
                  </li>
                )}
                {chybyHlavicky.map((c) => (
                  <li key={c.kluc} className="flex items-center gap-3 border-b border-line py-1.5 last:border-b-0">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">{c.nazov}</span>
                      <span className="block text-xs font-semibold text-warn-ink">{c.text}</span>
                    </span>
                    {c.kluc === 'firma' ? (
                      admin && (
                        <Link href={trasaSpravy('firma')} className={buttonClass({ variant: 'link', size: 'tight' })}>
                          Doplniť<span className="sr-only"> údaje firmy</span>
                        </Link>
                      )
                    ) : (
                      upravy && (
                        <Button variant="link" size="tight" onClick={() => setUprava(c.kluc === 'klient' ? 'meno' : 'adresa')}>
                          Doplniť<span className="sr-only"> – {c.text}</span>
                        </Button>
                      )
                    )}
                  </li>
                ))}
              </ul>
            )}
            {obsah.brzdy.length === 0 ? (
              !prazdnaPonuka && (
                // dlhší text sa v úzkom stĺpci zalomí – blok farby „Hotové“ namiesto odznaku s pevnou výškou
                <p className="flex items-start gap-1.5 rounded-2xl bg-profit-soft px-3 py-1.5 text-[13px] font-semibold leading-5 text-profit">
                  <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-current" />
                  Všetky položky v ponuke majú cenu aj množstvo
                </p>
              )
            ) : (
              <ul className="-mt-1" aria-label="Upozornenia ponuky">
                {obsah.brzdy.map((b) => (
                  <li key={b.kod} data-g={rozpocet.moduly.find((m) => m.kod === b.kod)?.skupina} className="flex items-center gap-3 border-b border-line py-1.5 last:border-b-0">
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium">
                        {b.cislo} · {b.nazov}
                      </span>
                      <span className="block text-xs font-semibold text-warn-ink">{b.text}</span>
                    </span>
                    <Button
                      variant="link"
                      size="tight"
                      aria-label={`${b.ine ? 'Skontrolovať' : 'Doplniť'} – ${b.nazov}: ${b.text}`}
                      onClick={() => doplnit(b)}
                    >
                      {b.ine ? 'Skontrolovať' : 'Doplniť'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Karta>
          )}

          <Karta nadpis="Vydané ponuky" rz="vydane-ponuky">
            <VydanePonuky ponuky={vydane} prazdne="Táto zákazka zatiaľ nemá odoslanú žiadnu verziu." />
          </Karta>
        </div>
      </div>
    </div>
  )
}
