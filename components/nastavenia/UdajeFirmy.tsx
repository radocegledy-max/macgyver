'use client'

import { useId, useRef, useState } from 'react'
import { chybyPoli } from '@/components/sprava/ciselniky/spolocne'
import { Button } from '@/components/ui/Button'
import { TRIEDA_STITKU, Pole, TextovePole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { nahrajLogoFirmy, odstranLogoFirmy, ulozUdajeFirmy } from '@/lib/data/nastavenia'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { udajeFirmySchema, type NastaveniaAplikacie, type UdajeFirmy } from '@/lib/nastavenia/vstupy'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { BoxCasti, TeloBoxu } from './spolocne'
import type { Obnovenie } from './texty'
import { PataFormulara } from '@/components/ui/PataFormulara'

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
    <BoxCasti id="udaje-firmy" nadpis="Údaje firmy" popis="Hlavička a päta každej ponuky.">
      <form
        noValidate
        aria-label="Údaje firmy"
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <TeloBoxu>
          <div ref={obal} className="grid gap-5">
            <Pole popis="Názov firmy" value={udaje.nazov} onChange={zmen('nazov')} chyba={chyby.nazov} maxLength={200} autoComplete="organization" />
            <TextovePole popis="Adresa" value={udaje.adresa} onChange={zmen('adresa')} chyba={chyby.adresa} rows={2} maxLength={500} />
            <div className="grid gap-5 sm:grid-cols-3">
              <Pole popis="IČO" value={udaje.ico} onChange={zmen('ico')} chyba={chyby.ico} inputMode="numeric" />
              <Pole popis="DIČ" value={udaje.dic} onChange={zmen('dic')} chyba={chyby.dic} inputMode="numeric" />
              <Pole popis="IČ DPH" value={udaje.icDph} onChange={zmen('icDph')} chyba={chyby.icDph} autoCapitalize="characters" />
            </div>
          </div>
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť údaje firmy" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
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
    <BoxCasti id="logo" nadpis="Logo" popis="V hlavičke ponuky – PNG, JPG alebo SVG do 512 kB.">
      <TeloBoxu>
        <div className="grid min-h-24 place-items-center rounded-xl bg-hlavicka p-3 ramik">
          {n.logo ? (
            // logo z Nastavení ako data: URI (rovnako ako náhľad pre klienta a PDF)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`data:${n.logo.typ};base64,${n.logo.base64}`}
              alt={`Logo firmy${n.firma.nazov ? ` ${n.firma.nazov}` : ''}`}
              data-rz="logo-firmy"
              className="h-16 w-auto max-w-full object-contain"
            />
          ) : (
            <span className="text-sm font-semibold text-ink-2" data-rz="bez-loga">
              Bez loga
            </span>
          )}
        </div>
        <div className="mt-4 flex min-w-0 flex-col gap-1.5">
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
          />
          <span className="text-[13px] font-medium text-ink-2">SVG sa z bezpečnostných dôvodov uloží ako obrázok PNG.</span>
        </div>
        {n.logo && (
          <Button variant="quiet" size="md" disabled={pracuje} onClick={() => void odstran()} className="-ml-2 mt-2">
            Odstrániť logo
          </Button>
        )}
        <RiadokStavu hlasenie={hlasenie} />
      </TeloBoxu>
    </BoxCasti>
  )
}
