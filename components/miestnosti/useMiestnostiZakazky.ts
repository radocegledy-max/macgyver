'use client'

import { useEffect, useRef, useState } from 'react'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import type { Rozpocet } from '@/lib/kalkulacia'
import { kusyVMiestnosti } from '@/lib/kalkulacia/konfigurator/kusy'
import { plural } from '@/lib/kalkulacia/format'
import { ChybaZosuladenia, operacieKonfiguratora, type Definicie } from '@/lib/konfigurator/dynamicky/zosuladenie'
import type { Operacia } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { oznamMiestnosti, oznamPlati, type OznamMiestnosti } from './miestnosti'

const HLASKA_ZOSULADENIA = 'Miestnosti sa nepodarilo prepočítať v konfigurátoroch – načítajte stránku znova.'

/**
 * Oznam pri odobratí miestnosti, v ktorej sú kusy vecí (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §4.3 bod 4): „Odobratá
 * miestnosť: Kúpeľňa – 2 kusy prešli pod „Inde““ (počet z volieb pred dávkou – `kusyVMiestnosti`; nič sa nemaže, Vrátiť
 * vráti miestnosť s tým istým kódom a kusy sa vrátia samy). Text „Inde“ z definície modulu, ktorý tam kusy má.
 */
function sKusmi(o: OznamMiestnosti, r: Pick<Rozpocet, 'moduly'>, definicie: Definicie): OznamMiestnosti {
  const n = Number(kusyVMiestnosti(r, o.kod))
  if (n <= 0) return o
  const modul = r.moduly.find((m) => m.zapnuty && m.konfig && Number(kusyVMiestnosti({ moduly: [m] }, o.kod)) > 0)
  const inde = (modul?.konfig && definicie[modul.konfig.definiciaId]?.texty.inde) || 'Inde'
  return { ...o, text: `${o.text} – ${plural(n, 'kus prešiel', 'kusy prešli', 'kusov prešlo')} pod „${inde}“` }
}

/**
 * Zmena miestností zákazky (krok 2 aj pás miestností konfigurátora): každá zmena z editora = jedna dávka `operacieKonfiguratora({ miestnosti })`
 * (miestnosť + zosúladené riadky všetkých konfigurátorov s voľbami) cez obchod rozpočtu – Vrátiť zmenu, Ctrl Z,
 * ukladanie a audit ako pri iných zmenách. Pridanie a odobratie má oznam s **Vrátiť** pre spodnú lištu: platí, kým je
 * zmena posledným krokom histórie – Vrátiť = krok späť (to isté ako Ctrl Z – Ctrl Z potom pokračuje starším krokom,
 * miestnosť znova neodoberie; kolo k18 R4). Pri ďalšej zmene zákazky (premenovanie, rozmer, iný čin) oznam zmizne –
 * „Vrátiť“ by inak odobral celú už upravenú miestnosť (kolo k19 B6); zmizne aj vtedy, keď ho Vrátiť zmenu / Ctrl Z vráti.
 * Po Vrátiť ide focus späť na ✕ obnoveného riadku, resp. na „Pridať miestnosť“.
 */
export function useMiestnostiZakazky(definicie: Definicie): { zmen: (ops: Operacia[], znacka?: string) => void; oznam: Hlasenie | null } {
  const obchod = useObchod()
  const miestnosti = useRozpocet((s) => s.rozpocet.miestnosti)
  // krok navrchu histórie – oznam platí, kým je jeho krok posledný (kolo k19 B6)
  const posledny = useRozpocet((s) => s.poslednyKrok)
  // oznam a krok histórie, ktorý zmena pridala
  const [oznam, setOznam] = useState<(OznamMiestnosti & { krok: number | null }) | null>(null)
  const [chyba, setChyba] = useState<string | null>(null)
  const fokusPo = useRef<string | null>(null)
  useEffect(() => {
    const selektor = fokusPo.current
    if (!selektor) return
    const prvok = document.querySelector<HTMLElement>(selektor)
    if (!prvok) return
    fokusPo.current = null
    prvok.focus()
  })

  /** Vykoná operácie miestností so zosúladením konfigurátorov; vráti, či prešli. */
  const vykonaj = (ops: Operacia[], znacka?: string): boolean => {
    const r = obchod.stav().rozpocet
    let davka: Operacia[]
    try {
      davka = operacieKonfiguratora(r, definicie, { miestnosti: ops }, () => crypto.randomUUID())
    } catch (e) {
      if (!(e instanceof ChybaZosuladenia)) throw e
      setChyba(HLASKA_ZOSULADENIA)
      return false
    }
    const v = obchod.vykonaj(davka, znacka ? { znacka } : undefined)
    setChyba(v.ok ? null : v.chyba)
    return v.ok
  }

  const zmen = (ops: Operacia[], znacka?: string) => {
    const r = obchod.stav().rozpocet
    const o = oznamMiestnosti(ops, r.miestnosti)
    if (vykonaj(ops, znacka) && o) setOznam({ ...(o.druh === 'odobrata' ? sKusmi(o, r, definicie) : o), krok: obchod.poslednyKrok() })
  }

  const vrat = (o: OznamMiestnosti & { krok: number | null }) => {
    // posledný krok histórie = krok späť (ako Ctrl Z); spätná zmena iba ako poistka (oznam po ďalšej zmene nie je vidno)
    const v = o.krok !== null && obchod.poslednyKrok() === o.krok ? obchod.spat() : null
    if (v) setChyba(v.ok ? null : v.chyba)
    if (v ? !v.ok : !vykonaj(o.vratit)) return
    setOznam(null)
    // Vrátiť zanikne – focus na ✕ obnovenej miestnosti, po vrátení pridania na „Pridať miestnosť“
    fokusPo.current = o.druh === 'odobrata' ? `[data-miestnost="${o.kod}"] [data-rz="odobrat-miestnost"]` : '[data-rz="pridat-miestnost"], [data-rz="cipy-miestnosti"] button'
  }

  const hlasenie: Hlasenie | null =
    chyba !== null
      ? { druh: 'chyba', text: chyba }
      : oznam && oznam.krok !== null && oznam.krok === posledny && oznamPlati(oznam, miestnosti)
        ? { druh: 'ok', text: oznam.text, akcia: { text: 'Vrátiť', onClick: () => vrat(oznam) } }
        : null
  return { zmen, oznam: hlasenie }
}
