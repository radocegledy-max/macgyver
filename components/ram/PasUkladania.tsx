'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { cx } from '@/components/ui/cx'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { useOtvorNajnovsiu } from '@/components/zakazky/NovaVerzia'
import { adresaPrihlaseniaVNovejKarte } from '@/lib/auth/cesty'
import { stavPriListe, TEXTY, vetaZamknutia, type Hlaska, type Obchod } from '@/lib/store'
import { useObchodAkJe, useRozpocet } from '@/lib/store/react'
import { useEmailRamu } from './RamKontext'
import { nastavStavZoServera, useStavZoServera, type StavZoServera } from './stavZoServera'

/** Tichý čin v riadku stavu („Skúsiť znova“): podčiarknutý text, cieľ dotyku 44 px bez zvýšenia riadku. */
const ODKAZ = '-my-3 inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-ink-2 underline decoration-1 underline-offset-4 transition-colors duration-150 hover:bg-card-2 hover:text-ink'

function prihlasSiet(zmena: () => void): () => void {
  window.addEventListener('online', zmena)
  window.addEventListener('offline', zmena)
  return () => {
    window.removeEventListener('online', zmena)
    window.removeEventListener('offline', zmena)
  }
}

/** Prehliadač je bez pripojenia (`navigator.onLine`); na serveri pripojený. */
function useBezPripojenia(): boolean {
  return useSyncExternalStore(
    prihlasSiet,
    () => !navigator.onLine,
    () => false,
  )
}

/**
 * Ako dlho sa ukladá a či práve skončilo (kolo k23 a-A2): „Ukladá sa…“ až po sekunde (alebo hneď po chybe), „Uložené“
 * 3 s po uložení toho, čo bolo vidno. Stav sa mení v odbere obchodu a v časovači, nie počas vykreslenia.
 */
function useFazaUkladania(obchod: Obchod): { dlho: boolean; prave: boolean } {
  const [faza, setFaza] = useState<'nic' | 'dlho' | 'prave'>('nic')
  useEffect(() => {
    let casovac: number | undefined
    let ukazane = false
    let predosly = obchod.stav().ukladanie.stav
    const zmena = () => {
      const stav = obchod.stav().ukladanie.stav
      if (stav === predosly) return
      predosly = stav
      window.clearTimeout(casovac)
      if (stav === 'chyba' || stav === 'neprihlaseny') {
        // po chybe aj po skončenom prihlásení povie riadok „Uložené“, keď sa zmeny napokon uložia
        ukazane = true
        setFaza('nic')
      } else if (stav === 'uklada') {
        if (ukazane) setFaza('dlho')
        else
          casovac = window.setTimeout(() => {
            ukazane = true
            setFaza('dlho')
          }, 1000)
      } else if (stav === 'ulozene' && ukazane) {
        ukazane = false
        setFaza('prave')
        casovac = window.setTimeout(() => setFaza('nic'), 3000)
      } else {
        ukazane = false
        setFaza('nic')
      }
    }
    const odhlas = obchod.prihlas(zmena)
    return () => {
      odhlas()
      window.clearTimeout(casovac)
    }
  }, [obchod])
  return { dlho: faza === 'dlho', prave: faza === 'prave' }
}

/**
 * Hláška obchodu ako oznam pri lište (kolo k23 a-A3 – rovnaký prvok ako „Nastavené … · Vrátiť“): oznam s Vrátiť,
 * kým je jeho krok posledný; konflikt a zamietnutie so „Zavrieť“; uzamknutá verzia povie, kto ju odoslal alebo kto
 * vytvoril novšiu, a ponúkne „Otvoriť verziu N“ (a-B6).
 */
/** Oznam o uzamknutí verzie (kolo k23 a-B6): kto vytvoril novšiu („Otvoriť verziu N“) alebo kto verziu odoslal. */
function hlasenieZamknutia(z: NonNullable<StavZoServera['zamknutie']>, otvor: (zakazkaId: string, cislo: number) => void, zavri: () => void): Hlasenie {
  const n = z.novsia
  return { druh: 'ok', text: vetaZamknutia(z), akcia: n ? { text: `Otvoriť verziu ${n.cislo}`, onClick: () => otvor(z.zakazkaId, n.cislo) } : { text: 'Zavrieť', onClick: zavri } }
}

function hlasenieHlasky(
  h: Hlaska,
  { obchod, posledny, zamknutie, otvor }: { obchod: Obchod; posledny: number | null; zamknutie: StavZoServera['zamknutie']; otvor: (zakazkaId: string, cislo: number) => void },
): Hlasenie {
  const zavriet = { text: 'Zavrieť', onClick: () => obchod.zavriHlasku() }
  if (h.druh === 'oznam') {
    return { druh: 'ok', text: h.text, ...(h.krok != null && h.krok === posledny ? { akcia: { text: 'Vrátiť', onClick: () => obchod.spat() } } : {}) }
  }
  if (h.dovod === 'zamknute' && zamknutie) {
    return hlasenieZamknutia(zamknutie, otvor, () => {
      obchod.zavriHlasku()
      nastavStavZoServera({ zamknutie: null })
    })
  }
  return { druh: 'ok', text: h.text, akcia: zavriet }
}

/**
 * Tichý riadok stavu ukladania pri spodnej lište – na každej šírke tam, kde je suma (kolo k23 a-A2): „Neuložené (3) –
 * bez pripojenia · Skúsiť znova“, pri dlhom ukladaní „Ukladá sa…“, po uložení krátko „Uložené“, inak prázdny (živá
 * oblasť `data-rz="stav-ulozenia"` ostáva v DOM). Mimo obchodu nič.
 *
 * Prihlásenie skončilo (kolo k24 a-A3): „Prihlásenie skončilo – zmeny sa neuložili · Prihlásiť sa“ – odkaz otvorí
 * prihlásenie v **novej karte** (s e-mailom prihláseného); zmeny tu ostávajú a po návrate do karty sa uložia samy
 * (`SynchronizaciaZakazky`).
 */
export function RiadokUlozenia() {
  const obchod = useObchodAkJe()
  return obchod ? <RiadokUlozeniaObchodu obchod={obchod} /> : null
}

function RiadokUlozeniaObchodu({ obchod }: { obchod: Obchod }) {
  const ukladanie = useRozpocet((s) => s.ukladanie)
  const bezPripojenia = useBezPripojenia()
  const faza = useFazaUkladania(obchod)
  const email = useEmailRamu()
  const riadok = stavPriListe(ukladanie, { bezPripojenia, ...faza })
  return (
    <div role="status" data-rz="stav-ulozenia" data-stav={ukladanie.stav} className="contents">
      {riadok && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-ink-2">
          <span>{riadok.text}</span>
          {riadok.skusitZnova && (
            <>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => obchod.zopakujUlozenie()} className={ODKAZ}>
                {TEXTY.skusitZnova}
              </button>
            </>
          )}
          {riadok.prihlasit && (
            <>
              <span aria-hidden="true">·</span>
              <a href={adresaPrihlaseniaVNovejKarte(email)} target="_blank" rel="noopener" data-rz="prihlasit-sa" className={ODKAZ}>
                {TEXTY.prihlasitSa}
                <span className="sr-only"> (v novej karte)</span>
              </a>
            </>
          )}
        </p>
      )}
    </div>
  )
}

/**
 * Oznam pri spodnej lište (kolo k23 a-A3): hláška obchodu (konflikt, zamietnutie, oznam s Vrátiť –
 * `data-rz="hlaska-ukladania"`) má prednosť pred oznamom obrazovky (`oznam`) – naraz jeden oznam. Mimo obchodu (bez
 * zákazky) iba oznam obrazovky ako doteraz.
 */
export function OznamUkladania({ oznam = null }: { oznam?: Hlasenie | null }) {
  const obchod = useObchodAkJe()
  if (!obchod) return <RiadokStavu hlasenie={oznam} />
  return <OznamObchodu obchod={obchod} oznam={oznam} />
}

function OznamObchodu({ obchod, oznam }: { obchod: Obchod; oznam: Hlasenie | null }) {
  const hlaska = useRozpocet((s) => s.hlaska)
  const posledny = useRozpocet((s) => s.poslednyKrok)
  const verziaId = useRozpocet((s) => s.verziaRozpoctuId)
  const naCitanie = useRozpocet((s) => s.rezim !== 'uprava')
  const server = useStavZoServera()
  const { otvor } = useOtvorNajnovsiu()
  const zamknutie = server.zamknutie?.verziaId === verziaId ? server.zamknutie : null
  const otvorNajnovsiu = (z: string, c: number) => void otvor(z, c)
  // po obnovení rámu (verzia už iba na čítanie) hláška obchodu zanikne – veta o uzamknutí ostáva, kým ju nezavrie
  const hlasenie = hlaska
    ? hlasenieHlasky(hlaska, { obchod, posledny, zamknutie, otvor: otvorNajnovsiu })
    : zamknutie && naCitanie
      ? hlasenieZamknutia(zamknutie, otvorNajnovsiu, () => nastavStavZoServera({ zamknutie: null }))
      : null
  if (!hlasenie) return <RiadokStavu hlasenie={oznam} />
  return (
    <div data-rz="hlaska-ukladania" data-druh={hlaska?.druh ?? 'zamknutie'} className="contents">
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}

/**
 * Pás ukladania obrazovky bez spodnej lišty (Ponuka, Tabuľka): lepí sa k spodku okna a kreslí sa, iba keď má čo
 * povedať (stav ukladania alebo hláška) – inak nezaberá miesto (živé oblasti ostávajú v DOM).
 */
export function PasUkladaniaSamostatny({ className }: { className?: string }) {
  return (
    <section
      aria-label="Stav ukladania"
      data-rz="pas-ukladania"
      className={cx('sticky bottom-0 z-30 -mx-4 flex flex-col items-start px-4 has-[p]:border-t has-[p]:border-line has-[p]:bg-card has-[p]:pb-3 has-[p]:pt-1 md:-mx-6 md:px-6 lg:-mx-10 lg:px-10', className)}
    >
      <RiadokUlozenia />
      <OznamUkladania />
    </section>
  )
}
