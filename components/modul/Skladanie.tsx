'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { susediaKonfiguratora } from '@/components/ram/kroky'
import { HlavickaRamu } from '@/components/ram/RiadokRamu'
import { SpodnaLista } from '@/components/ram/SpodnaLista'
import { Stranka } from '@/components/ram/Stranka'
import { Button, ButtonLink } from '@/components/ui/Button'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { ZalozkyOdkazy } from '@/components/ui/Zalozky'
import { cx } from '@/components/ui/cx'
import type { Polozka } from '@/lib/kalkulacia'
import { plural } from '@/lib/kalkulacia/format'
import { adresaSkladania, cisloKonfiguratora, indexKrokuSekcie, krokySkladania, maPlochuObrazka, POSLEDNY_KROK, textDalej, zZo } from '@/lib/konfigurator/skladanie'
import { obsahKroku, polozkySekcie, sekciaPredKrokom, sekcieSNalezom, suhrnKroku } from '@/lib/konfigurator/vyber'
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
import { PanelZostavy, type VysledokPridaniaZostavy } from './vyber/PanelZostavy'
import { PonukaSkladania } from './vyber/PonukaSkladania'
import { SpodnaListaSkladania } from './vyber/SpodnaListaSkladania'
import { TabulkaPoloziek, type SpolocneTabulky } from './vyber/TabulkaPoloziek'
import { VlastnaPolozka } from './vyber/VlastnaPolozka'
import { ZostavyKroku } from './vyber/ZostavyKroku'

const PRAZDNE: readonly Polozka[] = []

/** Ako dlho ostane veta „Pridaná zostava …“ (ak sa medzitým nič nezmení). */
const TRVANIE_HLASENIA_MS = 10_000

/** Nadpis obrazovky (Vzhľad B: 30 px / 800, −0,02 em) – po zmene sekcie naň ide focus. */
export const TRIEDA_NADPISU = 'text-[30px] font-extrabold leading-[1.2] tracking-[-0.02em] text-ink wrap-break-word outline-none'

/** Tiché činy pod tabuľkou (predloha: 13 px / 700, výška 44 px, odsadenie 10 px). */
const TICHY_CIN = 'min-h-11 rounded-xl px-2.5 text-[13px] font-bold text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink'

type DialogSkladania = 'hladanie' | 'vlastna' | null

/**
 * Krok 3 Skladanie (Vzhľad B §4.4, predloha `smer-b.png`): prvý riadok rámu („Skladanie · konfigurátor 1 z 3“, Asistent,
 * Vrátiť zmenu, Hľadať), nadpis = názov konfigurátora, **záložky sekcií** (počet vybraných v akcentovom štítku, bodka
 * pri sekcii s nálezom; sekcia je v adrese `?krok=<n>`) s ponukou ⋯ vpravo, box hotovej zostavy, **tabuľka položiek**
 * sekcie (zaškrtnutie, pole množstva, „z výmery“, „+ Pridať“, Upraviť) s tichými „+ Vlastná položka“ a „Hľadať
 * v celom cenníku“ v päte a spodná lišta (stav konfigurátora, Späť, Ďalej: <čo nasleduje>). Čitateľ a odoslaná
 * verzia vidia iba vybrané položky bez ovládania.
 */
export function Skladanie() {
  const obchod = useObchod()
  const { kod, katalog, upravy, kroky, index, aktivny, interne, zostava, nastavZostavu, korenRef, prejdi } = useKonfigurator()
  const data = useDataVyberu()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const zoznamVymer = useRozpocet((s) => s.rozpocet.vymery)
  const vm = useVysledok((v) => v.moduly[kod])
  const vymery = useVysledok((v) => v.vymery)
  const nazovVymery = useCallback((k: string) => zoznamVymer.find((v) => v.kod === k)?.nazov ?? k, [zoznamVymer])
  const [dialog, setDialog] = useState<DialogSkladania>(null)
  // posledná pridaná zostava (tichý riadok nad tabuľkou jej sekcie): zmizne po zmene sekcie, po ďalšej zmene položiek
  // konfigurátora alebo po chvíli (pokojná obrazovka)
  const [pridana, setPridana] = useState<{ text: string; sekciaId: string | null; polozky: readonly Polozka[] | undefined } | null>(null)
  useEffect(() => {
    if (!pridana) return
    const t = window.setTimeout(() => setPridana(null), TRVANIE_HLASENIA_MS)
    return () => window.clearTimeout(t)
  }, [pridana])
  const [snimkaZostavy, setSnimkaZostavy] = useState<Zostava | null>(null)
  // iná sekcia – veta o pridanej zostave patrí iba sekcii, do ktorej pribudla
  const [krokVety, setKrokVety] = useState(index)
  if (krokVety !== index) {
    setKrokVety(index)
    if (pridana && pridana.sekciaId !== aktivny.sekciaId) setPridana(null)
  }

  const polozky = modul?.polozky ?? PRAZDNE
  const spolocne = useMemo<SpolocneTabulky | null>(
    () => (modul && vm ? { prirazka: modul.prirazka, vysledky: vm.polozky, vymery, zoznamVymer, nazovVymery } : null),
    [modul, vm, vymery, zoznamVymer, nazovVymery],
  )
  const nalezy = useMemo(() => (vm ? sekcieSNalezom(vm) : new Set<string>()), [vm])

  // zostavy: v sekcii iba tie s jej položkou; panel drží zostavu, s ktorou sa otvoril (obnova zostáv pri návrate na kartu ho neprekreslí)
  const zostavyVsetky = upravy ? zostavyPasu(data.zostavy, data.cennikPodlaId, aktivny.klucCennika) : []
  const najdena = upravy && zostava !== null ? (data.zostavy.find((z) => z.id === zostava) ?? null) : null
  if (zostava === null ? snimkaZostavy !== null : najdena !== null && snimkaZostavy?.id !== zostava) setSnimkaZostavy(zostava === null ? null : najdena)
  const otvorenaZostava = upravy && zostava !== null ? (snimkaZostavy?.id === zostava ? snimkaZostavy : najdena) : null

  if (!modul || !vm || !spolocne) return null

  const zostavyTu = zostavyVsetky.filter((z) => z.vKroku)
  const ciel = { sekciaId: aktivny.sekciaId, nazov: aktivny.nazov, za: sekciaPredKrokom(kroky, index) }
  const obsah = obsahKroku(aktivny, polozky, data.cennikPodlaId)
  const karty = upravy ? obsah.karty : obsah.karty.filter((k) => k.instancie.length > 0)
  const nahlad = maPlochuObrazka([...karty.map((k) => k.polozka.obrazok), ...obsah.ine.map((x) => x.cennik?.obrazok)])
  const polozkyKroku = polozkySekcie(polozky, aktivny.sekciaId)
  const polozkyModulu = vm.poradiePoloziek.flatMap((id) => polozky.find((p) => p.id === id) ?? [])
  const maCennik = data.cennik !== null && data.cennik.pocetPoloziek > 0
  const prazdnyKrok = obsah.ine.length + karty.length === 0
  const odstupObsahu = zostavyTu.length > 0 ? 'mt-3.5' : 'mt-5'

  const poPridaniZostavy = (v: VysledokPridaniaZostavy) => {
    const r = obchod.stav().rozpocet.moduly.find((m) => m.kod === kod)
    const sekcieNovych = v.polozky.flatMap((id) => r?.polozky.find((p) => p.id === id)?.sekciaId ?? [])
    const kolko = v.pocet > 1 ? ` (${v.pocet}×)` : ''
    const veta = `Pridaná zostava „${v.nazov}“${kolko} – ${plural(v.polozky.length, 'položka', 'položky', 'položiek')}.`
    flushSync(() => nastavZostavu(null))
    // ak v otvorenej sekcii nič nepribudlo, otvorí sa sekcia, kam pribudlo najviac položiek
    const ostava = aktivny.sekciaId !== null && sekcieNovych.includes(aktivny.sekciaId)
    const hlavna = ostava ? aktivny.sekciaId : hlavnaSekcia(sekcieNovych)
    if (!ostava && hlavna) {
      const i = indexKrokuSekcie(krokySkladania(data.cennik?.sekcie ?? null, r?.sekcie ?? [], katalog.nazov), hlavna)
      if (i >= 0) prejdi({ index: i })
    }
    setPridana({ text: `${veta} Vrátiť zmenu (Ctrl Z) ju vráti celú.`, sekciaId: hlavna, polozky: r?.polozky })
    oznamCitacke(korenRef.current, veta)
  }

  // záložka sekcie je odkaz (adresa `?krok=<n>` – funguje aj nová karta prehliadača); bežný klik prepne sekciu bez
  // načítania stránky a focus ostane na záložke – čítačka dostane oznámenie
  const naKlikZalozky = (e: MouseEvent<HTMLDivElement>) => {
    const odkaz = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-zalozka]')
    if (!odkaz || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const i = kroky.findIndex((k) => k.id === odkaz.dataset.zalozka)
    if (i < 0) return
    e.preventDefault()
    if (i === index) return
    prejdi({ index: i }, { bezFokusu: true })
    const k = kroky[i]
    if (k) oznamCitacke(korenRef.current, `Sekcia ${k.nazov}, ${i + 1} ${zZo(kroky.length)} ${kroky.length}.`)
  }

  const zalozky = kroky.map((k, i) => ({
    kluc: k.id,
    nazov: k.nazov,
    href: adresaSkladania(kod, { krok: i }),
    pocet: suhrnKroku(k, vm).pocet,
    upozornenie: k.sekciaId !== null && nalezy.has(k.sekciaId) ? 'nález agenta' : undefined,
  }))

  const pata = upravy ? (
    <>
      <button type="button" aria-haspopup="dialog" data-rz="vlastna-polozka" onClick={() => setDialog('vlastna')} className={TICHY_CIN}>
        + Vlastná položka
      </button>
      {maCennik && (
        <button type="button" aria-haspopup="dialog" data-rz="hladat-v-cenniku" onClick={() => setDialog('hladanie')} className={TICHY_CIN}>
          Hľadať v celom cenníku
        </button>
      )}
    </>
  ) : undefined

  return (
    <>
      <Stranka>
        <HlavickaRamu akcie={<TichyStavUkladania className="hidden text-[13px] text-ink-3 md:block" />}>
          <div className="flex min-w-0 items-center gap-3.5">
            <IkonaKonfiguratora cislo={katalog.cislo} velkost="lg" />
            <h1 tabIndex={-1} data-rz="nadpis-kroku" className={TRIEDA_NADPISU}>
              {katalog.nazov}
              {/* názov sekcie pre čítačku – po zmene sekcie (Ďalej, Späť) ide focus sem */}
              <span className="sr-only"> – {aktivny.nazov}</span>
            </h1>
          </div>
        </HlavickaRamu>
        <StavUkladania bezTichehoStavu />
        {interne && <UpozorneniePrirazky />}

        <div onClickCapture={naKlikZalozky}>
          <ZalozkyOdkazy
            nazov="Sekcie konfigurátora"
            aktualny="step"
            aktivna={aktivny.id}
            zalozky={zalozky}
            bezPosunu
            rz="zalozky-sekcii"
            className="mt-3.5"
            koniec={<PonukaSkladania polozkyKroku={polozkyKroku} polozkyModulu={polozkyModulu} />}
          />
        </div>

        {pridana && pridana.sekciaId === aktivny.sekciaId && pridana.polozky === modul.polozky && (
          <p role="status" data-rz="zostava-pridana" className="mt-4 text-[13px] font-medium text-ink-2">
            {pridana.text}
          </p>
        )}
        <ZostavyKroku zostavy={zostavyTu} onOtvor={nastavZostavu} className="mt-5" />

        <h2 className="sr-only">Položky – {aktivny.nazov}</h2>
        {prazdnyKrok ? (
          <TichyBlok data-rz="prazdny-krok" className={cx('flex flex-wrap items-center gap-x-4 gap-y-1', odstupObsahu)}>
            <p className="min-w-0 flex-[1_1_320px] text-ink-2">
              {!upravy
                ? 'V tejto sekcii nie je nič vybrané.'
                : data.cennik === null
                  ? 'Cenník sa nepodarilo načítať – pridajte vlastnú položku.'
                  : !maCennik
                    ? 'Tento konfigurátor zatiaľ nemá cenník – pridajte vlastnú položku.'
                    : 'V tejto sekcii zatiaľ nie je nič z cenníka.'}
              {upravy && data.spravaCennika && data.cennik !== null && (
                <>
                  {' '}
                  <Link href={trasaSpravy('cennik')} data-rz="doplnit-cennik" className="font-bold text-accent-ink underline-offset-2 hover:underline">
                    Doplniť cenník
                  </Link>
                </>
              )}
            </p>
            {pata && <div className="-mx-2.5 flex flex-wrap gap-1">{pata}</div>}
          </TichyBlok>
        ) : (
          <TabulkaPoloziek
            nazov={`Položky – ${aktivny.nazov}`}
            ine={obsah.ine}
            karty={karty}
            ciel={ciel}
            spolocne={spolocne}
            nahlad={nahlad}
            interne={interne}
            pata={pata}
            rz="tabulka-poloziek"
            className={odstupObsahu}
          />
        )}

        <DialogPodrobnosti spolocne={spolocne} />
        {dialog === 'hladanie' && <HladanieVCenniku spolocne={spolocne} onZavri={() => setDialog(null)} />}
        {dialog === 'vlastna' && <VlastnaPolozka ciel={ciel} prirazka={modul.prirazka} onZavri={() => setDialog(null)} />}
        {otvorenaZostava && <PanelZostavy key={otvorenaZostava.id} zostava={otvorenaZostava} onZavri={() => nastavZostavu(null)} onPridana={poPridaniZostavy} />}
      </Stranka>
      <SpodnaListaSkladania />
    </>
  )
}

/**
 * Vypnutý konfigurátor (priama adresa, bočný panel alebo vypnutie agentom na jeho obrazovke): jedna veta, „Zapnúť“ (tá
 * istá operácia ako dlaždica v kroku 1 a prepínač v Ponuke – s oznamom „Zapnuté: Svietidlá · Vrátiť“ pri spodnej lište
 * obrazovky, ktorá sa otvorí, kolo k23 a-C5) alebo späť na krok 1; Čitateľ iba späť. Jedno slovo „vypnutý“ ako krok 1
 * a Ponuka. Dole
 * spodná lišta ako pri ostatných konfigurátoroch (kolo k22 C6): Späť na predošlý zapnutý konfigurátor (inak Výmery)
 * a hlavné „Ďalej: Okná“ – ďalší zapnutý v poradí modulov, inak Ponuka. Hlavné tlačidlo je iba Ďalej (Zapnúť je
 * vedľajšie – jedno hlavné tlačidlo na obrazovke).
 */
export function VypnutyKonfigurator() {
  const obchod = useObchod()
  const { kod, katalog, upravy } = useKonfigurator()
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const { predosly, dalsi } = susediaKonfiguratora(kod, moduly, poradie)
  return (
    <>
      <Stranka>
        <HlavickaRamu kontext={`${cisloKonfiguratora(katalog.cislo)} ${katalog.nazov}`}>
          <div className="flex min-w-0 items-start gap-3.5">
            <IkonaKonfiguratora cislo={katalog.cislo} velkost="lg" ticha className="mt-0.5" />
            <div className="min-w-0">
              <h1 tabIndex={-1} data-rz="nadpis-kroku" className={TRIEDA_NADPISU}>
                Tento konfigurátor je vypnutý
              </h1>
              <p className="mt-1.5 text-base font-medium text-ink-2">Jeho položky nepôjdu do ponuky. Zapnite ho, ak ho chcete skladať.</p>
            </div>
          </div>
        </HlavickaRamu>
        <div className="mt-6 flex flex-wrap gap-2">
          {upravy && (
            <Button
              variant="secondary"
              data-rz="zapnut-konfigurator"
              onClick={() => {
                // oznam s Vrátiť ako pri vypnutí – v obchode, lebo obrazovka sa zmení na konfigurátor (kolo k23 a-C5)
                if (obchod.vykonaj(zmenaVPonuke(kod, true)).ok) obchod.ohlas(`Zapnuté: ${katalog.nazov}`)
                // obrazovka sa zmení na prvú sekciu – focus na nadpis
                requestAnimationFrame(() => document.querySelector<HTMLElement>(SEL_NADPISU)?.focus())
              }}
            >
              Zapnúť
            </Button>
          )}
          <ButtonLink href={TRASY.konfiguratory} variant={upravy ? 'quiet' : 'secondary'}>
            Späť na krok 1
          </ButtonLink>
        </div>
      </Stranka>
      <SpodnaLista
        spat={{ href: predosly ? adresaSkladania(predosly, { krok: POSLEDNY_KROK }) : TRASY.vymery, rz: 'spat-kroku' }}
        dalej={{
          href: dalsi ? adresaSkladania(dalsi) : TRASY.ponuka,
          text: textDalej(dalsi ? { druh: 'konfigurator', kod: dalsi } : { druh: 'ponuka' }, []),
          rz: 'dalej-kroku',
        }}
      />
    </>
  )
}
