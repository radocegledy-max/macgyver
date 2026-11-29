/**
 * Dopad zmeny dlaždice na rýchle štarty (kolo k21 A2, rozhodnutie R4): odobratie voľby, ktorú štart berie ako
 * predvolenú, a skrytie alebo zobrazenie dlaždice zmení, čo štarty dajú do novej zákazky. Editor to povie vetou pri
 * zmene – bez potvrdzovacej otázky (Vrátiť už je). Štarty sa vyhodnotia tou istou logikou ako ich karty v Správe
 * (`konfigZRychlehoStartu` nad miestnosťami náhľadu `miestnostiNahladu` a stavom iných konfigurátorov `ineNahladu`),
 * pred zmenou a po nej – žiadny vlastný odhad.
 */
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import { hodnotyVyskytu, zvolenaVolba } from '@/lib/kalkulacia/konfigurator'
import { konfigZRychlehoStartu, najdiDlazdicu } from '@/lib/kalkulacia/konfigurator/volby'
import type { DefiniciaKonfiguratora, Id, KonfigModulu, RychlyStart, ZdrojPrac } from '@/lib/kalkulacia/konfigurator/typy'
import { ineNahladu, miestnostiNahladu } from './nahlad'
import type { ZdrojDefinicieSpravy } from './zdroje'

/** Čo sa v štartoch zmení: kto dlaždicu prestane / začne pridávať a kto ju bude pridávať s inou voľbou. */
export type DopadNaStarty = {
  /** štarty, ktoré dlaždicu pred zmenou pridávali a po nej nie (skrytá dlaždica) */
  prestanu: string[]
  /** štarty, ktoré ju po zmene pridajú (dlaždica sa znova ponúka) */
  zacnu: string[]
  /** štarty, ktoré ju pridajú s inou voľbou parametra – voľby po zmene (prázdne = bez voľby) */
  volby: { start: string; volby: string[] }[]
}

type Kontext = { miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti; ine?: Readonly<Record<string, ZdrojPrac>> }

const prazdny = (): KonfigModulu => ({ definiciaId: 'nahlad', dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} })

/**
 * Štart bez výskytov dlaždice, ktoré parameter zadávajú výslovne (voľbu, ktorú štart menuje, stráži overenie definície
 * – jej odobratie sa neuloží, veta o nej patrí tam).
 */
function bezVyslovnych(start: RychlyStart, dlazdica: Id, parameter: Id | undefined): RychlyStart {
  if (parameter === undefined) return start
  return { ...start, vyskyty: start.vyskyty.filter((v) => v.dlazdica !== dlazdica || !Object.hasOwn(v.parametre, parameter)) }
}

/** Výskyty dlaždice po štarte a ich voľby parametra (názvy v poradí, bez opakovania; null = parameter bez voľby). */
function vysledok(def: DefiniciaKonfiguratora, start: RychlyStart, dlazdica: Id, parameter: Id | undefined, k: Kontext): { ma: boolean; volby: string[] } {
  let i = 0
  const konfig = konfigZRychlehoStartu(def, start, prazdny(), k.miestnosti, k.vypocet, () => `d${++i}`, undefined, k.ine)
  const vyskyty = konfig.dlazdice[dlazdica]?.vyskyty ?? []
  const dl = najdiDlazdicu(def, dlazdica)
  if (vyskyty.length === 0 || !dl || parameter === undefined) return { ma: vyskyty.length > 0, volby: [] }
  const volby: string[] = []
  for (const v of vyskyty) {
    const x = zvolenaVolba(hodnotyVyskytu(konfig, dl, v), parameter)
    if (x && !volby.includes(x.nazov)) volby.push(x.nazov)
  }
  return { ma: true, volby }
}

/**
 * Dopad zmeny dlaždice `dlazdica` (definícia `pred` → `po`) na rýchle štarty definície `po`. `parameter` = porovnať aj
 * voľby tohto parametra (odobratá predvolená voľba); bez neho iba či štart dlaždicu pridá (skrytie).
 */
export function dopadNaStarty(pred: DefiniciaKonfiguratora, po: DefiniciaKonfiguratora, dlazdica: Id, k: Kontext, parameter?: Id): DopadNaStarty {
  const out: DopadNaStarty = { prestanu: [], zacnu: [], volby: [] }
  for (const startPo of po.rychleStarty) {
    const startPred = pred.rychleStarty.find((r) => r.id === startPo.id)
    if (!startPred || !startPo.vyskyty.some((v) => v.dlazdica === dlazdica)) continue
    const a = vysledok(pred, bezVyslovnych(startPred, dlazdica, parameter), dlazdica, parameter, k)
    const b = vysledok(po, bezVyslovnych(startPo, dlazdica, parameter), dlazdica, parameter, k)
    if (a.ma && !b.ma) out.prestanu.push(startPo.nazov)
    else if (!a.ma && b.ma) out.zacnu.push(startPo.nazov)
    else if (a.ma && b.ma && a.volby.join('\n') !== b.volby.join('\n')) out.volby.push({ start: startPo.nazov, volby: b.volby })
  }
  return out
}

/** Údaje editora, z ktorých sa ráta náhľad štartov (šablóna miestností, výpočet plôch, iné konfigurátory). */
export type DataNahladuStartov = { sablonaMiestnosti: Parameters<typeof miestnostiNahladu>[0]; vypocet: VypocetMiestnosti; ine: readonly ZdrojDefinicieSpravy[] }

/**
 * `dopadNaStarty` nad tými istými miestnosťami a stavom iných konfigurátorov ako karty rýchlych štartov v Správe
 * (`RychleStartyEditora`) – veta a karty sa tak nerozídu.
 */
export function dopadZmenyNaStarty(pred: DefiniciaKonfiguratora, po: DefiniciaKonfiguratora, dlazdica: Id, data: DataNahladuStartov, parameter?: Id): DopadNaStarty {
  const miestnosti = miestnostiNahladu(data.sablonaMiestnosti, po)
  const ine = ineNahladu(po, data.ine, miestnosti, data.vypocet).ine
  return dopadNaStarty(pred, po, dlazdica, { miestnosti, vypocet: data.vypocet, ine }, parameter)
}

/** „„A““, „„A“ a „B““, „„A“, „B“ a „C““. */
function zoznam(nazvy: readonly string[]): string {
  const q = nazvy.map((n) => `„${n}“`)
  return q.length <= 1 ? (q[0] ?? '') : `${q.slice(0, -1).join(', ')} a ${q[q.length - 1]}`
}

/** „Rýchly štart „A“ ju <jeden>.“ / „Rýchle štarty „A“ a „B“ ju <viac>.“ */
function veta(starty: readonly string[], jeden: string, viac: string): string {
  return starty.length === 1 ? `Rýchly štart ${zoznam(starty)} ju ${jeden}.` : `Rýchle štarty ${zoznam(starty)} ju ${viac}.`
}

/**
 * Veta o dopade pre oznam pri zmene (za vetou „Dlaždica … je skrytá …“ alebo „Voľba … je odstránená …“ – „ju“ = tá
 * dlaždica); nič sa nemení = null. Napríklad „Rýchle štarty „Kompletná rekonštrukcia bytu“ a „Maľovanie a podlahy“
 * ju budú pridávať s voľbou Vinyl.“
 */
export function vetaDopaduNaStarty(d: DopadNaStarty): string | null {
  const vety: string[] = []
  if (d.prestanu.length > 0) vety.push(veta(d.prestanu, 'prestane pridávať', 'prestanú pridávať'))
  if (d.zacnu.length > 0) vety.push(veta(d.zacnu, 'bude znova pridávať', 'budú znova pridávať'))
  // štarty s tými istými voľbami po zmene spolu
  const skupiny = new Map<string, { volby: string[]; starty: string[] }>()
  for (const x of d.volby) {
    const kluc = x.volby.join('\n')
    const s = skupiny.get(kluc) ?? { volby: x.volby, starty: [] }
    s.starty.push(x.start)
    skupiny.set(kluc, s)
  }
  for (const s of skupiny.values()) {
    const cim = s.volby.length === 0 ? 'bez voľby' : s.volby.length === 1 ? `s voľbou ${s.volby[0]}` : `s voľbami ${s.volby.slice(0, -1).join(', ')} a ${s.volby[s.volby.length - 1]}`
    vety.push(veta(s.starty, `bude pridávať ${cim}`, `budú pridávať ${cim}`))
  }
  return vety.length > 0 ? vety.join(' ') : null
}
