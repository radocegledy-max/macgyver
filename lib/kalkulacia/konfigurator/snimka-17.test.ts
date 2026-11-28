/**
 * Výstup konfigurátora 17 Klimatizácie (docs/KONFIGURATOR-KLIMATIZACIE.md §6.1): SHA-256 z `JSON.stringify` výstupu
 * generátora, odhadov, rýchlych štartov (miestnosti vzoru so `spalna`, staršia zákazka bez nej, bez miestností), nových
 * výskytov (výkon podľa plochy), akcií vecí a riadkov, odporúčania, snímky cien volieb a 40 náhodných volieb (aj dĺžka
 * trasy) – `lib/testy/snimka-vystupu.ts`. Odtlačky sa vyrobili po stavbe kola k17 a odvtedy sa neprepisujú: zmena
 * odtlačku = zmenený výstup 17 – chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { definicia17, miestnosti17, prazdnyKonfig17, PRIRAZKA_17, snimka17 } from '@/lib/testy/klimatizacie'
import { miestnostiVzoru } from '@/lib/testy/konfigurator'
import { odtlacok, vystupySnimky } from '@/lib/testy/snimka-vystupu'

/** Veľká Obývačka (7 × 6 m → 5 kW) – štart „Do každej izby“ rozdelí výskyty podľa pásma. */
const velkaObyvacka = () => miestnosti17().map((m) => (m.kod === 'm1' ? { ...m, dlzka: '7', sirka: '6' } : m))

const vystupy = () => vystupySnimky({ definicia: definicia17(), prazdny: () => prazdnyKonfig17(), ceny: snimka17, prirazka: PRIRAZKA_17, miestnosti: [miestnosti17, miestnostiVzoru, velkaObyvacka] })

/** Odtlačky výstupu po stavbe kola k17. */
const ODTLACKY: Record<string, string> = {
  definicia: '160e003a664af47dcbb652c0a450c6ac668d76d06a0ac7e799b6e63fbc63f41f',
  starty: '5f5294c49fcc876fe77350641f4febe2f237f9db81346f927bf58f15601d2c0b',
  pridajZoStartu: '0b467e398d7f31799cc0eac3bf448969dd33e179718352c508caaf83add68db2',
  pridajNadZapnutymi: '9b4c59574f3f4e1041bf09e0b546f6eb0ae1c891b800fa12d8c23962d50a9626',
  generovanie: '5c11a080025dc24de65e44dc0234776fc88a287ce456cd3820dd4e0ba64b3cf2',
  odhad: '7ea03370f7c997af5c96c17a89ee82e0cd8d0556e6ecadc3bc502a3b59701f07',
  noveVyskyty: 'c054c55c8f01eaadbc737f35ff5c5746f3ac2a39e12cf8fb026e72d8e4463352',
  akcie: 'af1b5183e867b0ba4286e533c6ea0dd37e5de60134c84700bc76865f448f2d0a',
  odporucania: '55812cfeb626bcbe4330aa70487e63ead572a44b71b23beb550083ec8cc23ec8',
  snimkaVolieb: 'd2b734003f4c0e76c998b3a5ccfed4f343bc2d2e872de77fe42b1044c5f2f4f2',
  nahodne: 'cd193bb4310f12315e59ada05c7e87c6f0b8ae2aaad80925f695f3a01f247a58',
}

describe('výstup 17 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, štartov, nových výskytov, akcií, odporúčania, snímky cien a náhodných volieb', () => {
    const odtlacky = Object.fromEntries(Object.entries(vystupy()).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_ZAPIS) {
      // výroba odtlačkov po stavbe (jednorazovo, kolo k17): SNIMKA_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
