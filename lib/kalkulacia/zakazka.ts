/**
 * Výpočet zákazky: moduly (do súčtov iba zapnuté), réžia (skupina `rezia`) zvlášť aj v celku, základ, DPH,
 * suma s DPH, náklad, zisk, prirážka, marža, podiely modulov a skupín na predaji, počty modulov s upozornením.
 *
 * Zákazka = zaokrúhlený súčet nezaokrúhlených modulov (zo zaokrúhlených by vyšlo 66 131,20 € namiesto 66 131,21 €).
 */
import type { Desatinne } from './desatinne'
import { centy, d, NULA, podiel, suma } from './desatinne'
import { efektivnaSadzba, vypocitajDph } from './dph'
import { minimumModulu, type MinimalnaPrirazka } from './kontroly'
import { vypocitajModul } from './modul'
import type { KontextModulu } from './modul'
import type { Cislo, Modul, Rozpocet, Skupina, SuctySkupiny, VysledokModulu, VysledokZakazky } from './typy'
import { vyhodnotVymery } from './vymery'

export type MoznostiZakazky = {
  /**
   * minimálna prirážka (kontrola „pod minimom“): spoločná z Nastavení alebo aj vlastná podľa konfigurátora zo Správy;
   * neuvedené = nekontroluje sa
   */
  minimalnaPrirazka?: MinimalnaPrirazka
  /**
   * Firma, ktorá ponuku vystavuje, je platiteľ DPH (kolo k10; predvolene áno). Neplatiteľ: sadzba 0, prenesenie daňovej
   * povinnosti sa neuplatní, súčty sú jedna suma „Spolu“ (= základ). Hodnotu dodá volajúci – rozpracovaná verzia zo
   * živej firmy zákazky, odoslaná zo snímky ponuky.
   */
  platitelDph?: boolean
  /**
   * Výpočet modulu (predvolene `vypocitajModul`). Obchod na klientovi sem podá zapamätanú verziu, aby sa pri zmene
   * jednej bunky neprepočítavali nezmenené moduly. Musí vrátiť to isté ako `vypocitajModul(modul, kontext)`.
   */
  vypocitajModul?: (modul: Modul, kontext: KontextModulu) => VysledokModulu
}

const SKUPINY: Skupina[] = ['stavba', 'povrchy', 'interier', 'rezia']

type Sucet = { n: Desatinne; p: Desatinne }

function suctySkupiny(s: Sucet, predajZakazky: Desatinne): SuctySkupiny {
  const zisk = s.p.minus(s.n)
  return {
    naklad: suma(s.n),
    predaj: suma(s.p),
    zisk: suma(zisk),
    prirazka: podiel(zisk, s.n),
    marza: podiel(zisk, s.p),
    podiel: podiel(s.p, predajZakazky),
  }
}

export function vypocitajZakazku(rozpocet: Rozpocet, moznosti: MoznostiZakazky = {}): VysledokZakazky {
  const vymery = vyhodnotVymery(rozpocet.vymery)
  const platitelDph = moznosti.platitelDph ?? true
  const sadzbaDph = efektivnaSadzba(rozpocet.sadzbaDph, rozpocet.prenesenieDanovejPovinnosti, platitelDph)
  const moduly = [...rozpocet.moduly].sort((a, b) => a.poradie - b.poradie)

  const vysledky: Record<string, VysledokModulu> = {}
  const celok: Sucet = { n: NULA, p: NULA }
  const bezRezie: Sucet = { n: NULA, p: NULA }
  const skupiny = Object.fromEntries(SKUPINY.map((s) => [s, { n: NULA, p: NULA }])) as Record<Skupina, Sucet>
  const predajeModulov: Record<string, Desatinne | null> = {}
  let pocetZapnutych = 0
  let pocetSUpozornenim = 0

  const vypocet = moznosti.vypocitajModul ?? vypocitajModul
  for (const m of moduly) {
    const v = vypocet(m, { vymery, sadzbaDph, minimalnaPrirazka: minimumModulu(moznosti.minimalnaPrirazka, m.kod) })
    vysledky[m.kod] = v
    predajeModulov[m.kod] = null
    if (!m.zapnuty) continue
    const n = d(v.naklad.presne)
    const p = d(v.predaj.presne)
    predajeModulov[m.kod] = p
    pocetZapnutych++
    if (v.upozornenia.length > 0) pocetSUpozornenim++
    for (const s of m.skupina === 'rezia' ? [celok, skupiny.rezia] : [celok, bezRezie, skupiny[m.skupina]]) {
      s.n = s.n.plus(n)
      s.p = s.p.plus(p)
    }
  }

  const zisk = celok.p.minus(celok.n)
  return {
    sadzbaDph,
    platitelDph,
    prenesenieDanovejPovinnosti: platitelDph && rozpocet.prenesenieDanovejPovinnosti,
    vymery,
    moduly: vysledky,
    poradieModulov: moduly.map((m) => m.kod),
    podielyModulov: Object.fromEntries(
      Object.entries(predajeModulov).map(([kod, p]) => [kod, p && podiel(p, celok.p)]),
    ),
    naklad: suma(celok.n),
    predaj: suma(celok.p),
    zisk: suma(zisk),
    prirazka: podiel(zisk, celok.n),
    marza: podiel(zisk, celok.p),
    dph: vypocitajDph(celok.p, sadzbaDph),
    bezRezie: suctySkupiny(bezRezie, celok.p),
    rezia: suctySkupiny(skupiny.rezia, celok.p),
    skupiny: Object.fromEntries(SKUPINY.map((s) => [s, suctySkupiny(skupiny[s], celok.p)])) as Record<
      Skupina,
      SuctySkupiny
    >,
    pocetZapnutych,
    pocetModulovBezUpozornenia: pocetZapnutych - pocetSUpozornenim,
    pocetModulovSUpozornenim: pocetSUpozornenim,
  }
}

/**
 * Zaokrúhlenie, ktoré dorovná sumy zobrazené na centy (moduly ponuky, každý zaokrúhlený zvlášť) na súčet z enginu
 * (zákazka = zaokrúhlený súčet nezaokrúhlených modulov – môže sa líšiť o cent): `ciel − Σ casti` na centy; nula →
 * null (riadok „Zaokrúhlenie“ sa nezobrazí). Ten istý rozdiel dorovnávajú riadky „Zaokrúhlenie“ Náhľadu a PDF.
 */
export function zaokruhlenieSuctu(ciel: Cislo, casti: readonly Cislo[]): Cislo | null {
  const r = casti.reduce((s, x) => s.minus(d(x)), d(ciel))
  return r.isZero() ? null : centy(r)
}
