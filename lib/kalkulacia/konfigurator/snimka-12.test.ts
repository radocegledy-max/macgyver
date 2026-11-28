/**
 * Výstup konfigurátora 12 Drez, batéria a vybavenie kuchyne (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { miestnostiSablony04, miestnostiStarsie04 } from '@/lib/testy/elektroinstalacia'
import { definicia12, prazdnyKonfig12, PRIRAZKA_12 } from '@/lib/testy/drez'
import { odtlackySnimky } from '@/lib/testy/snimka-modulu'

/** Odtlačky výstupu (vyrobené pri stavbe definície, kolo k17). */
const ODTLACKY: Record<string, string> = {
  definicia: 'e07a7f89df0842ab3740c3302e49f2ee86e1cbcd5f9ce2dec68b66938340cecd',
  starty: 'b7c2463cd93091d60214d776cef3d6bfd981c26bad741435ccd2ff1f461830ef',
  generovanie: '1637874c79fde10bef9124746104b479f26d5aa5120a059952cbbdfb87530f04',
  odhad: '3e6660016c74075a45882d8fd73d5ff5906415439af91498fae18f3e278fd80b',
  odporucania: '1bc7611a15c5d3759da9727516f648f480abf66dd34d6b9a5d5d076499f23afb',
  noveVyskyty: '0552243baaeb5f2383fe7994f70ef9f933d557899c90dae2b925832bcf4e771a',
  snimkaVolieb: '232e3f7d38afa482f0cf32e5e59289a4fc9385caa635088b0c470a674e891d69',
  nahodne: 'cb1278cd6db0bcc99c8e05fd8b5abf61610490788480e9b69f2d69161ab57d07',
}

describe('výstup 12 bez zmeny (bajtovo)', () => {
  it('SHA-256 štartov, generátora, odhadov, odporúčaní, nových výskytov, snímky cien a náhodných volieb sa zhoduje', () => {
    const odtlacky = odtlackySnimky({ definicia: definicia12(), prazdny: prazdnyKonfig12(), prirazka: PRIRAZKA_12, miestnosti: [miestnostiSablony04(), miestnostiStarsie04(), []], seed: 2026112812, behy: 30 })
    if (process.env.SNIMKA_D3_ZAPIS) {
      // výroba odtlačkov (jednorazovo pri stavbe): SNIMKA_D3_ZAPIS=<priečinok> vitest run …
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-12.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
