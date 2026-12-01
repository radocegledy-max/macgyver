'use client'

import { useState } from 'react'
import { Chip, type ChipTone } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { RIADOK_CIN, TABULKA_NAD_RIADKOM, TabulkaBunka, TabulkaRiadok } from '@/components/ui/Tabulka'
import { jeVzorFirmy, STITOK_VZORU } from '@/lib/data/vzor'
import type { StavZakazky } from '@/lib/db/typy'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { nazovStavu, rozpracovanaVerzia } from '@/lib/pohlady/evidencia'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { DialogZmenyStavu } from './StavZakazky'

/** „2026-003 · Jana Nováková“ – číslo a klient (ak je) pod názvom zákazky. */
export function popisRiadkuZakazky(k: Pick<KartaZakazky, 'cislo' | 'klient'>): string {
  return [k.cislo, k.klient.meno?.trim() || null].filter(Boolean).join(' · ')
}

/** Tón štítku stavu zákazky (Vzhľad B §4.1): rozpracovaná akcentom, odoslaná upozornením, schválená a realizácia úspechom, ukončená neutrálne. */
const TON_STAVU: Record<StavZakazky, ChipTone> = {
  rozpracovane: 'accent',
  odoslane: 'upozornenie',
  schvalene: 'uspech',
  realizacia: 'uspech',
  ukoncene: 'neutral',
}

/**
 * Štítok stavu zákazky („rozpracovaná“) – Zákazky, údaje zákazky. `verzia` = rozpracovaná nová verzia odoslanej zákazky
 * („rozpracovaná v2“, `rozpracovanaVerzia`) – tichý text za štítkom (kolo k20 C11).
 */
export function StitokStavu({ stav, verzia = null, className }: { stav: StavZakazky; verzia?: string | null; className?: string }) {
  const stitok = (
    <Chip tone={TON_STAVU[stav]} data-rz="stav-zakazky" data-stav={stav} className={verzia ? undefined : className}>
      {nazovStavu(stav).toLowerCase()}
    </Chip>
  )
  if (!verzia) return stitok
  return (
    <span className={cx('flex flex-wrap items-center gap-x-1.5 gap-y-0.5', className)}>
      {stitok}
      <span data-rz="rozpracovana-verzia" className="whitespace-nowrap text-[13px] font-medium text-ink-2">
        · {verzia}
      </span>
    </span>
  )
}

export type RiadokZakazkyProps = {
  karta: KartaZakazky
  /** rola smie meniť stav (Admin, Rozpočtár) */
  upravy: boolean
  /** smie zákazku archivovať (vzor firmy iba správca – kolo k24 a-A2); bez údaja ako `upravy` */
  archivovat?: boolean
  /** klik na riadok: aktivuje zákazku a otvorí ju tam, kde pokračovať (`cielOtvorenia`) */
  onOtvor: () => void
  zaneprazdnena: boolean
  onHlasenie: (h: Hlasenie | null) => void
  /** archivovať (doterajšia akcia so „Vrátiť“ v hláške) */
  onArchivuj: () => void
  /** v aplikácii je viac firiem (kolo k9) – stĺpec Firma (na mobile tichý riadok pod stavom) */
  sFirmou?: boolean
}

/**
 * Riadok tabuľky Zákaziek (Vzhľad B §4.1): Zákazka (názov, pod ním číslo · klient), Stav (štítok), Suma bez DPH,
 * Posledná zmena, ⋯. **Celý riadok otvára zákazku** – čin je tlačidlo s názvom v prvej bunke s neviditeľnou plochou cez
 * riadok (`RIADOK_CIN`); aktivuje zákazku a otvorí ju (s ocenenými položkami Ponuka, inak krok 1). Akcie v ponuke ⋯:
 * Údaje a verzie, Zmeniť stav (dialóg s doterajšími potvrdeniami) a Archivovať. Rola Len na čítanie má v ponuke iba
 * Údaje a verzie. Pod 768 px je stav pod názvom a posledná zmena sa nezobrazuje. Pri viacerých firmách (kolo k9) je za
 * názvom tichý stĺpec Firma (firma, ktorá ponuku vystavuje); pod 768 px je firma tichým riadkom pod štítkom stavu.
 * Vzor firmy má pod názvom tichý štítok „vzor firmy“ (kolo k24 a-A2); Archivovať je v ponuke iba s `archivovat`.
 */
export function RiadokZakazky({ karta: k, upravy, archivovat = upravy, onOtvor, zaneprazdnena, onHlasenie, onArchivuj, sFirmou = false }: RiadokZakazkyProps) {
  const [stav, setStav] = useState(false)
  const vzor = jeVzorFirmy(k.id)
  const polozky: PolozkaPonuky[] = [
    { druh: 'odkaz', text: 'Údaje a verzie', href: TRASY.zakazka(k.id), rz: 'udaje-zakazky' },
    ...(upravy ? ([{ text: 'Zmeniť stav', onClick: () => setStav(true), rz: 'zmenit-stav' }] satisfies PolozkaPonuky[]) : []),
    // archivácia sa dá vrátiť („Vrátiť“ v hláške, „Obnoviť“ v archíve) – nie je nebezpečná, bez červenej
    ...(archivovat ? ([{ text: 'Archivovať', onClick: onArchivuj, rz: 'archivovat' }] satisfies PolozkaPonuky[]) : []),
  ]
  const [kedy, kto] = k.zmenene.split(' · ')
  return (
    <TabulkaRiadok aktivny data-zakazka={k.id} data-stav={k.stav} className={zaneprazdnena ? 'cursor-progress' : undefined}>
      <TabulkaBunka>
        <button
          type="button"
          onClick={onOtvor}
          disabled={zaneprazdnena}
          aria-current={k.aktivna ? 'true' : undefined}
          className={cx(RIADOK_CIN, 'flex min-h-11 w-full min-w-0 flex-col justify-center disabled:cursor-progress')}
        >
          <span className="block text-[15px] font-bold leading-snug text-ink [overflow-wrap:anywhere]">{k.nazov}</span>
          <span data-rz="popis-zakazky" className="block text-sm font-medium text-ink-2 num">
            {popisRiadkuZakazky(k)}
          </span>
        </button>
        {vzor && (
          <Chip tone="neutral" data-rz="stitok-vzoru" className="mt-1">
            {STITOK_VZORU}
          </Chip>
        )}
        <StitokStavu stav={k.stav} verzia={rozpracovanaVerzia(k)} className="mt-1.5 md:hidden" />
        {sFirmou && (
          // úzky stĺpec na mobile: firma v jednom riadku (celý názov ostáva v texte riadku)
          <span data-rz="firma-zakazky-mobil" className="mt-1 block truncate text-[13px] font-medium text-ink-2 md:hidden">
            {k.firma.nazov}
          </span>
        )}
      </TabulkaBunka>
      {sFirmou && (
        <TabulkaBunka data-rz="firma-zakazky" className="hidden text-sm font-medium text-ink-2 [overflow-wrap:anywhere] md:table-cell">
          {k.firma.nazov}
        </TabulkaBunka>
      )}
      <TabulkaBunka className="hidden md:table-cell">
        <StitokStavu stav={k.stav} verzia={rozpracovanaVerzia(k)} />
      </TabulkaBunka>
      <TabulkaBunka cislo className="text-[15px] font-extrabold">
        {k.bezDph === null ? <span className="font-medium text-ink-2">—</span> : eur(k.bezDph)}
      </TabulkaBunka>
      <TabulkaBunka className="hidden text-sm font-medium text-ink-2 lg:table-cell">
        <span className="block whitespace-nowrap text-ink num">{kedy}</span>
        {kto && <span className="block">{kto}</span>}
      </TabulkaBunka>
      <TabulkaBunka className="w-14 pl-0 last:pr-2.5">
        <PonukaAkcii nazov={`Ďalšie akcie – ${k.nazov}`} polozky={polozky} rz="akcie-zakazky" className={TABULKA_NAD_RIADKOM} />
        {stav && <DialogZmenyStavu karta={k} onZavri={() => setStav(false)} onHlasenie={onHlasenie} />}
      </TabulkaBunka>
    </TabulkaRiadok>
  )
}
