'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Stranka } from '@/components/ram/Stranka'
import { NastrojeRamu, RiadokRamu } from '@/components/ram/RiadokRamu'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { cx } from '@/components/ui/cx'
import type { Polozka } from '@/lib/kalkulacia'
import { plural } from '@/lib/kalkulacia/format'
import { castiHlavicky, cisloKonfiguratora, indexKrokuSekcie, krokySkladania, maPlochuObrazka, otazkaKroku, zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { obsahKroku, polozkySekcie, sekciaPredKrokom } from '@/lib/konfigurator/vyber'
import { TRASY } from '@/lib/moduly'
import { zmenaVPonuke } from '@/lib/pohlady/ponuka'
import { trasaSpravy } from '@/lib/pohlady/sprava'
import type { Zostava } from '@/lib/sprava/typy'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { hlavnaSekcia, zostavyPasu } from '@/lib/zostavy'
import { SEL_NADPISU, useKonfigurator } from './KonfiguratorKontext'
import { oznamCitacke } from './oznamenie'
import { StavUkladania, TichyStavUkladania } from './StavUkladania'
import { UpozorneniePrirazky } from './UpozorneniePrirazky'
import { useDataVyberu } from './vyber/DataVyberu'
import { DialogPodrobnosti } from './vyber/DialogPodrobnosti'
import { HladanieVCenniku } from './vyber/HladanieVCenniku'
import { KartaCennika, KartaMimo, MRIEZKA_KARIET, type SpolocneKariet } from './vyber/KartyVyberu'
import { PanelZostavy, type VysledokPridaniaZostavy } from './vyber/PanelZostavy'
import { PonukaKroku } from './vyber/PonukaKroku'
import { PrehladKrokov } from './vyber/PrehladKrokov'
import { SpodnaListaSkladania } from './vyber/SpodnaListaSkladania'
import { VlastnaPolozka } from './vyber/VlastnaPolozka'
import { ZostavyKroku } from './vyber/ZostavyKroku'

const PRAZDNE: readonly Polozka[] = []

/** Ako dlho ostane veta „Pridaná zostava …“ (ak sa medzitým nič nezmení). */
const TRVANIE_HLASENIA_MS = 10_000

/** Nadpis obrazovky (predloha `.h1`) – po zmene kroku naň ide focus. */
export const TRIEDA_NADPISU = 'text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] wrap-break-word outline-none'

type DialogSkladania = 'prehlad' | 'hladanie' | 'vlastna' | null

/**
 * Krok 3 Skladanie (Koncept 3 §4.4, predloha `jeKrok`): jeden krok (sekcia) konfigurátora na obrazovke – tichý riadok
 * „09 Batérie a sanita · krok 3 zo 7 · konfigurátor 2 zo 4“ (otvorí prehľad krokov), otázka „<sekcia> – čo pôjde do
 * ponuky?“, hotové zostavy kroku, karty položiek cenníka v mriežke (Pridať → stepper, suma riadku, Upraviť),
 * položky mimo cenníka medzi nimi, pod kartami tiché „Hľadať v celom cenníku“ a „Vlastná položka“; dole spodná lišta
 * (Späť, stav konfigurátora, Ďalej). Všetko ostatné je v ponuke ⋯ kroku alebo v dialógoch. Čitateľ vidí iba vybrané
 * položky bez ovládania.
 */
export function Skladanie() {
  const obchod = useObchod()
  const { kod, katalog, upravy, kroky, index, aktivny, interne, zostava, nastavZostavu, korenRef, prejdi } = useKonfigurator()
  const data = useDataVyberu()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const zoznamVymer = useRozpocet((s) => s.rozpocet.vymery)
  const vm = useVysledok((v) => v.moduly[kod])
  const vymery = useVysledok((v) => v.vymery)
  const poradie = useVysledok((v) => v.poradieModulov)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  const nazovVymery = useCallback((k: string) => zoznamVymer.find((v) => v.kod === k)?.nazov ?? k, [zoznamVymer])
  const [dialog, setDialog] = useState<DialogSkladania>(null)
  // posledná pridaná zostava (tichý riadok nad kartami jej kroku): zmizne po zmene kroku, po ďalšej zmene položiek
  // konfigurátora alebo po chvíli (pokojná obrazovka – Koncept 3 §1)
  const [pridana, setPridana] = useState<{ text: string; sekciaId: string | null; polozky: readonly Polozka[] | undefined } | null>(null)
  useEffect(() => {
    if (!pridana) return
    const t = window.setTimeout(() => setPridana(null), TRVANIE_HLASENIA_MS)
    return () => window.clearTimeout(t)
  }, [pridana])
  const [snimkaZostavy, setSnimkaZostavy] = useState<Zostava | null>(null)
  // iný krok – veta o pridanej zostave patrí iba kroku, do ktorého pribudla
  const [krokVety, setKrokVety] = useState(index)
  if (krokVety !== index) {
    setKrokVety(index)
    if (pridana && pridana.sekciaId !== aktivny.sekciaId) setPridana(null)
  }

  const polozky = modul?.polozky ?? PRAZDNE
  const spolocne = useMemo<SpolocneKariet | null>(
    () => (modul && vm ? { prirazka: modul.prirazka, vysledky: vm.polozky, vymery, zoznamVymer, nazovVymery } : null),
    [modul, vm, vymery, zoznamVymer, nazovVymery],
  )

  // zostavy: všetky, ktoré cenník ponúka (prehľad), v kroku iba tie s jeho položkou; panel drží zostavu, s ktorou sa otvoril (obnova zostáv pri návrate na kartu ho neprekreslí)
  const zostavyVsetky = upravy ? zostavyPasu(data.zostavy, data.cennikPodlaId, aktivny.klucCennika) : []
  const najdena = upravy && zostava !== null ? (data.zostavy.find((z) => z.id === zostava) ?? null) : null
  if (zostava === null ? snimkaZostavy !== null : najdena !== null && snimkaZostavy?.id !== zostava) setSnimkaZostavy(zostava === null ? null : najdena)
  const otvorenaZostava = upravy && zostava !== null ? (snimkaZostavy?.id === zostava ? snimkaZostavy : najdena) : null

  if (!modul || !vm || !spolocne) return null

  // zostava sa v kroku ukáže iba vtedy, keď má v ňom položku; všetky sú v prehľade krokov
  const zostavyTu = zostavyVsetky.filter((z) => z.vKroku)
  const ciel = { sekciaId: aktivny.sekciaId, nazov: aktivny.nazov, za: sekciaPredKrokom(kroky, index) }
  const obsah = obsahKroku(aktivny, polozky, data.cennikPodlaId)
  const karty = upravy ? obsah.karty : obsah.karty.filter((k) => k.instancie.length > 0)
  const nahlad = maPlochuObrazka([...karty.map((k) => k.polozka.obrazok), ...obsah.ine.map((x) => x.cennik?.obrazok)])
  const polozkyKroku = polozkySekcie(polozky, aktivny.sekciaId)
  const polozkyModulu = vm.poradiePoloziek.flatMap((id) => polozky.find((p) => p.id === id) ?? [])
  const poradieKonfiguratora = zapnute.indexOf(kod) + 1
  const maCennik = data.cennik !== null && data.cennik.pocetPoloziek > 0
  const prazdnyKrok = obsah.ine.length + karty.length === 0

  const poPridaniZostavy = (v: VysledokPridaniaZostavy) => {
    const r = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
    const sekcieNovych = v.polozky.flatMap((id) => r?.polozky.find((p) => p.id === id)?.sekciaId ?? [])
    const kolko = v.pocet > 1 ? ` (${v.pocet}×)` : ''
    const veta = `Pridaná zostava „${v.nazov}“${kolko} – ${plural(v.polozky.length, 'položka', 'položky', 'položiek')}.`
    flushSync(() => nastavZostavu(null))
    // ak v otvorenom kroku nič nepribudlo, otvorí sa krok, kam pribudlo najviac položiek
    const ostava = aktivny.sekciaId !== null && sekcieNovych.includes(aktivny.sekciaId)
    const hlavna = ostava ? aktivny.sekciaId : hlavnaSekcia(sekcieNovych)
    if (!ostava && hlavna) {
      const i = indexKrokuSekcie(krokySkladania(data.cennik?.sekcie ?? null, r?.sekcie ?? [], katalog.nazov), hlavna)
      if (i >= 0) prejdi({ index: i })
    }
    setPridana({ text: `${veta} Vrátiť zmenu (Ctrl Z) ju vráti celú.`, sekciaId: hlavna, polozky: r?.polozky })
    oznamCitacke(korenRef.current, veta)
  }

  return (
    <>
      <Stranka>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <button
            type="button"
            aria-haspopup="dialog"
            data-rz="prehlad"
            onClick={() => setDialog('prehlad')}
            className="-ml-1.5 inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-left text-sm font-semibold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            <span className="min-w-0">
              {/* na mobile iba číslo konfigurátora (plný názov je v prehľade krokov) – riadok sa nezalomí */}
              {cisloKonfiguratora(katalog.cislo)}
              <span className="hidden md:inline"> {katalog.nazov}</span>
              {castiHlavicky({ cislo: katalog.cislo, nazov: katalog.nazov, index, pocetKrokov: kroky.length, poradieKonfiguratora, pocetKonfiguratorov: zapnute.length })
                .slice(1)
                .map((c, i, vsetky) => (
                  <span key={i} className="whitespace-nowrap">
                    {' · '}
                    {c}
                    {i === vsetky.length - 1 && <Icon name="dole" size={16} className="ml-1 inline-block align-[-3px]" />}
                  </span>
                ))}
            </span>
          </button>
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <TichyStavUkladania className="hidden text-sm text-ink-2 md:block" />
            <PonukaKroku polozkyKroku={polozkyKroku} polozkyModulu={polozkyModulu} />
            <NastrojeRamu />
          </span>
        </div>
        <h1 tabIndex={-1} data-rz="nadpis-kroku" className={cx('mt-1', TRIEDA_NADPISU)}>
          {otazkaKroku(aktivny.nazov)}
        </h1>
        <StavUkladania bezTichehoStavu />
        {interne && <UpozorneniePrirazky />}
        {pridana && pridana.sekciaId === aktivny.sekciaId && pridana.polozky === modul.polozky && (
          <p role="status" data-rz="zostava-pridana" className="mt-3 text-base text-ink-2">
            {pridana.text}
          </p>
        )}
        <ZostavyKroku zostavy={zostavyTu} onOtvor={nastavZostavu} />

        <h2 className="sr-only">Položky kroku</h2>
        {prazdnyKrok ? (
          <TichyBlok as="p" data-rz="prazdny-krok" className="mt-6 text-base text-ink-2">
            {!upravy
              ? 'Nič nevybrané.'
              : data.cennik === null
                ? 'Cenník sa nepodarilo načítať – pridajte vlastnú položku.'
                : !maCennik
                  ? 'Tento konfigurátor zatiaľ nemá cenník – pridajte vlastnú položku.'
                  : 'V tejto sekcii zatiaľ nie je nič z cenníka.'}
            {upravy && data.spravaCennika && data.cennik !== null && (
              <>
                {' '}
                <Link href={trasaSpravy('cennik')} data-rz="doplnit-cennik" className="font-semibold text-accent underline-offset-2 hover:underline">
                  Doplniť cenník
                </Link>
              </>
            )}
          </TichyBlok>
        ) : (
          <ul data-rz="karty-kroku" className={cx(MRIEZKA_KARIET, 'mt-6')}>
            {obsah.ine.map((x) => (
              <KartaMimo key={x.polozka.id} polozka={x.polozka} mimoCennika={x.mimoCennika} cennik={x.cennik} spolocne={spolocne} nahlad={nahlad} interne={interne} />
            ))}
            {karty.map((k) => (
              <KartaCennika key={k.polozka.id} karta={k} ciel={ciel} spolocne={spolocne} nahlad={nahlad} interne={interne} />
            ))}
          </ul>
        )}

        {upravy && (
          <div className="-ml-2 mt-5 flex flex-wrap gap-x-1 gap-y-1">
            {maCennik && (
              <Button variant="quiet" size="md" aria-haspopup="dialog" data-rz="hladat-v-cenniku" onClick={() => setDialog('hladanie')}>
                <Icon name="hladat" size={18} />
                Hľadať v celom cenníku
              </Button>
            )}
            <Button variant="quiet" size="md" aria-haspopup="dialog" data-rz="vlastna-polozka" onClick={() => setDialog('vlastna')}>
              <Icon name="plus" size={18} />
              Vlastná položka
            </Button>
          </div>
        )}

        <DialogPodrobnosti spolocne={spolocne} />
        {dialog === 'prehlad' && <PrehladKrokov zostavy={zostavyVsetky} onZostava={nastavZostavu} onZavri={() => setDialog(null)} />}
        {dialog === 'hladanie' && <HladanieVCenniku spolocne={spolocne} onZavri={() => setDialog(null)} />}
        {dialog === 'vlastna' && <VlastnaPolozka ciel={ciel} prirazka={modul.prirazka} onZavri={() => setDialog(null)} />}
        {otvorenaZostava && <PanelZostavy key={otvorenaZostava.id} zostava={otvorenaZostava} onZavri={() => nastavZostavu(null)} onPridana={poPridaniZostavy} />}
      </Stranka>
      <SpodnaListaSkladania />
    </>
  )
}

/**
 * Vypnutý konfigurátor otvorený priamou adresou: jedna veta a „Zapnúť v zákazke“ (tá istá operácia ako dlaždica
 * v kroku 1 a prepínač v Ponuke) alebo späť na krok 1. Čitateľ iba späť.
 */
export function VypnutyKonfigurator() {
  const { kod, katalog, upravy, vykonaj } = useKonfigurator()
  return (
    <Stranka>
      <RiadokRamu kontext={`${cisloKonfiguratora(katalog.cislo)} ${katalog.nazov}`} />
      <h1 tabIndex={-1} data-rz="nadpis-kroku" className={cx('mt-1', TRIEDA_NADPISU)}>
        Tento konfigurátor je v zákazke vypnutý
      </h1>
      <p className="mt-2 text-base text-ink-2">Jeho položky nepôjdu do ponuky. Zapnite ho, ak ho chcete skladať.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {upravy && (
          <Button
            data-rz="zapnut-konfigurator"
            onClick={() => {
              vykonaj(zmenaVPonuke(kod, true))
              // obrazovka sa zmení na prvý krok – focus na jeho nadpis
              requestAnimationFrame(() => document.querySelector<HTMLElement>(SEL_NADPISU)?.focus())
            }}
          >
            Zapnúť v zákazke
          </Button>
        )}
        <ButtonLink href={TRASY.konfiguratory} variant={upravy ? 'quiet' : 'secondary'}>
          Späť na krok 1
        </ButtonLink>
      </div>
    </Stranka>
  )
}
