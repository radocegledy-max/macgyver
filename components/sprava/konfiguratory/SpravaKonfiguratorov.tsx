'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ButtonLink } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { ikonaModulu } from '@/lib/assety'
import { pct, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, SKUPINY, type Skupina } from '@/lib/moduly'
import { vlozSkupinu } from '@/lib/pohlady/rozcestnik'
import { obrazovkaSpravy, textPoctuKonfiguratorov, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import { upravNastavenieKonfiguratora, zoradKonfiguratory } from '@/lib/sprava/akcie'
import type { NastaveniaKonfiguratorov, NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { zmenyKonfiguratoraSchema, type VstupZmienKonfiguratora } from '@/lib/sprava/vstupy'
import { OznamPoradia, TlacidlaPoradia, usePoradie } from '../ciselniky/Poradie'
import { HLAVICKA_STLPCOV } from '../ciselniky/spolocne'

/** Stĺpce od 1 280 px: ikona · konfigurátor · prirážka · zapnutý · skrytý · poradie · Nastaviť. */
const STLPCE = 'xl:grid-cols-[56px_minmax(0,1fr)_136px_132px_132px_88px_104px]'

const textPrirazky = (m: NastavenieKonfiguratora) => (m.predvolenaPrirazka === null ? '' : prirazkaVPoli(m.predvolenaPrirazka))

/**
 * Správa · Konfigurátory (Koncept 2 §4, iba Admin): rýchly prehľad 18 konfigurátorov v skupinách ako na rozcestníku –
 * obrázok a číslo dlaždice, predvolená prirážka v novej zákazke (prázdne = spoločná z Ceny a prirážky), zapnutý
 * v novej zákazke, skrytý na rozcestníku a poradie dlaždice v rámci skupiny. Názov a „Nastaviť“ vedú na všetky
 * nastavenia konfigurátora (§7.2). Čísla 1 – 18 a poradie v zákazke a ponuke sa nemenia.
 */
export function SpravaKonfiguratorov({ nastavenia: pociatocne }: { nastavenia: NastaveniaKonfiguratorov }) {
  const [stav, setStav] = useState(pociatocne)
  const aktualny = useRef(stav)
  useEffect(() => {
    aktualny.current = stav
  }, [stav])
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { ref } = useNabehStranky<HTMLDivElement>()

  const nastavSkupinu = useCallback(
    (skupina: Skupina) => (nova: NastavenieKonfiguratora[]) => setStav((s) => ({ ...s, moduly: vlozSkupinu(s.moduly, skupina, nova) })),
    [],
  )

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('konfiguratory')}
        pod={
          <p className="mt-2 text-sm font-semibold" data-rz="pocet-konfiguratorov">
            {textPoctuKonfiguratorov(stav.moduly)}
          </p>
        }
      />
      <p className="mt-4 max-w-3xl text-sm text-ink-2">
        Rýchly prehľad. Všetko o jednom konfigurátore – popis dlaždice, minimálnu prirážku, kroky, položky a texty novej zákazky – nájdete po
        kliknutí na jeho názov alebo „Nastaviť“. Zmeny platia pre nové zákazky a pre rozcestník všetkých kolegov. Prázdna prirážka = spoločná (
        {pct(stav.predvolenaPrirazka)}). Skrytý konfigurátor nemá dlaždicu na rozcestníku – ak má otvorená zákazka v ňom položky, dlaždica ostane
        s označením „skrytá v Správe“.
      </p>
      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />
      {SKUPINY.map((s) => (
        <SkupinaKonfiguratorov
          key={s.kluc}
          skupina={s.kluc}
          nazov={s.nazov}
          moduly={stav.moduly.filter((m) => m.skupina === s.kluc)}
          predvolenaPrirazka={stav.predvolenaPrirazka}
          nastav={nastavSkupinu(s.kluc)}
          onStav={setStav}
          vsetky={() => aktualny.current.moduly}
          onHlasenie={setHlasenie}
        />
      ))}
    </div>
  )
}

function SkupinaKonfiguratorov({
  skupina,
  nazov,
  moduly,
  predvolenaPrirazka,
  nastav,
  onStav,
  vsetky,
  onHlasenie,
}: {
  skupina: Skupina
  nazov: string
  moduly: NastavenieKonfiguratora[]
  predvolenaPrirazka: string
  nastav: (nova: NastavenieKonfiguratora[]) => void
  onStav: (s: NastaveniaKonfiguratorov) => void
  vsetky: () => readonly NastavenieKonfiguratora[]
  onHlasenie: (h: Hlasenie | null) => void
}) {
  const id = useId()
  const zorad = useCallback(
    async (kody: string[]) => {
      const poradie = vlozSkupinu(
        vsetky(),
        skupina,
        kody.map((k) => vsetky().find((m) => m.kod === k)).filter((m): m is NastavenieKonfiguratora => m !== undefined),
      ).map((m) => m.kod)
      const v = await zoradKonfiguratory(poradie)
      if (!v.ok) return { ok: false as const, sprava: v.sprava }
      onStav({ predvolenaPrirazka: v.predvolenaPrirazka, minimalnaPrirazka: v.minimalnaPrirazka, moduly: v.moduly })
      return { ok: true as const, zoznam: v.moduly.filter((m) => m.skupina === skupina) }
    },
    [vsetky, skupina, onStav],
  )
  const onChyba = useCallback((sprava: string) => onHlasenie({ druh: 'chyba', text: sprava }), [onHlasenie])
  const { posun, oznam, kontajner, uklada } = usePoradie({
    polozky: moduly,
    nastav,
    kluc: (m: NastavenieKonfiguratora) => m.kod,
    nazov: (m: NastavenieKonfiguratora) => m.nazov,
    uloz: zorad,
    onChyba,
  })

  return (
    <section data-g={skupina} data-skupina={skupina} aria-labelledby={`${id}-nadpis`} className="mt-6 rounded-3xl bg-card p-3 elev-card md:p-5" data-pcard>
      <header className="flex items-baseline gap-3 px-2 pb-2">
        <span aria-hidden="true" className="size-3.5 translate-y-px rounded-[5px] bg-(--g)" />
        <h2 id={`${id}-nadpis`} className="font-display text-lg font-bold tracking-tight">
          {nazov}
        </h2>
      </header>
      <div ref={kontajner} aria-busy={uklada || undefined} data-rz="zoznam-konfiguratorov">
        <div aria-hidden="true" className={cx(HLAVICKA_STLPCOV, 'xl:grid', STLPCE)}>
          <span />
          <span>Konfigurátor</span>
          <span>Prirážka</span>
          <span>V novej zákazke</span>
          <span>Na rozcestníku</span>
          <span>Poradie</span>
          <span />
        </div>
        <ul aria-label={`Konfigurátory – ${nazov}`}>
          {moduly.map((m, i) => (
            <RiadokKonfiguratora
              key={m.kod}
              m={m}
              poradieVSkupine={i + 1}
              predvolenaPrirazka={predvolenaPrirazka}
              prvy={i === 0}
              posledny={i === moduly.length - 1}
              onPosun={(smer) => posun(i, smer)}
              onStav={onStav}
              onHlasenie={onHlasenie}
            />
          ))}
        </ul>
      </div>
      <OznamPoradia text={oznam} />
    </section>
  )
}

function RiadokKonfiguratora({
  m,
  poradieVSkupine,
  predvolenaPrirazka,
  prvy,
  posledny,
  onPosun,
  onStav,
  onHlasenie,
}: {
  m: NastavenieKonfiguratora
  poradieVSkupine: number
  predvolenaPrirazka: string
  prvy: boolean
  posledny: boolean
  onPosun: (smer: 'hore' | 'dole') => void
  onStav: (s: NastaveniaKonfiguratorov) => void
  onHlasenie: (h: Hlasenie | null) => void
}) {
  const id = useId()
  const [prirazka, setPrirazka] = useState(() => textPrirazky(m))
  const ulozena = useMemo(() => textPrirazky(m), [m])
  const [chyba, setChyba] = useState<string | null>(null)
  const [pracuje, setPracuje] = useState(false)
  // zaškrtávacie polia sa prepnú hneď (pri chybe sa vrátia), uloženie beží na pozadí
  const [zobrazene, setZobrazene] = useState<{ skryty: boolean; predvoleneZapnuty: boolean } | null>(null)
  const skryty = zobrazene?.skryty ?? m.skryty
  const predvoleneZapnuty = zobrazene?.predvoleneZapnuty ?? m.predvoleneZapnuty

  const uloz = async (zmeny: VstupZmienKonfiguratora, text: string) => {
    if (pracuje) return false
    setPracuje(true)
    onHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await upravNastavenieKonfiguratora(m.kod, zmeny, m.verziaRiadku ?? undefined)
    setPracuje(false)
    setZobrazene(null)
    if (!v.ok) {
      onHlasenie({ druh: 'chyba', text: v.sprava })
      return false
    }
    onStav(v)
    onHlasenie({ druh: 'ok', text })
    return true
  }

  const ulozPrirazku = async () => {
    if (prirazka.trim() === ulozena) return setChyba(null)
    const v = zmenyKonfiguratoraSchema.safeParse({ predvolenaPrirazka: prirazka })
    if (!v.success) return setChyba(v.error.issues[0]?.message ?? 'Prirážka nie je platná.')
    setChyba(null)
    const nova = v.data.predvolenaPrirazka
    const ok = await uloz({ predvolenaPrirazka: prirazka }, nova == null ? `${m.nazov}: prirážka podľa Firma a ponuka (${pct(predvolenaPrirazka)}).` : `${m.nazov}: predvolená prirážka ${pct(nova)}.`)
    if (ok) setPrirazka(nova == null ? '' : prirazkaVPoli(nova))
  }

  return (
    <li data-konfigurator={m.kod} className="border-b border-line last:border-b-0">
      <div className={cx('grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2.5', STLPCE)}>
        <span aria-hidden="true" className={cx('relative grid size-14 place-items-center rounded-2xl bg-(--g-soft) dots-g', skryty && 'opacity-60 grayscale')}>
          {/* eslint-disable-next-line @next/next/no-img-element -- izometrická ikona dlaždice z public/assets (R15) */}
          <img src={ikonaModulu(m.cislo)} alt="" width={512} height={512} decoding="async" className="h-12 w-auto object-contain" />
        </span>
        <span className="min-w-0">
          <span className="flex items-baseline gap-2">
            <span className="font-display text-sm font-bold text-ink-3 num">{cisloNaDveMiesta(m.cislo)}</span>
            <Link href={trasaKonfiguratora(m.kod)} className={cx('text-[15px] font-semibold leading-5 underline-offset-2 hover:underline', skryty && 'text-ink-2')}>
              {m.nazov}
            </Link>
          </span>
          <span className="mt-0.5 block text-xs text-ink-2">
            {skryty ? 'skrytá dlaždica' : `${poradieVSkupine}. dlaždica v skupine`}
          </span>
        </span>
        <TlacidlaPoradia
          nazov={m.nazov}
          kluc={m.kod}
          prvy={prvy}
          posledny={posledny}
          onPosun={onPosun}
          className="col-start-3 row-start-1 xl:col-start-6"
        />

        {/* pod 1 280 px druhý riadok pod názvom; od 1 280 px bunky (contents) */}
        <span className="col-span-3 flex flex-wrap items-center gap-x-4 gap-y-1 xl:contents">
          <span className="w-full xl:col-start-3 xl:row-start-1 xl:w-auto">
            {/* pod 1 280 px štítok vľavo od poľa (kompaktný riadok), od 1 280 px pod hlavičkou stĺpca */}
            <span className="flex items-center gap-3 xl:block">
              <label htmlFor={`${id}-prirazka`} className="text-sm text-ink-2 xl:sr-only">
                Predvolená prirážka<span className="sr-only"> – {m.nazov}</span>
              </label>
              <span
                className={cx(
                  'flex h-11 w-28 items-center gap-1.5 rounded-xl bg-card-2 px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus xl:w-auto',
                  chyba && 'ring-2 ring-inset ring-error',
                )}
              >
                <input
                  id={`${id}-prirazka`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={prirazka}
                  placeholder={prirazkaVPoli(predvolenaPrirazka)}
                  aria-invalid={chyba ? true : undefined}
                  aria-describedby={chyba || m.predvolenaPrirazka === null ? `${id}-prirazka-n` : undefined}
                  onChange={(e) => {
                    setPrirazka(e.currentTarget.value)
                    setChyba(null)
                  }}
                  onBlur={() => void ulozPrirazku()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void ulozPrirazku()
                    }
                    if (e.key === 'Escape') {
                      setPrirazka(ulozena)
                      setChyba(null)
                    }
                  }}
                  className="w-full min-w-0 bg-transparent text-right text-sm font-semibold num focus-visible:outline-none"
                />
                <span className="shrink-0 text-sm text-ink-2">%</span>
              </span>
            </span>
            {(chyba || m.predvolenaPrirazka === null) && (
              <span id={`${id}-prirazka-n`} className={cx('mt-1 block text-xs', chyba ? 'font-medium text-error' : 'text-ink-2')}>
                {chyba ?? `z Firma a ponuka (${pct(predvolenaPrirazka)})`}
              </span>
            )}
          </span>
          <label className="-ml-2 flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2 xl:col-start-4 xl:row-start-1 xl:ml-0 xl:self-start">
            <input
              type="checkbox"
              checked={predvoleneZapnuty}
              onChange={(e) => {
                const zapnuty = e.currentTarget.checked
                if (pracuje) return
                setZobrazene({ skryty, predvoleneZapnuty: zapnuty })
                void uloz({ predvoleneZapnuty: zapnuty }, zapnuty ? `${m.nazov} bude v novej zákazke zapnutý.` : `${m.nazov} bude v novej zákazke vypnutý.`)
              }}
              className="size-5 shrink-0 accent-(--g-ink)"
            />
            <span>
              Zapnutý<span className="xl:sr-only"> v novej zákazke</span>
              <span className="sr-only"> – {m.nazov}</span>
            </span>
          </label>
          <label className="-ml-2 flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2 xl:col-start-5 xl:row-start-1 xl:ml-0 xl:self-start">
            <input
              type="checkbox"
              checked={skryty}
              onChange={(e) => {
                const skryt = e.currentTarget.checked
                if (pracuje) return
                setZobrazene({ skryty: skryt, predvoleneZapnuty })
                void uloz({ skryty: skryt }, skryt ? `Dlaždica ${m.nazov} je skrytá na rozcestníku.` : `Dlaždica ${m.nazov} je znova na rozcestníku.`)
              }}
              className="size-5 shrink-0 accent-(--g-ink)"
            />
            <span>
              Skrytý<span className="xl:sr-only"> na rozcestníku</span>
              <span className="sr-only"> – {m.nazov}</span>
            </span>
          </label>
          <ButtonLink
            href={trasaKonfiguratora(m.kod)}
            variant="secondary"
            size="sm"
            aria-label={`Nastaviť – ${m.nazov}`}
            className="ml-auto xl:col-start-7 xl:row-start-1 xl:ml-0 xl:self-start xl:justify-self-end"
          >
            Nastaviť
          </ButtonLink>
        </span>
      </div>
    </li>
  )
}
