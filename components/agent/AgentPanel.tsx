'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from '@/components/shell/pozadie'
import { AiTag } from '@/components/ui/AiTag'
import { Button, buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { MAX_NAZOV_SKRIPTU } from '@/lib/agent/kroky'
import { trasaAgenta } from '@/lib/agent/obrazovky'
import { normalizujText, velkymZaciatok } from '@/lib/agent/slova'
import { vysledokPrikazu, type StavPrikazu } from '@/lib/asistent/pohlad'
import { praceNavrhu } from '@/lib/konfigurator/dynamicky/prace'
import { TRASY } from '@/lib/moduly'
import type { Obchod } from '@/lib/store'
import { usePanelAgenta, type Volba, type VysledokAgenta } from './AgentKontext'
import { NAJVIAC_CIPOV, NEVIEM, rezimSkriptov, TICHY_RIADOK, vetaBezSkriptov, vetaSkriptovMimoZakazky } from './pohlad'

const FOKUSOVATELNE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/** Čip (skript, príklad, voľba): pilulka 13 px / 700 s rámikom, cieľ 44 px – ako čipy šablón miestností. */
const CIP =
  'inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-card px-4 text-left text-[13px] font-bold leading-tight text-ink ramik-pola transition-colors duration-150 hover:bg-card-2'

/** Nadpis časti panela (štítok skupiny ako v Skladaní). */
const NADPIS = 'stitok-stlpca text-ink-2'

const bezOdberu = () => () => {}

/**
 * Panel **Agent** (docs/AGENT.md §6) – rovnaká stavba na každej obrazovke rámu: pole „Čo mám spraviť?“ + Spustiť
 * a pod ním výsledok so značkou bez AI / AI · Skripty (čipy) · časti obrazovky (Skladanie: Návrhy cien, Súvislosti,
 * Upozornenia – portálom z obrazovky; Ponuka: texty pre klienta; Zákazky a Správa: návrhy zo zvyklostí) · tichý
 * riadok. Biela plocha s mäkkým tieňom, bez nábehu; od 768 px pri pravom okraji (460 px) a nemodálny – obsah vedľa
 * ostáva ovládateľný; pod 768 px cez celé okno ako modálny dialóg v `body` (ostatné `inert`, Tab neopustí panel).
 * Focus do poľa, pod 768 px na nadpis panela (kolo k23 a-C2 – klávesnica telefónu by zakryla Kontrolu súvislostí); krížik
 * a Esc zavrú panel a vrátia focus na tlačidlo Agent. Kým príkaz beží, Spustiť je nečinné; príkaz, ktorý zákazku zmenil
 * bez AI, sa z poľa vymaže a ostane vo výsledku (kolo k23 a-B5).
 */
export function AgentPanel() {
  const { modalny } = usePanelAgenta()
  const panel = <Panel />
  return modalny && typeof document !== 'undefined' ? createPortal(panel, document.body) : panel
}

function Panel() {
  const { modalny, zavri, poleRef, pripojSlot } = usePanelAgenta()
  const ref = useRef<HTMLElement>(null)
  const nadpis = useRef<HTMLHeadingElement>(null)

  // pod 768 px (panel cez celé okno) focus na nadpis – klávesnica telefónu by hneď zakryla Kontrolu súvislostí, kvôli
  // ktorej sa panel na stavbe otvára; pole sa otvorí až ťuknutím (kolo k23 a-C2). Focus ostáva v dialógu.
  useLayoutEffect(() => {
    if (modalny) nadpis.current?.focus({ preventScroll: true })
    else poleRef.current?.focus({ preventScroll: true })
    // iba pri otvorení – zmena šírky otvoreného panela focus neprenáša
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poleRef])

  useEffect(() => {
    if (!modalny) return
    zablokujPozadie()
    return () => odblokujPozadie()
  }, [modalny])

  const naKlaves = (e: KeyboardEvent<HTMLElement>) => {
    if (!modalny || e.key !== 'Tab' || !ref.current) return
    const prvky = [...ref.current.querySelectorAll<HTMLElement>(FOKUSOVATELNE)].filter((el) => el.offsetParent !== null)
    const prvy = prvky[0]
    const posledny = prvky.at(-1)
    if (!prvy || !posledny) return
    if (e.shiftKey && document.activeElement === prvy) {
      e.preventDefault()
      posledny.focus()
    } else if (!e.shiftKey && document.activeElement === posledny) {
      e.preventDefault()
      prvy.focus()
    }
  }

  return (
    // <section> s rolou dialog (na <aside> ju ARIA in HTML nepovoľuje – axe aria-allowed-role)
    <section
      ref={ref}
      data-rz="agent-panel"
      role="dialog"
      aria-modal={modalny || undefined}
      aria-label="Agent"
      onKeyDown={naKlaves}
      {...(modalny ? { [ATRIBUT_VRSTVY]: '' } : {})}
      className="fixed inset-0 z-50 flex flex-col bg-card md:inset-y-3 md:left-auto md:right-3 md:w-[460px] md:rounded-card md:tien"
    >
      {/* div, nie header: panel nie je v <main> – <header> by bol druhý „banner“ (axe) */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <h2 ref={nadpis} tabIndex={-1} data-rz="agent-nadpis" className="text-lg font-extrabold tracking-[-0.01em] outline-none">
          Agent
        </h2>
        <button
          type="button"
          data-rz="agent-x"
          onClick={() => zavri()}
          aria-label="Zavrieť panel"
          className="ml-auto grid size-11 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
        >
          <Icon name="zavriet" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4">
        <PolePrikazu />
        <Vysledok />
        <CastSkriptov />
        <div ref={pripojSlot} data-rz="slot-casti" />
        <CastPonuky />
        <CastZvyklosti />
        <p data-rz="agent-tichy" className="mt-8 border-t border-line-2 pt-3 text-[13px] text-ink-2">
          {TICHY_RIADOK}
        </p>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Pole a výsledok
// ---------------------------------------------------------------------------------------------------------------

function PolePrikazu() {
  const { text, nastavText, spusti, bezi, zastupny, poleRef, poznamka } = usePanelAgenta()
  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      spusti()
    }
  }
  return (
    <div>
      <label htmlFor="rz-agent-prikaz" className="text-[15px] font-bold text-ink">
        Čo mám spraviť?
      </label>
      <div className="mt-2 flex gap-2">
        <input
          ref={poleRef}
          id="rz-agent-prikaz"
          data-rz="cmd"
          type="text"
          value={text}
          onChange={(e) => nastavText(e.target.value)}
          onKeyDown={naKlaves}
          placeholder={zastupny}
          autoComplete="off"
          enterKeyHint="go"
          aria-describedby={poznamka ? 'rz-agent-poznamka' : undefined}
          className={cx(TRIEDA_POLA, 'h-11 flex-1')}
        />
        {/* počas behu nečinné (kolo k23 a-B5) – `aria-disabled`, nie `disabled`: focus ostane na tlačidle */}
        <Button
          variant="secondary"
          size="md"
          data-rz="spustit"
          onClick={() => spusti()}
          aria-disabled={bezi || undefined}
          className="shrink-0 aria-disabled:cursor-default aria-disabled:opacity-50"
        >
          Spustiť
        </Button>
      </div>
      {poznamka && (
        <p id="rz-agent-poznamka" data-rz="agent-poznamka" className="mt-2 text-[13px] text-ink-2">
          {poznamka}
        </p>
      )}
    </div>
  )
}

/** Značka pri každom výsledku: „AI“ (navrhol model) alebo „bez AI“ (skript, pravidlo, engine). */
function Znacka({ ai }: { ai: boolean }) {
  if (ai) return <AiTag className="shrink-0" />
  return <span className="shrink-0 rounded-md bg-card-2 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-ink-2">bez AI</span>
}

/** Box výsledku so značkou vpravo hore. */
function Box({ ai, children, prerusovany = false, rz = 'cmd-res' }: { ai: boolean; children: React.ReactNode; prerusovany?: boolean; rz?: string }) {
  return (
    <div data-rz={rz} data-ai={ai || undefined} className={cx('mt-3 rounded-card p-3.5', prerusovany ? 'border-2 border-dashed border-ai' : 'border border-line')}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        <Znacka ai={ai} />
      </div>
    </div>
  )
}

function Vysledok() {
  const { vysledok, text, priklady, spusti } = usePanelAgenta()
  return (
    <div role="status" data-rz="cmd-stav">
      {vysledok.druh === 'nic' && text.trim() === '' && <Priklady nadpis="Napríklad" priklady={priklady} onVyber={spusti} />}
      {vysledok.druh !== 'nic' && <ObsahVysledku v={vysledok} />}
    </div>
  )
}

function ObsahVysledku({ v }: { v: Exclude<VysledokAgenta, { druh: 'nic' }> }) {
  const { spusti } = usePanelAgenta()
  switch (v.druh) {
    case 'bezi':
      return (
        <p className="mt-3 text-[13px] text-ink-2" aria-busy="true">
          <span className="font-medium">{v.text}</span>
          {v.priebeh && <span className="mt-1 block whitespace-pre-line text-ink">{v.priebeh}</span>}
        </p>
      )
    case 'vety':
      return <VysledokViet v={v} />
    case 'volby':
      return (
        <Box ai={v.ai}>
          <p className="text-[15px] font-bold leading-5">{v.text}</p>
          <Volby volby={v.volby} />
        </Box>
      )
    case 'ai':
      return <VysledokAi v={v} />
    case 'prijaty':
      return <VysledokPrijaty v={v} />
    case 'text':
      return <VysledokTextu v={v} />
    case 'neviem':
      return (
        <Box ai={false} rz="agent-neviem">
          <p className="text-[15px] font-bold leading-5">{NEVIEM}</p>
          {v.sprava && <p className="mt-1 text-[13px] text-ink-2">{v.sprava}</p>}
          <Priklady nadpis="Skúste napríklad" priklady={v.priklady} onVyber={spusti} />
        </Box>
      )
  }
}

/** Príklady obrazovky ako čipy – klik príkaz vyplní a spustí. */
function Priklady({ nadpis, priklady, onVyber }: { nadpis: string; priklady: readonly string[]; onVyber: (t: string) => void }) {
  if (priklady.length === 0) return null
  return (
    <div data-rz="agent-priklady" className="mt-3">
      <p className="text-[13px] text-ink-2">{nadpis}</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {priklady.map((p) => (
          <li key={p} className="max-w-full">
            <button type="button" className={CIP} onClick={() => onVyber(p)}>
              {p}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Volby({ volby }: { volby: readonly Volba[] }) {
  const { spusti, spustiSkript, zapniDlazdicu, odoberPovodne } = usePanelAgenta()
  return (
    <ul className="mt-2 flex flex-wrap gap-2">
      {volby.map((o) => (
        <li key={o.kluc} className="max-w-full">
          {o.akcia.druh === 'odkaz' ? (
            // otvorenie zákazky nastaví aktívnu zákazku – obyčajný odkaz (plná navigácia)
            <a href={o.akcia.href} className={CIP} title={o.popis}>
              {o.nazov}
              {o.popis && <span className="font-medium text-ink-2">{o.popis}</span>}
            </a>
          ) : (
            <button
              type="button"
              className={CIP}
              title={o.popis}
              onClick={() => {
                const a = o.akcia
                if (a.druh === 'skript') spustiSkript(a.id, a.nazov)
                else if (a.druh === 'dlazdica') {
                  // kolo k22 (A3): čip nejasnej práce s počtom zopakuje príkaz s ním („pridaj 2 hodiny Murárske práce“)
                  if (a.text) spusti(a.text)
                  else zapniDlazdicu(a.id)
                }
                else if (a.druh === 'prikaz') spusti(a.text)
                else if (a.druh === 'povodne') odoberPovodne(a.ids, a.text)
              }}
            >
              {o.nazov}
              {/* nejasná práca: krok konfigurátora („Búranie“) – dve dlaždice môžu mať podobný názov */}
              {o.akcia.druh === 'dlazdica' && o.popis && <span className="font-medium text-ink-2">{o.popis}</span>}
              {/* pôvodná položka (kolo k19): množstvo ako v zozname, v jednom riadku */}
              {o.doplnok && (
                <>
                  {' '}
                  <span className="whitespace-nowrap font-medium text-ink-2">{o.doplnok}</span>
                </>
              )}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * Kým je zmena panela posledným krokom histórie, dá sa vrátiť (krok späť ako Ctrl Z). `vratit` = id kroku
 * (`Obchod.poslednyKrok` – kolo k18 R4): hĺbka histórie nestačí (strop 80 krokov, Späť a nová zmena dajú tú istú hĺbku).
 */
function useMozeVratit(obchod: Obchod | null, vratit: number | null, vratene: boolean | undefined): boolean {
  const posledny = useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().poslednyKrok ?? null, () => null)
  const upravy = useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().rezim === 'uprava', () => false)
  return !vratene && vratit !== null && upravy && posledny === vratit
}

const TON_HLAVNEJ = { ok: 'text-ink', tichy: 'text-ink', upozornenie: 'text-warn-ink' } as const

function VysledokViet({ v }: { v: Extract<VysledokAgenta, { druh: 'vety' }> }) {
  const { obchod, vratit } = usePanelAgenta()
  const moze = useMozeVratit(obchod, v.vratit, v.vratene)
  return (
    <Box ai={v.ai}>
      {/* príkaz, ktorý zákazku zmenil – pole je už prázdne (kolo k23 a-B5) */}
      {v.prikaz && (
        <p data-rz="cmd-prikaz" className="mb-1 text-[13px] text-ink-2 [overflow-wrap:anywhere]">
          „{v.prikaz}“
        </p>
      )}
      <p className={cx('text-[15px] font-bold leading-5', TON_HLAVNEJ[v.ton])}>{v.vety.hlavna}</p>
      {v.vety.dalsie.length > 0 && (
        <ul className="mt-1 grid gap-0.5 text-[13px] text-ink-2">
          {v.vety.dalsie.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      {v.vety.preskocene.length > 0 && (
        <Rozbalenie nazov={`Preskočené (${v.vety.preskocene.length})`} className="mt-1" triedaTlacidla="py-1 text-[13px] text-ink-2" triedaObsahu="pb-1 pl-6">
          <ul className="grid gap-0.5 text-[13px] text-ink-2">
            {v.vety.preskocene.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </Rozbalenie>
      )}
      {v.vratene && <p className="mt-2 text-[13px] text-ink-2">Vrátené – zákazka je ako predtým.</p>}
      {/* druhý čin (kolo k24, fáza C – „Pridať to isté aj do …“), kým je krok výsledku posledný */}
      {moze && v.cin && (
        <Button variant="quiet" size="sm" onClick={v.cin.onClick} data-rz="cin-vysledku" className="-ml-3 mt-1 whitespace-normal text-left">
          {v.cin.text}
        </Button>
      )}
      {moze && (
        <Button variant="quiet" size="sm" onClick={vratit} className="-ml-3 mt-1">
          <Icon name="vratit" size={16} />
          Vrátiť
        </Button>
      )}
    </Box>
  )
}

function VysledokAi({ v }: { v: Extract<VysledokAgenta, { druh: 'ai' }> }) {
  if (v.stav.druh === 'bezi')
    return (
      <p className="mt-3 text-[13px] text-ink-2" aria-busy="true">
        <span className="font-medium">{v.stav.stav}</span>
        {v.stav.text && <span className="mt-1 block whitespace-pre-line">{v.stav.text}</span>}
      </p>
    )
  if (v.stav.druh === 'sprava')
    return (
      <Box ai={v.ai}>
        <p className={cx('text-[14px]', v.stav.ton === 'tichy' ? 'text-ink' : 'font-semibold text-warn-ink')}>{v.stav.text}</p>
      </Box>
    )
  if (v.stav.druh === 'navrh') return <NavrhAi stav={v.stav} kod={v.kod} ai={v.ai} prikaz={v.prikaz} />
  return null
}

/**
 * Návrh príkazu (stará → nová hodnota a rozdiel z enginu, zmeny položiek), Prijať / Zamietnuť – ako v Skladaní.
 * Práce dynamického konfigurátora (kolo k11) sú zoznam ľudskou rečou „Maľba – Obývačka, Spálňa · biela“ (a nové
 * miestnosti) namiesto generovaných riadkov; čo agent vynechal a prečo, povie veta pod ním.
 */
function NavrhAi({ stav, kod, ai, prikaz }: { stav: Extract<StavPrikazu, { druh: 'navrh' }>; kod: string | null; ai: boolean; prikaz: string }) {
  const { obchod, prijmi, zamietni } = usePanelAgenta()
  const { definicie } = useKonfiguratoryZakazky()
  const navrh = useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().navrhy.find((n) => n.id === stav.navrhId) ?? null, () => null)
  const rozpocet = useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().rozpocet ?? null, () => null)
  const upravy = useSyncExternalStore(obchod ? obchod.prihlas : bezOdberu, () => obchod?.stav().rezim === 'uprava', () => false)
  const prace = useMemo(() => (navrh && rozpocet ? praceNavrhu(rozpocet, definicie, navrh.operacie) : null), [navrh, rozpocet, definicie])
  // návrh medzitým prijatý alebo zamietnutý inde (duchový riadok) – rámček zmizne
  if (!navrh) return null
  const modul = rozpocet?.moduly.find((m) => m.kod === kod) ?? null
  const sPracami = prace !== null && prace.prace.length + prace.miestnosti.length > 0
  const r = vysledokPrikazu({
    riadky: stav.riadky,
    kod: kod ?? '',
    navrh,
    nazovSekcie: (id) => modul?.sekcie.find((s) => s.id === id)?.nazov,
    predmet: (id) => modul?.polozky.find((p) => p.id === id)?.predmet,
    ...(sPracami ? { generovana: (id: string) => rozpocet?.moduly.some((m) => m.polozky.some((p) => p.id === id && p.konfigKluc !== null)) === true } : {}),
  })
  return (
    <div role="group" aria-label={stav.nazov}>
      <Box ai={ai} prerusovany>
        {/* názov návrhu („Cieľ predaja 9 000,00 €“), ak to nie je iba zopakovaný príkaz */}
        {normalizujText(stav.nazov) !== normalizujText(prikaz) && <p className="mb-2 text-[15px] font-bold leading-5">{stav.nazov}</p>}
        {sPracami && prace && (
          <div data-rz="prace-navrhu" className="mb-3">
            <p className="text-[13px] text-ink-2">Pribudne</p>
            <ul className="mt-1 grid gap-1 text-[14px] font-semibold leading-5 text-ink [overflow-wrap:anywhere]">
              {prace.miestnosti.map((t) => (
                <li key={`m:${t}`}>Nová miestnosť: {t}</li>
              ))}
              {prace.prace.map((t, i) => (
                <li key={`p:${i}`}>{t}</li>
              ))}
            </ul>
          </div>
        )}
        <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-[14px]">
          {r.zmeny.map((z, i) => (
            <div key={`z${i}`} className="contents">
              <dt className="text-ink-2">{z.popis}</dt>
              <dd className="font-bold">{z.text}</dd>
            </div>
          ))}
          {r.riadky.map((x) => (
            <div key={x.popis} className="contents">
              <dt className="text-ink-2">{x.popis}</dt>
              <dd className="num">
                <span className="text-ink-2">{x.pred}</span> → <span className="font-extrabold">{x.po}</span>
              </dd>
            </div>
          ))}
          {r.rozdiel && (
            <div className="contents">
              <dt className="text-ink-2">rozdiel</dt>
              <dd className="num font-extrabold">{r.rozdiel}</dd>
            </div>
          )}
        </dl>
        <p className={cx('mt-2 text-[13px]', navrh.chyba ? 'text-error' : 'text-ink-2')}>{navrh.chyba ?? stav.odovodnenie}</p>
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" size="md" onClick={prijmi} disabled={!upravy || navrh.chyba !== null}>
            Prijať
          </Button>
          <Button variant="quiet" size="md" onClick={zamietni} disabled={!upravy}>
            Zamietnuť
          </Button>
        </div>
      </Box>
    </div>
  )
}

function VysledokPrijaty({ v }: { v: Extract<VysledokAgenta, { druh: 'prijaty' }> }) {
  const { obchod, vratit } = usePanelAgenta()
  const moze = useMozeVratit(obchod, v.vratit, v.vratene)
  return (
    <Box ai={v.ai}>
      <p className="text-[15px] font-bold leading-5">Prijaté: {v.nazov}</p>
      {v.vratene && <p className="mt-1 text-[13px] text-ink-2">Vrátené – zákazka je ako predtým.</p>}
      {moze && (
        <Button variant="quiet" size="sm" onClick={vratit} className="-ml-3 mt-1">
          <Icon name="vratit" size={16} />
          Vrátiť
        </Button>
      )}
      {v.kroky && !v.vratene && <UlozitAkoSkript prikaz={v.prikaz} ulozene={v.ulozene} />}
    </Box>
  )
}

/** „Uložiť ako skript – nabudúce bez AI“ pod prijatým návrhom AI (názov z príkazu, príkaz = spúšťacia fráza). */
function UlozitAkoSkript({ prikaz, ulozene }: { prikaz: string; ulozene: string | null }) {
  const { ulozAkoSkript, stav } = usePanelAgenta()
  const [nazov, setNazov] = useState(() => velkymZaciatok(prikaz).slice(0, MAX_NAZOV_SKRIPTU))
  const [chyba, setChyba] = useState<string | null>(null)
  const [uklada, setUklada] = useState(false)
  if (stav && !stav.spusta) return null
  if (ulozene)
    return (
      <p data-rz="ulozene-ako-skript" className="mt-3 rounded-xl bg-card-2 px-3 py-2 text-[13px] text-ink">
        Uložené ako skript „{ulozene}“. Nabudúce „{prikaz}“ spustí skript bez AI.
      </p>
    )
  const uloz = async () => {
    setUklada(true)
    const c = await ulozAkoSkript(nazov.trim())
    setUklada(false)
    setChyba(c)
  }
  return (
    <div data-rz="ulozit-ako-skript" className="mt-3 border-t border-line-2 pt-3">
      <label htmlFor="rz-agent-nazov-skriptu" className="text-[13px] font-bold text-ink">
        Názov skriptu
      </label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <input
          id="rz-agent-nazov-skriptu"
          value={nazov}
          maxLength={MAX_NAZOV_SKRIPTU}
          onChange={(e) => setNazov(e.target.value)}
          autoComplete="off"
          aria-invalid={chyba ? true : undefined}
          aria-describedby={chyba ? 'rz-agent-chyba-skriptu' : 'rz-agent-napoveda-skriptu'}
          className={cx(TRIEDA_POLA, 'min-w-[12rem] flex-1')}
        />
        <Button variant="secondary" size="md" onClick={() => void uloz()} disabled={uklada || nazov.trim() === ''}>
          Uložiť ako skript – nabudúce bez AI
        </Button>
      </div>
      {chyba ? (
        <p id="rz-agent-chyba-skriptu" className="mt-1 text-[13px] font-semibold text-error">
          {chyba}
        </p>
      ) : (
        <p id="rz-agent-napoveda-skriptu" className="mt-1 text-[13px] text-ink-2">
          Ten istý príkaz potom spustí skript bez AI a bez kreditu.
        </p>
      )}
    </div>
  )
}

function VysledokTextu({ v }: { v: Extract<VysledokAgenta, { druh: 'text' }> }) {
  const [skopirovane, setSkopirovane] = useState(false)
  const kopiruj = async () => {
    try {
      await navigator.clipboard.writeText(v.text)
      setSkopirovane(true)
    } catch {
      setSkopirovane(false)
    }
  }
  return (
    <Box ai={v.ai} rz="agent-text">
      <p className="text-[15px] font-bold leading-5">{v.nazov}</p>
      <p data-rz="agent-text-obsah" className="mt-2 max-h-80 overflow-y-auto whitespace-pre-line rounded-xl bg-card-2 px-3 py-2.5 text-[14px] leading-6 text-ink">
        {v.text}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Button variant="secondary" size="sm" onClick={() => void kopiruj()}>
          Kopírovať
        </Button>
        {skopirovane && <span className="text-[13px] text-ink-2">Skopírované.</span>}
      </div>
    </Box>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Časti panela
// ---------------------------------------------------------------------------------------------------------------

function CastSkriptov() {
  const { obrazovka, rola, stav, spustiSkript, otvorUlozenie, vZakazke, zavri, modalny } = usePanelAgenta()
  // skripty nad prvých šesť sa rozbalia priamo v paneli (Rozpočtár do Správy → Agent nesmie)
  const [vsetkyCipy, setVsetkyCipy] = useState(false)
  const zoznam = useRef<HTMLUListElement>(null)
  const poRozbaleni = useRef(false)
  useEffect(() => {
    if (!vsetkyCipy || !poRozbaleni.current) return
    poRozbaleni.current = false
    // focus na prvý skript, ktorý pribudol (tlačidlo „Ďalšie skripty“ zmizlo)
    zoznam.current?.querySelectorAll<HTMLElement>('[data-skript]')[NAJVIAC_CIPOV]?.focus({ preventScroll: true })
  }, [vsetkyCipy])
  const rezim = rezimSkriptov(obrazovka, rola)
  if (rezim === 'nic' || !stav || !stav.spusta) return null
  const dalsie = vsetkyCipy ? 0 : Math.max(0, stav.skripty.length - NAJVIAC_CIPOV)
  const sprava = rola === 'admin' && (
    // bez predbežného načítania – Správa → Agent je ťažká obrazovka a väčšina ľudí na odkaz neklikne
    <Link
      href={trasaAgenta('skripty')}
      prefetch={false}
      className={buttonClass({ variant: 'link', size: 'tight', className: '-ml-2' })}
      // na mobile by panel cez celé okno zakryl Správu
      onClick={() => modalny && zavri({ fokus: false })}
    >
      Spravovať skripty
    </Link>
  )
  return (
    <section aria-labelledby="rz-agent-skripty" data-rz="agent-skripty" className="mt-6">
      <h3 id="rz-agent-skripty" className={NADPIS}>
        Skripty
      </h3>
      {rezim === 'odkaz' ? (
        <p className="mt-1.5 text-[14px] text-ink-2">{vetaSkriptovMimoZakazky(stav.skripty.length, stav.vypnuteSkripty)}</p>
      ) : stav.skripty.length === 0 ? (
        <p data-rz="bez-skriptov" className="mt-1.5 text-[14px] text-ink-2">
          {vetaBezSkriptov(rezim, vZakazke, stav.vypnuteSkripty, rola === 'admin')}
        </p>
      ) : (
        <ul ref={zoznam} className="mt-2 flex flex-wrap gap-2">
          {stav.skripty.slice(0, vsetkyCipy ? undefined : NAJVIAC_CIPOV).map((s) => (
            <li key={s.id} className="max-w-full">
              {rezim === 'novaZakazka' ? (
                <Link
                  href={`${TRASY.novaZakazka}&skript=${encodeURIComponent(s.id)}`}
                  className={CIP}
                  title={s.popis || undefined}
                  data-skript={s.id}
                  // dialóg Nová zákazka je modálny – panel by ostal za ním (na mobile by dialóg zablokoval)
                  onClick={() => zavri({ fokus: false })}
                >
                  {s.nazov}
                </Link>
              ) : (
                <button type="button" className={CIP} title={s.popis || undefined} data-skript={s.id} onClick={() => spustiSkript(s.id, s.nazov)}>
                  {s.nazov}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {(sprava || (rezim === 'spustit' && vZakazke) || (rezim !== 'odkaz' && dalsie > 0)) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4">
          {rezim !== 'odkaz' && dalsie > 0 && (
            <Button
              variant="link"
              size="tight"
              className="-ml-2"
              onClick={() => {
                poRozbaleni.current = true
                setVsetkyCipy(true)
              }}
            >
              Ďalšie skripty ({dalsie})
            </Button>
          )}
          {rezim === 'spustit' && vZakazke && (
            <Button variant="link" size="tight" className="-ml-2" onClick={() => otvorUlozenie(null)}>
              Uložiť zákazku ako skript
            </Button>
          )}
          {sprava}
        </div>
      )}
    </section>
  )
}

/** Ponuka: texty pre klienta – text ponuky a e-mail (AI), zhrnutie zmien (bez AI, iba pri 2+ verziách). */
function CastPonuky() {
  const { obrazovka, stav, registracia, spusti } = usePanelAgenta()
  if (obrazovka !== 'ponuka' || (stav && !stav.spusta)) return null
  const cipy = [
    { text: 'text ponuky', nazov: 'Text ponuky' },
    { text: 'e-mail klientovi', nazov: 'E-mail klientovi' },
    ...(registracia?.porovnanie ? [{ text: 'zhrnutie zmien', nazov: 'Zhrnutie zmien' }] : []),
  ]
  return (
    <section aria-labelledby="rz-agent-texty" data-rz="agent-texty" className="mt-6">
      <h3 id="rz-agent-texty" className={NADPIS}>
        Texty pre klienta
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {cipy.map((c) => (
          <li key={c.text}>
            <button type="button" className={CIP} onClick={() => spusti(c.text)}>
              {c.nazov}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Zákazky a Správa (Admin): čakajúce návrhy zo zvyklostí – odkaz do Správy → Agent → Zvyklosti. */
function CastZvyklosti() {
  const { obrazovka, rola, stav } = usePanelAgenta()
  if (rola !== 'admin' || (obrazovka !== 'zakazky' && obrazovka !== 'sprava') || !stav || stav.navrhyZvyklosti === 0) return null
  return (
    <section aria-label="Zvyklosti" className="mt-6">
      <Link
        href={trasaAgenta('zvyklosti')}
        prefetch={false}
        data-rz="agent-zvyklosti"
        className="flex min-h-12 items-center gap-3 rounded-card border border-line px-3.5 py-2 text-[14px] font-bold transition-colors duration-150 hover:bg-vybrany"
      >
        <span className="min-w-0 flex-1">Návrhy zo zvyklostí ({stav.navrhyZvyklosti})</span>
        <Icon name="chevron" className="shrink-0 text-ink-2" />
      </Link>
    </section>
  )
}
