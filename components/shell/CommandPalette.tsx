'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { jeTrasaZakazky } from '@/components/ram/kroky'
import { usePrvyKonfigurator } from '@/components/ram/useKrokyZakazky'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { Kbd } from '@/components/ui/Kbd'
import { cx } from '@/components/ui/cx'
import { PRIORITA_ESC, useEsc } from '@/lib/klavesnica/esc'
import { DRUH_DLAZDICE, filtrujPaletu, polozkyZakazkyVPalete, posunAktivnu, zakladnePolozkyPalety, type PolozkaPalety } from '@/lib/paleta'
import { plytkoRovnake } from '@/lib/store'
import { useRozpocet, useVysledok } from '@/lib/store/react'
import { useStavPalety } from './PaletaProvider'
import { ATRIBUT_VRSTVY, odblokujPozadie, zablokujPozadie } from './pozadie'
import { useUdajeShellu } from './ShellProvider'

const ZAKLAD = zakladnePolozkyPalety()
const ZAKLAD_CITATELA = zakladnePolozkyPalety({ novy: false })
const POPIS = 'Hľadať konfigurátor, obrazovku alebo položku'

/** Skupina riadku v palete (štítok 11 px / 800 nad súvislým úsekom riadkov s rovnakou skupinou) podľa druhu položky. */
function skupinaVPalete(druh: string): string {
  if (druh === 'Krok zákazky') return 'Kroky zákazky'
  if (druh === 'Konfigurátor zákazky') return 'Konfigurátory zákazky'
  if (druh.startsWith('Správa')) return 'Správa'
  if (druh === 'Účet') return 'Účet'
  if (druh.startsWith(DRUH_DLAZDICE)) return 'Dlaždice konfigurátorov'
  if (druh.startsWith('Položka')) return 'Položky konfigurátorov'
  return 'Zákazky'
}

/** Výsledky rozdelené na súvislé skupiny (poradie výsledkov sa nemení – index riadku ostáva index výsledku). */
function poSkupinach(vysledky: readonly PolozkaPalety[]): { nazov: string; riadky: { p: PolozkaPalety; i: number }[] }[] {
  const skupiny: { nazov: string; riadky: { p: PolozkaPalety; i: number }[] }[] = []
  vysledky.forEach((p, i) => {
    const nazov = skupinaVPalete(p.druh)
    const posledna = skupiny.at(-1)
    if (posledna && posledna.nazov === nazov) posledna.riadky.push({ p, i })
    else skupiny.push({ nazov, riadky: [{ p, i }] })
  })
  return skupiny
}

type Okno = { zaklad: readonly PolozkaPalety[]; doplnkove: readonly PolozkaPalety[]; zavri: () => void }

/**
 * Príkazová paleta Ctrl K (Vzhľad B §4.8): Zákazky a Nová zákazka, kroky aktívnej zákazky 1 – 4 a jej zapnuté
 * konfigurátory v poradí skladania (v zákazke na začiatku); pri hľadaní aj obrazovky Správy po skupinách, Môj účet,
 * Odhlásiť sa a položky konfigurátorov (pridávajú ich rám a obrazovky cez `usePolozkyPalety`). `novy` = rola smie
 * založiť zákazku; `sprava` sa už nepoužíva (obrazovky Správy pridáva ponuka účtu podľa roly).
 *
 * Vzhľad: okno s mäkkým tieňom, pole hľadania 56 px, výsledky v skupinách so štítkom 11 px / 800 (Zákazky, Kroky
 * zákazky, Konfigurátory zákazky, Správa, Účet …), riadky 44 px, vybraný riadok s plochou `vybrany`, dole klávesové
 * skratky (`Kbd`). Vstup je combobox so zoznamom (listbox so skupinami): šípky ↑/↓ cyklicky, Enter vykoná, Esc
 * zavrie, klik na pozadie zavrie. Focus ostáva v poli, aktívna položka je `aria-activedescendant`.
 */
export function CommandPalette({ novy = true }: { sprava?: boolean; novy?: boolean }) {
  const { otvorena, otvorenie, zavri, doplnkove } = useStavPalety()
  const { zakazka } = useUdajeShellu()
  if (!otvorena || typeof document === 'undefined') return null
  const okno: Okno = { zaklad: novy ? ZAKLAD : ZAKLAD_CITATELA, doplnkove, zavri }
  // priamo do body: ostatný obsah stránky je pod paletou `inert` (ATRIBUT_VRSTVY); s otvorenou zákazkou je obchod
  // rozpočtu vždy (layout ho vytvorí z tej istej aktívnej zákazky ako údaje lišty)
  return createPortal(zakazka ? <OknoSoZakazkou key={otvorenie} {...okno} /> : <OknoPalety key={otvorenie} {...okno} />, document.body)
}

/**
 * Paleta s aktívnou zákazkou: jej kroky a zapnuté konfigurátory (z obchodu rozpočtu) – v zákazke na začiatku, mimo
 * nej (Zákazky, Správa, účet) až za Zákazkami a Novou zákazkou.
 */
function OknoSoZakazkou({ zaklad, ...zvysok }: Okno) {
  const vZakazke = jeTrasaZakazky(usePathname())
  const prvy = usePrvyKonfigurator()
  const moduly = useRozpocet((s) => s.rozpocet.moduly)
  const poradie = useVysledok((v) => v.poradieModulov, plytkoRovnake)
  const zakazky = useMemo(() => {
    const zapnute = new Set(moduly.filter((m) => m.zapnuty).map((m) => m.kod))
    return polozkyZakazkyVPalete({ skladanie: prvy, konfiguratory: poradie.filter((kod) => zapnute.has(kod)) })
  }, [moduly, poradie, prvy])
  const spolu = useMemo(() => (vZakazke ? [...zakazky, ...zaklad] : [...zaklad, ...zakazky]), [vZakazke, zakazky, zaklad])
  return <OknoPalety zaklad={spolu} {...zvysok} />
}

function OknoPalety({ zaklad, doplnkove, zavri }: Okno) {
  const router = useRouter()
  const id = useId()
  const [dopyt, setDopyt] = useState('')
  const [aktivna, setAktivna] = useState(0)
  const vstup = useRef<HTMLInputElement>(null)

  // obrazovky a akcie (od 1 znaku) pred položkami konfigurátorov (od 2 znakov) – „jednotky“ nájde najprv obrazovku
  const vsetky = useMemo(() => [...zaklad, ...doplnkove].sort((a, b) => (a.odZnakov ?? 0) - (b.odZnakov ?? 0)), [zaklad, doplnkove])
  const vysledky = useMemo(() => filtrujPaletu(vsetky, dopyt), [vsetky, dopyt])
  const idPolozky = (i: number) => `${id}-p${i}`

  // pozadie je počas palety nedostupné (čítačka, Tab, testy si jej combobox nepletú s výbermi stránky); pri zatvorení
  // sa odblokuje hneď – zatvorenie vracia focus na prvok pod paletou a akcia (skok na položku) ho dáva do stránky ešte
  // pred odpojením palety (do `inert` prvku by focus nešiel)
  const odblokovane = useRef(false)
  useLayoutEffect(() => {
    zablokujPozadie()
    return () => {
      if (!odblokovane.current) odblokujPozadie()
    }
  }, [])
  const uvolniPozadie = () => {
    if (odblokovane.current) return
    odblokovane.current = true
    odblokujPozadie()
  }
  const zatvor = () => {
    uvolniPozadie()
    zavri()
  }

  useEsc(true, PRIORITA_ESC.paleta, zatvor)

  useEffect(() => {
    vstup.current?.focus()
  }, [])

  useEffect(() => {
    document.getElementById(`${id}-p${aktivna}`)?.scrollIntoView({ block: 'nearest' })
  }, [id, aktivna])

  const vyber = (polozka: PolozkaPalety) => {
    zatvor()
    if ('akcia' in polozka.ciel) polozka.ciel.akcia()
    else router.push(polozka.ciel.href, { scroll: polozka.ciel.scroll ?? true })
  }

  const naKlaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setAktivna((a) => posunAktivnu(a, vysledky.length, e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const polozka = vysledky[aktivna]
      if (polozka) vyber(polozka)
    } else if (e.key === 'Tab') {
      // v dialógu je jediný ovládací prvok – focus ostáva v ňom
      e.preventDefault()
    }
  }

  const naPozadie = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) zatvor()
  }

  const skupiny = poSkupinach(vysledky)
  return (
    <div {...{ [ATRIBUT_VRSTVY]: '' }} className="fixed inset-0 z-[70] flex items-start justify-center bg-[rgb(14_16_32/0.5)] p-4 pt-[10vh]" onMouseDown={naPozadie}>
      <div role="dialog" aria-modal="true" aria-label="Hľadať" data-rz="paleta" className="flex max-h-[80vh] w-full max-w-[640px] flex-col overflow-hidden rounded-card bg-card tien">
        <label className="flex shrink-0 items-center gap-3 border-b border-line px-4 md:px-5">
          <Icon name="hladat" size={20} className="shrink-0 text-ink-2" />
          <span className="sr-only">{POPIS}</span>
          <input
            ref={vstup}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-zoznam`}
            aria-autocomplete="list"
            aria-activedescendant={vysledky.length > 0 ? idPolozky(aktivna) : undefined}
            value={dopyt}
            onChange={(e) => {
              setDopyt(e.target.value)
              setAktivna(0)
            }}
            onKeyDown={naKlaves}
            placeholder={POPIS}
            autoComplete="off"
            spellCheck={false}
            className="h-14 w-full min-w-0 bg-transparent text-[16px] font-semibold text-ink placeholder:font-medium placeholder:text-ink-2 focus-visible:outline-none md:text-[15px]"
          />
        </label>
        <div id={`${id}-zoznam`} role="listbox" aria-label="Výsledky hľadania" className="min-h-0 flex-1 overflow-auto p-2 empty:hidden">
          {skupiny.map((g, gi) => (
            <div key={`${g.nazov}-${gi}`} role="group" aria-labelledby={`${id}-g${gi}`} className={cx(gi > 0 && 'mt-1.5')}>
              <div id={`${id}-g${gi}`} role="presentation" className="px-3 pb-1 pt-2 stitok-stlpca text-ink-2">
                {g.nazov}
              </div>
              {g.riadky.map(({ p, i }) => {
                const zhodaModulu = p.druh === 'Konfigurátor zákazky' ? /^modul-(\d+)$/.exec(p.id) : null
                const cisloModulu = zhodaModulu ? Number(zhodaModulu[1]) : null
                return (
                  <div
                    key={p.id}
                    id={idPolozky(i)}
                    role="option"
                    aria-selected={i === aktivna}
                    onClick={() => vyber(p)}
                    onMouseMove={() => i !== aktivna && setAktivna(i)}
                    className={cx(
                      'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-left text-[14px] font-bold transition-colors duration-150',
                      i === aktivna ? 'bg-vybrany text-ink' : 'text-ink',
                    )}
                  >
                    {cisloModulu !== null ? (
                      <IkonaKonfiguratora cislo={cisloModulu} velkost="xs" vybrana={i === aktivna} className="size-7 rounded-lg" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={cx(
                          'grid h-7 min-w-7 shrink-0 place-items-center rounded-lg px-1.5 text-[11px] font-extrabold num',
                          i === aktivna ? 'bg-accent text-na-akcente' : 'bg-accent-soft text-accent-ink',
                        )}
                      >
                        {p.tag}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 truncate">{p.nazov}</span>
                    <span className="shrink-0 text-[13px] font-medium text-ink-2 max-sm:hidden">{p.druh}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        {vysledky.length === 0 && (
          <p role="status" className="px-5 py-5 text-sm font-medium text-ink-2">
            Nič sa nenašlo. Skúste iné slovo.
          </p>
        )}
        <div aria-hidden="true" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-2 bg-hlavicka px-4 py-2 text-xs font-semibold text-ink-2 max-md:hidden md:px-5">
          <span className="flex items-center gap-1.5">
            <Kbd surface="card">↑</Kbd>
            <Kbd surface="card">↓</Kbd>
            výber
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd surface="card">Enter</Kbd>
            otvoriť
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd surface="card">Esc</Kbd>
            zavrieť
          </span>
          <span className="ml-auto flex items-center gap-1.5">
            <Kbd surface="card">Ctrl</Kbd>
            <Kbd surface="card">K</Kbd>
            kedykoľvek
          </span>
        </div>
      </div>
    </div>
  )
}
