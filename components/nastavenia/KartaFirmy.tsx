'use client'

import { useId, useRef, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { VyberSuboru } from '@/components/ui/VyberSuboru'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { nahrajLogoFirmy, odstranLogoFirmy, ulozUdajeFirmy } from '@/lib/data/nastavenia'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { chybajuceUdajeFirmy, type NastaveniaAplikacie, type UdajeFirmy } from '@/lib/nastavenia/vstupy'
import { KARTA_SPRAVY, NADPIS_KARTY, Pole, PoleTextu, Upozornenie } from './spolocne'

export type KartaFirmyProps = {
  nastavenia: NastaveniaAplikacie
  onUlozene: (n: NastaveniaAplikacie) => void
  /** aktívna zákazka pre ukážkové PDF; null = žiadna zákazka */
  ukazkovePdf: { zakazka: string; verzia: number } | null
}

/** Typy, ktoré ponúkne výber súboru (server typ aj tak overí z obsahu súboru). */
const PRIJIMA = 'image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg'

/**
 * Údaje firmy do PDF ponuky (PROMPT bod 0.4, R20): názov, adresa, IČO, DIČ, IČ DPH a logo. Kým údaj chýba, PDF aj
 * náhľad pre klienta ukazujú zástupný text – karta vymenuje, ktoré ešte chýbajú, a ponúkne ukážkové PDF aktívnej
 * zákazky. Logo sa nahrá hneď po výbere súboru (náhľad ako v náhľade pre klienta, Main:1756), SVG uloží server ako PNG.
 */
export function KartaFirmy({ nastavenia: n, onUlozene, ukazkovePdf }: KartaFirmyProps) {
  const id = useId()
  const [udaje, setUdaje] = useState<UdajeFirmy>(n.firma)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [hlasenieLoga, setHlasenieLoga] = useState<Hlasenie | null>(null)
  const subor = useRef<HTMLInputElement>(null)
  const [nazovLoga, setNazovLoga] = useState<string | null>(null)
  const chybaju = chybajuceUdajeFirmy(n)
  const pracuje = hlasenie?.druh === 'pracuje' || hlasenieLoga?.druh === 'pracuje'
  const zmen = (k: keyof UdajeFirmy) => (e: { currentTarget: { value: string } }) => {
    const hodnota = e.currentTarget.value
    setUdaje((u) => ({ ...u, [k]: hodnota }))
  }

  const uloz = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await ulozUdajeFirmy(udaje, n.verziaRiadku)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setUdaje(v.nastavenia.firma)
    onUlozene(v.nastavenia)
    setHlasenie({ druh: 'ok', text: 'Údaje firmy sú uložené. Nové PDF ponuky ich už obsahuje.' })
  }

  const nahraj = async (s: File) => {
    setHlasenieLoga({ druh: 'pracuje', text: s.type === 'image/svg+xml' ? 'Logo sa spracúva…' : 'Logo sa nahráva…' })
    const f = new FormData()
    f.set('logo', s)
    f.set('verzia', String(n.verziaRiadku))
    const v = await nahrajLogoFirmy(f)
    if (subor.current) subor.current.value = ''
    setNazovLoga(null)
    if (!v.ok) return setHlasenieLoga({ druh: 'chyba', text: v.sprava })
    onUlozene(v.nastavenia)
    setHlasenieLoga({ druh: 'ok', text: 'Logo je uložené.' })
  }

  const odstran = async () => {
    setHlasenieLoga({ druh: 'pracuje', text: 'Logo sa odstraňuje…' })
    const v = await odstranLogoFirmy(n.verziaRiadku)
    if (!v.ok) return setHlasenieLoga({ druh: 'chyba', text: v.sprava })
    onUlozene(v.nastavenia)
    setHlasenieLoga({ druh: 'ok', text: `Logo je odstránené – v ponuke bude znova ${ZASTUPNE.logo}.` })
  }

  return (
    <section data-pcard aria-labelledby={`${id}-nadpis`} className={KARTA_SPRAVY}>
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <h2 id={`${id}-nadpis`} className={`${NADPIS_KARTY} py-2.5`}>
          Údaje firmy do PDF ponuky
        </h2>
        {ukazkovePdf && (
          <a href="/api/export/pdf" className={buttonClass({ variant: 'link', size: 'tight', className: '-mr-2' })}>
            <Icon name="sipkaDole" size={14} strokeWidth={2.4} />
            Ukážkové PDF
          </a>
        )}
      </div>
      <p className="text-sm text-ink-2">
        Hlavička a päta každej ponuky. Kým údaj chýba, PDF aj náhľad pre klienta ukazujú zástupný text.
        {ukazkovePdf
          ? ` Ukážkové PDF je ponuka zákazky ${ukazkovePdf.zakazka} (verzia ${ukazkovePdf.verzia}).`
          : ' Ukážkové PDF bude k dispozícii, keď bude v aplikácii aspoň jedna zákazka.'}
      </p>

      <div role="status" className="mt-3">
        {chybaju.length > 0 ? (
          <Upozornenie>
            <p>V ponuke zatiaľ ostáva:</p>
            <ul aria-label="Chýbajúce údaje firmy" className="mt-1.5 flex flex-wrap gap-1.5">
              {chybaju.map((t) => (
                <li key={t} className="inline-flex h-6 items-center rounded-md bg-card px-1.5 text-xs font-semibold text-warn-ink">
                  {t}
                </li>
              ))}
            </ul>
          </Upozornenie>
        ) : (
          <Badge tone="profit" size="md" as="p">
            Všetky údaje firmy sú vyplnené
          </Badge>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        {n.logo ? (
          // logo z Nastavení ako data: URI (rovnako ako náhľad pre klienta a PDF)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`data:${n.logo.typ};base64,${n.logo.base64}`}
            alt={`Logo firmy${n.firma.nazov ? ` ${n.firma.nazov}` : ''}`}
            data-rz="logo-firmy"
            className="h-14 w-auto max-w-44 object-contain"
          />
        ) : (
          <span className="grid h-14 w-44 place-items-center rounded-xl border-2 border-dashed border-line text-sm font-semibold text-ink-2">
            {ZASTUPNE.logo}
          </span>
        )}
        <div className="min-w-0 flex-1 basis-56">
          <label htmlFor={`${id}-logo`} className="block text-xs text-ink-2">
            {n.logo ? 'Nahradiť logo' : 'Nahrať logo'}
          </label>
          <VyberSuboru
            ref={subor}
            id={`${id}-logo`}
            accept={PRIJIMA}
            disabled={pracuje}
            nazovSuboru={nazovLoga}
            aria-describedby={`${id}-logo-n`}
            onChange={(e) => {
              const s = e.currentTarget.files?.[0]
              setNazovLoga(s?.name ?? null)
              if (s) void nahraj(s)
            }}
            className="mt-1"
          />
          <p id={`${id}-logo-n`} className="mt-1 text-xs text-ink-2">
            PNG, JPG alebo SVG do 512 kB. SVG sa z bezpečnostných dôvodov uloží ako obrázok PNG.
          </p>
        </div>
        {n.logo && (
          <Button variant="secondary" size="md" disabled={pracuje} onClick={() => void odstran()}>
            Odstrániť logo
          </Button>
        )}
      </div>
      <RiadokStavu hlasenie={hlasenieLoga} />

      <form
        noValidate
        aria-label="Údaje firmy"
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <div className="grid gap-3 md:grid-cols-3">
          <Pole popis="Názov firmy" value={udaje.nazov} onChange={zmen('nazov')} placeholder={ZASTUPNE.nazovFirmy} maxLength={200} className="md:col-span-3" />
          <PoleTextu
            popis="Adresa"
            value={udaje.adresa}
            onChange={zmen('adresa')}
            placeholder={ZASTUPNE.adresaFirmy}
            rows={2}
            maxLength={500}
            className="md:col-span-3"
          />
          <Pole popis="IČO" value={udaje.ico} onChange={zmen('ico')} placeholder={ZASTUPNE.ico} inputMode="numeric" />
          <Pole popis="DIČ" value={udaje.dic} onChange={zmen('dic')} placeholder={ZASTUPNE.dic} inputMode="numeric" />
          <Pole popis="IČ DPH" value={udaje.icDph} onChange={zmen('icDph')} placeholder={ZASTUPNE.icDph} autoCapitalize="characters" />
        </div>
        <RiadokStavu hlasenie={hlasenie} />
        <div className="mt-3">
          <Button type="submit" size="md" disabled={pracuje}>
            Uložiť údaje firmy
          </Button>
        </div>
      </form>
    </section>
  )
}
