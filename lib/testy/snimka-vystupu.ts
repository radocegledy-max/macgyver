/**
 * Snímka výstupu konfigurátora (iba pre testy – vzor `lib/kalkulacia/konfigurator/snimka-04.test.ts`): vstupy a výstupy
 * generátora, odhadov, rýchlych štartov (aj bez miestností a nad zapnutými dlaždicami), nových výskytov, akcií vecí
 * (ťuk, „+ ďalší“, kusy, návrh, ✕ riadku), odporúčaní, snímky cien volieb a náhodných volieb nad jednou definíciou.
 * Odtlačky (SHA-256 z `JSON.stringify`) stráži test konfigurátora – zmena = zmenený výstup, nie dôvod ich prepísať.
 */
import { createHash } from 'node:crypto'
import type { Miestnost } from '@/lib/kalkulacia'
import { dlazdiceModulu, generujModul } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora, KonfigModulu, SnimkaCeny, StavDlazdice, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { konfigZRychlehoStartu, novyVyskyt, pridajZoStartu, startZOdporucania } from '@/lib/kalkulacia/konfigurator/volby'
import { odoberRiadok, prepniDlazdicu, pridajKus, pridajKusy, pridajVyskyt, rozmiestniPodlaNavrhu, rychlyStart, uberKus, type KontextAkcie } from '@/lib/konfigurator/dynamicky/akcie'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov } from './konfigurator'

/** Vstupy snímky jedného konfigurátora. */
export type VstupSnimky = {
  definicia: DefiniciaKonfiguratora
  /** prázdne voľby so snímkou cien */
  prazdny: () => KonfigModulu
  /** snímka cien (snímka volieb ju dopĺňa) */
  ceny: () => Record<string, SnimkaCeny>
  prirazka: string
  /** sady miestností: prvá = hlavná (vzor), ďalšie varianty (šablóna, staršia zákazka); prázdna sada sa pridá sama */
  miestnosti: readonly (() => Miestnost[])[]
  /** stav iných konfigurátorov pre odporúčania (iba na čítanie) */
  ine?: Readonly<Record<string, ZdrojPrac>>
}

export const odtlacok = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')

/** Výstupy, ktorých odtlačky sa porovnávajú (poradie a vstupy rovnaké pri výrobe aj kontrole). */
export function vystupySnimky(v: VstupSnimky): Record<string, unknown> {
  const def = v.definicia
  const sady = [...v.miestnosti.map((f) => f()), []]
  const m = sady[0] as Miestnost[]
  const gen = (k: KonfigModulu, mm: Miestnost[] = m) => generujModul({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {} })
  const odhad = (k: KonfigModulu, mm: Miestnost[] = m) => odhadVolieb({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {}, prirazka: v.prirazka, sadzbaDph: '0.23' })
  const kontext = (mm: Miestnost[] = m, predpona = 'a'): KontextAkcie => ({ definicia: def, miestnosti: mm, vypocet: V, noveId: idVyskytov(predpona), ...(v.ine ? { ine: v.ine } : {}) })
  const starty = def.rychleStarty.map((s) => konfigZRychlehoStartu(def, s, v.prazdny(), m, V, idVyskytov('s'), undefined, v.ine))
  const prvy = starty[0] ?? v.prazdny()
  return {
    definicia: def,
    starty,
    pridajZoStartu: sady.flatMap((mm, i) => def.rychleStarty.map((s) => pridajZoStartu(def, s, v.prazdny(), mm, V, idVyskytov(`p${i}`), undefined, v.ine))),
    pridajNadZapnutymi: def.rychleStarty.map((s) => pridajZoStartu(def, s, prvy, m, V, idVyskytov('z'), undefined, v.ine)),
    generovanie: sady.flatMap((mm) => starty.map((k) => gen(k, mm))),
    odhad: sady.slice(0, 2).flatMap((mm) => starty.map((k) => odhad(k, mm))),
    noveVyskyty: sady.flatMap((mm) => dlazdiceModulu(def, v.prazdny()).flatMap((x) => [true, false].map((p) => novyVyskyt(def, x.dlazdica, prvy, mm, V, { id: 'nv', prvy: p })))),
    akcie: akcie(def, v, prvy, kontext, gen),
    odporucania: def.kroky.flatMap((kr) => kr.odporucania.map((o) => [v.prazdny(), prvy].map((x) => pridajZoStartu(def, startZOdporucania(o), x, m, V, idVyskytov('o'), undefined, v.ine)))),
    snimkaVolieb: [...starty.map((k) => snimkaVolieb(def, k, null)), ...starty.map((k) => snimkaVolieb(def, { ...k, ceny: {} }, v.ceny())), snimkaVolieb(def, v.prazdny(), v.ceny())],
    nahodne: nahodne(v, 20261128, 40, gen, odhad, kontext),
  }
}

/** Akcie vecí a riadkov nad prázdnou zákazkou a nad prvým štartom (výsledné voľby). */
function akcie(def: DefiniciaKonfiguratora, v: VstupSnimky, prvy: KonfigModulu, kontext: (mm?: Miestnost[], p?: string) => KontextAkcie, gen: (k: KonfigModulu) => ReturnType<typeof generujModul>): unknown[] {
  const out: unknown[] = []
  const k = kontext(undefined, 'k')
  for (const { dlazdica: dl } of dlazdiceModulu(def, v.prazdny())) {
    const zapnuta = prepniDlazdicu(k, v.prazdny(), dl.id)
    out.push(zapnuta, prepniDlazdicu(k, prvy, dl.id), pridajVyskyt(k, zapnuta.konfig, dl.id))
    if (dl.mnozstvo.druh !== 'kusyVMiestnostiach' || zapnuta.vyskyt === null) continue
    const vy = zapnuta.vyskyt
    out.push(pridajKus(k, zapnuta.konfig, dl.id, vy, 'm2'), pridajKus(k, zapnuta.konfig, dl.id, vy, null), uberKus(k, zapnuta.konfig, dl.id, vy, 'm1'))
    out.push(rozmiestniPodlaNavrhu(k, zapnuta.konfig, dl.id, vy))
    out.push(pridajKusy(k, v.prazdny(), dl.id), pridajKusy(k, zapnuta.konfig, dl.id, { kusy: '2', miestnosti: ['m1', 'm3'] }), pridajKusy(k, v.prazdny(), dl.id, { miestnosti: 'navrh' }))
    for (const p of dl.parametre) if ('volby' in p && p.volby.length > 1) out.push(pridajKusy(k, zapnuta.konfig, dl.id, { miestnosti: ['m4'], volby: { [p.id]: p.volby.at(-1)!.id } }))
  }
  // ✕ v rozpočte nad každým riadkom prvého štartu a neznámy kľúč
  const g = gen(prvy)
  for (const r of g.riadky) out.push(odoberRiadok(prvy, r.konfigKluc, r.zlozenie, def))
  out.push(odoberRiadok(prvy, 'neznamy:hl'))
  for (const s of def.rychleStarty) out.push(rychlyStart(kontext(undefined, `q${s.id}`), v.prazdny(), s.id))
  return out
}

/** Náhodné voľby: parametre z volieb, kusy po miestnostiach (aj zaniknuté kódy a „Inde“), súčasti, prepisy cien. */
function nahodne(
  v: VstupSnimky,
  seed0: number,
  behy: number,
  gen: (k: KonfigModulu, mm?: Miestnost[]) => ReturnType<typeof generujModul>,
  odhad: (k: KonfigModulu, mm?: Miestnost[]) => ReturnType<typeof odhadVolieb>,
  kontext: (mm?: Miestnost[], p?: string) => KontextAkcie,
): unknown[] {
  const def = v.definicia
  let seed = seed0
  const n = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const vsetky = dlazdiceModulu(def, v.prazdny())
  const katalogy = Object.keys(v.ceny()).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < behy; beh++) {
    const zdroj = v.miestnosti[Math.floor(n() * v.miestnosti.length)] as () => Miestnost[]
    const miestnosti = zdroj().filter(() => n() < 0.85)
    const kody = [...zdroj().map((x) => x.kod), 'm9']
    const dlazdice: Record<string, StavDlazdice> = {}
    let c = 0
    for (const { dlazdica: dl } of vsetky) {
      if (n() < 0.3) continue
      const vyskyty: Vyskyt[] = []
      for (let i = 0; i < 1 + Math.floor(n() * 2); i++) {
        const parametre: Vyskyt['parametre'] = {}
        for (const p of dl.parametre) {
          if ('volby' in p && n() < 0.8) parametre[p.id] = p.volby[Math.floor(n() * p.volby.length)]!.id
          if (p.typ === 'cislo' && n() < 0.6) parametre[p.id] = String(Math.floor(n() * 12 * 2) / 2)
        }
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const r = n()
          if (r < 0.15) sucasti[s.id] = { zapnuta: n() < 0.5 }
          else if (r < 0.22) sucasti[s.id] = { mnozstvo: String(1 + Math.floor(n() * 5)) }
          else if (r < 0.3 && s.upravitelna && s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined) sucasti[s.id] = { krat: String(1 + Math.floor(n() * 5)) }
          else if (r < 0.36 && s.upravitelna && s.mnozstvo.druh === 'hlavne' && s.mnozstvo.delitel !== undefined) sucasti[s.id] = { delitel: String(1 + Math.floor(n() * 4)) }
        }
        const id = `n${beh}-${++c}`
        const zaklad: Vyskyt = { id, parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti }
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => n() < 0.3).map((kod) => [kod, String(1 + Math.floor(n() * 4))]))
          vyskyty.push({ ...zaklad, rozmiestnenie: { miestnosti: kusy, inde: String(Math.floor(n() * 2)) } })
        } else {
          vyskyty.push({ ...zaklad, kusy: dl.mnozstvo.druh === 'kusy' && n() < 0.6 ? String(Math.floor(n() * 4)) : null })
        }
      }
      dlazdice[dl.id] = { zapnuta: n() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    for (const id of katalogy) if (n() < 0.1) prepisyCien[`k-${id}`] = { predajMj: (n() * 900).toFixed(2), nakupMj: n() < 0.5 ? null : (n() * 700).toFixed(4) }
    const konfig = v.prazdny()
    konfig.dlazdice = dlazdice
    konfig.prepisyCien = prepisyCien
    const o = odhad(konfig, miestnosti)
    out.push({ g: gen(konfig, miestnosti), predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, vyskyty: o.vyskyty, kroky: o.kroky })
    out.push(snimkaVolieb(def, { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter((_, i) => i % 2 === 0)) }, v.ceny()))
    out.push(def.rychleStarty.map((s) => pridajZoStartu(def, s, konfig, miestnosti, V, idVyskytov(`r${beh}-`), undefined, v.ine)))
    const k = kontext(miestnosti, `x${beh}-`)
    for (const { dlazdica: dl } of vsetky) if (dl.mnozstvo.druh === 'kusyVMiestnostiach') out.push(pridajKusy(k, konfig, dl.id, { miestnosti: 'navrh' }))
  }
  return out
}
