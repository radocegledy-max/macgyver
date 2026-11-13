'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { RiadokZoznamu } from '@/components/ui/RiadokZoznamu'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberPola } from '@/components/ui/Pole'
import type { StavZakazky } from '@/lib/db/typy'
import { eur } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { nazovStavu, potvrdenieStavu, STAVY_ZAKAZKY } from '@/lib/pohlady/evidencia'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { PotvrdenieStavuZakazky, useZmenaStavu, type ZmenaStavu } from './StavZakazky'

/** „2026-003 · Jana Nováková · rozpracovaná“ – číslo, klient (ak je) a stav slovom (predloha Zákaziek). */
export function popisRiadkuZakazky(k: Pick<KartaZakazky, 'cislo' | 'klient' | 'stav'>): string {
  return [k.cislo, k.klient.meno?.trim() || null, nazovStavu(k.stav).toLowerCase()].filter(Boolean).join(' · ')
}

export type RiadokZakazkyProps = {
  karta: KartaZakazky
  /** rola smie meniť stav a archivovať (Admin, Rozpočtár) */
  upravy: boolean
  /** klik na riadok: aktivuje zákazku a otvorí krok 1 */
  onOtvor: () => void
  zaneprazdnena: boolean
  onHlasenie: (h: Hlasenie | null) => void
  /** archivovať (doterajšia akcia so „Vrátiť“ v hláške) */
  onArchivuj: () => void
}

/**
 * Riadok zoznamu Zákaziek (Koncept 3 §4.1, predloha `.zr`): názov, pod ním číslo · klient · stav slovom, vpravo suma
 * bez DPH a šípka. Klik otvorí zákazku (aktivuje ju a otvorí krok 1). Akcie riadku sú v ponuke ⋯: Údaje a verzie
 * (detail zákazky), Zmeniť stav (dialóg s doterajšími potvrdeniami – odoslanie verzie, nová verzia) a Archivovať.
 * Rola Len na čítanie má v ponuke iba Údaje a verzie.
 */
export function RiadokZakazky({ karta: k, upravy, onOtvor, zaneprazdnena, onHlasenie, onArchivuj }: RiadokZakazkyProps) {
  const [stav, setStav] = useState(false)
  const polozky: PolozkaPonuky[] = [
    { druh: 'odkaz', text: 'Údaje a verzie', href: TRASY.zakazka(k.id), rz: 'udaje-zakazky' },
    ...(upravy
      ? ([
          { text: 'Zmeniť stav', onClick: () => setStav(true), rz: 'zmenit-stav' },
          // archivácia sa dá vrátiť („Vrátiť“ v hláške, „Obnoviť“ v archíve) – nie je nebezpečná, bez červenej
          { text: 'Archivovať', onClick: onArchivuj, rz: 'archivovat' },
        ] satisfies PolozkaPonuky[])
      : []),
  ]
  return (
    <>
      <RiadokZoznamu
        nazov={k.nazov}
        popis={<span data-rz="popis-zakazky">{popisRiadkuZakazky(k)}</span>}
        vpravo={k.bezDph === null ? '—' : eur(k.bezDph)}
        onClick={onOtvor}
        disabled={zaneprazdnena}
        aktualny={k.aktivna}
        liProps={{ 'data-zakazka': k.id, 'data-stav': k.stav }}
        akcie={<PonukaAkcii nazov={`Akcie – ${k.nazov}`} polozky={polozky} rz="akcie-zakazky" />}
      />
      {stav && <ZmenaStavuZakazky karta={k} onZavri={() => setStav(false)} onHlasenie={onHlasenie} />}
    </>
  )
}

/**
 * Dialóg „Zmeniť stav“: výber stavu a Uložiť. Voľná zmena sa uloží hneď (dialóg sa zavrie); kde je zmena nevratná
 * vo vzťahu k verzii, ukáže sa doterajšie potvrdenie (`PotvrdenieStavuZakazky`) a dialóg sa zavrie až po voľbe.
 * Hláška o výsledku ide do riadku stavu Zákaziek.
 */
function ZmenaStavuZakazky({ karta, onZavri, onHlasenie }: { karta: KartaZakazky; onZavri: () => void; onHlasenie: (h: Hlasenie | null) => void }) {
  const zmena = useZmenaStavu(karta, onHlasenie)
  const [ciel, setCiel] = useState<StavZakazky>(karta.stav)
  const vDialogu: ZmenaStavu = {
    ...zmena,
    potvrd: (krok) => {
      zmena.potvrd(krok)
      onZavri()
    },
  }
  return (
    <Dialog otvoreny onZavri={onZavri} nadpis="Zmeniť stav zákazky" popis={karta.nazov} rz="zmena-stavu">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          if (ciel === karta.stav) return onZavri()
          const druh = potvrdenieStavu(ciel, karta.odoslana, karta.verziaId !== null)
          zmena.vyber(ciel)
          if (!druh) onZavri()
        }}
      >
        <VyberPola popis="Stav" value={ciel} onChange={(e) => setCiel(e.currentTarget.value as StavZakazky)} data-autofocus="" data-rz="stav-zakazky">
          {STAVY_ZAKAZKY.map((s) => (
            <option key={s.kluc} value={s.kluc}>
              {s.nazov}
            </option>
          ))}
        </VyberPola>
        <PotvrdenieStavuZakazky z={karta} zmena={vDialogu} />
        <div className="mt-6 flex flex-wrap gap-3">
          <Button type="submit" disabled={zmena.pracuje}>
            Uložiť stav
          </Button>
          <Button variant="quiet" onClick={onZavri}>
            Zrušiť
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
