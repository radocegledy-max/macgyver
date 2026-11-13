'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import type { Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { obrazovkaSpravy, trasaSpravy } from '@/lib/pohlady/sprava'
import type { DetailPolozkyCennika, PolozkaCennika, Strana } from '@/lib/sprava/typy'
import { HromadneAkcie } from './HromadneAkcie'
import { ExportCennika, ImportCennika } from './ImportExport'
import type { KontextCennika } from './kontext'
import { Panel } from './Panel'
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
} from './stav'
import { ZoznamCennika } from './ZoznamCennika'

const OBRAZOVKA = obrazovkaSpravy('cennik')
const TRASA = trasaSpravy('cennik')
const VYBER = 'h-11 w-full min-w-0 rounded-2xl bg-card px-3 text-sm font-medium elev-card'
/** výber vnútri karty (cenník na stránke konfigurátora) */
const VYBER_V_KARTE = 'h-11 w-full min-w-0 rounded-xl bg-card-2 px-3 text-sm font-medium'

/** Cenník vložený do stránky nastavení konfigurátora: pevný konfigurátor a vlastná trasa (adresa bez `modul`). */
export type VlozenyCennik = {
  modulKod: string
  /** trasa stránky (`/sprava/konfiguratory/<kód>`); filtre a otvorený panel idú do jej adresy */
  trasa: string
  /** nadpis a popis karty */
  nadpis: string
  popis: ReactNode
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

/** Odkaz „Import“ / panel importu ide mimo adresy (nič sa nedá zdieľať, kým nie je súbor). */
type Pomocny = 'import' | null

/**
 * Správa → Cenník (Koncept 2 §4): hlavička s akciami (Pridať položku, Import, Export), filtre s počtami (zobrazenie,
 * hľadanie bez diakritiky, konfigurátor, sekcia, dodávateľ) v adrese, zoznam po konfigurátoroch a sekciách so
 * stránkovaním, panel položky (cena, história, údaje, akcie) a hromadné akcie nad výberom. Admin zapisuje,
 * Rozpočtár vidí všetko vrátane nákupu, bez akcií.
 */
export function ObrazovkaCennika({ stav, strana, pocty, kontext, suhrn, upravy, detail, vlozeny }: ObrazovkaCennikaProps) {
  const router = useRouter()
  const parametre = useSearchParams()
  const id = useId()
  const { ref } = useNabehStranky<HTMLDivElement>()
  const [nacitava, startTransition] = useTransition()
  const trasa = vlozeny?.trasa ?? TRASA
  const pevnyModul = vlozeny !== undefined
  // adresa zo stavu (pri vloženom cenníku je konfigurátor v trase, nie v adrese)
  const url = (s: StavCennika) => `${trasa}${adresaZoStavu(s, { bezModulu: pevnyModul })}`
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

  // oznam po hromadnej akcii (lepkavý pás dole, kým ho nič neprepíše)
  const [oznam, setOznam] = useState<Hlasenie | null>(null)

  // panel položky: id v adrese (?polozka=), otvorenie pridá záznam histórie (Späť panel zavrie)
  const vAdrese = stavZAdresy(parametre).polozka
  const [fokus, setFokus] = useState<'cena' | 'nazov' | undefined>(undefined)
  const [zoZoznamu, setZoZoznamu] = useState<PolozkaCennika | null>(null)
  const otvorenyPushom = useRef(false)
  const otvarac = useRef<HTMLElement | null>(null)
  const [pomocny, setPomocny] = useState<Pomocny>(null)
  const adresaPanela = (polozka: string | null) => url({ ...stavAdresy(), polozka })

  const otvorPanel = (polozka: string, p: PolozkaCennika | null, ciel?: 'cena' | 'nazov') => {
    otvarac.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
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
  // zavretý panel vráti focus na prvok, ktorý ho otvoril (ak ešte je), inak na zoznam
  const bolOtvoreny = useRef(vAdrese !== null)
  useEffect(() => {
    if (bolOtvoreny.current && vAdrese === null) {
      const ciel = otvarac.current?.isConnected ? otvarac.current : document.getElementById(`${id}-zoznam`)
      ciel?.focus({ preventScroll: true })
    }
    bolOtvoreny.current = vAdrese !== null
  }, [vAdrese, id])

  const cielPanela: CielPanela | null = vAdrese === null ? null : vAdrese === 'nova' ? (upravy ? { druh: 'nova' } : null) : { druh: 'polozka', id: vAdrese, fokus }

  // paleta Ctrl K: akcie obrazovky
  const polozkyPalety = useMemo<PolozkaPalety[]>(
    () =>
      upravy
        ? [
            { id: 'cennik-nova', tag: '+', nazov: 'Pridať položku do cenníka', druh: 'Akcia · Cenník', skupina: 'rezia', ciel: { akcia: () => otvorPanel('nova', null, 'nazov') } },
            { id: 'cennik-import', tag: 'C', nazov: 'Import cenníka', druh: 'Akcia · Cenník', skupina: 'rezia', odZnakov: 1, ciel: { akcia: () => setPomocny('import') } },
          ]
        : [],
    // otvorPanel číta aktuálnu adresu pri volaní
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [upravy],
  )
  usePolozkyPalety(polozkyPalety)

  const sablona = sablonaModulu(kontext.sablony, stav.modul)
  const sekcie = stav.modul ? moznostiSekcii(sablona, pocty.sekcie, stav.sekcia) : []
  const prazdne = textPrazdneho(stav, upravy)
  const dodavatelia = kontext.dodavatelia.filter((d) => d.aktivny || (pocty.dodavatelia[d.id] ?? 0) > 0 || stav.dodavatel === d.id)
  const filtrovane = maFilter(stav, { pevnyModul })
  const triedaVyberu = pevnyModul ? VYBER_V_KARTE : VYBER

  const akcie = (
    <>
      {upravy && (
        <Button variant="primary" size={pevnyModul ? 'md' : 'lg'} onClick={() => otvorPanel('nova', null, 'nazov')}>
          <Icon name="plus" />
          <span>
            Pridať<span className="max-sm:sr-only"> položku</span>
          </span>
        </Button>
      )}
      {upravy && (
        <Button variant={pevnyModul ? 'secondary' : 'raised'} size={pevnyModul ? 'md' : 'lg'} onClick={() => setPomocny('import')}>
          Import
        </Button>
      )}
      <ExportCennika filter={filterExportu(stav)} pocet={strana.spolu} vKarte={pevnyModul} />
    </>
  )
  const textSuhrnu = (
    <>
      {textPoctuCennika(suhrn.aktivne, suhrn.bezCeny)}
      {!upravy && <span className="font-normal text-ink-2"> · iba na čítanie, upravuje administrátor</span>}
    </>
  )

  return (
    <div ref={pevnyModul ? undefined : ref} className={cx(pevnyModul && 'rounded-3xl bg-card p-3 elev-card md:p-5')} data-pcard={pevnyModul || undefined}>
      {vlozeny ? (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-md:px-2 max-md:pt-2">
          <div className="min-w-0 max-w-2xl">
            <h2 id={`${id}-karta`} className="font-display text-lg font-bold tracking-tight">
              {vlozeny.nadpis}
            </h2>
            <p className="mt-1 text-sm text-ink-2">{vlozeny.popis}</p>
            <p className="mt-1 text-sm font-semibold" data-rz="suhrn-cennika">
              {textSuhrnu}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">{akcie}</div>
        </div>
      ) : (
        <HlavickaSpravy
          obrazovka={OBRAZOVKA}
          pod={
            <p className="mt-2 text-sm font-semibold" data-rz="suhrn-cennika">
              {textSuhrnu}
            </p>
          }
          akcie={akcie}
        />
      )}

      {/* filtre: zobrazenie a hľadanie, pod tým konfigurátor, sekcia a dodávateľ (s počtami) */}
      <div className={cx('flex flex-wrap items-center gap-3', pevnyModul ? 'mt-5 max-md:px-2' : 'mt-8')} data-rz="filtre-cennika">
        {/* ako Segmented `filter` (Main:139–150), navyše sivá dráha vo vloženom cenníku (nastavenia konfigurátora) – tam
            sa počet nestlmuje, kvôli kontrastu AA */}
        <div role="group" aria-label="Zobraziť" className={cx('flex flex-wrap gap-1 rounded-2xl p-1', pevnyModul ? 'bg-card-2' : 'bg-card elev-card')}>
          {ZOBRAZENIA.map((z) => {
            const zap = stav.zobrazenie === z.kluc
            return (
              <button
                key={z.kluc}
                type="button"
                onClick={() => !zap && prejdi({ zobrazenie: z.kluc })}
                aria-pressed={zap}
                className={cx('flex h-11 items-center rounded-xl px-3.5 text-sm font-medium', zap ? 'bg-ink text-bg' : cx('text-ink-2', pevnyModul ? 'hover:bg-card' : 'hover:bg-card-2'))}
              >
                {z.nazov}
                {/* na sivej dráhe (vložený cenník) bez stlmenia – kontrast AA */}
                <span className={cx('ml-1.5 text-xs font-semibold num', !pevnyModul && 'opacity-80')}>{pocty.zobrazenie[z.kluc]}</span>
              </button>
            )
          })}
        </div>
        <label className="relative block w-full md:w-auto md:min-w-0 md:flex-1 xl:ml-auto xl:w-80 xl:flex-none">
          <span className="sr-only">Hľadať v cenníku (názov, kód, výrobca)</span>
          <Icon name="hladat" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={dopyt}
            onChange={(e) => setDopyt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPoslany(dopyt)
                prejdi({ hladat: dopyt }, true)
              }
            }}
            placeholder="Hľadať názov, kód, výrobcu"
            className={cx('h-11 w-full rounded-2xl pl-11 pr-3 text-sm', pevnyModul ? 'bg-card-2' : 'bg-card elev-card')}
          />
        </label>
      </div>
      <div className={cx('mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:flex xl:flex-wrap xl:items-end', pevnyModul && 'max-md:px-2')}>
        {!pevnyModul && (
          <div className="col-span-2 min-w-0 md:col-span-1 xl:w-72">
            <label htmlFor={`${id}-modul`} className="block pb-1 text-xs text-ink-2">
              Konfigurátor
            </label>
            <select id={`${id}-modul`} value={stav.modul ?? ''} onChange={(e) => prejdi({ modul: e.currentTarget.value || null })} className={VYBER}>
              <option value="">Všetky konfigurátory ({pocty.spoluModuly})</option>
              {MODULY.map((m) => (
                <option key={m.kod} value={m.kod}>
                  {cisloNaDveMiesta(m.cislo)} {m.nazov} ({pocty.moduly[m.kod] ?? 0})
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="min-w-0 xl:w-60">
          <label htmlFor={`${id}-sekcia-vyber`} className="block pb-1 text-xs text-ink-2">
            Sekcia
          </label>
          <select
            id={`${id}-sekcia-vyber`}
            value={stav.sekcia === null ? '\u0000' : stav.sekcia}
            disabled={stav.modul === null}
            aria-describedby={stav.modul === null ? `${id}-sekcia` : undefined}
            onChange={(e) => prejdi({ sekcia: e.currentTarget.value === '\u0000' ? null : e.currentTarget.value })}
            className={cx(triedaVyberu, 'disabled:opacity-60')}
          >
            <option value={'\u0000'}>{stav.modul === null ? 'Najprv vyberte konfigurátor' : `Všetky sekcie (${pocty.spoluSekcie})`}</option>
            {sekcie.map((s) => (
              <option key={`${s.hodnota}\u0001`} value={s.hodnota}>
                {s.nazov}
                {s.mimoSablony ? ' (mimo šablóny)' : ''} ({s.pocet})
              </option>
            ))}
          </select>
          {stav.modul === null && (
            <span id={`${id}-sekcia`} className="sr-only">
              Sekcie sa dajú filtrovať po výbere konfigurátora.
            </span>
          )}
        </div>
        <div className="min-w-0 xl:w-60">
          <label htmlFor={`${id}-dodavatel`} className="block pb-1 text-xs text-ink-2">
            Dodávateľ
          </label>
          <select id={`${id}-dodavatel`} value={stav.dodavatel ?? ''} onChange={(e) => prejdi({ dodavatel: e.currentTarget.value || null })} className={triedaVyberu}>
            <option value="">Všetci dodávatelia ({pocty.spoluDodavatelia})</option>
            <option value="bez">Bez dodávateľa ({pocty.dodavatelia.bez ?? 0})</option>
            {dodavatelia.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nazov} ({pocty.dodavatelia[d.id] ?? 0})
              </option>
            ))}
          </select>
        </div>
        {(filtrovane || stav.sekcia !== null) && (
          <Button
            variant="ghost"
            size="tight"
            className="col-span-2 justify-self-start md:col-span-1"
            onClick={() => {
              setDopyt('')
              setPoslany('')
              prejdi({ modul: null, sekcia: null, dodavatel: null, hladat: '' })
            }}
          >
            Zrušiť filtre
          </Button>
        )}
      </div>

      <section
        aria-labelledby={`${id}-zoznam`}
        aria-busy={nacitava || undefined}
        data-pcard={pevnyModul ? undefined : true}
        data-rz="zoznam-cennika"
        className={cx('mt-4 transition-opacity', !pevnyModul && 'rounded-3xl bg-card p-3 elev-card md:p-5', nacitava && 'opacity-60')}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-2 pb-1">
          <h2 id={`${id}-zoznam`} tabIndex={-1} className="font-display text-lg font-bold tracking-tight focus-visible:outline-none">
            Položky cenníka
          </h2>
          <p className="text-sm text-ink-2 num" role="status" data-rz="rozsah-cennika">
            {nacitava ? 'Načítava sa…' : textRozsahu(strana)}
          </p>
        </div>
        {strana.polozky.length === 0 ? (
          <div role="status" className="px-2 py-8" data-rz="prazdny-cennik">
            <p className="font-display text-lg font-bold tracking-tight">{prazdne.nadpis}</p>
            <p className="mt-1 max-w-xl text-sm text-ink-2">{prazdne.text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {upravy && !stav.hladat && stav.zobrazenie === 'aktivne' && (
                <>
                  <Button size="md" onClick={() => otvorPanel('nova', null, 'nazov')}>
                    <Icon name="plus" />
                    Pridať položku
                  </Button>
                  <Button variant="secondary" size="md" onClick={() => setPomocny('import')}>
                    Import z Excelu
                  </Button>
                </>
              )}
              {(filtrovane || stav.sekcia !== null || stav.zobrazenie !== 'aktivne') && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setDopyt('')
                    setPoslany('')
                    prejdi({ modul: null, sekcia: null, dodavatel: null, hladat: '', zobrazenie: 'aktivne' })
                  }}
                >
                  Zrušiť filtre
                </Button>
              )}
            </div>
          </div>
        ) : (
          <ZoznamCennika
            polozky={strana.polozky}
            poctySkupin={pocty.skupiny}
            upravy={upravy}
            vybrane={new Set(vybrane.keys())}
            onVyber={vyber}
            onVyberVsetky={vyberVsetky}
            onOtvor={(p, ciel) => otvorPanel(p.id, p, ciel)}
          />
        )}
        {strana.pocetStran > 1 && <Strankovanie strana={strana.strana} pocetStran={strana.pocetStran} href={(s) => url({ ...stav, polozka: null, strana: s })} onStrana={(s) => prejdi({ strana: s })} />}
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
      {pomocny === 'import' && (
        <Panel
          nadpisId={`${id}-import`}
          rz="panel-importu"
          onZavri={() => setPomocny(null)}
          hlavicka={
            <>
              <p className="text-xs font-medium text-ink-2">Cenník</p>
              <h2 id={`${id}-import`} tabIndex={-1} data-autofocus="" className="mt-0.5 font-display text-xl font-bold tracking-tight focus-visible:outline-none">
                Import z Excelu alebo CSV
              </h2>
            </>
          }
        >
          <ImportCennika />
        </Panel>
      )}
    </div>
  )
}

/** Oznam po hromadnej akcii: lepkavý pás dole (ako pás výberu), s voliteľnou akciou (Vrátiť) a zatvorením. */
function Oznam({ hlasenie, onZavri }: { hlasenie: Hlasenie; onZavri: () => void }) {
  return (
    <div role="status" className="sticky bottom-3 z-10 mt-4" data-rz="oznam-cennika">
      <p
        className={cx(
          'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl px-4 py-2 text-sm font-medium elev-pop',
          hlasenie.druh === 'chyba' ? 'bg-error-soft text-error' : 'bg-card',
        )}
      >
        <span className="min-w-0 flex-1 py-2">{hlasenie.text}</span>
        {hlasenie.akcia && (
          <Button variant="link" size="tight" onClick={hlasenie.akcia.onClick}>
            {hlasenie.akcia.text}
          </Button>
        )}
        <button type="button" onClick={onZavri} aria-label="Zavrieť oznam" className="-mr-2 grid size-11 place-items-center rounded-xl text-ink-2 hover:bg-card-2">
          <Icon name="zavriet" size={16} />
        </button>
      </p>
    </div>
  )
}

/** Stránkovanie: odkazy (dajú sa otvoriť aj na novej karte), prechod v rámci obrazovky bez opätovného načítania. */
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
      className={cx('flex h-11 min-w-11 items-center justify-center rounded-xl px-3 text-sm font-medium num', zapnuta ? 'bg-ink text-bg' : 'text-ink-2 hover:bg-card-2')}
    >
      {obsah}
    </Link>
  )
  return (
    <nav aria-label="Strany cenníka" className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line px-2 pt-3" data-rz="strankovanie">
      <ul className="flex flex-wrap items-center gap-1">
        {strana > 1 && <li>{odkaz(strana - 1, 'Predchádzajúca')}</li>}
        {cisla.map((c, i) =>
          c === null ? (
            <li key={`m${i}`} aria-hidden="true" className="px-1 text-ink-3">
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
