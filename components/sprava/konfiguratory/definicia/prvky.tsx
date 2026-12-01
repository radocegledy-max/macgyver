'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon, NAZVY_IKON, type IconName } from '@/components/ui/Icon'
import { NADPIS_BLOKU } from '@/components/ui/Nadpisy'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import type { Cislo } from '@/lib/kalkulacia'
import { cislo, d } from '@/lib/kalkulacia/desatinne'
import { parseNum } from '@/lib/kalkulacia/format'
import { vetaNuly } from '@/lib/sprava/definicia/texty'
import { frazyZTextu, znackaZTextu } from '@/lib/sprava/definicia/upravy'
import { nazovIkony } from './ikony'
import { useHlasenieNeplatneho, useMenoZnacky } from './kontext'

/**
 * Spoločné prvky editora definície (Správa → Dlaždice a voľby), poskladané z components/ui: číslo so slovenskou
 * čiarkou (neplatné panel neuloží), značky miestností ako čipy, mriežka ikon, blok panela s nadpisom a tlačidlá riadku
 * (vyššie, nižšie, odobrať). Žiadne id na obrazovke.
 */

// ---------------------------------------------------------------------------------------------------------------
// Číslo
// ---------------------------------------------------------------------------------------------------------------

const naText = (x: Cislo | null) => (x === null ? '' : x.replace('.', ','))

export type PoleCislaProps = {
  popis: ReactNode
  hodnota: Cislo | null
  onZmen: (x: Cislo | null) => void
  /** prázdne pole = null (inak „Doplňte číslo.“) */
  prazdne?: boolean
  jednotka?: ReactNode
  napoveda?: ReactNode
  placeholder?: string
  className?: string
  /** najviac desatinných miest (predvolene 3) */
  miest?: number
  /**
   * číslo musí byť viac ako 0 (počet na kus, v balení, spotreba – kolo k24 b-C2): nula je pri poli označená vetou
   * („V balení musí byť viac ako 0 m²“) a ide do definície – uloženie zastaví overenie s ľudskou vetou v pätke
   */
  kladne?: boolean
  rz?: string
}

/** Číslo s desatinnou čiarkou („1,2“); kanonický tvar ide von, kým je text platný. */
export function PoleCisla({ popis, hodnota, onZmen, prazdne = false, jednotka, napoveda, placeholder, className, miest = 3, kladne = false, rz }: PoleCislaProps) {
  const id = useId()
  const [text, setText] = useState(naText(hodnota))
  const [posledna, setPosledna] = useState(hodnota)
  const hlas = useHlasenieNeplatneho()
  // nová hodnota zvonka (Vrátiť, zmena typu) prepíše text
  if (posledna !== hodnota) {
    setPosledna(hodnota)
    const t = parseNum(text)
    if (!(t !== null && hodnota !== null && d(t).eq(d(hodnota))) && !(text.trim() === '' && hodnota === null)) setText(naText(hodnota))
  }
  const zadane = text.trim() === '' ? null : parseNum(text)
  // nula v kladnom poli ide do definície (pätka ju povie ľudsky – k24 b-C2), panel ju nepočíta medzi nečitateľné čísla
  const nula = kladne && zadane !== null && d(zadane).isZero()
  const chyba = (() => {
    if (text.trim() === '') return prazdne ? null : 'Doplňte číslo.'
    if (zadane === null) return 'Zadajte číslo, napríklad 1,5.'
    if (d(zadane).isNeg()) return 'Číslo nesmie byť záporné.'
    if (d(zadane).decimalPlaces() > miest) return miest === 0 ? 'Zadajte celé číslo.' : `Najviac ${miest} desatinné miesta.`
    if (nula) return vetaNuly(typeof popis === 'string' ? popis : 'Číslo', typeof jednotka === 'string' ? jednotka : undefined)
    return null
  })()
  useEffect(() => {
    hlas(id, chyba !== null && !nula)
    return () => hlas(id, false)
  }, [hlas, id, chyba, nula])
  return (
    <Pole
      popis={popis}
      inputMode="decimal"
      value={text}
      jednotka={jednotka}
      napoveda={napoveda}
      placeholder={placeholder}
      chyba={chyba ?? undefined}
      className={className}
      data-rz={rz}
      onChange={(e) => {
        const t = e.currentTarget.value
        setText(t)
        if (t.trim() === '') {
          if (prazdne) onZmen(null)
          return
        }
        const c = parseNum(t)
        if (c !== null && !d(c).isNeg() && d(c).decimalPlaces() <= miest) {
          const k = cislo(d(c))
          setPosledna(k)
          onZmen(k)
        }
      }}
    />
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Značky miestností
// ---------------------------------------------------------------------------------------------------------------

export type PoleZnaciekProps = {
  popis: string
  znacky: readonly string[]
  onZmen: (z: string[]) => void
  /** známe značky (šablóna miestností, definícia) – návrhy pri písaní */
  navrhy: readonly string[]
  napoveda?: ReactNode
  rz?: string
}

/**
 * Značka z napísaného textu: známa značka, ktorej ľudské meno sa zhoduje („mokrá miestnosť“ → mokra, „kúpeľňa“ →
 * kupelna), inak tvar značky z textu (bez diakritiky, pomlčky).
 */
export function znackaZVstupu(text: string, navrhy: readonly string[], meno: (z: string) => string): string | null {
  const z = znackaZTextu(text)
  if (z === null || navrhy.includes(z)) return z
  return navrhy.find((n) => znackaZTextu(meno(n)) === z) ?? z
}

/**
 * Značky ako čipy s „×“ a pole „Pridať značku“ (Enter alebo tlačidlo); text sa upraví na tvar značky. Čipy, návrhy
 * aj vzor v poli ukazujú značku ľudsky (`nazovZnacky` – kolo k21 C7); uložená hodnota sa nemení.
 */
export function PoleZnaciek({ popis, znacky, onZmen, navrhy, napoveda, rz }: PoleZnaciekProps) {
  const id = useId()
  const meno = useMenoZnacky()
  const [text, setText] = useState('')
  const pridaj = () => {
    const z = znackaZVstupu(text, navrhy, meno)
    if (z && !znacky.includes(z)) onZmen([...znacky, z])
    setText('')
  }
  return (
    <fieldset className="min-w-0" data-rz={rz}>
      <legend className={TRIEDA_STITKU}>{popis}</legend>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {znacky.length === 0 && <span className="text-sm font-medium text-ink-2">žiadna</span>}
        {znacky.map((z) => (
          <span key={z} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card-2 pl-2.5 text-[13px] font-bold text-ink ramik">
            {meno(z)}
            <button type="button" aria-label={`Odobrať značku ${meno(z)}`} onClick={() => onZmen(znacky.filter((x) => x !== z))} className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink">
              <Icon name="zavriet" size={14} />
            </button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <label htmlFor={`${id}-z`} className="sr-only">
          Pridať značku – {popis}
        </label>
        <input
          id={`${id}-z`}
          list={`${id}-n`}
          value={text}
          autoComplete="off"
          placeholder={`napr. ${meno(navrhy.find((n) => !znacky.includes(n)) ?? navrhy[0] ?? 'kupelna')}`}
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              pridaj()
            }
          }}
          className={cx(TRIEDA_POLA, 'max-w-56')}
        />
        <datalist id={`${id}-n`}>
          {navrhy
            .filter((n) => !znacky.includes(n))
            .map((n) => (
              <option key={n} value={meno(n)} />
            ))}
        </datalist>
        <Button variant="secondary" size="sm" onClick={pridaj} aria-label={`Pridať značku – ${popis}`}>
          Pridať
        </Button>
      </div>
      {napoveda && <p className="mt-1 text-sm font-medium text-ink-2">{napoveda}</p>}
    </fieldset>
  )
}

/**
 * Rada pod značkami miestností s príkladmi ľudsky (kolo k21 C7): príklady, ktoré šablóna alebo definícia pozná (inak
 * prvé známe značky) – „… – napríklad „mokrá miestnosť“, „izba“, „kuchyňa“.“
 */
export function RadaZnaciek({ navrhy, priklady }: { navrhy: readonly string[]; priklady: readonly string[] }) {
  const meno = useMenoZnacky()
  const zname = priklady.filter((x) => navrhy.includes(x))
  const zoznam = (zname.length > 0 ? zname : navrhy.slice(0, 3)).map((x) => `„${meno(x)}“`)
  return <>Značky má miestnosť zo šablóny (Správa › Jednotky a miestnosti){zoznam.length > 0 ? ` – napríklad ${zoznam.join(', ')}` : ''}.</>
}

/** Rada pri „Okrem miestností so značkou“: „Napríklad izby bez kúpeľne a kuchyne: „izba“ okrem „mokrá miestnosť“ a „kuchyňa“.“ */
export function RadaOkrem({ uvod = 'Napríklad izby bez kúpeľne a kuchyne' }: { uvod?: string }) {
  const meno = useMenoZnacky()
  return <>{`${uvod}: „${meno('izba')}“ okrem „${meno('mokra')}“ a „${meno('kuchyna')}“.`}</>
}

// ---------------------------------------------------------------------------------------------------------------
// Ikony
// ---------------------------------------------------------------------------------------------------------------

/** Ikony rozhrania, ktoré na dlaždicu nepatria. */
const IKONY_ROZHRANIA = new Set<string>(['hladat', 'mesiac', 'slnko', 'spat', 'sipkaVpravo', 'sipkaDole', 'chevron', 'vratit', 'zavriet', 'kalendar', 'fajka', 'asistent', 'menu', 'dole', 'viac', 'pouzivatel', 'ceruzka'])

/** Ikona dlaždice; neznámy názov (ikona ešte nie je v sade) = vrstvy. */
export function IkonaDlazdice({ ikona, size = 22 }: { ikona: string; size?: number }) {
  const meno = ((NAZVY_IKON as readonly string[]).includes(ikona) ? ikona : 'vrstvy') as IconName
  return <Icon name={meno} size={size} />
}

/** Ikony na výber: sada aplikácie bez ikon rozhrania a ikony, ktoré definícia už používa. */
export function ikonyNaVyber(pouzite: readonly string[]): string[] {
  const zoSady = (NAZVY_IKON as readonly string[]).filter((n) => !IKONY_ROZHRANIA.has(n))
  return [...new Set([...zoSady, ...pouzite.filter((n) => (NAZVY_IKON as readonly string[]).includes(n))])]
}

/**
 * Mriežka ikon (rádiá vo `fieldset`) – vybraná má rámik akcentom. Prázdna `ikona` = nič vybrané (nový rýchly štart –
 * kolo k23 b-C4), `chyba` pod mriežkou. Názvy ikon ľudsky pre čítačku aj pri prejdení myšou (`nazovIkony`).
 */
export function VyberIkony({ ikona, ikony, onZmen, popis = 'Ikona', chyba }: { ikona: string; ikony: readonly string[]; onZmen: (i: string) => void; popis?: string; chyba?: string }) {
  const id = useId()
  const zoznam = ikona === '' || ikony.includes(ikona) ? ikony : [ikona, ...ikony]
  return (
    <fieldset className="min-w-0" aria-describedby={chyba ? `${id}-chyba` : undefined}>
      <legend className={TRIEDA_STITKU}>{popis}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {zoznam.map((i) => (
          <label key={i} title={nazovIkony(i)} className="relative grid size-11 cursor-pointer place-items-center rounded-xl bg-card text-ink-2 ramik-pola has-[:checked]:bg-accent-soft has-[:checked]:text-accent-ink has-[:checked]:shadow-[inset_0_0_0_2px_var(--color-accent)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
            <input type="radio" name={`${id}-ikona`} value={i} checked={i === ikona} onChange={() => onZmen(i)} className="sr-only" aria-label={nazovIkony(i)} />
            <IkonaDlazdice ikona={i} size={20} />
          </label>
        ))}
      </div>
      {chyba && (
        <p id={`${id}-chyba`} className="mt-1.5 text-sm font-semibold text-error">
          {chyba}
        </p>
      )}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Rozloženie panela
// ---------------------------------------------------------------------------------------------------------------

/** Blok panela: nadpis 15 px / 800, tichá veta, obsah (odstup nad ďalším blokom). */
export function Blok({ nadpis, popis, children, className, akcie, rz }: { nadpis: ReactNode; popis?: ReactNode; children?: ReactNode; className?: string; akcie?: ReactNode; rz?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cx('mt-6 first:mt-0', className)} data-rz={rz}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id={id} className={NADPIS_BLOKU}>
          {nadpis}
        </h3>
        {akcie}
      </div>
      {popis && <p className="mt-0.5 text-[13px] font-medium text-ink-2">{popis}</p>}
      {children !== undefined && <div className="mt-2.5">{children}</div>}
    </section>
  )
}

const TLACIDLO_RIADKU = 'grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card-2 hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent'

/** Vyššie / nižšie / odobrať pri riadku zoznamu v paneli (na okraji `aria-disabled`, focus neodíde). */
export function TlacidlaRiadku({ nazov, prvy, posledny, onPosun, onOdober, textOdobrat = 'Odobrať' }: { nazov: string; prvy: boolean; posledny: boolean; onPosun?: (smer: -1 | 1) => void; onOdober?: () => void; textOdobrat?: string }) {
  return (
    <span className="flex shrink-0">
      {onPosun && (
        <>
          <button type="button" data-smer="hore" aria-label={`Posunúť ${nazov} vyššie`} aria-disabled={prvy || undefined} onClick={() => !prvy && onPosun(-1)} className={TLACIDLO_RIADKU}>
            <Icon name="chevron" size={18} className="-rotate-90" />
          </button>
          <button type="button" data-smer="dole" aria-label={`Posunúť ${nazov} nižšie`} aria-disabled={posledny || undefined} onClick={() => !posledny && onPosun(1)} className={TLACIDLO_RIADKU}>
            <Icon name="chevron" size={18} className="rotate-90" />
          </button>
        </>
      )}
      {onOdober && (
        <button type="button" aria-label={`${textOdobrat} ${nazov}`} onClick={onOdober} className={TLACIDLO_RIADKU} data-rz="odobrat">
          <Icon name="zavriet" size={16} />
        </button>
      )}
    </span>
  )
}

/** Zaškrtnutie s popisom vedľa (natívny checkbox, cieľ 44 px). */
export function Zaskrtni({ popis, napoveda, checked, onZmen, rz }: { popis: ReactNode; napoveda?: ReactNode; checked: boolean; onZmen: (x: boolean) => void; rz?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2" data-rz={rz}>
      <input type="checkbox" checked={checked} onChange={(e) => onZmen(e.currentTarget.checked)} className="mt-0.5 shrink-0" />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{popis}</span>
        {napoveda && <span className="mt-0.5 block text-[13px] font-medium text-ink-2">{napoveda}</span>}
      </span>
    </label>
  )
}

/** Riadok zoznamu v paneli (rámik, odsadenie) – parametre, voľby, súčasti, výskyty štartu. */
export const RIADOK_PANELA = 'rounded-card border border-line bg-card p-3'

/**
 * Riadok zoznamu v paneli, ktorý sa rozbalí (parameter, súčasť): hlavička s názvom a tichým popisom (tlačidlo
 * s `aria-expanded`) a vpravo činy riadku; obsah pod ňou cez celú šírku riadku.
 */
export function RozbalovaciRiadok({
  nazov,
  popis,
  otvoreny,
  onPrepni,
  cinnosti,
  children,
  rz,
}: {
  nazov: ReactNode
  popis?: ReactNode
  otvoreny: boolean
  onPrepni: (o: boolean) => void
  cinnosti?: ReactNode
  children: ReactNode
  rz?: string
}) {
  const id = useId()
  return (
    <div className={RIADOK_PANELA} data-rz={rz} data-otvorene={otvoreny || undefined}>
      <div className="flex items-start gap-1">
        <button
          type="button"
          aria-expanded={otvoreny}
          aria-controls={`${id}-obsah`}
          onClick={() => onPrepni(!otvoreny)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 text-left transition-colors duration-150 hover:bg-card-2"
        >
          <Icon name="chevron" size={16} strokeWidth={2.2} className={cx('shrink-0 text-ink-2 transition-transform duration-200', otvoreny ? '-rotate-90' : 'rotate-90')} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold text-ink [overflow-wrap:anywhere]">{nazov}</span>
            {popis && <span className="block text-[13px] font-medium text-ink-2 [overflow-wrap:anywhere]">{popis}</span>}
          </span>
        </button>
        {cinnosti}
      </div>
      <div id={`${id}-obsah`} hidden={!otvoreny} className="pt-2">
        {otvoreny && children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Frázy a slová pre agenta
// ---------------------------------------------------------------------------------------------------------------

export type PoleFrazProps = {
  popis: string
  hodnota: readonly string[]
  onZmen: (f: string[]) => void
  napoveda: ReactNode
  /** najviac znakov jednej frázy (slová 80) */
  max?: number
  /** najviac fráz (predvolene 10; dlaždica 20) */
  pocet?: number
  placeholder?: string
  rz?: string
}

/**
 * Slová alebo frázy pre agenta oddelené čiarkou – uložia sa normalizované (malé, bez diakritiky) po opustení poľa;
 * Admin hneď vidí, ako ich agent porovnáva (k16 B2 bod 4).
 */
export function PoleFraz({ popis, hodnota, onZmen, napoveda, max = 120, pocet = 10, placeholder = 'napr. izby, izieb', rz }: PoleFrazProps) {
  const [text, setText] = useState(hodnota.join(', '))
  const [posledna, setPosledna] = useState(hodnota)
  if (posledna !== hodnota) {
    setPosledna(hodnota)
    if (frazyZTextu(text, max, pocet).join('|') !== hodnota.join('|')) setText(hodnota.join(', '))
  }
  return (
    <Pole
      popis={popis}
      value={text}
      maxLength={600}
      placeholder={placeholder}
      onChange={(e) => setText(e.currentTarget.value)}
      onBlur={() => {
        const f = frazyZTextu(text, max, pocet)
        setText(f.join(', '))
        onZmen(f)
      }}
      napoveda={napoveda}
      data-rz={rz}
    />
  )
}
