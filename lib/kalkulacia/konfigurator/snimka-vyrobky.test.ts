/**
 * Výstup konfigurátorov výrobkov 06, 08, 13, 15, 16 (docs/KONFIGURATOR-VYROBKY.md §11.1) sa ďalšími zmenami jadra nesmie
 * zmeniť potichu: SHA-256 z `JSON.stringify` výstupu generátora, odhadov, rýchlych štartov (nad vzorom s Chodbou, bez
 * značky chodba, bez miestností a nad zapnutými vecami), nových výskytov, snímky cien volieb, akcií nad kusmi
 * a výskytmi (klik, ďalší výskyt, kus +/−, vlastná voľba, ✕ riadku) a 40 náhodných volieb každej definície (čísla
 * výskytu, texty do ponuky, vypnuté a ručné súčasti, zaniknuté kódy, „Inde“, vlastné voľby, prepisy cien).
 *
 * Odtlačky vyrobil tento súbor nad jadrom kola k17 (`k17-a1` 0b483d1 + definície D4) – `SNIMKA_VYROBKY_ZAPIS=<súbor>
 * vitest run …`. Zmena odtlačku = zmenený výstup konfigurátora výrobkov – je to chyba v kóde, nie dôvod odtlačok
 * prepísať.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { odoberRiadok, prepniDlazdicu, pridajKus, pridajKusy, pridajVyskyt, pridajVlastnuVolbu, uberKus, vlastnaVolba, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definiciaVyrobkov, KODY_VYROBKOV, miestnostiVyrobkov, prazdnyKonfigVyrobkov, PRIRAZKY_VYROBKOV, snimkaVyrobkov, vecV, vyskytV, type KodVyrobku } from '@/lib/testy/vyrobky'
import type { Miestnost } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, ParameterCeny, StavDlazdice, VolbaCeny, Vyskyt } from './typy'
import { konfigZRychlehoStartu, novyVyskyt, pridajZoStartu } from './volby'

const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')

function vystupyModulu(kod: KodVyrobku, seed0: number): Record<string, unknown> {
  const def = definiciaVyrobkov(kod)
  const m = miestnostiVyrobkov()
  const sady: Miestnost[][] = [m, miestnostiVyrobkov(true), []]
  const gen = (k: KonfigModulu, mm: Miestnost[] = m) => generujModul({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {} })
  const odhad = (k: KonfigModulu, mm: Miestnost[] = m) => odhadVolieb({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKY_VYROBKOV[kod], sadzbaDph: '0.23' })
  const kontext = (mm: Miestnost[] = m, predpona = 'a'): KontextAkcie => ({ definicia: def, miestnosti: mm, vypocet: V, noveId: idVyskytov(predpona) })
  const starty = def.rychleStarty.map((s) => konfigZRychlehoStartu(def, s, prazdnyKonfigVyrobkov(kod), m, V, idVyskytov('s')))
  const vsetky = dlazdiceModulu(def, prazdnyKonfigVyrobkov(kod))
  const veci = vsetky.map((x) => x.dlazdica).filter((dl) => dl.mnozstvo.druh === 'kusyVMiestnostiach')
  const prva = veci[0]!

  // akcie nad kusmi a výskytmi (rozhranie, agent)
  const akcie: unknown[] = []
  const k = kontext(m, 'k')
  let zaklad = prazdnyKonfigVyrobkov(kod)
  for (const x of vsetky) {
    const p = prepniDlazdicu(k, zaklad, x.dlazdica.id)
    akcie.push(p)
    zaklad = p.konfig
  }
  for (const dl of veci) {
    const v = zaklad.dlazdice[dl.id]!.vyskyty[0]!.id
    akcie.push(pridajKus(k, zaklad, dl.id, v, 'm1'), pridajKus(k, zaklad, dl.id, v, null), uberKus(k, zaklad, dl.id, v, Object.keys(zaklad.dlazdice[dl.id]!.vyskyty[0]!.rozmiestnenie?.miestnosti ?? {})[0] ?? null))
    akcie.push(pridajVyskyt(k, zaklad, dl.id), pridajKusy(k, prazdnyKonfigVyrobkov(kod), dl.id, { kusy: '2', miestnosti: ['m3', 'm4'] }))
  }
  for (const r of gen(zaklad).riadky) akcie.push(odoberRiadok(zaklad, r.konfigKluc))
  const cena = prva.parametre.find((p): p is ParameterCeny => p.typ === 'cena')!
  const vv = vlastnaVolba(cena, { nazov: 'Výrobok podľa výkresu', a: null, b: null, cena: '1500', percento: null, vyska: null }, 'snimka')
  if (vv.ok) {
    const sVlastnou = pridajVlastnuVolbu(zaklad, prva.id, cena.id, zaklad.dlazdice[prva.id]!.vyskyty[0]!.id, vv.volba, vv.cena, { snimka: undefined, prirazka: PRIRAZKY_VYROBKOV[kod] })
    akcie.push(sVlastnou, gen(sVlastnou), odhad(sVlastnou))
  }
  akcie.push(gen(zaklad), odhad(zaklad))

  return {
    definicia: def,
    starty,
    pridajZoStartu: sady.flatMap((mm, i) => def.rychleStarty.map((s) => pridajZoStartu(def, s, prazdnyKonfigVyrobkov(kod), mm, V, idVyskytov(`p${i}`)))),
    pridajNadZapnutymi: def.rychleStarty.map((s) => pridajZoStartu(def, s, starty[0]!, m, V, idVyskytov('z'))),
    generovanie: sady.flatMap((mm) => starty.map((x) => gen(x, mm))),
    odhad: starty.map((x) => odhad(x)),
    noveVyskyty: sady.flatMap((mm) => vsetky.flatMap((x) => [true, false].map((prvy) => novyVyskyt(def, x.dlazdica, starty[0]!, mm, V, { id: 'nv', prvy })))),
    snimkaVolieb: [...starty.map((x) => snimkaVolieb(def, x, null)), ...starty.map((x) => snimkaVolieb(def, { ...x, ceny: {} }, snimkaVyrobkov(kod))), snimkaVolieb(def, zaklad, snimkaVyrobkov(kod))],
    akcie,
    nahodne: nahodne(kod, seed0, 40),
  }
}

/** 40 náhodných volieb definície (deterministický generátor). */
function nahodne(kod: KodVyrobku, seed0: number, behy: number): unknown[] {
  const def = definiciaVyrobkov(kod)
  let seed = seed0
  const n = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vsetky = dlazdiceModulu(def, prazdnyKonfigVyrobkov(kod))
  const katalogy = Object.keys(snimkaVyrobkov(kod)).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    const miestnosti = (n() < 0.5 ? miestnostiVyrobkov() : miestnostiVyrobkov(true)).filter(() => n() < 0.85)
    const kody = [...miestnostiVyrobkov().map((m) => m.kod), 'm9']
    const dlazdice: Record<string, StavDlazdice> = {}
    const vlastneVolby: KonfigModulu['vlastneVolby'] = {}
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    let i = 0
    for (const { dlazdica: dl } of vsetky) {
      if (n() < 0.3) continue
      const vyskyty: Vyskyt[] = []
      for (let j = 0; j < 1 + Math.floor(n() * 2); j++) {
        const id = `n${beh}-${++i}`
        const parametre: Vyskyt['parametre'] = {}
        for (const p of dl.parametre) {
          if ('volby' in p && n() < 0.8) parametre[p.id] = p.volby[Math.floor(n() * p.volby.length)]!.id
          else if (p.typ === 'cena' && p.vlastna && n() < 0.5) {
            const x: VolbaCeny = { id: `x-${id}`, nazov: `Podľa výkresu ${id}`, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [...p.vlastna.znacky], katalog: null, rozmer: null }
            vlastneVolby[`${dl.id}.${p.id}`] = [...(vlastneVolby[`${dl.id}.${p.id}`] ?? []), x]
            parametre[p.id] = x.id
            if (n() < 0.7) prepisyCien[`${dl.id}.${p.id}.${x.id}`] = { predajMj: (n() * 3000).toFixed(2), nakupMj: null }
          } else if (p.typ === 'cislo' && n() < 0.7) parametre[p.id] = (n() * 5).toFixed(n() < 0.5 ? 1 : 2)
          else if (p.typ === 'text' && n() < 0.4) parametre[p.id] = n() < 0.2 ? '  ' : `dekor ${beh}`
        }
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const r = n()
          if (r < 0.15) sucasti[s.id] = { zapnuta: n() < 0.5 }
          else if (r < 0.22 && s.upravitelna) sucasti[s.id] = { mnozstvo: String(1 + Math.floor(n() * 5)) }
          else if (r < 0.3 && s.upravitelna && s.mnozstvo.druh === 'hlavne' && s.mnozstvo.delitel !== undefined) sucasti[s.id] = { delitel: (4 + n() * 3).toFixed(1), rezerva: String(Math.floor(n() * 20)) }
        }
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => n() < 0.3).map((kod) => [kod, 1 + Math.floor(n() * 4)]))
          vyskyty.push(n() < 0.08 ? { ...vecV(id, {}, parametre), rozmiestnenie: undefined, sucasti } : vecV(id, kusy, parametre, Math.floor(n() * 3), { sucasti }))
        } else {
          vyskyty.push(
            vyskytV(id, {
              parametre,
              sucasti,
              miestnosti: dl.mnozstvo.druh === 'miestnosti' ? kody.filter(() => n() < 0.35) : [],
              vlastne: dl.mnozstvo.druh === 'rucne' && n() < 0.6 ? String(Math.floor(n() * 300)) : null,
            }),
          )
        }
      }
      dlazdice[dl.id] = { zapnuta: n() < 0.9, vyskyty }
    }
    for (const id of katalogy) if (n() < 0.12) prepisyCien[`k-${id}`] = { predajMj: (n() * 2000).toFixed(2), nakupMj: n() < 0.5 ? null : (n() * 1500).toFixed(4) }
    const konfig = prazdnyKonfigVyrobkov(kod, { dlazdice, vlastneVolby, prepisyCien })
    const g = generujModul({ definicia: def, konfig, miestnosti, vypocet: { ...V }, zdroje: {} })
    expect(g.chyby, `${kod} beh ${beh}`).toEqual([])
    expect(new Set(g.riadky.map((r) => r.konfigKluc)).size).toBe(g.riadky.length)
    const o = odhadVolieb({ definicia: def, konfig, miestnosti, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKY_VYROBKOV[kod], sadzbaDph: '0.23' })
    out.push({ g, predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, kroky: o.kroky })
    out.push(def.rychleStarty.map((s) => pridajZoStartu(def, s, konfig, miestnosti, V, idVyskytov(`r${beh}-`))))
  }
  return out
}

/** Odtlačky výstupu (`k17-a1` 0b483d1 + definície D4). */
const ODTLACKY: Record<string, Record<string, string>> = {
  kamenarstvo: {
    definicia: '48014e473a446640ace48f48ec87ba38063bc2129caffae99d09d8e84f8fa9d9',
    starty: 'ee3e22c03af66915a4030d992aa724cdd7c54193f60bbefa9d78383b1ad54277',
    pridajZoStartu: '89fed87c486e1f205b98834b9c44b2e3601cbe1b1ae1c3df1fc5e33822f32495',
    pridajNadZapnutymi: '1633da1e39a4d4334f88db8513af9fd9e9247c817e285e23aa7ba2d6ac44aff1',
    generovanie: '1f7cb9baa282814b5aa0b8da35aa44eff6ae02915e80b6013c29cf6e7a2e4a91',
    odhad: 'aad140f8ac31ee9fa4f2e287a8a418d610b6693fa340c0d25f5ea864fb541bfd',
    noveVyskyty: '4d34a79e4f6c841da3a7d4f7b1adc5550866d8dca55cbb22e2c01d069fceb5ed',
    snimkaVolieb: 'd9b1adc63e13167d7502761593f4b564c36a8dfbb32874053991fdb4805d00d2',
    akcie: '3e07070a7fe092ed9454fb0b8dc4ada658fcb5865a72f338c6d16a3d19d2f4a3',
    nahodne: 'be85f793b4cd6a78a91bbb34b26bf4acec99d056b4a4ddfbf63b7aa341525dc1',
  },
  kovovyroba: {
    definicia: '187b806fb0877847074cc82e2be52f830769d2b3bcd4c969dc016ccf437fe8ed',
    starty: '357a05561adf957aa85393896432cd2bb25597ccd9416c11f2f83e0d23d4f934',
    pridajZoStartu: 'f7d7da91a9b929409a4af51e4a4a96e539e0670006b9a36ce5f23f5877646413',
    pridajNadZapnutymi: '320aaac1c6f8a097dc7abd920976c7f96ba6e657b9dc4ce16d293ae49cf7e573',
    generovanie: '57c477ee311ddc7d2b2f86e597d1aa47eda263cc1111eb5b1d3cf76ba5c48b5a',
    odhad: '8cf7d1459217f43bc2897845178ed3182d5b06b7cbdcc5741359daee1dc8601d',
    noveVyskyty: '291a41747b9d5f7ac98347d5b50a2d5f540694dc907b9b4a465ae956c02ed4b8',
    snimkaVolieb: '357a4e03c8c2fa120a729de896eb385d917f50bfc6387875d04cc799b2f3cd55',
    akcie: '3be0cbf09d742c3752529662d1cd7286aa1e02b34cc87d4cd994cbf893f1bb6b',
    nahodne: 'b4676246e8ff3087a9bf45d310a6a0df68bd65bf9006a41e66df64f89367a9d7',
  },
  'vstavany-nabytok': {
    definicia: 'cb729a628e88b8e1f3801a38bfcff1e9ae2b3cecdf37430826482f3b89a055d7',
    starty: 'f95772ffe97d7805f31cf42cf565518ec5038f3964e915a29373ac8e37e4207e',
    pridajZoStartu: '2b09d99395d9dc94ed1a7b93c1ec14d5b232e7a2398fe63e76f044a8a67290a3',
    pridajNadZapnutymi: '43c603850f03630164044e6b326b0e05d55c8928accd841087cfe843f5c184ae',
    generovanie: 'a369f8396e08da22d90a02bf682b02f434538419e140f42c0e964197205da854',
    odhad: '49844753e6d01648cf029ec6d8ca16440ac5e5c5ee5af530519f83e429f290a2',
    noveVyskyty: '95be113bdfc6725d0e820c61b329367e0cca813a37faefd384d3e5d3eba18d80',
    snimkaVolieb: '3c5c55b2c34f9220a3f86f78608d46138b045c1b301cbd4e557661d973453d0f',
    akcie: '8ab3dbd26530950eeb78155e152bb725a477e9700952ff0f9263b10d9ed8f87d',
    nahodne: 'cdf31d322c095ba471b17e81bd61a23ce96a828dbd767b8490275349acbf221d',
  },
  calunenie: {
    definicia: 'd3b3be6b8356226ba2cf387865873c3f4bc679d9c060a6c5f51090cf0d37f710',
    starty: '5b619ef453f4c94b2aeb67909e4ed10d9891242a199546d9e60f0f167c64c0c4',
    pridajZoStartu: '0840f809c9d221f1850c0672bc027cf9351ea0116808d20eba1e3647bb2dc594',
    pridajNadZapnutymi: '0e73ca62b32ee1139a4e799ce388e8dbc794130d749840893535577446e7c0f1',
    generovanie: '30d8ba82348c32a55db8a3726c62beef2d8c17bbc58bed8b6c2b45eac5c5b57f',
    odhad: '270efeff56544a8333c3e67b2fe5d1abfbfca2db1789ccaac670d1c1413c86ee',
    noveVyskyty: '75132d5b8304a024b2aa69fe15c6536dfba90f43ed97c9f8346a9aefdc2dd274',
    snimkaVolieb: '5bfa415f358cf483cd8c7317ae8c6b0d8b797b85159e19f3665921701ebbdc83',
    akcie: '6858888def9332e9f4c599e78d36b74938ebc52d4643a0509d084c9dde94ee9d',
    nahodne: '44fca378766debe099ee1eef80fa3353275adc0f77b2f631c9de84669b782db5',
  },
  mobiliar: {
    definicia: '93ef0797dd16a17943f9864d8672c36206b8de0791f35e171b4d6843568501da',
    starty: 'e68fc31c6b7536a7cb1c094151c6b72590e746163ebb20805559acbf80edff67',
    pridajZoStartu: '0ae9afa2a9e134fc55c33085ad8d89eb85e2cb148f1d3b94b6a957367d9e39b9',
    pridajNadZapnutymi: '3367e3398ac8659a3931e703e0ae18f772512bb7db0ef9a5761c94695ec01332',
    generovanie: '77f8f1d79020649cf0f6a2977a9f9ec3fb4088abe131a91701b9a66679005538',
    odhad: '847cff1bd02e0399d8d0ec328d03ad99dc3ad9ce1fbbb7a5c80ae4a18fedd966',
    noveVyskyty: 'bf85052df69c247ac399a3fed746c8679336aa3b94316d920eb22c20b061c9d0',
    snimkaVolieb: '464b7003fb2abcc35d699eacb396366ec37723c071ca5c7fd4b0f1bdb571e2b0',
    akcie: 'f48b1ab6a205c0f95d5a79cc3db58c3b767153b9cf4b642c703d3344dab23aa4',
    nahodne: '4d59c8271a513ea939a1a4f3af6559454cb7f388f92bbfb71e9f10fd5b431125',
  },
}

describe('výstup konfigurátorov výrobkov bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, rýchlych štartov, nových výskytov, snímky cien, akcií a náhodných volieb 06, 08, 13, 15, 16', () => {
    const odtlacky = Object.fromEntries(KODY_VYROBKOV.map((kod, i) => [kod, Object.fromEntries(Object.entries(vystupyModulu(kod, 20261128 + i)).map(([k, x]) => [k, odtlacok(x)]))]))
    if (process.env.SNIMKA_VYROBKY_ZAPIS) {
      writeFileSync(process.env.SNIMKA_VYROBKY_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
