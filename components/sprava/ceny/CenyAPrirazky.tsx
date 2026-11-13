'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { KARTA_SPRAVY, NADPIS_KARTY } from '@/components/nastavenia/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { HLAVICKA_STLPCOV, PoleSpravy } from '@/components/sprava/ciselniky/spolocne'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { hranicaStarejCeny } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { pct, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta } from '@/lib/moduly'
import { obrazovkaSpravy, trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { ulozPravidlaCien, upravDodavatela, upravNastavenieKonfiguratora } from '@/lib/sprava/akcie'
import type { CenyAPrirazky as Data, Dodavatel, NastavenieKonfiguratora, PravidlaCien } from '@/lib/sprava/typy'
import { MAX_MESIACOV_STAREJ_CENY, pravidlaCienSchema, type VstupPravidielCien } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { chybyPoli } from '../ciselniky/spolocne'
import { useStavZoServera } from '../useStavZoServera'

const OBRAZOVKA = obrazovkaSpravy('ceny')

/** Percentá v poli („20“, „12,5“); null = prázdne pole. */
const vPoli = (x: Cislo | null) => (x === null ? '' : prirazkaVPoli(x))

/**
 * Správa → Ceny a prirážky (KONCEPT-2 §7.2, iba Admin): pravidlá cien na jednom mieste – spoločná predvolená
 * a minimálna prirážka s prirážkami všetkých 18 konfigurátorov v jednej tabuľke, sadzba DPH, rabaty dodávateľov,
 * upozornenie na starú cenu a odkazy do Cenníka. Spoločné pravidlá sú v riadku nastavení (verzia riadku spoločná
 * s Firma a ponuka); konfigurátory a dodávatelia sa ukladajú v riadku hneď (Enter alebo odchod z poľa).
 */
export function CenyAPrirazky({ data }: { data: Data }) {
  const { ref } = useNabehStranky<HTMLDivElement>()
  const [pravidla, setPravidla] = useStavZoServera(data.pravidla)
  const zmenene = [formatujCas(pravidla.zmenene.kedy), pravidla.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <div ref={ref}>
      <HlavickaSpravy obrazovka={OBRAZOVKA} pod={zmenene ? <p className="mt-3 text-xs text-ink-3">Spoločné pravidlá naposledy zmenené {zmenene}</p> : null} />
      <KartaPrirazok pravidla={pravidla} onPravidla={setPravidla} konfiguratory={data.konfiguratory} />
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <KartaDph pravidla={pravidla} onPravidla={setPravidla} />
        <KartaPlatnosti pravidla={pravidla} onPravidla={setPravidla} datumy={data.datumyCien} bezCeny={data.bezCeny} dnes={data.dnes} />
      </div>
      <KartaRabatov dodavatelia={data.dodavatelia} />
      <KartaOdkazov />
    </div>
  )
}

type PropsPravidiel = { pravidla: PravidlaCien; onPravidla: (p: PravidlaCien) => void }

/** Uloženie spoločných pravidiel (iba zmenené polia) s verziou riadku nastavení; chyby pri poliach. */
function useUlozeniePravidiel({ pravidla, onPravidla }: PropsPravidiel) {
  const router = useRouter()
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const uloz = async (zmeny: VstupPravidielCien, text: string): Promise<PravidlaCien | null> => {
    if (hlasenie?.druh === 'pracuje') return null
    if (Object.keys(zmeny).length === 0) {
      setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
      return null
    }
    const v = pravidlaCienSchema.safeParse(zmeny)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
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
  return { uloz, chyby, setChyby, hlasenie }
}

/** Karta s jedným formulárom spoločných pravidiel. */
function Karta({ id, nadpis, popis, children, className }: { id: string; nadpis: string; popis: ReactNode; children: ReactNode; className?: string }) {
  const h = useId()
  return (
    <section id={id} aria-labelledby={`${h}-n`} className={cx('scroll-mt-24', KARTA_SPRAVY, className)} data-pcard>
      <h2 id={`${h}-n`} className={NADPIS_KARTY}>
        {nadpis}
      </h2>
      <div className="mt-1 max-w-3xl text-sm text-ink-2">{popis}</div>
      {children}
    </section>
  )
}

function TlacidloUlozit({ hlasenie, children, zmenene }: { hlasenie: Hlasenie | null; children: ReactNode; zmenene: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button type="submit" size="md" aria-disabled={hlasenie?.druh === 'pracuje' || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
        {children}
      </Button>
      {zmenene && <span className="text-[13px] font-medium text-warn-ink">Neuložené zmeny</span>}
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Prirážky
// ---------------------------------------------------------------------------------------------------------------

function KartaPrirazok({ pravidla, onPravidla, konfiguratory: pociatocne }: PropsPravidiel & { konfiguratory: NastavenieKonfiguratora[] }) {
  const id = useId()
  const [polia, setPolia] = useState({ predvolenaPrirazka: prirazkaVPoli(pravidla.predvolenaPrirazka), minimalnaPrirazka: vPoli(pravidla.minimalnaPrirazka) })
  const { uloz, chyby, setChyby, hlasenie } = useUlozeniePravidiel({ pravidla, onPravidla })
  const [konfiguratory, setKonfiguratory] = useStavZoServera(pociatocne)
  const zmeny: VstupPravidielCien = {}
  if (polia.predvolenaPrirazka.trim() !== prirazkaVPoli(pravidla.predvolenaPrirazka)) zmeny.predvolenaPrirazka = polia.predvolenaPrirazka
  if (polia.minimalnaPrirazka.trim() !== vPoli(pravidla.minimalnaPrirazka)) zmeny.minimalnaPrirazka = polia.minimalnaPrirazka
  const vlastnych = konfiguratory.filter((k) => k.predvolenaPrirazka !== null || k.minimalnaPrirazka !== null).length

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const p = await uloz(zmeny, 'Spoločné prirážky sú uložené.')
    if (p) setPolia({ predvolenaPrirazka: prirazkaVPoli(p.predvolenaPrirazka), minimalnaPrirazka: vPoli(p.minimalnaPrirazka) })
  }
  const zmen = (k: 'predvolenaPrirazka' | 'minimalnaPrirazka') => (e: { currentTarget: { value: string } }) => {
    const x = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: x }))
    setChyby((c) => ({ ...c, [k]: '' }))
  }

  return (
    <Karta
      id="prirazky"
      nadpis="Prirážky"
      popis="Spoločná prirážka a minimum firmy. Konfigurátor s vlastnou hodnotou v tabuľke nižšie ju má namiesto spoločnej."
      className="mt-8"
    >
      <form noValidate aria-label="Spoločné prirážky" onSubmit={odosli} className="mt-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:max-w-3xl">
          <PoleSpravy
            popis="Predvolená prirážka"
            jednotka="%"
            inputMode="decimal"
            value={polia.predvolenaPrirazka}
            onChange={zmen('predvolenaPrirazka')}
            chyba={chyby.predvolenaPrirazka || null}
            napoveda="Dostane ju každý konfigurátor novej zákazky, ktorý nemá vlastnú. Existujúce zákazky sa nemenia."
          />
          <PoleSpravy
            popis="Minimálna prirážka"
            jednotka="%"
            inputMode="decimal"
            placeholder="bez kontroly"
            value={polia.minimalnaPrirazka}
            onChange={zmen('minimalnaPrirazka')}
            chyba={chyby.minimalnaPrirazka || null}
            napoveda="Pod ňou ukáže zákazka upozornenie „prirážka pod minimom“ – iba upozornenie, nič sa nemení. Prázdne = bez kontroly."
          />
        </div>
        <RiadokStavu hlasenie={hlasenie} />
        <TlacidloUlozit hlasenie={hlasenie} zmenene={Object.keys(zmeny).length > 0}>
          Uložiť spoločné prirážky
        </TlacidloUlozit>
      </form>

      <h3 id={`${id}-k`} className="mt-8 font-display text-base font-bold tracking-tight">
        Prirážky konfigurátorov
      </h3>
      <p className="mt-1 max-w-3xl text-sm text-ink-2" data-rz="pocet-vlastnych">
        Prázdne pole = spoločná hodnota ({pct(pravidla.predvolenaPrirazka)}
        {pravidla.minimalnaPrirazka === null ? ', minimum bez kontroly' : `, minimum ${pct(pravidla.minimalnaPrirazka)}`}). Ukladá sa hneď po
        odchode z poľa alebo Enter.{' '}
        {vlastnych > 0 ? `${plural(vlastnych, 'konfigurátor má', 'konfigurátory majú', 'konfigurátorov má')} vlastnú hodnotu.` : 'Všetky konfigurátory majú spoločné hodnoty.'}
      </p>
      <TabulkaKonfiguratorov
        idNadpisu={`${id}-k`}
        konfiguratory={konfiguratory}
        pravidla={pravidla}
        onNastavenie={(m) => setKonfiguratory((zoznam) => zoznam.map((k) => (k.kod === m.kod ? m : k)))}
      />
    </Karta>
  )
}

const STLPCE_KONF = 'md:grid-cols-[minmax(0,1fr)_136px_136px_112px]'

function TabulkaKonfiguratorov({
  idNadpisu,
  konfiguratory,
  pravidla,
  onNastavenie,
}: {
  idNadpisu: string
  konfiguratory: NastavenieKonfiguratora[]
  pravidla: PravidlaCien
  onNastavenie: (m: NastavenieKonfiguratora) => void
}) {
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const uloz = async (m: NastavenieKonfiguratora, pole: 'predvolenaPrirazka' | 'minimalnaPrirazka', text: string): Promise<string | null> => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravNastavenieKonfiguratora(m.kod, { [pole]: text }, m.verziaRiadku ?? undefined)
    if (!v.ok) {
      setHlasenie(v.dovod === 'neplatne' ? null : { druh: 'chyba', text: v.sprava })
      return v.sprava
    }
    const novy = v.moduly.find((x) => x.kod === m.kod) as NastavenieKonfiguratora
    onNastavenie(novy)
    const hodnota = novy[pole]
    const nazovPola = pole === 'predvolenaPrirazka' ? 'predvolená prirážka' : 'minimálna prirážka'
    setHlasenie({ druh: 'ok', text: hodnota === null ? `${m.nazov}: ${nazovPola} je spoločná.` : `${m.nazov}: ${nazovPola} ${pct(hodnota)}.` })
    return null
  }
  return (
    <div className="mt-3 xl:max-w-4xl" data-rz="prirazky-konfiguratorov">
      <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'md:grid', STLPCE_KONF)}>
        <span>Konfigurátor</span>
        <span>Predvolená</span>
        <span>Minimálna</span>
        <span />
      </div>
      <ul aria-labelledby={idNadpisu}>
        {konfiguratory.map((m) => (
          <li key={m.kod} data-konfigurator={m.kod} data-g={m.skupina} className={cx('grid grid-cols-2 items-start gap-x-3 gap-y-2 border-b border-line px-2 py-2.5 last:border-b-0', STLPCE_KONF)}>
            <span className="col-span-2 flex min-h-11 items-center gap-2.5 md:col-span-1">
              <span aria-hidden="true" className="grid h-7 min-w-7 shrink-0 place-items-center rounded-lg bg-(--g-ink) px-1.5 text-xs font-bold text-card num">
                {cisloNaDveMiesta(m.cislo)}
              </span>
              <Link href={trasaKonfiguratora(m.kod)} className="min-w-0 text-sm font-semibold underline-offset-2 hover:underline">
                {m.nazov}
              </Link>
            </span>
            <PolePercentaVRiadku
              popis={`Predvolená prirážka – ${m.nazov}`}
              popisMobil="Predvolená"
              hodnota={m.predvolenaPrirazka}
              zastupny={prirazkaVPoli(pravidla.predvolenaPrirazka)}
              onUloz={(t) => uloz(m, 'predvolenaPrirazka', t)}
            />
            <PolePercentaVRiadku
              popis={`Minimálna prirážka – ${m.nazov}`}
              popisMobil="Minimálna"
              hodnota={m.minimalnaPrirazka}
              zastupny={pravidla.minimalnaPrirazka === null ? '' : prirazkaVPoli(pravidla.minimalnaPrirazka)}
              onUloz={(t) => uloz(m, 'minimalnaPrirazka', t)}
            />
            <Link
              href={trasaKonfiguratora(m.kod)}
              className="col-span-2 inline-flex min-h-11 items-center gap-1 justify-self-start rounded-xl px-2 text-[13px] font-semibold text-(--g-ink) hover:bg-card-2 md:col-span-1 md:justify-self-end"
            >
              Nastaviť<span className="sr-only"> – {m.nazov}</span>
              <Icon name="chevron" size={14} />
            </Link>
          </li>
        ))}
      </ul>
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}

/**
 * Pole percent v riadku tabuľky (ako prirážka v zozname konfigurátorov): uloží sa pri odchode z poľa alebo Enter,
 * Esc vráti uloženú hodnotu; chyba pri poli. Prázdne = spoločná hodnota (zástupný text).
 */
function PolePercentaVRiadku({
  popis,
  popisMobil,
  hodnota,
  zastupny,
  onUloz,
}: {
  /** celý názov poľa pre čítačky („Predvolená prirážka – Podlaha“) */
  popis: string
  /** viditeľný štítok pod 768 px („Predvolená“); od 768 px je nad stĺpcom hlavička */
  popisMobil: string
  hodnota: Cislo | null
  zastupny: string
  onUloz: (text: string) => Promise<string | null>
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
  const potvrd = async () => {
    if (pracuje || text.trim() === ulozena) return setChyba(null)
    setPracuje(true)
    const ch = await onUloz(text)
    setPracuje(false)
    setChyba(ch)
  }
  return (
    <span className="block min-w-0">
      <label htmlFor={id} className="block pb-1 text-xs text-ink-2 md:sr-only">
        <span aria-hidden="true">{popisMobil}</span>
        <span className="sr-only">{popis}</span>
      </label>
      <span
        className={cx(
          'flex h-11 items-center gap-1.5 rounded-xl bg-card-2 px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus',
          chyba && 'ring-2 ring-inset ring-error',
        )}
      >
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={zastupny}
          aria-invalid={chyba ? true : undefined}
          aria-describedby={chyba ? `${id}-c` : undefined}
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
            if (e.key === 'Escape') {
              setText(ulozena)
              setChyba(null)
            }
          }}
          className="w-full min-w-0 bg-transparent text-right text-sm font-semibold num placeholder:font-normal placeholder:text-ink-2 focus-visible:outline-none"
        />
        <span className="shrink-0 text-sm text-ink-2">%</span>
      </span>
      {chyba && (
        <span id={`${id}-c`} className="mt-1 block text-xs font-medium text-error">
          {chyba}
        </span>
      )}
    </span>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// DPH a platnosť cien
// ---------------------------------------------------------------------------------------------------------------

function KartaDph(props: PropsPravidiel) {
  const { pravidla } = props
  const [sadzba, setSadzba] = useState(prirazkaVPoli(pravidla.sadzbaDph))
  const { uloz, chyby, setChyby, hlasenie } = useUlozeniePravidiel(props)
  const zmenene = sadzba.trim() !== prirazkaVPoli(pravidla.sadzbaDph)
  return (
    <Karta id="dph" nadpis="DPH" popis="Sadzba, ktorú dostane nová zákazka. Existujúce zákazky si svoju sadzbu nechajú; prenesenie daňovej povinnosti sa nastavuje v zákazke.">
      <form
        noValidate
        aria-label="Sadzba DPH"
        className="mt-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const p = await uloz(zmenene ? { sadzbaDph: sadzba } : {}, 'Sadzba DPH je uložená.')
          if (p) setSadzba(prirazkaVPoli(p.sadzbaDph))
        }}
      >
        <PoleSpravy
          popis="Predvolená sadzba DPH"
          jednotka="%"
          inputMode="decimal"
          value={sadzba}
          onChange={(e) => {
            setSadzba(e.currentTarget.value)
            setChyby({})
          }}
          chyba={chyby.sadzbaDph || null}
          className="max-w-56"
        />
        <RiadokStavu hlasenie={hlasenie} />
        <TlacidloUlozit hlasenie={hlasenie} zmenene={zmenene}>
          Uložiť DPH
        </TlacidloUlozit>
      </form>
    </Karta>
  )
}

/** Počet cien starších než hranica pri danom počte mesiacov; neplatný počet → null. */
function pocetStarych(datumy: readonly string[], mesiacov: string, dnes: string): number | null {
  const t = mesiacov.trim()
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > MAX_MESIACOV_STAREJ_CENY) return null
  const hranica = hranicaStarejCeny(Number(t), dnes)
  return datumy.filter((x) => x < hranica).length
}

function KartaPlatnosti({ datumy, bezCeny, dnes, ...props }: PropsPravidiel & { datumy: string[]; bezCeny: number; dnes: string }) {
  const { pravidla } = props
  const ulozene = pravidla.staraCenaMesiacov === null ? '' : String(pravidla.staraCenaMesiacov)
  const [mesiacov, setMesiacov] = useState(ulozene)
  const { uloz, chyby, setChyby, hlasenie } = useUlozeniePravidiel(props)
  const zmenene = mesiacov.trim() !== ulozene
  const pocet = useMemo(() => pocetStarych(datumy, mesiacov, dnes), [datumy, mesiacov, dnes])
  return (
    <Karta
      id="platnost"
      nadpis="Platnosť cien"
      popis="Cena položky staršia než zadaný počet mesiacov dostane v konfigurátore tichý štítok „stará cena“. Iba upozornenie – cena sa nemení."
    >
      <form
        noValidate
        aria-label="Upozornenie na starú cenu"
        className="mt-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const p = await uloz(zmenene ? { staraCenaMesiacov: mesiacov } : {}, mesiacov.trim() ? 'Upozornenie na starú cenu je uložené.' : 'Upozornenie na starú cenu je vypnuté.')
          if (p) setMesiacov(p.staraCenaMesiacov === null ? '' : String(p.staraCenaMesiacov))
        }}
      >
        <PoleSpravy
          popis="Upozorniť na cenu staršiu než"
          jednotka="mesiacov"
          inputMode="numeric"
          placeholder="vypnuté"
          value={mesiacov}
          onChange={(e) => {
            setMesiacov(e.currentTarget.value)
            setChyby({})
          }}
          chyba={chyby.staraCenaMesiacov || null}
          napoveda={`Celé číslo 1 až ${MAX_MESIACOV_STAREJ_CENY}. Prázdne = bez upozornenia.`}
          className="max-w-72"
        />
        <p className="mt-3 rounded-2xl bg-card-2 px-3 py-2.5 text-sm" role="status" data-rz="pocet-starych-cien">
          {mesiacov.trim() === '' ? (
            <span className="text-ink-2">Upozornenie je vypnuté.</span>
          ) : pocet === null ? (
            <span className="text-ink-2">Zadajte počet mesiacov.</span>
          ) : (
            <>
              Dnes by sa to týkalo <span className="font-semibold num">{plural(pocet, 'položky', 'položiek', 'položiek')}</span>
              <span className="text-ink-2"> z {plural(datumy.length, 'položky', 'položiek', 'položiek')} s cenou.</span>
            </>
          )}
          {bezCeny > 0 && <span className="block text-xs text-ink-2">{plural(bezCeny, 'položka', 'položky', 'položiek')} cenu nemá – tie sa rátajú zvlášť ako „bez ceny“.</span>}
        </p>
        <RiadokStavu hlasenie={hlasenie} />
        <TlacidloUlozit hlasenie={hlasenie} zmenene={zmenene}>
          Uložiť platnosť cien
        </TlacidloUlozit>
      </form>
    </Karta>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Rabaty dodávateľov
// ---------------------------------------------------------------------------------------------------------------

const STLPCE_DOD = 'md:grid-cols-[minmax(0,1fr)_160px_136px]'

function KartaRabatov({ dodavatelia: pociatocni }: { dodavatelia: Dodavatel[] }) {
  const id = useId()
  const [dodavatelia, setDodavatelia] = useStavZoServera(pociatocni)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const sRabatom = dodavatelia.filter((x) => x.predvolenyRabat !== null).length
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
    <Karta
      id="rabaty"
      nadpis="Rabaty dodávateľov"
      popis={
        <>
          Zľava z cenníkovej ceny, ktorú vám dodávateľ dáva. Predvyplní sa pri novej cene jeho položky v Cenníku a použije sa pri importe cenníka, keď
          riadok rabat nemá. Ceny, ktoré už sú, sa nemenia. Ostatné údaje dodávateľa sú v{' '}
          <Link href={trasaSpravy('dodavatelia')} className="font-semibold text-(--g-ink) underline underline-offset-2">
            Dodávateľoch
          </Link>
          .
        </>
      }
      className="mt-4"
    >
      <p className="mt-3 text-sm font-semibold" data-rz="pocet-rabatov">
        {dodavatelia.length === 0
          ? 'Zatiaľ žiadny aktívny dodávateľ.'
          : `${plural(dodavatelia.length, 'aktívny dodávateľ', 'aktívni dodávatelia', 'aktívnych dodávateľov')} · ${sRabatom > 0 ? `${sRabatom} s rabatom` : 'zatiaľ bez rabatov'}`}
      </p>
      {dodavatelia.length > 0 && (
        <div className="mt-3 xl:max-w-4xl" data-rz="rabaty-dodavatelov">
          <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'md:grid', STLPCE_DOD)}>
            <span>Dodávateľ</span>
            <span>Položky v cenníku</span>
            <span>Rabat</span>
          </div>
          <ul aria-label="Rabaty dodávateľov" id={`${id}-z`}>
            {dodavatelia.map((x) => (
              <li key={x.id} data-dodavatel={x.id} className={cx('grid grid-cols-[minmax(0,1fr)_120px] items-start gap-x-3 gap-y-1 border-b border-line px-2 py-2.5 last:border-b-0', STLPCE_DOD)}>
                <span className="flex min-h-11 min-w-0 flex-col justify-center">
                  <span className="text-sm font-semibold wrap-anywhere">{x.nazov}</span>
                  <span className="text-xs text-ink-2 num md:hidden">{plural(x.pocetAktivnychPoloziek, 'položka', 'položky', 'položiek')}</span>
                </span>
                <span className="hidden min-h-11 items-center text-sm text-ink-2 num md:flex">{plural(x.pocetAktivnychPoloziek, 'položka', 'položky', 'položiek')}</span>
                <PolePercentaVRiadku popis={`Rabat – ${x.nazov}`} popisMobil="Rabat" hodnota={x.predvolenyRabat} zastupny="žiadny" onUloz={(t) => uloz(x, t)} />
              </li>
            ))}
          </ul>
          <RiadokStavu hlasenie={hlasenie} />
        </div>
      )}
    </Karta>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Odkazy
// ---------------------------------------------------------------------------------------------------------------

function KartaOdkazov() {
  const odkazy: [string, string, string][] = [
    [trasaSpravy('cennik'), 'Cenník', 'Nákup, cenníková cena a história cien každej položky, import a export.'],
    [`${trasaSpravy('cennik')}?zobrazit=bez-ceny`, 'Položky bez ceny', 'Doplňte cenu položkám, ktoré ju v cenníku ešte nemajú.'],
    [trasaSpravy('cennik'), 'Hromadná zmena cien', 'V Cenníku zaškrtnite položky a zvoľte „Zmeniť cenu o %“ – nová cena pribudne do histórie.'],
  ]
  return (
    <Karta id="odkazy" nadpis="Ceny položiek" popis="Ceny jednotlivých položiek sú v Cenníku." className="mt-4">
      <ul className="mt-3 grid gap-2 md:grid-cols-3">
        {odkazy.map(([href, nazov, popis]) => (
          <li key={nazov}>
            <Link href={href} className="group flex h-full flex-col rounded-2xl bg-card-2 p-4">
              <span className="flex items-center gap-2 text-sm font-semibold underline-offset-2 group-hover:underline">
                {nazov}
                <Icon name="sipkaVpravo" size={16} className="text-ink-3" />
              </span>
              <span className="mt-1 text-xs text-ink-2">{popis}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Karta>
  )
}
