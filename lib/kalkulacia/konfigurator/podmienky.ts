/**
 * Hodnoty parametrov výskytu a podmienky (docs/KONFIGURATOR-DYNAMICKY.md §3.3, §3.4).
 *
 * - Voľby parametra = voľby z definície + vlastné voľby zákazky (`konfig.vlastneVolby['<dlazdica>.<parameter>']`).
 * - Chýbajúca hodnota = predvolená voľba (alebo prvá), prepínač `false`, číslo predvolené, text prázdny, farba predvolená.
 * - Hodnota, ktorá nie je voľbou parametra, je **neznáma** (`volba: null`): podmienka na ňu neplatí a viditeľný parameter
 *   s neznámou voľbou je chyba výskytu (generátor jeho riadky nevyrobí).
 * - Podmienky sa vyhodnocujú nad hodnotami, aj keď je parameter skrytý (ako `v.p` v ukážke).
 */
import type {
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  Parameter,
  ParameterSVolbami,
  PodmienkaStavu,
  PodmienkaVyskytu,
  VolbaCeny,
  VolbaInfo,
  VolbaPriplatku,
  VolbaVysky,
  Vyskyt,
} from './typy'

/** Ľubovoľná voľba parametra (definícia aj vlastná). */
export type Volba = VolbaCeny | VolbaPriplatku | VolbaVysky | VolbaInfo

export type ZvolenaHodnota =
  /** voľba parametra s voľbami; null = neznáma (hodnota nie je voľbou parametra) */
  | { typ: 'volba'; volba: Volba | null; vlastna: boolean }
  | { typ: 'prepinac'; hodnota: boolean }
  | { typ: 'cislo'; hodnota: string }
  | { typ: 'text'; hodnota: string }
  | { typ: 'farba'; hodnota: string }

export type HodnotyVyskytu = Record<Id, ZvolenaHodnota>

const RE_CISLO = /^(?:0|[1-9]\d*)(?:\.\d+)?$/
const RE_FARBA = /^#[0-9a-fA-F]{6}$/

export function jeParameterSVolbami(p: Parameter): p is ParameterSVolbami {
  return p.typ === 'cena' || p.typ === 'priplatok' || p.typ === 'vyska' || p.typ === 'info' || p.typ === 'rezerva'
}

/** Vlastné voľby zákazky pre parameter dlaždice. */
export function vlastneVolbyParametra(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dlazdica: Id, parameter: Id): Volba[] {
  return konfig.vlastneVolby[`${dlazdica}.${parameter}`] ?? []
}

/** Voľby parametra v poradí: z definície, potom vlastné voľby zákazky. */
export function volbyParametra(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dlazdica: Id, p: ParameterSVolbami): Volba[] {
  return [...(p.volby as Volba[]), ...vlastneVolbyParametra(konfig, dlazdica, p.id)]
}

/** Predvolená hodnota parametra nového výskytu (bez `novyVyskyt`). */
export function predvolenaHodnota(p: Parameter): HodnotaParametra | null {
  switch (p.typ) {
    case 'prepinac':
      return false
    case 'cislo':
      return p.predvolene
    case 'text':
      return ''
    case 'farba':
      return p.predvolena
    default:
      return p.predvolena ?? p.volby[0]?.id ?? null
  }
}

/** Hodnota jedného parametra výskytu. */
export function hodnotaParametra(
  konfig: Pick<KonfigModulu, 'vlastneVolby'>,
  dlazdica: Id,
  p: Parameter,
  vyskyt: Pick<Vyskyt, 'parametre'>,
): ZvolenaHodnota {
  const raw = Object.hasOwn(vyskyt.parametre, p.id) ? vyskyt.parametre[p.id] : undefined
  switch (p.typ) {
    case 'prepinac':
      return { typ: 'prepinac', hodnota: raw === true }
    case 'cislo':
      return { typ: 'cislo', hodnota: typeof raw === 'string' && RE_CISLO.test(raw) ? raw : p.predvolene }
    case 'text':
      return { typ: 'text', hodnota: typeof raw === 'string' ? raw : '' }
    case 'farba':
      return { typ: 'farba', hodnota: typeof raw === 'string' && RE_FARBA.test(raw) ? raw : p.predvolena }
    default: {
      const id = raw === undefined ? predvolenaHodnota(p) : raw
      const vlastne = vlastneVolbyParametra(konfig, dlazdica, p.id)
      const zDefinicie = (p.volby as Volba[]).find((o) => o.id === id)
      const vlastna = zDefinicie ? undefined : vlastne.find((o) => o.id === id)
      return { typ: 'volba', volba: zDefinicie ?? vlastna ?? null, vlastna: vlastna !== undefined }
    }
  }
}

/** Hodnoty všetkých parametrov dlaždice vo výskyte. */
export function hodnotyVyskytu(konfig: Pick<KonfigModulu, 'vlastneVolby'>, dlazdica: Dlazdica, vyskyt: Pick<Vyskyt, 'parametre'>): HodnotyVyskytu {
  const out: HodnotyVyskytu = {}
  for (const p of dlazdica.parametre) out[p.id] = hodnotaParametra(konfig, dlazdica.id, p, vyskyt)
  return out
}

/** Zvolená voľba parametra (null = parameter bez volieb, neexistuje alebo neznáma voľba). */
export function zvolenaVolba(hodnoty: HodnotyVyskytu, parameter: Id): Volba | null {
  const h = hodnoty[parameter]
  return h?.typ === 'volba' ? h.volba : null
}

export function platiPodmienkaVyskytu(p: PodmienkaVyskytu, hodnoty: HodnotyVyskytu): boolean {
  if ('nie' in p) return !platiPodmienkaVyskytu(p.nie, hodnoty)
  if ('vsetky' in p) return p.vsetky.every((x) => platiPodmienkaVyskytu(x, hodnoty))
  if ('niektora' in p) return p.niektora.some((x) => platiPodmienkaVyskytu(x, hodnoty))
  if ('zapnuty' in p) {
    const h = hodnoty[p.parameter]
    return (h?.typ === 'prepinac' && h.hodnota) === p.zapnuty
  }
  const volba = zvolenaVolba(hodnoty, p.parameter)
  if (volba === null) return false
  return 'je' in p ? p.je.includes(volba.id) : volba.znacky.includes(p.znacka)
}

/** Parameter je viditeľný (bez podmienky alebo s platnou podmienkou). */
export function jeViditelny(p: Pick<Parameter, 'podmienka'>, hodnoty: HodnotyVyskytu): boolean {
  return p.podmienka === null || platiPodmienkaVyskytu(p.podmienka, hodnoty)
}

/**
 * Podmienka nad celými voľbami modulu (detaily, odporúčania). Leaf dlaždice s `ak` (docs/KONFIGURATOR-
 * ELEKTROINSTALACIA.md §2.3) odovzdá podmienku nad voľbami výskytu volajúcemu (`maDlazdica(id, ak)`).
 */
export function platiPodmienkaStavu(
  p: PodmienkaStavu,
  maDlazdica: (dlazdica: Id, ak?: PodmienkaVyskytu) => boolean,
  maKrok: (krok: Id) => boolean,
): boolean {
  if ('nie' in p) return !platiPodmienkaStavu(p.nie, maDlazdica, maKrok)
  if ('vsetky' in p) return p.vsetky.every((x) => platiPodmienkaStavu(x, maDlazdica, maKrok))
  if ('niektora' in p) return p.niektora.some((x) => platiPodmienkaStavu(x, maDlazdica, maKrok))
  if ('dlazdica' in p) return p.ak === undefined ? maDlazdica(p.dlazdica) : maDlazdica(p.dlazdica, p.ak)
  return maKrok(p.krok)
}
