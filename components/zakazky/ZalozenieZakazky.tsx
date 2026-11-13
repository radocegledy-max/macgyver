'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { nahladImportu, zalozZakazku, zalozZakazkuZExcelu, type NahladImportu } from '@/lib/data/zakazky'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { HLASKA_VELKY_SUBOR, MAX_SUBOR_B, MAX_SUBOR_TEXT } from '@/lib/subory'
import { zoskupProblemy } from '@/lib/pohlady/zakazky'
import { ProblemyImportu } from './ProblemyImportu'
import { PoleFormulara, RiadokStavu, type Hlasenie } from './spolocne'

export type ZdrojZakazky = 'vzor' | 'prazdna' | 'excel' | 'sprievodca'

/** Server action zlyhala skôr, než odpovedala (sieť, limit tela) – pokojná veta namiesto výnimky. */
const CHYBA_ODOSLANIA = `Súbor sa nepodarilo odoslať. Skontrolujte pripojenie a veľkosť súboru (najviac ${MAX_SUBOR_TEXT}) a skúste to znova.`

/**
 * Prázdna prvá: nová ponuka sa skladá výberom z cenníka (Koncept 2); vzor a Excel sú kópie hotových rozpočtov;
 * sprievodca s AI je samostatná stránka (`/novy`) – formulár na ňu iba odkáže.
 */
const ZDROJE: { value: ZdrojZakazky; label: string }[] = [
  { value: 'prazdna', label: 'Prázdna' },
  { value: 'vzor', label: 'Zo vzoru' },
  { value: 'excel', label: 'Z Excelu' },
  { value: 'sprievodca', label: 'S AI sprievodcom' },
]

/** Jedna veta pod výberom zdroja: čo nová zákazka bude obsahovať. */
const POPIS_ZDROJA: Record<ZdrojZakazky, string> = {
  prazdna: 'Konfigurátory s krokmi, prirážkami a textami zo Správy, zatiaľ bez položiek – vyberiete ich z cenníka.',
  vzor: 'Kópia vzorovej zákazky „VZOR – s klimatizáciami“ so všetkými položkami, cenami a výmerami.',
  excel: `Rozpočet zo zošita Excelu (.xlsx, najviac ${MAX_SUBOR_TEXT}). Pred uložením uvidíte, čo importér našiel.`,
  sprievodca: 'Zadáte typ objektu, rozsah a plochu – AI navrhne konfigurátory, výmery a odhad sumy a vy plán pred založením skontrolujete.',
}

/**
 * Založenie zákazky = jediný vstup pre novú zákazku (nad rámec dizajnu, R20): karta v štýle Sprievodcu – zdroj
 * (prázdna = konfigurátory so šablónou zo Správy bez položiek, predvolená; zo vzoru = kópia vzorovej zákazky;
 * z Excelu; s AI sprievodcom = odkaz na sprievodcu, ktorý sa na názov pýta až pri pláne), názov a klient. Import
 * z Excelu má náhľad pred uložením: počet položiek, súčty z enginu a problémy importéra zoskupené podľa závažnosti
 * a druhu. Nová zákazka sa otvorí na rozcestníku.
 */
export function ZalozenieZakazky({ zdrojNaZaciatku, onZrus }: { zdrojNaZaciatku: ZdrojZakazky; onZrus: () => void }) {
  const router = useRouter()
  const id = useId()
  const [zdroj, setZdroj] = useState<ZdrojZakazky>(zdrojNaZaciatku)
  const [udaje, setUdaje] = useState({ nazov: '', meno: '', adresa: '' })
  const [subor, setSubor] = useState<File | null>(null)
  const [nahlad, setNahlad] = useState<NahladImportu | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const poleSuboru = useRef<HTMLInputElement>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const formular = () => {
    const f = new FormData()
    if (subor) f.set('subor', subor)
    f.set('nazov', udaje.nazov)
    f.set('klientMeno', udaje.meno)
    f.set('klientAdresa', udaje.adresa)
    return f
  }

  const skontroluj = async () => {
    // veľkosť sa kontroluje pred odoslaním (server to overí znova); väčší súbor by narazil na limit tela Next.js
    if (subor && subor.size > MAX_SUBOR_B) return setHlasenie({ druh: 'chyba', text: HLASKA_VELKY_SUBOR })
    setHlasenie({ druh: 'pracuje', text: 'Súbor sa kontroluje…' })
    setNahlad(null)
    let v: Awaited<ReturnType<typeof nahladImportu>>
    try {
      v = await nahladImportu(formular())
    } catch {
      return setHlasenie({ druh: 'chyba', text: CHYBA_ODOSLANIA })
    }
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setNahlad(v)
  }

  const zaloz = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa zakladá…' })
    let v: Awaited<ReturnType<typeof zalozZakazku>> | Awaited<ReturnType<typeof zalozZakazkuZExcelu>>
    try {
      v =
        zdroj === 'excel'
          ? await zalozZakazkuZExcelu(formular())
          : await zalozZakazku({ nazov: udaje.nazov, klient: { meno: udaje.meno, adresa: udaje.adresa } }, zdroj === 'vzor' ? 'vzor' : 'prazdna')
    } catch {
      return setHlasenie({ druh: 'chyba', text: CHYBA_ODOSLANIA })
    }
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie({ druh: 'pracuje', text: 'Zákazka je založená, otvára sa rozcestník…' })
    router.push(TRASY.rozcestnik)
  }

  return (
    <form
      noValidate
      data-rz="nova-zakazka"
      aria-labelledby={`${id}-nadpis`}
      className="mt-8 rounded-3xl bg-card p-5 elev-card xl:p-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (zdroj === 'sprievodca') router.push(TRASY.novy)
        else if (zdroj === 'excel' && !nahlad) void skontroluj()
        else void zaloz()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onZrus()
        }
      }}
    >
      <h2 id={`${id}-nadpis`} className="font-display text-lg font-bold tracking-tight">
        Nová zákazka
      </h2>
      <Segmented
        label="Zdroj zákazky"
        value={zdroj}
        onChange={(z) => {
          setZdroj(z)
          setHlasenie(null)
        }}
        options={ZDROJE}
        className="mt-4 flex-wrap md:max-w-xl"
      />
      <p className="mt-2 px-1 text-xs text-ink-2" data-rz="popis-zdroja">
        {POPIS_ZDROJA[zdroj]}
      </p>
      {zdroj !== 'sprievodca' && (
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <PoleFormulara popis="Názov zákazky" value={udaje.nazov} onChange={(e) => setUdaje({ ...udaje, nazov: e.target.value })} required autoFocus />
        <PoleFormulara popis="Klient (nepovinné)" value={udaje.meno} onChange={(e) => setUdaje({ ...udaje, meno: e.target.value })} placeholder="napr. Ján Novák" />
        <PoleFormulara popis="Adresa (nepovinné)" value={udaje.adresa} onChange={(e) => setUdaje({ ...udaje, adresa: e.target.value })} placeholder="napr. Hlavná 1, Bratislava" />
        {zdroj === 'excel' && (
          <label className="block md:col-span-3">
            <span className="block text-xs text-ink-2">Súbor Excelu</span>
            <input
              ref={poleSuboru}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                const novy = e.target.files?.[0] ?? null
                setSubor(novy)
                setNahlad(null)
                setHlasenie(novy && novy.size > MAX_SUBOR_B ? { druh: 'chyba', text: HLASKA_VELKY_SUBOR } : null)
              }}
              className="mt-1 block w-full rounded-xl bg-card-2 p-1.5 text-sm text-ink-2 file:mr-3 file:h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-card file:px-4 file:text-sm file:font-semibold file:text-ink"
            />
          </label>
        )}
      </div>
      )}

      {zdroj === 'excel' && nahlad && (
        <section data-rz="nahlad-importu" aria-label="Náhľad importu" className="mt-4 rounded-2xl bg-card-2 p-3 md:p-4">
          <p className="px-1 text-sm">
            <span className="font-semibold">{nahlad.nazovSuboru}</span> · {plural(nahlad.pocetPoloziek, 'položka', 'položky', 'položiek')} ·{' '}
            {plural(nahlad.prehlad.filter((h) => h.harok !== null).length, 'hárok', 'hárky', 'hárkov')}
          </p>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 px-1 text-sm md:max-w-md">
            <dt className="text-ink-2">Spolu bez DPH</dt>
            <dd className="text-right font-semibold num">{eur(nahlad.sumy.bezDph)}</dd>
            <dt className="text-ink-2">Spolu s DPH</dt>
            <dd className="text-right font-semibold num">{eur(nahlad.sumy.sDph)}</dd>
            <dt className="text-ink-2">Zisk</dt>
            <dd className="text-right font-semibold text-profit num">{eur(nahlad.sumy.zisk)}</dd>
          </dl>
          <div className="mt-3 rounded-2xl bg-card p-2 md:p-3">
            <h3 className="px-1 text-[13px] font-semibold text-ink-2">
              Čo importér našiel <span className="num">({nahlad.problemy.length})</span>
            </h3>
            <ProblemyImportu skupiny={zoskupProblemy(nahlad.problemy)} />
          </div>
        </section>
      )}

      <RiadokStavu hlasenie={hlasenie} />
      <div className="mt-4 flex flex-wrap gap-2">
        {zdroj === 'sprievodca' ? (
          <ButtonLink href={TRASY.novy} size="md">
            Otvoriť sprievodcu
          </ButtonLink>
        ) : zdroj === 'excel' && !nahlad ? (
          <Button type="submit" size="md" disabled={pracuje || !subor || subor.size > MAX_SUBOR_B}>
            Skontrolovať súbor
          </Button>
        ) : (
          <Button type="submit" size="md" disabled={pracuje}>
            {zdroj === 'excel' ? 'Založiť zákazku z Excelu' : 'Založiť zákazku'}
          </Button>
        )}
        {zdroj === 'excel' && nahlad && (
          <Button
            variant="secondary"
            size="md"
            disabled={pracuje}
            onClick={() => {
              setNahlad(null)
              setSubor(null)
              if (poleSuboru.current) poleSuboru.current.value = ''
            }}
          >
            Iný súbor
          </Button>
        )}
        <Button variant="secondary" size="md" onClick={onZrus}>
          Zrušiť
        </Button>
      </div>
    </form>
  )
}
