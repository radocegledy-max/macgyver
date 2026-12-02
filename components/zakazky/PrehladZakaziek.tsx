'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import { BoxTabulky, TABULKA, Tabulka, TabulkaHlavicka, TabulkaStlpec } from '@/components/ui/Tabulka'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { HESLO_NASTAVENE } from '@/lib/auth/cesty'
import { aktivujZakazku, archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import type { PrehladZakazky as Zakazka } from '@/lib/data/typy'
import { jeVzorFirmy } from '@/lib/data/vzor'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { FILTRE_EVIDENCIE, poctyEvidencie, textPrazdnehoVyberu, vyberZakazky, type FilterEvidencie } from '@/lib/pohlady/evidencia'
import { cielOtvorenia, kartaZakazky, type KartaZakazky } from '@/lib/pohlady/zakazky'
import { NovaZakazka, type SkriptNovejZakazky, type ZdrojZakazky } from './NovaZakazka'
import { popisRiadkuZakazky, RiadokZakazky } from './RiadokZakazky'

/** Prah počtu zákaziek (ponechaný pre spätnú kompatibilitu exportu). */
export const ZAKAZIEK_BEZ_FILTRA = 8

export type PrehladZakaziekProps = {
  zakazky: Zakazka[]
  archivovane: Zakazka[]
  /** aktívna zákazka (cookie) */
  aktivnaId: string | null
  /** rola smie zakladať a meniť (Admin, Rozpočtár) */
  upravy: boolean
  /** správca – archivovať a obnoviť vzor firmy smie iba on (kolo k24 a-A2) */
  spravca?: boolean
  /** firmy, ktoré vystavujú ponuku: výber v Novej zákazke a stĺpec Dodávateľ v riadku zákazky */
  firmy: readonly FirmaNaVyber[]
  /** aktívne skripty firmy – riadok „Začať skriptom“ v Novej zákazke (kolo k10; bez skriptov riadok nie je) */
  skripty?: readonly SkriptNovejZakazky[]
}

/**
 * Zákazky (Jozef Apple HIG jednotná šablóna podstránky):
 * hlavička s jediným hlavným činom „Nová zákazka“ vpravo, nad zoznamom Apple Mail pilulkové vyhľadávanie
 * a kompaktný segmentový prepínač stavov, pod tým zoskupená tabuľka so stĺpcom Dodávateľ ponuky.
 */
export function PrehladZakaziek({ zakazky, archivovane, aktivnaId, upravy, spravca = false, firmy, skripty = [] }: PrehladZakaziekProps) {
  const router = useRouter()
  const id = useId()
  const karty = useMemo(() => zakazky.map((z) => kartaZakazky(z, aktivnaId)), [zakazky, aktivnaId])
  const archiv = useMemo(() => archivovane.map((z) => kartaZakazky(z, null)), [archivovane])
  const sFiltrom = karty.length > 0
  const [filter, setFilter] = useState<FilterEvidencie>('vsetky')
  const [dopyt, setDopyt] = useState('')
  // `?nova` (paleta, návrat zo sprievodcu) otvorí dialóg – aj na už otvorenom zozname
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
    // bez `?nova` v adrese – ďalšie „Nová zákazka“ z palety dialóg znova otvorí
    if (novaZAdresy) router.replace(TRASY.zakazky, { scroll: false })
  }
  // po vynútenej zmene hesla (kolo k24 a-C5): oznam iba pri tomto príchode – parameter z adresy hneď preč
  const hesloNastavene = parametre.get(HESLO_NASTAVENE.kluc) === HESLO_NASTAVENE.hodnota
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() =>
    hesloNastavene ? { druh: 'ok', text: upravy ? 'Heslo je nastavené. Začnite tlačidlom Nová zákazka.' : 'Heslo je nastavené.' } : null,
  )
  useEffect(() => {
    if (hesloNastavene) router.replace(TRASY.zakazky, { scroll: false })
  }, [hesloNastavene, router])
  const [ukazArchiv, setUkazArchiv] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const sFirmou = firmy.length > 0

  const pocty = useMemo(() => poctyEvidencie(karty), [karty])
  const odlozenyDopyt = useDeferredValue(dopyt)
  const vybrane = useMemo(
    () => vyberZakazky(karty, { filter, dopyt: odlozenyDopyt, triedenie: 'zmena' }),
    [karty, filter, odlozenyDopyt],
  )
  const volbyStavu = useMemo(
    () =>
      FILTRE_EVIDENCIE.filter((f) => f.kluc === 'vsetky' || f.kluc === 'rozpracovane' || f.kluc === 'odoslane' || pocty[f.kluc] > 0 || filter === f.kluc).map((f) => ({
        value: f.kluc,
        label: f.kluc === 'vsetky' ? 'Všetky' : f.nazov,
        count: pocty[f.kluc],
      })),
    [pocty, filter],
  )

  // zákazka s ocenenými položkami sa otvorí na Ponuke (kde pokračovať je tam vidieť), prázdna na kroku 1; vždy jej
  // najnovšia verzia – aj aktívnej zákazky, v ktorej je otvorená staršia verzia (cookie bez pevnej verzie, kolo k22 A2)
  const otvor = async (k: KartaZakazky) => {
    setHlasenie({ druh: 'pracuje', text: 'Otvára sa zákazka…' })
    const v = await aktivujZakazku(k.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    router.push(cielOtvorenia(k.bezDph) === 'ponuka' ? TRASY.ponuka : TRASY.konfiguratory)
  }

  const obnov = async (zakazkaId: string, nazov: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa obnovuje…' })
    const v = await obnovZakazku(zakazkaId)
    setHlasenie(v.ok ? { druh: 'ok', text: `Zákazka „${nazov}“ je späť v zozname.` } : { druh: 'chyba', text: v.sprava })
  }

  const archivuj = async (zakazkaId: string, nazov: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa archivuje…' })
    const v = await archivujZakazku(zakazkaId)
    setHlasenie(
      v.ok
        ? { druh: 'ok', text: `Zákazka „${nazov}“ je archivovaná – nájdete ju pod Archivované zákazky.`, akcia: { text: 'Vrátiť', onClick: () => void obnov(zakazkaId, nazov) } }
        : { druh: 'chyba', text: v.sprava },
    )
  }

  // paleta Ctrl K: zákazky (otvoriť, údaje) a spôsoby založenia
  const polozkyPalety = useMemo<PolozkaPalety[]>(() => {
    const out: PolozkaPalety[] = karty.flatMap((k): PolozkaPalety[] => [
      {
        id: `zakazka-${k.id}`,
        tag: '≡',
        nazov: k.nazov,
        druh: k.aktivna ? 'Zákazka · otvorená' : 'Zákazka',
        skupina: 'rezia',
        ciel: { akcia: () => void otvor(k) },
      },
      { id: `detail-${k.id}`, tag: '≡', nazov: `Údaje a verzie – ${k.nazov}`, druh: 'Zákazka', skupina: 'rezia', odZnakov: 1, ciel: { href: TRASY.zakazka(k.id) } },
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
    <>
      <HlavickaObrazovky
        nadpis="Zákazky"
        akcie={
          upravy && (
            <Button onClick={() => setZalozenie('prazdna')} aria-haspopup="dialog">
              <Icon name="plus" />
              Nová zákazka
            </Button>
          )
        }
      />

      {sFiltrom && (
        <div className="mt-5 flex flex-col gap-3" data-rz="filtre-zakaziek">
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative block min-w-0 flex-[1_1_260px] max-w-md">
              <span className="sr-only">Hľadať zákazku (číslo, názov, klient, adresa)</span>
              <Icon name="hladat" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                data-ui="pole"
                value={dopyt}
                onChange={(e) => setDopyt(e.target.value)}
                placeholder="Hľadať zákazku, klienta, číslo…"
                className={`${TRIEDA_POLA} rounded-full pl-10 pr-10`}
              />
              {dopyt && (
                <button
                  type="button"
                  aria-label="Vymazať hľadanie"
                  onClick={() => setDopyt('')}
                  className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-ink-2 transition-colors hover:bg-card-2 hover:text-ink"
                >
                  <Icon name="zavriet" size={14} />
                </button>
              )}
            </label>
          </div>
          <div className="flex items-center">
            <Segmented label="Stav zákazky" variant="filter" value={filter} onChange={setFilter} options={volbyStavu} />
          </div>
        </div>
      )}

      <RiadokStavu hlasenie={hlasenie} className="mt-4" />

      {karty.length === 0 ? (
        <TichyBlok as="section" aria-labelledby={`${id}-prazdne`} className="mt-6" role="status">
          <h2 id={`${id}-prazdne`} className="font-semibold">
            Zatiaľ tu nie je žiadna zákazka
          </h2>
          <p className="mt-1 text-ink-2">
            {upravy ? 'Založte prvú tlačidlom „Nová zákazka“.' : 'Zákazky zakladá správca alebo rozpočtár. Keď nejakú založia, uvidíte ju tu.'}
          </p>
        </TichyBlok>
      ) : vybrane.length === 0 ? (
        <p role="status" className="mt-6 text-ink-2">
          {textPrazdnehoVyberu(filter, odlozenyDopyt)}
        </p>
      ) : (
        <Tabulka nazov="Zákazky" className="mt-4" data-rz="tabulka-zakaziek">
          <TabulkaHlavicka>
            <TabulkaStlpec>Zákazka</TabulkaStlpec>
            {sFirmou && <TabulkaStlpec className="hidden md:table-cell">Dodávateľ</TabulkaStlpec>}
            <TabulkaStlpec className="hidden md:table-cell">Stav</TabulkaStlpec>
            <TabulkaStlpec cislo>
              Suma <span className="max-md:sr-only">bez DPH</span>
            </TabulkaStlpec>
            <TabulkaStlpec className="hidden lg:table-cell">Posledná zmena</TabulkaStlpec>
            <TabulkaStlpec className="w-14">
              <span className="sr-only">Akcie</span>
            </TabulkaStlpec>
          </TabulkaHlavicka>
          <tbody>
            {vybrane.map((k) => (
              <RiadokZakazky
                key={k.id}
                karta={k}
                upravy={upravy}
                archivovat={upravy && (spravca || !jeVzorFirmy(k.id))}
                onOtvor={() => void otvor(k)}
                zaneprazdnena={pracuje}
                onHlasenie={setHlasenie}
                onArchivuj={() => void archivuj(k.id, k.nazov)}
                sFirmou={sFirmou}
              />
            ))}
          </tbody>
        </Tabulka>
      )}

      {archiv.length > 0 && (
        <section className="mt-8" aria-labelledby={`${id}-archiv`}>
          <h2 id={`${id}-archiv`}>
            <Button variant="quiet" size="tight" aria-expanded={ukazArchiv} onClick={() => setUkazArchiv((u) => !u)}>
              <Icon name="chevron" size={16} className={ukazArchiv ? 'rotate-90' : undefined} />
              Archivované zákazky <span className="num">({archiv.length})</span>
            </Button>
          </h2>
          {ukazArchiv && (
            <BoxTabulky className="mt-2">
              <ul aria-label="Archivované zákazky">
                {archiv.map((k) => (
                  <li key={k.id} data-archivovana={k.id} className={`${TABULKA.riadok} flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5`}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-ink-2">{k.nazov}</span>
                      <span className="block text-sm font-medium text-ink-2">{popisRiadkuZakazky(k)}</span>
                    </span>
                    {upravy && (spravca || !jeVzorFirmy(k.id)) && (
                      <Button variant="secondary" disabled={pracuje} aria-label={`Obnoviť – ${k.nazov}`} onClick={() => void obnov(k.id, k.nazov)}>
                        Obnoviť
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </BoxTabulky>
          )}
        </section>
      )}

      {upravy && (
        <NovaZakazka
          otvoreny={zalozenie !== null}
          onZavri={zrusZalozenie}
          firmy={firmy}
          admin={spravca}
          zdrojNaZaciatku={zalozenie ?? 'prazdna'}
          skripty={skripty}
          // agent: „nová zákazka <názov>“ a čip skriptu na Zákazkách (`?nova=1&nazov=…&skript=…`)
          nazovNaZaciatku={novaZAdresy ? (parametre.get('nazov') ?? '').slice(0, 200) : ''}
          skriptNaZaciatku={novaZAdresy ? parametre.get('skript') : null}
        />
      )}
    </>
  )
}
