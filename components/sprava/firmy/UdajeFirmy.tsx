'use client'

import { useId, useRef, useState } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { chybyPoli } from '@/components/sprava/ciselniky/spolocne'
import { Button } from '@/components/ui/Button'
import { PataFormulara } from '@/components/ui/PataFormulara'
import { TRIEDA_STITKU, Pole, TextovePole } from '@/components/ui/Pole'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { useFocusNaChybu } from '@/components/ui/useFocusNaChybu'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { PoleIcDph } from '@/components/vies/PoleIcDph'
import { nahrajLogoFirmy, odstranLogoFirmy, ulozUdajeFirmy } from '@/lib/data/firmy'
import type { CislovanieFiriem } from '@/lib/firmy/cislovanie'
import { udajeFirmySchema, type Firma, type UdajeFirmy } from '@/lib/firmy/vstupy'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { FORMATY_LOGA } from '@/lib/nastavenia/formaty-loga'
import type { ViesJson } from '@/lib/vies/typy'
import { chybaPredponyVoFormulari, PolePredpony } from './PolePredpony'
import { TEXT_VRATENIA_FIRMY, textUlozeniaFirmy, vetaPlatitela, type Obnovenie } from './texty'

export type PropsCasti = {
  firma: Firma
  onUlozene: (f: Firma) => void
  /** po konflikte súbežnej úpravy: čerstvá firma zo servera */
  onObnov: () => Promise<Obnovenie>
}

const POLIA_FIRMY = ['nazov', 'adresa', 'ico', 'dic', 'icDph'] as const

const rozdielneUdaje = (a: UdajeFirmy, b: UdajeFirmy) => POLIA_FIRMY.some((k) => a[k] !== b[k])

/**
 * Údaje firmy do PDF ponuky (R20): názov, adresa, IČO, DIČ a IČ DPH s overením vo VIES, prepínač **Platiteľ DPH**
 * a **Predpona čísla ponuky** s ukážkou čísla ďalšej ponuky (kolo k10) v jednom formulári. Hlášky pri poliach z tej
 * istej schémy ako na serveri (focus na prvé pole s chybou; predpona inej firmy sa ohlási hneď pri písaní),
 * „Neuložené zmeny“ (aj nové overenie VIES, ktoré sa uloží s údajmi) a pri súbežnej úprave „Načítať znova“. „Použiť
 * názov a adresu“ z VIES vyplní Názov firmy a Adresu (vyplnené inak ukáže rozdiel). Nezmenený formulár prevezme
 * čerstvé údaje, keď ich načíta iná časť stránky. Kolo k24 b-C8: oznam po uložení povie, pre ktoré rozpracované
 * zákazky zmena platí hneď, a „Vrátiť“ uloží predošlé údaje (bez potvrdzovacej otázky).
 */
export function CastUdajovFirmy({ firma: f, onUlozene, onObnov, cislovanie }: PropsCasti & { cislovanie: CislovanieFiriem }) {
  const id = useId()
  const [udaje, setUdaje] = useState<UdajeFirmy>(f.udaje)
  const [vies, setVies] = useState<ViesJson | null>(f.vies)
  const [platitelDph, setPlatitelDph] = useState(f.platitelDph)
  const [predpona, setPredpona] = useState(f.predponaCisla)
  const [chyby, setChyby] = useState<Record<string, string>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLDivElement>()
  const neulozene = (z: Firma) => rozdielneUdaje(udaje, z.udaje) || vies !== z.vies || platitelDph !== z.platitelDph || predpona !== z.predponaCisla
  const zmenene = neulozene(f)
  const chybaPredpony = predpona === f.predponaCisla ? null : chybaPredponyVoFormulari(predpona, cislovanie, f.id)
  // čerstvé údaje zo servera (iná časť načítala znova, obnovenie stránky) prevezme formulár, iba ak v ňom nič nemeníte
  const [zdroj, setZdroj] = useState(f)
  if (f !== zdroj) {
    setZdroj(f)
    if (!neulozene(zdroj)) {
      setUdaje(f.udaje)
      setVies(f.vies)
      setPlatitelDph(f.platitelDph)
      setPredpona(f.predponaCisla)
    }
  }
  const prevezmi = (z: Firma) => {
    setUdaje(z.udaje)
    setVies(z.vies)
    setPlatitelDph(z.platitelDph)
    setPredpona(z.predponaCisla)
  }

  const zrusChybu = (k: string) => {
    if (chyby[k]) setChyby((c) => Object.fromEntries(Object.entries(c).filter(([pole]) => pole !== k)))
  }

  const zmen = (k: keyof UdajeFirmy) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setUdaje((u) => ({ ...u, [k]: hodnota }))
    zrusChybu(k)
  }

  const nacitajZnova = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Načítava sa…' })
    const o = await onObnov()
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    prevezmi(o.firma)
    setChyby({})
    setHlasenie({ druh: 'ok', text: 'Údaje sú načítané znova. Ak treba, zmeny zopakujte.' })
  }

  /** „Vrátiť“ po uložení: predošlé údaje firmy (verzia riadku po uložení). */
  const vrat = async (predosle: Firma, verzia: number) => {
    setHlasenie({ druh: 'pracuje', text: 'Vracia sa…' })
    const o = await ulozUdajeFirmy(f.id, { ...predosle.udaje, vies: predosle.vies, platitelDph: predosle.platitelDph, predponaCisla: predosle.predponaCisla }, verzia)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })
    prevezmi(o.firma)
    onUlozene(o.firma)
    setChyby({})
    setHlasenie({ druh: 'ok', text: TEXT_VRATENIA_FIRMY })
  }

  const uloz = async () => {
    if (hlasenie?.druh === 'pracuje') return
    const vstup = { ...udaje, vies, platitelDph, predponaCisla: predpona }
    const v = udajeFirmySchema.safeParse(vstup)
    if (!v.success || chybaPredpony) {
      setChyby({ ...(v.success ? {} : chybyPoli(v.error)), ...(chybaPredpony ? { predponaCisla: chybaPredpony } : {}) })
      poOdoslani()
      return setHlasenie(null)
    }
    setChyby({})
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const o = await ulozUdajeFirmy(f.id, vstup, f.verziaRiadku)
    if (!o.ok) {
      if (o.pole === 'predponaCisla') {
        setChyby({ predponaCisla: o.sprava })
        poOdoslani()
        return setHlasenie(null)
      }
      return setHlasenie({ druh: 'chyba', text: o.sprava, akcia: o.dovod === 'konflikt' ? { text: 'Načítať znova', onClick: () => void nacitajZnova() } : undefined })
    }
    prevezmi(o.firma)
    onUlozene(o.firma)
    // zmena platí hneď (aj v rozpracovaných ponukách) – namiesto potvrdenia „Vrátiť“ (k24 b-C8)
    const predosle = f
    const zmenena = o.firma.verziaRiadku !== f.verziaRiadku
    setHlasenie({ druh: 'ok', text: textUlozeniaFirmy(o.zakazky), akcia: zmenena ? { text: 'Vrátiť', onClick: () => void vrat(predosle, o.firma.verziaRiadku) } : undefined })
  }

  return (
    <BoxCasti id="udaje-firmy" nadpis="Údaje firmy" popis="Hlavička a päta každej ponuky, DPH a číslo ponuky.">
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
            <div className="grid gap-5 sm:grid-cols-2">
              <Pole popis="IČO" value={udaje.ico} onChange={zmen('ico')} chyba={chyby.ico} inputMode="numeric" />
              <Pole popis="DIČ" value={udaje.dic} onChange={zmen('dic')} chyba={chyby.dic} inputMode="numeric" />
            </div>
            <PoleIcDph
              value={udaje.icDph}
              onChange={(hodnota) => {
                setUdaje((u) => ({ ...u, icDph: hodnota }))
                zrusChybu('icDph')
              }}
              chyba={chyby.icDph}
              vies={vies}
              onVies={setVies}
              nazov={udaje.nazov}
              adresa={udaje.adresa}
              onPouzi={({ nazov, adresa }) => {
                setUdaje((u) => ({ ...u, nazov, adresa }))
                zrusChybu('nazov')
                zrusChybu('adresa')
              }}
              jednoriadkovaAdresa={false}
            />
            <div className="flex items-start justify-between gap-4" data-rz="platitel-dph-firmy">
              <div className="min-w-0">
                <p id={`${id}-platitel`} className={TRIEDA_STITKU}>
                  Platiteľ DPH
                </p>
                <p id={`${id}-platitel-veta`} className="mt-0.5 text-sm font-medium text-ink-2">
                  {vetaPlatitela(platitelDph)}
                </p>
              </div>
              <Prepinac zapnuty={platitelDph} onPrepni={setPlatitelDph} oznacenie={`${id}-platitel`} popis={`${id}-platitel-veta`} rz="platitel-dph" className="-my-2 -mr-2" />
            </div>
            <PolePredpony
              value={predpona}
              onChange={(p) => {
                setPredpona(p)
                zrusChybu('predponaCisla')
              }}
              cislovanie={cislovanie}
              chyba={chyby.predponaCisla ?? chybaPredpony ?? undefined}
              existujuca
              className="sm:max-w-sm"
            />
          </div>
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť údaje firmy" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}

/** Typy, ktoré ponúkne výber súboru (server typ aj tak overí z obsahu súboru). */
const PRIJIMA = 'image/jpeg,image/png,image/webp,image/svg+xml,.jpg,.jpeg,.png,.webp,.svg'

/**
 * Logo firmy do PDF ponuky: náhľad (ako v náhľade pre klienta), nahranie hneď po výbere súboru (SVG a WebP uloží server
 * ako PNG – kolo k24 b-C10) a odstránenie – v ponuke potom bude znova zástupný text.
 */
export function CastLoga({ firma: f, onUlozene, onObnov }: PropsCasti) {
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
    setHlasenie({ druh: 'pracuje', text: s.type === 'image/svg+xml' || s.type === 'image/webp' ? 'Logo sa spracúva…' : 'Logo sa nahráva…' })
    const formular = new FormData()
    formular.set('id', f.id)
    formular.set('logo', s)
    formular.set('verzia', String(f.verziaRiadku))
    const v = await nahrajLogoFirmy(formular)
    if (subor.current) subor.current.value = ''
    setNazovLoga(null)
    if (!v.ok) return chyba(v)
    onUlozene(v.firma)
    setHlasenie({ druh: 'ok', text: 'Logo je uložené.' })
  }

  const odstran = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Logo sa odstraňuje…' })
    const v = await odstranLogoFirmy(f.id, f.verziaRiadku)
    if (!v.ok) return chyba(v)
    onUlozene(v.firma)
    setHlasenie({ druh: 'ok', text: `Logo je odstránené – v ponuke bude znova ${ZASTUPNE.logo}.` })
  }

  return (
    <BoxCasti id="logo" nadpis="Logo" popis={`V hlavičke ponuky – ${FORMATY_LOGA} do 512 kB.`}>
      <TeloBoxu>
        <div className="grid min-h-24 place-items-center rounded-xl bg-hlavicka p-3 ramik">
          {f.logo ? (
            // logo firmy ako data: URI (rovnako ako náhľad pre klienta a PDF)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`data:${f.logo.typ};base64,${f.logo.base64}`}
              alt={`Logo firmy${f.udaje.nazov ? ` ${f.udaje.nazov}` : ''}`}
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
            {f.logo ? 'Nahradiť logo' : 'Nahrať logo'}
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
          <span className="text-[13px] font-medium text-ink-2">SVG (z bezpečnostných dôvodov) a WebP sa uložia ako obrázok PNG.</span>
        </div>
        {f.logo && (
          <Button variant="quiet" size="md" disabled={pracuje} onClick={() => void odstran()} className="-ml-2 mt-2">
            Odstrániť logo
          </Button>
        )}
        <RiadokStavu hlasenie={hlasenie} />
      </TeloBoxu>
    </BoxCasti>
  )
}
