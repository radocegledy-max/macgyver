'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { Chip } from '@/components/ui/Chip'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { fcislo, mjL, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { udajePolozky } from '@/lib/konfigurator/udaje'
import { TRASY } from '@/lib/moduly'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { archivujPolozkyCennika, detailPolozkyCennika, duplikujPolozkuCennika, upravPolozkuCennika, zalozPolozkuCennika, zmazPolozkuCennika } from '@/lib/sprava/akcie'
import type { DetailPolozkyCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { HistoriaCien, NovaCena, PoliaCeny, SuhrnCeny } from './CenaPolozky'
import {
  chybyCeny,
  chybyNovejPolozky,
  chybyZmien,
  formularZPolozky,
  maCenu,
  poleHlaskyServera,
  prazdnaCena,
  prazdnyFormular,
  vstupNovejPolozky,
  zmenyFormulara,
  type ChybyFormulara,
  type FormularCeny,
  type FormularPolozky,
} from './formular'
import { FormularUdajov } from './FormularUdajov'
import { prirazkaModulu, rabatDodavatela, type KontextCennika } from './kontext'
import { ObrazokPolozky } from './ObrazokPolozky'
import { Panel } from './Panel'
import { NADPIS_BLOKU } from './polia'
import { cisloModulu, nazovModulu, nazovSekcie, skupinaModulu, textPouzitia, textPouzitiaVZostavach } from './stav'

/** Čo je v paneli: položka (s cieľom focusu) alebo nová položka. */
export type CielPanela = { druh: 'polozka'; id: string; fokus?: 'cena' | 'nazov' } | { druh: 'nova' }

export type PanelPolozkyProps = {
  ciel: CielPanela
  /** položka zo zoznamu – ukáže sa hneď, kým sa načíta detail s históriou */
  zoZoznamu: PolozkaCennika | null
  /** detail zo servera (stránka otvorená odkazom s ?polozka=) */
  pociatocnyDetail: DetailPolozkyCennika | null
  /** Admin: úpravy, ceny, akcie */
  upravy: boolean
  kontext: KontextCennika
  /** konfigurátor a sekcia novej položky (zvolený filter) */
  predvolene: { modul: string | null; sekcia: string | null }
  onZavri: () => void
  /** vznikla položka (nová, kópia) – obrazovka ju ukáže v paneli a nahradí adresu */
  onNova: (p: DetailPolozkyCennika, fokus?: 'nazov') => void
}

/**
 * Hláška servera pri poli formulára (pole z odpovede, staršia odpoveď bez neho podľa textu), inak nad formulárom.
 */
function chybaServera(v: { sprava: string; pole?: string }): { chyby: ChybyFormulara; hlasenie: Hlasenie | null } {
  const pole = v.pole ?? poleHlaskyServera(v.sprava)
  return pole ? { chyby: { [pole]: v.sprava }, hlasenie: null } : { chyby: {}, hlasenie: { druh: 'chyba', text: v.sprava } }
}

/**
 * Panel položky cenníka (Koncept 2 §4): hore cena (súhrn, „Nová cena“ a história cien), pod tým použitie v zákazkách,
 * údaje položky a akcie (duplikovať, archivovať / obnoviť). Rozpočtár vidí všetko vrátane nákupu, bez polí a akcií.
 * Nová položka: údaje a voliteľná prvá cena v jednom formulári.
 */
export function PanelPolozky(props: PanelPolozkyProps) {
  const { ciel, onZavri } = props
  const nadpisId = useId()
  if (ciel.druh === 'nova') {
    return (
      <Panel
        nadpisId={nadpisId}
        rz="panel-polozky"
        onZavri={onZavri}
        hlavicka={
          <>
            <p className="text-xs font-medium text-ink-2">Cenník</p>
            <h2 id={nadpisId} className="mt-0.5 font-display text-xl font-bold tracking-tight">
              Nová položka
            </h2>
          </>
        }
      >
        <NovaPolozka {...props} />
      </Panel>
    )
  }
  return <DetailPanela key={ciel.id} {...props} ciel={ciel} nadpisId={nadpisId} />
}

function DetailPanela({
  ciel,
  zoZoznamu,
  pociatocnyDetail,
  upravy,
  kontext,
  onZavri,
  onNova,
  nadpisId,
}: PanelPolozkyProps & { ciel: Extract<CielPanela, { druh: 'polozka' }>; nadpisId: string }) {
  const [detail, setDetail] = useState<DetailPolozkyCennika | null>(pociatocnyDetail?.id === ciel.id ? pociatocnyDetail : null)
  const [chybaNacitania, setChybaNacitania] = useState<string | null>(null)
  const [hlasenieUdajov, setHlasenieUdajov] = useState<Hlasenie | null>(null)
  const [hlasenieAkcii, setHlasenieAkcii] = useState<Hlasenie | null>(null)
  const [mazanie, setMazanie] = useState(false)
  const zmazat = useRef<HTMLButtonElement>(null)
  const router = useRouter()
  const p: PolozkaCennika | null = detail ?? (zoZoznamu?.id === ciel.id ? zoZoznamu : null)

  const nacitaj = useCallback(async () => {
    setChybaNacitania(null)
    const v = await detailPolozkyCennika(ciel.id)
    if (v.ok) setDetail(v.polozka)
    else setChybaNacitania(v.sprava)
    return v.ok
  }, [ciel.id])

  useEffect(() => {
    if (pociatocnyDetail?.id === ciel.id) return
    // detail s históriou a zákazkami sa načíta po otvorení (zoznam ho nemá)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- načítanie údajov po otvorení panela
    void nacitaj()
  }, [ciel.id, nacitaj, pociatocnyDetail?.id])

  const duplikuj = async () => {
    if (!p) return
    setHlasenieAkcii({ druh: 'pracuje', text: 'Zakladá sa kópia…' })
    const v = await duplikujPolozkuCennika(p.id)
    if (!v.ok) return setHlasenieAkcii({ druh: 'chyba', text: v.sprava })
    setHlasenieAkcii(null)
    onNova(v.polozka, 'nazov')
  }

  /** Zmazanie nepoužitej položky (aj s históriou cien) – po potvrdení; použitú server odmietne (archivovať). */
  const zmaz = async () => {
    if (!p) return
    setMazanie(false)
    setHlasenieAkcii({ druh: 'pracuje', text: 'Maže sa…' })
    const v = await zmazPolozkuCennika(p.id, p.verziaRiadku)
    if (!v.ok) return setHlasenieAkcii({ druh: 'chyba', text: v.sprava })
    onZavri()
    router.refresh()
  }

  const archivuj = async () => {
    if (!p) return
    const archivovat = p.aktivna
    setHlasenieAkcii({ druh: 'pracuje', text: archivovat ? 'Archivuje sa…' : 'Obnovuje sa…' })
    const v = await archivujPolozkyCennika([p.id], archivovat)
    if (!v.ok) return setHlasenieAkcii({ druh: 'chyba', text: v.sprava })
    await nacitaj()
    setHlasenieAkcii({
      druh: 'ok',
      text: archivovat ? 'Položka je archivovaná – konfigurátor ju už neponúkne. Zákazky, ktoré ju majú, sa nemenia.' : 'Položka je obnovená – konfigurátor ju znova ponúka.',
    })
  }

  return (
    <Panel
      nadpisId={nadpisId}
      rz="panel-polozky"
      onZavri={onZavri}
      hlavicka={
        <div data-g={skupinaModulu(p?.modulKod ?? null)}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-ink-2">
            <span aria-hidden="true" className="grid h-6 min-w-6 place-items-center rounded-md bg-(--g-ink) px-1 text-[11px] font-bold text-card num">
              {cisloModulu(p?.modulKod ?? null)}
            </span>
            <span>
              {nazovModulu(p?.modulKod ?? null)} · {nazovSekcie(p?.sekcia ?? '')}
            </span>
          </p>
          <h2 id={nadpisId} tabIndex={-1} data-autofocus={ciel.fokus ? undefined : ''} className="mt-1 font-display text-xl font-bold leading-7 tracking-tight focus-visible:outline-none">
            {p?.nazov ?? 'Položka cenníka'}
          </h2>
          {p && (!p.aktivna || p.rezim === 'bezCeny') && (
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {!p.aktivna && <Chip tone="neutral">archivovaná – konfigurátor ju neponúka</Chip>}
            </p>
          )}
        </div>
      }
    >
      {p === null ? (
        chybaNacitania ? (
          <RiadokStavu hlasenie={{ druh: 'chyba', text: chybaNacitania, akcia: { text: 'Skúsiť znova', onClick: () => void nacitaj() } }} />
        ) : (
          <p role="status" className="text-sm text-ink-3">
            Načítava sa položka…
          </p>
        )
      ) : (
        <>
          <ObrazokPolozky p={p} upravy={upravy} onZmena={setDetail} onNacitaj={nacitaj} />
          <section aria-labelledby={`${nadpisId}-c`}>
            <h3 id={`${nadpisId}-c`} className="sr-only">
              Platná cena
            </h3>
            <SuhrnCeny p={p} />
            {upravy && (
              <NovaCena
                key={p.id}
                p={p}
                dnes={kontext.dnes}
                fokus={ciel.fokus === 'cena'}
                onUlozena={setDetail}
                rabatDodavatela={rabatDodavatela(kontext, p.dodavatel?.id)}
              />
            )}
          </section>
          <HistoriaCien p={p} ceny={detail?.ceny ?? null} dnes={kontext.dnes} />
          {chybaNacitania && <RiadokStavu hlasenie={{ druh: 'chyba', text: chybaNacitania, akcia: { text: 'Skúsiť znova', onClick: () => void nacitaj() } }} />}
          <Pouzitie p={p} detail={detail} />
          {upravy ? (
            <UpravaUdajov
              // formulár sa nanovo naplní, keď sa zmenia jeho údaje (uloženie, načítanie), nie pri každej verzii riadku –
              // nahratie obrázka (nová verzia) rozpísané zmeny údajov nezahodí
              key={`${p.id}:${JSON.stringify(formularZPolozky(p))}`}
              p={p}
              kontext={kontext}
              fokusNazov={ciel.fokus === 'nazov'}
              hlasenie={hlasenieUdajov}
              onHlasenie={setHlasenieUdajov}
              onUlozena={(x) => {
                setDetail(x)
                setHlasenieUdajov({ druh: 'ok', text: 'Údaje položky sú uložené.' })
              }}
              onNacitaj={async () => {
                if (await nacitaj()) setHlasenieUdajov({ druh: 'ok', text: 'Načítali sa aktuálne údaje – vaše zmeny skontrolujte a uložte znova.' })
              }}
            />
          ) : (
            <UdajeNaCitanie p={p} />
          )}
          {upravy && (
            <section aria-labelledby={`${nadpisId}-a`} className="mt-6 border-t border-line pt-4" data-rz="akcie-polozky">
              <h3 id={`${nadpisId}-a`} className={NADPIS_BLOKU}>
                Akcie
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void duplikuj()} disabled={hlasenieAkcii?.druh === 'pracuje'}>
                  Duplikovať
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void archivuj()} disabled={hlasenieAkcii?.druh === 'pracuje'}>
                  {p.aktivna ? 'Archivovať' : 'Obnoviť'}
                </Button>
                {p.pouzitaVZakazkach === 0 && p.pouzitaVZostavach === 0 && !mazanie && (
                  <Button ref={zmazat} variant="plain" size="sm" onClick={() => setMazanie(true)} disabled={hlasenieAkcii?.druh === 'pracuje'}>
                    Zmazať
                  </Button>
                )}
              </div>
              {mazanie && (
                // Nechať aj Esc zavrú iba potvrdenie (nie panel) a vrátia focus na „Zmazať“
                <Potvrdenie
                  otazka={`Zmazať položku „${p.nazov}“ natrvalo aj s históriou cien?`}
                  popis="Nepoužíva ju žiadna zákazka ani zostava. Ak ju chcete iba skryť, archivujte ju."
                  onZrus={() => setMazanie(false)}
                  navrat={() => zmazat.current}
                  className="mt-3"
                >
                  <Button size="sm" autoFocus onClick={() => void zmaz()}>
                    Zmazať natrvalo
                  </Button>
                  <Button variant="plain" size="sm" onClick={() => setMazanie(false)}>
                    Nechať
                  </Button>
                </Potvrdenie>
              )}
              <p className="mt-2 text-xs text-ink-2">
                Kópia dostane „(kópia)“ v názve, bez kódu a s dnešnou cenou. Archivovaná položka ostane v histórii aj v zákazkách, len sa už neponúka.
                {p.pouzitaVZakazkach === 0 && p.pouzitaVZostavach === 0
                  ? ' Položku, ktorú nemá žiadna zákazka ani zostava, môžete aj zmazať.'
                  : p.pouzitaVZostavach > 0
                    ? ' Položka zo zostavy sa nedá zmazať – archivovanú zostava pri použití vynechá.'
                    : ''}
              </p>
              <RiadokStavu hlasenie={hlasenieAkcii} />
            </section>
          )}
          <p className="mt-6 text-xs text-ink-3">
            Naposledy zmenené {formatujCas(p.zmenene.kedy)}
            {p.zmenene.kto ? ` · ${p.zmenene.kto}` : ''}
          </p>
        </>
      )}
    </Panel>
  )
}

/** „Použitá v N zákazkách“ so zoznamom zákaziek (odkaz na detail zákazky). */
function Pouzitie({ p, detail }: { p: PolozkaCennika; detail: DetailPolozkyCennika | null }) {
  const id = useId()
  const pocet = detail ? Math.max(detail.pouzitaVZakazkach, detail.zakazky.length) : p.pouzitaVZakazkach
  return (
    <section aria-labelledby={`${id}-p`} className="mt-6" data-rz="pouzitie-polozky">
      <h3 id={`${id}-p`} className={NADPIS_BLOKU}>
        {textPouzitia(pocet)}
      </h3>
      {detail && detail.zakazky.length > 0 && (
        <ul className="mt-1 flex flex-col">
          {detail.zakazky.map((z) => (
            <li key={z.id}>
              <Link href={TRASY.zakazka(z.id)} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm hover:bg-card-2">
                <span className="min-w-0 flex-1 truncate font-medium underline-offset-2 hover:underline">{z.nazov}</span>
                {z.archivovana && <Chip tone="neutral">archív</Chip>}
                <span className="shrink-0 text-xs text-ink-2 num">verzia {z.poslednaVerzia}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pocet > 0 && <p className="mt-1 text-xs text-ink-2">Zmena cenníka zákazky nezmení – ceny v nich ostávajú, kým ich rozpočtár neaktualizuje.</p>}
      {(detail ? detail.zostavy.length : p.pouzitaVZostavach) > 0 && (
        <div data-rz="zostavy-polozky" className="mt-3">
          <h4 className="text-xs font-semibold text-ink-2">{textPouzitiaVZostavach(detail ? detail.zostavy.length : p.pouzitaVZostavach)}</h4>
          {detail && (
            <ul className="mt-1 flex flex-col">
              {detail.zostavy.map((z) => (
                <li key={z.id}>
                  <Link href={`${trasaKonfiguratora(z.modulKod)}#zostavy`} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm hover:bg-card-2">
                    <span className="min-w-0 flex-1 truncate font-medium underline-offset-2 hover:underline">{z.nazov}</span>
                    <span className="shrink-0 text-xs text-ink-2">{nazovModulu(z.modulKod)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

type UpravaUdajovProps = {
  p: PolozkaCennika
  kontext: KontextCennika
  fokusNazov: boolean
  hlasenie: Hlasenie | null
  onHlasenie: (h: Hlasenie | null) => void
  onUlozena: (p: DetailPolozkyCennika) => void
  onNacitaj: () => Promise<void>
}

/** Údaje položky (Admin): odošlú sa iba zmenené polia s verziou riadku; súbežná zmena ukáže kto a kedy. */
function UpravaUdajov({ p, kontext, fokusNazov, hlasenie, onHlasenie, onUlozena, onNacitaj }: UpravaUdajovProps) {
  const id = useId()
  const povodny = useMemo(() => formularZPolozky(p), [p])
  const [f, setF] = useState<FormularPolozky>(povodny)
  const [chyby, setChyby] = useState<ChybyFormulara>({})
  const zmeny = zmenyFormulara(povodny, f)
  const zmenene = Object.keys(zmeny).length > 0
  const pracuje = hlasenie?.druh === 'pracuje'

  const uloz = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formular = e.currentTarget
    if (!zmenene) return onHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const ch = chybyZmien(zmeny)
    if (Object.keys(ch).length > 0) {
      setChyby(ch)
      onHlasenie(null)
      requestAnimationFrame(() => formular.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    onHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravPolozkuCennika(p.id, zmeny, p.verziaRiadku)
    if (v.ok) return onUlozena(v.polozka)
    if (v.dovod === 'konflikt' && v.konflikt !== 'duplicita') {
      return onHlasenie({ druh: 'chyba', text: v.sprava, akcia: { text: 'Načítať aktuálne údaje', onClick: () => void onNacitaj() } })
    }
    const ch2 = chybaServera(v)
    setChyby(ch2.chyby)
    onHlasenie(ch2.hlasenie)
  }

  return (
    <form noValidate onSubmit={uloz} aria-labelledby={`${id}-u`} className="mt-6 border-t border-line pt-4" data-rz="udaje-polozky">
      <h3 id={`${id}-u`} className={NADPIS_BLOKU}>
        Údaje položky
      </h3>
      <div className="mt-3">
        <FormularUdajov
          f={f}
          onZmena={(x) => {
            setF(x)
            setChyby({})
          }}
          chyby={chyby}
          kontext={kontext}
          fokusNazov={fokusNazov}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="submit" size="md" disabled={pracuje || !zmenene}>
          Uložiť zmeny
        </Button>
        {zmenene && (
          <Button
            variant="plain"
            size="md"
            onClick={() => {
              setF(povodny)
              setChyby({})
              onHlasenie(null)
            }}
          >
            Vrátiť
          </Button>
        )}
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}

/** Údaje položky na čítanie (Rozpočtár). */
function UdajeNaCitanie({ p }: { p: PolozkaCennika }) {
  const id = useId()
  const riadky: [string, string][] = [
    ['Konfigurátor', nazovModulu(p.modulKod)],
    ['Sekcia', nazovSekcie(p.sekcia)],
    ['MJ', mjL(p.mj)],
    ['Dodávateľ', p.dodavatel?.nazov ?? '—'],
    ...udajePolozky(p.modulKod ?? '', p.udaje).map((u): [string, string] => [u.popis, u.hodnota]),
    ['Kód v cenníku', p.kod ?? '—'],
    ['Predvolené množstvo', p.predvoleneMnozstvo === null ? '1' : fcislo(p.predvoleneMnozstvo, 0, 3)],
    ['Väzba na výmeru', p.predvolenaVazba ?? '—'],
    ['Interná poznámka', p.poznamka.trim() || '—'],
  ]
  return (
    <section aria-labelledby={`${id}-u`} className="mt-6 border-t border-line pt-4" data-rz="udaje-polozky">
      <h3 id={`${id}-u`} className={NADPIS_BLOKU}>
        Údaje položky
      </h3>
      <dl className="mt-2 grid gap-x-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {riadky.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="pt-2 text-xs text-ink-2 sm:border-b sm:border-line sm:py-2">{k}</dt>
            <dd className="whitespace-pre-line border-b border-line pb-2 text-sm sm:py-2">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-ink-2">Cenník upravuje administrátor.</p>
    </section>
  )
}

/** Nová položka: údaje a voliteľná prvá cena v jednom formulári (Admin). */
function NovaPolozka({ kontext, predvolene, onNova }: PanelPolozkyProps) {
  const id = useId()
  const [f, setF] = useState<FormularPolozky>(() => prazdnyFormular(predvolene.modul, predvolene.sekcia))
  const [cena, setCena] = useState<FormularCeny>(() => prazdnaCena(kontext.dnes))
  const [chyby, setChyby] = useState<ChybyFormulara>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const zaloz = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const formular = e.currentTarget
    const ch: ChybyFormulara = { ...chybyNovejPolozky(f, cena) }
    if (maCenu(cena)) for (const [k, v] of Object.entries(chybyCeny(cena))) ch[`cena.${k}`] ??= v
    for (const k of Object.keys(ch)) if (k.startsWith('cena.') && !maCenu(cena)) delete ch[k]
    if (Object.keys(ch).length > 0) {
      setChyby(ch)
      requestAnimationFrame(() => formular.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setHlasenie({ druh: 'pracuje', text: 'Zakladá sa položka…' })
    const v = await zalozPolozkuCennika(vstupNovejPolozky(f, cena))
    if (!v.ok) {
      const x = chybaServera(v)
      setChyby(x.chyby)
      return setHlasenie(x.hlasenie)
    }
    setHlasenie(null)
    onNova(v.polozka)
  }

  const chybyCenyPola: ChybyFormulara = Object.fromEntries(Object.entries(chyby).filter(([k]) => k.startsWith('cena.')).map(([k, v]) => [k.slice(5), v]))
  const prirazka = f.modulKod ? prirazkaModulu(kontext, f.modulKod) : null

  return (
    <form noValidate onSubmit={zaloz} aria-labelledby={`${id}-n`} data-rz="nova-polozka">
      <h3 id={`${id}-n`} className="sr-only">
        Údaje novej položky
      </h3>
      <FormularUdajov
        f={f}
        onZmena={(x) => {
          // iný dodávateľ: rabat ceny sa predvyplní jeho predvoleným rabatom, ak ho používateľ ešte neprepísal
          if (x.dodavatelId !== f.dodavatelId) {
            const stary = rabatDodavatela(kontext, f.dodavatelId)
            const novy = rabatDodavatela(kontext, x.dodavatelId)
            setCena((c) => (c.rabat === '' || c.rabat === (stary ? prirazkaVPoli(stary.rabat) : '') ? { ...c, rabat: novy ? prirazkaVPoli(novy.rabat) : '' } : c))
          }
          setF(x)
          setChyby({})
        }}
        chyby={chyby}
        kontext={kontext}
        fokusNazov
      />
      <fieldset className="mt-6 border-t border-line pt-4">
        <legend className={`${NADPIS_BLOKU} float-left w-full`}>Cena (nepovinné)</legend>
        <p className="clear-both pt-1 text-xs text-ink-2">Bez ceny ju konfigurátor ponúkne označenú „bez ceny“. Cenu viete doplniť aj neskôr.</p>
        <PoliaCeny
          f={cena}
          zmen={(z) => {
            setCena((c) => ({ ...c, ...z }))
            setChyby({})
          }}
          chyby={chybyCenyPola}
          mj={f.mj}
          prirazka={prirazka}
          rabatDodavatela={rabatDodavatela(kontext, f.dodavatelId)}
        />
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" size="md" disabled={pracuje}>
          Pridať do cenníka
        </Button>
        <p className="min-w-0 flex-1 basis-48 text-xs text-ink-2">Obrázok položky nahráte po jej pridaní.</p>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}
