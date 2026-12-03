'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition, type FormEvent } from 'react'
import { ObrazovkaCennika } from '@/components/sprava/cennik/ObrazovkaCennika'
import { SekcieModulu } from '@/components/sprava/ciselniky/SekcieModulu'
import { MarzaPola } from '@/components/sprava/ceny/MarzaPola'
import { chybyPoli } from '@/components/sprava/ciselniky/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { BoxCasti, STLPCE_NASTAVENI, TeloBoxu } from '@/components/nastavenia/spolocne'
import { CastSpravy, Zaskrtnutie } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { OdkazSpat } from '@/components/ui/OdkazSpat'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { idPanelaZalozky, idZalozky, Zalozky } from '@/components/ui/Zalozky'
import { pct } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, SKUPINY } from '@/lib/moduly'
import { trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { upravNastavenieKonfiguratora, zoradKonfiguratory } from '@/lib/sprava/akcie'
import type { BeznaVymera, DetailKonfiguratora, NastavenieKonfiguratora, PolozkaKonfiguratora, SablonaSekcie, Zostava } from '@/lib/sprava/typy'
import { zmenyKonfiguratoraSchema, type VstupZmienKonfiguratora } from '@/lib/sprava/vstupy'
import type { DataDefinicieSpravy } from '@/lib/data/sprava/definicie'
import type { DataObrazovkyCennika } from '../cennik/nacitanie'
import { DlazdiceAVolby } from './definicia/DlazdiceAVolby'
import { useStavZoServera } from '../useStavZoServera'
import { CISELNE_POLIA_PRIRAZKY, poliaPrirazky, poradiePoPosune, poradieVSkupine, zmenenePolia, type PoliaPrirazky } from './formular'
import { PredvoleneTexty } from './PredvoleneTexty'
import { adresaZalozky, NAZOV_SEKCII_PONUKY, zalozkyKonfiguratora, type ZalozkaKonfiguratora } from './zalozky'
import { ZostavyKonfiguratora } from './Zostavy'
import { PataFormulara } from '@/components/ui/PataFormulara'

/** Údaje vybranej záložky – server načíta iba tie (ostatné pri prepnutí). */
export type ObsahZalozky =
  | { zalozka: 'polozky'; cennik: DataObrazovkyCennika }
  | { zalozka: 'dlazdice'; definicia: DataDefinicieSpravy }
  | { zalozka: 'zostavy'; zostavy: Zostava[]; bezneVymery: BeznaVymera[]; cennik: PolozkaKonfiguratora[] }
  | { zalozka: 'kroky'; sablony: SablonaSekcie[] }
  | { zalozka: 'prirazka'; vsetky: NastavenieKonfiguratora[] }
  | { zalozka: 'texty' }

export type NastaveniaKonfiguratoraProps = {
  detail: DetailKonfiguratora
  obsah: ObsahZalozky
}

/** Uloženie zmien nastavenia (spoločné pre záložky): odpoveď servera → nové nastavenie konfigurátora. */
export type UlozNastavenie = (zmeny: VstupZmienKonfiguratora) => Promise<{ ok: true; nastavenie: NastavenieKonfiguratora } | { ok: false; dovod: string; sprava: string }>

/**
 * Správa → Konfigurátory → jeden konfigurátor (Vzhľad B §4.7, iba Admin): prvý riadok „‹ Konfigurátory“ a susedné
 * konfigurátory, nadpis (číslo a názov), záložky ako v skladaní (podčiarknutá aktívna) – Položky a ceny (ten istý
 * zoznam a panel ako Položky a ceny), Dlaždice a voľby (editor definície dynamického konfigurátora), Zostavy (tabuľka v boxe a panel zostavy), Kroky (sekcie – pridať, premenovať,
 * poradie), Prirážka a zobrazenie (formulár v boxe, vedľa poradie dlaždice v kroku 1), Texty ponuky (poznámky,
 * termín, platby v jednom boxe). Záložka je v adrese (`?zalozka=`); výber sa ukáže hneď a obsah príde zo servera.
 * Verzia riadku nastavenia je spoločná (súbežná úprava).
 *
 * Kolo k21: konfigurátor s definíciou (dlaždicami) nemá Zostavy (B5) a jeho sekcie sú záložka „Sekcie ponuky“ (B4) –
 * `zalozkyKonfiguratora`.
 */
export function NastaveniaKonfiguratora({ detail, obsah }: NastaveniaKonfiguratoraProps) {
  const id = useId()
  const router = useRouter()
  // zo servera po každom zápise (revalidatePath) aj po „Načítať znova“; lokálne hneď z odpovede zápisu
  const [nastavenie, setNastavenie] = useStavZoServera(detail.nastavenie)
  const n = nastavenie
  const trasa = trasaKonfiguratora(n.kod)

  // vybraná záložka sa prepne hneď, obsah je zo servera (kým nepríde, tichá veta namiesto starého obsahu)
  const [vybrana, setVybrana] = useState<ZalozkaKonfiguratora>(obsah.zalozka)
  const [zoServera, setZoServera] = useState(obsah.zalozka)
  if (zoServera !== obsah.zalozka) {
    setZoServera(obsah.zalozka)
    setVybrana(obsah.zalozka)
  }
  const [nacitava, startTransition] = useTransition()
  const vyber = (z: ZalozkaKonfiguratora) => {
    setVybrana(z)
    startTransition(() => router.replace(adresaZalozky(trasa, z), { scroll: false }))
  }

  const uloz: UlozNastavenie = async (zmeny) => {
    const v = await upravNastavenieKonfiguratora(n.kod, zmeny, nastavenie.verziaRiadku ?? undefined)
    if (!v.ok) return v
    const nove = v.moduly.find((m) => m.kod === n.kod) as NastavenieKonfiguratora
    setNastavenie(nove)
    return { ok: true, nastavenie: nove }
  }

  return (
    <div data-rz="nastavenie-konfiguratora">
      <HlavickaSpravy
        ikona={<IkonaKonfiguratora cislo={n.cislo} velkost="lg" ticha={n.skryty} className="mt-0.5" />}
        nadtitul={
          <span className="flex items-center justify-between gap-3">
            <OdkazSpat href={trasaSpravy('konfiguratory')} text="Konfigurátory" rz="spat-na-zoznam" />
            <NavigaciaKonfiguratorov detail={detail} />
          </span>
        }
        nazov={
          <>
            <span className="text-ink-2 num">{cisloNaDveMiesta(n.cislo)}</span>
            {/* medzera ako text – prístupný názov nadpisu je „07 Okná“ */}
            {' '}
            {n.nazov}
          </>
        }
        popis="Zmeny platia pre nové zákazky – existujúce si nechajú svoje položky, ceny a texty. Novú cenu z cenníka v nich dostane iba riadok, ktorý rozpočtár pridá znova."
      />

      <Zalozky nazov="Nastavenie konfigurátora" zaklad={id} zalozky={zalozkyKonfiguratora(n.maDefiniciu)} aktivna={vybrana} onVyber={vyber} className="mt-3.5" />
      <div role="tabpanel" id={idPanelaZalozky(id, vybrana)} aria-labelledby={idZalozky(id, vybrana)} aria-busy={nacitava || undefined} tabIndex={0} className="mt-5 focus-visible:outline-offset-4" data-zalozka={vybrana}>
        {vybrana !== obsah.zalozka ? (
          <p role="status" className="rounded-card border border-line bg-card px-5 py-4 text-sm font-medium text-ink-2">
            Načítava sa…
          </p>
        ) : obsah.zalozka === 'polozky' ? (
          <ObrazovkaCennika
            {...obsah.cennik}
            vlozeny={{
              modulKod: n.kod,
              trasa,
              popis: (
                <>
                  Ten istý cenník ako v{' '}
                  <Link href={`${trasaSpravy('cennik')}?modul=${n.kod}`} className="font-semibold text-accent underline-offset-2 hover:underline">
                    Položkách a cenách
                  </Link>
                  , iba tohto konfigurátora.
                </>
              ),
            }}
          />
        ) : obsah.zalozka === 'dlazdice' ? (
          <DlazdiceAVolby data={obsah.definicia} nazovModulu={n.nazov} />
        ) : obsah.zalozka === 'zostavy' ? (
          <ZostavyKonfiguratora modulKod={n.kod} nazovModulu={n.nazov} zostavy={obsah.zostavy} bezneVymery={obsah.bezneVymery} cennik={obsah.cennik} />
        ) : obsah.zalozka === 'kroky' ? (
          <KrokyKonfiguratora modulKod={n.kod} nazovModulu={n.nazov} sablony={obsah.sablony} maDefiniciu={n.maDefiniciu} trasa={trasa} />
        ) : obsah.zalozka === 'prirazka' ? (
          <PrirazkaAZobrazenie n={n} detail={detail} vsetky={obsah.vsetky} uloz={uloz} />
        ) : (
          <PredvoleneTexty n={n} uloz={uloz} />
        )}
      </div>
    </div>
  )
}

/** Tichý odkaz v riadku nad nadpisom (ako „‹ Konfigurátory“ – `OdkazSpat`). */
const ODKAZ_SUSEDA = '-mx-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[13px] font-semibold underline-offset-2 transition-colors duration-150 hover:text-ink hover:underline'

/**
 * Predchádzajúci / ďalší konfigurátor (poradie čísel 1 – 18) v riadku s „‹ Konfigurátory“: tiché odkazy s číslom
 * a (od 768 px) názvom susedného konfigurátora, záložka sa zachová.
 */
function NavigaciaKonfiguratorov({ detail }: { detail: DetailKonfiguratora }) {
  const { predchadzajuci: p, dalsi } = detail
  return (
    <span className="flex items-center gap-4" data-rz="navigacia-konfiguratorov">
      {p && (
        <Link href={trasaKonfiguratora(p.kod)} className={ODKAZ_SUSEDA} aria-label={`Predchádzajúci konfigurátor: ${cisloNaDveMiesta(p.cislo)} ${p.nazov}`}>
          <Icon name="chevron" size={16} className="rotate-180" />
          {/* jeden text „04 Elektroinštalácia“ (s medzerou) – prístupný názov ho obsahuje celý (WCAG 2.5.3) */}
          <span className="max-w-56 truncate">
            <span className="num">{cisloNaDveMiesta(p.cislo)}</span>
            <span className="hidden md:inline"> {p.nazov}</span>
          </span>
        </Link>
      )}
      {dalsi && (
        <Link href={trasaKonfiguratora(dalsi.kod)} className={ODKAZ_SUSEDA} aria-label={`Ďalší konfigurátor: ${cisloNaDveMiesta(dalsi.cislo)} ${dalsi.nazov}`}>
          <span className="max-w-56 truncate">
            <span className="num">{cisloNaDveMiesta(dalsi.cislo)}</span>
            <span className="hidden md:inline"> {dalsi.nazov}</span>
          </span>
          <Icon name="chevron" size={16} />
        </Link>
      )}
    </span>
  )
}

/**
 * Záložka sekcií konfigurátora – pridať, premenovať, poradie. Bez definície sú sekcie kroky skladania a sekcie novej
 * zákazky („Kroky“). Pri konfigurátore s dlaždicami (kolo k21 B4) idú kroky skladania podľa Dlaždíc a volieb a sekcie
 * iba zoskupujú a radia riadky v Tabuľke, PDF a Exceli – záložka „Sekcie ponuky“ to povie (či má PDF ísť po krokoch,
 * rozhodne zadávateľ).
 */
function KrokyKonfiguratora({
  modulKod,
  nazovModulu,
  sablony: zoServera,
  maDefiniciu,
  trasa,
}: {
  modulKod: string
  nazovModulu: string
  sablony: SablonaSekcie[]
  maDefiniciu: boolean
  trasa: string
}) {
  const [sablony, setSablony] = useStavZoServera(zoServera)
  return (
    <CastSpravy
      nadpis={maDefiniciu ? NAZOV_SEKCII_PONUKY : 'Kroky'}
      // k23 b-A2: premenovanie sekcie ide aj do krokov a dlaždíc aktívnej definície
      popis={
        maDefiniciu ? (
          <>
            Podľa sekcií sa zoskupia a zoradia riadky tohto konfigurátora v Tabuľke, v PDF ponuky a v Exceli. Nová zákazka ich dostane v tomto poradí,
            existujúce sa nezmenia. Premenovanie premenuje aj sekciu položiek v cenníku a krokov a dlaždíc, ktoré do nej posielajú riadky.
            Kroky skladania sa menia v{' '}
            <Link href={adresaZalozky(trasa, 'dlazdice')} className="font-bold text-accent-ink underline-offset-2 hover:underline">
              Dlaždiciach a voľbách
            </Link>
            .
          </>
        ) : (
          'Sekcie sú kroky skladania tohto konfigurátora. Nová zákazka ich dostane v tomto poradí, existujúce sa nezmenia. Premenovanie premenuje aj sekciu položiek v cenníku.'
        )
      }
      data-rz="kroky-konfiguratora"
    >
      <SekcieModulu modulKod={modulKod} nazovModulu={nazovModulu} sablony={sablony} nastavModul={setSablony} upravy />
    </CastSpravy>
  )
}

/** Hlásenie po neúspešnom uložení (konflikt: načítať stránku znova). */
function hlasenieChyby(v: { dovod: string; sprava: string }, obnov: () => void): Hlasenie {
  return { druh: 'chyba', text: v.sprava, akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: obnov } : undefined }
}

/**
 * Záložka Prirážka a zobrazenie: predvolená a minimálna prirážka (prázdne = spoločná z Ceny a prirážky), zapnutie
 * v novej zákazke (predvýber) a skrytie dlaždice v kroku 1 (jeden formulár), pod tým poradie dlaždice v jej skupine (posun hneď
 * uloží). Popis na dlaždici sa v Koncepte 3 nikde nezobrazuje – pole vypadlo (stĺpec v databáze ostáva).
 */
function PrirazkaAZobrazenie({ n, detail, vsetky: zoServera, uloz }: { n: NastavenieKonfiguratora; detail: DetailKonfiguratora; vsetky: NastavenieKonfiguratora[]; uloz: UlozNastavenie }) {
  const router = useRouter()
  const povodne = poliaPrirazky(n)
  const [f, setF] = useState<PoliaPrirazky>(povodne)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmeny = zmenenePolia(povodne, f, CISELNE_POLIA_PRIRAZKY)
  const zmenene = Object.keys(zmeny).length > 0
  const s = detail.spolocne

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (hlasenie?.druh === 'pracuje') return
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const v = zmenyKonfiguratoraSchema.safeParse(zmeny)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
      return setHlasenie(null)
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await uloz(zmeny)
    if (!o.ok) return setHlasenie(hlasenieChyby(o, () => router.refresh()))
    setF(poliaPrirazky(o.nastavenie))
    setHlasenie({ druh: 'ok', text: 'Prirážka a zobrazenie sú uložené.' })
  }
  const zmen = (k: 'predvolenaPrirazka' | 'minimalnaPrirazka') => (e: { currentTarget: { value: string } }) => {
    const x = e.currentTarget.value
    setF((p) => ({ ...p, [k]: x }))
    setChyby((c) => ({ ...c, [k]: '' }))
  }

  return (
    <div className={STLPCE_NASTAVENI}>
      <BoxCasti
        nadpis="Prirážka a zobrazenie"
        popis={
          <>
            Prázdna prirážka = spoločná hodnota firmy z{' '}
            <Link href={trasaSpravy('ceny')} className="font-bold text-accent-ink underline-offset-2 hover:underline">
              Ceny a prirážky
            </Link>
            .
          </>
        }
      >
        <form noValidate onSubmit={odosli} aria-label="Prirážka a zobrazenie" data-rz="formular-prirazky">
          <TeloBoxu>
            <div className="grid gap-5 sm:grid-cols-2">
              <Pole
                popis="Predvolená prirážka"
                jednotka="%"
                inputMode="decimal"
                value={f.predvolenaPrirazka}
                onChange={zmen('predvolenaPrirazka')}
                chyba={chyby.predvolenaPrirazka || undefined}
                placeholder={pct(s.predvolenaPrirazka).replace(/\s?%$/, '')}
                napoveda={
                  <>
                    {/* k25 R2: marža z predaja naživo (prázdne = marža spoločnej) */}
                    <MarzaPola text={f.predvolenaPrirazka} zastupna={s.predvolenaPrirazka} />
                    {`Dostane ju konfigurátor v novej zákazke. Prázdne = spoločná ${pct(s.predvolenaPrirazka)}.`}
                  </>
                }
              />
              <Pole
                popis="Minimálna prirážka"
                jednotka="%"
                inputMode="decimal"
                value={f.minimalnaPrirazka}
                onChange={zmen('minimalnaPrirazka')}
                chyba={chyby.minimalnaPrirazka || undefined}
                placeholder={s.minimalnaPrirazka === null ? 'bez kontroly' : pct(s.minimalnaPrirazka).replace(/\s?%$/, '')}
                napoveda={
                  <>
                    <MarzaPola text={f.minimalnaPrirazka} zastupna={s.minimalnaPrirazka} />
                    {`Upozornenie „prirážka pod minimom“. Prázdne = ${s.minimalnaPrirazka === null ? 'spoločné minimum (teraz bez kontroly)' : `spoločné ${pct(s.minimalnaPrirazka)}`}.`}
                  </>
                }
              />
            </div>
            <div className="mt-5 grid gap-1 border-t border-line-2 pt-3">
              <Zaskrtnutie
                popis="Predvybraný v novej zákazke"
                napoveda="Nová prázdna zákazka ho bude mať v kroku 1 už vybraný. Existujúce zákazky sa nemenia."
                checked={f.predvoleneZapnuty}
                onChange={(x) => setF({ ...f, predvoleneZapnuty: x })}
              />
              <Zaskrtnutie
                popis="Skrytý v kroku 1"
                napoveda="Dlaždica sa v kroku 1 neukáže. Ak má zákazka v konfigurátore položky alebo ho má zapnutý, dlaždica ostane."
                checked={f.skryty}
                onChange={(x) => setF({ ...f, skryty: x })}
              />
            </div>
          </TeloBoxu>
          <PataFormulara tlacidlo="Uložiť" hlasenie={hlasenie} zmenene={zmenene} />
        </form>
      </BoxCasti>
      <PoradieDlazdice kod={n.kod} nazov={n.nazov} skupina={n.skupina} vsetky={zoServera} />
    </div>
  )
}

/** Poradie dlaždice v jej skupine v kroku 1: „3. z 5 v skupine …“ a Posunúť vyššie / nižšie (uloží hneď). */
function PoradieDlazdice({ kod, nazov, skupina, vsetky: zoServera }: { kod: string; nazov: string; skupina: NastavenieKonfiguratora['skupina']; vsetky: NastavenieKonfiguratora[] }) {
  const [vsetky, setVsetky] = useStavZoServera(zoServera)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const p = poradieVSkupine(vsetky, kod)
  const nazovSkupiny = SKUPINY.find((x) => x.kluc === skupina)?.nazov ?? ''
  const pracuje = hlasenie?.druh === 'pracuje'

  const posun = async (smer: -1 | 1) => {
    const poradie = poradiePoPosune(vsetky, kod, smer)
    if (!poradie || pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await zoradKonfiguratory(poradie)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setVsetky(v.moduly)
    const nove = poradieVSkupine(v.moduly, kod)
    setHlasenie({ druh: 'ok', text: nove ? `${nazov} je teraz ${nove.poradie}. z ${nove.pocet} v skupine.` : 'Poradie je uložené.' })
  }

  if (!p) return null
  return (
    <BoxCasti nadpis="Poradie v kroku 1" popis={`Skupina „${nazovSkupiny}“.`} data-rz="poradie-dlazdice">
      <TeloBoxu>
        <p className="text-[26px] font-extrabold leading-tight text-ink num" data-rz="poradie-v-skupine">
          {p.poradie}. z {p.pocet}
        </p>
        <p className="mt-1 text-[13px] font-medium text-ink-2">Poradie dlaždice v skupine. Čísla konfigurátorov a poradie v ponuke sa nemenia.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="md" aria-disabled={p.poradie <= 1 || pracuje || undefined} onClick={() => p.poradie > 1 && void posun(-1)} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            <Icon name="chevron" size={16} className="-rotate-90" />
            Posunúť vyššie
          </Button>
          <Button variant="secondary" size="md" aria-disabled={p.poradie >= p.pocet || pracuje || undefined} onClick={() => p.poradie < p.pocet && void posun(1)} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            <Icon name="chevron" size={16} className="rotate-90" />
            Posunúť nižšie
          </Button>
        </div>
        <RiadokStavu hlasenie={hlasenie} />
      </TeloBoxu>
    </BoxCasti>
  )
}
