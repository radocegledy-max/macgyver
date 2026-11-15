/**
 * Strážca generovaných riadkov na serveri (docs/KONFIGURATOR-DYNAMICKY.md §5.3) – čistá funkcia, volá ju `ulozDavkuDb`
 * hneď po `aplikujDavku`. Rozhodnutie 2 („mení sa iba cez voľbu“) je tak vynútené na jednom mieste pre rozhranie,
 * tabuľkový pohľad, AI aj budúce cesty:
 *
 * - modul, v ktorom dávka zmenila voľby, miestnosti verzie (pri moduloch s voľbami) alebo generované riadky (pole,
 *   ktoré určuje generátor, alebo množinu podľa `konfigKluc`), musí mať generované riadky presne podľa `generujModul`;
 * - modul bez volieb nesmie dostať generovaný riadok (falošný `konfigKluc`);
 * - `definiciaId` sa mení iba povolenými prechodmi: z null na aktívnu revíziu modulu, bez zmeny, alebo späť na null
 *   (Vrátiť prvého kliku), keď modulu neostane žiadny generovaný riadok; revízia patrí kódu modulu.
 *
 * Poznámka pre klienta, interná poznámka, výkres, sekcia a poradie generovaného riadku sa meniť smú (rozhodnutie 8).
 * Riadky bez `konfigKluc` sa nekontrolujú.
 */
import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { generujModul, POLIA_GENEROVANE, polozkaZRiadku } from '@/lib/kalkulacia/konfigurator'
import type { Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { rovnake } from '@/lib/operacie'
import type { Definicie } from './zosuladenie'

export const CHYBA_GENEROVANEHO = 'Riadok vzniká z voľby konfigurátora – zmeňte voľbu.'

/** Aktívna revízia definície podľa kódu modulu (`nastavenie_modulu.definicia_id`); null = bez definície. */
export type AktivneDefinicie = Readonly<Record<string, Uuid | null>>

const generovane = (m: Modul) => m.polozky.filter((p) => p.konfigKluc !== null)

/** Generované riadky (polia generátora) sa líšia – množina podľa `konfigKluc` alebo obsah. */
function inyObsah(a: readonly Polozka[], b: readonly Polozka[]): boolean {
  if (a.length !== b.length) return true
  const podla = new Map(a.map((p) => [p.konfigKluc, p]))
  return b.some((p) => {
    const q = podla.get(p.konfigKluc)
    return !q || POLIA_GENEROVANE.some((pole) => !rovnake(q[pole], p[pole]))
  })
}

type Kontrola = { modul: Modul; stary: Modul | undefined; prechod: boolean }

function naKontrolu(stary: Rozpocet, novy: Rozpocet): Kontrola[] {
  const miestnosti = stary.miestnosti !== novy.miestnosti || !rovnake(stary.vypocetMiestnosti, novy.vypocetMiestnosti)
  const out: Kontrola[] = []
  for (const m of novy.moduly) {
    const s = stary.moduly.find((x) => x.kod === m.kod)
    if (s === m && !(miestnosti && m.konfig)) continue
    const prechod = !rovnake(s?.konfig ?? null, m.konfig)
    const riadky = inyObsah(s ? generovane(s) : [], generovane(m))
    if (prechod || riadky || (miestnosti && m.konfig !== null)) out.push({ modul: m, stary: s, prechod })
  }
  return out
}

/**
 * Čo musí server pred overením načítať: revízie definícií a aktívne revízie modulov (pri prvom kliku); `kontrola` =
 * dávka sa dotkla volieb, miestností pri moduloch s voľbami alebo generovaných riadkov (inak strážcu netreba volať).
 */
export function potrebneNaOverenie(stary: Rozpocet, novy: Rozpocet): { kontrola: boolean; definicie: Uuid[]; aktivneModuly: string[] } {
  const definicie = new Set<Uuid>()
  const aktivneModuly: string[] = []
  const moduly = naKontrolu(stary, novy)
  for (const k of moduly) {
    if (k.modul.konfig) definicie.add(k.modul.konfig.definiciaId)
    if (k.prechod && !k.stary?.konfig && k.modul.konfig) aktivneModuly.push(k.modul.kod)
  }
  return { kontrola: moduly.length > 0, definicie: [...definicie].sort(), aktivneModuly }
}

/** Overí dávku (stav pred a po `aplikujDavku`); null = v poriadku, inak hláška pre používateľa. */
export function overGenerovaneRiadky(stary: Rozpocet, novy: Rozpocet, definicie: Definicie, aktivne: AktivneDefinicie): string | null {
  for (const { modul: m, stary: s } of naKontrolu(stary, novy)) {
    const predtym = s?.konfig?.definiciaId ?? null
    const teraz = m.konfig?.definiciaId ?? null
    if (teraz === null) {
      if (generovane(m).length > 0) return CHYBA_GENEROVANEHO
      continue
    }
    if (predtym === null && aktivne[m.kod] !== teraz) return 'Konfigurátor má novšiu podobu – načítajte stránku znova.'
    if (predtym !== null && predtym !== teraz) return 'Zákazka ostáva na svojej podobe konfigurátora – revíziu nemožno zmeniť.'
    const definicia = definicie[teraz]
    if (!definicia || definicia.modulKod !== m.kod) return 'Definícia konfigurátora pre tento modul neexistuje.'
    const ocakavane = generujModul({ definicia, konfig: m.konfig as NonNullable<Modul['konfig']>, miestnosti: novy.miestnosti, vypocet: novy.vypocetMiestnosti })
    const skutocne = generovane(m)
    const ciel = ocakavane.riadky.map((g) => polozkaZRiadku(g, { id: g.konfigKluc, sekciaId: '', poradie: 0 }))
    if (inyObsah(ciel, skutocne)) return CHYBA_GENEROVANEHO
  }
  return null
}
