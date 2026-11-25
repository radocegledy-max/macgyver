/**
 * Náhľady editora definície v Správe – ako to rozpočtár uvidí v zákazke: cena na dlaždici („od 60,00 € / m²“,
 * „bez ceny“) a počet riadkov a suma rýchleho štartu na šablóne miestností. Všetko počíta engine
 * (`odhadVolieb`, `konfigZRychlehoStartu` z lib/kalkulacia/konfigurator) nad tou istou snímkou cien ako zákazka.
 */
import type { Cislo, Miestnost, Suma, VypocetMiestnosti } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, mjL } from '@/lib/kalkulacia/format'
import { konfigZRychlehoStartu, odhadVolieb, predvolenaHodnota, VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator'
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  HodnotaParametra,
  Id,
  KonfigModulu,
  ParameterCeny,
  RychlyStart,
  SablonaMiestnosti,
  SnimkaCeny,
  TextyDefinicie,
} from '@/lib/kalkulacia/konfigurator/typy'

const ID_VYSKYTU = 'nahlad'

function prazdnyKonfig(ceny: Record<string, SnimkaCeny>): KonfigModulu {
  return { definiciaId: 'nahlad', dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny }
}

export type CenaNahladu = {
  /** „od 60,00 € / m²“ | „42,00 € / m²“ | „bez ceny“ */
  text: string
  /** cena je príklad (štítok „príklad“) */
  priklad: boolean
  bezCeny: boolean
}

/**
 * Cena dlaždice na karte (ako v zákazke): predaj / MJ hlavného riadku pri predvolených voľbách; ak má cenový parameter
 * viac volieb s rôznou cenou, „od“ najnižšej. Výskyt má vlastné množstvo 1 – na miestnostiach nezáleží.
 */
export function cenaDlazdice(dl: Dlazdica, k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; texty: TextyDefinicie }): CenaNahladu {
  const def: DefiniciaKonfiguratora = {
    format: 1,
    modulKod: 'nahlad',
    texty: k.texty,
    kroky: [{ id: 'k', nazov: 'Náhľad', otazka: 'Náhľad', sekcia: 'Náhľad', dlazdice: [dl], detaily: null, odporucania: [], vlastnaPraca: false }],
    rychleStarty: [],
  }
  const predvolene: Record<Id, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = predvolenaHodnota(p)
    if (h !== null) predvolene[p.id] = h
  }
  const cenove = dl.parametre.filter((p): p is ParameterCeny => p.typ === 'cena' && p.volby.length > 0)
  const hlavny = [...cenove].sort((a, b) => b.volby.length - a.volby.length)[0]
  const varianty: (string | null)[] = hlavny ? hlavny.volby.map((v) => v.id) : [null]
  const ceny: Cislo[] = []
  let priklad = false
  for (const v of varianty) {
    const parametre = hlavny && v !== null ? { ...predvolene, [hlavny.id]: v } : predvolene
    const konfig = prazdnyKonfig(k.ceny)
    konfig.dlazdice[dl.id] = { zapnuta: true, vyskyty: [{ id: ID_VYSKYTU, parametre, miestnosti: [], vlastne: '1', kusy: '1', rozmer: { dlzka: '1', vyska: '1' }, sucasti: {} }] }
    // náhľad ceny dlaždice bez prác zákazky (skupiny materiálu: Správa, fáza B)
    const o = odhadVolieb({ definicia: def, konfig, miestnosti: [], vypocet: VYCHODZI_VYPOCET_MIESTNOSTI, zdroje: {}, prirazka: k.prirazka })
    const r = o.modul.polozky[`${ID_VYSKYTU}:hl`]
    if (r && !r.bezCeny && r.predajMj !== null) {
      ceny.push(r.predajMj)
      if (o.generovanie.vyskyty[ID_VYSKYTU]?.cena.zdroj === 'priklad') priklad = true
    }
  }
  if (ceny.length === 0) return { text: 'bez ceny', priklad: false, bezCeny: true }
  const najnizsia = ceny.reduce((a, b) => (d(b).lt(d(a)) ? b : a))
  const rozne = ceny.some((c) => !d(c).eq(d(najnizsia)))
  return { text: `${rozne ? 'od ' : ''}${eur(najnizsia)} / ${mjL(dl.mj)}`, priklad, bezCeny: false }
}

/** Miestnosti náhľadu rýchlych štartov: šablóny „v novej zákazke“, inak všetky s rozmermi (v poradí šablóny). */
export function miestnostiNahladu(sablona: readonly SablonaMiestnosti[]): Miestnost[] {
  const sRozmerom = sablona.filter((s) => s.dlzka !== null && s.sirka !== null)
  const vNovej = sRozmerom.filter((s) => s.vNovejZakazke)
  return (vNovej.length > 0 ? vNovej : sRozmerom).map((s, i) => ({
    kod: s.kod,
    nazov: s.nazov,
    poradie: i + 1,
    dlzka: s.dlzka,
    sirka: s.sirka,
    vyska: null,
    dvere: s.dvere,
    okna: s.okna,
    znacky: [...s.znacky],
  }))
}

export type NahladStartu = { pocetRiadkov: number; bezCeny: number; predaj: Suma }

/** Počet riadkov a suma bez DPH rýchleho štartu na miestnostiach náhľadu (engine). */
export function nahladStartu(
  def: DefiniciaKonfiguratora,
  start: RychlyStart,
  k: { ceny: Record<string, SnimkaCeny>; prirazka: Cislo; miestnosti: readonly Miestnost[]; vypocet: VypocetMiestnosti },
): NahladStartu {
  let i = 0
  const konfig = konfigZRychlehoStartu(def, start, prazdnyKonfig(k.ceny), k.miestnosti, k.vypocet, () => `n${++i}`)
  const o = odhadVolieb({ definicia: def, konfig, miestnosti: k.miestnosti, vypocet: k.vypocet, zdroje: {}, prirazka: k.prirazka })
  return { pocetRiadkov: o.pocetRiadkov, bezCeny: o.bezCeny, predaj: o.predaj }
}
