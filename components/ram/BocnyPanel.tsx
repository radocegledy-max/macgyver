'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { Icon, type IconName } from '@/components/ui/Icon'
import { eur, plural } from '@/lib/kalkulacia/format'
import { cisloKonfiguratora, zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { modulPodlaKodu, TRASY } from '@/lib/moduly'
import { klucZCesty, trasaSpravy, type KlucSpravy, type SkupinaSpravy } from '@/lib/pohlady/sprava'
import { plytkoRovnake } from '@/lib/store'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { IKONA_SPRAVY } from './ikonySpravy'
import { adresaKroku, jeTrasaZakazky, krokPodlaTrasy, KROKY, pocetVyplnenychVymer, stavKroku, textDalsichKonfiguratorov, textKrokuVymery, textVybranych, type CisloKroku, type StavKroku } from './kroky'
import { Logo } from './Logo'
import { PonukaUctu, type PouzivatelRamu } from './PonukaUctu'
import { UpravovaliAj } from './UpravovaliAj'
import { usePrvyKonfigurator } from './useKrokyZakazky'

/** Skupina Správy v bočnom paneli (`skupinySpravy(rola)` zo servera – iba obrazovky, ktoré rola vidí). */
export type SkupinaMenuSpravy = { kluc: SkupinaSpravy; nazov: string; obrazovky: readonly { kluc: string; nazov: string }[] }

/** Aktívna zákazka pre panel: id (údaje zákazky) a číslo „2026-003“ (štítok nad názvom). */
export type ZakazkaPanela = { id: string; cislo: string }

export type BocnyPanelProps = {
  /** menu Správy pre rolu (prázdne = rola Správu nevidí – v paneli nie je) */
  sprava: readonly SkupinaMenuSpravy[]
  pouzivatel: PouzivatelRamu
  /** aktívna zákazka (null = žiadna) */
  zakazka: ZakazkaPanela | null
}

/** Focus v tmavom paneli: obrys svetlým akcentom (#A5B4FC – na #0E1020 aj #1C2040 ≥ 3 : 1). */
const FOCUS = 'focus-visible:outline-panel-accent'
/** Štítok skupiny na tmavom (11 px / 800, verzálky, 0,08 em). */
const STITOK = 'text-[11px] font-extrabold uppercase tracking-[0.08em] text-panel-ink-2'

/**
 * Bočný panel Vzhľadu B (§3, predloha `aside.side`): 272 px, celá výška okna, lepkavý, tmavý v oboch režimoch – jediná
 * navigácia aplikácie od 1 024 px (pod 1 024 px je jeho obsah v zásuvke hornej lišty, `HornaListaMobil`). Je to
 * orientačný bod `banner` (logo, navigácia, účet). Obsah kreslí `ObsahPanela`. Pri 1 024 – 1 279 px sa skryje, kým je
 * otvorený panel Agent (miesto dostane obsah – `RamAplikacie`, kolo k18 R5).
 */
export function BocnyPanel(props: BocnyPanelProps) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  return (
    <header
      data-rz="bocny-panel"
      data-stav={jeTrasaZakazky(cesta) && zakazka !== null ? 'zakazka' : 'mimo'}
      className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col self-start overflow-hidden bg-panel px-5 py-6 text-panel-ink lg:flex lg:max-xl:group-data-[agent=otvoreny]/ram:hidden dark:border-r dark:border-panel-line"
    >
      <ObsahPanela {...props} />
    </header>
  )
}

/**
 * Obsah bočného panela (aj v zásuvke na mobile): logo; mimo zákazky Dashboard, Zákazky a Správa (v Správe jej obrazovky v troch
 * skupinách); v zákazke „‹ Zákazky“, číslo a názov zákazky, štyri kroky zvisle so stavom a tichým údajom a pod
 * Skladaním zapnuté konfigurátory so sumou bez DPH; dole „Zákazka spolu“ (v zákazke) a ponuka účtu.
 */
export function ObsahPanela({ sprava, pouzivatel, zakazka }: BocnyPanelProps) {
  const cesta = usePathname()
  const shell = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && shell.zakazka !== null
  // pod 1 024 px je obsah v zásuvke, ktorá sa posúva celá – nič sa nezmenšuje pod obsah (kolo k24 a-C4)
  return (
    <div className="flex min-h-0 flex-1 flex-col max-lg:min-h-fit">
      <Logo className="self-start" />
      {vZakazke ? <NavigaciaZakazky zakazka={zakazka} cesta={cesta} /> : <NavigaciaMimo sprava={sprava} cesta={cesta} />}
      <div data-rz="spodok-panela" className="mt-auto shrink-0 border-t border-panel-line pt-5">
        {vZakazke && <ZakazkaSpolu />}
        <div className={vZakazke ? 'mt-4' : undefined}>
          <PonukaUctu pouzivatel={pouzivatel} />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mimo zákazky: Dashboard, Zákazky, Správa a jej obrazovky (Apple macOS / iOS sidebar)
// ---------------------------------------------------------------------------------------------------------------

function NavigaciaMimo({ sprava, cesta }: { sprava: readonly SkupinaMenuSpravy[]; cesta: string }) {
  const naDashboarde = cesta === TRASY.dashboard
  const naZakazkach = cesta === TRASY.zakazky || cesta.startsWith(`${TRASY.zakazky}/`) || cesta === TRASY.novy
  const vSprave = cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)
  const aktivna = klucZCesty(cesta)
  const id = useId()
  return (
    <nav aria-label="Hlavná navigácia" data-rz="navigacia-panela" className="-mx-1 mt-6 flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-4">
      <ul className="flex flex-col gap-1">
        <li>
          <Link
            href={TRASY.dashboard}
            data-ui="nav-item"
            aria-current={naDashboarde ? 'page' : undefined}
            className={polozkaHlavna(naDashboarde ? 'stranka' : null)}
          >
            <IkonaPanela name="domov" aktivna={naDashboarde} />
            Dashboard
          </Link>
        </li>
        <li>
          <Link
            href={TRASY.zakazky}
            data-ui="nav-item"
            aria-current={cesta === TRASY.zakazky ? 'page' : undefined}
            className={polozkaHlavna(cesta === TRASY.zakazky ? 'stranka' : naZakazkach ? 'cast' : null)}
          >
            <IkonaPanela name="zoznam" aktivna={naZakazkach} />
            Zákazky
          </Link>
        </li>
        {sprava.length > 0 && (
          <li>
            <Link
              href={TRASY.sprava}
              data-ui="nav-item"
              aria-current={cesta === TRASY.sprava ? 'page' : undefined}
              className={polozkaHlavna(cesta === TRASY.sprava ? 'stranka' : vSprave ? 'cast' : null)}
            >
              <IkonaPanela name="nastroj" aktivna={vSprave} />
              Správa
            </Link>
          </li>
        )}
      </ul>
      {vSprave &&
        sprava.map((s) => (
          <div key={s.kluc} className="mt-5">
            <p id={`${id}-${s.kluc}`} className={cx(STITOK, 'px-2.5 pb-1.5')}>
              {s.nazov}
            </p>
            <ul aria-labelledby={`${id}-${s.kluc}`} className="flex flex-col gap-0.5" data-rz="menu-spravy">
              {s.obrazovky.map((o) => {
                const zapnuta = o.kluc === aktivna
                return (
                  <li key={o.kluc}>
                    <Link
                      href={trasaSpravy(o.kluc as KlucSpravy)}
                      data-ui="nav-item"
                      aria-current={zapnuta ? 'page' : undefined}
                      className={polozkaVnorena(zapnuta)}
                    >
                      <IkonaPanela name={IKONA_SPRAVY[o.kluc] ?? 'nastroj'} aktivna={zapnuta} mala />
                      <span className="truncate">{o.nazov}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
    </nav>
  )
}

/** Tónovaný Apple squircle pre položky bočného panela (26×26 r7 hlavné, 22×22 r6 vnorené). */
function IkonaPanela({ name, aktivna, mala = false }: { name: IconName; aktivna: boolean; mala?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid shrink-0 place-items-center transition-colors duration-150',
        mala ? 'size-[22px] rounded-[6px]' : 'size-[26px] rounded-[7px]',
        aktivna ? 'bg-panel-kruh text-white' : 'bg-panel-aktivny/70 text-panel-ink-2',
      )}
    >
      <Icon name={name} size={mala ? 13 : 15} strokeWidth={1.85} />
    </span>
  )
}

/**
 * Hlavná položka mimo zákazky: `stranka` = práve otvorená obrazovka (plocha), `cast` = som v jej časti (údaje zákazky,
 * obrazovka Správy – biely text bez plochy, plochu má vnorená položka), null = inde.
 */
function polozkaHlavna(stav: 'stranka' | 'cast' | null): string {
  return cx(
    'flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 text-[14px] font-bold transition-colors duration-150',
    FOCUS,
    stav === 'stranka' ? 'bg-panel-aktivny text-white' : stav === 'cast' ? 'text-white hover:bg-panel-aktivny' : 'text-panel-ink hover:bg-panel-aktivny hover:text-white',
  )
}

function polozkaVnorena(aktivna: boolean): string {
  return cx(
    'flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 text-[13px] font-semibold transition-colors duration-150',
    FOCUS,
    aktivna ? 'bg-panel-aktivny text-white' : 'text-panel-ink hover:bg-panel-aktivny hover:text-white',
  )
}

// ---------------------------------------------------------------------------------------------------------------
// V zákazke: číslo a názov, kroky, konfigurátory
// ---------------------------------------------------------------------------------------------------------------

function NavigaciaZakazky({ zakazka, cesta }: { zakazka: ZakazkaPanela | null; cesta: string }) {
  const shell = useUdajeShellu()
  const aktivny = krokPodlaTrasy(cesta) ?? 1
  const z = shell.zakazka
  return (
    <>
      <Link href={TRASY.zakazky} data-rz="spat-na-zakazky" className={cx('-ml-1 mt-4 inline-flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-[13px] font-semibold text-panel-ink-2 transition-colors duration-150 hover:text-white', FOCUS)}>
        <Icon name="chevron" size={14} strokeWidth={2.4} className="rotate-180" />
        Zákazky
      </Link>
      <div className="mt-2 shrink-0">
        {zakazka && (
          <p className={STITOK} data-rz="cislo-zakazky-panela">
            Zákazka <span className="num">{zakazka.cislo}</span>
          </p>
        )}
        {z &&
          (zakazka ? (
            <Link
              href={TRASY.zakazka(zakazka.id)}
              data-rz="nazov-zakazky"
              title="Údaje zákazky"
              className={cx('mt-1 block rounded-md text-[15px] font-bold leading-[1.35] text-white [overflow-wrap:anywhere] hover:underline hover:underline-offset-2', FOCUS)}
            >
              {z.nazov}
            </Link>
          ) : (
            <p data-rz="nazov-zakazky" className="mt-1 text-[15px] font-bold leading-[1.35] text-white [overflow-wrap:anywhere]">
              {z.nazov}
            </p>
          ))}
        {z?.oznacenie && <p className="mt-0.5 text-xs font-bold text-panel-accent">{z.oznacenie}</p>}
        {/* kto zákazku pred chvíľou upravoval (kolo k23 a-A3) */}
        <UpravovaliAj zakazkaId={zakazka?.id ?? null} className="mt-1 text-xs font-semibold leading-[1.35] text-panel-ink-2" />
      </div>
      <KrokyZakazky aktivny={aktivny} cesta={cesta} />
    </>
  )
}

function KrokyZakazky({ aktivny, cesta }: { aktivny: CisloKroku; cesta: string }) {
  const prvy = usePrvyKonfigurator()
  const vybranych = useRozpocet((s) => s.rozpocet.moduly.filter((m) => m.zapnuty).length)
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti.length)
  const vyplnenych = useRozpocet((s) => pocetVyplnenychVymer(s.rozpocet.vymery, s.vysledok.vymery.hodnoty))
  const udaje: Record<CisloKroku, string> = { 1: textVybranych(vybranych), 2: textKrokuVymery(miestnosti, vyplnenych), 3: '', 4: '' }
  return (
    <nav aria-label="Postup zákazky" data-rz="kroky-panela" className="-mx-1 mt-6 flex min-h-0 flex-1 flex-col px-1 pb-4 max-lg:min-h-fit">
      <ol className="flex min-h-0 flex-1 flex-col gap-0.5 max-lg:min-h-fit">
        {KROKY.map((k) => {
          const stav = stavKroku(k.cislo, aktivny)
          return (
            <li key={k.cislo} className={k.cislo === 3 ? 'flex min-h-0 shrink flex-col max-lg:min-h-fit' : 'shrink-0'}>
              <Link
                href={adresaKroku(k.cislo, prvy)}
                aria-current={stav === 'aktualny' ? 'step' : undefined}
                data-krok={k.cislo}
                data-stav={stav}
                className={cx(
                  'flex min-h-11 shrink-0 items-center gap-3 rounded-xl text-[14px] transition-colors duration-150 hover:text-white',
                  FOCUS,
                  stav === 'aktualny' ? 'font-extrabold text-white' : stav === 'hotovy' ? 'font-semibold text-panel-ink' : 'font-semibold text-panel-ink-2',
                )}
              >
                <KruhKroku cislo={k.cislo} stav={stav} />
                <span className="min-w-0 flex-1">
                  <span className="sr-only">Krok {k.cislo}: </span>
                  {k.nazov}
                  {stav === 'hotovy' && <span className="sr-only"> (hotový)</span>}
                </span>
                {udaje[k.cislo] && <span className="shrink-0 text-xs font-medium text-panel-ink-2">{udaje[k.cislo]}</span>}
              </Link>
              {k.cislo === 3 && <KonfiguratoryPanela cesta={cesta} />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Kruh kroku (24 px): hotový = #23264A s fajkou #A5B4FC, aktuálny = plný #5B5BF0 s bielym číslom, budúci = obrys. */
export function KruhKroku({ cislo, stav, className }: { cislo: CisloKroku; stav: StavKroku; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold num',
        stav === 'hotovy' ? 'bg-panel-line text-panel-accent' : stav === 'aktualny' ? 'bg-panel-kruh text-white' : 'text-panel-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-panel-buduci)]',
        className,
      )}
    >
      {stav === 'hotovy' ? <Icon name="fajka" size={12} strokeWidth={3.2} /> : cislo}
    </span>
  )
}

/**
 * Zapnuté konfigurátory pod krokom Skladanie (v poradí zákazky): číslo, názov na jednom riadku (skrátený bodkami, celý
 * v `title` a v prístupnom názve), vpravo predaj bez DPH (12 px, tabulárne číslice) alebo „—“ (bez položiek); aktuálny
 * zvýraznený a po otvorení posunutý do výhľadu. Dlhý zoznam sa posúva vo vlastnom boxe (panel ostáva celý viditeľný),
 * kým nie je na konci, spodok boxu jemne prechádza do farby panela a pod boxom je tichý text „a ďalších 11“ (koľko
 * konfigurátorov pod viditeľnou časťou nevidno celých – kolo k19 C5; na konci zoznamu prázdny riadok, aby sa výška
 * boxu pri posune nemenila; čítačka má celý zoznam, text je iba vizuálny).
 *
 * Pod 1 024 px (zásuvka hornej lišty) zoznam nemá vlastný box: rastie s obsahom a posúva sa celá zásuvka, takže
 * „a ďalších N“ nevzniká (kolo k24 a-C4 – pri 18 konfigurátoroch na telefóne nebolo jasné, že sa zoznam posúva).
 */
function KonfiguratoryPanela({ cesta }: { cesta: string }) {
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const sumy = useVysledok((v) => Object.fromEntries(Object.entries(v.moduly).map(([kod, m]) => [kod, m.pocetPoloziek > 0 ? m.predaj.zaokruhlene : null])), plytkoRovnake)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  const aktualny = krokPodlaTrasy(cesta) === 3 ? decodeURIComponent(cesta.slice('/modul/'.length).split('/')[0] ?? '') : null
  const zoznam = useRef<HTMLUListElement>(null)
  // pod zoznamom ešte niečo je (prechod do farby panela) a koľko konfigurátorov pod viditeľnou časťou nevidno celých –
  // po posune, zmene veľkosti a zmene zoznamu
  const [dalsie, setDalsie] = useState(false)
  // zoznam sa posúva – miesto pre „a ďalších N“ je pod ním stále (aj prázdne na konci), aby posun nemenil výšku zoznamu
  const [pretece, setPretece] = useState(false)
  const [skrytych, setSkrytych] = useState(0)
  useEffect(() => {
    const z = zoznam.current
    if (!z) return
    const over = () => {
      setDalsie(z.scrollTop + z.clientHeight < z.scrollHeight - 2)
      setPretece(z.scrollHeight > z.clientHeight + 1)
      const spodok = z.scrollTop + z.clientHeight + 1
      // položky sú v `relative` zozname – offsetTop je od jeho vrchu
      setSkrytych(Array.from(z.children).filter((li) => li instanceof HTMLElement && li.offsetTop + li.offsetHeight > spodok).length)
    }
    over()
    z.addEventListener('scroll', over, { passive: true })
    const pozorovatel = new ResizeObserver(over)
    pozorovatel.observe(z)
    return () => {
      z.removeEventListener('scroll', over)
      pozorovatel.disconnect()
    }
  }, [zapnute.length])
  // aktuálny konfigurátor do výhľadu (iba posun boxu, stránka sa nehýbe) – znova, keď riadok „a ďalších N“ zoznam skráti
  useEffect(() => {
    const z = zoznam.current
    const a = z?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!z || !a) return
    // odkaz je v `relative` zozname – offsetTop je od jeho vrchu
    const hore = a.offsetTop
    if (hore < z.scrollTop || hore + a.offsetHeight > z.scrollTop + z.clientHeight) z.scrollTo({ top: Math.max(0, hore - (z.clientHeight - a.offsetHeight) / 2) })
  }, [aktualny, pretece])
  if (zapnute.length === 0) return null
  return (
    <>
      <ul
        ref={zoznam}
        aria-label="Zapnuté konfigurátory"
        data-rz="konfiguratory-panela"
        data-dalsie={dalsie || undefined}
        className={cx(
          'relative -mr-1 mb-1.5 ml-3 mt-0.5 flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-1 [scrollbar-color:var(--color-panel-buduci)_transparent] [scrollbar-width:thin] max-lg:min-h-fit max-lg:overflow-visible',
          dalsie && '[mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]',
        )}
      >
        {zapnute.map((kod) => {
          const modul = moduly.find((m) => m.kod === kod)
          const cislo = modulPodlaKodu(kod)?.cislo
          const suma = sumy[kod] ?? null
          const je = kod === aktualny
          const nazov = modul?.nazov ?? kod
          return (
            <li key={kod} className="shrink-0">
              <Link
                href={TRASY.modul(kod)}
                aria-current={je ? 'page' : undefined}
                data-konfigurator={kod}
                title={nazov}
                className={cx(
                  'flex min-h-11 items-center justify-between gap-2 rounded-xl py-1.5 pl-2.5 pr-2 text-[13px] font-semibold transition-colors duration-150',
                  FOCUS,
                  je ? 'bg-panel-aktivny text-white' : 'text-panel-ink hover:bg-panel-aktivny hover:text-white',
                )}
              >
                <span className="flex min-w-0 items-baseline gap-1.5">
                  {cislo !== undefined && <span className={cx('shrink-0 font-extrabold num', je ? 'text-panel-accent' : 'text-panel-ink-2')}>{cisloKonfiguratora(cislo)}</span>}
                  <span className="min-w-0 truncate">{nazov}</span>
                </span>
                {suma !== null ? (
                  <span className="shrink-0 text-xs font-bold num">{eur(suma)}</span>
                ) : (
                  <span className="shrink-0 text-xs text-panel-ink-2">
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">bez položiek</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      {pretece && (
        <p aria-hidden="true" data-rz="dalsie-konfiguratory" className="mb-1.5 ml-5 h-5 shrink-0 text-xs font-medium leading-5 text-panel-ink-2">
          {textDalsichKonfiguratorov(skrytych)}
        </p>
      )}
    </>
  )
}

/**
 * „Zákazka spolu“ na spodku panela: suma bez DPH (28 px / 800) a „bez DPH · N položiek“ – živo z obchodu rozpočtu.
 * Firma zákazky nie je platiteľ DPH (kolo k10): suma je celá suma ponuky – iba „N položiek“.
 */
function ZakazkaSpolu() {
  const { sumy } = useUdajeShellu()
  const poloziek = useVysledok((v) => Object.values(v.moduly).reduce((n, m) => n + (m.zapnuty ? m.pocetPoloziek : 0), 0))
  if (!sumy) return null
  return (
    <div data-rz="zakazka-spolu">
      <p className="text-xs font-medium text-panel-ink-2">Zákazka spolu</p>
      <p className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.01em] text-white num">{eur(sumy.bezDph)}</p>
      <p className="text-xs font-medium text-panel-ink-2">
        {sumy.platitelDph ? 'bez DPH · ' : ''}
        {plural(poloziek, 'položka', 'položky', 'položiek')}
      </p>
    </div>
  )
}
