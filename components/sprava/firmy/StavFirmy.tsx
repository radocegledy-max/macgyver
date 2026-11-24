'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { Chip, type ChipTone } from '@/components/ui/Chip'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { nastavAktivnuFirmu, nastavPredvolenuFirmu, vytvorKopiuFirmy, zmazFirmu } from '@/lib/data/firmy'
import { nazovFirmy, type Firma } from '@/lib/firmy/vstupy'
import { trasaFirmy, trasaSpravy } from '@/lib/pohlady/sprava'
import { dovodNeodstranenia, STITOK_STAVU, stavFirmy, textPouzitia, VETA_STAVU, type Obnovenie, type StavFirmy as Stav } from './texty'

export const TON_STAVU: Readonly<Record<Stav, ChipTone>> = { predvolena: 'accent', aktivna: 'uspech', neaktivna: 'neutral' }

/** Tlačidlá bloku v úzkom stĺpci (od 1 280 px cez celú šírku stĺpca, pod ním vedľa seba). */
const TLACIDLO = 'xl:w-full aria-disabled:cursor-default aria-disabled:opacity-50'

export type StavFirmyProps = {
  firma: Firma
  /** počet všetkých firiem – 1 = jediná firma (blok iba s „Vytvoriť kópiu“, bez otázky na predvolenú) */
  pocetFiriem: number
  onUlozene: (f: Firma) => void
  onObnov: () => Promise<Obnovenie>
}

/**
 * Blok Stav pri úprave firmy (úzky stĺpec vpravo pod Ukážkou ponuky). S **jedinou firmou** iba veta a „Vytvoriť
 * kópiu“ (žiadna otázka na predvolenú ani deaktiváciu). S viacerými: štítok stavu s vetou, koľko zákaziek firmu má,
 * „Nastaviť ako predvolenú“ (aktívna, nie predvolená), Deaktivovať / Aktivovať (nie predvolená), „Vytvoriť kópiu“
 * (otvorí kópiu) a „Odstrániť“ s potvrdením – iba nepoužitá, nie predvolená ani posledná; inak tichá veta prečo.
 * Zmeny sú bez potvrdzovania (vratné), iba odstránenie sa potvrdzuje. Súbežná úprava ponúkne „Načítať znova“.
 */
export function StavFirmy({ firma: f, pocetFiriem, onUlozene, onObnov }: StavFirmyProps) {
  const router = useRouter()
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [mazanie, setMazanie] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const jedina = pocetFiriem <= 1
  const stav = stavFirmy(f)
  const dovod = dovodNeodstranenia(f, pocetFiriem)
  const nazov = nazovFirmy(f)

  const chyba = (o: { sprava: string; dovod: string }) =>
    setHlasenie({
      druh: 'chyba',
      text: o.sprava,
      akcia:
        o.dovod === 'konflikt'
          ? {
              text: 'Načítať znova',
              onClick: () => void onObnov().then((v) => setHlasenie(v.ok ? { druh: 'ok', text: 'Údaje sú načítané znova. Ak treba, zmenu zopakujte.' } : { druh: 'chyba', text: v.sprava })),
            }
          : undefined,
    })

  const predvolena = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await nastavPredvolenuFirmu(f.id)
    if (!v.ok) return chyba(v)
    const nova = v.firmy.find((x) => x.id === f.id)
    if (nova) onUlozene(nova)
    setHlasenie({ druh: 'ok', text: `Firma „${nazov}“ je predvolená – dostane ju každá nová zákazka.` })
  }

  const prepniAktivnu = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await nastavAktivnuFirmu(f.id, !f.aktivna, f.verziaRiadku)
    if (!v.ok) return chyba(v)
    onUlozene(v.firma)
    setHlasenie({ druh: 'ok', text: v.firma.aktivna ? 'Firma je znova aktívna.' : 'Firma je deaktivovaná – novým zákazkám sa neponúka.' })
  }

  const kopia = async () => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa kópia…' })
    const v = await vytvorKopiuFirmy(f.id)
    if (!v.ok) return chyba(v)
    router.push(`${trasaFirmy(v.firma.id)}?nova=kopia`)
  }

  const zmaz = async () => {
    setMazanie(false)
    setHlasenie({ druh: 'pracuje', text: 'Odstraňuje sa…' })
    const v = await zmazFirmu(f.id)
    if (!v.ok) return chyba(v)
    router.push(`${trasaSpravy('firma')}?odstranena=${encodeURIComponent(nazov)}`)
  }

  return (
    <BoxCasti id="stav" nadpis="Stav" data-rz="stav-firmy">
      <TeloBoxu>
        {jedina ? (
          <p className="text-[14px] font-medium text-ink">Všetky ponuky vystavuje táto firma.</p>
        ) : (
          <>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-medium text-ink">
              <Chip tone={TON_STAVU[stav]} data-rz="stitok-stavu">
                {STITOK_STAVU[stav]}
              </Chip>
              {VETA_STAVU[stav]}
            </p>
            <p className="mt-1.5 text-[13px] font-medium text-ink-2">{textPouzitia(f.pocetZakaziek)}</p>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2 xl:flex-col">
          {!jedina && stav === 'aktivna' && (
            <Button variant="secondary" aria-disabled={pracuje || undefined} onClick={() => void predvolena()} className={TLACIDLO}>
              Nastaviť ako predvolenú
            </Button>
          )}
          {!jedina && !f.predvolena && (
            <Button variant="secondary" aria-disabled={pracuje || undefined} onClick={() => void prepniAktivnu()} className={TLACIDLO}>
              {f.aktivna ? 'Deaktivovať' : 'Aktivovať'}
            </Button>
          )}
          <Button variant="secondary" aria-disabled={pracuje || undefined} onClick={() => void kopia()} className={TLACIDLO}>
            Vytvoriť kópiu
          </Button>
          {!jedina && dovod === null && (
            <Button
              variant="quiet"
              onClick={() => {
                if (!pracuje) setMazanie(true)
              }}
              className={TLACIDLO}
            >
              Odstrániť
            </Button>
          )}
        </div>
        {(jedina || dovod) && (
          <p className="mt-2.5 text-[13px] font-medium text-ink-2" data-rz="veta-stavu">
            {jedina ? 'Kópia prevezme údaje, logo aj texty ponuky – potom stačí zmeniť, čím sa firmy líšia.' : dovod}
          </p>
        )}
        {mazanie && (
          <Potvrdenie
            otazka={`Odstrániť firmu „${nazov}“?`}
            popis="Odstránenie sa nedá vrátiť. V histórii zmien ostane záznam."
            onZrus={() => setMazanie(false)}
            className="mt-3"
            triedaOtazky="wrap-break-word"
          >
            <Button size="md" autoFocus onClick={() => void zmaz()}>
              Odstrániť
            </Button>
            <Button variant="secondary" size="md" onClick={() => setMazanie(false)}>
              Zrušiť
            </Button>
          </Potvrdenie>
        )}
        <RiadokStavu hlasenie={hlasenie} />
      </TeloBoxu>
    </BoxCasti>
  )
}
