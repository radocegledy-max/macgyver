'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { eur, plural } from '@/lib/kalkulacia/format'
import { cisloKonfiguratora, zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { modulPodlaKodu, TRASY } from '@/lib/moduly'
import { klucZCesty, trasaSpravy, type KlucSpravy, type SkupinaSpravy } from '@/lib/pohlady/sprava'
import { plytkoRovnake } from '@/lib/store'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { adresaKroku, jeTrasaZakazky, krokPodlaTrasy, KROKY, pocetVyplnenychVymer, stavKroku, textDalsichKonfiguratorov, textKrokuVymery, textVybranych, type CisloKroku, type StavKroku } from './kroky'
import { Logo } from './Logo'
import { PonukaUctu, type PouzivatelRamu } from './PonukaUctu'
import { IKONA_SKUPINY_SPRAVY, KLUCOVE_SLOVA_MENU, nacitajStavSkupin, tokenyHladania, ulozStavSkupin, zhodaVHladani } from './stromNavigacie'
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

/** Štítok sekcie v svetlom bočnom paneli (Geppetto Apple HIG). */
const STITOK = 'text-[11px] font-bold uppercase tracking-[0.06em] text-panel-ink-2'

/**
 * Bočný panel v štýle Geppetto Apple HIG (`shop-sidebar` + `shop-nav-tree`):
 * 268 px, lepkavý cez celú výšku okna, svetlý povrch (`#F8F8FA`, v tmavom režime `#18191F`) s vlasovou pravou hranou.
 * Mimo zákazky ukazuje pripnuté položky (`Dashboard`, `Zákazky`, `Správa`), okamžité vyhľadávanie v menu a rozbaľovací
 * strom skupín Správy; v zákazke zobrazuje postup 4 krokov, zapnuté konfigurátory s cenami a kartu „Zákazka spolu“.
 */
export function BocnyPanel(props: BocnyPanelProps) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  return (
    <header
      data-rz="bocny-panel"
      data-stav={jeTrasaZakazky(cesta) && zakazka !== null ? 'zakazka' : 'mimo'}
      className="sticky top-0 hidden h-dvh w-[268px] shrink-0 flex-col self-start overflow-hidden border-r border-panel-line bg-panel px-3.5 py-4 text-panel-ink lg:flex lg:max-xl:group-data-[agent=otvoreny]/ram:hidden"
    >
      <ObsahPanela {...props} />
    </header>
  )
}

/**
 * Obsah bočného panela (desktop aj mobilná zásuvka v zákazke): logo MacGyver by Správcovia, navigácia
 * (mimo zákazky Geppetto stromové menu s hľadaním, v zákazke 4 kroky + konfigurátory) a spodný blok účtu.
 */
export function ObsahPanela({ sprava, pouzivatel, zakazka }: BocnyPanelProps) {
  const cesta = usePathname()
  const shell = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && shell.zakazka !== null
  return (
    <div className="flex min-h-0 flex-1 flex-col max-lg:min-h-fit">
      <div className="px-1.5">
        <Logo className="self-start" />
      </div>
      {vZakazke ? <NavigaciaZakazky zakazka={zakazka} cesta={cesta} /> : <NavigaciaMimo sprava={sprava} cesta={cesta} />}
      <div data-rz="spodok-panela" className="mt-auto shrink-0 border-t border-panel-line pt-3">
        {vZakazke && <ZakazkaSpolu />}
        <div className={vZakazke ? 'mt-3' : undefined}>
          <PonukaUctu pouzivatel={pouzivatel} />
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Mimo zákazky: Geppetto `shop-nav-tree` (pripnuté položky + živé hľadanie + rozbaľovacie stromové skupiny)
// ---------------------------------------------------------------------------------------------------------------

function NavigaciaMimo({ sprava, cesta }: { sprava: readonly SkupinaMenuSpravy[]; cesta: string }) {
  const naDashboarde = cesta === TRASY.dashboard
  const naZakazkach = cesta === TRASY.zakazky || cesta.startsWith(`${TRASY.zakazky}/`) || cesta === TRASY.novy
  const naProjektoch = cesta === TRASY.projekty || cesta.startsWith(`${TRASY.projekty}/`)
  const naDiktatore = cesta === TRASY.diktator || cesta.startsWith(`${TRASY.diktator}/`)
  const naSpraveHub = cesta === TRASY.sprava
  const vSprave = naSpraveHub || cesta.startsWith(`${TRASY.sprava}/`)
  const [dopyt, setDopyt] = useState('')
  const tokeny = useMemo(() => tokenyHladania(dopyt), [dopyt])

  const pripnute = useMemo(
    () => [
      { kluc: 'dashboard', nazov: 'Dashboard', href: TRASY.dashboard, ikona: 'domov' as const, aktivna: naDashboarde, ciastocna: false },
      { kluc: 'zakazky', nazov: 'Zákazky', href: TRASY.zakazky, ikona: 'zoznam' as const, aktivna: cesta === TRASY.zakazky, ciastocna: naZakazkach && cesta !== TRASY.zakazky },
      { kluc: 'projekty', nazov: 'Rozsiahle projekty', href: TRASY.projekty, ikona: 'budova' as const, aktivna: cesta === TRASY.projekty, ciastocna: naProjektoch && cesta !== TRASY.projekty },
      { kluc: 'diktator', nazov: 'Diktátor', href: TRASY.diktator, ikona: 'kalendar' as const, aktivna: naDiktatore, ciastocna: false },
      ...(sprava.length > 0
        ? [{ kluc: 'sprava', nazov: 'Správa', href: TRASY.sprava, ikona: 'nastroj' as const, aktivna: naSpraveHub, ciastocna: vSprave && !naSpraveHub }]
        : []),
    ],
    [cesta, naDashboarde, naProjektoch, naDiktatore, naSpraveHub, naZakazkach, sprava.length, vSprave],
  )

  const viditelnePripnute = useMemo(
    () => pripnute.filter((p) => zhodaVHladani(`${p.nazov} ${KLUCOVE_SLOVA_MENU[p.kluc] ?? ''}`, tokeny)),
    [pripnute, tokeny],
  )

  return (
    <nav aria-label="Hlavná navigácia" data-rz="navigacia-panela" className="-mx-1 mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto px-1 pb-3">
      {/* Pripnuté hlavné sekcie (Geppetto .nav-pinned) */}
      {viditelnePripnute.length > 0 && (
        <ul className="flex flex-col gap-0.5" role="list" aria-label="Rýchly prístup">
          {viditelnePripnute.map((p) => (
            <li key={p.kluc}>
              <Link
                href={p.href}
                data-ui="nav-item"
                aria-current={p.aktivna ? 'page' : undefined}
                className={polozkaPripnuta(p.aktivna ? 'stranka' : p.ciastocna ? 'cast' : null)}
              >
                <Icon
                  name={p.ikona}
                  size={17}
                  strokeWidth={1.75}
                  className={cx('shrink-0', p.aktivna ? 'text-na-akcente' : 'text-panel-ink-2')}
                />
                <span className="min-w-0 flex-1 truncate">{p.nazov}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Vyhľadávanie + rozbaľovacie stromové skupiny Správy (zdieľané aj s mobilným Menu › popoverom) */}
      {sprava.length > 0 && (
        <StromMenuSpravy
          sprava={sprava}
          cesta={cesta}
          dopyt={dopyt}
          onDopyt={setDopyt}
          pripnuteZhody={viditelnePripnute}
          oddelitHore
        />
      )}
    </nav>
  )
}

/**
 * Zdieľaný blok Geppetto stromového menu: živé hľadanie (`Hľadať v menu…`) + rozbaľovacie `<details data-nav-group>`
 * skupiny s počtom položiek, otočným chevronom a zvislou vodiacou čiarou vetvy.
 * Používa sa v desktopovom bočnom paneli aj v mobilnom vyskakovacom paneli `Menu ›`.
 */
export function StromMenuSpravy({
  sprava,
  cesta,
  dopyt,
  onDopyt,
  pripnuteZhody = [],
  oddelitHore = false,
  onVyber,
}: {
  sprava: readonly SkupinaMenuSpravy[]
  cesta: string
  dopyt: string
  onDopyt: (hodnota: string) => void
  pripnuteZhody?: readonly { href: string; nazov: string }[]
  oddelitHore?: boolean
  onVyber?: () => void
}) {
  const router = useRouter()
  const id = useId()
  const aktivna = klucZCesty(cesta)
  const tokeny = useMemo(() => tokenyHladania(dopyt), [dopyt])
  const filtruje = tokeny.length > 0
  const [ulozeneSkupiny, setUlozeneSkupiny] = useState<Record<string, boolean>>({})

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronizácia uložených skupín z localStorage po hydratácii
    setUlozeneSkupiny(nacitajStavSkupin())
  }, [])

  const filtrovaneSkupiny = useMemo(
    () =>
      sprava
        .map((s) => {
          const obrazovky = s.obrazovky.filter((o) =>
            zhodaVHladani(`${o.nazov} ${s.nazov} ${KLUCOVE_SLOVA_MENU[o.kluc] ?? ''}`, tokeny),
          )
          const maAktivnu = s.obrazovky.some((o) => o.kluc === aktivna)
          return { ...s, obrazovky, maAktivnu }
        })
        .filter((s) => s.obrazovky.length > 0),
    [sprava, tokeny, aktivna],
  )

  const vsetkyZhodyHref = useMemo(() => {
    const ciele = [
      ...pripnuteZhody.map((p) => p.href),
      ...filtrovaneSkupiny.flatMap((s) => s.obrazovky.map((o) => trasaSpravy(o.kluc as KlucSpravy))),
    ]
    return ciele
  }, [pripnuteZhody, filtrovaneSkupiny])

  const zmenSkupinu = (kluc: string, otvorena: boolean) => {
    if (filtruje) return
    setUlozeneSkupiny((prev) => {
      const dalsie = { ...prev, [kluc]: otvorena }
      ulozStavSkupin(dalsie)
      return dalsie
    })
  }

  return (
    <div className={cx('flex flex-col gap-2', oddelitHore && 'mt-2.5 border-t border-panel-line pt-2.5')}>
      {/* Geppetto .nav-search-wrap */}
      <div className="relative flex items-center">
        <Icon
          name="hladat"
          size={15}
          className="pointer-events-none absolute left-2.5 text-panel-ink-2"
        />
        <input
          type="search"
          value={dopyt}
          onChange={(e) => onDopyt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && dopyt) {
              e.stopPropagation()
              onDopyt('')
            } else if (e.key === 'Enter' && filtruje && vsetkyZhodyHref.length === 1) {
              e.preventDefault()
              const ciel = vsetkyZhodyHref[0]
              if (ciel) {
                onDopyt('')
                onVyber?.()
                router.push(ciel)
              }
            }
          }}
          placeholder="Hľadať v menu…"
          aria-label="Hľadať v menu"
          autoComplete="off"
          data-rz="hladanie-menu"
          className="min-h-11 w-full min-w-0 rounded-[9px] border border-panel-line bg-card-2/80 pl-8 pr-8 text-[15px] text-panel-ink transition-colors duration-150 placeholder:text-panel-ink-2 focus:border-accent focus:bg-card focus:outline-none lg:min-h-[34px] lg:text-[13px]"
        />
        {dopyt && (
          <button
            type="button"
            aria-label="Vymazať hľadanie v menu"
            onClick={() => onDopyt('')}
            className="absolute right-1 grid size-8 place-items-center rounded-[7px] text-panel-ink-2 transition-colors hover:bg-panel-aktivny hover:text-panel-ink lg:size-7"
          >
            <Icon name="zavriet" size={13} />
          </button>
        )}
      </div>

      {/* Geppetto .nav-groups */}
      <div className="flex flex-col gap-0.5" data-rz="menu-spravy">
        {filtrovaneSkupiny.map((s) => {
          const predvoleneOtvorena = Object.prototype.hasOwnProperty.call(ulozeneSkupiny, s.kluc)
            ? Boolean(ulozeneSkupiny[s.kluc])
            : s.maAktivnu || s.kluc === 'firma'
          const otvorena = filtruje ? true : s.maAktivnu || predvoleneOtvorena
          return (
            <details
              key={s.kluc}
              data-nav-group={s.kluc}
              open={otvorena}
              onToggle={(e) => zmenSkupinu(s.kluc, e.currentTarget.open)}
              className="min-w-0"
            >
              <summary
                data-ui="nav-item"
                className={cx(
                  'flex min-h-11 list-none items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13.5px] font-bold transition-colors duration-150 select-none hover:bg-panel-aktivny lg:text-[13px]',
                  s.maAktivnu ? 'bg-accent-soft text-panel-ink' : 'text-panel-ink',
                )}
              >
                <Icon
                  name={IKONA_SKUPINY_SPRAVY[s.kluc]}
                  size={16}
                  strokeWidth={1.75}
                  className={cx('shrink-0', s.maAktivnu ? 'text-panel-accent' : 'text-panel-ink-2')}
                />
                <span className="min-w-0 flex-1 truncate">{s.nazov}</span>
                <span className="shrink-0 rounded-full bg-card-2 px-1.5 py-0.5 text-[11px] font-bold leading-none text-panel-ink-2 num">
                  {s.obrazovky.length}
                </span>
                <span
                  aria-hidden="true"
                  data-nav-chevron=""
                  className="grid size-4 shrink-0 place-items-center text-panel-ink-2 transition-transform duration-150"
                >
                  <Icon name="chevron" size={13} strokeWidth={2.2} />
                </span>
              </summary>
              <ul
                aria-labelledby={`${id}-${s.kluc}`}
                className="mb-1.5 ml-3.5 mt-0.5 flex flex-col gap-0.5 border-l-[1.5px] border-panel-line pl-2.5"
              >
                {s.obrazovky.map((o) => {
                  const zapnuta = o.kluc === aktivna
                  return (
                    <li key={o.kluc}>
                      <Link
                        href={trasaSpravy(o.kluc as KlucSpravy)}
                        data-ui="nav-leaf"
                        aria-current={zapnuta ? 'page' : undefined}
                        onClick={onVyber}
                        className={polozkaVetvy(zapnuta)}
                      >
                        <span className="min-w-0 flex-1 truncate">{o.nazov}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })}
      </div>

      {filtruje && vsetkyZhodyHref.length === 0 && (
        <p className="rounded-[9px] bg-card-2 px-3 py-2.5 text-[12.5px] font-medium text-panel-ink-2">
          Žiadna položka v menu nezodpovedá hľadaniu.
        </p>
      )}
    </div>
  )
}

function polozkaPripnuta(stav: 'stranka' | 'cast' | null): string {
  return cx(
    'flex min-h-11 items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-[14px] transition-colors duration-150 lg:text-[13.5px]',
    stav === 'stranka'
      ? 'bg-accent font-bold text-na-akcente'
      : stav === 'cast'
        ? 'bg-accent-soft font-bold text-panel-accent hover:bg-panel-aktivny'
        : 'font-semibold text-panel-ink hover:bg-panel-aktivny',
  )
}

function polozkaVetvy(aktivna: boolean): string {
  return cx(
    'flex min-h-11 items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-[14px] transition-colors duration-150 lg:text-[13px]',
    aktivna
      ? 'bg-accent font-bold text-na-akcente'
      : 'font-medium text-panel-ink-2 hover:bg-panel-aktivny hover:text-panel-ink',
  )
}

// ---------------------------------------------------------------------------------------------------------------
// V zákazke: číslo a názov, 4 kroky, konfigurátory (Geppetto svetlý pracovný panel)
// ---------------------------------------------------------------------------------------------------------------

function NavigaciaZakazky({ zakazka, cesta }: { zakazka: ZakazkaPanela | null; cesta: string }) {
  const shell = useUdajeShellu()
  const aktivny = krokPodlaTrasy(cesta) ?? 1
  const z = shell.zakazka
  return (
    <>
      <Link
        href={TRASY.zakazky}
        data-rz="spat-na-zakazky"
        className="mt-3 inline-flex min-h-9 items-center gap-1 self-start rounded-lg px-2 text-[13px] font-semibold text-panel-ink-2 transition-colors duration-150 hover:bg-panel-aktivny hover:text-panel-ink"
      >
        <Icon name="chevron" size={14} strokeWidth={2.4} className="rotate-180" />
        Zákazky
      </Link>
      <div className="mt-1.5 shrink-0 rounded-xl border border-panel-line bg-card px-3 py-2.5">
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
              className="mt-1 block rounded-md text-[14.5px] font-bold leading-[1.3] text-panel-ink [overflow-wrap:anywhere] hover:text-accent hover:underline hover:underline-offset-2"
            >
              {z.nazov}
            </Link>
          ) : (
            <p data-rz="nazov-zakazky" className="mt-1 text-[14.5px] font-bold leading-[1.3] text-panel-ink [overflow-wrap:anywhere]">
              {z.nazov}
            </p>
          ))}
        {z?.oznacenie && <p className="mt-0.5 text-xs font-bold text-panel-accent">{z.oznacenie}</p>}
        <UpravovaliAj zakazkaId={zakazka?.id ?? null} className="mt-1 text-xs font-medium leading-[1.35] text-panel-ink-2" />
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
  const udaje: Record<CisloKroku, string> = { 1: textVybranych(vybranych), 2: textKrokuVymery(miestnosti, vyplnenych), 3: '', 4: '', 5: '' }
  return (
    <nav aria-label="Postup zákazky" data-rz="kroky-panela" className="-mx-1 mt-4 flex min-h-0 flex-1 flex-col px-1 pb-3 max-lg:min-h-fit">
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
                data-ui="nav-item"
                className={cx(
                  'flex min-h-11 shrink-0 items-center gap-2.5 rounded-[8px] px-2 text-[13.5px] transition-colors duration-150',
                  stav === 'aktualny'
                    ? 'bg-accent-soft font-extrabold text-panel-ink'
                    : stav === 'hotovy'
                      ? 'font-semibold text-panel-ink hover:bg-panel-aktivny'
                      : 'font-medium text-panel-ink-2 hover:bg-panel-aktivny hover:text-panel-ink',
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

/** Kruh kroku (24 px): hotový = jemná akcentová s fajkou, aktuálny = plný akcent, budúci = jemný obrys. */
export function KruhKroku({ cislo, stav, className }: { cislo: CisloKroku; stav: StavKroku; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'grid size-6 shrink-0 place-items-center rounded-full text-xs font-extrabold num',
        stav === 'hotovy'
          ? 'bg-accent-soft text-accent-ink'
          : stav === 'aktualny'
            ? 'bg-panel-kruh text-white'
            : 'text-panel-ink-2 shadow-[inset_0_0_0_1.5px_var(--color-panel-buduci)]',
        className,
      )}
    >
      {stav === 'hotovy' ? <Icon name="fajka" size={12} strokeWidth={3.2} /> : cislo}
    </span>
  )
}

/**
 * Zapnuté konfigurátory pod krokom Skladanie (v poradí zákazky) s Geppetto stromovou zvislou vodiacou čiarou.
 */
function KonfiguratoryPanela({ cesta }: { cesta: string }) {
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const sumy = useVysledok((v) => Object.fromEntries(Object.entries(v.moduly).map(([kod, m]) => [kod, m.pocetPoloziek > 0 ? m.predaj.zaokruhlene : null])), plytkoRovnake)
  const zapnute = useMemo(() => zapnuteKonfiguratory(moduly, poradie), [moduly, poradie])
  const aktualny = krokPodlaTrasy(cesta) === 3 ? decodeURIComponent(cesta.slice('/modul/'.length).split('/')[0] ?? '') : null
  const zoznam = useRef<HTMLUListElement>(null)
  const [dalsie, setDalsie] = useState(false)
  const [pretece, setPretece] = useState(false)
  const [skrytych, setSkrytych] = useState(0)
  useEffect(() => {
    const z = zoznam.current
    if (!z) return
    const over = () => {
      setDalsie(z.scrollTop + z.clientHeight < z.scrollHeight - 2)
      setPretece(z.scrollHeight > z.clientHeight + 1)
      const spodok = z.scrollTop + z.clientHeight + 1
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
  useEffect(() => {
    const z = zoznam.current
    const a = z?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!z || !a) return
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
          'relative -mr-1 mb-1 ml-4 mt-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto overscroll-contain border-l-[1.5px] border-panel-line pl-2 pr-1 [scrollbar-color:var(--color-panel-buduci)_transparent] [scrollbar-width:thin] max-lg:min-h-fit max-lg:overflow-visible',
          dalsie && '[mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]',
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
                data-ui="nav-leaf"
                title={nazov}
                className={cx(
                  'flex min-h-11 items-center justify-between gap-2 rounded-[8px] px-2 py-1 text-[13px] transition-colors duration-150',
                  je
                    ? 'bg-accent font-bold text-na-akcente'
                    : 'font-medium text-panel-ink hover:bg-panel-aktivny',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {cislo !== undefined && <IkonaKonfiguratora cislo={cislo} velkost="xs" aktivna={je} />}
                  <span className="flex min-w-0 items-baseline gap-1">
                    {cislo !== undefined && (
                      <span className={cx('shrink-0 text-[11px] font-extrabold num', je ? 'text-na-akcente/90' : 'text-panel-ink-2')}>
                        {cisloKonfiguratora(cislo)}
                      </span>
                    )}
                    <span className="min-w-0 truncate">{nazov}</span>
                  </span>
                </span>
                {suma !== null ? (
                  <span className={cx('shrink-0 text-xs font-bold num', je ? 'text-na-akcente' : 'text-panel-ink')}>
                    {eur(suma)}
                  </span>
                ) : (
                  <span className={cx('shrink-0 text-xs', je ? 'text-na-akcente/80' : 'text-panel-ink-2')}>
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
        <p aria-hidden="true" data-rz="dalsie-konfiguratory" className="mb-1 ml-6 h-5 shrink-0 text-xs font-medium leading-5 text-panel-ink-2">
          {textDalsichKonfiguratorov(skrytych)}
        </p>
      )}
    </>
  )
}

/**
 * „Zákazka spolu“ na spodku panela v štýle Geppetto `.summary` karty s hornou akcentovou linkou.
 */
function ZakazkaSpolu() {
  const { sumy } = useUdajeShellu()
  const poloziek = useVysledok((v) => Object.values(v.moduly).reduce((n, m) => n + (m.zapnuty ? m.pocetPoloziek : 0), 0))
  if (!sumy) return null
  return (
    <div data-rz="zakazka-spolu" className="rounded-xl border border-panel-line border-t-[3px] border-t-accent bg-card px-3.5 py-2.5">
      <p className="text-[11px] font-bold uppercase tracking-[0.05em] text-panel-ink-2">Zákazka spolu</p>
      <p className="mt-0.5 text-[24px] font-extrabold leading-[1.2] tracking-[-0.02em] text-panel-ink num">{eur(sumy.bezDph)}</p>
      <p className="mt-0.5 text-xs font-medium text-panel-ink-2">
        {sumy.platitelDph ? 'bez DPH · ' : ''}
        {plural(poloziek, 'položka', 'položky', 'položiek')}
      </p>
    </div>
  )
}
