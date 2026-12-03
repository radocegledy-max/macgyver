'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import { BoxTabulky, TABULKA, Tabulka, TabulkaHlavicka, TabulkaStlpec } from '@/components/ui/Tabulka'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { HESLO_NASTAVENE } from '@/lib/auth/cesty'
import { aktivujZakazku, archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import type { PrehladZakazky as Zakazka } from '@/lib/data/typy'
import { jeVzorFirmy, STITOK_VZORU } from '@/lib/data/vzor'
import type { StavZakazky } from '@/lib/db/typy'
import type { FirmaNaVyber } from '@/lib/firmy/vstupy'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { FILTRE_EVIDENCIE, nazovStavu, poctyEvidencie, rozpracovanaVerzia, textPrazdnehoVyberu, vyberZakazky, type FilterEvidencie } from '@/lib/pohlady/evidencia'
import { cielOtvorenia, kartaZakazky, type KartaZakazky } from '@/lib/pohlady/zakazky'
import { NovaZakazka, type SkriptNovejZakazky, type ZdrojZakazky } from './NovaZakazka'
import { popisRiadkuZakazky, RiadokZakazky, StitokStavu } from './RiadokZakazky'

/** Prah počtu zákaziek (ponechaný pre spätnú kompatibilitu exportu). */
export const ZAKAZIEK_BEZ_FILTRA = 8

type RezimZobrazenia = 'tabulka' | 'nastenka'

const STLPCE_NASTENKY: readonly StavZakazky[] = ['rozpracovane', 'odoslane', 'schvalene', 'realizacia', 'ukoncene']

export type PrehladZakaziekProps = {
  zakazky: Zakazka[]
  archivovane: Zakazka[]
  /** aktívna zákazka (cookie) */
  aktivnaId: string | null
  /** rola smie zakladať a meniť (Admin, Rozpočtár) */
  upravy: boolean
  /** správca – archivovať a obnoviť vzor firmy smie iba on (kolo k24 a-A2) */
  spravca?: boolean
  /** firmy, ktoré vystavujú ponuku: výber v Novej zákazke, filter a stĺpec Dodávateľ v riadku zákazky */
  firmy: readonly FirmaNaVyber[]
  /** aktívne skripty firmy – riadok „Začať skriptom“ v Novej zákazke (kolo k10; bez skriptov riadok nie je) */
  skripty?: readonly SkriptNovejZakazky[]
}

/**
 * Zákazky v štýle Geppetto (`quote-list.js` + `apple-ui.css`):
 * - Hlavička `MACGYVER / PONUKY A ROZPOČTY` + jediné hlavné tlačidlo `+ Nová zákazka`,
 * - Zjednotený biely filtračný panel: Apple Mail vyhľadávanie, filter dodávateľa ponuky (pri viacerých firmách),
 *   segmentový prepínač stavu a prepínač zobrazenia **Tabuľka / Nástenka podľa stavu**,
 * - Súhrnný riadok počtu a celkového objemu bez DPH,
 * - Zobrazenie Tabuľka alebo Geppetto Kanban Nástenka podľa stavu + zbalený Archív.
 */
export function PrehladZakaziek({ zakazky, archivovane, aktivnaId, upravy, spravca = false, firmy, skripty = [] }: PrehladZakaziekProps) {
  const router = useRouter()
  const id = useId()
  const karty = useMemo(() => zakazky.map((z) => kartaZakazky(z, aktivnaId)), [zakazky, aktivnaId])
  const archiv = useMemo(() => archivovane.map((z) => kartaZakazky(z, null)), [archivovane])
  const sFiltrom = karty.length > 0
  const [filter, setFilter] = useState<FilterEvidencie>('vsetky')
  const [dopyt, setDopyt] = useState('')
  const [firmaFilter, setFirmaFilter] = useState('')
  const [rezim, setRezim] = useState<RezimZobrazenia>('tabulka')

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
    if (novaZAdresy) router.replace(TRASY.zakazky, { scroll: false })
  }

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
  const vybrane = useMemo(() => {
    const zaklad = vyberZakazky(karty, { filter, dopyt: odlozenyDopyt, triedenie: 'zmena' })
    if (!firmaFilter) return zaklad
    return zaklad.filter((k) => k.firma.id === firmaFilter)
  }, [karty, filter, odlozenyDopyt, firmaFilter])

  const suhrnVyberu = useMemo(() => {
    let suma = d('0')
    let sCenou = 0
    for (const k of vybrane) {
      if (k.bezDph !== null) {
        suma = suma.plus(k.bezDph)
        sCenou += 1
      }
    }
    return { suma: suma.toFixed(2), bezCeny: vybrane.length - sCenou }
  }, [vybrane])

  const maAktivnyFilter = filter !== 'vsetky' || dopyt.trim() !== '' || firmaFilter !== ''

  const volbyStavu = useMemo(
    () =>
      FILTRE_EVIDENCIE.filter((f) => f.kluc === 'vsetky' || f.kluc === 'rozpracovane' || f.kluc === 'odoslane' || pocty[f.kluc] > 0 || filter === f.kluc).map((f) => ({
        value: f.kluc,
        label: f.kluc === 'vsetky' ? 'Všetky' : f.nazov,
        count: pocty[f.kluc],
      })),
    [pocty, filter],
  )

  const stlpceNastenky = useMemo(() => {
    if (filter !== 'vsetky') {
      return STLPCE_NASTENKY.filter((s) => s === filter)
    }
    const sPolozkami = new Set(vybrane.map((k) => k.stav))
    return STLPCE_NASTENKY.filter((s) => s === 'rozpracovane' || s === 'odoslane' || s === 'schvalene' || sPolozkami.has(s))
  }, [filter, vybrane])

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

      {/* Geppetto jednotný filtračný panel (vyhľadávanie + dodávateľ + prepínač Tabuľka/Nástenka + stavy) */}
      {sFiltrom && (
        <section className="mt-5 flex flex-col gap-3 rounded-card border border-line bg-card p-4 sm:p-5" data-rz="filtre-zakaziek">
          <div className="flex flex-wrap items-center gap-3">
            {/* Geppetto .apple-search-box */}
            <label className="relative flex min-w-0 flex-[1_1_240px] items-center rounded-[10px] border border-transparent bg-card-2/85 transition-colors focus-within:border-ramik focus-within:bg-card">
              <span className="sr-only">Hľadať zákazku (číslo, názov, klient, adresa)</span>
              <Icon name="hladat" size={16} className="pointer-events-none ml-3 shrink-0 text-ink-3" />
              <input
                type="search"
                data-ui="pole"
                value={dopyt}
                onChange={(e) => setDopyt(e.target.value)}
                placeholder="Hľadať zákazku, klienta alebo číslo…"
                className="min-h-11 w-full min-w-0 bg-transparent py-2 pl-2.5 pr-9 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none md:text-base"
              />
              {dopyt && (
                <button
                  type="button"
                  aria-label="Vymazať hľadanie"
                  onClick={() => setDopyt('')}
                  className="absolute right-1.5 grid size-8 place-items-center rounded-full text-ink-2 transition-colors hover:bg-card-3 hover:text-ink"
                >
                  <Icon name="zavriet" size={14} />
                </button>
              )}
            </label>

            {/* Filter podľa dodávateľa ponuky (pri viacerých firmách) */}
            {firmy.length > 1 && (
              <label className="relative flex min-w-[200px] items-center">
                <span className="sr-only">Dodávateľ ponuky</span>
                <select
                  data-ui="pole"
                  aria-label="Dodávateľ ponuky"
                  value={firmaFilter}
                  onChange={(e) => setFirmaFilter(e.target.value)}
                  className="min-h-11 w-full appearance-none rounded-[10px] bg-card py-2 pl-3 pr-9 text-[15px] font-medium text-ink ramik-pola md:text-sm"
                >
                  <option value="">Všetci dodávatelia</option>
                  {firmy.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nazov}
                    </option>
                  ))}
                </select>
                <Icon name="dole" size={15} className="pointer-events-none absolute right-3 text-ink-2" />
              </label>
            )}

            {/* Geppetto prepínač zobrazenia Tabuľka / Nástenka */}
            <div className="ml-auto">
              <Segmented
                label="Zobrazenie zákaziek"
                value={rezim}
                onChange={setRezim}
                options={[
                  { value: 'tabulka', label: 'Tabuľka' },
                  { value: 'nastenka', label: 'Nástenka' },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented label="Stav zákazky" variant="filter" value={filter} onChange={setFilter} options={volbyStavu} />
            {maAktivnyFilter && (
              <Button
                variant="quiet"
                size="sm"
                onClick={() => {
                  setFilter('vsetky')
                  setDopyt('')
                  setFirmaFilter('')
                }}
              >
                Zrušiť filtre
              </Button>
            )}
          </div>
        </section>
      )}

      <RiadokStavu hlasenie={hlasenie} className="mt-4" />

      {/* Geppetto súhrnný pás počtu a sumy vybraných zákaziek */}
      {karty.length > 0 && (
        <p role="status" className="mt-4 px-1 text-[13px] font-medium text-ink-2 num">
          {vybrane.length} z {plural(karty.length, 'zákazky', 'zákaziek', 'zákaziek')} · spolu{' '}
          <strong className="font-bold text-ink">{eur(suhrnVyberu.suma)}</strong> bez DPH
          {suhrnVyberu.bezCeny > 0 && <> · {suhrnVyberu.bezCeny} bez ocenených položiek</>}
        </p>
      )}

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
        <TichyBlok as="section" className="mt-4 text-center" role="status">
          <p className="font-bold text-ink">Žiadne zákazky v tomto výbere</p>
          <p className="mt-1 text-sm text-ink-2">{textPrazdnehoVyberu(filter, odlozenyDopyt)}</p>
        </TichyBlok>
      ) : rezim === 'nastenka' ? (
        /* Geppetto .quote-board Kanban nástenka podľa stavu */
        <section
          aria-label="Nástenka zákaziek podľa stavu"
          data-rz="nastenka-zakaziek"
          className="mt-3 flex items-start gap-4 overflow-x-auto pb-4"
        >
          {stlpceNastenky.map((stavStlpca) => {
            const polozky = vybrane.filter((k) => k.stav === stavStlpca)
            return (
              <section
                key={stavStlpca}
                data-stlpec-stavu={stavStlpca}
                className="flex min-h-[180px] min-w-[272px] flex-1 basis-[280px] flex-col gap-3 rounded-[14px] bg-card-2 p-3.5"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[14px] font-bold text-ink">{nazovStavu(stavStlpca)}</h2>
                  <span className="rounded-full bg-card px-2 py-0.5 text-xs font-bold text-ink-2 num">{polozky.length}</span>
                </div>
                {polozky.length === 0 ? (
                  <p className="px-1 py-4 text-center text-xs font-medium text-ink-3">Žiadna zákazka</p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {polozky.map((k) => (
                      <article
                        key={k.id}
                        data-zakazka={k.id}
                        className="rounded-[12px] border border-line bg-card p-4 transition-colors hover:border-ramik"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink-2 num">
                          <span>{k.cislo}</span>
                          {k.aktivna && <Chip tone="accent">otvorená</Chip>}
                        </div>
                        <h3 className="mt-1.5">
                          <button
                            type="button"
                            disabled={pracuje}
                            onClick={() => void otvor(k)}
                            className="text-left text-[15px] font-bold leading-snug text-ink hover:text-accent hover:underline"
                          >
                            {k.nazov}
                          </button>
                        </h3>
                        {k.klient.meno && <p className="mt-1 text-[13px] text-ink-2">{k.klient.meno}</p>}
                        {sFirmou && k.firma.nazov && (
                          <p className="mt-1 text-xs font-medium text-ink-3">Dodávateľ: {k.firma.nazov}</p>
                        )}
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line-2 pt-2.5">
                          <strong className="num text-[15px] font-extrabold text-ink">
                            {k.bezDph !== null ? eur(k.bezDph) : '—'}
                          </strong>
                          <Link
                            href={TRASY.zakazka(k.id)}
                            className="text-xs font-bold text-accent-ink hover:underline"
                          >
                            Údaje ›
                          </Link>
                        </div>
                        {jeVzorFirmy(k.id) && (
                          <div className="mt-2">
                            <Chip tone="neutral">{STITOK_VZORU}</Chip>
                          </div>
                        )}
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-ink-3">
                          <span>{k.zmenene}</span>
                          {rozpracovanaVerzia(k) && <StitokStavu stav={k.stav} verzia={rozpracovanaVerzia(k)} />}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </section>
      ) : (
        <Tabulka nazov="Zákazky" className="mt-3" data-rz="tabulka-zakaziek">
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
          nazovNaZaciatku={novaZAdresy ? (parametre.get('nazov') ?? '').slice(0, 200) : ''}
          skriptNaZaciatku={novaZAdresy ? parametre.get('skript') : null}
        />
      )}
    </>
  )
}
