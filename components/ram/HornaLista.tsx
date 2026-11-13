'use client'

import { FocusPoPrechode } from './FocusPoPrechode'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { usePaleta } from '@/components/shell/PaletaProvider'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { eur } from '@/lib/kalkulacia/format'
import { textPoctu } from '@/lib/asistent/pohlad'
import { TRASY } from '@/lib/moduly'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { jeTrasaZakazky } from './kroky'
import { Logo } from './Logo'
import { PolozkyUctuVPalete, PonukaUctu, type PouzivatelRamu } from './PonukaUctu'
import { useAsistentRamu } from './RamKontext'

export type HornaListaProps = {
  /** rola vidí Správu (`vidiSpravu`) */
  sprava: boolean
  pouzivatel: PouzivatelRamu
  /** id aktívnej zákazky (názov zákazky v lište vedie na jej údaje); null = žiadna */
  zakazkaId: string | null
}

/** Tiché tlačidlo lišty: 44 px, text od 1 024 px (inak iba ikona, názov ostáva pre čítačku). Bez farby a plochy –
 * tie dopĺňa `tiche(zapnute)` (dve farby v jednom zozname tried by sa bili). */
const TICHE = 'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2.5 text-[15px] font-semibold transition-colors duration-150 hover:bg-card-2 hover:text-ink disabled:cursor-default disabled:opacity-50'
const tiche = (zapnute = false) => cx(TICHE, zapnute ? 'bg-card-2 text-ink' : 'text-ink-2')

/**
 * Horná lišta (Koncept 3 §3, predloha `header`): 64 px, linka pod ňou, nelepí sa. Logo vedie na Zákazky.
 *
 * - **mimo zákazky** (Zákazky, údaje zákazky, Správa, účet, sprievodca): vpravo Zákazky, Správa (podľa roly) a ponuka
 *   účtu (Môj účet, Tmavý režim, Odhlásiť sa);
 * - **v zákazke** (kroky 1 – 4): vedľa loga názov zákazky (→ údaje zákazky), „Zákazka spolu“ bez DPH (živo z obchodu),
 *   tiché Vrátiť zmenu (Ctrl Z – doterajšie „Späť“ histórie), Asistent s počtom (iba keď ho obrazovka má – konfigurátor)
 *   a Hľadať (Ctrl K, vždy ikonou – lupa). Pod 1 024 px aj Vrátiť zmenu a Asistent iba ikonou (názov ostáva pre
 *   čítačku); pod 768 px názov a suma v druhom riadku.
 *
 * Šírka obalu: 960 px, v Správe 1 200 px (ako obsah).
 */
export function HornaLista({ sprava, pouzivatel, zakazkaId }: HornaListaProps) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && zakazka !== null
  const siroka = cesta.startsWith(TRASY.sprava)
  return (
    <header className="border-b border-line" data-rz="horna-lista" data-stav={vZakazke ? 'zakazka' : 'mimo'}>
      <PolozkyUctuVPalete pouzivatel={pouzivatel} />
      <FocusPoPrechode />
      <div className={cx('mx-auto flex min-h-16 w-full flex-wrap items-center gap-x-3 px-4 md:flex-nowrap md:px-6', siroka ? 'max-w-siroky' : 'max-w-obsah')}>
        <div className="order-1 flex min-h-16 items-center">
          <Logo />
        </div>
        {vZakazke ? <VZakazke zakazkaId={zakazkaId} /> : <MimoZakazky sprava={sprava} pouzivatel={pouzivatel} cesta={cesta} />}
      </div>
    </header>
  )
}

function MimoZakazky({ sprava, pouzivatel, cesta }: { sprava: boolean; pouzivatel: PouzivatelRamu; cesta: string }) {
  const odkaz = (href: string, text: string) => {
    const aktivny = cesta === href || cesta.startsWith(`${href}/`)
    return (
      <Link
        href={href}
        aria-current={aktivny ? 'page' : undefined}
        className={tiche(aktivny)}
      >
        {text}
      </Link>
    )
  }
  return (
    <div className="order-2 ml-auto flex items-center gap-1">
      <nav aria-label="Hlavná navigácia" className="flex items-center gap-1">
        {odkaz(TRASY.zakazky, 'Zákazky')}
        {sprava && odkaz(TRASY.sprava, 'Správa')}
      </nav>
      <PonukaUctu pouzivatel={pouzivatel} />
    </div>
  )
}

function VZakazke({ zakazkaId }: { zakazkaId: string | null }) {
  const { zakazka, sumy } = useUdajeShellu()
  if (!zakazka) return null
  return (
    <>
      {/* názov a suma: od 768 px vedľa loga, pod 768 px v druhom riadku pod logom a tlačidlami */}
      <div className="order-4 flex min-w-0 basis-full items-center gap-x-4 pb-2 md:order-2 md:basis-auto md:flex-1 md:pb-0">
        {zakazkaId ? (
          <Link
            href={TRASY.zakazka(zakazkaId)}
            data-rz="nazov-zakazky"
            title="Údaje zákazky"
            className="flex min-h-11 min-w-0 flex-1 items-center rounded-lg text-[15px] text-ink-2 hover:text-ink hover:underline hover:underline-offset-2"
          >
            <span className="truncate">{zakazka.nazov}</span>
            {zakazka.oznacenie && <span className="shrink-0 font-semibold text-warn-ink">&nbsp;· {zakazka.oznacenie}</span>}
          </Link>
        ) : (
          <span className="min-w-0 flex-1 truncate text-[15px] text-ink-2">{zakazka.nazov}</span>
        )}
        {sumy && (
          <p data-rz="zakazka-spolu" className="ml-auto shrink-0 text-[15px] text-ink-2 num">
            Zákazka spolu <strong className="text-[17px] font-bold text-ink">{eur(sumy.bezDph)}</strong>
            <span className="sr-only"> bez DPH</span>
          </p>
        )}
      </div>
      <div className="order-2 ml-auto flex items-center gap-1 md:order-3 md:ml-0">
        <StavUkladaniaRamu />
        <VratitZmenu />
        <TlacidloAsistenta />
        <TlacidloHladat />
      </div>
    </>
  )
}

/**
 * Stav ukladania obchodu rozpočtu ako atribút pre testy a ďalšie obrazovky (`[data-rz="ukladanie-ramu"][data-stav]`:
 * `ulozene`, `uklada`, `chyba`, `konflikt`, `zamknute`, `stara`, `iba-citanie`) – nič nekreslí; viditeľný stav
 * ukladania má obrazovka (`StavUkladania`).
 */
function StavUkladaniaRamu() {
  const stav = useRozpocet((s) => s.ukladanie.stav)
  return <span hidden data-rz="ukladanie-ramu" data-stav={stav} />
}

/**
 * Vrátiť zmenu (Ctrl Z) – doterajšie tlačidlo histórie „Späť“, premenované (Koncept 3 §3: „Späť“ je krok dozadu).
 * Neaktívne pri prázdnej histórii a mimo režimu úprav. Klávesy Ctrl/Cmd + Z a Ctrl/Cmd + Shift + Z (Znova) obsluhujú
 * obrazovky (useKlavesyHistorie) – správanie sa nemení.
 */
function VratitZmenu() {
  const obchod = useObchod()
  const krokov = useRozpocet((s) => s.historia.spat)
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  return (
    <button
      type="button"
      data-rz="vratit-zmenu"
      onClick={() => obchod.spat()}
      disabled={krokov === 0 || !upravy}
      aria-keyshortcuts="Control+Z Meta+Z"
      title="Vrátiť zmenu (Ctrl Z)"
      className={tiche()}
    >
      <Icon name="vratit" size={18} />
      <span className="sr-only lg:not-sr-only">Vrátiť zmenu</span>
    </button>
  )
}

/** Asistent s počtom upozornení – otvára doterajší panel obrazovky (iba keď ho obrazovka prihlásila, dnes konfigurátor). */
function TlacidloAsistenta() {
  const asistent = useAsistentRamu()
  if (!asistent) return null
  return (
    <button
      type="button"
      data-rz="asistent"
      onClick={asistent.otvor}
      aria-expanded={asistent.otvoreny}
      aria-haspopup="dialog"
      className={tiche(asistent.otvoreny)}
    >
      <Icon name="asistent" />
      <span className="sr-only lg:not-sr-only">Asistent</span>
      {asistent.pocet > 0 && (
        <span role="img" aria-label={textPoctu(asistent.pocet)} className="grid h-6 min-w-6 place-items-center rounded-full bg-warn-soft px-1.5 text-[13px] font-bold text-warn-ink num">
          {asistent.pocet}
        </span>
      )}
    </button>
  )
}

function TlacidloHladat() {
  const { otvor, otvorena } = usePaleta()
  return (
    <button
      type="button"
      data-rz="hladat"
      onClick={otvor}
      aria-haspopup="dialog"
      aria-expanded={otvorena}
      aria-keyshortcuts="Control+K Meta+K"
      title="Hľadať (Ctrl K)"
      className={tiche()}
    >
      <Icon name="hladat" />
      <span className="sr-only">Hľadať</span>
    </button>
  )
}
