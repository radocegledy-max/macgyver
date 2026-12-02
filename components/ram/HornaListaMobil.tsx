'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { TRASY } from '@/lib/moduly'
import { KruhKroku, ObsahPanela, type BocnyPanelProps } from './BocnyPanel'
import { adresaKroku, jeTrasaZakazky, krokPodlaTrasy, KROKY, stavKroku, type CisloKroku } from './kroky'
import { Logo } from './Logo'
import { UpravovaliAj } from './UpravovaliAj'
import { usePrvyKonfigurator } from './useKrokyZakazky'

/** Šírka, od ktorej je bočný panel (lg, 1 024 px) – zásuvka sa pri nej zavrie. */
const SIRKA_PANELA = '(min-width: 64rem)'

/**
 * Horná lišta pod 1 024 px (Vzhľad B §3 Mobil): bočný panel sa zmení na tmavú lištu – logo, v zákazke názov zákazky
 * (→ údaje zákazky) a tlačidlo ☰ **Otvoriť menu**, ktoré vysunie obsah bočného panela ako zásuvku **Menu** cez celú
 * výšku (modálny `<dialog>`: pasca focusu, Esc, klik vedľa a návrat focusu na tlačidlo; nie „Ponuka“ – to je krok 4,
 * kolo k24 b-C9). Pod lištou v zákazke tenký pás štyroch krokov (`PasKrokov`). Od 1 024 px sa nekreslí (`lg:hidden`).
 */
export function HornaListaMobil(props: BocnyPanelProps) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && zakazka !== null
  const [otvorena, setOtvorena] = useState(false)
  const tlacidlo = useRef<HTMLButtonElement>(null)

  // prechod na inú obrazovku zásuvku zavrie (aj Späť v prehliadači)
  const [poslednaCesta, setPoslednaCesta] = useState(cesta)
  if (cesta !== poslednaCesta) {
    setPoslednaCesta(cesta)
    if (otvorena) setOtvorena(false)
  }

  // od 1 024 px je panel vedľa obsahu – zásuvka nemá zmysel
  useEffect(() => {
    if (!otvorena) return
    const m = window.matchMedia(SIRKA_PANELA)
    const zmena = () => {
      if (m.matches) setOtvorena(false)
    }
    m.addEventListener('change', zmena)
    return () => m.removeEventListener('change', zmena)
  }, [otvorena])

  const naDashboarde = cesta === TRASY.dashboard
  const naZakazkach = cesta === TRASY.zakazky || cesta.startsWith(`${TRASY.zakazky}/`) || cesta === TRASY.novy
  const vSprave = cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)
  const naUcte = cesta === TRASY.ucet || cesta.startsWith(`${TRASY.ucet}/`)

  return (
    <>
      <header data-rz="horna-lista" data-stav={vZakazke ? 'zakazka' : 'mimo'} className="sticky top-0 z-30 bg-panel pt-[env(safe-area-inset-top)] text-panel-ink lg:hidden">
        <div className="flex min-h-14 items-center gap-2 px-4 md:px-6">
          <Logo />
          {vZakazke && zakazka && (
            <span className="min-w-0 flex-1 border-l border-panel-line pl-3">
              {props.zakazka ? (
                <Link
                  href={TRASY.zakazka(props.zakazka.id)}
                  data-rz="nazov-zakazky"
                  title="Údaje zákazky"
                  className="flex min-h-11 min-w-0 items-center rounded-md text-[14px] font-bold text-white focus-visible:outline-panel-accent"
                >
                  <span className="truncate">{zakazka.nazov}</span>
                </Link>
              ) : (
                <span data-rz="nazov-zakazky" className="block truncate text-[14px] font-bold text-white">
                  {zakazka.nazov}
                </span>
              )}
            </span>
          )}
          <button
            ref={tlacidlo}
            type="button"
            data-rz="otvorit-panel"
            aria-haspopup="dialog"
            aria-expanded={otvorena}
            onClick={() => setOtvorena(true)}
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-panel-ink transition-colors duration-150 hover:bg-panel-aktivny hover:text-white focus-visible:outline-panel-accent"
          >
            <Icon name="menu" />
            <span className="sr-only">Otvoriť menu</span>
          </button>
        </div>
        {/* kto zákazku pred chvíľou upravoval (kolo k23 a-A3) – tichý riadok pod názvom zákazky na celú šírku lišty */}
        {vZakazke && <UpravovaliAj zakazkaId={props.zakazka?.id ?? null} className="-mt-1 px-4 pb-2 text-xs font-semibold leading-[1.35] text-panel-ink-2 md:px-6" />}
        {vZakazke && <PasKrokov />}
      </header>

      {/* iOS spodný dok (Jozef HIG: max 4 jednoslovné miesta v dosahu palca, priesvitný povrch, skrytý v krokoch zákazky kde je SpodnaLista) */}
      {!vZakazke && (
        <nav
          aria-label="Spodná navigácia"
          data-rz="spodny-dok"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line sklo pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <ul className="mx-auto grid max-w-lg grid-cols-4 px-2 py-1">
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
                aria-expanded={otvorena}
                onClick={() => setOtvorena(true)}
                className={cx(triedaDoku(otvorena), 'w-full')}
              >
                <Icon name="menu" size={20} strokeWidth={otvorena ? 2.2 : 1.75} />
                <span>Menu</span>
              </button>
            </li>
          </ul>
        </nav>
      )}

      {otvorena && (
        <Zasuvka
          onZavri={() => {
            setOtvorena(false)
            tlacidlo.current?.focus({ preventScroll: true })
          }}
          onOdkaz={() => setOtvorena(false)}
        >
          <ObsahPanela {...props} />
        </Zasuvka>
      )}
    </>
  )
}

function triedaDoku(aktivna: boolean): string {
  return cx(
    'flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition-colors duration-150',
    aktivna ? 'text-accent' : 'text-ink-2 hover:text-ink',
  )
}

/**
 * Zásuvka s obsahom bočného panela: modálny `<dialog>` vľavo cez celú výšku (najviac 320 px). Klik na odkaz v nej ju
 * zavrie (`onOdkaz` – aj odkaz na práve otvorenú obrazovku).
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
      className="m-0 h-dvh max-h-none w-[min(320px,calc(100vw-48px))] max-w-none overflow-visible bg-transparent p-0 text-panel-ink backdrop:bg-[rgb(14_16_32/0.55)]"
    >
      <div data-rz="bocny-panel" data-zasuvka="" className="relative flex h-full flex-col overflow-y-auto bg-panel px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] shadow-[0_0_48px_rgb(0_0_0/0.35)]">
        <button
          type="button"
          data-autofocus
          aria-label="Zavrieť menu"
          onClick={onZavri}
          className="absolute right-3 top-5 z-10 grid size-11 place-items-center rounded-xl text-panel-ink transition-colors duration-150 hover:bg-panel-aktivny hover:text-white focus-visible:outline-panel-accent"
        >
          <Icon name="zavriet" />
        </button>
        {children}
      </div>
    </dialog>
  )
}

/**
 * Tenký pás štyroch krokov pod hornou lištou na mobile (Vzhľad B §3): kruhy krokov spojené linkou, aktuálny s názvom
 * (ostatné majú názov pre čítačku). Ten istý stav krokov ako bočný panel; „Skladanie“ vedie na prvý zapnutý konfigurátor.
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
                  'flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-1 text-[13px] focus-visible:outline-panel-accent',
                  stav === 'aktualny' ? 'font-extrabold text-white' : 'font-semibold text-panel-ink',
                )}
              >
                <KruhKroku cislo={k.cislo} stav={stav} />
                <span className={stav === 'aktualny' ? 'whitespace-nowrap' : 'sr-only'}>
                  <span className="sr-only">Krok {k.cislo}: </span>
                  {k.nazov}
                  {stav === 'hotovy' && <span className="sr-only"> (hotový)</span>}
                </span>
              </Link>
              {i < KROKY.length - 1 && <span aria-hidden="true" className="mx-1 h-px min-w-3 flex-1 bg-panel-line" />}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
