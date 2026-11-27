/**
 * Výstup konfigurátora 03 Zdravotechnika sa rozšírením jadra o konfigurátor 04 (docs/KONFIGURATOR-ELEKTROINSTALACIA.md
 * §9.1 krok 0) nezmenil ani o bajt: SHA-256 z `JSON.stringify` výstupu generátora, odhadov, rýchlych štartov (aj bez
 * miestností a nad zapnutými vecami), nových výskytov, snímky cien volieb, akcií nad kusmi a 40 náhodných volieb 03
 * (rozmiestnenie, zaniknuté kódy, „Inde“, vlastná voľba, prepis `k-<uuid>`, vlastná položka veci, výskyty bez kusu) nad
 * rovnakými vstupmi ako kód pred kolom k15 (`k15` 1eb51b4 = `main` 2c9faf1 + návrh). Odtlačky sa vyrobili týmto istým
 * súborom nad pôvodným kódom. Zmena odtlačku = zmenený výstup 03 – je to chyba v kóde, nie dôvod odtlačok prepísať.
 *
 * Kolo k16 (docs/KONFIGURATOR-PODLAHA.md §9.1 krok 0): pribudli výbery miestností štartov 03 (`vyberMiestnosti`),
 * ✕ v rozpočte nad každým riadkom štartov (`odoberRiadok`) a rýchle štarty bez miestností – odtlačky nad `k16` 2567918
 * pred zmenou jadra.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  nastavMnozstvoSucasti,
  odoberRiadok,
  odoberVyskyt,
  prepniDlazdicu,
  pridajKus,
  pridajKusy,
  pridajVyskyt,
  rozmiestniPodlaNavrhu,
  rychlyStart,
  uberKus,
  zapniDlazdicu,
  zvolParameter,
  type KontextAkcie,
} from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia03, idKatalogu03, konfig03, prazdnyKonfig03, PRIRAZKA_03, snimka03, vec } from '@/lib/testy/zdravotechnika'
import type { Miestnost } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, SnimkaCeny, StavDlazdice, VlastnaDlazdica, VolbaCeny, Vyskyt } from './typy'
import { konfigZRychlehoStartu, novyVyskyt, pridajZoStartu, vyberMiestnosti } from './volby'

const d3 = definicia03()
/** Miestnosti vzoru tak, ako boli pred kolom k15 (šablóna Chodba bez značky `chodba`). */
const vzor = (): Miestnost[] => miestnostiVzoru().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'chodba') }))
/** Vzor bez značky `wc` (staršie zákazky). */
const bezWc = (): Miestnost[] => vzor().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc') }))
const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const gen = (k: KonfigModulu, m: Miestnost[] = vzor()) => generujModul({ definicia: d3, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {} })
const odhad = (k: KonfigModulu, m: Miestnost[] = vzor()) => odhadVolieb({ definicia: d3, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_03, sadzbaDph: '0.23' })
const kontext = (m: Miestnost[] = vzor(), predpona = 'a'): KontextAkcie => ({ definicia: d3, miestnosti: m, vypocet: V, noveId: idVyskytov(predpona) })

/** Snímka cien 03 s názvom položky (snímka volieb ho pri 03 vynechá – riadky 03 názov z nej neberú). */
function snimkaSNazvom(): Record<string, SnimkaCeny> {
  return Object.fromEntries(Object.entries(snimka03()).map(([id, s], i) => [id, i % 3 === 0 ? { ...s, nazov: `Položka ${i}` } : s]))
}

const KORADO: VolbaCeny = { id: 'x-kor', nazov: 'Korado 22 600 × 1000', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null }

function nahodne03(seed0: number, behy: number): unknown[] {
  let seed = seed0
  const nahodne = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vsetky = dlazdiceModulu(d3, prazdnyKonfig03())
  const katalogy = Object.keys(snimka03()).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    // niektoré miestnosti vzoru zákazka nemá (zaniknuté kódy), m8 a m9 nikdy
    const miestnosti = vzor().filter(() => nahodne() < 0.85)
    const kody = [...vzor().map((m) => m.kod), 'm8', 'm9']
    const dlazdice: Record<string, StavDlazdice> = {}
    let n = 0
    let prvaVec: { dlazdica: string; vyskyt: string } | null = null
    for (const x of vsetky) {
      if (nahodne() < 0.3) continue
      const dl = x.dlazdica
      const vyskyty: Vyskyt[] = []
      for (let i = 0; i < 1 + Math.floor(nahodne() * 2); i++) {
        const parametre: Vyskyt['parametre'] = {}
        for (const p of dl.parametre) {
          if (!('volby' in p)) continue
          if (p.id === 'typ' && nahodne() < 0.25) parametre[p.id] = KORADO.id
          else if (nahodne() < 0.8) parametre[p.id] = p.volby[Math.floor(nahodne() * p.volby.length)]!.id
        }
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const r = nahodne()
          if (r < 0.2) sucasti[s.id] = { zapnuta: nahodne() < 0.5 }
          else if (r < 0.3) sucasti[s.id] = { mnozstvo: String(1 + Math.floor(nahodne() * 5)) }
        }
        const id = `n${beh}-${++n}`
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => nahodne() < 0.25).map((kod) => [kod, 1 + Math.floor(nahodne() * 3)]))
          // výskyt bez kusu (AI, skript) – rozmiestnenie prázdne alebo chýba
          const r = nahodne()
          const v = r < 0.06 ? vec(id, {}, 0, { parametre, sucasti }) : r < 0.1 ? { ...vec(id, {}, 0, { parametre, sucasti }), rozmiestnenie: undefined } : vec(id, kusy, Math.floor(nahodne() * 3), { parametre, sucasti })
          vyskyty.push(v)
          prvaVec ??= { dlazdica: dl.id, vyskyt: id }
        } else {
          vyskyty.push({
            id,
            parametre,
            miestnosti: [],
            vlastne: dl.mnozstvo.druh === 'rucne' && nahodne() < 0.7 ? String(Math.floor(nahodne() * 120)) : null,
            kusy: dl.mnozstvo.druh === 'kusy' && nahodne() < 0.7 ? String(Math.floor(nahodne() * 4)) : null,
            rozmer: null,
            sucasti,
          })
        }
      }
      dlazdice[dl.id] = { zapnuta: nahodne() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    for (const id of katalogy) if (nahodne() < 0.15) prepisyCien[`k-${id}`] = { predajMj: (nahodne() * 200).toFixed(2), nakupMj: nahodne() < 0.5 ? null : (nahodne() * 150).toFixed(4) }
    if (nahodne() < 0.5) prepisyCien['radiator.typ.x-kor'] = { predajMj: '210', nakupMj: '190.9091' }
    if (nahodne() < 0.3) prepisyCien['radiator/teleso'] = { predajMj: '1', nakupMj: null }
    const vlastneDlazdice: VlastnaDlazdica[] = []
    if (prvaVec && nahodne() < 0.5) {
      vlastneDlazdice.push({ id: `x-vec${beh}`, krok: 'kupelna', nazov: 'Zrkadlo', mj: 'ks', katalog: nahodne() < 0.5 ? null : idKatalogu03('Ventil rohový'), mnozstvo: 'kusyVeci', skupina: prvaVec.dlazdica, vyskyt: prvaVec.vyskyt })
      dlazdice[`x-vec${beh}`] = { zapnuta: true, vyskyty: [{ ...vec(`vv${beh}`, {}, 1), parametre: {} }] }
      prepisyCien[`x-vec${beh}`] = { predajMj: '45', nakupMj: '40.9091' }
    }
    if (nahodne() < 0.4) {
      vlastneDlazdice.push({ id: `x-pr${beh}`, krok: 'zaver', nazov: 'Vlastná práca', mj: 'hod', katalog: null, mnozstvo: 'kusy' })
      dlazdice[`x-pr${beh}`] = { zapnuta: true, vyskyty: [{ id: `vp${beh}`, parametre: {}, miestnosti: [], vlastne: null, kusy: '3', rozmer: null, sucasti: {} }] }
      if (nahodne() < 0.7) prepisyCien[`x-pr${beh}`] = { predajMj: '25', nakupMj: null }
    }
    const konfig = prazdnyKonfig03({ dlazdice, prepisyCien, vlastneDlazdice, vlastneVolby: nahodne() < 0.7 ? { 'radiator.typ': [KORADO] } : {} })
    const g = gen(konfig, miestnosti)
    const o = odhad(konfig, miestnosti)
    // čiastočná snímka volieb – chýbajúce položky sa doplnia z cenníka definície
    const ciastocna: KonfigModulu = { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter((_, i) => i % 2 === 0)) }
    out.push({ g, predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, vyskyty: o.vyskyty, kroky: o.kroky })
    out.push(snimkaVolieb(d3, ciastocna, snimkaSNazvom()))
    // rýchle štarty nad náhodnými voľbami (iba pridávajú)
    out.push(d3.rychleStarty.map((s) => pridajZoStartu(d3, s, konfig, miestnosti, V, idVyskytov(`r${beh}-`))))
  }
  return out
}

/** Akcie nad kusmi a výskytmi 03 (rozhranie, agent) – výsledné voľby. */
function akcie03(): unknown[] {
  const m = vzor()
  const k = kontext(m, 'k')
  const zaklad = konfigZRychlehoStartu(d3, d3.rychleStarty[0]!, prazdnyKonfig03(), m, V, idVyskytov('s'))
  const umyvadlo = zaklad.dlazdice.umyvadlo!.vyskyty[0]!.id
  const radiator = zaklad.dlazdice.radiator!.vyskyty[0]!.id
  const wc = zaklad.dlazdice.wc!.vyskyty[0]!.id
  const out: unknown[] = []
  out.push(pridajKus(k, zaklad, 'umyvadlo', umyvadlo, 'm6'))
  out.push(pridajKus(k, zaklad, 'umyvadlo', umyvadlo, null))
  out.push(pridajKus(k, zaklad, 'umyvadlo', umyvadlo, 'm99'))
  out.push(uberKus(k, zaklad, 'wc', wc, 'm6'))
  out.push(uberKus(k, zaklad, 'radiator', radiator, 'm1'))
  out.push(uberKus(k, zaklad, 'radiator', radiator, 'm7'))
  const dvaUmyvadla = pridajVyskyt(k, zaklad, 'umyvadlo')
  out.push(dvaUmyvadla)
  out.push(uberKus(k, dvaUmyvadla.konfig, 'umyvadlo', dvaUmyvadla.vyskyt as string, Object.keys(dvaUmyvadla.konfig.dlazdice.umyvadlo!.vyskyty[1]!.rozmiestnenie!.miestnosti)[0] ?? null))
  out.push(zvolParameter(zaklad, 'umyvadlo', umyvadlo, 'bat', 'podom'))
  out.push(odoberVyskyt(zaklad, 'wc', wc))
  out.push(prepniDlazdicu(k, zaklad, 'wc'))
  out.push(prepniDlazdicu(k, prepniDlazdicu(k, zaklad, 'wc').konfig, 'wc'))
  out.push(zapniDlazdicu(k, prazdnyKonfig03(), 'vana'))
  out.push(rozmiestniPodlaNavrhu(k, prazdnyKonfig03(), 'radiator', 'x'))
  out.push(rozmiestniPodlaNavrhu(k, uberKus(k, zaklad, 'radiator', radiator, 'm2').konfig, 'radiator', radiator))
  out.push(odoberRiadok(zaklad, `${umyvadlo}:batMont`))
  out.push(odoberRiadok(zaklad, `${wc}:misa`))
  out.push(odoberRiadok(zaklad, 'neznamy:hl'))
  out.push(nastavMnozstvoSucasti(zaklad, 'umyvadlo', umyvadlo, 'rv', '3'))
  out.push(pridajKusy(k, zaklad, 'radiator', { kusy: '2', miestnosti: ['m1', 'm5'] }))
  out.push(pridajKusy(k, zaklad, 'radiator', { miestnosti: 'navrh' }))
  out.push(pridajKusy(k, zaklad, 'umyvadlo', { volby: { bat: 'bez' } }))
  out.push(pridajKusy(k, prazdnyKonfig03(), 'wc', { kusy: '3' }))
  out.push(pridajKusy(k, zaklad, 'wc', { volby: { x: 'y' } }))
  out.push(pridajKusy(k, zaklad, 'merace'))
  // vec bez kusu (AI, skript): rýchly štart, akcie a „−“
  const prazdne = konfig03({ umyvadlo: [vec('p1', {})], wc: [{ ...vec('p2', {}), rozmiestnenie: undefined }] })
  out.push(rychlyStart(kontext(m, 'q'), prazdne, 'kompletna'))
  out.push(uberKus(k, prazdne, 'umyvadlo', 'p1', 'm5'))
  out.push(pridajKus(k, prazdne, 'wc', 'p2', 'm6'))
  out.push(pridajKusy(k, prazdne, 'umyvadlo', { kusy: '2' }))
  out.push(gen(prazdne))
  return out
}

/** Vstupy a výstupy, ktorých odtlačky sa porovnávajú (rovnaké poradie pri výrobe aj kontrole). */
function vystupy(): Record<string, unknown> {
  const m = vzor()
  const starty = d3.rychleStarty.map((s) => konfigZRychlehoStartu(d3, s, prazdnyKonfig03(), m, V, idVyskytov('s')))
  const kompletna = starty[0]!
  const ciastocna = starty[1]!
  return {
    definicia: d3,
    starty,
    pridajZoStartu: [vzor(), bezWc(), []].flatMap((mm, i) => d3.rychleStarty.map((s) => pridajZoStartu(d3, s, prazdnyKonfig03(), mm, V, idVyskytov(`p${i}`)))),
    pridajNadZapnutymi: d3.rychleStarty.map((s) => pridajZoStartu(d3, s, ciastocna, m, V, idVyskytov('z'))),
    generovanie: [...starty.map((k) => gen(k)), ...starty.map((k) => gen(k, bezWc())), ...starty.map((k) => gen(k, []))],
    odhad: starty.map((k) => odhad(k)),
    noveVyskyty: [m, bezWc(), []].flatMap((mm) => dlazdiceModulu(d3, prazdnyKonfig03()).flatMap((x) => [true, false].map((prvy) => novyVyskyt(d3, x.dlazdica, kompletna, mm, V, { id: 'nv', prvy })))),
    snimkaVolieb: [
      ...starty.map((k) => snimkaVolieb(d3, k, null)),
      ...starty.map((k) => snimkaVolieb(d3, { ...k, ceny: {} }, snimkaSNazvom())),
      snimkaVolieb(d3, { ...kompletna, ceny: snimkaSNazvom() }, null),
      snimkaVolieb(d3, prazdnyKonfig03(), snimkaSNazvom()),
    ],
    akcie: akcie03(),
    nahodne: nahodne03(20261126, 40),
    // k16: výbery miestností výskytov štartov 03 nad vzorom, vzorom bez `wc` a bez miestností
    vyberMiestnosti: [vzor(), bezWc(), []].map((mm) => d3.rychleStarty.flatMap((s) => s.vyskyty.flatMap((vs) => (vs.miestnosti ? [vyberMiestnosti(vs.miestnosti, mm)] : [])))),
    // k16: ✕ v rozpočte nad každým riadkom štartov 03 (súčasť vypne) a neznámy kľúč
    odoberRiadok: [...starty.flatMap((k) => gen(k).riadky.map((r) => odoberRiadok(k, r.konfigKluc))), odoberRiadok(kompletna, 'neznamy:batMont')],
    // k16: rýchle štarty 03 bez miestností (voľby a riadky)
    startyBezMiestnosti: d3.rychleStarty.map((s) => {
      const k = konfigZRychlehoStartu(d3, s, prazdnyKonfig03(), [], V, idVyskytov('b'))
      return { k, g: gen(k, []) }
    }),
  }
}

/** Odtlačky výstupu pôvodného kódu (`k15` 1eb51b4). */
const ODTLACKY: Record<string, string> = {
  definicia: 'fe9fce02b94a92ee1a58049c4919c6a6be95d29bd5f2c5930588444a7d65ecda',
  starty: '4f080d560c0dfcc2c7e6209488a0ab1573045a005e30d98597ed6172577d1304',
  pridajZoStartu: '034b16239eaac8d49686ca1c68e0ee4206742456a8dd59faa3a054843f4a8185',
  pridajNadZapnutymi: 'bb2ffdc86b0b41992ccc672eb19afb6c55c70940ada1488a68ae2dda216109a6',
  generovanie: 'bf0283b55b06d1aa026c16b91481fb4ec768577ef78fd63372c4e7f997d6ca00',
  odhad: 'c6c7ae7d1aa8e83e8c7276ef0b96f0eabe05c514f8b68a9f13a5a2f4054b1731',
  noveVyskyty: '4c4f729f4ca05fe6ddfde47b01a3402f38c85ecbfb7d69f18c390b54ecd63c7d',
  snimkaVolieb: '120286c757495b3fa037564fc9b82dc3bfdf5ab951a7f2cc790b3fe8ba7fb61f',
  akcie: '84b6f4af904c6194ddad141042f3d84c8c24e366f7db9d163ff3aa9870da170e',
  nahodne: 'c5a38819244bc797337b6831c8e7d77cbdf82423ff3fb5c4372fa44a5fa9e134',
  // k16 (`k16` 2567918 pred zmenou jadra)
  vyberMiestnosti: '5ae1625b488b3935122d8dd627fe575b388a5aa360378fa4407aad08baaed1e2',
  odoberRiadok: '9aa6b48000542e4d92b1c55ed5b5296cc555328db5a15c1186a62f8dbb7065bf',
  startyBezMiestnosti: 'd3b26c014ef4eb0add6393b3b580841b3e5d1a59d9725748c5811e8e5b3fb633',
}

describe('výstup 03 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, rýchlych štartov, nových výskytov, snímky cien, akcií a náhodných volieb sa zhoduje s pôvodným kódom', () => {
    const v = vystupy()
    const odtlacky = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_03_ZAPIS) {
      // výroba odtlačkov nad pôvodným kódom (jednorazovo, kolo k15): SNIMKA_03_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_03_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
