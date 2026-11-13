'use client'

import { useId, useState } from 'react'
import { Button, ButtonLink } from '@/components/ui/Button'
import { PoleSpravy, TextSpravy } from '@/components/sprava/ciselniky/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { udajeNastaveni } from '@/lib/data/nastavenia'
import type { NastaveniaAplikacie as Nastavenia } from '@/lib/nastavenia/vstupy'
import { obrazovkaSpravy, textPravidielCien, trasaSpravy } from '@/lib/pohlady/sprava'
import { ulozTextyPonuky } from '@/lib/sprava/akcie'
import type { TextyPonuky } from '@/lib/sprava/typy'
import { textyPonukySchema } from '@/lib/sprava/vstupy'
import { formatujCas } from '@/lib/store/texty'
import { KartaFirmy } from './KartaFirmy'
import { KARTA_SPRAVY, NADPIS_KARTY } from './spolocne'

export type FirmaAPonukaProps = {
  nastavenia: Nastavenia
  /** texty ponuky (úvod, záver, platnosť) – `textyPonuky()` */
  texty: TextyPonuky
  /** aktívna zákazka pre ukážkové PDF; null = žiadna zákazka */
  ukazkovePdf: { zakazka: string; verzia: number } | null
}

/**
 * Správa · Firma a ponuka (Koncept 2 §4 – dnešné Nastavenia bez AI): karty Údaje firmy do PDF ponuky (logo, IČO …)
 * a Texty ponuky (úvod, záver, platnosť v dňoch). Sadzba DPH a prirážky sú na obrazovke Ceny a prirážky (§7.2) –
 * tu je na ne odkaz s aktuálnymi hodnotami. Každá karta ukladá zvlášť; po uložení dostanú všetky čerstvú verziu
 * riadku (súbežná úprava – nastavenia sú jeden riadok). Od 1 280 px dva stĺpce, inak pod sebou.
 */
export function FirmaAPonuka({ nastavenia: pociatocne, texty, ukazkovePdf }: FirmaAPonukaProps) {
  const [nastavenia, setNastavenia] = useState(pociatocne)
  const { ref } = useNabehStranky<HTMLDivElement>()
  const zmenene = [formatujCas(nastavenia.zmenene.kedy), nastavenia.zmenene.kto].filter(Boolean).join(' · ')

  return (
    <div ref={ref}>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('firma')}
        pod={zmenene ? <p className="mt-3 text-xs text-ink-3">Naposledy zmenené {zmenene}</p> : null}
      />
      <div className="mt-8 grid items-start gap-4 xl:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <KartaFirmy nastavenia={nastavenia} onUlozene={setNastavenia} ukazkovePdf={ukazkovePdf} />
        </div>
        <div className="grid min-w-0 gap-4">
          <KartaOdkazuNaCeny nastavenia={nastavenia} />
          <KartaTextovPonuky
            texty={texty}
            verziaRiadku={nastavenia.verziaRiadku}
            onUlozene={async (t) => {
              // texty zmenili verziu riadku nastavení – ostatné karty ju potrebujú (a „Naposledy zmenené“)
              const v = await udajeNastaveni()
              setNastavenia((n) => (v.ok ? v.nastavenia : { ...n, verziaRiadku: t.verziaRiadku }))
            }}
          />
        </div>
      </div>
    </div>
  )
}

/** Sadzba DPH a prirážky sa presunuli na obrazovku Ceny a prirážky – tu ich aktuálne hodnoty a odkaz. */
function KartaOdkazuNaCeny({ nastavenia }: { nastavenia: Nastavenia }) {
  const id = useId()
  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} className={KARTA_SPRAVY} data-rz="odkaz-na-ceny">
      <h2 id={`${id}-nadpis`} className={NADPIS_KARTY}>
        Sadzba DPH a prirážky
      </h2>
      <p className="mt-1 text-sm text-ink-2">Pravidlá cien nových zákaziek – spoločné aj pre každý konfigurátor – sú teraz na jednom mieste.</p>
      <p className="mt-3 rounded-2xl bg-card-2 px-3 py-2.5 text-sm font-semibold">{textPravidielCien(nastavenia.rozpocty)}</p>
      <ButtonLink href={trasaSpravy('ceny')} variant="secondary" size="md" className="mt-3">
        Otvoriť Ceny a prirážky
      </ButtonLink>
    </section>
  )
}

type Polia = { uvod: string; zaver: string; platnostDni: string }

const poliaZ = (t: TextyPonuky): Polia => ({ uvod: t.uvod, zaver: t.zaver, platnostDni: String(t.platnostDni) })

/**
 * Texty ponuky (Koncept 2 §4): úvod nad položkami, záver pod súčtami a platnosť ponuky v dňoch – idú do náhľadu,
 * na obrazovku Ponuka a do PDF. Verzia riadku je spoločná s ostatnými kartami (nastavenia sú jeden riadok), preto ju
 * karta berie od rodiča (`verziaRiadku`) a po uložení mu ju vráti (`onUlozene`).
 */
function KartaTextovPonuky({
  texty,
  verziaRiadku,
  onUlozene,
}: {
  texty: TextyPonuky
  /** aktuálna verzia riadku nastavení (po uložení inej karty sa zmení) */
  verziaRiadku: number
  onUlozene: (t: TextyPonuky) => void
}) {
  const id = useId()
  const [polia, setPolia] = useState<Polia>(() => poliaZ(texty))
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmen = (k: keyof Polia) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setPolia((p) => ({ ...p, [k]: hodnota }))
    setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} className={KARTA_SPRAVY}>
      <h2 id={`${id}-nadpis`} className={NADPIS_KARTY}>
        Texty ponuky
      </h2>
      <p className="mt-1 text-sm text-ink-2">Úvod a záver dostane klient v každej ponuke – v náhľade aj v PDF. Prázdny text sa nevypíše.</p>
      <form
        noValidate
        aria-label="Texty ponuky"
        className="mt-4 grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          if (hlasenie?.druh === 'pracuje') return
          const dni = polia.platnostDni.trim()
          const platnostDni = /^\d+$/.test(dni) ? Number(dni) : Number.NaN
          const vstup = { uvod: polia.uvod, zaver: polia.zaver, platnostDni }
          const v = textyPonukySchema.safeParse(vstup)
          if (!v.success) {
            const noveChyby: Record<string, string> = {}
            for (const i of v.error.issues) {
              const pole = String(i.path[0] ?? '')
              if (!(pole in noveChyby)) noveChyby[pole] = pole === 'platnostDni' ? 'Platnosť ponuky je celé číslo dní od 1 do 365.' : i.message
            }
            setChyby(noveChyby)
            return setHlasenie(null)
          }
          setChyby({})
          setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
          const o = await ulozTextyPonuky(vstup, verziaRiadku)
          if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
          setPolia(poliaZ(o.texty))
          onUlozene(o.texty)
          setHlasenie({ druh: 'ok', text: 'Texty ponuky sú uložené.' })
        }}
      >
        <TextSpravy
          popis="Úvod"
          rows={4}
          value={polia.uvod}
          onChange={zmen('uvod')}
          chyba={chyby.uvod}
          maxLength={10_000}
          placeholder="napr. Ďakujeme za záujem. Na základe obhliadky vám posielame cenovú ponuku…"
          napoveda="Nad položkami ponuky, za názvom."
        />
        <TextSpravy
          popis="Záver"
          rows={4}
          value={polia.zaver}
          onChange={zmen('zaver')}
          chyba={chyby.zaver}
          maxLength={10_000}
          placeholder="napr. Termín realizácie dohodneme po podpise zmluvy…"
          napoveda="Pod súčtami ponuky."
        />
        <PoleSpravy
          popis="Platnosť ponuky"
          jednotka="dní"
          inputMode="numeric"
          value={polia.platnostDni}
          onChange={zmen('platnostDni')}
          chyba={chyby.platnostDni}
          napoveda="Ponuka platí od dátumu vydania, 1 až 365 dní."
          className="max-w-56"
        />
        <RiadokStavu hlasenie={hlasenie} />
        <div>
          <Button type="submit" size="md" aria-disabled={hlasenie?.druh === 'pracuje' || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            Uložiť texty ponuky
          </Button>
        </div>
      </form>
    </section>
  )
}
