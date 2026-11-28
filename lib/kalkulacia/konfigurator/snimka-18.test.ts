/**
 * Výstup konfigurátora 18 Režijné náklady (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať. Štart „Podľa zákazky“ a doplnenie (J-N6-2, J-N6-3) majú vlastné
 * odtlačky (druhý test, vyrobené po zlúčení jadra A1).
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { miestnostiSablony04, miestnostiStarsie04 } from '@/lib/testy/elektroinstalacia'
import { doplnPodlaZakazky } from '@/lib/konfigurator/dynamicky/akcie'
import { definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { definicia04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { definicia05, prazdnyKonfig05 } from '@/lib/testy/podlaha'
import { definicia18, modulSPolozkami, prazdnyKonfig18, PRIRAZKA_18, rozpocetZModulov } from '@/lib/testy/rezia'
import { definicia03, prazdnyKonfig03 } from '@/lib/testy/zdravotechnika'
import type { DefiniciaKonfiguratora, KonfigModulu } from './typy'
import { generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import { konfigZRychlehoStartu, pridajZoStartu } from './volby'
import { modulyVazieb, obsahZakazky } from './zakazka'
import { odtlacok, odtlackySnimky } from '@/lib/testy/snimka-modulu'

/** Riadky štartu definície nad miestnosťami vzoru (skutočný generátor). */
function riadky(def: DefiniciaKonfiguratora, prazdny: KonfigModulu, start: string) {
  const k = konfigZRychlehoStartu(def, def.rychleStarty.find((x) => x.id === start)!, prazdny, miestnostiVzoru(), V, idVyskytov(start))
  return generujModul({ definicia: def, konfig: k, miestnosti: miestnostiVzoru(), vypocet: { ...V }, zdroje: {} }).riadky
}

/** Štart „Podľa zákazky“ a doplnenie nad jadrom k17 (J-N6-1 – J-N6-3) nad zákazkami zo štartov 01, 03, 04, 05 a Okien. */
function vystupyZakazky(): Record<string, unknown> {
  const def = definicia18()
  const zakazka = def.rychleStarty.find((x) => x.id === 'zakazka')!
  const m01 = (s: string) => modulSPolozkami('stavba-praca', riadky(definicia01(), prazdnyKonfig(), s))
  const m03 = (s: string) => modulSPolozkami('zdravotechnika', riadky(definicia03(), prazdnyKonfig03(), s))
  const okna = modulSPolozkami('okna', [], [{ predmet: 'Plastové okno', sekcia: 'Materiál a montáž', mnozstvo: '2' }])
  const zakazky = [
    [],
    [m01('kompletna'), m03('kompletna'), modulSPolozkami('elektroinstalacia', riadky(definicia04(), prazdnyKonfig04(), 'kompletna')), modulSPolozkami('podlaha', riadky(definicia05(), prazdnyKonfig05(), 'izby'))],
    [m01('kupelna'), m03('kupelna')],
    [m01('malpod'), okna],
  ]
  const out: unknown[] = []
  for (const [i, moduly] of zakazky.entries()) {
    const obsah = obsahZakazky(rozpocetZModulov(moduly), modulyVazieb(def))
    const p = pridajZoStartu(def, zakazka, prazdnyKonfig18(), [], V, idVyskytov(`z${i}`), undefined, undefined, obsah)
    const o = odhadVolieb({ definicia: def, konfig: p.konfig, miestnosti: [], vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_18 })
    out.push({ obsah, p, g: o.generovanie, predaj: o.predaj })
    // doplnenie po pridaní Okien k štartu nad touto zákazkou
    const obsahSOknami = obsahZakazky(rozpocetZModulov([...moduly, okna]), modulyVazieb(def))
    out.push(doplnPodlaZakazky({ definicia: def, miestnosti: [], vypocet: V, noveId: idVyskytov(`d${i}`), obsah: obsahSOknami }, p.konfig))
  }
  return { zakazka: out }
}

/** Odtlačky štartu „Podľa zákazky“ a doplnenia (vyrobené po zlúčení jadra A1, kolo k17). */
const ODTLACKY_ZAKAZKY: Record<string, string> = {
  zakazka: '4e68864711ce90a06f081cc54c6680af7b59e9def46f75257d4acd66c762684c',
}

/** Odtlačky výstupu (vyrobené pri stavbe definície, kolo k17). */
const ODTLACKY: Record<string, string> = {
  definicia: 'd633304e5701d03415f9cb957a03e2ead01b798d4564349723cce5e3fb0c4b59',
  starty: 'f9b5456f5885d8364acdc8c117160da3332cf1b5141fc40943257a2f82a824a2',
  generovanie: '4c54ea66c4de132e6de5415238f3eb7ada90ccdfb15216a1ab118f9d8f0fbcd3',
  odhad: 'e7808dd573ce10211192d5cbbd9fdb4a349d26d189de6a147de91c7a1d6a620e',
  odporucania: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945',
  noveVyskyty: 'f91f007bae48202673c3c5abc0582a5421ed401e07cde13c775ab76b128de2b7',
  snimkaVolieb: '27ef64e8bc00a495062dde656f8ef2f5cca3fdd3e2bb8a59debc5a97fe201952',
  nahodne: 'c1d230c31c38db40de4a6c9fb44fcf6d0392bf3f03c8c9bf5d51fc00ab5aca36',
}

describe('výstup 18 bez zmeny (bajtovo)', () => {
  it('SHA-256 štartov, generátora, odhadov, odporúčaní, nových výskytov, snímky cien a náhodných volieb sa zhoduje', () => {
    const odtlacky = odtlackySnimky({ definicia: definicia18(), prazdny: prazdnyKonfig18(), prirazka: PRIRAZKA_18, miestnosti: [miestnostiSablony04(), miestnostiStarsie04(), []], starty: ['vzor'], seed: 2026112818, behy: 30 })
    if (process.env.SNIMKA_D3_ZAPIS) {
      // výroba odtlačkov (jednorazovo pri stavbe): SNIMKA_D3_ZAPIS=<priečinok> vitest run …
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-18.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })

  it('SHA-256 štartu „Podľa zákazky“ a doplnenia sa zhoduje', () => {
    const odtlacky = Object.fromEntries(Object.entries(vystupyZakazky()).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_D3_ZAPIS) {
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-18-zakazka.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY_ZAKAZKY)
  })
})
