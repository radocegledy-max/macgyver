'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { chybyPoli } from '@/components/sprava/ciselniky/spolocne'
import { Pole } from '@/components/ui/Pole'
import { BoxTabulky, CastSpravy, FormularSpravy, PataFormulara, TABULKA } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { TichyBlok } from '@/components/ui/TichyBlok'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Volba } from '@/components/ui/Volba'
import type { Cislo } from '@/lib/kalkulacia'
import { pct, plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta } from '@/lib/moduly'
import { obrazovkaSpravy, trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { ulozPravidlaCien, upravDodavatela, upravNastavenieKonfiguratora } from '@/lib/sprava/akcie'
import type { CenyAPrirazky as Data, Dodavatel, NastavenieKonfiguratora, PravidlaCien } from '@/lib/sprava/typy'
import { MAX_MESIACOV_STAREJ_CENY, pravidlaCienSchema, type VstupPravidielCien } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { useStavZoServera } from '../useStavZoServera'
import { marzaVRiadku } from './marza'
import { MarzaPola } from './MarzaPola'
import {
  pocetStarych,
  poliaSpolocnych,
  textRabatov,
  textSpolocnych,
  textStarychCien,
  textUlozeniaSpolocnych,
  textVlastnych,
  vetaZadaniaCien,
  vPoli,
  zmenaZadaniaCien,
  zmenySpolocnych,
  type PoliaSpolocnych,
} from './texty'

const OBRAZOVKA = obrazovkaSpravy('ceny')

/** Odkaz v texte (text na akcentovej ploche `accent-ink`, podčiarknutý). */
const ODKAZ = 'font-bold text-accent-ink underline underline-offset-2'

/** Šírka stĺpca obrazovky: formuláre aj tabuľky tejto stránky majú tú istú šírku (najviac 768 px). */
const STLPEC = 'max-w-3xl'

/**
 * Správa · Ceny a prirážky (Vzhľad B §4.7, iba Admin): jedna stránka v štyroch častiach pod nadpismi 18 px, všetko
 * v boxoch v jednom stĺpci do 768 px – Spoločné prirážky a DPH (formulár v boxe, tri polia vedľa seba, pod nimi od k25
 * „Cenníkové ceny dodávateľov zadávam: bez DPH / s DPH“ a pri prirážkach marža z predaja), Prirážky
 * konfigurátorov (tabuľka v boxe, 18 riadkov, ukladá sa v riadku), Rabaty dodávateľov (tabuľka za jedným klikom,
 * ukladá sa v riadku) a Stará cena (formulár v boxe s počtom dotknutých cien a odkazom do Položiek a cien). Spoločné
 * pravidlá sú v riadku nastavení (verzia riadku spoločná so Správou → AI).
 */
export function CenyAPrirazky({ data }: { data: Data }) {
  const [pravidla, setPravidla] = useStavZoServera(data.pravidla)
  const zmenene = [formatujCas(pravidla.zmenene.kedy), pravidla.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <>
      <HlavickaSpravy obrazovka={OBRAZOVKA} pod={zmenene ? <p className="mt-1.5 text-[13px] font-medium text-ink-2">Spoločné pravidlá naposledy zmenené {zmenene}</p> : null} />
      <div className="mt-6">
        <CastSpolocnych pravidla={pravidla} onPravidla={setPravidla} />
        <CastKonfiguratorov pravidla={pravidla} konfiguratory={data.konfiguratory} />
        <CastRabatov dodavatelia={data.dodavatelia} />
        <CastStarejCeny pravidla={pravidla} onPravidla={setPravidla} datumy={data.datumyCien} bezCeny={data.bezCeny} dnes={data.dnes} />
      </div>
    </>
  )
}

type PropsPravidiel = { pravidla: PravidlaCien; onPravidla: (p: PravidlaCien) => void }

/** Uloženie spoločných pravidiel (iba zmenené polia) s verziou riadku nastavení; chyby pri poliach. */
function useUlozeniePravidiel({ pravidla, onPravidla }: PropsPravidiel) {
  const router = useRouter()
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const uloz = async (zmeny: VstupPravidielCien, text: string): Promise<PravidlaCien | null> => {
    if (hlasenie?.druh === 'pracuje') return null
    if (Object.keys(zmeny).length === 0) {
      setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
      return null
    }
    const v = pravidlaCienSchema.safeParse(zmeny)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
      poOdoslani()
      setHlasenie(null)
      return null
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozPravidlaCien(zmeny, pravidla.verziaRiadku)
    if (!o.ok) {
      setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
      return null
    }
    onPravidla(o.pravidla)
    setHlasenie({ druh: 'ok', text })
    return o.pravidla
  }
  const zrusChybu = (pole: string) => setChyby((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== pole)))
  return { uloz, chyby, zrusChybu, hlasenie, obal }
}

// ---------------------------------------------------------------------------------------------------------------
// Spoločné prirážky a DPH
// ---------------------------------------------------------------------------------------------------------------

function CastSpolocnych(props: PropsPravidiel) {
  const { pravidla } = props
  const id = useId()
  const [polia, setPolia] = useState<PoliaSpolocnych>(() => poliaSpolocnych(pravidla))
  const [sDph, setSDph] = useState(pravidla.zadanieCienSDph)
  const { uloz, chyby, zrusChybu, hlasenie, obal } = useUlozeniePravidiel(props)
  const zmeny = { ...zmenySpolocnych(polia, pravidla), ...zmenaZadaniaCien(sDph, pravidla) }

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const p = await uloz(zmeny, textUlozeniaSpolocnych(zmeny))
    if (p) {
      setPolia(poliaSpolocnych(p))
      setSDph(p.zadanieCienSDph)
    }
  }
  const zmen = (k: keyof PoliaSpolocnych) => (e: { currentTarget: { value: string } }) => {
    const x = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: x }))
    zrusChybu(k)
  }

  return (
    <CastSpravy id="spolocne" nadpis="Spoločné prirážky a DPH" popis="Platia pre nové zákazky. Zákazky, ktoré už sú, sa nemenia.">
      <FormularSpravy aria-label="Spoločné prirážky a DPH" onSubmit={odosli}>
        <div ref={obal} className="grid gap-5 sm:grid-cols-3">
          <Pole
            popis="Predvolená prirážka"
            jednotka="%"
            inputMode="decimal"
            value={polia.predvolenaPrirazka}
            onChange={zmen('predvolenaPrirazka')}
            chyba={chyby.predvolenaPrirazka}
            napoveda={
              <>
                <MarzaPola text={polia.predvolenaPrirazka} />
                Dostane ju každý konfigurátor, ktorý nemá vlastnú.
              </>
            }
          />
          <Pole
            popis="Minimálna prirážka"
            jednotka="%"
            inputMode="decimal"
            placeholder="bez kontroly"
            value={polia.minimalnaPrirazka}
            onChange={zmen('minimalnaPrirazka')}
            chyba={chyby.minimalnaPrirazka}
            napoveda={
              <>
                <MarzaPola text={polia.minimalnaPrirazka} />
                Pod ňou zákazka upozorní „prirážka pod minimom“ – nič sa nemení. Prázdne = bez kontroly.
              </>
            }
          />
          <Pole
            popis="Sadzba DPH"
            jednotka="%"
            inputMode="decimal"
            value={polia.sadzbaDph}
            onChange={zmen('sadzbaDph')}
            chyba={chyby.sadzbaDph}
            napoveda="Prenesenie daňovej povinnosti sa nastavuje v zákazke."
          />
        </div>
        {/* k25 R1: predvolený režim formulára ceny a importu – cenník ostáva bez DPH */}
        <fieldset className="mt-5 border-t border-line-2 pt-4" data-rz="zadanie-cien" aria-describedby={`${id}-dph`}>
          <legend className="float-left w-full text-sm font-bold text-ink">Cenníkové ceny dodávateľov zadávam</legend>
          <div className="clear-both flex flex-wrap gap-2 pt-2.5">
            <Volba name={`${id}-zadanie`} value="bez" checked={!sDph} onVyber={() => setSDph(false)} rz="zadanie-bez-dph">
              bez DPH
            </Volba>
            <Volba name={`${id}-zadanie`} value="s" checked={sDph} onVyber={() => setSDph(true)} rz="zadanie-s-dph">
              s DPH
            </Volba>
          </div>
          <p id={`${id}-dph`} className="mt-2 text-sm font-medium text-ink-2">
            {vetaZadaniaCien(pravidla.sadzbaDph)}
          </p>
        </fieldset>
        <PataFormulara tlacidlo="Uložiť prirážky a DPH" hlasenie={hlasenie} zmenene={Object.keys(zmeny).length > 0} />
      </FormularSpravy>
    </CastSpravy>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Prirážky konfigurátorov
// ---------------------------------------------------------------------------------------------------------------

function CastKonfiguratorov({ pravidla, konfiguratory: pociatocne }: { pravidla: PravidlaCien; konfiguratory: NastavenieKonfiguratora[] }) {
  const [konfiguratory, setKonfiguratory] = useStavZoServera(pociatocne)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  const uloz = async (m: NastavenieKonfiguratora, pole: 'predvolenaPrirazka' | 'minimalnaPrirazka', text: string): Promise<string | null> => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravNastavenieKonfiguratora(m.kod, { [pole]: text }, m.verziaRiadku ?? undefined)
    if (!v.ok) {
      setHlasenie(v.dovod === 'neplatne' ? null : { druh: 'chyba', text: v.sprava })
      return v.sprava
    }
    const novy = v.moduly.find((x) => x.kod === m.kod) as NastavenieKonfiguratora
    setKonfiguratory((zoznam) => zoznam.map((k) => (k.kod === novy.kod ? novy : k)))
    const hodnota = novy[pole]
    const nazovPola = pole === 'predvolenaPrirazka' ? 'prirážka' : 'minimálna prirážka'
    setHlasenie({ druh: 'ok', text: hodnota === null ? `${m.nazov}: ${nazovPola} je spoločná.` : `${m.nazov}: ${nazovPola} ${pct(hodnota)}.` })
    return null
  }

  return (
    <CastSpravy
      id="konfiguratory"
      nadpis="Prirážky konfigurátorov"
      popis={`Prázdne pole = spoločná hodnota (${textSpolocnych(pravidla)}). Uloží sa po odchode z poľa alebo klávesom Enter.`}
    >
      <div data-rz="prirazky-konfiguratorov" className={STLPEC}>
        <BoxTabulky
          nazov="Tabuľka prirážok konfigurátorov"
          minSirka={480}
          pata={
            <p className="min-h-11 content-center px-2 text-[13px] font-semibold text-ink-2" data-rz="pocet-vlastnych">
              {textVlastnych(konfiguratory)}
            </p>
          }
        >
          <table className={TABULKA.tabulka} aria-label="Prirážky konfigurátorov">
            <thead>
              <tr>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-16')}>
                  Číslo
                </th>
                <th scope="col" className={TABULKA.hlavicka}>
                  Konfigurátor
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-36 text-right')}>
                  Prirážka
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-36 text-right')}>
                  Minimum
                </th>
              </tr>
            </thead>
            <tbody>
              {konfiguratory.map((m) => (
                <tr key={m.kod} data-konfigurator={m.kod} className={TABULKA.riadok}>
                  <td className={cx(TABULKA.bunka, 'font-extrabold text-ink-2 num')}>{cisloNaDveMiesta(m.cislo)}</td>
                  <td className={TABULKA.bunka}>
                    <Link href={trasaKonfiguratora(m.kod)} className="font-bold text-ink underline-offset-2 hover:text-accent-ink hover:underline">
                      {m.nazov}
                    </Link>
                  </td>
                  <td className={TABULKA.bunkaOvladaca}>
                    <PolePercentaVRiadku
                      popis={`Predvolená prirážka – ${m.nazov}`}
                      hodnota={m.predvolenaPrirazka}
                      zastupny={vPoli(pravidla.predvolenaPrirazka)}
                      onUloz={(t) => uloz(m, 'predvolenaPrirazka', t)}
                      marza={{ zastupna: pravidla.predvolenaPrirazka }}
                    />
                  </td>
                  <td className={TABULKA.bunkaOvladaca}>
                    <PolePercentaVRiadku
                      popis={`Minimálna prirážka – ${m.nazov}`}
                      hodnota={m.minimalnaPrirazka}
                      zastupny={vPoli(pravidla.minimalnaPrirazka)}
                      onUloz={(t) => uloz(m, 'minimalnaPrirazka', t)}
                      marza={{ zastupna: pravidla.minimalnaPrirazka }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </BoxTabulky>
        <RiadokStavu hlasenie={hlasenie} />
      </div>
    </CastSpravy>
  )
}

/** Pole v riadku tabuľky (44 px, predloha poľa množstva) – číslo vpravo, „%“ za ním v rámiku. */
const POLE_V_RIADKU =
  'min-h-11 w-full min-w-0 rounded-xl bg-card pl-3 pr-8 text-right text-base font-bold text-ink ramik-pola num transition-shadow duration-150 placeholder:font-medium placeholder:text-ink-2 focus:shadow-[inset_0_0_0_1px_var(--color-accent)] aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--color-error)]'

/**
 * Pole percent v riadku tabuľky: uloží sa pri odchode z poľa alebo Enter, Esc vráti uloženú hodnotu; chyba pri poli.
 * Prázdne = spoločná hodnota (zástupný text). Štítok pre čítačky je celý názov („Minimálna prirážka – Podlaha“),
 * viditeľne ho nesie hlavička stĺpca. Pri prirážke (`marza`) je pod poľom naživo marža z predaja (k25 R2) – prázdne
 * pole = marža zástupnej (spoločnej) hodnoty.
 */
function PolePercentaVRiadku({
  popis,
  hodnota,
  zastupny,
  onUloz,
  marza,
}: {
  popis: string
  hodnota: Cislo | null
  zastupny: string
  onUloz: (text: string) => Promise<string | null>
  marza?: { zastupna: Cislo | null }
}) {
  const id = useId()
  const ulozena = vPoli(hodnota)
  const [text, setText] = useState(ulozena)
  const [chyba, setChyba] = useState<string | null>(null)
  const [pracuje, setPracuje] = useState(false)
  const [poslednaUlozena, setPoslednaUlozena] = useState(ulozena)
  if (ulozena !== poslednaUlozena) {
    setPoslednaUlozena(ulozena)
    setText(ulozena)
  }
  const textMarzeRiadku = marza && !chyba ? marzaVRiadku(text, marza.zastupna) : null
  const potvrd = async () => {
    if (pracuje || text.trim() === ulozena) return setChyba(null)
    setPracuje(true)
    const ch = await onUloz(text)
    setPracuje(false)
    setChyba(ch)
  }
  return (
    <div className="ml-auto w-28">
      <span className="relative flex items-center">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-label={popis}
          value={text}
          placeholder={zastupny}
          aria-invalid={chyba ? true : undefined}
          aria-describedby={chyba ? `${id}-c` : textMarzeRiadku ? `${id}-m` : undefined}
          aria-busy={pracuje || undefined}
          onChange={(e) => {
            setText(e.currentTarget.value)
            setChyba(null)
          }}
          onBlur={() => void potvrd()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void potvrd()
            }
            if (e.key === 'Escape' && text !== ulozena) {
              e.preventDefault()
              setText(ulozena)
              setChyba(null)
            }
          }}
          className={POLE_V_RIADKU}
        />
        <span aria-hidden="true" className="pointer-events-none absolute right-3 text-base font-medium text-ink-2">
          %
        </span>
      </span>
      {chyba && (
        <span id={`${id}-c`} className="mt-1 block w-48 max-w-[60vw] text-left text-sm font-medium text-error">
          {chyba}
        </span>
      )}
      {textMarzeRiadku && (
        <span id={`${id}-m`} className="mt-0.5 block whitespace-nowrap text-right text-xs font-semibold text-ink-2 num" data-rz="marza-v-riadku">
          {textMarzeRiadku}
        </span>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Rabaty dodávateľov
// ---------------------------------------------------------------------------------------------------------------

function CastRabatov({ dodavatelia: pociatocni }: { dodavatelia: Dodavatel[] }) {
  const id = useId()
  const [dodavatelia, setDodavatelia] = useStavZoServera(pociatocni)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [ukaz, setUkaz] = useState(false)

  const uloz = async (x: Dodavatel, text: string): Promise<string | null> => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravDodavatela(x.id, { predvolenyRabat: text }, x.verziaRiadku)
    if (!v.ok) {
      setHlasenie(v.dovod === 'neplatne' ? null : { druh: 'chyba', text: v.sprava })
      return v.sprava
    }
    setDodavatelia((zoznam) => zoznam.map((d) => (d.id === x.id ? v.dodavatel : d)))
    setHlasenie({ druh: 'ok', text: v.dodavatel.predvolenyRabat === null ? `${x.nazov}: bez rabatu.` : `${x.nazov}: rabat ${pct(v.dodavatel.predvolenyRabat)}.` })
    return null
  }

  return (
    <CastSpravy
      id="rabaty"
      nadpis="Rabaty dodávateľov"
      popis={
        <>
          Zľava z cenníkovej ceny, ktorú vám dodávateľ dáva. Predvyplní sa pri novej cene jeho položky a pri importe cenníka bez rabatu; ceny, ktoré už
          sú, sa nemenia. Ostatné údaje sú v{' '}
          <Link href={trasaSpravy('dodavatelia')} className={ODKAZ}>
            Dodávateľoch
          </Link>
          .
        </>
      }
    >
      <TichyBlok ikona="pouzivatel" className={STLPEC}>
        <p className="min-w-0 flex-[1_1_280px] font-bold" data-rz="pocet-rabatov">
          {textRabatov(dodavatelia)}
        </p>
        {dodavatelia.length > 0 && (
          <Button variant="secondary" aria-expanded={ukaz} aria-controls={`${id}-rabaty`} onClick={() => setUkaz((u) => !u)}>
            {ukaz ? 'Skryť rabaty' : 'Zobraziť rabaty'}
            <Icon name="dole" size={16} className={cx('text-ink-2 transition-transform duration-200 motion-reduce:transition-none', ukaz && 'rotate-180')} />
          </Button>
        )}
      </TichyBlok>
      {ukaz && dodavatelia.length > 0 && (
        <div id={`${id}-rabaty`} data-rz="rabaty-dodavatelov" className={STLPEC}>
          <BoxTabulky nazov="Tabuľka rabatov dodávateľov" minSirka={340} className="mt-3">
            <table className={TABULKA.tabulka} aria-label="Rabaty dodávateľov">
              <thead>
                <tr>
                  <th scope="col" className={TABULKA.hlavicka}>
                    Dodávateľ
                  </th>
                  <th scope="col" className={cx(TABULKA.hlavicka, 'text-right')}>
                    Položky <span className="max-md:sr-only">v cenníku</span>
                  </th>
                  <th scope="col" className={cx(TABULKA.hlavicka, 'w-36 text-right')}>
                    Rabat
                  </th>
                </tr>
              </thead>
              <tbody>
                {dodavatelia.map((x) => (
                  <tr key={x.id} data-dodavatel={x.id} className={TABULKA.riadok}>
                    <td className={cx(TABULKA.bunka, 'font-bold wrap-break-word')}>{x.nazov}</td>
                    <td className={cx(TABULKA.bunka, TABULKA.cislo, 'font-medium text-ink-2')}>{plural(x.pocetAktivnychPoloziek, 'položka', 'položky', 'položiek')}</td>
                    <td className={TABULKA.bunkaOvladaca}>
                      <PolePercentaVRiadku popis={`Rabat – ${x.nazov}`} hodnota={x.predvolenyRabat} zastupny="žiadny" onUloz={(t) => uloz(x, t)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </BoxTabulky>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      )}
    </CastSpravy>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Stará cena
// ---------------------------------------------------------------------------------------------------------------

function CastStarejCeny({ datumy, bezCeny, dnes, ...props }: PropsPravidiel & { datumy: string[]; bezCeny: number; dnes: string }) {
  const { pravidla } = props
  const ulozene = pravidla.staraCenaMesiacov === null ? '' : String(pravidla.staraCenaMesiacov)
  const [mesiacov, setMesiacov] = useState(ulozene)
  const { uloz, chyby, zrusChybu, hlasenie, obal } = useUlozeniePravidiel(props)
  const zmenene = mesiacov.trim() !== ulozene
  const pocet = useMemo(() => pocetStarych(datumy, mesiacov, dnes), [datumy, mesiacov, dnes])

  return (
    <CastSpravy
      id="stara-cena"
      nadpis="Stará cena"
      popis="Cena položky staršia než zadaný počet mesiacov dostane v konfigurátore tichý štítok „cena z …“. Iba upozornenie – cena sa nemení."
    >
      <FormularSpravy
        aria-label="Upozornenie na starú cenu"
        onSubmit={async (e) => {
          e.preventDefault()
          const p = await uloz(zmenene ? { staraCenaMesiacov: mesiacov } : {}, mesiacov.trim() ? 'Upozornenie na starú cenu je uložené.' : 'Upozornenie na starú cenu je vypnuté.')
          if (p) setMesiacov(p.staraCenaMesiacov === null ? '' : String(p.staraCenaMesiacov))
        }}
      >
        <div ref={obal}>
          <Pole
            popis="Upozorniť na cenu staršiu než"
            jednotka="mesiacov"
            inputMode="numeric"
            placeholder="vypnuté"
            value={mesiacov}
            onChange={(e) => {
              setMesiacov(e.currentTarget.value)
              zrusChybu('staraCenaMesiacov')
            }}
            chyba={chyby.staraCenaMesiacov}
            napoveda={`Celé číslo 1 až ${MAX_MESIACOV_STAREJ_CENY}. Prázdne = bez upozornenia.`}
            className="sm:max-w-xs"
          />
        </div>
        <p role="status" className="mt-4 rounded-xl bg-pas px-3.5 py-2.5 text-[13px] font-semibold text-ink-2" data-rz="pocet-starych-cien">
          {textStarychCien(mesiacov, pocet, datumy.length)}
        </p>
        <PataFormulara tlacidlo="Uložiť upozornenie" hlasenie={hlasenie} zmenene={zmenene} />
      </FormularSpravy>
      <p className="mt-4 max-w-3xl text-[13px] font-medium text-ink-2" data-rz="odkaz-do-cennika">
        Ceny jednotlivých položiek, ich históriu aj hromadnú zmenu o percento upravíte v{' '}
        <Link href={trasaSpravy('cennik')} className={ODKAZ}>
          Položkách a cenách
        </Link>
        .
        {bezCeny > 0 && (
          <>
            {' '}
            <Link href={`${trasaSpravy('cennik')}?zobrazit=bez-ceny`} className={ODKAZ}>
              {plural(bezCeny, 'položka nemá', 'položky nemajú', 'položiek nemá')} cenu
            </Link>
            .
          </>
        )}
      </p>
    </CastSpravy>
  )
}
