'use client'

import { useId, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { parseNum } from '@/lib/kalkulacia'
import { mjL } from '@/lib/kalkulacia/format'
import { parameterKariet } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajKartu, pridajVlastnuKartu, type PoleVlastnejVolby } from '@/lib/konfigurator/dynamicky/akcie'
import { kartyVolieb, oznamPrvejDlazdice, type KartaPohladu } from '@/lib/konfigurator/dynamicky/pohlad'
import { BlokKarty, idBloku, selBloku, Vzorka } from './EditorKarty'
import { useDynamicky } from './KontextDynamicky'

/** Mriežka kariet: od 640 px šírky boxu dve vedľa seba (pri 1 024 px okna – box 672 px – ako ukážka), užšie jedna (`@container`). */
const MRIEZKA_KARIET = 'grid grid-cols-1 items-stretch gap-3 @min-[640px]:grid-cols-2'

/** Karta (ukážka `.pk`): vzorka 72 px vľavo, text, znak + / ✓ vpravo dole. */
const KARTA = 'group relative grid min-h-[108px] min-w-0 grid-cols-[72px_minmax(0,1fr)] items-center gap-3.5 rounded-card py-2.5 pl-2.5 pr-3.5 text-left transition-[background-color,box-shadow] duration-150 max-md:grid-cols-[64px_minmax(0,1fr)] max-md:gap-3'

/** Znak karty (ako dlaždica): kruh 30 px s + alebo ✓. */
function Znak({ pridana }: { pridana: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'absolute bottom-3 right-3 grid size-[30px] place-items-center rounded-full border-[1.5px] transition-colors duration-150',
        pridana ? 'border-accent bg-accent text-na-akcente' : 'border-ramik text-ink-2 group-hover:border-accent group-hover:text-accent',
      )}
    >
      <Icon name={pridana ? 'fajka' : 'plus'} size={16} />
    </span>
  )
}

/** „+ Iná …“ parametra kariet (cenový parameter s vlastnou voľbou); inak null. */
function vlastnaKariet(dl: Dlazdica) {
  const p = parameterKariet(dl)
  return p?.typ === 'cena' ? p.vlastna : null
}

/** Posunie blok výskytu do pohľadu (po pridaní karty alebo kliku na pridanú). */
function posunNaBlok(vyskyt: string): void {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selBloku(vyskyt))?.scrollIntoView({ block: 'nearest' }))
}

/**
 * Karty volieb dlaždice (docs/KONFIGURATOR-PODLAHA.md §5 `KartyVolieb`, ukážka `htmlKarta`): voľby parametra kariet ako
 * výber materiálu – vzorka (obrázok položky cenníka alebo pokojná plôška s ikonou), názov, výrobca · dekor · rozmer,
 * „21,71 € / m²“ so štítkom a „+“ vpravo dole; pridaná karta „✓“ a „48,55 m² · 1 053,92 €“. Karty sú `button`: klik na
 * kartu bez výskytu ju pridá (`pridajKartu` – jedna voľba najviac v jednom výskyte) a otvorí jej blok, klik na pridanú
 * blok iba otvorí (neodoberie – UKS 4). „+ Iná …“ (čiarkovaná karta) otvorí formulár názvu a ceny. Pod kartami „Pridané
 * podlahy“ – bloky výskytov (`BlokKarty`). Od 640 px šírky boxu dve karty vedľa seba. Čitateľ vidí iba pridané karty.
 */
export function KartyVolieb({ dl, nadpis = false }: { dl: Dlazdica; nadpis?: boolean }) {
  const { z, konfig, zmen, akcia, upravy, gen, suhrny, otvoreny, otvor, data } = useDynamicky()
  const id = useId()
  const polozky = data.konfigurator.polozkyDefinicie
  const vsetky = useMemo(() => kartyVolieb(z, dl, gen, suhrny.vyskyty, polozky), [z, dl, gen, suhrny.vyskyty, polozky])
  const karty = upravy ? vsetky : vsetky.filter((k) => k.vyskyt !== null)
  const vlastna = vlastnaKariet(dl)
  const [forma, setForma] = useState(false)
  const stav = konfig.dlazdice[dl.id]
  const vyskyty = stav?.zapnuta ? stav.vyskyty : []

  const klik = (k: KartaPohladu) => {
    if (k.vyskyt !== null) {
      flushSync(() => otvor(k.vyskyt))
      posunNaBlok(k.vyskyt)
      return
    }
    const r = pridajKartu(akcia, konfig, dl.id, k.volba)
    if (r.vyskyt === null) return
    const novy = r.vyskyt
    // prvá karta v module s pôvodnými položkami: oznam povie, že pôvodné ostali (kolo k19 A1)
    const prva = oznamPrvejDlazdice(z, k.nazov)
    flushSync(() => {
      if (zmen(r.konfig, prva ? { oznam: prva } : undefined)) otvor(novy)
    })
    posunNaBlok(novy)
  }

  return (
    <div className="flex flex-col gap-3.5" data-rz="karty-volieb" data-dlazdica={dl.id}>
      {/* viac dlaždíc s kartami v jednom kroku (kolo k17 – 09 dlažba a obklad): nadpis každej mriežky */}
      {nadpis && (
        <h3 className="text-[15px] font-bold" data-rz="nadpis-kariet">
          {dl.nazov}
        </h3>
      )}
      {karty.length > 0 || (upravy && vlastna) ? (
        <div className="@container">
          <div role="group" aria-label={`${dl.nazov} – výber`} className={MRIEZKA_KARIET} data-rz="mriezka-kariet">
            {karty.map((k) => (
              <Karta key={k.volba} dl={dl} k={k} otvorena={k.vyskyt !== null && otvoreny === k.vyskyt} upravy={upravy} onKlik={() => klik(k)} />
            ))}
            {upravy && vlastna && (forma ? <FormularInej dl={dl} onZavri={() => setForma(false)} /> : <KartaInej dl={dl} onKlik={() => setForma(true)} />)}
          </div>
        </div>
      ) : null}
      {vyskyty.length > 0 && dl.kartyVolieb && (
        <section aria-labelledby={`${id}-pridane`} className="flex flex-col gap-2.5" data-rz="pridane-karty">
          <h3 id={`${id}-pridane`} className="mt-1 flex items-center gap-2.5 stitok-stlpca text-ink-2 after:h-px after:flex-1 after:bg-line after:content-['']">
            {dl.kartyVolieb.nadpis}
          </h3>
          {vyskyty.map((v) => {
            const r = gen.vyskyty[v.id] as VysledokVyskytu | undefined
            return r ? <BlokKarty key={v.id} dl={dl} vyskyt={v} vysledok={r} /> : null
          })}
        </section>
      )}
    </div>
  )
}

/** Karta voľby (`button`; pridaná s `aria-expanded`; Čitateľ `div`). */
export function Karta({ dl, k, otvorena, upravy, onKlik }: { dl: Dlazdica; k: KartaPohladu; otvorena: boolean; upravy: boolean; onKlik: () => void }) {
  const pridana = k.vyskyt !== null
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`ks:${dl.id}:${k.volba}`, k.suma ?? '')
  const obsah = (
    <>
      <Vzorka obrazok={k.obrazok} vlastna={k.vlastna} ikona={dl.ikona} className="h-full min-h-[86px] w-full" />
      <span className="flex min-w-0 flex-col gap-0.5 pr-1">
        <span className="text-[15px] font-bold leading-tight text-ink">{k.nazov}</span>
        {/* dlhý popis výrobku (kolo k17 – svietidlá) najviac na 2 riadky, celý v bublinke */}
        {k.popis && (
          <span className="line-clamp-2 text-[12.5px] leading-snug text-ink-2 num" title={k.popis} data-rz="popis-karty">
            {k.popis}
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pr-9 text-[13.5px] font-extrabold text-ink num">
          <span title={k.presne ?? undefined} data-rz="cena-karty">
            {k.cena}
          </span>
          <Chip tone={k.stitok.ton} data-rz="stitok-ceny">
            {k.stitok.text}
          </Chip>
        </span>
        {k.suma && (
          <span ref={sumaRef} className="-mx-1 mr-8 mt-0.5 w-fit rounded-md px-1 text-[12.5px] font-bold text-accent-ink num" data-rz="suma-karty">
            {k.suma}
          </span>
        )}
      </span>
    </>
  )
  const trieda = cx(KARTA, pridana ? 'bg-vybrany ramik-vybrany' : 'bg-card ramik hover:ramik-pola')
  if (!upravy)
    return (
      <div className={trieda} data-rz="karta" data-dlazdica={dl.id} data-volba={k.volba} data-pridana="">
        {obsah}
        <Znak pridana />
      </div>
    )
  return (
    <button
      type="button"
      className={trieda}
      aria-expanded={pridana ? otvorena : undefined}
      aria-controls={k.vyskyt !== null ? idBloku(k.vyskyt) : undefined}
      title={pridana ? 'Pridaná – otvoriť' : 'Pridať'}
      onClick={onKlik}
      data-rz="karta"
      data-dlazdica={dl.id}
      data-volba={k.volba}
      data-pridana={pridana || undefined}
    >
      {obsah}
      <Znak pridana={pridana} />
    </button>
  )
}

/** „+ Iná …“ (ukážka `.pk.nova`): čiarkovaná karta, klik otvorí formulár. */
function KartaInej({ dl, onKlik }: { dl: Dlazdica; onKlik: () => void }) {
  const vlastna = vlastnaKariet(dl)
  if (!vlastna) return null
  return (
    <button type="button" aria-expanded={false} onClick={onKlik} className={cx(KARTA, 'border border-dashed border-ramik-2 bg-transparent hover:border-accent')} data-rz="karta-ina" data-dlazdica={dl.id}>
      <span aria-hidden="true" className="grid h-full min-h-[86px] w-full place-items-center rounded-lg border-[1.5px] border-dashed border-ramik text-accent-ink">
        <Icon name="plus" size={22} />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 pr-9">
        <span className="text-[15px] font-bold leading-tight text-accent-ink">{vlastna.text}</span>
        <span className="text-[12.5px] leading-snug text-ink-2">Ak nie je v cenníku – zadáte názov a cenu za {mjL(dl.mj)}</span>
      </span>
      <Znak pridana={false} />
    </button>
  )
}

/**
 * Formulár „+ Iná …“ (ukážka `.pk-form`): názov a cena za MJ, Enter pridá, Esc / Zrušiť zavrie; chyba v živej oblasti
 * a focus do poľa s chybou. Pridanie = `pridajVlastnuKartu` jadra (vlastná voľba + výskyt + cena – jedna zmena), oznam
 * „Pridané: Korok“ s Vrátiť, otvorí sa blok novej voľby. Štítok „vlastná“ a „Uložiť do Správy“ má potom pole ceny.
 */
function FormularInej({ dl, onZavri }: { dl: Dlazdica; onZavri: () => void }) {
  const { konfig, zmen, akcia, otvor, modul } = useDynamicky()
  const id = useId()
  const vlastna = vlastnaKariet(dl)
  const [nazov, setNazov] = useState('')
  const [cena, setCena] = useState('')
  const [chyba, setChyba] = useState<{ pole: PoleVlastnejVolby; text: string } | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  if (!vlastna) return null
  const mj = mjL(dl.mj)
  const zavri = () => {
    flushSync(onZavri)
    document.querySelector<HTMLElement>(`[data-rz="karta-ina"][data-dlazdica="${CSS.escape(dl.id)}"]`)?.focus()
  }
  const pridaj = () => {
    const c = cena.trim() === '' ? null : parseNum(cena)
    const r = pridajVlastnuKartu(akcia, konfig, dl.id, { nazov, a: null, b: null, cena: c, percento: null, vyska: null }, { snimka: undefined, prirazka: modul.prirazka })
    if (!r.ok) {
      setChyba({ pole: r.pole === 'cena' ? 'cena' : 'nazov', text: r.chyba })
      poOdoslani()
      return
    }
    const vyskyt = r.vyskyt
    flushSync(() => {
      if (!zmen(r.konfig, { oznam: `Pridané: ${nazov.trim()}`, fokus: `[data-rz="karta-ina"][data-dlazdica="${CSS.escape(dl.id)}"]` })) return
      onZavri()
      otvor(vyskyt)
    })
    posunNaBlok(vyskyt)
    document.querySelector<HTMLElement>(`${selBloku(vyskyt)} [data-rz="riadok-vyskytu"]`)?.focus({ preventScroll: true })
  }
  const pole = 'inline-flex h-11 w-full min-w-0 items-center gap-1.5 rounded-xl bg-card px-3 ramik-pola has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus'
  return (
    <div
      ref={obal}
      role="group"
      aria-labelledby={`${id}-n`}
      className="col-span-full flex flex-col gap-3 rounded-card bg-vybrany p-3.5 ramik-vybrany"
      data-rz="karta-ina-formular"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          zavri()
        }
      }}
    >
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-lg border-[1.5px] border-dashed border-ramik text-accent-ink">
          <Icon name="plus" size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 id={`${id}-n`} className="text-[15px] font-bold leading-tight">
            {vlastna.text}
          </h3>
          <span className="text-[12.5px] leading-snug text-ink-2">Dostane štítok „vlastná“. Do Správy sa dá uložiť pri cene.</span>
        </div>
        <button type="button" onClick={zavri} aria-label="Zrušiť" title="Zrušiť" className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink">
          <span className="grid size-9 place-items-center rounded-[9px] bg-card ramik-pola">
            <Icon name="zavriet" size={14} />
          </span>
        </button>
      </div>
      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-2 max-md:grid-cols-1">
        <div>
          <label htmlFor={`${id}-nazov`} className="mb-1 block text-xs font-semibold text-ink-2">
            Názov
          </label>
          <span className={pole}>
            <input
              id={`${id}-nazov`}
              type="text"
              autoComplete="off"
              autoFocus
              maxLength={120}
              value={nazov}
              aria-invalid={chyba?.pole === 'nazov' || undefined}
              aria-describedby={chyba?.pole === 'nazov' ? `${id}-chyba` : undefined}
              onChange={(e) => {
                setNazov(e.currentTarget.value)
                if (chyba) setChyba(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  pridaj()
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-[16px] font-bold text-ink focus:outline-none md:text-[15px]"
              data-rz="ina-nazov"
            />
          </span>
        </div>
        <div>
          <label htmlFor={`${id}-cena`} className="mb-1 block text-xs font-semibold text-ink-2">
            Cena za {mj}
          </label>
          <span className={pole}>
            <input
              id={`${id}-cena`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              value={cena}
              aria-invalid={chyba?.pole === 'cena' || undefined}
              aria-describedby={chyba?.pole === 'cena' ? `${id}-chyba` : undefined}
              onChange={(e) => {
                setCena(e.currentTarget.value)
                if (chyba) setChyba(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  pridaj()
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-right text-[16px] font-bold text-ink num focus:outline-none md:text-[15px]"
              data-rz="ina-cena"
            />
            <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-ink-2">€ / {mj}</span>
          </span>
        </div>
      </div>
      <p id={`${id}-chyba`} aria-live="polite" className="text-[12.5px] font-bold text-warn-ink empty:hidden">
        {chyba?.text ?? ''}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={pridaj} data-rz="ina-pridat">
          <Icon name="plus" size={16} />
          Pridať
        </Button>
        <Button variant="quiet" size="sm" onClick={zavri} data-rz="ina-zrusit">
          Zrušiť
        </Button>
      </div>
    </div>
  )
}
