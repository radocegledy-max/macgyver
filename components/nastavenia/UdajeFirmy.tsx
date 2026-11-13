'use client'

import { useId, useRef, useState } from 'react'
import { chybyPoli, PoleSpravy, TextSpravy } from '@/components/sprava/ciselniky/spolocne'
import { CastSpravy, FormularSpravy, PataFormulara } from '@/components/sprava/prvky'
import { Button } from '@/components/ui/Button'
import { TRIEDA_STITKU } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { nahrajLogoFirmy, odstranLogoFirmy, ulozUdajeFirmy } from '@/lib/data/nastavenia'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { udajeFirmySchema, type NastaveniaAplikacie, type UdajeFirmy } from '@/lib/nastavenia/vstupy'
import type { Obnovenie } from './texty'
import { useFocusNaChybu } from './useFocusNaChybu'

type PropsCasti = {
  nastavenia: NastaveniaAplikacie
  onUlozene: (n: NastaveniaAplikacie) => void
  /** po konflikte súbežnej úpravy: čerstvé nastavenia zo servera */
  onObnov: () => Promise<Obnovenie>
}

const POLIA_FIRMY = ['nazov', 'adresa', 'ico', 'dic', 'icDph'] as const

/**
 * Údaje firmy do PDF ponuky (R20): názov, adresa, IČO, DIČ a IČ DPH v jednom formulári. Hlášky pri poliach z tej istej
 * schémy ako na serveri (focus na prvé pole s chybou), „Neuložené zmeny“ a pri súbežnej úprave „Načítať znova“.
 * Nezmenený formulár prevezme čerstvé údaje, keď ich načíta iná časť stránky.
 */
export function CastUdajovFirmy({ nastavenia: n, onUlozene, onObnov }: PropsCasti) {
  const [udaje, setUdaje] = useState<UdajeFirmy>(n.firma)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const zmenene = POLIA_FIRMY.some((k) => udaje[k] !== n.firma[k])
  // čerstvé údaje zo servera (iná časť načítala znova, obnovenie stránky) prevezme formulár, iba ak v ňom nič nemeníte
  const [zdroj, setZdroj] = useState(n.firma)
  if (n.firma !== zdroj) {
    setZdroj(n.firma)
    if (!POLIA_FIRMY.some((k) => udaje[k] !== zdroj[k])) setUdaje(n.firma)
  }

  const zmen = (k: keyof UdajeFirmy) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setUdaje((u) => ({ ...u, [k]: hodnota }))
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const nacitajZnova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const o = await onObnov()
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setUdaje(o.nastavenia.firma)
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Údaje sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  const uloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    const v = udajeFirmySchema.safeParse(udaje)
    if (!v.success) {
      setChyby(chybyPoli(v.error))
      poOdoslani()
      return setHlasenie(null)
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozUdajeFirmy(udaje, n.verziaRiadku)
    if (!o.ok) {
      return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })
    }
    setUdaje(o.nastavenia.firma)
    onUlozene(o.nastavenia)
    setHlasenie({ druh: 'ok', text: 'Údaje firmy sú uložené. Nové PDF ponuky ich už obsahuje.' })
  }

  return (
    <CastSpravy id="udaje-firmy" nadpis="Údaje firmy" popis="Hlavička a päta každej ponuky.">
      <FormularSpravy
        aria-label="Údaje firmy"
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <div ref={obal} className="grid gap-5">
          <PoleSpravy popis="Názov firmy" value={udaje.nazov} onChange={zmen('nazov')} chyba={chyby.nazov} maxLength={200} autoComplete="organization" />
          <TextSpravy popis="Adresa" value={udaje.adresa} onChange={zmen('adresa')} chyba={chyby.adresa} rows={2} maxLength={500} />
          <div className="grid gap-5 sm:grid-cols-3">
            <PoleSpravy popis="IČO" value={udaje.ico} onChange={zmen('ico')} chyba={chyby.ico} inputMode="numeric" />
            <PoleSpravy popis="DIČ" value={udaje.dic} onChange={zmen('dic')} chyba={chyby.dic} inputMode="numeric" />
            <PoleSpravy popis="IČ DPH" value={udaje.icDph} onChange={zmen('icDph')} chyba={chyby.icDph} autoCapitalize="characters" />
          </div>
        </div>
        <PataFormulara tlacidlo="Uložiť údaje firmy" variant="secondary" hlasenie={hlasenie} zmenene={zmenene} />
      </FormularSpravy>
    </CastSpravy>
  )
}

/** Typy, ktoré ponúkne výber súboru (server typ aj tak overí z obsahu súboru). */
const PRIJIMA = 'image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg'

/**
 * Logo do PDF ponuky: náhľad (ako v náhľade pre klienta), nahranie hneď po výbere súboru (SVG uloží server ako PNG)
 * a odstránenie – v ponuke potom bude znova zástupný text.
 */
export function CastLoga({ nastavenia: n, onUlozene, onObnov }: PropsCasti) {
  const id = useId()
  const subor = useRef<HTMLInputElement>(null)
  const [nazovLoga, setNazovLoga] = useState<string | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const chyba = (o: { sprava: string; dovod: string }) =>
    setHlasenie({
      druh: 'chyba',
      text: o.sprava,
      akcia:
        o.dovod === 'konflikt'
          ? {
              text: 'Načítať znova',
              onClick: () =>
                void onObnov().then((v) => setHlasenie(v.ok ? { druh: 'ok', text: 'Údaje sú načítané znova. Logo nahrajte ešte raz.' } : { druh: 'chyba', text: v.sprava })),
            }
          : undefined,
    })

  const nahraj = async (s: File) => {
    setHlasenie({ druh: 'pracuje', text: s.type === 'image/svg+xml' ? 'Logo sa spracúva…' : 'Logo sa nahráva…' })
    const f = new FormData()
    f.set('logo', s)
    f.set('verzia', String(n.verziaRiadku))
    const v = await nahrajLogoFirmy(f)
    if (subor.current) subor.current.value = ''
    setNazovLoga(null)
    if (!v.ok) return chyba(v)
    onUlozene(v.nastavenia)
    setHlasenie({ druh: 'ok', text: 'Logo je uložené.' })
  }

  const odstran = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Logo sa odstraňuje…' })
    const v = await odstranLogoFirmy(n.verziaRiadku)
    if (!v.ok) return chyba(v)
    onUlozene(v.nastavenia)
    setHlasenie({ druh: 'ok', text: `Logo je odstránené – v ponuke bude znova ${ZASTUPNE.logo}.` })
  }

  return (
    <CastSpravy id="logo" nadpis="Logo" popis="V hlavičke ponuky. PNG, JPG alebo SVG do 512 kB – SVG sa z bezpečnostných dôvodov uloží ako obrázok PNG.">
      <div className="flex max-w-2xl flex-wrap items-center gap-x-5 gap-y-4">
        {n.logo ? (
          // logo z Nastavení ako data: URI (rovnako ako náhľad pre klienta a PDF)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`data:${n.logo.typ};base64,${n.logo.base64}`}
            alt={`Logo firmy${n.firma.nazov ? ` ${n.firma.nazov}` : ''}`}
            data-rz="logo-firmy"
            className="h-16 w-auto max-w-48 object-contain"
          />
        ) : (
          <span className="grid h-16 w-48 shrink-0 place-items-center rounded-xl bg-card-2 text-sm text-ink-2" data-rz="bez-loga">
            Bez loga
          </span>
        )}
        <div className="min-w-0 flex-[1_1_16rem]">
          <label htmlFor={`${id}-logo`} className={TRIEDA_STITKU}>
            {n.logo ? 'Nahradiť logo' : 'Nahrať logo'}
          </label>
          <VyberSuboru
            ref={subor}
            id={`${id}-logo`}
            accept={PRIJIMA}
            disabled={pracuje}
            nazovSuboru={nazovLoga}
            onChange={(e) => {
              const s = e.currentTarget.files?.[0]
              setNazovLoga(s?.name ?? null)
              if (s) void nahraj(s)
            }}
            className="mt-1.5"
          />
        </div>
      </div>
      {n.logo && (
        <Button variant="secondary" size="md" disabled={pracuje} onClick={() => void odstran()} className="mt-4">
          Odstrániť logo
        </Button>
      )}
      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />
    </CastSpravy>
  )
}
