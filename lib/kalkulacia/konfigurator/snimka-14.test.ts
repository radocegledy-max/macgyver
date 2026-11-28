/**
 * Výstup konfigurátora 14 Elektrospotrebiče (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { miestnostiSablony04, miestnostiStarsie04 } from '@/lib/testy/elektroinstalacia'
import { definicia14, prazdnyKonfig14, PRIRAZKA_14 } from '@/lib/testy/elektrospotrebice'
import { odtlackySnimky } from '@/lib/testy/snimka-modulu'

/** Odtlačky výstupu (vyrobené pri stavbe definície, kolo k17). */
const ODTLACKY: Record<string, string> = {
  definicia: '382f1c26882b4346cd71d076e5324df8b5076318f3b337c32c91a584b083e249',
  starty: 'dd9dc73d84d3087f9597d9e4e7c960433d0e6f908d858dce4ab315513de8fa98',
  generovanie: 'cb46ab719f83a2158629fa5f948fc9b2d89728c9243e1bbb63a343fe300eba05',
  odhad: '3fcef7813a71d27d8190f876b2d75fbedda1f15489796696db5eff6e4fa9800d',
  odporucania: '768676afe186cb0816d42ba14b500127161991037c850e057fb55898591aa185',
  noveVyskyty: '49a51fa66bf4bd9830292613b908042a00b4619082285a5d6bca86a62498faa8',
  snimkaVolieb: '7474c1b10395c606e4eec9c258f7ae9882bb53fe432fb4a0a423b3a538cb5ddc',
  nahodne: '5eff5898df813b917d7199e238c6104999b89ec7baeb6f5ea630bf942f25df04',
}

describe('výstup 14 bez zmeny (bajtovo)', () => {
  it('SHA-256 štartov, generátora, odhadov, odporúčaní, nových výskytov, snímky cien a náhodných volieb sa zhoduje', () => {
    const odtlacky = odtlackySnimky({ definicia: definicia14(), prazdny: prazdnyKonfig14(), prirazka: PRIRAZKA_14, miestnosti: [miestnostiSablony04(), miestnostiStarsie04(), []], seed: 2026112814, behy: 30 })
    if (process.env.SNIMKA_D3_ZAPIS) {
      // výroba odtlačkov (jednorazovo pri stavbe): SNIMKA_D3_ZAPIS=<priečinok> vitest run …
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-14.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
