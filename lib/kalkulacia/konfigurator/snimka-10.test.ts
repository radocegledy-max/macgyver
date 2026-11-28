/**
 * Výstup konfigurátora 10 Svietidlá (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať. Štart „Podľa elektroinštalácie“ (prepojenie s kusmi, J-N4-1) a nové
 * výskyty kariet veci (J-N4-3) sem zatiaľ nepatria – mení ich míľnik 2 jadra (A1).
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { miestnostiSablony04, miestnostiStarsie04 } from '@/lib/testy/elektroinstalacia'
import { definicia10, prazdnyKonfig10, PRIRAZKA_10 } from '@/lib/testy/svietidla'
import { odtlackySnimky } from '@/lib/testy/snimka-modulu'

/** Odtlačky výstupu (vyrobené pri stavbe definície, kolo k17). */
const ODTLACKY: Record<string, string> = {
  definicia: 'aa28fc043325cb22d0184b0fe636c53883042db7f607d56702c342b814f38a02',
  starty: '31e0c20219501148a1efab887376482ea390e0d4ae8a4b2d5d5e3282d5f97880',
  generovanie: '9bfa0f50dbb891279791ecb31eed5be1714ff6fee80a2b6e5704cfb611a40336',
  odhad: 'abc59e284802f775f37da8f1064fa993b814aace9b0b1fe19a36a41ea2f610aa',
  odporucania: 'bfd08feab06b4c454ac244e31822706325d38c94f16742cd820b38a7d1a2620f',
  noveVyskyty: '67dd11675c237224e01302184138517c8287f229bb75d6a48d48be605efb7c1e',
  snimkaVolieb: '88f9ebdfbacccc40db95c9b3f0bc61eb8a8295a7caab183b6e1e766be1c47fd8',
  nahodne: '70ac04a65ff3bc4903c2b4ca08bdd4785774e77e4d85c04964108f732c7e96a0',
}

describe('výstup 10 bez zmeny (bajtovo)', () => {
  it('SHA-256 štartov, generátora, odhadov, odporúčaní, nových výskytov, snímky cien a náhodných volieb sa zhoduje', () => {
    const odtlacky = odtlackySnimky({ definicia: definicia10(), prazdny: prazdnyKonfig10(), prirazka: PRIRAZKA_10, miestnosti: [miestnostiSablony04(), miestnostiStarsie04(), []], starty: ['jedno', 'jednoLed'], bezNovych: ['svietidlo'], seed: 2026112810, behy: 30 })
    if (process.env.SNIMKA_D3_ZAPIS) {
      // výroba odtlačkov (jednorazovo pri stavbe): SNIMKA_D3_ZAPIS=<priečinok> vitest run …
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-10.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
