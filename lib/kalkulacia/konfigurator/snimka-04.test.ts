/**
 * Výstup konfigurátora 04 Elektroinštalácia sa rozšírením jadra o konfigurátor 05 Podlaha (docs/KONFIGURATOR-PODLAHA.md
 * §9.1 krok 0) nezmenil ani o bajt: SHA-256 z `JSON.stringify` výstupu generátora, odhadov, zlúčenia riadkov, rýchlych
 * štartov (aj bez kuchyne, bez miestností a nad zapnutými vecami), nových výskytov, „Vyplniť zvyčajné počty“, počtov
 * v mriežke, čísla pravidla v zákazke, ✕ zlúčeného riadku, snímky cien volieb a 40 náhodných volieb 04 nad rovnakými
 * vstupmi ako kód pred kolom k16 (`k16` 2567918 = `main` 806d0d1 + návrh). Odtlačky sa vyrobili týmto istým súborom nad
 * pôvodným kódom. Zmena odtlačku = zmenený výstup 04 – je to chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  nastavCisloSucasti,
  nastavKusyVMiestnosti,
  nastavMnozstvoSucasti,
  odoberRiadok,
  prepniDlazdicu,
  pridajKus,
  pridajKusy,
  pridajVyskyt,
  rychlyStart,
  uberKus,
  vyplnZvycajne,
  zvolParameterStlpca,
  type KontextAkcie,
} from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia04, idKatalogu04, konfig04, miestnostiSablony04, miestnostiStarsie04, prazdnyKonfig04, PRIRAZKA_04, snimka04, vec04, vypinac04 } from '@/lib/testy/elektroinstalacia'
import type { Miestnost } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, SnimkaCeny, StavDlazdice, VlastnaDlazdica, Vyskyt } from './typy'
import { konfigZRychlehoStartu, novyVyskyt, pridajZoStartu, startZOdporucania } from './volby'
import { castiRiadkov, zlucRiadky } from './zlucenie'

const d4 = definicia04()
const sablona = (): Miestnost[] => miestnostiSablony04()
/** Zákazka bez kuchyne (štart „Kuchyňa“ je stíšený). */
const bezKuchyne = (): Miestnost[] => sablona().filter((m) => !m.znacky.includes('kuchyna'))
const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const gen = (k: KonfigModulu, m: Miestnost[] = sablona(), def = d4) => generujModul({ definicia: def, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {} })
const odhad = (k: KonfigModulu, m: Miestnost[] = sablona()) => odhadVolieb({ definicia: d4, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje: {}, prirazka: PRIRAZKA_04, sadzbaDph: '0.23' })
const kontext = (m: Miestnost[] = sablona(), predpona = 'a'): KontextAkcie => ({ definicia: d4, miestnosti: m, vypocet: V, noveId: idVyskytov(predpona) })

/** Snímka cien 04 bez názvu pri každej tretej položke (snímka volieb ho pri zlučovaní berie zo zdroja). */
function snimkaBezNazvu(): Record<string, SnimkaCeny> {
  return Object.fromEntries(
    Object.entries(snimka04()).map(([id, s], i) => {
      if (i % 3 !== 0) return [id, s]
      const x = { ...s }
      delete x.nazov
      return [id, x]
    }),
  )
}

function nahodne04(seed0: number, behy: number): unknown[] {
  let seed = seed0
  const nahodne = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vsetky = dlazdiceModulu(d4, prazdnyKonfig04())
  const katalogy = Object.keys(snimka04()).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    // niektoré miestnosti šablóny zákazka nemá (zaniknuté kódy), m8 a m9 nikdy
    const miestnosti = (nahodne() < 0.5 ? sablona() : miestnostiStarsie04()).filter(() => nahodne() < 0.85)
    const kody = [...sablona().map((m) => m.kod), 'm8', 'm9']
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
          if (nahodne() < 0.8) parametre[p.id] = p.volby[Math.floor(nahodne() * p.volby.length)]!.id
        }
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const r = nahodne()
          if (r < 0.15) sucasti[s.id] = { zapnuta: nahodne() < 0.5 }
          else if (r < 0.22) sucasti[s.id] = { mnozstvo: String(1 + Math.floor(nahodne() * 5)) }
          else if (r < 0.3 && s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined) sucasti[s.id] = { krat: String(1 + Math.floor(nahodne() * 9)) }
          else if (r < 0.38 && s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.delitel !== undefined) sucasti[s.id] = { delitel: String(1 + Math.floor(nahodne() * 7)) }
        }
        const id = `n${beh}-${++n}`
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => nahodne() < 0.3).map((kod) => [kod, 1 + Math.floor(nahodne() * 6)]))
          // prázdny stĺpec (mriežka), výskyt bez rozmiestnenia (AI, skript)
          const r = nahodne()
          const v = r < 0.08 ? vec04(id, {}, 0, { parametre, sucasti }) : r < 0.12 ? { ...vec04(id, {}, 0, { parametre, sucasti }), rozmiestnenie: undefined } : vec04(id, kusy, Math.floor(nahodne() * 3), { parametre, sucasti })
          vyskyty.push(v)
          prvaVec ??= { dlazdica: dl.id, vyskyt: id }
        } else {
          vyskyty.push(
            vypinac04(id, {
              parametre,
              sucasti,
              vlastne: dl.mnozstvo.druh === 'rucne' && nahodne() < 0.7 ? String(Math.floor(nahodne() * 40)) : null,
              kusy: dl.mnozstvo.druh === 'kusy' && nahodne() < 0.7 ? String(Math.floor(nahodne() * 6)) : null,
            }),
          )
        }
      }
      dlazdice[dl.id] = { zapnuta: nahodne() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    for (const id of katalogy) if (nahodne() < 0.12) prepisyCien[`k-${id}`] = { predajMj: (nahodne() * 60).toFixed(2), nakupMj: nahodne() < 0.5 ? null : (nahodne() * 40).toFixed(4) }
    const vlastneDlazdice: VlastnaDlazdica[] = []
    if (prvaVec && nahodne() < 0.5) {
      vlastneDlazdice.push({ id: `x-vec${beh}`, krok: 'miestnosti', nazov: 'Zásuvka s USB', mj: 'ks', katalog: nahodne() < 0.5 ? null : idKatalogu04('Rámček'), mnozstvo: 'kusyVeci', skupina: prvaVec.dlazdica, vyskyt: prvaVec.vyskyt })
      dlazdice[`x-vec${beh}`] = { zapnuta: true, vyskyty: [{ ...vec04(`vv${beh}`, {}, 1), parametre: {} }] }
      prepisyCien[`x-vec${beh}`] = { predajMj: '18', nakupMj: '16.3636' }
    }
    if (nahodne() < 0.4) {
      vlastneDlazdice.push({ id: `x-pr${beh}`, krok: 'zaver', nazov: 'Revízna správa', mj: 'ks', katalog: null, mnozstvo: 'kusy' })
      dlazdice[`x-pr${beh}`] = { zapnuta: true, vyskyty: [vypinac04(`vp${beh}`, { kusy: '1' })] }
      if (nahodne() < 0.7) prepisyCien[`x-pr${beh}`] = { predajMj: '120', nakupMj: null }
    }
    const konfig = prazdnyKonfig04({ dlazdice, prepisyCien, vlastneDlazdice })
    const g = gen(konfig, miestnosti)
    const o = odhad(konfig, miestnosti)
    // čiastočná snímka volieb – chýbajúce položky sa doplnia z cenníka definície
    const ciastocna: KonfigModulu = { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter((_, i) => i % 2 === 0)) }
    out.push({ g, predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, vyskyty: o.vyskyty, kroky: o.kroky })
    out.push(snimkaVolieb(d4, ciastocna, snimkaBezNazvu()))
    // rýchle štarty nad náhodnými voľbami (iba pridávajú) a zvyčajné počty v kroku s mriežkou
    out.push(d4.rychleStarty.map((s) => pridajZoStartu(d4, s, konfig, miestnosti, V, idVyskytov(`r${beh}-`))))
    out.push(vyplnZvycajne(kontext(miestnosti, `z${beh}-`), konfig, 'miestnosti'))
  }
  return out
}

/** Akcie mriežky a riadkov 04 (rozhranie, agent) – výsledné voľby. */
function akcie04(): unknown[] {
  const m = sablona()
  const k = kontext(m, 'k')
  const zaklad = konfigZRychlehoStartu(d4, d4.rychleStarty[0]!, prazdnyKonfig04(), m, V, idVyskytov('s'))
  const zasuvky = zaklad.dlazdice.zasuvky!.vyskyty[0]!.id
  const svetla = zaklad.dlazdice.svetla!.vyskyty[0]!.id
  const rozvadzac = zaklad.dlazdice.rozvadzac!.vyskyty[0]!.id
  const pomocny = zaklad.dlazdice.pomocny!.vyskyty[0]!.id
  const out: unknown[] = []
  // „Vyplniť zvyčajné počty“: prázdna zákazka, všetky kroky, jedna miestnosť („Navrhnúť“), plná mriežka, vypnutá vec
  out.push(vyplnZvycajne(k, prazdnyKonfig04(), 'miestnosti'))
  out.push(vyplnZvycajne(k, prazdnyKonfig04(), 'spotrebice'))
  out.push(vyplnZvycajne(k, prazdnyKonfig04(), 'neznamy'))
  out.push(vyplnZvycajne(k, zaklad, 'miestnosti'))
  out.push(vyplnZvycajne(k, zaklad, 'miestnosti', ['m3']))
  out.push(vyplnZvycajne(k, prepniDlazdicu(k, zaklad, 'zasuvky').konfig, 'miestnosti', ['m1', 'm2']))
  out.push(vyplnZvycajne(kontext([], 'p'), prazdnyKonfig04(), 'miestnosti'))
  // počet v mriežke presne (aj stĺpec bez výskytu, 0, „Inde“, mimo mriežky)
  out.push(nastavKusyVMiestnosti(k, prazdnyKonfig04(), 'zasuvky', null, 'm2', 10))
  out.push(nastavKusyVMiestnosti(k, prazdnyKonfig04(), 'zasuvky', null, 'm2', 0))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'zasuvky', zasuvky, 'm1', 3))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'zasuvky', zasuvky, 'm1', 0))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'zasuvky', zasuvky, null, 4.6))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'zasuvky', 'neznamy', 'm1', 1))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'tv', null, 'm1', 2))
  out.push(nastavKusyVMiestnosti(k, nastavKusyVMiestnosti(k, zaklad, 'tv', null, 'm1', 2).konfig, 'tv', null, 'm1', 0))
  out.push(nastavKusyVMiestnosti(k, zaklad, 'rozvadzac', rozvadzac, 'm1', 1))
  // číslo pravidla v zákazke: na kus, deliteľ, pôvodné, neplatné
  out.push(nastavCisloSucasti(k, zaklad, 'zasuvky', zasuvky, 'kabel', '5'))
  out.push(nastavCisloSucasti(k, zaklad, 'zasuvky', zasuvky, 'kabel', '4'))
  out.push(nastavCisloSucasti(k, nastavCisloSucasti(k, zaklad, 'zasuvky', zasuvky, 'kabel', '5'), 'zasuvky', zasuvky, 'kabel', null))
  out.push(nastavCisloSucasti(k, zaklad, 'zasuvky', zasuvky, 'kabel', '-1'))
  out.push(nastavCisloSucasti(k, zaklad, 'zasuvky', zasuvky, 'kabel', 'abc'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'b16', '5'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'b16', '2.6'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'b16', '0'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'b16', '1000'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'skrina', '2'))
  out.push(nastavCisloSucasti(k, zaklad, 'pomocny', pomocny, 'sadra', '4'))
  out.push(nastavCisloSucasti(k, zaklad, 'rozvadzac', rozvadzac, 'nzb', '3'))
  // ✕ v rozpočte: zlúčený riadok (všetky časti), hlavný riadok, súčasť, neznámy
  const g = gen(zaklad)
  for (const r of g.riadky.slice(0, 12)) out.push(odoberRiadok(zaklad, r.konfigKluc, r.zlozenie))
  out.push(odoberRiadok(zaklad, `${rozvadzac}:skrina`))
  out.push(odoberRiadok(zaklad, 'neznamy:hl'))
  out.push(odoberRiadok(zaklad, `k-${idKatalogu04('B16')}:x`, []))
  // ďalšie akcie mriežky a kusov
  out.push(pridajVyskyt(k, zaklad, 'zasuvky'))
  out.push(pridajVyskyt(k, prazdnyKonfig04(), 'vypinace'))
  out.push(uberKus(k, zaklad, 'zasuvky', zasuvky, 'm1'))
  out.push(uberKus(k, konfig04({ zasuvky: [vec04('z', { m1: 1 })] }), 'zasuvky', 'z', 'm1'))
  out.push(uberKus(k, konfig04({ tv: [vec04('t', { m1: 1 })] }), 'tv', 't', 'm1'))
  out.push(pridajKus(k, zaklad, 'svetla', svetla, 'm7'))
  out.push(zvolParameterStlpca(k, prazdnyKonfig04(), 'zasuvky', null, 'co', 'vymena'))
  out.push(zvolParameterStlpca(k, zaklad, 'zasuvky', null, 'stena', 'sdk'))
  out.push(zvolParameterStlpca(k, zaklad, 'rozvadzac', null, 'x', 'y'))
  out.push(pridajKusy(k, zaklad, 'zasuvky', { kusy: '2', miestnosti: ['m1', 'm3'] }))
  out.push(pridajKusy(k, prazdnyKonfig04(), 'doska'))
  out.push(nastavMnozstvoSucasti(zaklad, 'rozvadzac', rozvadzac, 'b16', '9'))
  out.push(rychlyStart(kontext(m, 'q'), konfig04({ zasuvky: [vec04('p1', {})] }), 'kompletna'))
  // odporúčania kroku ako štart (`startZOdporucania`) nad prázdnou a čiastočnou zákazkou
  for (const kr of d4.kroky) for (const o of kr.odporucania) out.push([prazdnyKonfig04(), zaklad].map((x) => pridajZoStartu(d4, startZOdporucania(o), x, m, V, idVyskytov('o'))))
  return out
}

/** Vstupy a výstupy, ktorých odtlačky sa porovnávajú (rovnaké poradie pri výrobe aj kontrole). */
function vystupy(): Record<string, unknown> {
  const m = sablona()
  const starty = d4.rychleStarty.map((s) => konfigZRychlehoStartu(d4, s, prazdnyKonfig04(), m, V, idVyskytov('s')))
  const kompletna = starty[0]!
  const vymena = starty[1]!
  const bezZlucenia = { ...d4, zlucitRiadky: false }
  return {
    definicia: d4,
    starty,
    pridajZoStartu: [sablona(), miestnostiStarsie04(), bezKuchyne(), []].flatMap((mm, i) => d4.rychleStarty.map((s) => pridajZoStartu(d4, s, prazdnyKonfig04(), mm, V, idVyskytov(`p${i}`)))),
    pridajNadZapnutymi: d4.rychleStarty.map((s) => pridajZoStartu(d4, s, vymena, m, V, idVyskytov('z'))),
    generovanie: [...starty.map((k) => gen(k)), ...starty.map((k) => gen(k, miestnostiStarsie04())), ...starty.map((k) => gen(k, bezKuchyne())), ...starty.map((k) => gen(k, []))],
    odhad: [...starty.map((k) => odhad(k)), ...starty.map((k) => odhad(k, miestnostiStarsie04()))],
    // zlúčenie nad riadkami bez zlučovania (rovnaké ako generátor so `zlucitRiadky`) a časti zlúčených riadkov
    zlucRiadky: starty.map((k) => {
      const surove = gen(k, m, bezZlucenia).riadky
      const zlucene = zlucRiadky(surove, k)
      return { zlucene, casti: castiRiadkov({ riadky: zlucene }) }
    }),
    noveVyskyty: [m, miestnostiStarsie04(), []].flatMap((mm) => dlazdiceModulu(d4, prazdnyKonfig04()).flatMap((x) => [true, false].map((prvy) => novyVyskyt(d4, x.dlazdica, kompletna, mm, V, { id: 'nv', prvy })))),
    snimkaVolieb: [
      ...starty.map((k) => snimkaVolieb(d4, k, null)),
      ...starty.map((k) => snimkaVolieb(d4, { ...k, ceny: {} }, snimka04())),
      ...starty.map((k) => snimkaVolieb(d4, { ...k, ceny: snimkaBezNazvu() }, null)),
      snimkaVolieb({ ...d4, predajZCennika: false, zlucitRiadky: false }, kompletna, snimka04()),
      snimkaVolieb(d4, prazdnyKonfig04(), snimka04()),
    ],
    akcie: akcie04(),
    nahodne: nahodne04(20261127, 40),
  }
}

/** Odtlačky výstupu pôvodného kódu (`k16` 2567918). */
const ODTLACKY: Record<string, string> = {
  definicia: '52179692c6a36c0bbbee9dad6ec69777c1bc102449013e719219932ea3b15727',
  starty: 'e931e8a62a18065df0f469c32b22a744b76c7e4957623aab4ff072c4c02e658f',
  pridajZoStartu: '9cb64b8e88d5883c97c03b5c8a5eff221f658ed4753ace8d407320f6ebe94a98',
  pridajNadZapnutymi: '8021f1d60672db904a45b1324e44214516dfe747fe2a1dc001c6523fc37e18eb',
  generovanie: 'e3b6a188afc8e9787fdc00029c626b11d5ff37c078d0c2eb5e8929451a9895d5',
  odhad: 'f365f7853aedf99992422ff09f78dc464db2fceee492a0ada81e3e6d82e1d89a',
  zlucRiadky: '9ceffb5ba7e9bfd4e72009327ba48bb02c91acb281ed123d20544d3f352e2fe5',
  noveVyskyty: '51892a1b210d654d96d0ce241a1e6db39e3998c9a7c0d372d4759822d3b4288d',
  snimkaVolieb: '776d1b5b26b9c88180141f8743b4a61e3342be8f0af7327e821bf60d55136040',
  akcie: '724c6180ccdb7b3f2df14b164a1e59927150ebeb33e2e429875c760bc36b191f',
  nahodne: '789262ad8870772ae2003a0f99b8ffcb94f966ce706dc01afb6f86d6cc94f972',
}

describe('výstup 04 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, zlúčenia, rýchlych štartov, nových výskytov, akcií mriežky, snímky cien a náhodných volieb sa zhoduje s pôvodným kódom', () => {
    const v = vystupy()
    const odtlacky = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_04_ZAPIS) {
      // výroba odtlačkov nad pôvodným kódom (jednorazovo, kolo k16): SNIMKA_04_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_04_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
