'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { KARTA_SPRAVY, NADPIS_KARTY, NADPIS_STRANKY } from '@/components/nastavenia/spolocne'
import { ObrazovkaCennika } from '@/components/sprava/cennik/ObrazovkaCennika'
import { SekcieModulu } from '@/components/sprava/ciselniky/SekcieModulu'
import { PoleSpravy, TextSpravy } from '@/components/sprava/ciselniky/spolocne'
import { Button, ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { ikonaModulu } from '@/lib/assety'
import { pct, plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, MODULY } from '@/lib/moduly'
import { trasaKonfiguratora, trasaSpravy } from '@/lib/pohlady/sprava'
import { upravNastavenieKonfiguratora } from '@/lib/sprava/akcie'
import type { DetailKonfiguratora, NastavenieKonfiguratora, PolozkaKonfiguratora, SablonaSekcie, ZostavyKonfiguratora as DataZostav } from '@/lib/sprava/typy'
import { MAX_POPIS_KONFIGURATORA, zmenyKonfiguratoraSchema, type VstupZmienKonfiguratora } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import type { DataObrazovkyCennika } from '../cennik/nacitanie'
import { useStavZoServera } from '../useStavZoServera'
import { chybyPoli } from '../ciselniky/spolocne'
import { poliaCien, poliaZakladu, zmenenePolia, type PoliaCien, type PoliaZakladu } from './formular'
import { PredvoleneTexty } from './PredvoleneTexty'
import { ZostavyKonfiguratora } from './Zostavy'

export type NastaveniaKonfiguratoraProps = {
  detail: DetailKonfiguratora
  /** šablóny sekcií tohto konfigurátora */
  sablony: SablonaSekcie[]
  /** cenník konfigurátora (ten istý zoznam a panel ako obrazovka Cenník) */
  cennik: DataObrazovkyCennika
  /** zostavy konfigurátora, bežné výmery a aktívne položky jeho cenníka (pridanie do zostavy) */
  zostavy: DataZostav & { cennik: PolozkaKonfiguratora[] }
}

/** Časti stránky v poradí (odkazy „Na tejto stránke“). */
const CASTI = [
  { id: 'zaklad', nazov: 'Základ' },
  { id: 'ceny', nazov: 'Ceny' },
  { id: 'kroky', nazov: 'Kroky' },
  { id: 'polozky', nazov: 'Položky a ceny' },
  { id: 'zostavy', nazov: 'Zostavy' },
  { id: 'texty', nazov: 'Texty novej zákazky' },
] as const

/** Uloženie zmien nastavenia (spoločné pre karty): odpoveď servera → nové nastavenie konfigurátora. */
export type UlozNastavenie = (zmeny: VstupZmienKonfiguratora) => Promise<{ ok: true; nastavenie: NastavenieKonfiguratora } | { ok: false; dovod: string; sprava: string }>

/**
 * Správa → Konfigurátory → jeden konfigurátor (KONCEPT-2 §7.2, iba Admin): všetko o konfigurátore na jednej stránke –
 * Základ (dlaždica na rozcestníku, zapnutie v novej zákazke, skrytie), Ceny (predvolená a minimálna prirážka, cenník
 * v číslach), Kroky (šablóna sekcií – ten istý zoznam ako Číselníky), Položky a ceny (ten istý zoznam a panel ako
 * Cenník, iba tohto konfigurátora), Zostavy (sady položiek s pravidlami množstva) a predvolené texty novej zákazky.
 * Každá karta ukladá zvlášť; verzia riadku nastavenia je spoločná (súbežná úprava).
 */
export function NastaveniaKonfiguratora({ detail, sablony: pociatocneSablony, cennik, zostavy }: NastaveniaKonfiguratoraProps) {
  const id = useId()
  const router = useRouter()
  const { ref } = useNabehStranky<HTMLDivElement>()
  // zo servera po každom zápise (revalidatePath) aj po „Načítať znova“; lokálne hneď z odpovede zápisu
  const [nastavenie, setNastavenie] = useStavZoServera(detail.nastavenie)
  const [sablony, setSablony] = useStavZoServera(pociatocneSablony)
  const n = nastavenie
  const trasa = trasaKonfiguratora(n.kod)

  const uloz: UlozNastavenie = async (zmeny) => {
    const v = await upravNastavenieKonfiguratora(n.kod, zmeny, nastavenie.verziaRiadku ?? undefined)
    if (!v.ok) return v
    const nove = v.moduly.find((m) => m.kod === n.kod) as NastavenieKonfiguratora
    setNastavenie(nove)
    return { ok: true, nastavenie: nove }
  }
  const zmenene = n.zmenene ? [formatujCas(n.zmenene.kedy), n.zmenene.kto].filter(Boolean).join(' · ') : ''

  return (
    <div ref={ref} data-g={n.skupina}>
      {/* nadpis: obrázok a číslo ako na dlaždici, názov (nemení sa), návrat na zoznam */}
      <p className="text-sm font-medium text-ink-2">
        <Link href={trasaSpravy('konfiguratory')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl underline-offset-2 hover:underline" data-rz="spat-na-zoznam">
          <Icon name="chevron" size={16} className="rotate-180" />
          Správa · Konfigurátory
        </Link>
      </p>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span aria-hidden="true" className={cx('relative grid size-20 shrink-0 place-items-center rounded-3xl bg-(--g-soft) dots-g', n.skryty && 'opacity-60 grayscale')}>
            {/* eslint-disable-next-line @next/next/no-img-element -- izometrická ikona dlaždice z public/assets (R15) */}
            <img src={ikonaModulu(n.cislo)} alt="" width={512} height={512} decoding="async" className="h-16 w-auto object-contain" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-ink-3 num">Konfigurátor {cisloNaDveMiesta(n.cislo)}</p>
            <h1 className={cx(NADPIS_STRANKY, 'mt-0! wrap-break-word')}>{n.nazov}</h1>
          </div>
        </div>
        <NavigaciaKonfiguratorov detail={detail} onVyber={(kod) => router.push(trasaKonfiguratora(kod))} />
      </div>
      <p className="mt-3 max-w-3xl text-sm text-ink-2">
        Všetko, z čoho sa tento konfigurátor skladá. Zmeny platia pre nové zákazky a pre výber v konfigurátore; zákazky, ktoré už sú, si svoje položky,
        ceny a texty nechajú.
      </p>
      {zmenene && <p className="mt-1 text-xs text-ink-3">Naposledy zmenené {zmenene}</p>}

      <nav aria-label="Na tejto stránke" className="mt-5">
        <ul className="flex flex-wrap gap-1">
          {CASTI.map((c) => (
            <li key={c.id}>
              <a href={`#${c.id}`} className="flex h-11 items-center rounded-xl px-3 text-sm font-medium text-ink-2 hover:bg-card hover:text-ink">
                {c.nazov}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <KartaZakladu n={n} uloz={uloz} />
        <KartaCien n={n} detail={detail} uloz={uloz} />
      </div>

      <section id="kroky" aria-labelledby={`${id}-kroky`} className={cx('mt-4 scroll-mt-24', KARTA_SPRAVY, 'max-md:p-3')} data-pcard>
        <div className="max-w-2xl max-md:px-2 max-md:pt-2">
          <h2 id={`${id}-kroky`} className={NADPIS_KARTY}>
            Kroky (sekcie)
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            Sekcie sú kroky konfigurátora. Nová zákazka ich dostane v tomto poradí; existujúce zákazky sa nezmenia. Premenovanie premenuje aj sekciu
            položiek v cenníku.
          </p>
        </div>
        <div className="mt-4">
          <SekcieModulu
            modulKod={n.kod}
            nazovModulu={n.nazov}
            sablony={sablony}
            // filter sekcií v položkách nižšie berie šablónu zo servera – stránku obnoví zápis (revalidatePath)
            nastavModul={setSablony}
            upravy
          />
        </div>
      </section>

      <div id="polozky" className="mt-4 scroll-mt-24">
        <ObrazovkaCennika
          {...cennik}
          vlozeny={{
            modulKod: n.kod,
            trasa,
            nadpis: 'Položky a ceny',
            popis: (
              <>
                Cenník tohto konfigurátora – ten istý ako v{' '}
                <Link href={`${trasaSpravy('cennik')}?modul=${n.kod}`} className="font-semibold text-(--g-ink) underline underline-offset-2">
                  Cenníku
                </Link>
                . Nová cena platí hneď pre výber v konfigurátore; zákazky si svoje ceny nechajú.
              </>
            ),
          }}
        />
      </div>

      <ZostavyKonfiguratora modulKod={n.kod} nazovModulu={n.nazov} zostavy={zostavy.zostavy} bezneVymery={zostavy.bezneVymery} cennik={zostavy.cennik} />

      <PredvoleneTexty n={n} uloz={uloz} />
    </div>
  )
}

/** Predchádzajúci / ďalší konfigurátor (poradie čísel 1 – 18) a výber ľubovoľného. */
function NavigaciaKonfiguratorov({ detail, onVyber }: { detail: DetailKonfiguratora; onVyber: (kod: string) => void }) {
  const id = useId()
  const { predchadzajuci: p, dalsi } = detail
  return (
    <div className="flex flex-wrap items-end gap-2" data-rz="navigacia-konfiguratorov">
      {p ? (
        <ButtonLink href={trasaKonfiguratora(p.kod)} variant="raised" size="lg" aria-label={`Predchádzajúci konfigurátor: ${cisloNaDveMiesta(p.cislo)} ${p.nazov}`}>
          <Icon name="chevron" size={16} className="rotate-180" />
          <span className="max-sm:sr-only">Predchádzajúci</span>
        </ButtonLink>
      ) : null}
      <span className="block">
        <label htmlFor={`${id}-vyber`} className="sr-only">
          Prejsť na iný konfigurátor
        </label>
        <select
          id={`${id}-vyber`}
          value={detail.nastavenie.kod}
          onChange={(e) => onVyber(e.currentTarget.value)}
          className="h-11 w-56 min-w-0 max-w-full rounded-2xl bg-card px-3 text-sm font-medium elev-card"
        >
          {MODULY.map((m) => (
            <option key={m.kod} value={m.kod}>
              {cisloNaDveMiesta(m.cislo)} {m.nazov}
            </option>
          ))}
        </select>
      </span>
      {dalsi ? (
        <ButtonLink href={trasaKonfiguratora(dalsi.kod)} variant="raised" size="lg" aria-label={`Ďalší konfigurátor: ${cisloNaDveMiesta(dalsi.cislo)} ${dalsi.nazov}`}>
          <span className="max-sm:sr-only">Ďalší</span>
          <Icon name="chevron" size={16} />
        </ButtonLink>
      ) : null}
    </div>
  )
}

/** Karta s formulárom: nadpis, jedna veta, polia, Uložiť, „Neuložené zmeny“ a stav uloženia. */
function KartaFormulara({
  idCasti,
  nadpis,
  popis,
  zmenene,
  hlasenie,
  onUloz,
  tlacidlo,
  children,
}: {
  idCasti: string
  nadpis: string
  popis: ReactNode
  zmenene: boolean
  hlasenie: Hlasenie | null
  onUloz: (e: FormEvent<HTMLFormElement>) => void
  tlacidlo: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section id={idCasti} aria-labelledby={`${id}-n`} className={cx('scroll-mt-24', KARTA_SPRAVY)} data-pcard>
      <h2 id={`${id}-n`} className={NADPIS_KARTY}>
        {nadpis}
      </h2>
      <p className="mt-1 text-sm text-ink-2">{popis}</p>
      <form noValidate aria-labelledby={`${id}-n`} onSubmit={onUloz} className="mt-4">
        {children}
        <RiadokStavu hlasenie={hlasenie} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="submit" size="md" aria-disabled={hlasenie?.druh === 'pracuje' || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            {tlacidlo}
          </Button>
          {zmenene && (
            <span className="text-[13px] font-medium text-warn-ink" data-rz="neulozene">
              Neuložené zmeny
            </span>
          )}
        </div>
      </form>
    </section>
  )
}

/** Hlásenie po neúspešnom uložení (konflikt: načítať stránku znova). */
function hlasenieChyby(v: { dovod: string; sprava: string }, obnov: () => void): Hlasenie {
  return { druh: 'chyba', text: v.sprava, akcia: v.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: obnov } : undefined }
}

/** Zaškrtávacie pole s vetou pod ním (ako zoznam konfigurátorov, s vysvetlením). */
function Zaskrtnutie({ popis, napoveda, checked, onChange }: { popis: string; napoveda: string; checked: boolean; onChange: (x: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex gap-3 rounded-2xl bg-card-2 p-3">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} aria-describedby={`${id}-n`} className="mt-0.5 size-5 shrink-0 accent-(--g-ink)" />
      <span className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold">
          {popis}
        </label>
        <span id={`${id}-n`} className="mt-0.5 block text-xs text-ink-2">
          {napoveda}
        </span>
      </span>
    </div>
  )
}

/** Základ: číslo a názov (nemenia sa), popis na dlaždici rozcestníka, zapnutie v novej zákazke a skrytie dlaždice. */
function KartaZakladu({ n, uloz }: { n: NastavenieKonfiguratora; uloz: UlozNastavenie }) {
  const router = useRouter()
  const povodne = poliaZakladu(n)
  const [f, setF] = useState<PoliaZakladu>(povodne)
  const [chyba, setChyba] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmeny = zmenenePolia(povodne, f)
  const zmenene = Object.keys(zmeny).length > 0
  const dlzka = f.popis.replace(/\s+/g, ' ').trim().length

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (hlasenie?.druh === 'pracuje') return
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const v = zmenyKonfiguratoraSchema.safeParse(zmeny)
    if (!v.success) {
      setChyba(chybyPoli(v.error).popis ?? v.error.issues[0]?.message ?? 'Údaje nie sú platné.')
      return setHlasenie(null)
    }
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await uloz(zmeny)
    if (!o.ok) return setHlasenie(hlasenieChyby(o, () => router.refresh()))
    setF(poliaZakladu(o.nastavenie))
    setHlasenie({ druh: 'ok', text: 'Základ konfigurátora je uložený.' })
  }

  return (
    <KartaFormulara idCasti="zaklad" nadpis="Základ" popis="Ako vyzerá dlaždica na rozcestníku a či konfigurátor dostane nová zákazka. Číslo a názov sa nemenia." zmenene={zmenene} hlasenie={hlasenie} onUloz={odosli} tlacidlo="Uložiť základ">
      <TextSpravy
        popis="Popis na dlaždici"
        rows={2}
        value={f.popis}
        onChange={(e) => {
          setF({ ...f, popis: e.currentTarget.value })
          setChyba(null)
        }}
        chyba={chyba}
        maxLength={MAX_POPIS_KONFIGURATORA + 40}
        placeholder="napr. Laminát, vinyl, lišty a prechodové profily"
        napoveda={
          <>
            Krátko, čo sa v konfigurátore skladá – rozpočtár to uvidí na rozcestníku. Prázdne = predvolený text aplikácie.{' '}
            <span className={cx('whitespace-nowrap num', dlzka > MAX_POPIS_KONFIGURATORA && 'font-semibold text-error')}>
              {dlzka} / {MAX_POPIS_KONFIGURATORA} znakov
            </span>
          </>
        }
      />
      <div className="mt-3 grid gap-2">
        <Zaskrtnutie
          popis="Zapnutý v novej zákazke"
          napoveda="Vypnutý konfigurátor dostane nová zákazka vypnutý (v zákazke sa dá zapnúť). Existujúce zákazky sa nemenia."
          checked={f.predvoleneZapnuty}
          onChange={(x) => setF({ ...f, predvoleneZapnuty: x })}
        />
        <Zaskrtnutie
          popis="Skrytý na rozcestníku"
          napoveda="Dlaždica sa neukáže nikomu. Ak má otvorená zákazka v konfigurátore položky, dlaždica ostane s označením."
          checked={f.skryty}
          onChange={(x) => setF({ ...f, skryty: x })}
        />
      </div>
      <p className="mt-3 text-xs text-ink-2">
        Poradie dlaždice na rozcestníku meníte v{' '}
        <Link href={trasaSpravy('konfiguratory')} className="font-semibold text-(--g-ink) underline underline-offset-2">
          zozname konfigurátorov
        </Link>
        .
      </p>
    </KartaFormulara>
  )
}

/** Ceny: predvolená a minimálna prirážka konfigurátora (prázdne = spoločná) a čísla cenníka. */
function KartaCien({ n, detail, uloz }: { n: NastavenieKonfiguratora; detail: DetailKonfiguratora; uloz: UlozNastavenie }) {
  const router = useRouter()
  const povodne = poliaCien(n)
  const [f, setF] = useState<PoliaCien>(povodne)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmeny = zmenenePolia(povodne, f, ['predvolenaPrirazka', 'minimalnaPrirazka'])
  const zmenene = Object.keys(zmeny).length > 0
  const s = detail.spolocne
  const { pocetPoloziek, bezCeny } = detail.cennik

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
    setF(poliaCien(o.nastavenie))
    setHlasenie({ druh: 'ok', text: 'Prirážky konfigurátora sú uložené.' })
  }
  const zmen = (k: keyof PoliaCien) => (e: { currentTarget: { value: string } }) => {
    const x = e.currentTarget.value
    setF((p) => ({ ...p, [k]: x }))
    setChyby((c) => ({ ...c, [k]: '' }))
  }

  return (
    <KartaFormulara
      idCasti="ceny"
      nadpis="Ceny"
      popis={
        <>
          Prirážky tohto konfigurátora. Prázdne pole = spoločná hodnota firmy z obrazovky{' '}
          <Link href={trasaSpravy('ceny')} className="font-semibold text-(--g-ink) underline underline-offset-2">
            Ceny a prirážky
          </Link>
          .
        </>
      }
      zmenene={zmenene}
      hlasenie={hlasenie}
      onUloz={odosli}
      tlacidlo="Uložiť prirážky"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <PoleSpravy
          popis="Predvolená prirážka"
          jednotka="%"
          inputMode="decimal"
          value={f.predvolenaPrirazka}
          onChange={zmen('predvolenaPrirazka')}
          chyba={chyby.predvolenaPrirazka || null}
          placeholder={`${pct(s.predvolenaPrirazka).replace(/\s?%$/, '')} (spoločná)`}
          napoveda={`Dostane ju konfigurátor v novej zákazke. Prázdne = spoločná ${pct(s.predvolenaPrirazka)}.`}
        />
        <PoleSpravy
          popis="Minimálna prirážka"
          jednotka="%"
          inputMode="decimal"
          value={f.minimalnaPrirazka}
          onChange={zmen('minimalnaPrirazka')}
          chyba={chyby.minimalnaPrirazka || null}
          placeholder={s.minimalnaPrirazka === null ? 'bez kontroly' : `${pct(s.minimalnaPrirazka).replace(/\s?%$/, '')} (spoločná)`}
          napoveda={`Iba upozornenie „prirážka pod minimom“ vo všetkých zákazkách. Prázdne = ${s.minimalnaPrirazka === null ? 'spoločné minimum (teraz bez kontroly)' : `spoločné ${pct(s.minimalnaPrirazka)}`}.`}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-card-2 px-3 py-2.5 text-sm" data-rz="suhrn-cennika-konfiguratora">
        <span>
          V cenníku <span className="font-semibold num">{plural(pocetPoloziek, 'položka', 'položky', 'položiek')}</span>
        </span>
        {bezCeny > 0 ? (
          <Link href={`${trasaKonfiguratora(n.kod)}?zobrazit=bez-ceny#polozky`} className="font-semibold text-warn-ink underline underline-offset-2 num">
            {bezCeny} bez ceny – ukázať
          </Link>
        ) : (
          pocetPoloziek > 0 && <span className="text-ink-2">všetky majú cenu</span>
        )}
      </div>
    </KartaFormulara>
  )
}
