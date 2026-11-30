/**
 * „Zvyčajne aj“ v Skladaní (docs/AGENT.md §5) – deterministická kontrola nad prijatými pravidlami zo zvyklostí:
 * K „Obklad stien“ zvyčajne pridávate „Silikónovanie“ (v 5 zo 6 ponúk). + „Pridať“. Bez AI; pridanie je krok
 * skriptu `polozky` s pravidlom množstva B (rovnaké ako zostava) – jedna dávka, jedno Vrátiť.
 */
import type { Modul, Rozpocet } from '@/lib/kalkulacia'
import type { PravidloMnozstva } from '@/lib/zostavy/typy'
import type { BeznaVymera } from '@/lib/zostavy/typy'
import { spustiSkript, type CennikKonfiguratora, type VysledokSpustenia } from './spustenie'
import { textDokazu } from './zvyklosti'

/** Prijaté pravidlo konfigurátora (aktívne) s názvami položiek cenníka. */
export type PravidloZvycajne = {
  id: string
  modul: string
  akId: string
  akNazov: string
  pridatId: string
  pridatNazov: string
  pravidlo: PravidloMnozstva
  pocet: number
  z: number
}

export type RiadokZvycajne = {
  pravidloId: string
  /**
   * K „Obklad stien“ zvyčajne pridávate „Silikónovanie“ (v 5 zo 6 ponúk). – úvodzovky ako návrh a pravidlo v Správe →
   * Zvyklosti (fáza C k23 – jedny slová)
   */
  text: string
  pridatNazov: string
}

/**
 * Riadky pre Súvislosti: pravidlo, ktorého položka A je v konfigurátore a B nie je (ani ako generovaný riadok
 * s rovnakým odkazom na cenník). Poradie podľa pravidiel. Kolo k23 (b-A3): `vDlazdiciach` = položky, ktoré rieši zapnutá
 * dlaždica (`polozkyZapnutychDlazdic`) – vec je v zákazke z dlaždice aj s inou voľbou typu, ponuka sa neukáže.
 */
export function vyhodnotZvycajne(modul: Pick<Modul, 'kod' | 'polozky'>, pravidla: readonly PravidloZvycajne[], vDlazdiciach: ReadonlySet<string> = new Set()): RiadokZvycajne[] {
  const vModule = new Set([...modul.polozky.flatMap((p) => (p.katalogPolozkaId ? [p.katalogPolozkaId] : [])), ...vDlazdiciach])
  return pravidla
    .filter((p) => p.modul === modul.kod && vModule.has(p.akId) && !vModule.has(p.pridatId))
    .map((p) => ({
      pravidloId: p.id,
      pridatNazov: p.pridatNazov,
      text: `K „${p.akNazov}“ zvyčajne pridávate „${p.pridatNazov}“ (${textDokazu(p)}).`,
    }))
}

/** „Pridať“ pri riadku: položka B do konfigurátora s pravidlom množstva (ako krok skriptu `polozky`). */
export function pridanieZvycajne(
  r: Rozpocet,
  p: PravidloZvycajne,
  cennik: CennikKonfiguratora,
  k: { bezneVymery: readonly BeznaVymera[]; noveId: () => string },
): VysledokSpustenia {
  return spustiSkript(r, [{ druh: 'polozky', modul: p.modul, polozky: [{ katalogPolozkaId: p.pridatId, nazov: p.pridatNazov, pravidlo: p.pravidlo }] }], {
    cenniky: { [p.modul]: cennik },
    zostavy: {},
    archivovane: new Set(),
    definicie: {},
    aktivneDefinicie: {},
    cenyDefinicii: {},
    bezneVymery: k.bezneVymery,
    noveId: k.noveId,
  })
}
