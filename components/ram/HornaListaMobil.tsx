'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { TRASY } from '@/lib/moduly'
import { KruhKroku, ObsahPanela, StromMenuSpravy, type BocnyPanelProps } from './BocnyPanel'
import { adresaKroku, jeTrasaZakazky, krokPodlaTrasy, KROKY, stavKroku, type CisloKroku } from './kroky'
import { Logo } from './Logo'
import { PonukaUctu } from './PonukaUctu'
import { UpravovaliAj } from './UpravovaliAj'
import { usePrvyKonfigurator } from './useKrokyZakazky'

/** Šírka, od ktorej je bočný panel (lg, 1 024 px) – zásuvka / vyskakovacie menu sa pri nej zavrie. */
const SIRKA_PANELA = '(min-width: 64rem)'

/**
 * Svetlá mobilná a tabletová navigácia v štýle Geppetto (`<= 1023px`, Ceco A2):
 * - Lepkavá svetlá horná lišta (`bg-panel border-b border-panel-line`) s bezpečným iOS Dynamic Island odsadením:
 *   1. riadok: Logo MacGyver by Správcovia vľavo + kompaktný chip účtu vpravo (alebo v zákazke názov + tlačidlo ☰);
 *   2. riadok mimo zákazky: Geppetto `nav-top-bar` – horizontálne pripnuté záložky (`Dashboard`, `Zákazky`, `Správa`)
 *      + tlačidlo **`Menu ›`** vpravo, ktoré otvára vyskakovací biely stromový panel s vyhľadávaním;
 *   2. riadok v zákazke: svetlý 4-krokový pás (`PasKrokov`).
 * - Dole mimo krokov zákazky čistý svetlý iOS spodný dok (`Domov · Zákazky · Správa · Menu`) s aktívnou tónovanou pilulkou.
 */
export function HornaListaMobil(props: BocnyPanelProps) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && zakazka !== null
  const [otvorenaZasuvka, setOtvorenaZasuvka] = useState(false)
  const [otvorenyPopover, setOtvorenyPopover] = useState(false)
  const [dopytMenu, setDopytMenu] = useState('')
  const tlacidloZasuvky = useRef<HTMLButtonElement>(null)
  const popoverObal = useRef<HTMLDivElement>(null)

  // prechod na inú obrazovku zavrie otvorené menu (aj Späť v prehliadači)
  const [poslednaCesta, setPoslednaCesta] = useState(cesta)
  if (cesta !== poslednaCesta) {
    setPoslednaCesta(cesta)
    if (otvorenaZasuvka) setOtvorenaZasuvka(false)
    if (otvorenyPopover) setOtvorenyPopover(false)
  }

  // od 1 024 px je pevný bočný panel – mobilné menu sa zavrie
  useEffect(() => {
    if (!otvorenaZasuvka && !otvorenyPopover) return
    const m = window.matchMedia(SIRKA_PANELA)
    const zmena = () => {
      if (m.matches) {
        setOtvorenaZasuvka(false)
        setOtvorenyPopover(false)
      }
    }
    m.addEventListener('change', zmena)
    return () => m.removeEventListener('change', zmena)
  }, [otvorenaZasuvka, otvorenyPopover])

  // klik mimo vyskakovacieho stromového panelu Menu › ho zavrie (presne ako Geppetto shopNavBindGlobals)
  useEffect(() => {
    if (!otvorenyPopover) return
    const klik = (e: MouseEvent) => {
      if (popoverObal.current && !popoverObal.current.contains(e.target as Node)) {
        setOtvorenyPopover(false)
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOtvorenyPopover(false)
    }
    document.addEventListener('mousedown', klik)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', klik)
      document.removeEventListener('keydown', esc)
    }
  }, [otvorenyPopover])

  const naDashboarde = cesta === TRASY.dashboard
  const naZakazkach = cesta === TRASY.zakazky || cesta.startsWith(`${TRASY.zakazky}/`) || cesta === TRASY.novy
  const naProjektoch = cesta === TRASY.projekty || cesta.startsWith(`${TRASY.projekty}/`)
  const vSprave = cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)
  const naUcte = cesta === TRASY.ucet || cesta.startsWith(`${TRASY.ucet}/`)

  return (
    <>
      <header
        data-rz="horna-lista"
        data-stav={vZakazke ? 'zakazka' : 'mimo'}
        className="sticky top-0 z-30 border-b border-panel-line bg-panel pt-[env(safe-area-inset-top)] text-panel-ink lg:hidden"
      >
        <div className="flex min-h-[58px] items-center justify-between gap-3 px-4 py-2 md:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Logo kompakt />
            {vZakazke && zakazka && (
              <span className="min-w-0 flex-1 border-l border-panel-line pl-2.5">
                {props.zakazka ? (
                  <Link
                    href={TRASY.zakazka(props.zakazka.id)}
                    data-rz="nazov-zakazky"
                    title="Údaje zákazky"
                    className="flex min-h-11 min-w-0 items-center rounded-md text-[14px] font-bold text-panel-ink"
                  >
                    <span className="truncate">{zakazka.nazov}</span>
                  </Link>
                ) : (
                  <span data-rz="nazov-zakazky" className="block truncate text-[14px] font-bold text-panel-ink">
                    {zakazka.nazov}
                  </span>
                )}
              </span>
            )}
          </div>

          {vZakazke ? (
            <button
              ref={tlacidloZasuvky}
              type="button"
              data-rz="otvorit-panel"
              aria-haspopup="dialog"
              aria-expanded={otvorenaZasuvka}
              onClick={() => setOtvorenaZasuvka(true)}
              className="grid size-11 shrink-0 place-items-center rounded-[10px] border border-panel-line bg-card text-panel-ink transition-colors duration-150 hover:bg-panel-aktivny"
            >
              <Icon name="menu" />
              <span className="sr-only">Otvoriť menu</span>
            </button>
          ) : (
            <PonukaUctu pouzivatel={props.pouzivatel} mobil />
          )}
        </div>

        {/* Riadok 2 mimo zákazky: Geppetto pripnuté záložky + tlačidlo Menu › s vyskakovacím stromom */}
        {!vZakazke && (
          <div ref={popoverObal} className="relative border-t border-panel-line/70 px-4 py-1.5 md:px-6">
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Rýchly prístup"
                className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pr-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <Link
                  href={TRASY.dashboard}
                  aria-current={naDashboarde ? 'page' : undefined}
                  className={triedaPripnutejZalozky(naDashboarde)}
                >
                  <Icon name="domov" size={16} strokeWidth={1.85} />
                  <span>Dashboard</span>
                </Link>
                <Link
                  href={TRASY.zakazky}
                  aria-current={cesta === TRASY.zakazky ? 'page' : undefined}
                  className={triedaPripnutejZalozky(naZakazkach)}
                >
                  <Icon name="zoznam" size={16} strokeWidth={1.85} />
                  <span>Zákazky</span>
                </Link>
                <Link
                  href={TRASY.projekty}
                  aria-current={cesta === TRASY.projekty ? 'page' : undefined}
                  className={triedaPripnutejZalozky(naProjektoch)}
                >
                  <Icon name="budova" size={16} strokeWidth={1.85} />
                  <span>Projekty</span>
                </Link>
                {props.sprava.length > 0 && (
                  <Link
                    href={TRASY.sprava}
                    aria-current={cesta === TRASY.sprava ? 'page' : undefined}
                    className={triedaPripnutejZalozky(vSprave)}
                  >
                    <Icon name="nastroj" size={16} strokeWidth={1.85} />
                    <span>Správa</span>
                  </Link>
                )}
              </div>

              {props.sprava.length > 0 && (
                <button
                  type="button"
                  data-rz="otvorit-panel"
                  aria-expanded={otvorenyPopover}
                  aria-controls="mobilny-strom-menu"
                  onClick={() => setOtvorenyPopover((o) => !o)}
                  className={cx(
                    'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[10px] border px-3 text-[13.5px] font-bold transition-colors duration-150',
                    otvorenyPopover
                      ? 'border-accent-2 bg-accent-soft text-accent-ink'
                      : 'border-panel-line bg-card text-panel-ink hover:bg-panel-aktivny',
                  )}
                >
                  <Icon name="menu" size={16} />
                  <span>Menu</span>
                  <Icon
                    name="chevron"
                    size={13}
                    strokeWidth={2.3}
                    className={cx('transition-transform duration-150', otvorenyPopover && 'rotate-90')}
                  />
                </button>
              )}
            </div>

            {otvorenyPopover && props.sprava.length > 0 && (
              <div
                id="mobilny-strom-menu"
                data-rz="zasuvka-menu"
                className="absolute inset-x-4 top-[calc(100%+6px)] z-50 max-h-[min(72dvh,560px)] overflow-y-auto rounded-[14px] bg-card p-3 tien md:left-auto md:right-6 md:w-[360px]"
              >
                <StromMenuSpravy
                  sprava={props.sprava}
                  cesta={cesta}
                  dopyt={dopytMenu}
                  onDopyt={setDopytMenu}
                  onVyber={() => setOtvorenyPopover(false)}
                />
              </div>
            )}
          </div>
        )}

        {/* V zákazke: kto upravoval + svetlý 4-krokový pás */}
        {vZakazke && <UpravovaliAj zakazkaId={props.zakazka?.id ?? null} className="-mt-1 px-4 pb-2 text-xs font-medium leading-[1.35] text-panel-ink-2 md:px-6" />}
        {vZakazke && <PasKrokov />}
      </header>

      {/* Svetlý iOS spodný dok (Geppetto shop-bottom-nav + Apple HIG 4 položky v dosahu palca) */}
      {!vZakazke && (
        <nav
          aria-label="Spodná navigácia"
          data-rz="spodny-dok"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-panel-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2.5 py-1.5">
            <li>
              <Link
                href={TRASY.dashboard}
                aria-current={naDashboarde ? 'page' : undefined}
                className={triedaDoku(naDashboarde)}
              >
                <Icon name="domov" size={20} strokeWidth={naDashboarde ? 2.2 : 1.75} />
                <span>Domov</span>
              </Link>
            </li>
            <li>
              <Link
                href={TRASY.zakazky}
                aria-current={naZakazkach ? 'page' : undefined}
                className={triedaDoku(naZakazkach)}
              >
                <Icon name="zoznam" size={20} strokeWidth={naZakazkach ? 2.2 : 1.75} />
                <span>Zákazky</span>
              </Link>
            </li>
            {props.sprava.length > 0 ? (
              <li>
                <Link
                  href={TRASY.sprava}
                  aria-current={vSprave ? 'page' : undefined}
                  className={triedaDoku(vSprave)}
                >
                  <Icon name="nastroj" size={20} strokeWidth={vSprave ? 2.2 : 1.75} />
                  <span>Správa</span>
                </Link>
              </li>
            ) : (
              <li>
                <Link
                  href={TRASY.ucet}
                  aria-current={naUcte ? 'page' : undefined}
                  className={triedaDoku(naUcte)}
                >
                  <Icon name="pouzivatel" size={20} strokeWidth={naUcte ? 2.2 : 1.75} />
                  <span>Účet</span>
                </Link>
              </li>
            )}
            <li>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={otvorenaZasuvka}
                onClick={() => setOtvorenaZasuvka(true)}
                className={cx(triedaDoku(otvorenaZasuvka), 'w-full')}
              >
                <Icon name="menu" size={20} strokeWidth={otvorenaZasuvka ? 2.2 : 1.75} />
                <span>Menu</span>
              </button>
            </li>
          </ul>
        </nav>
      )}

      {otvorenaZasuvka && (
        <Zasuvka
          onZavri={() => {
            setOtvorenaZasuvka(false)
            tlacidloZasuvky.current?.focus({ preventScroll: true })
          }}
          onOdkaz={() => setOtvorenaZasuvka(false)}
        >
          <ObsahPanela {...props} />
        </Zasuvka>
      )}
    </>
  )
}

function triedaPripnutejZalozky(aktivna: boolean): string {
  return cx(
    'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13.5px] transition-colors duration-150',
    aktivna
      ? 'bg-accent font-bold text-na-akcente'
      : 'font-semibold text-panel-ink-2 hover:bg-panel-aktivny hover:text-panel-ink',
  )
}

function triedaDoku(aktivna: boolean): string {
  return cx(
    'flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-[10px] border px-1 text-[11.5px] font-bold transition-colors duration-150',
    aktivna
      ? 'border-accent-2 bg-accent-soft text-accent-ink'
      : 'border-transparent text-panel-ink-2 hover:bg-panel-aktivny hover:text-panel-ink',
  )
}

/**
 * Zásuvka s obsahom bočného panela (svetlý Geppetto povrch): modálny `<dialog>` vľavo cez celú výšku.
 */
function Zasuvka({ onZavri, onOdkaz, children }: { onZavri: () => void; onOdkaz: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEsc(true, PRIORITA_ESC.nahlad, onZavri)
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    if (!d.open) d.showModal()
    d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      if (d.open) d.close()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label="Menu"
      data-rz="zasuvka"
      onCancel={(e) => {
        e.preventDefault()
        onZavri()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onZavri()
        else if (e.target instanceof Element && e.target.closest('a[href]')) onOdkaz()
      }}
      className="m-0 h-dvh max-h-none w-[min(320px,calc(100vw-48px))] max-w-none overflow-visible bg-transparent p-0 text-panel-ink backdrop:bg-[rgb(14_16_32/0.45)]"
    >
      <div
        data-rz="bocny-panel"
        data-zasuvka=""
        className="relative flex h-full flex-col overflow-y-auto border-r border-panel-line bg-panel px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] shadow-[0_0_48px_rgb(0_0_0/0.22)]"
      >
        <button
          type="button"
          data-autofocus
          aria-label="Zavrieť menu"
          onClick={onZavri}
          className="absolute right-3 top-4 z-10 grid size-11 place-items-center rounded-[10px] text-panel-ink-2 transition-colors duration-150 hover:bg-panel-aktivny hover:text-panel-ink"
        >
          <Icon name="zavriet" />
        </button>
        {children}
      </div>
    </dialog>
  )
}

/**
 * Tenký svetlý pás štyroch krokov pod hornou lištou v zákazke na mobile.
 */
function PasKrokov() {
  const cesta = usePathname()
  const aktivny = krokPodlaTrasy(cesta) ?? 1
  const prvy = usePrvyKonfigurator()
  return (
    <nav aria-label="Postup zákazky" data-rz="pas-krokov" className="border-t border-panel-line px-2 md:px-4">
      <ol className="flex min-h-11 items-center">
        {KROKY.map((k, i) => {
          const stav = stavKroku(k.cislo, aktivny)
          return (
            <li key={k.cislo} className={cx('flex items-center', i < KROKY.length - 1 && 'flex-1')}>
              <Link
                href={adresaKroku(k.cislo as CisloKroku, prvy)}
                aria-current={stav === 'aktualny' ? 'step' : undefined}
                data-krok={k.cislo}
                data-stav={stav}
                className={cx(
                  'flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-1 text-[13px]',
                  stav === 'aktualny' ? 'min-w-11 font-extrabold text-panel-ink' : 'min-w-9 font-semibold text-panel-ink-2',
                )}
              >
                <KruhKroku cislo={k.cislo} stav={stav} />
                <span className={stav === 'aktualny' ? 'whitespace-nowrap' : 'sr-only'}>
                  <span className="sr-only">Krok {k.cislo}: </span>
                  {k.nazov}
                  {stav === 'hotovy' && <span className="sr-only"> (hotový)</span>}
                </span>
              </Link>
              {i < KROKY.length - 1 && <span aria-hidden="true" className="mx-0.5 h-px min-w-2 flex-1 bg-panel-line" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
