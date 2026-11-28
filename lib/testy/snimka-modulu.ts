/**
 * Snímka výstupu konfigurátora pre testy `snimka-10/12/14/18.test.ts` (vzor `snimka-04.test.ts`, iba pre testy): vstupy
 * a výstupy, ktorých SHA-256 odtlačky strážia, aby ďalšie zmeny jadra nezmenili výstup potichu – rýchle štarty nad
 * miestnosťami šablóny, staršej zákazky a bez miestností, generátor a odhady nad ich voľbami, odporúčania ako štart,
 * nové výskyty, snímka cien volieb a náhodné voľby (kusy po miestnostiach aj zaniknuté, voľby, súčasti, „m na pás“,
 * prepisy cien, vypnutý hlavný riadok). Zmena odtlačku = zmenený výstup – chyba v kóde, nie dôvod odtlačok prepísať.
 */
import { createHash } from 'node:crypto'
import type { Miestnost } from '@/lib/kalkulacia'
import { dlazdiceModulu, generujModul } from '@/lib/kalkulacia/konfigurator/generuj'
import { VYCHODZI_VYPOCET_MIESTNOSTI as V } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { odhadVolieb } from '@/lib/kalkulacia/konfigurator/odhad'
import type { DefiniciaKonfiguratora, KonfigModulu, StavDlazdice, Vyskyt, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { novyVyskyt, pridajZoStartu, startZOdporucania } from '@/lib/kalkulacia/konfigurator/volby'
import { snimkaVolieb } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { idVyskytov } from './konfigurator'

/** SHA-256 z `JSON.stringify`. */
export function odtlacok(x: unknown): string {
  return createHash('sha256').update(JSON.stringify(x)).digest('hex')
}

export type VstupSnimky = {
  definicia: DefiniciaKonfiguratora
  prazdny: KonfigModulu
  prirazka: string
  /** varianty miestností (prvé = šablóna) */
  miestnosti: readonly Miestnost[][]
  /** štarty, ktoré sa zaznamenajú (chýba = všetky) */
  starty?: readonly string[]
  /** dlaždice bez nových výskytov (karty veci – J-N4-3 ich mení v jadre) */
  bezNovych?: readonly string[]
  ine?: Readonly<Record<string, ZdrojPrac>>
  seed: number
  behy: number
}

const zhrnutie = (o: ReturnType<typeof odhadVolieb>) => ({ g: o.generovanie, predaj: o.predaj, naklad: o.naklad, pocet: o.pocetRiadkov, bezCeny: o.bezCeny, dlazdice: o.dlazdice, vyskyty: o.vyskyty, kroky: o.kroky })

/** Náhodné voľby modulu (deterministické podľa `seed`). */
function nahodne(v: VstupSnimky): unknown[] {
  let seed = v.seed
  const r = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const def = v.definicia
  const zaklad = v.miestnosti[0]!
  const kody = [...zaklad.map((x) => x.kod), 'm8', 'm9']
  const katalogy = Object.keys(v.prazdny.ceny).sort()
  const out: unknown[] = []
  for (let beh = 0; beh < v.behy; beh++) {
    const miestnosti = (v.miestnosti[Math.floor(r() * v.miestnosti.length)] ?? zaklad).filter(() => r() < 0.85)
    const dlazdice: Record<string, StavDlazdice> = {}
    let n = 0
    for (const { dlazdica: dl } of dlazdiceModulu(def, v.prazdny)) {
      if (r() < 0.35) continue
      const vyskyty: Vyskyt[] = []
      for (let i = 0; i < 1 + Math.floor(r() * (dl.opakovanie ? 3 : 1)); i++) {
        const parametre: Vyskyt['parametre'] = {}
        for (const p of dl.parametre) if ('volby' in p && r() < 0.85) parametre[p.id] = p.volby[Math.floor(r() * p.volby.length)]!.id
        const sucasti: Vyskyt['sucasti'] = {}
        for (const s of dl.sucasti) {
          const x = r()
          if (x < 0.15) sucasti[s.id] = { zapnuta: r() < 0.5 }
          else if (x < 0.25 && s.upravitelna && s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined) sucasti[s.id] = { krat: (1 + r() * 4).toFixed(1) }
        }
        const id = `n${beh}-${++n}`
        const zaklad: Vyskyt = { id, parametre, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti }
        if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
          const kusy = Object.fromEntries(kody.filter(() => r() < 0.3).map((kod) => [kod, String(1 + Math.floor(r() * 4))]))
          vyskyty.push({ ...zaklad, rozmiestnenie: { miestnosti: kusy, inde: String(Math.floor(r() * 2)) }, ...(!dl.bezHlavnehoRiadku && r() < 0.15 ? { hlavnyVypnuty: true as const } : {}) })
        } else {
          vyskyty.push({ ...zaklad, kusy: dl.mnozstvo.druh === 'kusy' && r() < 0.7 ? String(1 + Math.floor(r() * 8)) : null })
        }
      }
      dlazdice[dl.id] = { zapnuta: r() < 0.9, vyskyty }
    }
    const prepisyCien: KonfigModulu['prepisyCien'] = {}
    for (const id of katalogy) if (r() < 0.12) prepisyCien[`k-${id}`] = { predajMj: (r() * 600).toFixed(2), nakupMj: r() < 0.5 ? null : (r() * 400).toFixed(4) }
    const konfig: KonfigModulu = { ...v.prazdny, dlazdice, prepisyCien }
    out.push(zhrnutie(odhadVolieb({ definicia: def, konfig, miestnosti, vypocet: { ...V }, zdroje: {}, prirazka: v.prirazka, sadzbaDph: '0.23' })))
    out.push(snimkaVolieb(def, { ...konfig, ceny: Object.fromEntries(Object.entries(konfig.ceny).filter((_, i) => i % 2 === 0)) }, v.prazdny.ceny))
  }
  return out
}

/** Vstupy a výstupy snímky (rovnaké poradie pri výrobe aj kontrole). */
export function vystupySnimky(v: VstupSnimky): Record<string, unknown> {
  const def = v.definicia
  const starty = def.rychleStarty.filter((s) => !v.starty || v.starty.includes(s.id))
  const zoStartu = v.miestnosti.flatMap((mm, i) => starty.map((s) => pridajZoStartu(def, s, v.prazdny, mm, V, idVyskytov(`s${i}-`), undefined, v.ine)))
  const konfigy = zoStartu.map((p) => p.konfig)
  const prvy = konfigy.slice(0, starty.length)
  const odporucania = def.kroky.flatMap((k) => k.odporucania).map((o) => pridajZoStartu(def, startZOdporucania(o), v.prazdny, v.miestnosti[0]!, V, idVyskytov('o')))
  return {
    definicia: def,
    starty: zoStartu,
    generovanie: v.miestnosti.flatMap((mm, i) => konfigy.slice(i * starty.length, (i + 1) * starty.length).map((k) => generujModul({ definicia: def, konfig: k, miestnosti: mm, vypocet: { ...V }, zdroje: {} }))),
    odhad: prvy.map((k) => zhrnutie(odhadVolieb({ definicia: def, konfig: k, miestnosti: v.miestnosti[0]!, vypocet: { ...V }, zdroje: {}, prirazka: v.prirazka, sadzbaDph: '0.23' }))),
    odporucania: odporucania.map((p) => ({ p, o: odhadVolieb({ definicia: def, konfig: p.konfig, miestnosti: v.miestnosti[0]!, vypocet: { ...V }, zdroje: {}, prirazka: v.prirazka }).predaj })),
    noveVyskyty: v.miestnosti.flatMap((mm) =>
      dlazdiceModulu(def, v.prazdny)
        .filter((x) => !v.bezNovych?.includes(x.dlazdica.id))
        .flatMap((x) => [true, false].map((p) => novyVyskyt(def, x.dlazdica, prvy[0] ?? v.prazdny, mm, V, { id: 'nv', prvy: p }))),
    ),
    snimkaVolieb: [...prvy.map((k) => snimkaVolieb(def, k, null)), ...prvy.map((k) => snimkaVolieb(def, { ...k, ceny: {} }, v.prazdny.ceny)), snimkaVolieb(def, v.prazdny, v.prazdny.ceny)],
    nahodne: nahodne(v),
  }
}

/** Odtlačky výstupov; pri `zapis` (premenná prostredia) ich zapíše do súboru namiesto kontroly. */
export function odtlackySnimky(v: VstupSnimky): Record<string, string> {
  return Object.fromEntries(Object.entries(vystupySnimky(v)).map(([k, x]) => [k, odtlacok(x)]))
}
