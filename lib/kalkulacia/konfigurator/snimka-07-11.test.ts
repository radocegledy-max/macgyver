/**
 * Výstup konfigurátorov 07 Okná a 11 Dvere (docs/KONFIGURATOR-OKNA-DVERE.md §7.1 bod 2): SHA-256 z `JSON.stringify`
 * výstupu generátora, odhadov, rýchlych štartov (miestnosti vzoru, zo šablóny, staršia zákazka, bez miestností),
 * nových výskytov, akcií vecí a riadkov, odporúčaní, snímky cien volieb a 40 náhodných volieb (`lib/testy/snimka-vystupu.ts`).
 * Odtlačky sa vyrobili po stavbe kola k17 (definícia 07 / 11 revízia 1 nad jadrom k17) a odvtedy sa neprepisujú:
 * zmena odtlačku = zmenený výstup 07 / 11 – chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { definicia07, ine01Kusy, miestnosti07, miestnostiSablony, miestnostiStarsie, prazdnyKonfig07, PRIRAZKA_07, snimka07 } from '@/lib/testy/okna'
import { definicia11, prazdnyKonfig11, PRIRAZKA_11, snimka11 } from '@/lib/testy/dvere'
import { odtlacok, vystupySnimky } from '@/lib/testy/snimka-vystupu'

const MIESTNOSTI = [miestnosti07, miestnostiSablony, miestnostiStarsie]
const ine = ine01Kusy({ parapety: '4', spalety: '4', bezpDvere: '1', intDvere: '6', puzdro: '1' })

const vystupy = () => ({
  okna: vystupySnimky({ definicia: definicia07(), prazdny: () => prazdnyKonfig07(), ceny: snimka07, prirazka: PRIRAZKA_07, miestnosti: MIESTNOSTI, ine }),
  dvere: vystupySnimky({ definicia: definicia11(), prazdny: () => prazdnyKonfig11(), ceny: snimka11, prirazka: PRIRAZKA_11, miestnosti: MIESTNOSTI, ine }),
})

/** Odtlačky výstupu po stavbe kola k17. */
const ODTLACKY: Record<string, Record<string, string>> = {
  okna: {
    definicia: '2583a5dced760b0dbf82703ba82a2f67a400a27367a3dd52902b49b2d4e7dbd0',
    starty: 'abd5181882e1506f01acbc43f69c7348f80458b46fef28d8f99c617576a88329',
    pridajZoStartu: 'db0906382425745a68809dbcda30c35720dde746ab56b42044dfed8107585c84',
    pridajNadZapnutymi: 'c08c446fe9fee04f60dc9042ea631e0a4544609204293fcd57c5a1c37cfea4d0',
    generovanie: 'bcc949f4825fbe68deaee4b9e0f9525e75ba6d7a7534b745471c847c0e158922',
    odhad: '3b848fdaeb3107b9573737591bc77dc6a57a6a26da6854f42f99a0e99b77c16c',
    noveVyskyty: 'e60affacd0c31fd09002953bb65bac9fd4c82a1e883a082420a757134c8c1ef2',
    akcie: '1f625915db993873141b5ee4143db95f75a0b5eb782c5928f4de571239560457',
    odporucania: 'b3c59eddd1f41bc570d65c5fa55ab8654077c5db83abb992463e58b5fd3ba324',
    snimkaVolieb: 'b3fd5b09297f3f6a6c0c922023fe0f870762e2d74c36d3aad4df17ebc6cd58d9',
    nahodne: 'dece0fc8e24bd18555b808ef161e25452c9aad482c987802439e653999aa5c5c',
  },
  dvere: {
    definicia: '371509763432edc28a2a17cf18be0a55de33b2be1a044ea3d1af17a4ee543aaf',
    starty: '9bbe02cecc7391298483047d7aa37fbe6e3b80755fed24d44f6871274cc70db4',
    pridajZoStartu: '10cdc7de1e9f2968324259d628797990272e8cb42aebc18324b34731074b7e0f',
    pridajNadZapnutymi: '1d0800265629db6e36188db24f62ab1b6b2b5025cefa5bac1e956141d68980ce',
    generovanie: '6b58a4d1b95cc1dc95820bd2867f8b66274466ab40580e8a26aabfdf46d439e1',
    odhad: '86bc36074fc31ad24f68bd1eb3e625ebd1c7f9ac435b6ece134660a8d4816fdd',
    noveVyskyty: 'ee1a031872ba76361dd394b994a97b783852c7884d4d282e874b8886e38a3ac6',
    akcie: '15299012ff97ddb20469609acd3cdccb6977f3b0f24af0722afcf460d213fedc',
    odporucania: 'eb53eddfdd27ef4e7725a9c3ec16d6d7757f356d25c3fb100bbfa025c2647e81',
    snimkaVolieb: '4e8c72caffc640043c977053d57fc92ba731f2c5b2c0f9c80f3c6af0040c411e',
    nahodne: 'd9f5b489eed7a15c8b0bff5d2c9415b21d38d694ebb31e4ff54c5305820bc0a5',
  },
}

describe('výstup 07 a 11 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, štartov, nových výskytov, akcií, odporúčaní, snímky cien a náhodných volieb', () => {
    const odtlacky = Object.fromEntries(Object.entries(vystupy()).map(([kod, v]) => [kod, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, odtlacok(x)]))]))
    if (process.env.SNIMKA_ZAPIS) {
      // výroba odtlačkov po stavbe (jednorazovo, kolo k17): SNIMKA_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
