'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Dialog } from '@/components/ui/Dialog'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { fcislo, mjL, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { udajePolozky } from '@/lib/konfigurator/udaje'
import { TRASY } from '@/lib/moduly'
import { trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { archivujPolozkyCennika, detailPolozkyCennika, duplikujPolozkuCennika, upravPolozkuCennika, zalozPolozkuCennika, zmazPolozkuCennika } from '@/lib/sprava/akcie'
import { kartaPolozky } from '@/lib/sprava/akcie-definicie'
import type { DetailPolozkyCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { HistoriaCien, NovaCena, PoliaCeny, PrirazkaPolozky, SuhrnCeny } from './CenaPolozky'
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
import { cennikAkoNakupModulu, prirazkaModulu, rabatDodavatela, type KontextCennika } from './kontext'
import { ObrazokPolozky } from './ObrazokPolozky'
import { BLOK_PANELA, NADPIS_BLOKU } from './polia'
import { cisloModulu, nazovModulu, nazovSekcie, textCienVZakazkach, textPouzitia, textPouzitiaVZostavach } from './stav'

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
 * Panel položky cenníka (Koncept 3 §4.7) – `Dialog` vo vzhľade panelu sprava: hore cena (súhrn, „Zmeniť cenu“
 * a história cien za jedným klikom), obrázok, údaje položky, použitie v zákazkách a zostavách a akcie (duplikovať,
 * archivovať / obnoviť, zmazať). Rozpočtár vidí všetko vrátane nákupu, bez polí a akcií. Nová položka: údaje
 * a voliteľná prvá cena v jednom formulári.
 */
export function PanelPolozky(props: PanelPolozkyProps) {
  const { ciel, onZavri } = props
  if (ciel.druh === 'nova') {
    return (
      <Dialog otvoreny vzhlad="panel" nadpis="Nová položka" popis="Údaje položky a voliteľne jej prvá cena." onZavri={onZavri} rz="panel-polozky">
        <NovaPolozka {...props} />
      </Dialog>
    )
  }
  return <DetailPanela key={ciel.id} {...props} ciel={ciel} />
}

function DetailPanela({
  ciel,
  zoZoznamu,
  pociatocnyDetail,
  upravy,
  kontext,
  onZavri,
  onNova,
}: PanelPolozkyProps & { ciel: Extract<CielPanela, { druh: 'polozka' }> }) {
  const nadpisId = useId()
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
    <Dialog
      otvoreny
      vzhlad="panel"
      rz="panel-polozky"
      onZavri={onZavri}
      nadpis={p?.nazov ?? 'Položka cenníka'}
      popis={
        <>
          <span className="num">{cisloModulu(p?.modulKod ?? null)}</span> {nazovModulu(p?.modulKod ?? null)} · {nazovSekcie(p?.sekcia ?? '')}
        </>
      }
    >
      {p === null ? (
        chybaNacitania ? (
          <RiadokStavu hlasenie={{ druh: 'chyba', text: chybaNacitania, akcia: { text: 'Skúsiť znova', onClick: () => void nacitaj() } }} />
        ) : (
          <p role="status" className="text-[13px] font-medium text-ink-2">
            Načítava sa položka…
          </p>
        )
      ) : (
        <>
          {!p.aktivna && (
            <p className="mb-4">
              <Chip tone="neutral">archivovaná – konfigurátor ju neponúka</Chip>
            </p>
          )}
          <section aria-labelledby={`${nadpisId}-c`}>
            <h3 id={`${nadpisId}-c`} className={NADPIS_BLOKU}>
              Cena
            </h3>
            <SuhrnCeny p={p} className="mt-2.5" />
            {/* vlastná prirážka položky – iba konfigurátor s predajom z cenníka (pole `vlastnaPrirazka` je) */}
            {upravy && p.vlastnaPrirazka !== undefined && <PrirazkaPolozky key={p.id} p={p} onUlozena={setDetail} />}
            {upravy && (
              <Rozbalenie
                nazov={p.rezim === 'bezCeny' ? 'Doplniť cenu' : 'Zmeniť cenu'}
                predvolene={ciel.fokus === 'cena' || p.rezim === 'bezCeny'}
                className="mt-2"
                rz="zmenit-cenu"
              >
                <NovaCena
                  key={p.id}
                  p={p}
                  dnes={kontext.dnes}
                  fokus={ciel.fokus === 'cena'}
                  onUlozena={setDetail}
                  rabatDodavatela={rabatDodavatela(kontext, p.dodavatel?.id)}
                  dph={kontext.dph ?? null}
                />
              </Rozbalenie>
            )}
            <Rozbalenie
              // počet v zátvorke ako „Posledné zmeny (3)“ a „Archivované zákazky (2)“ – jeden zápis počtu v rozbaleniach
              nazov={detail ? <>História cien <span className="num">({detail.ceny.length})</span></> : 'História cien'}
              className={upravy ? undefined : 'mt-2'} rz="rozbalit-historiu">
              <HistoriaCien p={p} ceny={detail?.ceny ?? null} dnes={kontext.dnes} />
            </Rozbalenie>
          </section>
          {chybaNacitania && <RiadokStavu hlasenie={{ druh: 'chyba', text: chybaNacitania, akcia: { text: 'Skúsiť znova', onClick: () => void nacitaj() } }} />}
          <ObrazokPolozky p={p} upravy={upravy} onZmena={setDetail} onNacitaj={nacitaj} />
          {upravy && p.aktivna && <PonuknutVKonfiguratore key={p.id} id={p.id} />}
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
          <Pouzitie p={p} detail={detail} sDefiniciou={kontext.sDefiniciou ?? []} />
          {upravy && (
            <section aria-labelledby={`${nadpisId}-a`} className={BLOK_PANELA} data-rz="akcie-polozky">
              <h3 id={`${nadpisId}-a`} className={NADPIS_BLOKU}>
                Akcie
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void duplikuj()} disabled={hlasenieAkcii?.druh === 'pracuje'}>
                  Duplikovať
                </Button>
                <Button variant="secondary" onClick={() => void archivuj()} disabled={hlasenieAkcii?.druh === 'pracuje'}>
                  {p.aktivna ? 'Archivovať' : 'Obnoviť'}
                </Button>
                {p.pouzitaVZakazkach === 0 && p.pouzitaVZostavach === 0 && !mazanie && (
                  <Button ref={zmazat} variant="quiet" onClick={() => setMazanie(true)} disabled={hlasenieAkcii?.druh === 'pracuje'}>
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
                  <Button variant="quiet" size="sm" onClick={() => setMazanie(false)}>
                    Nechať
                  </Button>
                </Potvrdenie>
              )}
              <p className="mt-2.5 text-[13px] font-medium text-ink-2">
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
          <p className="mt-6 border-t border-line-2 pt-4 text-[13px] font-medium text-ink-2">
            Naposledy zmenené {formatujCas(p.zmenene.kedy)}
            {p.zmenene.kto ? ` · ${p.zmenene.kto}` : ''}
          </p>
        </>
      )}
    </Dialog>
  )
}

/** Zoznam odkazov v boxe (zákazky a zostavy s položkou): riadky s oddeľovačom `line-2`. */
const ZOZNAM_V_BOXE = 'mt-2 overflow-hidden rounded-card bg-card ramik'
const RIADOK_V_BOXE = 'border-t border-line-2 first:border-t-0'
const ODKAZ_V_BOXE = 'flex min-h-11 items-center gap-2 px-3.5 py-1.5 transition-colors duration-150 hover:bg-pas'
/** Zostava konfigurátora s dlaždicami: ten istý riadok bez odkazu (záložku Zostavy nemá – kolo k21 B5). */
const ZOSTAVA_BEZ_ODKAZU = 'flex min-h-11 items-center gap-2 px-3.5 py-1.5'

/**
 * „Použitá v N zákazkách“ so zoznamom zákaziek (odkaz na detail zákazky) a zostavy s položkou – zostava konfigurátora
 * s dlaždicami (`sDefiniciou`) je bez odkazu, záložku Zostavy nemá (kolo k21 B5).
 */
function Pouzitie({ p, detail, sDefiniciou }: { p: PolozkaCennika; detail: DetailPolozkyCennika | null; sDefiniciou: readonly string[] }) {
  const id = useId()
  const pocet = detail ? Math.max(detail.pouzitaVZakazkach, detail.zakazky.length) : p.pouzitaVZakazkach
  return (
    <section aria-labelledby={`${id}-p`} className={BLOK_PANELA} data-rz="pouzitie-polozky">
      <h3 id={`${id}-p`} className={NADPIS_BLOKU}>
        {textPouzitia(pocet)}
      </h3>
      {detail && detail.zakazky.length > 0 && (
        <ul className={ZOZNAM_V_BOXE}>
          {detail.zakazky.map((z) => (
            <li key={z.id} className={RIADOK_V_BOXE}>
              <Link href={TRASY.zakazka(z.id)} className={ODKAZ_V_BOXE}>
                <span className="min-w-0 flex-1 truncate font-bold underline-offset-2 hover:underline">{z.nazov}</span>
                {z.archivovana && <Chip tone="neutral">archív</Chip>}
                <span className="shrink-0 text-[13px] font-medium text-ink-2 num">verzia {z.poslednaVerzia}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {/* pravda o cenách v zákazkách (kolo k21 B2, B3 – k20 C9 vetu o aktualizácii zmazala, čin pritom existuje) */}
      {pocet > 0 && (
        <p className="mt-2 text-[13px] font-medium text-ink-2" data-rz="ceny-v-zakazkach">
          {textCienVZakazkach(pocet)}
        </p>
      )}
      {(detail ? detail.zostavy.length : p.pouzitaVZostavach) > 0 && (
        <div data-rz="zostavy-polozky" className="mt-4">
          <h4 className="text-[13px] font-bold text-ink-2">{textPouzitiaVZostavach(detail ? detail.zostavy.length : p.pouzitaVZostavach)}</h4>
          {detail && (
            <ul className={ZOZNAM_V_BOXE}>
              {detail.zostavy.map((z) => (
                <li key={z.id} className={RIADOK_V_BOXE}>
                  {sDefiniciou.includes(z.modulKod) ? (
                    <span className={ZOSTAVA_BEZ_ODKAZU}>
                      <span className="min-w-0 flex-1 truncate font-bold">{z.nazov}</span>
                      <span className="shrink-0 text-[13px] font-medium text-ink-2">{nazovModulu(z.modulKod)} · skladá sa dlaždicami</span>
                    </span>
                  ) : (
                    <Link href={`${trasaKonfiguratora(z.modulKod)}?zalozka=zostavy`} className={ODKAZ_V_BOXE}>
                      <span className="min-w-0 flex-1 truncate font-bold underline-offset-2 hover:underline">{z.nazov}</span>
                      <span className="shrink-0 text-[13px] font-medium text-ink-2">{nazovModulu(z.modulKod)}</span>
                    </Link>
                  )}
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
    <form noValidate onSubmit={uloz} aria-labelledby={`${id}-u`} className={BLOK_PANELA} data-rz="udaje-polozky">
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
        <Button type="submit" variant="secondary" disabled={pracuje || !zmenene}>
          Uložiť zmeny
        </Button>
        {zmenene && (
          <Button
            variant="quiet"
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
    <section aria-labelledby={`${id}-u`} className={BLOK_PANELA} data-rz="udaje-polozky">
      <h3 id={`${id}-u`} className={NADPIS_BLOKU}>
        Údaje položky
      </h3>
      <dl className="mt-2.5 grid overflow-hidden rounded-card bg-card px-3.5 ramik sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {riadky.map(([k, v], i) => (
          <div key={k} className="contents">
            <dt className={cx('pt-2.5 text-[13px] font-medium text-ink-2 sm:py-2.5 sm:pr-4', i > 0 && 'border-t border-line-2')}>{k}</dt>
            <dd className={cx('whitespace-pre-line pb-2.5 font-semibold sm:py-2.5', i > 0 && 'sm:border-t sm:border-line-2')}>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] font-medium text-ink-2">Cenník upravuje správca.</p>
    </section>
  )
}

/** Nová položka: údaje a voliteľná prvá cena v jednom formulári (Admin). */
function NovaPolozka({ kontext, predvolene, onNova }: PanelPolozkyProps) {
  const id = useId()
  const [f, setF] = useState<FormularPolozky>(() => prazdnyFormular(predvolene.modul, predvolene.sekcia))
  // „s DPH“ podľa nastavenia „Cenníkové ceny dodávateľov zadávam“ (k25 R1)
  const [cena, setCena] = useState<FormularCeny>(() => prazdnaCena(kontext.dnes, 'inherit', null, kontext.dph?.sDph ?? false))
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
      <fieldset className={BLOK_PANELA}>
        <legend className={`${NADPIS_BLOKU} float-left w-full`}>Cena (nepovinné)</legend>
        <p className="clear-both pt-1 text-[13px] font-medium text-ink-2">Bez ceny ju konfigurátor ponúkne označenú „bez ceny“. Cenu viete doplniť aj neskôr.</p>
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
          dph={kontext.dph ?? null}
          cennikAkoNakup={cennikAkoNakupModulu(kontext, f.modulKod)}
        />
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" disabled={pracuje}>
          Pridať do cenníka
        </Button>
        <p className="min-w-0 flex-1 basis-48 text-[13px] font-medium text-ink-2">Obrázok položky nahráte po jej pridaní.</p>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}

/**
 * Tichý odkaz **„Ponúknuť v konfigurátore“** (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 13, §10.1 bod 3) – iba Admin, iba
 * položka konfigurátora s kartami výrobkov (05 Podlaha): otvorí v Konfigurátoroch formulár novej karty s touto
 * položkou. Položku, ktorú karta už ponúka, iba pomenuje. Bez kariet sa nič neukáže.
 */
function PonuknutVKonfiguratore({ id }: { id: string }) {
  const [karta, setKarta] = useState<{ kod: string; parameter: string; karta: string | null } | null>(null)
  useEffect(() => {
    let zrusene = false
    void kartaPolozky(id).then((v) => {
      if (!zrusene && v.ok) setKarta(v.karta)
    })
    return () => {
      zrusene = true
    }
  }, [id])
  if (!karta) return null
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] font-medium text-ink-2" data-rz="ponuknut-v-konfiguratore">
      {karta.karta ? (
        <>
          V konfigurátore je kartou „{karta.karta}“.
          <Link href={`${trasaKonfiguratora(karta.kod)}?zalozka=dlazdice`} className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-2 hover:underline">
            Otvoriť karty
          </Link>
        </>
      ) : (
        <>
          Konfigurátor ponúka výrobky ako karty ({karta.parameter}).
          <Link href={`${trasaKonfiguratora(karta.kod)}?zalozka=dlazdice&karta=${id}`} className="inline-flex min-h-11 items-center font-bold text-accent underline-offset-2 hover:underline">
            Ponúknuť v konfigurátore
          </Link>
        </>
      )}
    </p>
  )
}
