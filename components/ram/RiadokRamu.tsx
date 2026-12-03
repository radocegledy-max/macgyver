'use client'

import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { usePaleta } from '@/components/shell/PaletaProvider'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { textPoctu } from '@/lib/asistent/pohlad'
import { zapnuteKonfiguratory } from '@/lib/konfigurator/skladanie'
import { klucZCesty, obrazovkaSpravy, SKUPINY_SPRAVY, type KlucSpravy } from '@/lib/pohlady/sprava'
import { useObchod, useObchodAkJe, useRozpocet, useVysledok } from '@/lib/store/react'
import { VETA_VZORU } from '@/lib/data/vzor'
import { modulPodlaKodu } from '@/lib/moduly'
import { jeTrasaZakazky, kontextTrasy, kratkyKontextSkladania, krokPodlaTrasy, predponaKontextuSkladania } from './kroky'
import { useAgentAkJe } from '@/components/agent/AgentKontext'
import { useVRame, useVzorRamu } from './RamKontext'
import { SynchronizaciaZakazky } from './SynchronizaciaZakazky'

/** Ikonové tlačidlo prvého riadku (predloha `.ob` 44 × 44 px, biele s rámikom). */
const IKONOVE = buttonClass({ variant: 'secondary', size: 'icon' })

/**
 * Prvý riadok obsahu (Vzhľad B §3, predloha): vľavo tichý kontext (13 px, napr. „Skladanie · 07 Okná · 6. zo 17“),
 * vpravo nástroje rámu – **Agent** (na každej obrazovke rámu; počet iba keď ho obrazovka prihlásila – Skladanie), **Vrátiť zmenu**
 * (v zákazke) a **Hľadať** (vždy). Kreslí ho `HlavickaObrazovky` – obrazovka ho tak dostane bez vlastnej práce;
 * obrazovka s vlastným nadpisom ho vloží sama nad `h1`.
 *
 * `kontext` = vlastný tichý kontext obrazovky (text alebo odkaz „‹ Zákazky“); bez neho kontext podľa trasy
 * (`kontextTrasy`). Mimo rámu aplikácie (prihlásenie, 404) iba `kontext` ako tichý riadok, bez nástrojov.
 *
 * ```tsx
 * <RiadokRamu />                                   // kontext podľa trasy
 * <RiadokRamu kontext={<Link …>‹ Zákazky</Link>} />
 * ```
 */
export function RiadokRamu({ kontext, className, bezUprav = false }: { kontext?: ReactNode; className?: string; bezUprav?: boolean }) {
  const vRame = useVRame()
  // mimo rámu (404, chyba aplikácie) bez nástrojov, ale rovnako vysoký riadok – nadpis je v tej istej výške ako v ráme
  if (!vRame) return kontext ? <div className={cx('flex min-h-11 items-center text-[13px] font-medium text-ink-2', className)}>{kontext}</div> : null
  // textový kontext (aj podľa trasy) ostáva v jednom riadku s nástrojmi a skráti sa bodkami; bohatý (odkazy) sa
  // radšej zalomí nad nástroje – nič sa neprekrýva
  const text = kontext === undefined || typeof kontext === 'string'
  return (
    <div data-rz="riadok-ramu" className={cx('flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2', className)}>
      <div
        data-rz="kontext"
        className={cx(
          'min-w-0 text-[12px] font-bold uppercase tracking-[0.04em] text-ink-2',
          text && 'flex-[1_1_0%]',
        )}
      >
        {kontext === undefined ? <KontextZTrasy /> : typeof kontext === 'string' ? <TextKontextu text={kontext} /> : kontext}
      </div>
      <NastrojeRamu bezUprav={bezUprav} />
    </div>
  )
}

/** Textový kontext na jeden riadok – pri nedostatku miesta skrátený bodkami, celý v `title`. */
function TextKontextu({ text }: { text: string }) {
  const oznacenie = text ? `MacGyver / ${text}` : 'MacGyver'
  return (
    <span className="block truncate" title={oznacenie}>
      {oznacenie}
    </span>
  )
}

/**
 * Hlavička obrazovky v ráme (kreslí ju `HlavickaObrazovky`): v štýle Geppetto `.shop-topbar` s verzálkovým
 * kontextom `MACGYVER / …`, nadpisom, akciami vpravo a spodnou vlasovou deliacou čiarou (`border-b border-line pb-4`).
 * Mimo rámu (prihlásenie, 404) iba kontext ako tichý riadok, nadpis a akcie bez čiary.
 */
export function HlavickaRamu({
  kontext,
  akcie,
  className,
  bezUprav = false,
  children,
}: {
  kontext?: ReactNode
  akcie?: ReactNode
  className?: string
  /** obrazovka, ktorú číta klient (Náhľad pre klienta – kolo k23 a-C1): bez Agenta a Vrátiť zmenu, iba Hľadať */
  bezUprav?: boolean
  children: ReactNode
}) {
  const vRame = useVRame()
  if (vRame)
    return (
      <HlavickaVRame kontext={kontext} akcie={akcie} className={className} bezUprav={bezUprav}>
        {children}
      </HlavickaVRame>
    )
  return (
    <header className={className}>
      <RiadokRamu kontext={kontext} />
      <RiadokNadpisu akcie={akcie}>{children}</RiadokNadpisu>
    </header>
  )
}

function HlavickaVRame({ kontext, akcie, className, bezUprav, children }: { kontext?: ReactNode; akcie?: ReactNode; className?: string; bezUprav: boolean; children: ReactNode }) {
  const cesta = usePathname()
  const bezKontextu = (kontext === undefined || kontext === null || kontext === '') && kontextTrasy(cesta) === ''
  const predvolenyKicker = cesta === '/' ? 'Prehľad' : cesta === '/zakazky' ? 'Ponuky a rozpočty' : cesta === '/novy' ? 'Nová zákazka' : ''
  if (bezKontextu)
    return (
      <header className={cx('border-b border-line pb-4', className)}>
        {predvolenyKicker && (
          <div data-rz="riadok-ramu" className="mb-1 flex min-h-8 items-center justify-between gap-4">
            <p data-rz="kontext" className="min-w-0 truncate text-[12px] font-bold uppercase tracking-[0.04em] text-ink-2">
              MacGyver / {predvolenyKicker}
            </p>
            <NastrojeRamu bezUprav={bezUprav} />
          </div>
        )}
        <div className="flex min-h-11 flex-wrap items-start justify-between gap-x-4 gap-y-3">
          {children}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {!predvolenyKicker && <NastrojeRamu bezUprav={bezUprav} />}
            {akcie}
          </div>
        </div>
      </header>
    )
  return (
    <header className={cx('border-b border-line pb-4', className)}>
      <RiadokRamu kontext={kontext ?? undefined} bezUprav={bezUprav} />
      {!bezUprav && <PasVzoru />}
      <RiadokNadpisu akcie={akcie}>{children}</RiadokNadpisu>
    </header>
  )
}

/**
 * Tichý pás v otvorenom vzore firmy (kolo k24 a-A2, R5): „Toto je vzor firmy – zmeny pôjdu do každej novej zákazky Zo
 * vzoru.“ – na každej obrazovke zákazky pod prvým riadkom (nie v náhľade pre klienta). Mimo obrazoviek zákazky nič.
 */
function PasVzoru() {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const vzor = useVzorRamu()
  if (!vzor || !jeTrasaZakazky(cesta) || zakazka === null) return null
  return (
    <p data-rz="pas-vzoru" className="my-2 rounded-xl border border-warn/20 bg-warn-soft px-3.5 py-2 text-[13px] font-semibold text-warn-ink">
      {VETA_VZORU}
    </p>
  )
}

/**
 * Nadpis (a veta) a vpravo od neho akcie obrazovky; na mobile sa akcie zalomia pod nadpis (zarovnané vpravo v pásme palca).
 */
function RiadokNadpisu({ akcie, children }: { akcie?: ReactNode; children: ReactNode }) {
  if (!akcie) return <div className="mt-1">{children}</div>
  return (
    <div className="mt-1 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      {children}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:-mt-0.5">{akcie}</div>
    </div>
  )
}

/** Kontext podľa trasy – v zákazke s poradím konfigurátora z obchodu rozpočtu. */
function KontextZTrasy() {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  if (krokPodlaTrasy(cesta) === 3 && zakazka) return <KontextSkladania cesta={cesta} />
  const kluc = klucZCesty(cesta)
  const skupina = kluc ? SKUPINY_SPRAVY.find((s) => s.kluc === obrazovkaSpravy(kluc as KlucSpravy).skupina)?.nazov : null
  return <TextKontextu text={kontextTrasy(cesta, { skupinaSpravy: skupina ?? null })} />
}

/**
 * Kontext Skladania: „Skladanie · 07 Okná · 6. zo 17“ – číslo konfigurátora ako bočný panel a poradie medzi zapnutými
 * (kolo k22 C6); pod 768 px iba „6. zo 17“ (celý text pre čítačku – kolo k19 C4). Pri nedostatku miesta sa skráti
 * bodkami názov, poradie ostane celé.
 */
function KontextSkladania({ cesta }: { cesta: string }) {
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov)
  const zapnute = zapnuteKonfiguratory(moduly, poradie)
  const kod = decodeURIComponent(cesta.slice('/modul/'.length).split('/')[0] ?? '')
  const konfigurator = { poradie: zapnute.indexOf(kod) + 1, pocet: zapnute.length, cislo: modulPodlaKodu(kod)?.cislo, nazov: moduly.find((m) => m.kod === kod)?.nazov }
  const text = kontextTrasy(cesta, { konfigurator })
  const kratky = kratkyKontextSkladania(konfigurator)
  if (kratky === null) return <TextKontextu text={text} />
  // „Skladanie · 07 Okná ·“ je pod 768 px iba pre čítačku – text prvku ostáva celý (medzera medzi časťami je v DOM,
  // viditeľnú robí okraj – medzi prvkami flexu sa nekreslí)
  return (
    <span className="flex min-w-0" title={text}>
      <span className="min-w-0 truncate max-md:sr-only">{predponaKontextuSkladania(konfigurator)} ·</span> <span className="shrink-0 whitespace-nowrap md:ml-1">{kratky}</span>
    </span>
  )
}

/**
 * Nástroje rámu vpravo v prvom riadku: Agent (s počtom v Skladaní), Vrátiť zmenu (iba v zákazke) a Hľadať. Pre obrazovku
 * s vlastným rozložením prvého riadku (inak stačí `RiadokRamu`). `bezUprav` (Náhľad pre klienta – papier, kolo k23
 * a-C1): iba Hľadať – klient jedným ťukom ponuku nezmení.
 */
export function NastrojeRamu({ className, bezUprav = false }: { className?: string; bezUprav?: boolean }) {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const vZakazke = jeTrasaZakazky(cesta) && zakazka !== null
  return (
    <div data-rz="nastroje-ramu" className={cx('flex shrink-0 items-center gap-2', className)}>
      {!bezUprav && <TlacidloAgenta />}
      {vZakazke && !bezUprav && <VratitZmenu />}
      <TlacidloHladat />
    </div>
  )
}

/**
 * Stav ukladania obchodu rozpočtu ako atribút pre testy a ďalšie obrazovky (`[data-rz="ukladanie-ramu"][data-stav]`:
 * `ulozene`, `uklada`, `chyba`, `konflikt`, `zamknute`, `stara`, `iba-citanie`) – nič nekreslí; viditeľný stav
 * ukladania má obrazovka (`StavUkladania`) a spodná lišta (`PasUkladania`). Rám ho má raz (app/(rozpocet)/layout.tsx),
 * iba v zákazke. Kým je obchod (aj mimo obrazoviek zákazky – neuložené zmeny sa ukladajú ďalej), beží
 * `SynchronizaciaZakazky` (kolo k23: samo-uloženie po návrate siete, `beforeunload`, čerstvý stav a „upravoval aj“).
 */
export function StavUkladaniaRamu() {
  const cesta = usePathname()
  const { zakazka } = useUdajeShellu()
  const obchod = useObchodAkJe()
  if (!obchod) return null
  const vZakazke = jeTrasaZakazky(cesta) && zakazka !== null
  return (
    <>
      <SynchronizaciaZakazky vZakazke={vZakazke} />
      {vZakazke && <StavUkladania />}
    </>
  )
}

function StavUkladania() {
  const stav = useRozpocet((s) => s.ukladanie.stav)
  return <span hidden data-rz="ukladanie-ramu" data-stav={stav} />
}

/**
 * Vrátiť zmenu (Ctrl Z) – história úprav zákazky. Neaktívne pri prázdnej histórii a mimo režimu úprav. Klávesy
 * Ctrl/Cmd + Z a Ctrl/Cmd + Shift + Z (Znova) obsluhujú obrazovky (useKlavesyHistorie) – správanie sa nemení.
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
      aria-label="Vrátiť zmenu"
      aria-keyshortcuts="Control+Z Meta+Z"
      title="Vrátiť zmenu (Ctrl Z)"
      className={IKONOVE}
    >
      <Icon name="vratit" />
    </button>
  )
}

/**
 * Agent – otvorí jeden panel agenta (components/agent/AgentPanel) na každej obrazovke rámu; počet upozornení
 * a čakajúcich návrhov iba na obrazovke, ktorá ho prihlásila (Skladanie). Pod 768 px iba ikona (názov pre čítačky).
 */
function TlacidloAgenta() {
  const agent = useAgentAkJe()
  if (!agent) return null
  return (
    <button
      type="button"
      data-rz="agent"
      onClick={agent.otvoreny ? () => agent.zavri() : agent.otvor}
      aria-expanded={agent.otvoreny}
      aria-haspopup="dialog"
      className={buttonClass({ variant: 'secondary', className: cx('max-md:px-3', agent.otvoreny && 'bg-card-2') })}
    >
      <Icon name="asistent" className="text-accent" />
      <span className="sr-only md:not-sr-only">Agent</span>
      {agent.pocet > 0 && (
        <span role="img" aria-label={textPoctu(agent.pocet)} className="inline-flex h-5 min-w-5 items-center justify-center rounded-[10px] bg-warn-soft px-1.5 text-[11px] font-extrabold text-warn-ink num">
          {agent.pocet}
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
      aria-label="Hľadať"
      aria-haspopup="dialog"
      aria-expanded={otvorena}
      aria-keyshortcuts="Control+K Meta+K"
      title="Hľadať (Ctrl K)"
      className={IKONOVE}
    >
      <Icon name="hladat" size={16} />
    </button>
  )
}
