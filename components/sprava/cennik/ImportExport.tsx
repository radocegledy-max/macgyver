'use client'

import { useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { delitelDph } from '@/lib/kalkulacia/dph-cennika'
import { fcislo, mjL, pct, plural } from '@/lib/kalkulacia/format'
import { exportCennika, nahladImportuCennika, pouziImportCennika, vratZmenuCennika, vzorImportuCennika } from '@/lib/sprava/akcie'
import type { DphCennika, NahladImportuCennika, RabatDodavatelaImportu, RiadokImportuPremenovany, RiadokImportuZmeneny, SuborNaStiahnutie, VysledokImportuCennika, ZmenaPolaImportu } from '@/lib/sprava/typy'
import type { VstupFiltraCennika } from '@/lib/sprava/vstupy'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B, MAX_SUBOR_TEXT } from '@/lib/subory'
import { Zaskrtnutie } from '@/components/sprava/prvky'
import {
  noviDodavateliaImportu,
  poctyNahladuImportu,
  textBezZmeny,
  textVratenia,
  textVysledkuImportu,
  vetaBuducejCeny,
  vetaDphImportu,
  vetaPredajaZoSuboru,
  vetaRozpracovanych,
  vetaUkazok,
} from './formular'
import { NADPIS_BLOKU } from './polia'
import { cenaMj, nazovModulu, textRabatu } from './stav'

/** Stiahne súbor z odpovede servera (base64) cez dočasný odkaz – prehliadač ho uloží ako prílohu. */
export function stiahniSubor(s: SuborNaStiahnutie, nazov: string = s.nazov): void {
  const binarne = atob(s.base64)
  const bajty = new Uint8Array(binarne.length)
  for (let i = 0; i < binarne.length; i++) bajty[i] = binarne.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bajty], { type: s.typ }))
  const a = document.createElement('a')
  a.href = url
  a.download = nazov
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** „Stiahnuť vzor“ = XLSX s hlavičkou formátu importu a dvoma ukážkovými riadkami (dá sa hneď naimportovať). */
export async function stiahniVzor(): Promise<string | null> {
  const v = await vzorImportuCennika()
  if (!v.ok) return v.sprava
  stiahniSubor(v.subor)
  return null
}

export type PonukaImportuExportuProps = {
  /** aktuálny filter obrazovky (export ignoruje stránkovanie) */
  filter: VstupFiltraCennika
  /** počet položiek vo filtri */
  pocet: number
  /** otvorí import (Admin); null = bez importu (Rozpočtár iba exportuje) */
  onImport: (() => void) | null
  /** stav exportu (pracuje / stiahnuté / chyba) – obrazovka ho ukáže v ozname */
  onHlasenie: (h: Hlasenie | null) => void
}

/**
 * „Import a export“ v hlavičke Položiek a cien – jedno vedľajšie tlačidlo s ponukou (`PonukaAkcii`): Import z Excelu
 * alebo CSV (Admin), vzor importu a export aktuálneho filtra do Excelu / CSV (ten istý formát ako import).
 */
export function PonukaImportuExportu({ filter, pocet, onImport, onHlasenie }: PonukaImportuExportuProps) {
  const [pracuje, setPracuje] = useState(false)
  const stiahni = async (format: 'xlsx' | 'csv') => {
    setPracuje(true)
    onHlasenie({ druh: 'pracuje', text: 'Pripravuje sa export…' })
    const v = await exportCennika(format, filter)
    setPracuje(false)
    if (!v.ok) return onHlasenie({ druh: 'chyba', text: v.sprava })
    stiahniSubor(v.subor)
    onHlasenie({ druh: 'ok', text: `Export je stiahnutý (${v.subor.nazov}).` })
  }
  const vzor = async () => {
    setPracuje(true)
    onHlasenie({ druh: 'pracuje', text: 'Pripravuje sa vzor…' })
    const chyba = await stiahniVzor()
    setPracuje(false)
    onHlasenie(chyba ? { druh: 'chyba', text: chyba } : null)
  }
  return (
    <PonukaAkcii
      rz="import-export"
      tlacidlo={
        <>
          {onImport ? 'Import a export' : 'Export'}
          <Icon name="dole" />
        </>
      }
      triedaTlacidla={buttonClass({ variant: 'secondary', size: 'md' })}
      hlavicka={<span className="num">Export: {plural(pocet, 'položka', 'položky', 'položiek')} podľa filtra</span>}
      polozky={[
        ...(onImport
          ? ([
              { text: 'Importovať z Excelu alebo CSV…', onClick: onImport, rz: 'importovat' },
              { text: 'Stiahnuť vzor importu', onClick: () => void vzor(), disabled: pracuje },
              { druh: 'oddelovac' },
            ] as const)
          : []),
        { text: 'Exportovať do Excelu (.xlsx)', onClick: () => void stiahni('xlsx'), disabled: pracuje, rz: 'export-xlsx' },
        { text: 'Exportovať do CSV (oddeľovač ;)', onClick: () => void stiahni('csv'), disabled: pracuje, rz: 'export-csv' },
      ]}
    />
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------------------------

type Krok =
  | { druh: 'vyber' }
  /**
   * `premenovat` = riadky ponúknutých premenovaní, ktoré Admin ťukol (nič predoznačené – kolo k21 B9); `sDph` = voľba
   * „Ceny v súbore sú s DPH“, s ktorou náhľad vznikol (použitie ju pošle tú istú – k25 R1)
   */
  | { druh: 'nahlad'; subor: File; nahlad: NahladImportuCennika; premenovat: ReadonlySet<number>; sDph: boolean }
  /** `vratene` = text po „Vrátiť import“ (kolo k23 b-B4); null = import platí */
  | { druh: 'vysledok'; vysledok: VysledokImportuCennika; vratene: string | null }

/** Koľko riadkov skupiny náhľadu sa ukáže hneď (zvyšok „Ukázať všetky“) – veľký súbor nezahltí stránku. */
const NAHLAD_RIADKOV = 30

function Skupina<T>({ nazov, polozky, riadok, rz, ton = 'neutralny' }: { nazov: string; polozky: readonly T[]; riadok: (x: T) => ReactNode; rz: string; ton?: 'neutralny' | 'chyba' }) {
  const id = useId()
  const [vsetky, setVsetky] = useState(false)
  if (polozky.length === 0) return null
  const ukazane = vsetky ? polozky : polozky.slice(0, NAHLAD_RIADKOV)
  return (
    <section aria-labelledby={`${id}-h`} className="mt-5" data-rz={rz}>
      <h3 id={`${id}-h`} className={cx('text-[13px] font-extrabold', ton === 'chyba' ? 'text-error' : 'text-ink')}>
        {nazov} <span className="font-semibold text-ink-2 num">({polozky.length})</span>
      </h3>
      <ul className="mt-2 overflow-hidden rounded-card bg-card ramik">{ukazane.map(riadok)}</ul>
      {polozky.length > ukazane.length && (
        <Button variant="link" size="tight" onClick={() => setVsetky(true)}>
          Ukázať všetky ({polozky.length})
        </Button>
      )}
    </section>
  )
}

/** Riadok náhľadu v boxe skupiny: oddeľovač `line-2` ako riadky tabuľky. */
const RIADOK = 'border-t border-line-2 px-3.5 py-2.5 text-[13px] font-medium first:border-t-0'

/** Zmenené polia riadku náhľadu: „Cena (od 29. 11. 2026): nákup 220,00 € → nákup 240,00 €“. */
function RozdielRiadku({ rozdiel }: { rozdiel: readonly ZmenaPolaImportu[] }) {
  return (
    <ul className="mt-1">
      {rozdiel.map((z) => (
        <li key={z.pole} className="flex flex-wrap gap-x-1.5">
          <span className="text-ink-2">{z.popis}:</span>
          <span className="text-ink-2 line-through decoration-ink-3">{z.stara || 'prázdne'}</span>
          <span aria-hidden="true">→</span>
          <span className="sr-only">na</span>
          <span className="font-semibold">{z.nova || 'prázdne'}</span>
        </li>
      ))}
    </ul>
  )
}

/** Predaj / MJ pri zmenenej cene (kolo k23 b-B1): „Predaj / MJ: 592,80 € → 638,40 €“ – ten istý tvar ako rozdiel. */
function PredajRiadku({ predaj }: { predaj: NonNullable<RiadokImportuZmeneny['predaj']> }) {
  return (
    <span className="flex flex-wrap gap-x-1.5" data-rz="predaj-importu">
      <span className="text-ink-2">Predaj / MJ:</span>
      <span className="text-ink-2 line-through decoration-ink-3">{cenaMj(predaj.stary)}</span>
      <span aria-hidden="true">→</span>
      <span className="sr-only">na</span>
      <span className="font-semibold num">{cenaMj(predaj.novy)}</span>
    </span>
  )
}

/**
 * Ponúknuté premenovanie (kolo k21 B9): riadok bez zhody a položka, ktorá v súbore chýba. Jedno tlačidlo – bez neho
 * pribudne nová položka ako doteraz; po ťuknutí sa existujúca položka premenuje (a jej zmeny zo súboru sa zapíšu
 * k nej), „Vrátiť“ voľbu zruší.
 */
function ParPremenovania({ r, zvoleny, onPrepni }: { r: RiadokImportuPremenovany; zvoleny: boolean; onPrepni: () => void }) {
  const ostatne = r.rozdiel.filter((z) => z.pole !== 'nazov')
  return (
    <li className={RIADOK} data-premenovanie={r.riadok} data-zvolene={zvoleny || undefined}>
      <span className="text-ink-2 num">r. {r.riadok}</span>{' '}
      <span className="font-semibold">{zvoleny ? `„${r.staryNazov}“ sa premenuje na „${r.nazov}“.` : `Premenovať „${r.staryNazov}“ na „${r.nazov}“?`}</span>
      <span className="text-ink-2"> · {nazovModulu(r.modulKod)}</span>
      <span className="mt-1 block text-ink-2">
        {zvoleny
          ? 'Dlaždice, ktoré ju používajú, ju budú používať ďalej.'
          : `„${r.staryNazov}“ v súbore nie je. Bez premenovania pribudne „${r.nazov}“ ako nová položka a „${r.staryNazov}“ ostane.`}
      </span>
      {zvoleny && ostatne.length > 0 && <RozdielRiadku rozdiel={ostatne} />}
      {zvoleny && r.rabatDodavatela && <RabatDodavatela r={r.rabatDodavatela} />}
      <Button
        variant={zvoleny ? 'quiet' : 'secondary'}
        size="sm"
        onClick={onPrepni}
        aria-label={zvoleny ? `Vrátiť – „${r.nazov}“ bude nová položka` : `Premenovať „${r.staryNazov}“ na „${r.nazov}“`}
        className="mt-2"
      >
        {zvoleny ? 'Vrátiť' : 'Premenovať'}
      </Button>
    </li>
  )
}

/** Pri riadku náhľadu: rabat ceny je predvolený rabat dodávateľa (v súbore nebol). */
function RabatDodavatela({ r }: { r: RabatDodavatelaImportu }) {
  return (
    <span className="mt-1 block text-ink-2" data-rz="rabat-dodavatela">
      Rabat {pct(r.rabat)} podľa dodávateľa {r.dodavatel} – v súbore nebol.
    </span>
  )
}

export type ImportCennikaProps = {
  /** po použití importu (obrazovka sa obnoví sama – server volá revalidatePath) */
  onHotovo?: () => void
  /**
   * sadzba DPH a nastavenie „Cenníkové ceny dodávateľov zadávam“ (k25 R1) – voľba „Ceny v súbore sú s DPH“, predvolená
   * podľa neho; null / chýba = bez voľby (ceny v súbore bez DPH ako doteraz)
   */
  dph?: DphCennika | null
}

/**
 * Voľba „Ceny v súbore sú s DPH“ (k25 R1) – pred výberom súboru aj v náhľade (prepnutie náhľad prepočíta). Klik platí
 * hneď, nič sa neuloží, kým admin import nepoužije.
 */
function VolbaDphImportu({ dph, sDph, onZmena, disabled, className }: { dph: DphCennika; sDph: boolean; onZmena: (x: boolean) => void; disabled?: boolean; className?: string }) {
  return (
    <Zaskrtnutie
      className={className}
      popis="Ceny v súbore sú s DPH"
      napoveda={`Nákup aj cenníková cena sa uložia bez DPH (÷\u00a0${fcislo(delitelDph(dph.sadzba), 2, 4)}). Stĺpec „S DPH“ (áno / nie) v súbore má prednosť.`}
      checked={sDph}
      onChange={onZmena}
      disabled={disabled}
      rz="ceny-s-dph"
    />
  )
}

/**
 * Import cenníka z XLSX / CSV (Koncept 2 „Formát importu cenníka“): výber súboru (aj potiahnutím) → náhľad (nové,
 * zmenené s rozdielom stará → nová, bez zmeny, chybné s dôvodom pri riadku, noví dodávatelia, rozpoznané
 * a ignorované stĺpce) → potvrdenie → výsledok. Súbor číta server; dlhé zoznamy náhľadu sa ukazujú po častiach.
 */
export function ImportCennika({ onHotovo, dph = null }: ImportCennikaProps) {
  const id = useId()
  const [krok, setKrok] = useState<Krok>({ druh: 'vyber' })
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [tahanie, setTahanie] = useState(false)
  // „Ceny v súbore sú s DPH“ – predvolené podľa nastavenia firmy (k25 R1)
  const [sDph, setSDph] = useState(dph?.sDph ?? false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const vstup = useRef<HTMLInputElement | null>(null)

  /** Formulár pre server: súbor a voľba s DPH (iba zapnutá – bez nej server ráta bez DPH). */
  const formularImportu = (subor: File, sDphSuboru: boolean) => {
    const formular = new FormData()
    formular.set('subor', subor)
    if (dph && sDphSuboru) formular.set('sDph', '1')
    return formular
  }

  const nacitajNahlad = async (subor: File, sDphSuboru: boolean = sDph) => {
    if (subor.size > MAX_SUBOR_B) return setHlasenie({ druh: 'chyba', text: HLASKA_VELKY_SUBOR })
    if (!/\.(xlsx|csv)$/i.test(subor.name)) return setHlasenie({ druh: 'chyba', text: 'Súbor musí byť Excel (.xlsx) alebo CSV (.csv).' })
    setHlasenie({ druh: 'pracuje', text: `Číta sa ${subor.name} a porovnáva s cenníkom…` })
    const v = await nahladImportuCennika(formularImportu(subor, sDphSuboru))
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setKrok({ druh: 'nahlad', subor, nahlad: v.nahlad, premenovat: new Set(), sDph: sDphSuboru })
  }

  /** Prepnutie „s DPH“ v náhľade: ten istý súbor znova s novou voľbou (voľby premenovaní sa začnú odznova). */
  const prepniDph = (x: boolean) => {
    setSDph(x)
    if (krok.druh === 'nahlad') void nacitajNahlad(krok.subor, x)
  }

  const pouzi = async () => {
    if (krok.druh !== 'nahlad') return
    setHlasenie({ druh: 'pracuje', text: 'Import sa zapisuje do cenníka…' })
    const v = await pouziImportCennika(formularImportu(krok.subor, krok.sDph), krok.nahlad.odtlacok, [...krok.premenovat])
    if (!v.ok) {
      const subor = krok.subor
      const sDphSuboru = krok.sDph
      return setHlasenie({
        druh: 'chyba',
        text: v.sprava,
        akcia: v.dovod === 'konflikt' ? { text: 'Nový náhľad', onClick: () => void nacitajNahlad(subor, sDphSuboru) } : undefined,
      })
    }
    setHlasenie(null)
    setKrok({ druh: 'vysledok', vysledok: v, vratene: null })
    onHotovo?.()
  }

  // „Vrátiť import“ (kolo k23 b-B4): ceny a zmeny dávky preč – cenník je ako pred importom; bez potvrdenia
  const vratit = async () => {
    if (krok.druh !== 'vysledok' || !krok.vysledok.davka) return
    setHlasenie({ druh: 'pracuje', text: 'Import sa vracia…' })
    const v = await vratZmenuCennika(krok.vysledok.davka)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setKrok({ ...krok, vratene: textVratenia(v, 'import') })
    onHotovo?.()
  }

  const vzor = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Pripravuje sa vzor…' })
    const chyba = await stiahniVzor()
    setHlasenie(chyba ? { druh: 'chyba', text: chyba } : null)
  }

  const pustenie = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setTahanie(false)
    const subor = e.dataTransfer.files[0]
    if (subor) void nacitajNahlad(subor)
  }

  if (krok.druh === 'vysledok') {
    const zakazky = vetaRozpracovanych(krok.vysledok.zakazky)
    const vratene = krok.vratene !== null
    // jeden riadok stavu: výsledok importu („· Vrátiť import“ vedľa), počas vracania a po ňom jeho text (k23 b-B4)
    const text = hlasenie?.druh === 'pracuje' ? hlasenie.text : (krok.vratene ?? textVysledkuImportu(krok.vysledok))
    return (
      <div data-rz="vysledok-importu" aria-busy={pracuje || undefined}>
        <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card px-[18px] py-3', vratene ? 'bg-card ramik' : 'bg-profit-soft')}>
          <p role="status" className={cx('min-w-0 flex-1 py-1', vratene ? 'font-bold text-ink' : 'font-extrabold text-profit')}>
            {text}
          </p>
          {!vratene && krok.vysledok.davka && (
            <button
              type="button"
              onClick={() => void vratit()}
              disabled={pracuje}
              className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-bold text-profit underline underline-offset-2 disabled:opacity-50"
              data-rz="vratit-import"
            >
              Vrátiť import
            </button>
          )}
        </div>
        {hlasenie?.druh === 'chyba' && (
          <p role="alert" className="mt-2 rounded-xl bg-error-soft px-3 py-2 text-sm font-semibold text-error">
            {hlasenie.text}
          </p>
        )}
        {!vratene && zakazky && (
          <p className="mt-3 text-[13px] font-medium text-ink" data-rz="zakazky-importu">
            {zakazky}
          </p>
        )}
        {!vratene && <p className="mt-3 text-[13px] font-medium text-ink-2">Zoznam cenníka je obnovený. Zmenené ceny majú v histórii zdroj „import“.</p>}
        <div className="mt-4">
          <Button variant="secondary" onClick={() => setKrok({ druh: 'vyber' })} disabled={pracuje}>
            Importovať ďalší súbor
          </Button>
        </div>
      </div>
    )
  }

  if (krok.druh === 'nahlad') {
    const n = krok.nahlad
    const noviDodavatelia = noviDodavateliaImportu(n)
    const zmien = n.nove.length + n.zmenene.length + noviDodavatelia.length
    const premenovania = n.premenovania ?? []
    const pocty = poctyNahladuImportu(n, krok.premenovat)
    // riadok s ponúknutým premenovaním je v zozname párov (s tým, čo sa s ním stane), nie medzi novými
    const vPare = new Set(premenovania.map((p) => p.riadok))
    const prepni = (riadok: number) => {
      const premenovat = new Set(krok.premenovat)
      if (!premenovat.delete(riadok)) premenovat.add(riadok)
      setKrok({ ...krok, premenovat })
    }
    const ukazky = vetaUkazok(n.ukazky)
    const predajZoSuboru = vetaPredajaZoSuboru(n.predajZoSuboru)
    const vetaDph = vetaDphImportu(n.dph)
    const dlazdice: [string, number, string][] = [
      ['Nové', pocty.nove, 'nove'],
      ['Zmenené', pocty.zmenene, 'zmenene'],
      ['Bez zmeny', n.bezZmeny.length, 'bez-zmeny'],
      ['Chybné', n.chybne.length, 'chybne'],
    ]
    return (
      <div data-rz="nahlad-importu" aria-busy={pracuje || undefined}>
        <p className="text-[13px] font-medium text-ink-2">
          Súbor <span className="font-bold text-ink">{n.nazovSuboru}</span> – nič sa ešte neuložilo. Skontrolujte zmeny a potvrďte ich.
        </p>
        {dph && <VolbaDphImportu dph={dph} sDph={krok.sDph} onZmena={prepniDph} disabled={pracuje} className="mt-1" />}
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {dlazdice.map(([nazov, pocet, kluc]) => (
            <div
              key={kluc}
              data-pocet={kluc}
              className={cx('rounded-card px-3.5 py-2.5', kluc === 'chybne' && pocet > 0 ? 'bg-error-soft text-error' : 'bg-card text-ink ramik')}
            >
              <dt className={cx('stitok-stlpca', kluc === 'chybne' && pocet > 0 ? 'text-error' : 'text-ink-2')}>{nazov}</dt>
              <dd className="mt-0.5 text-[24px] font-extrabold leading-8 num">{pocet}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] font-medium text-ink-2">
          Rozpoznané stĺpce: {n.stlpce.rozpoznane.join(', ') || '—'}.
          {n.stlpce.ignorovane.length > 0 && <> Ignorované: {n.stlpce.ignorovane.join(', ')}.</>}
        </p>
        {/* ceny s DPH: obe ceny pri prvých riadkoch (k25 R1) */}
        {vetaDph && (
          <p className="mt-2 text-[13px] font-semibold text-ink" data-rz="dph-importu">
            {vetaDph}
          </p>
        )}
        {predajZoSuboru && (
          <p className="mt-2 text-[13px] font-semibold text-warn-ink" data-rz="predaj-zo-suboru">
            {predajZoSuboru}
          </p>
        )}
        {ukazky && (
          <p className="mt-2 text-[13px] font-semibold text-warn-ink" data-rz="ukazky-importu">
            {ukazky}
          </p>
        )}

        <Skupina
          nazov="Noví dodávatelia – pri importe sa založia"
          polozky={noviDodavatelia}
          rz="import-dodavatelia"
          riadok={(d) => (
            <li key={d.nazov} className={RIADOK}>
              <span className="font-semibold">{d.nazov}</span>
              {d.pocetRiadkov > 0 && <span className="text-ink-2"> · {plural(d.pocetRiadkov, 'riadok', 'riadky', 'riadkov')}</span>}
            </li>
          )}
        />
        <Skupina
          nazov="Chybné riadky – preskočia sa"
          ton="chyba"
          polozky={n.chybne}
          rz="import-chybne"
          riadok={(r) => (
            <li key={`c${r.riadok}`} className={RIADOK}>
              <span className="text-ink-2 num">r. {r.riadok}</span> <span className="font-semibold">{r.nazov || 'bez názvu'}</span>
              <span className="block text-error">{r.dovod}</span>
            </li>
          )}
        />
        <Skupina
          nazov="Možno premenované"
          polozky={premenovania}
          rz="import-premenovania"
          riadok={(r) => <ParPremenovania key={`p${r.riadok}`} r={r} zvoleny={krok.premenovat.has(r.riadok)} onPrepni={() => prepni(r.riadok)} />}
        />
        <Skupina
          nazov="Zmenené"
          polozky={n.zmenene}
          rz="import-zmenene"
          riadok={(r) => (
            <li key={`z${r.riadok}`} className={RIADOK}>
              <span className="text-ink-2 num">r. {r.riadok}</span> <span className="font-semibold">{r.nazov}</span>
              <span className="text-ink-2"> · {nazovModulu(r.modulKod)}</span>
              <RozdielRiadku rozdiel={r.rozdiel} />
              {r.predaj && <PredajRiadku predaj={r.predaj} />}
              {r.rabatDodavatela && <RabatDodavatela r={r.rabatDodavatela} />}
              {r.upozornenia.map((u) => (
                <span key={u} className="mt-1 block text-warn-ink">
                  {u}
                </span>
              ))}
            </li>
          )}
        />
        <Skupina
          nazov="Nové položky"
          polozky={n.nove.filter((r) => !vPare.has(r.riadok))}
          rz="import-nove"
          riadok={(r) => (
            <li key={`n${r.riadok}`} className={RIADOK}>
              <span className="text-ink-2 num">r. {r.riadok}</span> <span className="font-semibold">{r.nazov}</span>
              <span className="text-ink-2">
                {' '}
                · {nazovModulu(r.modulKod)}
                {r.sekcia ? ` · ${r.sekcia}` : ''}
                {r.mj ? ` · ${mjL(r.mj)}` : ''}
                {/* cena, ako ju import prečítal – kontrola desatinnej čiarky a stĺpcov ešte pred použitím */}
                {r.cena === null
                  ? ' · bez ceny'
                  : r.cena.cennikovaCena !== null
                    ? ` · cenník ${cenaMj(r.cena.cennikovaCena)}${textRabatu(r.cena.rabat) ? ` ${textRabatu(r.cena.rabat)}` : ''}`
                    : ` · nákup ${cenaMj(r.cena.nakupMj)}`}
              </span>
              {r.rabatDodavatela && <RabatDodavatela r={r.rabatDodavatela} />}
              {/* budúci „Platí od“: dovtedy bez ceny – nákup a predaj, ktoré vtedy budú (k24 b-B5) */}
              {r.buduca && (
                <span className="mt-1 block text-warn-ink" data-rz="buduca-cena">
                  {vetaBuducejCeny(r.buduca)}
                </span>
              )}
              {r.upozornenia.map((u) => (
                <span key={u} className="mt-1 block text-warn-ink">
                  {u}
                </span>
              ))}
            </li>
          )}
        />
        {n.bezZmeny.length > 0 && <p className="mt-5 text-[13px] font-medium text-ink-2">{textBezZmeny(n.bezZmeny.length)}</p>}

        <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-card px-5 pb-1 pt-3 md:-mx-6 md:px-6">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void pouzi()} disabled={pracuje || zmien === 0}>
              {zmien === 0 ? 'Nie je čo importovať' : 'Použiť import'}
            </Button>
            <Button variant="quiet" onClick={() => setKrok({ druh: 'vyber' })} disabled={pracuje}>
              Vybrať iný súbor
            </Button>
          </div>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      </div>
    )
  }

  return (
    <div data-rz="vyber-importu" aria-busy={pracuje || undefined}>
      {dph && <VolbaDphImportu dph={dph} sDph={sDph} onZmena={setSDph} disabled={pracuje} className="mb-2" />}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setTahanie(true)
        }}
        onDragLeave={() => setTahanie(false)}
        onDrop={pustenie}
        className={cx(
          'rounded-card border border-dashed px-5 py-5 transition-colors duration-150',
          tahanie ? 'border-accent bg-accent-soft' : 'border-ramik-2 bg-pas',
        )}
      >
        <label htmlFor={`${id}-subor`} className={NADPIS_BLOKU}>
          Súbor cenníka
        </label>
        <p id={`${id}-n`} className="mt-1 text-[13px] font-medium text-ink-2">
          Excel (.xlsx) alebo CSV (.csv), najviac {MAX_SUBOR_TEXT}. Môžete ho sem aj potiahnuť.
        </p>
        {/* pretiahnutie rieši celá sivá plocha (vyššie), nie samotné pole */}
        <VyberSuboru
          ref={vstup}
          id={`${id}-subor`}
          vzhlad="hlavne"
          pretiahnutie={false}
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          aria-describedby={`${id}-n`}
          disabled={pracuje}
          onChange={(e) => {
            const subor = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (subor) void nacitajNahlad(subor)
          }}
          className="mt-3"
        />
      </div>
      <RiadokStavu hlasenie={hlasenie} />
      <h3 className={`${NADPIS_BLOKU} mt-6 border-t border-line-2 pt-5`}>Ako má súbor vyzerať</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] font-medium text-ink-2 marker:text-ink-3">
        <li>Hlavička je prvý riadok so stĺpcom „Názov“; stĺpce sa spoznajú podľa názvu v ľubovoľnom poradí.</li>
        <li>
          {/* pár premenovania iba v súbore so stĺpcami Sekcia a MJ – tvar exportu, aj CSV (k21 B9, fáza C) */}
          Položka sa páruje podľa kódu, inak podľa názvu a konfigurátora. Riadok bez zhody je nová položka – keď v súbore so stĺpcami Sekcia a MJ
          (ako v exporte) chýba práve jedna položka toho istého konfigurátora, sekcie a MJ, náhľad ponúkne jej premenovanie.
        </li>
        <li>
          Zmenená cena sa porovná s dnešnou a pribudne do histórie s dátumom zo stĺpca „Platí od“ (prázdny, dátum doterajšej ceny alebo starší = dnes);
          staré ceny ostávajú. Predaj / MJ sa neimportuje – počíta sa z nákupu a prirážky.
        </li>
        <li>Cenníková cena bez rabatu dostane predvolený rabat dodávateľa (Správa → Ceny a prirážky), ak ho dodávateľ má.</li>
        <li>Ceny s DPH sa pri importe prepočítajú a uložia bez DPH – voľba nad súborom alebo stĺpec „S DPH“ (áno / nie). Export z aplikácie je bez DPH.</li>
        <li>Najjednoduchšie: vyexportujte cenník, upravte ho v Exceli a nahrajte späť.</li>
      </ul>
      <div className="mt-4">
        <Button variant="secondary" onClick={() => void vzor()} disabled={pracuje}>
          Stiahnuť vzor
        </Button>
      </div>
    </div>
  )
}
