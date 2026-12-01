/**
 * Strážca generovaných riadkov na serveri (docs/KONFIGURATOR-DYNAMICKY.md §5.3) – čistá funkcia, volá ju `ulozDavkuDb`
 * hneď po `aplikujDavku`. Rozhodnutie 2 („mení sa iba cez voľbu“) je tak vynútené na jednom mieste pre rozhranie,
 * tabuľkový pohľad, AI aj budúce cesty:
 *
 * - modul, v ktorom dávka zmenila voľby, miestnosti verzie (pri moduloch s voľbami) alebo generované riadky (pole,
 *   ktoré určuje generátor, alebo množinu podľa `konfigKluc`), musí mať generované riadky presne podľa `generujModul`;
 * - modul bez volieb nesmie dostať generovaný riadok (falošný `konfigKluc`);
 * - `definiciaId` sa mení iba povolenými prechodmi: z null na aktívnu revíziu modulu, bez zmeny, alebo späť na null
 *   (Vrátiť prvého kliku), keď modulu neostane žiadny generovaný riadok; revízia patrí kódu modulu. Kolo k24 (b-B3):
 *   konfigurátor bez obsahu z dlaždíc pred zmenou alebo po nej (`bezObsahuZDlazdic` – prvá zmena prázdneho, „Začať odznova“
 *   a jeho Vrátiť) smie prejsť na inú revíziu toho istého modulu; riadky sa aj tak overia podľa nej.
 *
 * Poznámka pre klienta, interná poznámka, výkres, sekcia a poradie generovaného riadku sa meniť smú (rozhodnutie 8).
 * Riadky bez `konfigKluc` sa nekontrolujú.
 */
import type { Modul, Polozka, Rozpocet } from '@/lib/kalkulacia'
import { generujModul, POLIA_GENEROVANE, polozkaZRiadku } from '@/lib/kalkulacia/konfigurator'
import { zdrojeDefinicie, zdrojeGenerovania } from '@/lib/kalkulacia/konfigurator/praca'
import type { Uuid } from '@/lib/kalkulacia/konfigurator/typy'
import { rovnake } from '@/lib/operacie'
import { bezObsahuZDlazdic } from './podoba'
import type { Definicie } from './zosuladenie'

export const CHYBA_GENEROVANEHO = 'Riadok vzniká z voľby konfigurátora – zmeňte voľbu.'

/** Aktívna revízia definície podľa kódu modulu (`nastavenie_modulu.definicia_id`); null = bez definície. */
export type AktivneDefinicie = Readonly<Record<string, Uuid | null>>

/**
 * Odmietnutie strážcu: hláška, modul a či ide o závislý modul (materiál), ktorého voľby dávka nemenila – zmenil sa
 * iba jeho zdroj (`ulozDavkuDb` vtedy vráti konflikt modulu, nie „neplatné“: súbeh alebo zabudnutá cesta).
 */
export type ChybaStrazcu = { sprava: string; modul: string; zavisla: boolean }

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

/** Kódy modulov, ktorým dávka zmenila voľby alebo zapnutie (môžu byť zdrojom iného modulu). */
function zmeneneZdroje(stary: Rozpocet, novy: Rozpocet): Set<string> {
  const out = new Set<string>()
  for (const kod of new Set([...stary.moduly, ...novy.moduly].map((m) => m.kod))) {
    const s = stary.moduly.find((x) => x.kod === kod)
    const m = novy.moduly.find((x) => x.kod === kod)
    if (s === m) continue
    if (s?.zapnuty !== m?.zapnuty || !rovnake(s?.konfig ?? null, m?.konfig ?? null)) out.add(kod)
  }
  return out
}

/**
 * Modul s voľbami závisí od niektorého zo zmenených zdrojov: s definíciami presne (`zdrojeDefinicie`), bez nich
 * (čo načítať) každý iný modul s voľbami je kandidát. Revízia, ktorá nie je v `definicie`, nie je závislá.
 */
function zavisiOd(m: Modul, zmenene: ReadonlySet<string>, definicie: Definicie | null): boolean {
  if (m.konfig === null || [...zmenene].every((kod) => kod === m.kod)) return false
  if (definicie === null) return true
  const def = definicie[m.konfig.definiciaId]
  return def !== undefined && zdrojeDefinicie(def).some((kod) => kod !== m.kod && zmenene.has(kod))
}

type Kontrola = { modul: Modul; stary: Modul | undefined; prechod: boolean; zavisla: boolean }

function naKontrolu(stary: Rozpocet, novy: Rozpocet, definicie: Definicie | null): Kontrola[] {
  const miestnosti = stary.miestnosti !== novy.miestnosti || !rovnake(stary.vypocetMiestnosti, novy.vypocetMiestnosti)
  const zmenene = zmeneneZdroje(stary, novy)
  const out: Kontrola[] = []
  for (const m of novy.moduly) {
    const s = stary.moduly.find((x) => x.kod === m.kod)
    // závislý modul (materiál 02): zdroj zmenil voľby alebo zapnutie – riadky musia sedieť aj s novými prácami
    const zavisla = zmenene.size > 0 && zavisiOd(m, zmenene, definicie)
    if (s === m && !(miestnosti && m.konfig) && !zavisla) continue
    const prechod = !rovnake(s?.konfig ?? null, m.konfig)
    const riadky = inyObsah(s ? generovane(s) : [], generovane(m))
    if (prechod || riadky || (miestnosti && m.konfig !== null) || zavisla) out.push({ modul: m, stary: s, prechod, zavisla })
  }
  return out
}

/**
 * Čo musí server pred overením načítať: revízie definícií všetkých modulov s voľbami v novom stave (aj zdrojov
 * závislých modulov – dnes najviac dve) a aktívne revízie modulov (pri prvom kliku); `kontrola` = dávka sa dotkla
 * volieb, miestností pri moduloch s voľbami, generovaných riadkov alebo volieb / zapnutia modulu, od ktorého môže
 * závisieť iný modul s voľbami (inak strážcu netreba volať).
 */
export function potrebneNaOverenie(stary: Rozpocet, novy: Rozpocet): { kontrola: boolean; definicie: Uuid[]; aktivneModuly: string[] } {
  const moduly = naKontrolu(stary, novy, null)
  if (moduly.length === 0) return { kontrola: false, definicie: [], aktivneModuly: [] }
  const definicie = new Set<Uuid>()
  for (const m of novy.moduly) if (m.konfig) definicie.add(m.konfig.definiciaId)
  const aktivneModuly = moduly.filter((k) => k.prechod && !k.stary?.konfig && k.modul.konfig).map((k) => k.modul.kod)
  return { kontrola: true, definicie: [...definicie].sort(), aktivneModuly }
}

/**
 * Overí dávku (stav pred a po `aplikujDavku`); null = v poriadku, inak odmietnutie s modulom. Závislý modul sa
 * generuje so stavom zdrojov z nového stavu (`zdrojeGenerovania`); chýbajúca revízia zdroja = odmietnutie.
 */
export function chybaStrazcu(stary: Rozpocet, novy: Rozpocet, definicie: Definicie, aktivne: AktivneDefinicie): ChybaStrazcu | null {
  for (const { modul: m, stary: s, zavisla } of naKontrolu(stary, novy, definicie)) {
    const chyba = (sprava: string): ChybaStrazcu => ({ sprava, modul: m.kod, zavisla: zavisla && rovnake(s?.konfig ?? null, m.konfig) })
    const predtym = s?.konfig?.definiciaId ?? null
    const teraz = m.konfig?.definiciaId ?? null
    if (teraz === null) {
      if (generovane(m).length > 0) return chyba(CHYBA_GENEROVANEHO)
      continue
    }
    if (predtym === null && aktivne[m.kod] !== teraz) return chyba('Konfigurátor má novšiu podobu – načítajte stránku znova.')
    // prázdny konfigurátor (bez obsahu z dlaždíc pred zmenou alebo po nej) smie prejsť na inú podobu (kolo k24 b-B3)
    const prazdny = (s?.konfig ? bezObsahuZDlazdic(s.konfig) : false) || bezObsahuZDlazdic(m.konfig as NonNullable<Modul['konfig']>)
    if (predtym !== null && predtym !== teraz && !prazdny) return chyba('Zákazka ostáva na svojej podobe konfigurátora – revíziu nemožno zmeniť.')
    const definicia = definicie[teraz]
    if (!definicia || definicia.modulKod !== m.kod) return chyba('Definícia konfigurátora pre tento modul neexistuje.')
    const zdroje = zdrojeGenerovania(novy, definicie, definicia)
    const ocakavane = generujModul({ definicia, konfig: m.konfig as NonNullable<Modul['konfig']>, miestnosti: novy.miestnosti, vypocet: novy.vypocetMiestnosti, zdroje })
    if (ocakavane.chyby.some((c) => c.kod === 'chybaZdroj')) return chyba('Konfigurátor, z ktorého sa materiál ráta, nie je načítaný – načítajte stránku znova.')
    const skutocne = generovane(m)
    const ciel = ocakavane.riadky.map((g) => polozkaZRiadku(g, { id: g.konfigKluc, sekciaId: '', poradie: 0 }))
    if (inyObsah(ciel, skutocne)) return chyba(CHYBA_GENEROVANEHO)
  }
  return null
}

/** Overí dávku (stav pred a po `aplikujDavku`); null = v poriadku, inak hláška pre používateľa (`chybaStrazcu`). */
export function overGenerovaneRiadky(stary: Rozpocet, novy: Rozpocet, definicie: Definicie, aktivne: AktivneDefinicie): string | null {
  return chybaStrazcu(stary, novy, definicie, aktivne)?.sprava ?? null
}
