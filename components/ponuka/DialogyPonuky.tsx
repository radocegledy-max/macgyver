'use client'

import { useId, useRef, useState } from 'react'
import { Pole } from '@/components/modul/Pole'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { NumberInput } from '@/components/ui/NumberInput'
import { TRIEDA_POLA, TRIEDA_STITKU } from '@/components/ui/Pole'
import { Prepinac } from '@/components/ui/Prepinac'
import { cx } from '@/components/ui/cx'
import { UpravaZakazky, type FokusUpravy } from '@/components/zakazky/UpravaZakazky'
import { ukazatVyberFirmy, type FirmaNaVyber } from '@/lib/firmy/vstupy'
import { eur, pct, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { textDatumu } from '@/lib/klient/zobrazenie'
import { oznacenieKonfiguratora, POZNAMKA_PRENESENIA, sadzbaVPoli, zmenaPrenesenia, zmenaSadzby } from '@/lib/pohlady/ponuka'
import type { KartaZakazky } from '@/lib/pohlady/zakazky'
import { useObchod, useRozpocet, useVysledok } from '@/lib/store/react'
import { useUpravyKonfiguratora } from './useUpravyKonfiguratora'

/** Značka histórie: celé ťahanie posuvníka prirážky (zmeny do 900 ms) = jeden krok Vrátiť zmenu (ako v module, Main:1630). */
const ZNACKA_POSUVNIKA = 'mk'

/**
 * Prirážka konfigurátora (doterajšia operácia z modulu, Main:411–417) v malom dialógu z interných údajov Ponuky:
 * posuvník 0–50 % po 0,5 (celé ťahanie = jeden krok histórie) a presné pole v percentách. Mení iba položky bez vlastnej
 * prirážky (počíta engine) – predaj a zisk konfigurátora sa ukazujú hneď pod poľom. Klient prirážku nevidí.
 */
export function DialogPrirazky({ kod, onZavri }: { kod: string; onZavri: () => void }) {
  const { zapis, upravy } = useUpravyKonfiguratora(kod)
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const vysledok = useVysledok((v) => v.moduly[kod])
  const id = useId()
  if (!modul || !vysledok) return null
  const vPoli = prirazkaVPoli(modul.prirazka)
  // poloha posuvníka (nie peniaze): na 0,1 %, v rozsahu posuvníka
  const poloha = Math.max(0, Math.min(50, Math.round(Number(modul.prirazka) * 1000) / 10))
  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis={`Prirážka – ${oznacenieKonfiguratora({ cislo: modul.poradie, nazov: modul.nazov })}`}
      popis="Platí pre položky bez vlastnej prirážky. Klient prirážku nevidí."
      rz="dialog-prirazky"
      paticka={<Button onClick={onZavri}>Hotovo</Button>}
    >
      <label htmlFor={`${id}-posuvnik`} className={TRIEDA_STITKU}>
        Prirážka konfigurátora
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          id={`${id}-posuvnik`}
          type="range"
          min="0"
          max="50"
          step="0.5"
          value={poloha}
          disabled={!upravy}
          data-autofocus=""
          onChange={(e) => zapis('mk:m', e.target.value, { znacka: ZNACKA_POSUVNIKA })}
          aria-valuetext={`${vPoli} %`}
          className="h-11 min-w-40 flex-1 accent-accent disabled:cursor-default"
        />
        <label className="flex h-11 items-center gap-1 rounded-xl bg-card px-3 ramik-pola">
          <span className="sr-only">Prirážka konfigurátora presne, v percentách</span>
          <Pole kluc="mk:m" hodnota={vPoli} readOnly={!upravy} onPotvrd={(t) => zapis('mk:m', t)} className="w-14 bg-transparent text-right font-bold num" />
          <span className="font-medium text-ink-2">%</span>
        </label>
      </div>
      <div role="status" data-rz="vysledok-prirazky">
        <dl className="mt-5 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 rounded-xl bg-pas px-4 py-3 text-[14px] ramik">
          <dt className="font-medium text-ink-2">Predaj bez DPH</dt>
          <dd className="text-right text-[15px] font-extrabold num">{eur(vysledok.predaj.zaokruhlene)}</dd>
          <dt className="font-medium text-ink-2">Náklad</dt>
          <dd className="text-right font-semibold num">{eur(vysledok.naklad.zaokruhlene)}</dd>
          <dt className="font-medium text-ink-2">Zisk · marža {pct(vysledok.marza)}</dt>
          <dd className="text-right font-semibold num">{eur(vysledok.zisk.zaokruhlene)}</dd>
        </dl>
      </div>
    </Dialog>
  )
}

/**
 * DPH zákazky (R21, doteraz pod súčtami Zhrnutia): sadzba v % (potvrdí sa pri opustení poľa alebo Enter; neplatná
 * hodnota = hláška pri poli, sadzba ostane) a prenesenie daňovej povinnosti. Zmena je operácia `rozpocet.uprav`
 * (Vrátiť zmenu, ukladanie); súčty ponuky sa prepočítajú hneď.
 */
export function DialogDph({ onZavri }: { onZavri: () => void }) {
  const obchod = useObchod()
  const sadzba = useRozpocet((s) => s.rozpocet.sadzbaDph)
  const prenesenie = useRozpocet((s) => s.rozpocet.prenesenieDanovejPovinnosti)
  const [chyba, setChyba] = useState<string | null>(null)
  // rozpracovaný text sadzby: Esc ho najprv zahodí (pole), bez neho Esc zatvorí dialóg ako inde
  const rozpracovane = useRef<string | null>(null)
  const id = useId()
  const vykonaj = (operacie: Parameters<typeof obchod.vykonaj>[0]) => {
    if (operacie.length === 0) return setChyba(null)
    const v = obchod.vykonaj(operacie)
    setChyba(v.ok ? null : v.chyba)
  }
  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="DPH zákazky"
      popis="Sadzba a prenesenie daňovej povinnosti platia pre celú ponuku."
      rz="dialog-dph"
      paticka={<Button onClick={onZavri}>Hotovo</Button>}
    >
      <label htmlFor={`${id}-sadzba`} className={TRIEDA_STITKU}>
        Sadzba DPH
      </label>
      <span className="relative mt-1.5 flex max-w-40 items-center">
        <NumberInput
          id={`${id}-sadzba`}
          data-k="dph:sadzba"
          data-autofocus=""
          value={sadzbaVPoli(sadzba)}
          aria-invalid={chyba !== null || undefined}
          aria-describedby={chyba ? `${id}-chyba` : undefined}
          onDraftChange={(t) => {
            rozpracovane.current = t
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && rozpracovane.current === null) {
              e.preventDefault()
              onZavri()
            }
          }}
          onCommit={(text) => {
            const z = zmenaSadzby(obchod.stav().rozpocet, text)
            if (z.ok) vykonaj(z.operacie)
            else setChyba(z.chyba)
          }}
          className={cx(TRIEDA_POLA, 'pr-10 text-right font-bold num')}
        />
        <span className="pointer-events-none absolute right-3.5 font-medium text-ink-2">%</span>
      </span>
      <div role="status">
        {chyba && (
          <p id={`${id}-chyba`} className="mt-1.5 text-sm font-medium text-error">
            {chyba}
          </p>
        )}
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-pas px-3.5 py-2.5 ramik">
        <div className="min-w-0">
          <p id={`${id}-prenesenie`} className={TRIEDA_STITKU}>
            Prenesenie daňovej povinnosti
          </p>
          {prenesenie && (
            <p id={`${id}-prenesenie-popis`} className="mt-0.5 text-xs font-medium text-ink-2">
              {POZNAMKA_PRENESENIA}
            </p>
          )}
        </div>
        <Prepinac
          zapnuty={prenesenie}
          onPrepni={(v) => vykonaj(zmenaPrenesenia(obchod.stav().rozpocet, v))}
          oznacenie={`${id}-prenesenie`}
          popis={prenesenie ? `${id}-prenesenie-popis` : undefined}
          className="-mr-2"
        />
      </div>
    </Dialog>
  )
}

export type HlavickaPonukyNaUpravu = {
  /** „YYYY-MM-DD“ */
  datum: string
  platnostDo: string
  platnostDni: number
}

/**
 * Údaje klienta a platnosť ponuky („Upraviť“ v hlavičke Ponuky; „Doplniť“ v kontrole pred odoslaním s focusom na
 * chýbajúce pole): doterajšia úprava zákazky (názov, klient, adresa, kontakty, AI pre Admina) a pod ňou dátum
 * vystavenia a platnosť (platnosť sa nastavuje pri firme v Správe · Firmy a ponuka). Pri odoslanej verzii veta, že sa zmena
 * prejaví až v novej verzii.
 */
export function DialogKlienta({
  karta,
  admin,
  firmy,
  fokus,
  hlavicka,
  verzia,
  onHotovo,
}: {
  karta: KartaZakazky
  admin: boolean
  /** firmy, ktoré vystavujú ponuku – pri viacerých výber firmy zákazky */
  firmy?: readonly FirmaNaVyber[]
  fokus: FokusUpravy
  hlavicka: HlavickaPonukyNaUpravu
  verzia: { cislo: number; uzamknuta: boolean; zoSnimky: boolean }
  onHotovo: (sprava: string | null) => void
}) {
  const sFirmou = firmy !== undefined && ukazatVyberFirmy(firmy, karta.firma.id)
  const poznamka = verzia.uzamknuta
    ? verzia.zoSnimky
      ? `Odoslaná verzia ${verzia.cislo} sa nezmení – nové údaje klienta${sFirmou ? ' a firma' : ''} budú až v novej verzii ponuky.`
      : `Verzia ${verzia.cislo} je odoslaná pred ukladaním hlavičky – ukazuje aktuálne údaje klienta.`
    : undefined
  return (
    <Dialog otvoreny onZavri={() => onHotovo(null)} nadpis="Klient a platnosť ponuky" rz="dialog-klienta">
      <UpravaZakazky
        karta={karta}
        admin={admin}
        firmy={firmy}
        fokus={fokus}
        poznamka={poznamka}
        onHotovo={onHotovo}
        doplnok={
          <p data-rz="platnost-ponuky" className="mt-4 rounded-xl bg-pas px-3.5 py-3 text-[13px] font-medium text-ink-2 ramik">
            Ponuka z <span className="num">{textDatumu(hlavicka.datum)}</span> platí do <span className="num">{textDatumu(hlavicka.platnostDo)}</span> (
            {hlavicka.platnostDni} dní). Platnosť sa nastavuje pri firme v Správe – Firmy a ponuka.
          </p>
        }
      />
    </Dialog>
  )
}
