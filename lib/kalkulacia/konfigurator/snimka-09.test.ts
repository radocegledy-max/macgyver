/**
 * Výstup konfigurátora 09 Batérie / sanita / obklad / dlažba / radiátory (docs/KONFIGURATOR-SANITA.md §6.1) sa ďalšími
 * zmenami jadra nezmení potichu: SHA-256 z `JSON.stringify` výstupu generátora, odhadov, rýchlych štartov (nad
 * miestnosťami vzoru, bez značky `wc`, bez miestností, s 03 Kompletná / Iba kúpeľňa a WC / prázdna, s 01 vypnutou),
 * nových výskytov, akcií (karty, plochy a ich presun, pás za krok, prepojenia, ✕ hlavného riadku veci, vypnutý hlavný riadok dlažby,
 * rezerva, deliteľ škárovacej hmoty, kusy), snímky cien volieb a 40 náhodných volieb (plochy aj zaniknuté, balenie,
 * vlastná rezerva, vypnuté riadky, zaniknuté miestnosti) nad rovnakými vstupmi. Odtlačky vyrobil tento súbor nad
 * jadrom kola k17 (koniec fázy A). Zmena odtlačku = zmenený výstup 09 – je to chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  nastavCisloSucasti,
  odoberRiadok,
  prepniHlavnyRiadok,
  pridajKartu,
  pridajKus,
  pridajPodlaPrepojenia,
  pridajPodlaPrepojeniaKroku,
  prepniPlochu,
  rychlyStart,
  uberKus,
  zvolRezervu,
  type KontextAkcie,
} from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov } from '@/lib/testy/konfigurator'
import { definicia09, doplnok09, ine09, karta09, konfig01Kupelna, konfig03Start, konfig09, miestnosti09, prazdnyKonfig09, PRIRAZKA_09, snimka09, vec09 } from '@/lib/testy/sanita'
import type { Miestnost } from '../typy'
import { dlazdiceModulu, generujModul } from './generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from './miestnosti'
import { odhadVolieb } from './odhad'
import type { KonfigModulu, StavDlazdice, Vyskyt, ZdrojPrac } from './typy'
import { konfigZRychlehoStartu, novyVyskyt, plochyPreKartu, pridajZoStartu, startZOdporucania } from './volby'

const d9 = definicia09()
const vzor = (): Miestnost[] => miestnosti09()
/** Miestnosti vzoru bez značky `wc` (staré zákazky – WC ide do kúpeľne). */
const bezWc = (): Miestnost[] => vzor().map((m) => ({ ...m, znacky: m.znacky.filter((z) => z !== 'wc') }))
const k01 = konfig01Kupelna()
const ine = ine09(k01, konfig03Start('kompletna'))
const VARIANTY_INE: Record<string, ZdrojPrac>[] = [
  ine,
  ine09(k01, konfig03Start('kupelna')),
  ine09(k01, null),
  ine09(k01, konfig03Start('kupelna'), { z03: false }),
  ine09(k01, konfig03Start('kompletna'), { z01: false }),
  ine09(null, null),
]
const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const gen = (k: KonfigModulu, zdroje: Record<string, ZdrojPrac> = ine, m: Miestnost[] = vzor()) => generujModul({ definicia: d9, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje })
const odhad = (k: KonfigModulu, zdroje: Record<string, ZdrojPrac> = ine, m: Miestnost[] = vzor()) =>
  odhadVolieb({ definicia: d9, konfig: k, miestnosti: m, vypocet: { ...V }, zdroje, prirazka: PRIRAZKA_09, sadzbaDph: '0.23' })
const kontext = (m: Miestnost[] = vzor(), predpona = 'a', i: Record<string, ZdrojPrac> = ine): KontextAkcie => ({ definicia: d9, miestnosti: m, vypocet: V, noveId: idVyskytov(predpona), zdroje: i, ine: i })
const prvy = (k: KonfigModulu, dlazdica: string) => k.dlazdice[dlazdica]!.vyskyty[0]!.id

function nahodne09(seed0: number, behy: number): unknown[] {
  let seed = seed0
  const nahodne = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vsetky = dlazdiceModulu(d9, prazdnyKonfig09())
  const katalogy = Object.keys(snimka09()).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    // 01: štart „Kúpeľňa“ alebo bez volieb, niekedy vypnutá; 03 rôzne; miestnosti vzoru, bez wc, s chýbajúcimi
    const zaklad01 = nahodne() < 0.8 ? k01 : null
    const zdroje = ine09(zaklad01, nahodne() < 0.5 ? konfig03Start('kompletna') : null, { z01: nahodne() < 0.9 })
    const plochy = zaklad01 ? [...zaklad01.dlazdice.dlazba!.vyskyty, ...zaklad01.dlazdice.obklad!.vyskyty].map((v) => v.id) : []
    const miestnosti = (nahodne() < 0.5 ? vzor() : bezWc()).filter(() => nahodne() < 0.85)
    const kody = [...vzor().map((m) => m.kod), 'm8', 'm9']
    const dlazdice: Record<string, StavDlazdice> = {}
    let n = 0
    for (const x of vsetky) {
      if (nahodne() < 0.3) continue
      const dl = x.dlazdica
      const vyskyty: Vyskyt[] = []
      for (let i = 0; i < 1 + Math.floor(nahodne() * 2); i++) {
        const parametre: Vyskyt['parametre'] = {}
        for (const p of dl.parametre) {
          if (p.typ === 'prepinac' && nahodne() < 0.5) parametre[p.id] = nahodne() < 0.5
          if (!('volby' in p) || nahodne() >= 0.8) continue
          // vlastné percento rezervy (0 – 30 %)
          parametre[p.id] = p.typ === 'rezerva' && nahodne() < 0.25 ? String(Math.floor(nahodne() * 31)) : p.volby[Math.floor(nahodne() * p.volby.length)]!.id
        }
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const r = nahodne()
          if (r < 0.15) sucasti[s.id] = { zapnuta: nahodne() < 0.5 }
          else if (r < 0.22) sucasti[s.id] = { mnozstvo: String(1 + Math.floor(nahodne() * 5)) }
          else if (r < 0.3 && s.mnozstvo.druh === 'kusyDlazdic' && s.mnozstvo.delitel !== undefined) sucasti[s.id] = { delitel: String(5 + Math.floor(nahodne() * 20)) }
        }
        const id = `n${beh}-${++n}`
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => nahodne() < 0.3).map((kod) => [kod, 1 + Math.floor(nahodne() * 3)]))
          vyskyty.push(vec09(id, kusy, Math.floor(nahodne() * 2), { parametre, sucasti }))
        } else if (dl.mnozstvo.druh === 'plochyPrace') {
          const vybrane = [...plochy, 'zanikla'].filter(() => nahodne() < 0.4)
          const v = karta09(id, String(parametre.vyrobok ?? (dl.parametre[0] as { volby: { id: string }[] }).volby[0]!.id), vybrane, { sucasti })
          vyskyty.push({ ...v, parametre: { ...v.parametre, ...parametre }, vlastne: nahodne() < 0.15 ? (nahodne() * 20).toFixed(2) : null, ...(nahodne() < 0.1 ? { hlavnyVypnuty: true as const } : {}) })
        } else {
          vyskyty.push(doplnok09(id, { parametre, sucasti, vlastne: dl.mnozstvo.druh === 'odvodene' && nahodne() < 0.3 ? String(Math.floor(nahodne() * 5)) : null, kusy: dl.mnozstvo.druh === 'kusy' && nahodne() < 0.7 ? String(Math.floor(nahodne() * 6)) : null }))
        }
      }
      dlazdice[dl.id] = { zapnuta: nahodne() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    for (const id of katalogy) if (nahodne() < 0.12) prepisyCien[`k-${id}`] = { predajMj: (nahodne() * 200).toFixed(2), nakupMj: nahodne() < 0.5 ? null : (nahodne() * 150).toFixed(4) }
    const konfig = prazdnyKonfig09({ dlazdice, prepisyCien })
    const g = gen(konfig, zdroje, miestnosti)
    const o = odhad(konfig, zdroje, miestnosti)
    // čiastočná snímka volieb – chýbajúce položky sa doplnia z cenníka definície
    const ciastocna: KonfigModulu = { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter((_, i) => i % 2 === 0)) }
    out.push({ g, predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, vyskyty: o.vyskyty, kroky: o.kroky })
    out.push(snimkaVolieb(d9, ciastocna, snimka09()))
    // rýchle štarty nad náhodnými voľbami (iba pridávajú)
    out.push(d9.rychleStarty.map((s) => pridajZoStartu(d9, s, konfig, miestnosti, V, idVyskytov(`r${beh}-`), zdroje, zdroje)))
  }
  return out
}

/** Akcie 09 (rozhranie, agent) – výsledné voľby. */
function akcie09(): unknown[] {
  const k = kontext(vzor(), 'k')
  const a = konfigZRychlehoStartu(d9, d9.rychleStarty[0]!, prazdnyKonfig09(), vzor(), V, idVyskytov('s'), ine, ine)
  const out: unknown[] = []
  // karty: nová karta (voľné plochy podľa mapovania), druhýkrát tá istá, karta do zákazky s plochami
  out.push(pridajKartu(k, prazdnyKonfig09(), 'obklad', 'mozaika'))
  out.push(pridajKartu(k, prazdnyKonfig09(), 'dlazba', 'dlazba60'))
  out.push(pridajKartu(k, a, 'obklad', 'mozaika'))
  out.push(pridajKartu(k, a, 'dlazba', 'dlazba60'))
  // plochy: voľné plochy pre kartu, presun plochy obkladu na novú kartu Mozaika, odobratie a zaniknutá plocha
  const obklad = d9.kroky[0]!.dlazdice[1]!
  out.push(['obklad120', 'mozaika'].map((v) => plochyPreKartu(obklad, v, ine, vzor(), V)))
  const moz = pridajKartu(k, a, 'obklad', 'mozaika')
  const plochaObkladu = a.dlazdice.obklad!.vyskyty[0]!.plochy![0]!
  out.push(moz, prepniPlochu(moz.konfig, 'obklad', moz.vyskyt!, plochaObkladu))
  out.push(prepniPlochu(a, 'dlazba', prvy(a, 'dlazba'), a.dlazdice.dlazba!.vyskyty[0]!.plochy![0]!))
  out.push(prepniPlochu(a, 'dlazba', prvy(a, 'dlazba'), 'zanikla'))
  // prepojenia: dlaždica a pás za krok (všetky kroky), nad prázdnou a čiastočnou zákazkou
  for (const id of ['dlazba', 'obklad', 'umyvadlo', 'sprcha', 'vana', 'wc', 'radiator', 'vesiak', 'policka']) out.push(pridajPodlaPrepojenia(k, prazdnyKonfig09(), id, ine))
  for (const krok of d9.kroky) out.push([prazdnyKonfig09(), a].map((x) => pridajPodlaPrepojeniaKroku(k, x, krok.id, ine)))
  // ✕ v rozpočte: hlavný riadok veci (odoberie vec), iný riadok veci (vypne súčasť), riadok dlažby, škárovacej hmoty
  const g = gen(a)
  for (const r of g.riadky) out.push(odoberRiadok(a, r.konfigKluc, r.zlozenie, d9))
  // vypnutý hlavný riadok dlažby, rezerva 15 % a vlastná, deliteľ škárovacej hmoty, kusy veci
  out.push(prepniHlavnyRiadok(a, 'dlazba', prvy(a, 'dlazba')))
  out.push(zvolRezervu(a, 'dlazba', prvy(a, 'dlazba'), 'rezerva', '15'))
  out.push(zvolRezervu(a, 'obklad', prvy(a, 'obklad'), 'rezerva', '12'))
  out.push(nastavCisloSucasti(k, a, 'skarovacia', prvy(a, 'skarovacia'), 'hmota', '12'))
  out.push(nastavCisloSucasti(k, a, 'skarovacia', prvy(a, 'skarovacia'), 'hmota', '7.5'))
  out.push(pridajKus(k, a, 'umyvadlo', prvy(a, 'umyvadlo'), 'm6'))
  out.push(uberKus(k, a, 'wc', prvy(a, 'wc'), 'm6'))
  out.push(rychlyStart(kontext(vzor(), 'q'), konfig09({ umyvadlo: [vec09('p1', {})] }), 'vana'))
  // odporúčanie kroku ako štart nad prázdnou a čiastočnou zákazkou
  for (const kr of d9.kroky) for (const o of kr.odporucania) out.push([prazdnyKonfig09(), a].map((x) => pridajZoStartu(d9, startZOdporucania(o), x, vzor(), V, idVyskytov('o'), ine, ine)))
  return out
}

/** Vstupy a výstupy, ktorých odtlačky sa porovnávajú (rovnaké poradie pri výrobe aj kontrole). */
function vystupy(): Record<string, unknown> {
  const m = vzor()
  const starty = d9.rychleStarty.map((s) => konfigZRychlehoStartu(d9, s, prazdnyKonfig09(), m, V, idVyskytov('s'), ine, ine))
  return {
    definicia: d9,
    starty,
    pridajZoStartu: [vzor(), bezWc(), []].flatMap((mm, i) => VARIANTY_INE.flatMap((x, j) => d9.rychleStarty.map((s) => pridajZoStartu(d9, s, prazdnyKonfig09(), mm, V, idVyskytov(`p${i}${j}`), x, x)))),
    pridajNadZapnutymi: d9.rychleStarty.map((s) => pridajZoStartu(d9, s, starty[0]!, m, V, idVyskytov('z'), ine, ine)),
    generovanie: [...starty.map((k) => gen(k)), ...starty.map((k) => gen(k, ine, bezWc())), ...starty.map((k) => gen(k, ine, [])), ...starty.map((k) => gen(k, VARIANTY_INE[4]!))],
    odhad: [...starty.map((k) => odhad(k)), ...starty.map((k) => odhad(k, ine, bezWc()))],
    noveVyskyty: [m, bezWc(), []].flatMap((mm) => dlazdiceModulu(d9, prazdnyKonfig09()).flatMap((x) => [true, false].map((p) => novyVyskyt(d9, x.dlazdica, starty[0]!, mm, V, { id: 'nv', prvy: p })))),
    snimkaVolieb: [...starty.map((k) => snimkaVolieb(d9, k, null)), ...starty.map((k) => snimkaVolieb(d9, { ...k, ceny: {} }, snimka09())), snimkaVolieb(d9, prazdnyKonfig09(), snimka09())],
    akcie: akcie09(),
    nahodne: nahodne09(20261128, 40),
  }
}

/** Odtlačky výstupu 09 nad jadrom kola k17 (koniec fázy A). */
const ODTLACKY: Record<string, string> = {
  definicia: '797dea96a1708082454ac99bcf6960929578c85903eaab898708a97229a8aaf4',
  starty: 'fe5fca27e775ffe6ea13dbfab68d78b0b7690bbe33a7b74d8ea95b61906bc3da',
  pridajZoStartu: 'fdea6bdb2e6cfe22a1d4b8fee69a484803b1f9d780731e5e47c2ccb2e97aae05',
  pridajNadZapnutymi: 'fe45d19985bb11feb0c1cbf1955f48ef6513a21c71f750535e11e15a826134b7',
  generovanie: 'a02fa8b7cb39006b0c145bca2302901b25f41e0ad6aec499dc3f510ff2c19770',
  odhad: '994dfd9977b495ae4345c56733caaa1ac3dbf6681c1b647978c3ae2f703d4404',
  noveVyskyty: '0b0455755bca076675bacc0f5dbcbc44b8b24f99998f6853b80b10af498bc80d',
  snimkaVolieb: '0c74c296c544c9a97415bae4524137550df2f710f570353ff0438c473696651a',
  akcie: 'cb374484efbb48e8e093f76299ff4b2754d2bdba5c63bb4725c7ab6350107a05',
  nahodne: '403d32f8090a023a180159d3d4c7fa030f5ac75747de1c2463dbbe8863244edb',
}

describe('výstup 09 bez zmeny (bajtovo)', () => {
  it('SHA-256 výstupu generátora, odhadov, rýchlych štartov, nových výskytov, akcií, snímky cien a náhodných volieb sa zhoduje s odtlačkami', () => {
    const v = vystupy()
    const odtlacky = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, odtlacok(x)]))
    if (process.env.SNIMKA_09_ZAPIS) {
      // výroba odtlačkov (jednorazovo, kolo k17): SNIMKA_09_ZAPIS=<súbor> vitest run …
      writeFileSync(process.env.SNIMKA_09_ZAPIS, JSON.stringify(odtlacky, null, 2))
      return
    }
    expect(odtlacky).toEqual(ODTLACKY)
  })
})
