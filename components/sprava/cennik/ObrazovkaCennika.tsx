'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ComponentProps, type ReactNode } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { BoxTabulky, PrazdnySpravy } from '@/components/sprava/prvky'
import { Button, buttonClass } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { TRIEDA_POLA } from '@/components/ui/Pole'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { Segmented } from '@/components/ui/Segmented'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { obrazovkaSpravy, trasaSpravy } from '@/lib/pohlady/sprava'
import type { DetailPolozkyCennika, PolozkaCennika, Strana } from '@/lib/sprava/typy'
import { HromadneAkcie } from './HromadneAkcie'
import { ImportCennika, PonukaImportuExportu } from './ImportExport'
import type { KontextCennika } from './kontext'
import { PanelPolozky, type CielPanela } from './PanelPolozky'
import {
  adresaZoStavu,
  cislaStran,
  filterExportu,
  maFilter,
  moznostiSekcii,
  sablonaModulu,
  stavZAdresy,
  textPoctuCennika,
  textPrazdneho,
  textRozsahu,
  zmenStav,
  ZOBRAZENIA,
  type PoctyFiltrov,
  type StavCennika,
  type ZobrazenieCennika,
} from './stav'
import { MIN_SIRKA_CENNIKA, ZoznamCennika } from './ZoznamCennika'

const OBRAZOVKA = obrazovkaSpravy('cennik')
const TRASA = trasaSpravy('cennik')

/** Cenník vložený do nastavení konfigurátora (záložka Položky a ceny): pevný konfigurátor a vlastná trasa. */
export type VlozenyCennik = {
  modulKod: string
  /** trasa stránky s parametrami, ktoré k nej patria (`/sprava/konfiguratory/<kód>?zalozka=polozky`) */
  trasa: string
  /** tichá veta nad zoznamom */
  popis?: ReactNode
}

export type ObrazovkaCennikaProps = {
  /** stav z adresy, ku ktorému server načítal stranu a počty */
  stav: StavCennika
  strana: Strana<PolozkaCennika>
  pocty: PoctyFiltrov
  kontext: KontextCennika
  /** aktívne položky a z nich bez ceny – podnadpis */
  suhrn: { aktivne: number; bezCeny: number }
  /** Admin zapisuje, Rozpočtár iba číta */
  upravy: boolean
  /** detail položky z adresy `?polozka=` (načítaný na serveri) */
  detail: DetailPolozkyCennika | null
  /** zoznam vložený do inej stránky (nastavenia konfigurátora) – bez nadpisu obrazovky a výberu konfigurátora */
  vlozeny?: VlozenyCennik
}

/** Spojí trasu (aj s vlastnými parametrami) a parametre stavu cenníka (`?…`). */
function spojAdresu(trasa: string, parametre: string): string {
  if (!parametre) return trasa
  return trasa.includes('?') ? `${trasa}&${parametre.slice(1)}` : `${trasa}${parametre}`
}

/**
 * Správa → Položky a ceny (Vzhľad B §4.7): hlavička (nadpis, veta, „349 položiek · 67 bez ceny“ – „bez ceny“ je skok
 * na zobrazenie Bez ceny; hlavné **Pridať položku**, vedľajšie „Import a export“), riadok filtrov (hľadanie,
 * konfigurátor, sekcia, „Viac filtrov“ – zobrazenie a dodávateľ) v adrese a **jedna tabuľka v boxe** po
 * konfigurátoroch a sekciách; v pätke boxu rozsah a stránkovanie. Riadok otvára panel položky (cena a história,
 * obrázok, údaje, použitie); hromadné činy sú v lepkavom páse dole, kým sú riadky označené. Admin zapisuje, Rozpočtár
 * vidí všetko vrátane nákupu, bez činov. Ten istý zoznam a panel je v záložke Položky a ceny nastavení konfigurátora
 * (`vlozeny`).
 */
export function ObrazovkaCennika({ stav, strana, pocty, kontext, suhrn, upravy, detail, vlozeny }: ObrazovkaCennikaProps) {
  const router = useRouter()
  const parametre = useSearchParams()
  const id = useId()
  const [nacitava, startTransition] = useTransition()
  const trasa = vlozeny?.trasa ?? TRASA
  const pevnyModul = vlozeny !== undefined
  // adresa zo stavu (pri vloženom cenníku je konfigurátor v trase, nie v adrese)
  const url = (s: StavCennika) => spojAdresu(trasa, adresaZoStavu(s, { bezModulu: pevnyModul }))
  // stav z aktuálnej adresy (vložený cenník doplní svoj konfigurátor)
  const stavAdresy = () => {
    const p = new URLSearchParams(parametre.toString())
    if (vlozeny) p.set('modul', vlozeny.modulKod)
    return stavZAdresy(p)
  }

  // posledný požadovaný stav (rýchle zmeny filtrov za sebou sa neprepíšu, kým server odpovie)
  const posledny = useRef(stav)
  useEffect(() => {
    posledny.current = stav
  }, [stav])

  const prejdi = (zmena: Partial<StavCennika>, nahradit = false) => {
    const novy = zmenStav({ ...posledny.current, polozka: null }, vlozeny ? { ...zmena, modul: vlozeny.modulKod } : zmena)
    posledny.current = novy
    const ciel = url(novy)
    startTransition(() => (nahradit ? router.replace(ciel, { scroll: false }) : router.push(ciel, { scroll: false })))
  }

  // hľadanie: pole sa mení hneď, adresa po 300 ms nečinnosti; zmena zvonka (Späť, Zrušiť filtre) prepíše pole
  const [dopyt, setDopyt] = useState(stav.hladat)
  const [poslany, setPoslany] = useState(stav.hladat)
  if (stav.hladat !== poslany) {
    setPoslany(stav.hladat)
    setDopyt(stav.hladat)
  }
  useEffect(() => {
    if (dopyt === stav.hladat) return
    const t = setTimeout(() => {
      setPoslany(dopyt)
      prejdi({ hladat: dopyt }, true)
    }, 300)
    return () => clearTimeout(t)
    // prejdi číta posledný stav z ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dopyt, stav.hladat])
  const zrusFiltre = (aj: Partial<StavCennika> = {}) => {
    setDopyt('')
    setPoslany('')
    prejdi({ modul: pevnyModul ? posledny.current.modul : null, sekcia: null, dodavatel: null, hladat: '', zobrazenie: 'aktivne', ...aj })
  }

  // výber zaškrtnutím (Admin) – snímky položiek, aby výber prežil zmenu strany
  const [vybrane, setVybrane] = useState<ReadonlyMap<string, PolozkaCennika>>(new Map())
  const vybraneAktualne = useMemo(() => [...vybrane.values()].map((p) => strana.polozky.find((x) => x.id === p.id) ?? p), [vybrane, strana.polozky])
  const vyber = (p: PolozkaCennika, zapnut: boolean) =>
    setVybrane((m) => {
      const n = new Map(m)
      if (zapnut) n.set(p.id, p)
      else n.delete(p.id)
      return n
    })
  const vyberVsetky = (zapnut: boolean) =>
    setVybrane((m) => {
      const n = new Map(m)
      for (const p of strana.polozky) {
        if (zapnut) n.set(p.id, p)
        else n.delete(p.id)
      }
      return n
    })

  // oznam po hromadnej akcii a chyba exportu (lepkavý pás dole, kým ho nič neprepíše)
  const [oznam, setOznam] = useState<Hlasenie | null>(null)

  // panel položky: id v adrese (?polozka=), otvorenie pridá záznam histórie (Späť panel zavrie)
  const vAdrese = stavZAdresy(parametre).polozka
  const [fokus, setFokus] = useState<'cena' | 'nazov' | undefined>(undefined)
  const [zoZoznamu, setZoZoznamu] = useState<PolozkaCennika | null>(null)
  const otvorenyPushom = useRef(false)
  const [importOtvoreny, setImportOtvoreny] = useState(false)
  const adresaPanela = (polozka: string | null) => url({ ...stavAdresy(), polozka })

  const otvorPanel = (polozka: string, p: PolozkaCennika | null, ciel?: 'cena' | 'nazov') => {
    setZoZoznamu(p)
    setFokus(ciel)
    setOznam(null)
    otvorenyPushom.current = true
    window.history.pushState(null, '', adresaPanela(polozka))
  }
  const zavriPanel = () => {
    if (otvorenyPushom.current) {
      otvorenyPushom.current = false
      window.history.back()
    } else window.history.replaceState(null, '', adresaPanela(null))
  }

  const cielPanela: CielPanela | null = vAdrese === null ? null : vAdrese === 'nova' ? (upravy ? { druh: 'nova' } : null) : { druh: 'polozka', id: vAdrese, fokus }

  // paleta Ctrl K: akcie obrazovky
  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () =>
      upravy
        ? [
            { id: 'cennik-nova', tag: '+', nazov: 'Pridať položku do cenníka', druh: 'Akcia · Položky a ceny', ciel: { akcia: () => otvorPanel('nova', null, 'nazov') } },
            { id: 'cennik-import', tag: 'C', nazov: 'Import cenníka', druh: 'Akcia · Položky a ceny', odZnakov: 1, ciel: { akcia: () => setImportOtvoreny(true) } },
          ]
        : [],
    // otvorPanel číta aktuálnu adresu pri volaní
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upravy],
  )
  usePolozkyPalety(polozkyPalety)

  const prazdne = textPrazdneho(stav, upravy)
  const filtrovane = maFilter(stav, { pevnyModul }) || stav.sekcia !== null || stav.zobrazenie !== 'aktivne'

  const akcie = (
    <>
      {upravy && (
        <Button variant={pevnyModul ? 'secondary' : 'primary'} onClick={() => otvorPanel('nova', null, 'nazov')}>
          <Icon name="plus" />
          Pridať položku
        </Button>
      )}
      <PonukaImportuExportu filter={filterExportu(stav)} pocet={strana.spolu} onImport={upravy ? () => setImportOtvoreny(true) : null} onHlasenie={setOznam} />
    </>
  )
  const suhrnRiadok = (
    <p className="mt-1.5 text-[13px] font-medium text-ink-2 num" data-rz="suhrn-cennika">
      {suhrn.bezCeny > 0 && stav.zobrazenie !== 'bezCeny' ? (
        <>
          {textPoctuCennika(suhrn.aktivne, 0)} ·{' '}
          <button
            type="button"
            onClick={() => prejdi({ zobrazenie: 'bezCeny' })}
            className="rounded-md font-bold text-warn-ink underline decoration-warn-ink/40 underline-offset-2 transition-colors duration-150 hover:decoration-warn-ink"
          >
            {suhrn.bezCeny} bez ceny
          </button>
        </>
      ) : (
        textPoctuCennika(suhrn.aktivne, suhrn.bezCeny)
      )}
      {!upravy && <> · iba na čítanie, upravuje správca</>}
    </p>
  )

  return (
    <div data-rz={pevnyModul ? 'cennik-konfiguratora' : 'obrazovka-cennika'}>
      {vlozeny ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-2xl">
            {vlozeny.popis && <p className="text-base font-medium text-ink-2">{vlozeny.popis}</p>}
            {/* počet položiek ukazuje pätka boxu tabuľky – tu iba to, čo treba doplniť */}
            {(suhrn.bezCeny > 0 || !upravy) && suhrnRiadok}
          </div>
          <div className="flex flex-wrap items-center gap-3">{akcie}</div>
        </div>
      ) : (
        <HlavickaSpravy obrazovka={OBRAZOVKA} akcie={akcie} pod={suhrnRiadok} />
      )}

      <FiltreCennika
        stav={stav}
        pocty={pocty}
        kontext={kontext}
        pevnyModul={pevnyModul}
        dopyt={dopyt}
        onDopyt={setDopyt}
        onHladaj={() => {
          setPoslany(dopyt)
          prejdi({ hladat: dopyt }, true)
        }}
        prejdi={prejdi}
        onZrus={filtrovane || stav.hladat.trim() ? () => zrusFiltre() : null}
        className="mt-6"
      />

      <section
        aria-labelledby={`${id}-zoznam`}
        aria-busy={nacitava || undefined}
        data-rz="zoznam-cennika"
        className={cx('mt-4 scroll-mt-6 transition-opacity duration-150', nacitava && 'opacity-60')}
      >
        <h2 id={`${id}-zoznam`} tabIndex={-1} className="sr-only">
          Položky cenníka
        </h2>
        {strana.polozky.length === 0 ? (
          <PrazdnySpravy nadpis={prazdne.nadpis} text={prazdne.text} rz="prazdny-cennik">
            {upravy && !stav.hladat && stav.zobrazenie === 'aktivne' && (
              <>
                <Button variant="secondary" onClick={() => otvorPanel('nova', null, 'nazov')}>
                  <Icon name="plus" />
                  Pridať položku
                </Button>
                <Button variant="quiet" onClick={() => setImportOtvoreny(true)}>
                  Import z Excelu
                </Button>
              </>
            )}
            {filtrovane && (
              <Button variant="secondary" onClick={() => zrusFiltre()}>
                Zrušiť filtre
              </Button>
            )}
          </PrazdnySpravy>
        ) : (
          <BoxTabulky
            nazov="Tabuľka položiek cenníka"
            minSirka={MIN_SIRKA_CENNIKA}
            // stĺpce Dodávateľ a Platí od podľa šírky boxu (ZoznamCennika – kolo k20 C8)
            className="@container"
            pata={
              <>
                <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2 num" role="status" data-rz="rozsah-cennika">
                  {nacitava ? 'Načítava sa…' : textRozsahu(strana)}
                </p>
                {strana.pocetStran > 1 && (
                  <Strankovanie strana={strana.strana} pocetStran={strana.pocetStran} href={(s) => url({ ...stav, polozka: null, strana: s })} onStrana={(s) => prejdi({ strana: s })} />
                )}
              </>
            }
          >
            <ZoznamCennika
              polozky={strana.polozky}
              poctySkupin={pocty.skupiny}
              upravy={upravy}
              jedenModul={pevnyModul}
              vybrane={new Set(vybrane.keys())}
              onVyber={vyber}
              onVyberVsetky={vyberVsetky}
              onOtvor={(p, ciel) => otvorPanel(p.id, p, ciel)}
            />
          </BoxTabulky>
        )}
      </section>

      {upravy && vybrane.size > 0 && (
        <HromadneAkcie
          vybrane={vybraneAktualne}
          zobrazenie={stav.zobrazenie}
          kontext={kontext}
          onZrusVyber={() => setVybrane(new Map())}
          onHotovo={(h) => {
            setVybrane(new Map())
            setOznam(h)
          }}
        />
      )}
      {oznam && vybrane.size === 0 && <Oznam hlasenie={oznam} onZavri={() => setOznam(null)} />}

      {cielPanela && (
        <PanelPolozky
          ciel={cielPanela}
          zoZoznamu={zoZoznamu ?? strana.polozky.find((p) => p.id === vAdrese) ?? null}
          pociatocnyDetail={detail}
          upravy={upravy}
          kontext={kontext}
          predvolene={{ modul: stav.modul, sekcia: stav.sekcia }}
          onZavri={zavriPanel}
          onNova={(p, ciel) => {
            setZoZoznamu(p)
            setFokus(ciel)
            window.history.replaceState(null, '', adresaPanela(p.id))
          }}
        />
      )}
      <Dialog
        otvoreny={importOtvoreny}
        onZavri={() => setImportOtvoreny(false)}
        vzhlad="panel"
        nadpis="Import z Excelu alebo CSV"
        popis="Najprv uvidíte náhľad zmien – cenník sa zmení až po potvrdení."
        rz="panel-importu"
      >
        <ImportCennika dph={kontext.dph ?? null} />
      </Dialog>
    </div>
  )
}

/** Výber filtra v riadku filtrov: štítok pre čítačku, vzhľad poľa so šípkou. */
function VyberFiltra({ popis, className, children, ...rest }: ComponentProps<'select'> & { popis: string }) {
  const id = useId()
  return (
    <span className={cx('relative flex items-center', className)}>
      <label htmlFor={id} className="sr-only">
        {popis}
      </label>
      <select id={id} {...rest} className={cx(TRIEDA_POLA, 'appearance-none pr-10 font-medium')}>
        {children}
      </select>
      <Icon name="dole" size={16} className="pointer-events-none absolute right-3.5 text-ink-2" />
    </span>
  )
}

type FiltreCennikaProps = {
  stav: StavCennika
  pocty: PoctyFiltrov
  kontext: KontextCennika
  pevnyModul: boolean
  dopyt: string
  onDopyt: (x: string) => void
  onHladaj: () => void
  prejdi: (zmena: Partial<StavCennika>) => void
  /** Zrušiť filtre (null = nič nie je zvolené) */
  onZrus: (() => void) | null
  className?: string
}

/**
 * Filtre v jednom riadku (polia 44 px): hľadanie (bez diakritiky – názov, kód, výrobca), konfigurátor (nie vo
 * vloženom cenníku) a sekcia s počtami, „Viac filtrov“ (vedľajšie tlačidlo s počtom zvolených skrytých filtrov)
 * a tiché „Zrušiť filtre“; pod „Viac filtrov“ zobrazenie (Aktívne / Bez ceny / Archív) a dodávateľ. Zvolený skrytý
 * filter nechá „Viac filtrov“ otvorené – nič sa nestratí za klikom.
 */
function FiltreCennika({ stav, pocty, kontext, pevnyModul, dopyt, onDopyt, onHladaj, prejdi, onZrus, className }: FiltreCennikaProps) {
  const id = useId()
  const sablona = sablonaModulu(kontext.sablony, stav.modul)
  const sekcie = stav.modul ? moznostiSekcii(sablona, pocty.sekcie, stav.sekcia) : []
  const dodavatelia = kontext.dodavatelia.filter((d) => d.aktivny || (pocty.dodavatelia[d.id] ?? 0) > 0 || stav.dodavatel === d.id)
  const skryteZvolene = (stav.zobrazenie !== 'aktivne' ? 1 : 0) + (stav.dodavatel !== null ? 1 : 0)
  const [viac, setViac] = useState(false)
  const otvorene = viac || skryteZvolene > 0

  return (
    <div className={cx('rounded-card border border-line bg-card p-4', className)} data-rz="filtre-cennika">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex w-full items-center rounded-[10px] border border-transparent bg-card-2/85 transition-colors focus-within:border-ramik focus-within:bg-card md:w-auto md:min-w-60 md:flex-1">
          <span className="sr-only">Hľadať v cenníku (názov, kód, výrobca)</span>
          <Icon name="hladat" size={16} className="pointer-events-none ml-3 shrink-0 text-ink-3" />
          <input
            type="search"
            data-ui="pole"
            value={dopyt}
            onChange={(e) => onDopyt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onHladaj()
            }}
            placeholder="Hľadať názov, kód, výrobcu…"
            className="min-h-11 w-full min-w-0 bg-transparent py-2 pl-2.5 pr-9 text-[16px] text-ink placeholder:text-ink-3 focus:outline-none md:text-base"
          />
          {dopyt && (
            <button
              type="button"
              aria-label="Vymazať hľadanie"
              onClick={() => onDopyt('')}
              className="absolute right-1.5 grid size-8 place-items-center rounded-full text-ink-2 transition-colors hover:bg-card-3 hover:text-ink"
            >
              <Icon name="zavriet" size={14} />
            </button>
          )}
        </label>
        {!pevnyModul && (
          <VyberFiltra popis="Konfigurátor" value={stav.modul ?? ''} onChange={(e) => prejdi({ modul: e.currentTarget.value || null })} className="w-full md:w-64">
            <option value="">Všetky konfigurátory ({pocty.spoluModuly})</option>
            {MODULY.map((m) => (
              <option key={m.kod} value={m.kod}>
                {cisloNaDveMiesta(m.cislo)} {m.nazov} ({pocty.moduly[m.kod] ?? 0})
              </option>
            ))}
          </VyberFiltra>
        )}
        {stav.modul !== null && (
          <VyberFiltra
            popis="Sekcia"
            value={stav.sekcia === null ? '\u0000' : stav.sekcia}
            onChange={(e) => prejdi({ sekcia: e.currentTarget.value === '\u0000' ? null : e.currentTarget.value })}
            className="w-full md:w-56"
          >
            <option value={'\u0000'}>Všetky sekcie ({pocty.spoluSekcie})</option>
            {sekcie.map((s) => (
              <option key={`${s.hodnota}\u0001`} value={s.hodnota}>
                {s.nazov}
                {s.mimoSablony ? ' (mimo šablóny)' : ''} ({s.pocet})
              </option>
            ))}
          </VyberFiltra>
        )}
        <span className="flex items-center gap-2">
          <button
            type="button"
            aria-expanded={otvorene}
            aria-controls={`${id}-viac`}
            onClick={() => setViac(!otvorene)}
            aria-disabled={skryteZvolene > 0 || undefined}
            data-rz="viac-filtrov"
            className={buttonClass({ variant: 'secondary', className: 'aria-disabled:cursor-default aria-expanded:bg-card-2' })}
          >
            Viac filtrov
            {skryteZvolene > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[10px] bg-accent-soft px-1.5 text-[11px] font-extrabold text-accent-ink num">{skryteZvolene}</span>
            )}
            <Icon name="dole" size={16} className={cx('text-ink-2 transition-transform duration-200 motion-reduce:transition-none', otvorene && 'rotate-180')} />
          </button>
          {onZrus && (
            <Button variant="quiet" onClick={onZrus}>
              Zrušiť filtre
            </Button>
          )}
        </span>
      </div>
      <div id={`${id}-viac`} hidden={!otvorene} className="mt-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented<ZobrazenieCennika>
            label="Zobraziť"
            variant="filter"
            value={stav.zobrazenie}
            onChange={(z) => prejdi({ zobrazenie: z })}
            options={ZOBRAZENIA.map((z) => ({ value: z.kluc, label: z.nazov, count: pocty.zobrazenie[z.kluc] }))}
          />
          <VyberFiltra popis="Dodávateľ" value={stav.dodavatel ?? ''} onChange={(e) => prejdi({ dodavatel: e.currentTarget.value || null })} className="w-full md:w-64">
            <option value="">Všetci dodávatelia ({pocty.spoluDodavatelia})</option>
            <option value="bez">Bez dodávateľa ({pocty.dodavatelia.bez ?? 0})</option>
            {dodavatelia.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nazov} ({pocty.dodavatelia[d.id] ?? 0})
              </option>
            ))}
          </VyberFiltra>
        </div>
      </div>
    </div>
  )
}

/** Oznam po hromadnej akcii alebo exporte: lepkavý box dole (mäkký tieň – pláva nad tabuľkou), s voliteľnou akciou (Vrátiť) a zatvorením. */
function Oznam({ hlasenie, onZavri }: { hlasenie: Hlasenie; onZavri: () => void }) {
  return (
    <div role="status" className="sticky bottom-4 z-20 mt-4" data-rz="oznam-cennika">
      <p
        className={cx(
          'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card py-1.5 pl-5 pr-1.5 font-bold tien',
          hlasenie.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-card text-ink',
        )}
      >
        {hlasenie.druh === 'ok' && (
          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-profit-soft text-profit">
            <Icon name="fajka" size={14} />
          </span>
        )}
        <span className="min-w-0 flex-1 py-2">{hlasenie.text}</span>
        {hlasenie.akcia && (
          <Button variant="secondary" onClick={hlasenie.akcia.onClick}>
            {hlasenie.akcia.text}
          </Button>
        )}
        <button type="button" onClick={onZavri} aria-label="Zavrieť oznam" className={buttonClass({ variant: 'quiet', size: 'icon' })}>
          <Icon name="zavriet" size={16} />
        </button>
      </p>
    </div>
  )
}

/**
 * Stránkovanie v pätke boxu tabuľky: odkazy (dajú sa otvoriť aj na novej karte), prechod v rámci obrazovky bez
 * opätovného načítania; aktuálna strana v akcentovom štítku.
 */
function Strankovanie({ strana, pocetStran, href, onStrana }: { strana: number; pocetStran: number; href: (s: number) => string; onStrana: (s: number) => void }) {
  const cisla = cislaStran(strana, pocetStran)
  const odkaz = (s: number, obsah: ReactNode, popis?: string, zapnuta = false) => (
    <Link
      href={href(s)}
      aria-label={popis}
      aria-current={zapnuta ? 'page' : undefined}
      scroll={false}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        onStrana(s)
        document.querySelector('[data-rz="zoznam-cennika"]')?.scrollIntoView({ block: 'start' })
      }}
      className={cx(
        'flex h-11 min-w-11 items-center justify-center rounded-xl px-3 font-bold num transition-colors duration-150',
        zapnuta ? 'bg-accent-soft font-extrabold text-accent-ink' : 'text-ink-2 hover:bg-card-2 hover:text-ink',
      )}
    >
      {obsah}
    </Link>
  )
  return (
    <nav aria-label="Strany cenníka" className="ml-auto" data-rz="strankovanie">
      <ul className="flex flex-wrap items-center justify-end gap-0.5">
        {strana > 1 && <li>{odkaz(strana - 1, 'Predchádzajúca')}</li>}
        {cisla.map((c, i) =>
          c === null ? (
            <li key={`m${i}`} aria-hidden="true" className="px-1 text-ink-2">
              …
            </li>
          ) : (
            <li key={c}>{odkaz(c, c, `Strana ${c}`, c === strana)}</li>
          ),
        )}
        {strana < pocetStran && <li>{odkaz(strana + 1, 'Ďalšia')}</li>}
      </ul>
    </nav>
  )
}
