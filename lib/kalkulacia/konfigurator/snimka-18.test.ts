/**
 * Výstup konfigurátora 18 Režijné náklady (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať. Štart „Podľa zákazky“ (J-N6-2) sem zatiaľ nepatrí – zavádza ho
 * míľnik 2 jadra (A1).
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { miestnostiSablony04, miestnostiStarsie04 } from '@/lib/testy/elektroinstalacia'
import { definicia18, prazdnyKonfig18, PRIRAZKA_18 } from '@/lib/testy/rezia'
import { odtlackySnimky } from '@/lib/testy/snimka-modulu'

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
})
