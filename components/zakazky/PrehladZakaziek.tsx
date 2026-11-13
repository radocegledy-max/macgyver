'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useDeferredValue, useId, useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { Icon } from '@/components/ui/Icon'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { aktivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import type { PrehladZakazky as Zakazka } from '@/lib/data/typy'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import {
  FILTRE_EVIDENCIE,
  poctyEvidencie,
  textPoctuVyberu,
  textPrazdnehoVyberu,
  TRIEDENIA_EVIDENCIE,
  vyberZakazky,
  type FilterEvidencie,
  type TriedenieEvidencie,
} from '@/lib/pohlady/evidencia'
import { kartaZakazky } from '@/lib/pohlady/zakazky'
import { HLAVICKA_EVIDENCIE, RiadokZakazky } from './RiadokZakazky'
import { RiadokStavu, type Hlasenie } from './spolocne'
import { ZalozenieZakazky, type ZdrojZakazky } from './ZalozenieZakazky'

export type PrehladZakaziekProps = {
  zakazky: Zakazka[]
  archivovane: Zakazka[]
  /** aktívna zákazka (cookie) */
  aktivnaId: string | null
  /** rola smie zakladať a meniť (Admin, Rozpočtár) */
  upravy: boolean
}

const SELECT = 'h-11 rounded-2xl bg-card px-3 text-sm font-medium elev-card'

/**
 * Prehľad zákaziek = evidencia (Main:256–285, R34, Koncept 2 §5): nadpis s počtom a jediný vstup „Nová zákazka“
 * (formulár so zdrojmi Prázdna · Zo vzoru · Z Excelu · S AI sprievodcom; otvorí ho aj adresa `?nova` – navigácia
 * a paleta); filtre podľa stavu s počtami (Všetky = bez ukončených, „Ukončené“ = archív hotových), hľadanie v názve,
 * klientovi a adrese bez diakritiky, triedenie a tabuľka zákaziek (od 1 280 px, inak karty). Klik na názov aktivuje
 * zákazku a otvorí rozcestník; „Detail“ vedie na detail zákazky (údaje klienta, verzie, vydané ponuky, archivácia).
 * Archivované (skryté) zákazky sú na konci s „Obnoviť“. Rola Len na čítanie nezakladá a nemení stav.
 */
export function PrehladZakaziek({ zakazky, archivovane, aktivnaId, upravy }: PrehladZakaziekProps) {
  const router = useRouter()
  const id = useId()
  const karty = useMemo(() => zakazky.map((z) => kartaZakazky(z, aktivnaId)), [zakazky, aktivnaId])
  const archiv = useMemo(() => archivovane.map((z) => kartaZakazky(z, null)), [archivovane])
  const [filter, setFilter] = useState<FilterEvidencie>('vsetky')
  const [dopyt, setDopyt] = useState('')
  const [triedenie, setTriedenie] = useState<TriedenieEvidencie>('zmena')
  // `?nova` (navigácia „Nová zákazka“, paleta, návrat zo sprievodcu) otvorí formulár – aj na už otvorenom prehľade
  const parametre = useSearchParams()
  const novaZAdresy = upravy && parametre.get('nova') !== null
  const [zalozenie, setZalozenie] = useState<ZdrojZakazky | null>(novaZAdresy ? 'prazdna' : null)
  const [poslednaAdresa, setPoslednaAdresa] = useState(novaZAdresy)
  if (novaZAdresy !== poslednaAdresa) {
    setPoslednaAdresa(novaZAdresy)
    if (novaZAdresy && zalozenie === null) setZalozenie('prazdna')
  }
  const zrusZalozenie = () => {
    setZalozenie(null)
    // bez `?nova` v adrese – ďalší klik na „Nová zákazka“ v navigácii formulár znova otvorí
    if (novaZAdresy) router.replace(TRASY.zakazky, { scroll: false })
  }
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [ukazArchiv, setUkazArchiv] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const { ref } = useNabehStranky<HTMLDivElement>()

  const pocty = useMemo(() => poctyEvidencie(karty), [karty])
  const odlozenyDopyt = useDeferredValue(dopyt)
  const vybrane = useMemo(() => vyberZakazky(karty, { filter, dopyt: odlozenyDopyt, triedenie }), [karty, filter, odlozenyDopyt, triedenie])

  const otvor = async (zakazkaId: string, aktivna: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Otvára sa zákazka…' })
    if (!aktivna) {
      const v = await aktivujZakazku(zakazkaId)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    router.push(TRASY.rozcestnik)
  }

  const obnov = async (zakazkaId: string, nazov: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa obnovuje…' })
    const v = await obnovZakazku(zakazkaId)
    setHlasenie(v.ok ? { druh: 'ok', text: `Zákazka „${nazov}“ je späť v prehľade.` } : { druh: 'chyba', text: v.sprava })
  }

  // paleta Ctrl K: zákazky (otvoriť, detail) a akcie tejto obrazovky
  const polozkyPalety = useMemo<PolozkaPalety[]>(() => {
    const out: PolozkaPalety[] = karty.flatMap((k): PolozkaPalety[] => [
      {
        id: `zakazka-${k.id}`,
        tag: '≡',
        nazov: k.nazov,
        druh: k.aktivna ? 'Zákazka · otvorená' : 'Zákazka',
        skupina: 'rezia',
        ciel: { akcia: () => void otvor(k.id, k.aktivna) },
      },
      { id: `detail-${k.id}`, tag: '≡', nazov: `Detail – ${k.nazov}`, druh: 'Zákazka', skupina: 'rezia', odZnakov: 1, ciel: { href: TRASY.zakazka(k.id) } },
    ])
    if (upravy) {
      for (const [zdroj, nazov] of [
        ['prazdna', 'Založiť prázdnu zákazku'],
        ['vzor', 'Založiť zákazku zo vzoru'],
        ['excel', 'Import zákazky z Excelu'],
        ['sprievodca', 'Nová zákazka so sprievodcom AI'],
      ] as const) {
        out.push({ id: `zalozit-${zdroj}`, tag: '+', nazov, druh: 'Akcia · Zákazky', skupina: 'rezia', ciel: { akcia: () => setZalozenie(zdroj) } })
      }
    }
    return out
    // otvor je stabilný vzhľadom na router; zmena kariet = nová registrácia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karty, upravy])
  usePolozkyPalety(polozkyPalety)

  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Prehľad zákaziek</h1>
          <p className="mt-2 text-sm text-ink-2" data-rz="pocet-zakaziek">
            {textPoctuVyberu(vybrane.length, karty.length)}
          </p>
        </div>
        {upravy && zalozenie === null && (
          <Button variant="primary" size="lg" onClick={() => setZalozenie('prazdna')}>
            <Icon name="plus" />
            Nová zákazka
          </Button>
        )}
      </div>

      {upravy && zalozenie !== null && <ZalozenieZakazky key={zalozenie} zdrojNaZaciatku={zalozenie} onZrus={zrusZalozenie} />}

      {karty.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-3" data-rz="filtre-zakaziek">
          {/* filtre ako na rozcestníku (Main:139–150) */}
          <Segmented
            variant="filter"
            label="Filter podľa stavu"
            value={filter}
            onChange={setFilter}
            options={FILTRE_EVIDENCIE.map((f) => ({ value: f.kluc, label: f.nazov, count: pocty[f.kluc] }))}
          />
          <div className="flex w-full flex-wrap items-center gap-3 xl:ml-auto xl:w-auto">
            <label className="relative block w-full md:w-auto md:min-w-0 md:flex-1 xl:w-72 xl:flex-none">
              <span className="sr-only">Hľadať zákazku (číslo, názov, klient, adresa)</span>
              <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={dopyt}
                onChange={(e) => setDopyt(e.target.value)}
                placeholder="Hľadať číslo, názov, klienta, adresu"
                className="h-11 w-full rounded-2xl bg-card pl-11 pr-3 text-sm elev-card"
              />
            </label>
            <span className="flex items-center gap-2">
              <label htmlFor={`${id}-triedenie`} className="text-sm text-ink-2">
                Triediť
              </label>
              <select id={`${id}-triedenie`} value={triedenie} onChange={(e) => setTriedenie(e.currentTarget.value as TriedenieEvidencie)} className={SELECT}>
                {TRIEDENIA_EVIDENCIE.map((t) => (
                  <option key={t.kluc} value={t.kluc}>
                    {t.nazov}
                  </option>
                ))}
              </select>
            </span>
          </div>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      {karty.length === 0 ? (
        <section role="status" aria-labelledby={`${id}-prazdne`} className="mt-8 max-w-2xl rounded-3xl bg-card p-5 elev-card md:p-6">
          <h2 id={`${id}-prazdne`} className="font-display text-lg font-bold tracking-tight">
            Zatiaľ tu nie je žiadna zákazka
          </h2>
          <p className="mt-2 text-sm text-ink-2">
            {upravy
              ? 'Založte ju tlačidlom „Nová zákazka“ – prázdnu, zo vzoru, z Excelu alebo so sprievodcom AI.'
              : 'Zákazky zakladá Admin alebo Rozpočtár. Keď nejakú založia, uvidíte ju tu.'}
          </p>
        </section>
      ) : (
        <section aria-labelledby={`${id}-zoznam`} className="mt-4 rounded-3xl bg-card p-3 elev-card md:p-5" data-pcard>
          <h2 id={`${id}-zoznam`} className="sr-only">
            Zákazky
          </h2>
          <div aria-hidden="true" className={HLAVICKA_EVIDENCIE}>
            <span>Zákazka · klient · adresa</span>
            <span>Stav</span>
            <span>Verzia</span>
            <span className="text-right">Predaj bez DPH</span>
            <span className="text-right">Zisk</span>
            <span>Posledná zmena</span>
            <span />
          </div>
          {vybrane.length === 0 ? (
            <p role="status" className="px-2 py-6 text-sm text-ink-2">
              {textPrazdnehoVyberu(filter, odlozenyDopyt)}
            </p>
          ) : (
            <ul aria-label="Zákazky">
              {vybrane.map((k) => (
                <RiadokZakazky
                  key={k.id}
                  karta={k}
                  upravy={upravy}
                  onOtvor={() => void otvor(k.id, k.aktivna)}
                  zaneprazdnena={pracuje}
                  onHlasenie={setHlasenie}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {archiv.length > 0 && (
        <section className="mt-10" aria-labelledby={`${id}-archiv`}>
          <h2 id={`${id}-archiv`}>
            <Button variant="ghost" size="tight" aria-expanded={ukazArchiv} onClick={() => setUkazArchiv((u) => !u)}>
              <Icon name="chevron" size={16} className={ukazArchiv ? 'rotate-90' : undefined} />
              Archivované zákazky <span className="num">({archiv.length})</span>
            </Button>
          </h2>
          {ukazArchiv && (
            <ul className="mt-2 flex flex-col gap-2">
              {archiv.map((k) => (
                <li key={k.id} data-archivovana={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-card px-4 py-2 opacity-80 elev-card">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{k.nazov}</span>
                    <span className="block text-xs text-ink-2">{k.popis}</span>
                  </span>
                  {upravy && (
                    <Button variant="link" size="tight" disabled={pracuje} aria-label={`Obnoviť – ${k.nazov}`} onClick={() => void obnov(k.id, k.nazov)}>
                      Obnoviť
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
