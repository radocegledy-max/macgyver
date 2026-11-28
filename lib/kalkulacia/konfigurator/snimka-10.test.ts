/**
 * Výstup konfigurátora 10 Svietidlá (kolo k17, balík D3) sa ďalšími zmenami jadra nesmie zmeniť potichu: SHA-256 výstupu
 * rýchlych štartov (šablóna, staršia zákazka, bez miestností), generátora a odhadov nad ich voľbami, odporúčaní, nových
 * výskytov, snímky cien volieb a 30 náhodných volieb (`lib/testy/snimka-modulu.ts`). Zmena odtlačku = zmenený výstup –
 * je to chyba v kóde, nie dôvod odtlačok prepísať. Štart „Podľa elektroinštalácie“ (prepojenie s kusmi, J-N4-1) a akcie
 * kariet veci (J-N4-3) majú vlastné odtlačky (druhý test, vyrobené po zlúčení jadra A1).
 */
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pridajKartu, pridajPodlaPrepojenia, uberKus } from '@/lib/konfigurator/dynamicky/akcie'
import { definicia04, miestnostiSablony04, miestnostiStarsie04, prazdnyKonfig04 } from '@/lib/testy/elektroinstalacia'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia10, ine04, prazdnyKonfig10, PRIRAZKA_10 } from '@/lib/testy/svietidla'
import { odtlacok, odtlackySnimky } from '@/lib/testy/snimka-modulu'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import { konfigZRychlehoStartu, navrhPrepojenia, pridajZoStartu } from './volby'

/**
 * Prepojenie na svetlá 04 a karty veci nad jadrom k17 (J-N4-1 – J-N4-3): štart „Podľa elektroinštalácie“ nad tromi
 * variantmi miestností a troma štartmi 04, návrh po pridaní, „Pridať“ z pásu, karty (ťuk, „−“, štart do pridanej karty).
 */
function vystupyPrepojenia(): Record<string, unknown> {
  const def = definicia10()
  const d04 = definicia04()
  const elektro = def.rychleStarty.find((s) => s.id === 'elektro')!
  const dl = def.kroky[0]!.dlazdice[0]!
  const out: Record<string, unknown> = { starty: [], navrhy: [], akcie: [] }
  for (const [i, mm] of [miestnostiSablony04(), miestnostiStarsie04(), miestnostiSablony04().filter((x) => x.nazov !== 'WC'), []].entries()) {
    for (const s04 of d04.rychleStarty) {
      const k04 = konfigZRychlehoStartu(d04, s04, prazdnyKonfig04(), mm, V, idVyskytov(`e${i}`))
      const ine = ine04(mm, k04)
      const p = pridajZoStartu(def, elektro, prazdnyKonfig10(), mm, V, idVyskytov(`s${i}`), undefined, ine)
      const o = odhadVolieb({ definicia: def, konfig: p.konfig, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_10 })
      ;(out.starty as unknown[]).push({ p, g: o.generovanie, predaj: o.predaj })
      ;(out.navrhy as unknown[]).push(navrhPrepojenia(def, p.konfig, dl, ine, mm), navrhPrepojenia(def, prazdnyKonfig10(), dl, ine, mm))
      ;(out.akcie as unknown[]).push(pridajPodlaPrepojenia({ definicia: def, miestnosti: mm, vypocet: V, noveId: idVyskytov(`p${i}`), ine }, prazdnyKonfig10(), 'svietidlo', ine))
    }
  }
  const m = miestnostiSablony04()
  const k = { definicia: def, miestnosti: m, vypocet: V, noveId: idVyskytov('k') }
  let konfig = prazdnyKonfig10()
  for (const v of dl.parametre[0]!.typ === 'cena' ? dl.parametre[0]!.volby : []) {
    const r = pridajKartu(k, konfig, 'svietidlo', v.id)
    ;(out.akcie as unknown[]).push(r)
    konfig = r.konfig
  }
  const jedno = def.rychleStarty.find((s) => s.id === 'jednoLed')!
  const doKariet = pridajZoStartu(def, jedno, konfig, m, V, idVyskytov('d'))
  ;(out.akcie as unknown[]).push(doKariet, pridajZoStartu(def, jedno, doKariet.konfig, m, V, idVyskytov('d2')))
  const prvy = doKariet.konfig.dlazdice.svietidlo!.vyskyty[0]!
  ;(out.akcie as unknown[]).push(uberKus(k, doKariet.konfig, 'svietidlo', prvy.id, 'm1'), uberKus(k, uberKus(k, doKariet.konfig, 'svietidlo', prvy.id, 'm1').konfig, 'svietidlo', prvy.id, 'm2'))
  return out
}

/** Odtlačky prepojenia a kariet veci (vyrobené po zlúčení jadra A1, kolo k17). */
const ODTLACKY_PREPOJENIA: Record<string, string> = {
  starty: '14626414d7b09c6e68779a045ae40d85bcfe70785153a2585ec077f93db49fad',
  navrhy: '7fc8a3cb0ddf51111328b917b9deda4d7acca10d25d7f19d98094b978b2484a5',
  akcie: '1dc3f3f2248790ce999197da612c2804560b98b723ee5e9151a8e7d49dd2d57e',
}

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

  it('SHA-256 štartu „Podľa elektroinštalácie“, návrhov a akcií kariet veci sa zhoduje', () => {
    const odtlacky = Object.fromEntries(Object.entries(vystupyPrepojenia()).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_D3_ZAPIS) {
      writeFileSync(`${process.env.SNIMKA_D3_ZAPIS}/snimka-10-prepojenie.json`, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY_PREPOJENIA)
  })
})
