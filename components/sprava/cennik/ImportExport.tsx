'use client'

import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { mjL, pct, plural } from '@/lib/kalkulacia/format'
import { exportCennika, nahladImportuCennika, pouziImportCennika } from '@/lib/sprava/akcie'
import type { NahladImportuCennika, RabatDodavatelaImportu, SuborNaStiahnutie, VysledokImportuCennika } from '@/lib/sprava/typy'
import type { VstupFiltraCennika } from '@/lib/sprava/vstupy'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B, MAX_SUBOR_TEXT } from '@/lib/subory'
import { noviDodavateliaImportu, textVysledkuImportu } from './formular'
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

/** Filter, ktorému nevyhovie žiadna položka – export dá iba hlavičku (vzor importu). */
const FILTER_VZORU: VstupFiltraCennika = { hladat: '#vzor#bez#poloziek#', archivovane: 'vsetky' }

/** „Stiahnuť vzor“ = export cenníka s hlavičkou, bez riadkov. */
export async function stiahniVzor(): Promise<string | null> {
  const v = await exportCennika('xlsx', FILTER_VZORU)
  if (!v.ok) return v.sprava
  stiahniSubor(v.subor, 'cennik-vzor.xlsx')
  return null
}

export type ExportCennikaProps = {
  /** aktuálny filter obrazovky (export ignoruje stránkovanie) */
  filter: VstupFiltraCennika
  /** počet položiek vo filtri */
  pocet: number
  /** tlačidlo na karte (cenník na stránke konfigurátora) – sivé ako ostatné akcie karty */
  vKarte?: boolean
}

/**
 * „Export“ v hlavičke: ponuka Excel / CSV aktuálneho filtra (ten istý formát ako import). Tlačidlo s rozbalením
 * (`aria-expanded`), Esc a klik mimo zavrú, focus sa vráti na tlačidlo.
 */
export function ExportCennika({ filter, pocet, vKarte = false }: ExportCennikaProps) {
  const id = useId()
  const [otvorene, setOtvorene] = useState(false)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const koren = useRef<HTMLDivElement | null>(null)
  const tlacidlo = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!otvorene) return
    const klik = (e: MouseEvent) => {
      if (!koren.current?.contains(e.target as Node)) setOtvorene(false)
    }
    document.addEventListener('mousedown', klik)
    return () => document.removeEventListener('mousedown', klik)
  }, [otvorene])

  const stiahni = async (format: 'xlsx' | 'csv') => {
    setOtvorene(false)
    setHlasenie({ druh: 'pracuje', text: 'Pripravuje sa export…' })
    const v = await exportCennika(format, filter)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    stiahniSubor(v.subor)
    setHlasenie({ druh: 'ok', text: `Export je stiahnutý (${v.subor.nazov}).` })
    tlacidlo.current?.focus()
  }

  return (
    <div
      ref={koren}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && otvorene) {
          e.stopPropagation()
          setOtvorene(false)
          tlacidlo.current?.focus()
        }
      }}
    >
      <Button ref={tlacidlo} variant={vKarte ? 'secondary' : 'raised'} size={vKarte ? 'md' : 'lg'} aria-expanded={otvorene} aria-controls={`${id}-ponuka`} onClick={() => setOtvorene((o) => !o)} disabled={hlasenie?.druh === 'pracuje'}>
        Export
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={cx(otvorene && 'rotate-180')}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </Button>
      {otvorene && (
        <div id={`${id}-ponuka`} className="absolute right-0 top-full z-20 mt-2 w-72 rounded-2xl bg-card p-2 elev-pop" data-rz="ponuka-exportu">
          <p className="px-2 pb-1 pt-1 text-xs text-ink-2">
            {plural(pocet, 'položka', 'položky', 'položiek')} podľa filtra · rovnaký formát ako import
          </p>
          <ul>
            <li>
              <button type="button" onClick={() => void stiahni('xlsx')} className="flex min-h-11 w-full items-center rounded-xl px-2 text-left text-sm font-medium hover:bg-card-2">
                Excel (.xlsx)
              </button>
            </li>
            <li>
              <button type="button" onClick={() => void stiahni('csv')} className="flex min-h-11 w-full items-center rounded-xl px-2 text-left text-sm font-medium hover:bg-card-2">
                CSV (.csv, oddeľovač ;)
              </button>
            </li>
          </ul>
        </div>
      )}
      {hlasenie && hlasenie.druh !== 'ok' && <RiadokStavu hlasenie={hlasenie} className="absolute right-0 top-full z-10 w-72" />}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------------------------------------------

type Krok =
  | { druh: 'vyber' }
  | { druh: 'nahlad'; subor: File; nahlad: NahladImportuCennika }
  | { druh: 'vysledok'; vysledok: VysledokImportuCennika }

/** Koľko riadkov skupiny náhľadu sa ukáže hneď (zvyšok „Ukázať všetky“) – veľký súbor nezahltí stránku. */
const NAHLAD_RIADKOV = 30

function Skupina<T>({ nazov, polozky, riadok, rz, ton = 'neutralny' }: { nazov: string; polozky: readonly T[]; riadok: (x: T) => ReactNode; rz: string; ton?: 'neutralny' | 'chyba' }) {
  const id = useId()
  const [vsetky, setVsetky] = useState(false)
  if (polozky.length === 0) return null
  const ukazane = vsetky ? polozky : polozky.slice(0, NAHLAD_RIADKOV)
  return (
    <section aria-labelledby={`${id}-h`} className="mt-5" data-rz={rz}>
      <h3 id={`${id}-h`} className={cx('text-sm font-semibold', ton === 'chyba' && 'text-error')}>
        {nazov} <span className="font-normal text-ink-2 num">({polozky.length})</span>
      </h3>
      <ul className="mt-1">{ukazane.map(riadok)}</ul>
      {polozky.length > ukazane.length && (
        <Button variant="link" size="tight" onClick={() => setVsetky(true)}>
          Ukázať všetky ({polozky.length})
        </Button>
      )}
    </section>
  )
}

const RIADOK = 'border-b border-line py-2 text-[13px] last:border-b-0'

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
}

/**
 * Import cenníka z XLSX / CSV (Koncept 2 „Formát importu cenníka“): výber súboru (aj potiahnutím) → náhľad (nové,
 * zmenené s rozdielom stará → nová, bez zmeny, chybné s dôvodom pri riadku, noví dodávatelia, rozpoznané
 * a ignorované stĺpce) → potvrdenie → výsledok. Súbor číta server; dlhé zoznamy náhľadu sa ukazujú po častiach.
 */
export function ImportCennika({ onHotovo }: ImportCennikaProps) {
  const id = useId()
  const [krok, setKrok] = useState<Krok>({ druh: 'vyber' })
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [tahanie, setTahanie] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const vstup = useRef<HTMLInputElement | null>(null)

  const nacitajNahlad = async (subor: File) => {
    if (subor.size > MAX_SUBOR_B) return setHlasenie({ druh: 'chyba', text: HLASKA_VELKY_SUBOR })
    if (!/\.(xlsx|csv)$/i.test(subor.name)) return setHlasenie({ druh: 'chyba', text: 'Súbor musí byť Excel (.xlsx) alebo CSV (.csv).' })
    setHlasenie({ druh: 'pracuje', text: `Číta sa ${subor.name} a porovnáva s cenníkom…` })
    const formular = new FormData()
    formular.set('subor', subor)
    const v = await nahladImportuCennika(formular)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setKrok({ druh: 'nahlad', subor, nahlad: v.nahlad })
  }

  const pouzi = async () => {
    if (krok.druh !== 'nahlad') return
    setHlasenie({ druh: 'pracuje', text: 'Import sa zapisuje do cenníka…' })
    const formular = new FormData()
    formular.set('subor', krok.subor)
    const v = await pouziImportCennika(formular, krok.nahlad.odtlacok)
    if (!v.ok) {
      const subor = krok.subor
      return setHlasenie({
        druh: 'chyba',
        text: v.sprava,
        akcia: v.dovod === 'konflikt' ? { text: 'Nový náhľad', onClick: () => void nacitajNahlad(subor) } : undefined,
      })
    }
    setHlasenie(null)
    setKrok({ druh: 'vysledok', vysledok: v })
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
    return (
      <div data-rz="vysledok-importu">
        <p role="status" className="rounded-2xl bg-profit-soft p-4 text-sm font-semibold text-profit">
          {textVysledkuImportu(krok.vysledok)}
        </p>
        <p className="mt-3 text-sm text-ink-2">Zoznam cenníka je obnovený. Zmenené ceny majú v histórii zdroj „import“.</p>
        <div className="mt-4">
          <Button variant="secondary" size="md" onClick={() => setKrok({ druh: 'vyber' })}>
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
    const dlazdice: [string, number, string][] = [
      ['Nové', n.nove.length, 'nove'],
      ['Zmenené', n.zmenene.length, 'zmenene'],
      ['Bez zmeny', n.bezZmeny.length, 'bez-zmeny'],
      ['Chybné', n.chybne.length, 'chybne'],
    ]
    return (
      <div data-rz="nahlad-importu" aria-busy={pracuje || undefined}>
        <p className="text-sm">
          Súbor <span className="font-semibold">{n.nazovSuboru}</span> – nič sa ešte neuložilo. Skontrolujte zmeny a potvrďte ich.
        </p>
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {dlazdice.map(([nazov, pocet, kluc]) => (
            <div key={kluc} data-pocet={kluc} className={cx('rounded-2xl bg-card-2 px-3 py-2.5', kluc === 'chybne' && pocet > 0 && 'bg-error-soft text-error')}>
              <dt className="text-xs">{nazov}</dt>
              <dd className="font-display text-[22px] font-extrabold leading-7 tracking-tight num">{pocet}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-ink-2">
          Rozpoznané stĺpce: {n.stlpce.rozpoznane.join(', ') || '—'}.
          {n.stlpce.ignorovane.length > 0 && <> Ignorované: {n.stlpce.ignorovane.join(', ')}.</>}
        </p>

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
          nazov="Zmenené"
          polozky={n.zmenene}
          rz="import-zmenene"
          riadok={(r) => (
            <li key={`z${r.riadok}`} className={RIADOK}>
              <span className="text-ink-2 num">r. {r.riadok}</span> <span className="font-semibold">{r.nazov}</span>
              <span className="text-ink-2"> · {nazovModulu(r.modulKod)}</span>
              <ul className="mt-1">
                {r.rozdiel.map((z) => (
                  <li key={z.pole} className="flex flex-wrap gap-x-1.5">
                    <span className="text-ink-2">{z.popis}:</span>
                    <span className="text-ink-2 line-through decoration-ink-3">{z.stara || 'prázdne'}</span>
                    <span aria-hidden="true">→</span>
                    <span className="sr-only">na</span>
                    <span className="font-semibold">{z.nova || 'prázdne'}</span>
                  </li>
                ))}
              </ul>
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
          polozky={n.nove}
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
              {r.upozornenia.map((u) => (
                <span key={u} className="mt-1 block text-warn-ink">
                  {u}
                </span>
              ))}
            </li>
          )}
        />
        {n.bezZmeny.length > 0 && <p className="mt-5 text-[13px] text-ink-2">Bez zmeny: {plural(n.bezZmeny.length, 'položka', 'položky', 'položiek')} – ostanú, ako sú.</p>}

        <div className="sticky bottom-0 -mx-5 mt-6 border-t border-line bg-card px-5 pb-1 pt-3 md:-mx-6 md:px-6">
          <div className="flex flex-wrap gap-2">
            <Button size="md" onClick={() => void pouzi()} disabled={pracuje || zmien === 0}>
              {zmien === 0 ? 'Nie je čo importovať' : 'Použiť import'}
            </Button>
            <Button variant="plain" size="md" onClick={() => setKrok({ druh: 'vyber' })} disabled={pracuje}>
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
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setTahanie(true)
        }}
        onDragLeave={() => setTahanie(false)}
        onDrop={pustenie}
        className={cx('rounded-2xl bg-card-2 p-4', tahanie && 'ring-2 ring-(--g)')}
      >
        <label htmlFor={`${id}-subor`} className={NADPIS_BLOKU}>
          Súbor cenníka
        </label>
        <p id={`${id}-n`} className="mt-1 text-[13px] text-ink-2">
          Excel (.xlsx) alebo CSV (.csv), najviac {MAX_SUBOR_TEXT}. Môžete ho sem aj potiahnuť.
        </p>
        <input
          ref={vstup}
          id={`${id}-subor`}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          aria-describedby={`${id}-n`}
          disabled={pracuje}
          onChange={(e) => {
            const subor = e.currentTarget.files?.[0]
            e.currentTarget.value = ''
            if (subor) void nacitajNahlad(subor)
          }}
          className="mt-3 block w-full text-sm text-ink-2 file:mr-3 file:h-11 file:cursor-pointer file:rounded-xl file:border-0 file:bg-ink file:px-4 file:text-sm file:font-semibold file:text-bg"
        />
      </div>
      <RiadokStavu hlasenie={hlasenie} />
      <h3 className={`${NADPIS_BLOKU} mt-6`}>Ako má súbor vyzerať</h3>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
        <li>Hlavička je prvý riadok so stĺpcom „Názov“; stĺpce sa spoznajú podľa názvu v ľubovoľnom poradí.</li>
        <li>Položka sa páruje podľa kódu, inak podľa názvu a konfigurátora. Riadok bez zhody je nová položka.</li>
        <li>Zmenená cena pribudne do histórie s dátumom zo stĺpca „Platí od“ (prázdny = dnes); staré ceny ostávajú.</li>
        <li>Cenníková cena bez rabatu dostane predvolený rabat dodávateľa (Správa → Ceny a prirážky), ak ho dodávateľ má.</li>
        <li>Najjednoduchšie: vyexportujte cenník, upravte ho v Exceli a nahrajte späť.</li>
      </ul>
      <div className="mt-4">
        <Button variant="secondary" size="md" onClick={() => void vzor()} disabled={pracuje}>
          Stiahnuť vzor
        </Button>
      </div>
    </div>
  )
}
