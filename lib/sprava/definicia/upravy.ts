/**
 * Čisté úpravy definície dynamického konfigurátora (docs/KONFIGURATOR-DYNAMICKY.md §3, §7): nové id z názvu, kroky,
 * dlaždice, parametre, voľby, súčasti, odporúčania a rýchle štarty – vždy nový objekt (pôvodný sa nemení). Zdieľa ich
 * editor v Správe (components/sprava/konfiguratory/definicia) aj server („Uložiť do Správy“, lib/data/sprava/definicie.ts).
 *
 * Nič tu nepočíta peniaze ani množstvá – iba skladá dáta. Platnosť celku overuje `overDefiniciu`
 * (lib/konfigurator/dynamicky/definicia.ts), ľudské hlášky `chybyDefinicie` (./chyby.ts).
 */
import type {
  DefiniciaKonfiguratora,
  Dlazdica,
  Id,
  Krok,
  Odporucanie,
  Parameter,
  ParameterSVolbami,
  PodmienkaStavu,
  PodmienkaVyskytu,
  RychlyStart,
  Sucast,
  VolbaCeny,
  VolbaInfo,
  VolbaPriplatku,
  VolbaVysky,
  VolbaZaklad,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import { norm } from '@/lib/kalkulacia/format'

// ---------------------------------------------------------------------------------------------------------------
// Id a značky
// ---------------------------------------------------------------------------------------------------------------

const RE_ID = /^[a-z][a-zA-Z0-9_-]{0,59}$/

/**
 * Nové id z názvu („Nová dlažba“ → „novaDlazba“, „90 × 90“ → „v90x90“), jedinečné medzi `obsadene` (pridá 2, 3 …).
 * Id sa na obrazovke neukazuje – iba drží odkazy v definícii stabilné.
 */
export function idZNazvu(nazov: string, obsadene: Iterable<string>, predpona = 'x'): Id {
  const slova = norm(nazov)
    .replace(/×/g, 'x')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  let zaklad = slova.map((s, i) => (i === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1))).join('')
  if (!/^[a-z]/.test(zaklad)) zaklad = `${predpona}${zaklad}`
  zaklad = zaklad.slice(0, 52) || predpona
  const mnozina = new Set(obsadene)
  let id = zaklad
  for (let i = 2; mnozina.has(id) || !RE_ID.test(id); i++) id = `${zaklad}${i}`
  return id
}

/** Značka miestnosti z textu („Mokrá miestnosť“ → „mokra-miestnost“); prázdna = null. */
export function znackaZTextu(text: string): string | null {
  const z = norm(text.trim())
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)
  return z || null
}

// ---------------------------------------------------------------------------------------------------------------
// Prehľad dlaždíc
// ---------------------------------------------------------------------------------------------------------------

/** Kde dlaždica v definícii je: krok a zoznam (dlaždice kroku alebo detaily). */
export type MiestoDlazdice = { dlazdica: Dlazdica; krok: Krok; kde: 'dlazdice' | 'detaily'; index: number }

/** Všetky dlaždice definície v poradí (kroky → dlaždice → detaily). */
export function vsetkyDlazdice(def: DefiniciaKonfiguratora): MiestoDlazdice[] {
  return def.kroky.flatMap((krok) => [
    ...krok.dlazdice.map((dlazdica, index) => ({ dlazdica, krok, kde: 'dlazdice' as const, index })),
    ...(krok.detaily?.dlazdice ?? []).map((dlazdica, index) => ({ dlazdica, krok, kde: 'detaily' as const, index })),
  ])
}

export function miestoDlazdice(def: DefiniciaKonfiguratora, id: Id): MiestoDlazdice | null {
  return vsetkyDlazdice(def).find((m) => m.dlazdica.id === id) ?? null
}

/** Id krokov a dlaždíc (spoločný menný priestor odkazov podmienok stavu). */
export function obsadeneId(def: DefiniciaKonfiguratora): Set<string> {
  return new Set([...def.kroky.map((k) => k.id), ...vsetkyDlazdice(def).map((m) => m.dlazdica.id), ...def.rychleStarty.map((r) => r.id)])
}

// ---------------------------------------------------------------------------------------------------------------
// Kroky
// ---------------------------------------------------------------------------------------------------------------

export function novyKrok(def: DefiniciaKonfiguratora, nazov: string, sekcia: string): Krok {
  return {
    id: idZNazvu(nazov, obsadeneId(def), 'k'),
    nazov,
    otazka: `${nazov}?`,
    sekcia,
    dlazdice: [],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }
}

export function pridajKrok(def: DefiniciaKonfiguratora, krok: Krok): DefiniciaKonfiguratora {
  return { ...def, kroky: [...def.kroky, krok] }
}

export function nahradKrok(def: DefiniciaKonfiguratora, krok: Krok): DefiniciaKonfiguratora {
  return { ...def, kroky: def.kroky.map((k) => (k.id === krok.id ? krok : k)) }
}

export function odstranKrok(def: DefiniciaKonfiguratora, id: Id): DefiniciaKonfiguratora {
  return { ...def, kroky: def.kroky.filter((k) => k.id !== id) }
}

/** Posun položky zoznamu o jedno miesto; mimo okraja null. */
export function posunVZozname<T>(zoznam: readonly T[], index: number, smer: -1 | 1): T[] | null {
  const ciel = index + smer
  if (index < 0 || index >= zoznam.length || ciel < 0 || ciel >= zoznam.length) return null
  const novy = [...zoznam]
  ;[novy[index], novy[ciel]] = [novy[ciel] as T, novy[index] as T]
  return novy
}

export function posunKrok(def: DefiniciaKonfiguratora, id: Id, smer: -1 | 1): DefiniciaKonfiguratora | null {
  const kroky = posunVZozname(def.kroky, def.kroky.findIndex((k) => k.id === id), smer)
  return kroky ? { ...def, kroky } : null
}

// ---------------------------------------------------------------------------------------------------------------
// Dlaždice
// ---------------------------------------------------------------------------------------------------------------

/** Nová dlaždica na kusy (najjednoduchšia; zdroj množstva a cenu Admin zmení v paneli). */
export function novaDlazdica(def: DefiniciaKonfiguratora, nazov: string, mj = 'ks'): Dlazdica {
  return {
    id: idZNazvu(nazov, obsadeneId(def), 'd'),
    nazov,
    ikona: 'plus',
    mj,
    sekcia: null,
    nazovHlavnej: 'Práca',
    mnozstvo: { druh: 'kusy', predvolene: '1' },
    cena: { druh: 'ziadna' },
    parametre: [],
    sucasti: [],
    nazovRiadku: [nazov],
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    novyVyskyt: {},
  }
}

function upravDlazdiceKroku(krok: Krok, f: (z: Dlazdica[], kde: 'dlazdice' | 'detaily') => Dlazdica[]): Krok {
  return { ...krok, dlazdice: f(krok.dlazdice, 'dlazdice'), detaily: krok.detaily ? { ...krok.detaily, dlazdice: f(krok.detaily.dlazdice, 'detaily') } : null }
}

export function pridajDlazdicu(def: DefiniciaKonfiguratora, krokId: Id, kde: 'dlazdice' | 'detaily', dl: Dlazdica): DefiniciaKonfiguratora {
  return {
    ...def,
    kroky: def.kroky.map((k) => {
      if (k.id !== krokId) return k
      if (kde === 'dlazdice') return { ...k, dlazdice: [...k.dlazdice, dl] }
      return { ...k, detaily: { nazov: k.detaily?.nazov ?? 'Detaily', podmienka: k.detaily?.podmienka ?? { krok: k.id }, dlazdice: [...(k.detaily?.dlazdice ?? []), dl] } }
    }),
  }
}

export function nahradDlazdicu(def: DefiniciaKonfiguratora, dl: Dlazdica): DefiniciaKonfiguratora {
  return { ...def, kroky: def.kroky.map((k) => upravDlazdiceKroku(k, (z) => z.map((x) => (x.id === dl.id ? dl : x)))) }
}

/**
 * Skryje / zobrazí dlaždicu: skrytá sa v novej zákazke neponúka, zákazky, ktoré ju majú zapnutú, si ju nechajú.
 * Odkazy (rýchle štarty, odporúčania) ostávajú – pri skrytej dlaždici ich zákazka vynechá.
 */
export function prepniSkrytie(def: DefiniciaKonfiguratora, id: Id): DefiniciaKonfiguratora {
  return {
    ...def,
    kroky: def.kroky.map((k) =>
      upravDlazdiceKroku(k, (z) =>
        z.map((x) => {
          if (x.id !== id) return x
          const { skryta, ...zvysok } = x
          return skryta ? zvysok : { ...zvysok, skryta: true }
        }),
      ),
    ),
  }
}

/** Odstráni dlaždicu (odkazy na ňu ostanú – `chybyDefinicie` ich opíše; editor ju preto pred uložením overí). */
export function odstranDlazdicu(def: DefiniciaKonfiguratora, id: Id): DefiniciaKonfiguratora {
  return { ...def, kroky: def.kroky.map((k) => upravDlazdiceKroku(k, (z) => z.filter((x) => x.id !== id))) }
}

export function posunDlazdicu(def: DefiniciaKonfiguratora, id: Id, smer: -1 | 1): DefiniciaKonfiguratora | null {
  let zmenene = false
  const kroky = def.kroky.map((k) =>
    upravDlazdiceKroku(k, (z) => {
      const novy = posunVZozname(z, z.findIndex((x) => x.id === id), smer)
      if (!novy) return z
      zmenene = true
      return novy
    }),
  )
  return zmenene ? { ...def, kroky } : null
}

/** Presunie dlaždicu do iného kroku (na koniec jeho dlaždíc). */
export function presunDlazdicuDoKroku(def: DefiniciaKonfiguratora, id: Id, krokId: Id): DefiniciaKonfiguratora {
  const m = miestoDlazdice(def, id)
  if (!m || (m.krok.id === krokId && m.kde === 'dlazdice')) return def
  return pridajDlazdicu(odstranDlazdicu(def, id), krokId, 'dlazdice', m.dlazdica)
}

// ---------------------------------------------------------------------------------------------------------------
// Parametre a voľby
// ---------------------------------------------------------------------------------------------------------------

export type TypParametra = Parameter['typ']

const zakladVolby = (id: Id, nazov: string): VolbaZaklad => ({ id, nazov, kratko: null, nazovVRiadku: null, neutralna: false, znacky: [] })

/** Nová voľba parametra s voľbami (vlastnosti podľa typu: položka cenníka a rozmer, percento, výška). */
export function novaVolba(p: ParameterSVolbami, nazov: string): ParameterSVolbami['volby'][number] {
  const id = idZNazvu(nazov, p.volby.map((v) => v.id), 'v')
  const z = zakladVolby(id, nazov)
  switch (p.typ) {
    case 'cena':
      return { ...z, katalog: null, rozmer: null } satisfies VolbaCeny
    case 'priplatok':
      return { ...z, percento: '0' } satisfies VolbaPriplatku
    case 'vyska':
      return { ...z, vyska: null } satisfies VolbaVysky
    case 'info':
      return z satisfies VolbaInfo
    case 'rezerva':
      return { ...z, percento: '0' } satisfies VolbaPriplatku
  }
}

/** Pridá voľbu do parametra (voľbu typu, ktorý parameter má). */
export function pridajVolbu<P extends ParameterSVolbami>(p: P, volba: P['volby'][number]): P {
  return { ...p, volby: [...p.volby, volba] } as P
}

/** Nový parameter daného typu (prvá voľba pri parametroch s voľbami, aby prešlo overenie). */
export function novyParameter(dl: Dlazdica, typ: TypParametra, nazov: string): Parameter {
  const id = idZNazvu(nazov, dl.parametre.map((p) => p.id), 'p')
  const z = { id, nazov, podmienka: null }
  switch (typ) {
    case 'cena':
      return { ...z, typ, volby: [{ ...zakladVolby('a', 'Možnosť A'), katalog: null, rozmer: null }], predvolena: 'a', pravidlo: null, ukazCenu: false, vlastna: null }
    case 'priplatok':
      return { ...z, typ, volby: [{ ...zakladVolby('bez', 'Bez príplatku'), neutralna: true, percento: '0' }], predvolena: 'bez', vlastna: null }
    case 'vyska':
      return { ...z, typ, volby: [{ ...zakladVolby('strop', 'Po strop'), vyska: null }], predvolena: 'strop', vlastna: null }
    case 'info':
      return { ...z, typ, volby: [zakladVolby('a', 'Možnosť A')], predvolena: 'a' }
    case 'prepinac':
      return { ...z, typ, kratko: nazov.toLowerCase() }
    case 'cislo':
      return { ...z, typ, jednotka: 'm', predvolene: '1', popis: '' }
    case 'text':
      return { ...z, typ, placeholder: '' }
    case 'farba':
      return { ...z, typ, predvolena: '#8DB580' }
    case 'rezerva':
      return { ...z, typ, volby: [{ ...zakladVolby('r0', '0 %'), neutralna: true, percento: '0' }], predvolena: 'r0' }
  }
}

/**
 * Zmena typu parametra: id, názov a podmienka ostávajú; voľby sa prenesú, ak ich nový typ má (vlastnosti typu
 * dostanú predvolené hodnoty), inak sa zahodia.
 */
export function zmenTypParametra(p: Parameter, typ: TypParametra, dl: Dlazdica): Parameter {
  if (p.typ === typ) return p
  const novy = novyParameter({ ...dl, parametre: dl.parametre.filter((x) => x.id !== p.id) }, typ, p.nazov)
  const z = { ...novy, id: p.id, nazov: p.nazov, podmienka: p.podmienka } as Parameter
  if (!('volby' in z) || !('volby' in p) || p.volby.length === 0) return z
  const zaklad = p.volby.map((v): VolbaZaklad => ({ id: v.id, nazov: v.nazov, kratko: v.kratko, nazovVRiadku: v.nazovVRiadku, neutralna: v.neutralna, znacky: v.znacky }))
  const volby =
    z.typ === 'cena'
      ? zaklad.map((v) => ({ ...v, katalog: null, rozmer: null }))
      : z.typ === 'priplatok'
        ? zaklad.map((v) => ({ ...v, percento: '0' }))
        : z.typ === 'vyska'
          ? zaklad.map((v) => ({ ...v, vyska: null }))
          : zaklad
  return { ...z, volby, predvolena: 'predvolena' in p ? p.predvolena : null } as Parameter
}

export function nahradParameter(dl: Dlazdica, p: Parameter): Dlazdica {
  return { ...dl, parametre: dl.parametre.map((x) => (x.id === p.id ? p : x)) }
}

/** Parameter s voľbami a voľba v ňom (podľa id). */
export function najdiVolbu(dl: Dlazdica, parameter: Id, volba: Id): { parameter: ParameterSVolbami; volba: ParameterSVolbami['volby'][number] } | null {
  const p = dl.parametre.find((x) => x.id === parameter)
  if (!p || !('volby' in p)) return null
  const v = (p.volby as ParameterSVolbami['volby']).find((x) => x.id === volba)
  return v ? { parameter: p, volba: v } : null
}

// ---------------------------------------------------------------------------------------------------------------
// Súčasti, odporúčania, rýchle štarty
// ---------------------------------------------------------------------------------------------------------------

export function novaSucast(dl: Dlazdica, nazov: string): Sucast {
  return {
    id: idZNazvu(nazov, dl.sucasti.map((s) => s.id), 's'),
    nazov,
    nazovRiadku: [nazov, { miestnosti: true }],
    mj: null,
    sekcia: null,
    cena: { druh: 'ziadna' },
    mnozstvo: { druh: 'hlavne' },
    zapnuta: true,
    upravitelna: false,
  }
}

export function noveOdporucanie(krok: Krok, dlazdica: Id): Odporucanie {
  return { podmienka: { krok: krok.id }, text: 'Hodí sa aj', dlazdica }
}

export function novyRychlyStart(def: DefiniciaKonfiguratora, nazov: string): RychlyStart {
  return { id: idZNazvu(nazov, obsadeneId(def), 'r'), nazov, ikona: 'domov', vyskyty: [] }
}

export function novyVyskytStartu(dlazdica: Id): VyskytStartu {
  return { dlazdica, miestnosti: null, parametre: {}, mnozstvo: null }
}

export function nahradRychlyStart(def: DefiniciaKonfiguratora, r: RychlyStart): DefiniciaKonfiguratora {
  return { ...def, rychleStarty: def.rychleStarty.map((x) => (x.id === r.id ? r : x)) }
}

export function pridajRychlyStart(def: DefiniciaKonfiguratora, r: RychlyStart): DefiniciaKonfiguratora {
  return { ...def, rychleStarty: [...def.rychleStarty, r] }
}

export function odstranRychlyStart(def: DefiniciaKonfiguratora, id: Id): DefiniciaKonfiguratora {
  return { ...def, rychleStarty: def.rychleStarty.filter((r) => r.id !== id) }
}

export function posunRychlyStart(def: DefiniciaKonfiguratora, id: Id, smer: -1 | 1): DefiniciaKonfiguratora | null {
  const rychleStarty = posunVZozname(def.rychleStarty, def.rychleStarty.findIndex((r) => r.id === id), smer)
  return rychleStarty ? { ...def, rychleStarty } : null
}

// ---------------------------------------------------------------------------------------------------------------
// Odkazy (čo sa pokazí odstránením)
// ---------------------------------------------------------------------------------------------------------------

function stavOdkazujeNa(p: PodmienkaStavu, id: Id): boolean {
  if ('nie' in p) return stavOdkazujeNa(p.nie, id)
  if ('vsetky' in p) return p.vsetky.some((x) => stavOdkazujeNa(x, id))
  if ('niektora' in p) return p.niektora.some((x) => stavOdkazujeNa(x, id))
  return 'dlazdica' in p ? p.dlazdica === id : p.krok === id
}

/** Parametre, na ktoré podmienka výskytu odkazuje. */
export function parametrePodmienky(p: PodmienkaVyskytu | null): Set<Id> {
  const out = new Set<Id>()
  const prejdi = (x: PodmienkaVyskytu) => {
    if ('nie' in x) return prejdi(x.nie)
    if ('vsetky' in x) return x.vsetky.forEach(prejdi)
    if ('niektora' in x) return x.niektora.forEach(prejdi)
    out.add(x.parameter)
  }
  if (p) prejdi(p)
  return out
}

/**
 * Kde sa na dlaždicu (alebo krok) odkazuje mimo nej samej – ľudsky („odporúčanie v kroku Búranie“, „rýchly štart
 * Kompletná rekonštrukcia bytu“). Prázdne = dá sa odstrániť bez ďalších úprav.
 */
export function odkazyNa(def: DefiniciaKonfiguratora, id: Id): string[] {
  const out: string[] = []
  for (const k of def.kroky) {
    if (k.detaily && k.detaily.dlazdice.every((d) => d.id !== id) && stavOdkazujeNa(k.detaily.podmienka, id)) out.push(`podmienka detailov v kroku ${k.nazov}`)
    for (const o of k.odporucania) if (o.dlazdica === id || stavOdkazujeNa(o.podmienka, id)) out.push(`odporúčanie v kroku ${k.nazov}`)
  }
  for (const m of vsetkyDlazdice(def)) {
    if (m.dlazdica.id === id) continue
    if (m.dlazdica.mnozstvo.druh === 'odvodene' && m.dlazdica.mnozstvo.zDlazdice === id) out.push(`množstvo dlaždice ${m.dlazdica.nazov}`)
    if (m.dlazdica.odpocty.some((o) => o.odcitaj.dlazdica === id)) out.push(`odpočet v dlaždici ${m.dlazdica.nazov}`)
  }
  for (const r of def.rychleStarty) if (r.vyskyty.some((v) => v.dlazdica === id)) out.push(`rýchly štart ${r.nazov}`)
  return [...new Set(out)]
}
