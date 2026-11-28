/**
 * Názvy generovaných riadkov a krátky popis výskytu (docs/KONFIGURATOR-DYNAMICKY.md §3.4 „Sablona“).
 *
 * Čísla formátuje `fcislo` (bez `Intl`, rovnaké na serveri aj v prehliadači), malé písmená `toLowerCase()`
 * (nikdy `toLocale*`). Texty sú presne ako v ukážke („Pokládka dlažby 60 × 60 cm – Kúpeľňa, WC“).
 */
import { fcislo } from '../format'
import type { Cislo } from '../typy'
import type { HodnotyVyskytu } from './podmienky'
import { jeViditelny, platiPodmienkaVyskytu } from './podmienky'
import type { Dlazdica, Sablona, TextyDefinicie } from './typy'

/**
 * Miestnosti výskytu pre text: názvy vybraných (existujúcich) miestností v poradí verzie a počet miestností verzie.
 * Kusy po miestnostiach (`kusyVMiestnostiach`): `pocty` = kusy v miestnosti (k `nazvy`), `inde` = kusy bez miestnosti
 * (aj zo zaniknutých miestností).
 */
export type MiestnostiNazvu = { nazvy: readonly string[]; pocetVsetkych: number; vlastne: boolean; pocty?: readonly number[]; inde?: number }

/** „Kúpeľňa, WC“ | „Obývačka, Kuchyňa a 3 ďalšie“ (viac ako 3 mená). */
function zoznamMien(nazvy: readonly string[]): string {
  const n = nazvy.length
  if (n <= 3) return nazvy.join(', ')
  const zvysok = n - 2
  return `${nazvy[0]}, ${nazvy[1]} a ${zvysok} ${zvysok <= 4 ? 'ďalšie' : 'ďalších'}`
}

/**
 * „Kúpeľňa, WC“ | „celý byt“ (všetky miestnosti, aspoň dve) | „Obývačka, Kuchyňa a 3 ďalšie“; bez miestností prázdne.
 */
export function textMiestnosti(nazvy: readonly string[], pocetVsetkych: number, texty: Pick<TextyDefinicie, 'vsetkyMiestnosti'>): string {
  const n = nazvy.length
  if (n === 0) return ''
  if (n === pocetVsetkych && n > 1) return texty.vsetkyMiestnosti
  return zoznamMien(nazvy)
}

/** Názov miesta s počtom kusov („Kúpeľňa 2×“; jeden kus bez počtu). */
const sPoctom = (nazov: string, pocet: number) => (pocet > 1 ? `${nazov} ${pocet}×` : nazov)

/**
 * Text kusov po miestnostiach (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §3.2 krok 8): „Kúpeľňa 2×, WC“, „Obývačka, Kuchyňa
 * a 2 ďalšie, Inde“, „Inde 2×“; „celý byt“ iba keď majú po jednom kuse všetky miestnosti (aspoň dve) a nič nie je
 * „Inde“ (text `texty.inde`, predvolene „Inde“). Bez kusov „bez miestnosti“.
 */
function textKusov(m: MiestnostiNazvu, pocty: readonly number[], texty: TextyDefinicie): string {
  const inde = m.inde ?? 0
  const n = m.nazvy.length
  if (inde === 0 && n === m.pocetVsetkych && n > 1 && pocty.every((p) => p === 1)) return texty.vsetkyMiestnosti
  const mena = zoznamMien(m.nazvy.map((x, i) => sPoctom(x, pocty[i] as number)))
  const bez = inde > 0 ? sPoctom(texty.inde ?? 'Inde', inde) : ''
  return [mena, bez].filter((x) => x !== '').join(', ') || texty.bezMiestnosti
}

/** Text miestností výskytu so zdrojom miestnosti: vlastné množstvo, miestnosti (aj kusy po miestnostiach) alebo „bez miestnosti“. */
export function kdeVyskytu(m: MiestnostiNazvu, texty: TextyDefinicie): string {
  if (m.vlastne) return texty.vlastneMnozstvo
  if (m.pocty !== undefined) return textKusov(m, m.pocty, texty)
  return textMiestnosti(m.nazvy, m.pocetVsetkych, texty) || texty.bezMiestnosti
}

/** „5,20 × 2,60 m“ */
export function textRozmeru(r: { dlzka: Cislo; vyska: Cislo }): string {
  return `${fcislo(r.dlzka, 2, 2)} × ${fcislo(r.vyska, 2, 2)} m`
}

export type KontextNazvu = {
  dlazdica: Dlazdica
  hodnoty: HodnotyVyskytu
  texty: TextyDefinicie
  /** miestnosti výskytu (iba zdroj miestnosti), inak null */
  miestnosti: MiestnostiNazvu | null
  /** rozmer výskytu (iba zdroj rozmer), inak null */
  rozmer: { dlzka: Cislo; vyska: Cislo } | null
  /** názov materiálu riadku skupiny (`{ material: true }`): položka cenníka zo snímky, variant, inak názov súčasti */
  material?: string
}

/** Text parametra v názve (skrytý parameter, prázdny text a farba = nič). */
function textParametra(k: KontextNazvu, id: string, tvar: 'nazov' | 'male', vynechatNeutralnu: boolean): string {
  const p = k.dlazdica.parametre.find((x) => x.id === id)
  if (!p || !jeViditelny(p, k.hodnoty)) return ''
  const h = k.hodnoty[id]
  let text = ''
  if (h?.typ === 'volba') {
    if (h.volba === null || (vynechatNeutralnu && h.volba.neutralna)) return ''
    text = h.volba.nazovVRiadku ?? h.volba.nazov
  } else if (h?.typ === 'prepinac') {
    text = h.hodnota && p.typ === 'prepinac' ? p.kratko : ''
  } else if (h?.typ === 'cislo') {
    text = fcislo(h.hodnota, 0, 2)
  } else if (h?.typ === 'text') {
    text = h.hodnota.trim()
  }
  return tvar === 'male' ? text.toLowerCase() : text
}

/** Názov riadku zo šablóny. */
export function nazovZoSablony(sablona: Sablona, k: KontextNazvu): string {
  let out = ''
  for (const c of sablona) {
    if (typeof c === 'string') {
      out += c
    } else if ('parameter' in c) {
      const t = textParametra(k, c.parameter, c.tvar, c.vynechatNeutralnu)
      if (t) out += c.predpona + t
    } else if ('miestnosti' in c) {
      if (k.miestnosti) out += ' – ' + kdeVyskytu(k.miestnosti, k.texty)
    } else if ('rozmer' in c) {
      if (k.rozmer) out += ', ' + textRozmeru(k.rozmer)
    } else if ('material' in c) {
      out += k.material ?? ''
    } else if (platiPodmienkaVyskytu(c.ak, k.hodnoty)) {
      out += c.text
    }
  }
  return out
}

/**
 * Krátky popis výskytu: nie neutrálne voľby viditeľných parametrov (krátky text, inak názov), zapnuté prepínače,
 * vyplnené texty (okrem textov do údajov riadku – `ParameterText.udaj`), rozmer a miestnosti; „ · “ medzi nimi. Bez
 * ničoho názov dlaždice.
 */
export function kratkyPopis(k: KontextNazvu): string {
  const casti: string[] = []
  for (const p of k.dlazdica.parametre) {
    if (!jeViditelny(p, k.hodnoty)) continue
    const h = k.hodnoty[p.id]
    if (h?.typ === 'volba') {
      if (h.volba && !h.volba.neutralna) casti.push(h.volba.kratko ?? h.volba.nazov)
    } else if (h?.typ === 'prepinac') {
      if (h.hodnota && p.typ === 'prepinac') casti.push(p.kratko)
    } else if (h?.typ === 'text') {
      // text do údajov riadku (dekor – J-N5-1) nie je popis výskytu
      if (h.hodnota.trim() && !(p.typ === 'text' && p.udaj)) casti.push(h.hodnota.trim())
    }
  }
  if (k.rozmer) casti.push(textRozmeru(k.rozmer))
  if (k.miestnosti) casti.push(kdeVyskytu(k.miestnosti, k.texty))
  return casti.join(' · ') || k.dlazdica.nazov
}
