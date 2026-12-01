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
  Odpocet,
  Odporucanie,
  Parameter,
  ParameterCeny,
  ParameterRezervy,
  ParameterSVolbami,
  PravidloSpotreby,
  Sablona,
  PodmienkaStavu,
  PodmienkaVyskytu,
  RychlyStart,
  Sucast,
  Uuid,
  VolbaCeny,
  VolbaInfo,
  VolbaPriplatku,
  VolbaVysky,
  VolbaZaklad,
  VyskytStartu,
} from '@/lib/kalkulacia/konfigurator/typy'
import { klucSekcie } from '@/lib/cennik/sekcie'
import type { Cislo } from '@/lib/kalkulacia'
import { cenaPodlaVolby } from '@/lib/kalkulacia/konfigurator/ceny'
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, norm } from '@/lib/kalkulacia/format'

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

/** Kópia objektu bez daných polí (voliteľné polia definície – `skryta`, `ak`, `znacky` …). */
export function bezPoli<T extends object, K extends keyof T>(o: T, ...kluce: K[]): Omit<T, K> {
  const kopia: Partial<T> = { ...o }
  for (const k of kluce) delete kopia[k]
  return kopia as Omit<T, K>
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

/** Otázka kroku zložená z názvu („Bidet?“); bez názvu prázdna (kolo k24 b-C1 – nie „?“). */
const otazkaZNazvu = (nazov: string) => (nazov.trim() === '' ? '' : `${nazov.trim()}?`)

/**
 * Nový krok. Editor ho zakladá bez sekcie (`sekcia` = '' – kolo k22 C5, nič predoznačené): sekciu Admin vyberie sám,
 * kým ju nevyberie, `chybyDefinicie` povie ľudsky, že bez nej sa krok neuloží. Od kola k24 (b-C1) aj bez názvu
 * (`nazov` = ''): otázka je vtedy prázdna a skladá sa z názvu, až keď ho Admin napíše (`premenujKrok`).
 */
export function novyKrok(def: DefiniciaKonfiguratora, nazov: string, sekcia: string): Krok {
  return {
    id: idZNazvu(nazov, obsadeneId(def), 'k'),
    nazov,
    otazka: otazkaZNazvu(nazov),
    sekcia,
    dlazdice: [],
    detaily: null,
    odporucania: [],
    vlastnaPraca: true,
  }
}

/** Text bez medzier na okrajoch nahradí iný – medzery na okrajoch pôvodného ostávajú („ Nová práca “ → „ X “). */
function nahradJadro(povodny: string, novy: string): string {
  const m = /^(\s*)[\s\S]*?(\s*)$/.exec(povodny) as RegExpExecArray
  return `${m[1]}${novy.trim()}${m[2]}`
}

/**
 * Premenovanie kroku (kolo k22, R7): otázka ide za názvom, kým ju Admin sám neprepísal – rovná sa „<doterajší
 * názov>?“ (tak ju zakladá `novyKrok`), pri kroku bez názvu je prázdna (k24 b-C1). Inak sa otázka nemení. Prázdny
 * názov dá prázdnu otázku (nie „?“).
 */
export function premenujKrok(krok: Krok, nazov: string): Krok {
  const ide = krok.otazka.trim() === otazkaZNazvu(krok.nazov)
  if (!ide) return { ...krok, nazov }
  const otazka = otazkaZNazvu(nazov)
  return { ...krok, nazov, otazka: otazka === '' || krok.otazka.trim() === '' ? otazka : nahradJadro(krok.otazka, otazka) }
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

/** Názov, s ktorým editor zakladá novú dlaždicu (a prvý text jej názvu riadku). */
export const NAZOV_NOVEJ_DLAZDICE = 'Nová práca'

/**
 * Prvý text šablóny názvu riadku ide za názvom dlaždice (kolo k22 A4): je to text a Admin ho sám neprepísal – rovná sa
 * doterajšiemu názvu dlaždice alebo názvu novej dlaždice („Nová práca“), bez medzier na okrajoch.
 */
export function nazovRiadkuIdeZaDlazdicou(dl: Pick<Dlazdica, 'nazov' | 'nazovRiadku'>): boolean {
  const prvy = dl.nazovRiadku[0]
  return typeof prvy === 'string' && (prvy.trim() === dl.nazov.trim() || prvy.trim() === NAZOV_NOVEJ_DLAZDICE)
}

/**
 * Premenovanie dlaždice (kolo k22 A4): kým Admin prvý text šablóny názvu riadku sám nezmenil
 * (`nazovRiadkuIdeZaDlazdicou`), zmení sa s názvom – „Nová práca – celý byt“ nejde do ponuky pod dlaždicou
 * „Záverečné upratovanie“. Ostatné časti šablóny (miestnosti, voľby, texty s podmienkou) ostávajú.
 */
export function premenujDlazdicu(dl: Dlazdica, nazov: string): Dlazdica {
  if (!nazovRiadkuIdeZaDlazdicou(dl)) return { ...dl, nazov }
  const [prvy, ...zvysok] = dl.nazovRiadku
  return { ...dl, nazov, nazovRiadku: [nahradJadro(prvy as string, nazov), ...zvysok] }
}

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

/**
 * Nový parameter daného typu (prvá voľba pri parametroch s voľbami, aby prešlo overenie). „Voľby s cenou“ mimo
 * materiálu k práci nemajú predvolenú voľbu (kolo k22 C5, nič predoznačené): `bezPredvolenej` – kým rozpočtár
 * nevyberie, riadok s cenou podľa voľby je bez ceny (jadro to vie pri každej definícii, kolo k17 N5).
 */
export function novyParameter(dl: Dlazdica, typ: TypParametra, nazov: string): Parameter {
  const id = idZNazvu(nazov, dl.parametre.map((p) => p.id), 'p')
  const z = { id, nazov, podmienka: null }
  switch (typ) {
    case 'cena': {
      const volby = [{ ...zakladVolby('a', 'Možnosť A'), katalog: null, rozmer: null }]
      if (dl.mnozstvo.druh === 'zPrace') return { ...z, typ, volby, predvolena: 'a', pravidlo: null, ukazCenu: false, vlastna: null }
      return { ...z, typ, volby, predvolena: null, bezPredvolenej: true, pravidlo: null, ukazCenu: false, vlastna: null }
    }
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
      return novaRezerva(dl, nazov)
  }
}

/** Rezerva materiálu k práci: 0 / 5 / 10 / 15 %, predvolene 10 % (ako skupiny zo seedu). */
export function novaRezerva(dl: Pick<Dlazdica, 'parametre'>, nazov = 'Rezerva'): ParameterRezervy {
  const v = (percento: string, neutralna = false): VolbaPriplatku => ({ ...zakladVolby(`r${percento}`, `${percento} %`), neutralna, percento })
  return { id: idZNazvu(nazov, dl.parametre.map((p) => p.id), 'p'), nazov, podmienka: null, typ: 'rezerva', volby: [v('0', true), v('5'), v('10'), v('15')], predvolena: 'r10' }
}

/** Voľba rezervy s percentom (názov „12 %“, id z percenta; 0 % je neutrálna – v popise sa neukáže). */
export function volbaRezervy(p: ParameterRezervy, percento: Cislo): VolbaPriplatku {
  const nazov = `${fcislo(percento, 0, 3)} %`
  return { ...zakladVolby(idZNazvu(`r${percento.replace('.', '_')}`, p.volby.map((v) => v.id), 'r'), nazov), neutralna: d(percento).isZero(), percento }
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
      : z.typ === 'priplatok' || z.typ === 'rezerva'
        ? zaklad.map((v) => ({ ...v, percento: '0' }))
        : z.typ === 'vyska'
          ? zaklad.map((v) => ({ ...v, vyska: null }))
          : zaklad
  const predvolena = 'predvolena' in p ? p.predvolena : null
  // predvolená voľba sa prenesie; „bez predvolenej“ nového parametra s cenou platí iba bez nej (overenie by ju odmietlo)
  const vysledok = { ...z, volby, predvolena } as Parameter
  return vysledok.typ === 'cena' && predvolena !== null ? bezPoli(vysledok, 'bezPredvolenej') : vysledok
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

/**
 * Nová súčasť (riadok) s názvom, ktorý Admin napísal – bez názvu ju editor nepridá (kolo k24 b-A2). Prvý text šablóny
 * názvu riadku je ten istý názov a ide zaň, kým ho Admin sám neprepíše (`premenujSucast`).
 */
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

/**
 * Prvý text šablóny názvu riadku súčasti ide za jej názvom (kolo k24 b-A2, ako `nazovRiadkuIdeZaDlazdicou`): je to
 * text a Admin ho sám neprepísal – rovná sa doterajšiemu názvu súčasti (bez medzier na okrajoch).
 */
export function nazovRiadkuIdeZaSucastou(s: Pick<Sucast, 'nazov' | 'nazovRiadku'>): boolean {
  const prvy = s.nazovRiadku[0]
  return typeof prvy === 'string' && prvy.trim() === s.nazov.trim()
}

/**
 * Premenovanie súčasti (kolo k24 b-A2): kým Admin prvý text názvu riadku sám nezmenil, zmení sa s názvom – „Riadok –
 * WC“ nejde do ponuky pod prepínačom „Montáž bidetu“. Ostatné časti šablóny (miestnosti, voľby) ostávajú.
 */
export function premenujSucast(s: Sucast, nazov: string): Sucast {
  if (!nazovRiadkuIdeZaSucastou(s)) return { ...s, nazov }
  const [prvy, ...zvysok] = s.nazovRiadku
  return { ...s, nazov, nazovRiadku: [(prvy as string).trim() === '' ? nazov.trim() : nahradJadro(prvy as string, nazov), ...zvysok] }
}

/** Popis odpočtu v rozpise podľa odpočítanej dlaždice: jej názov malým začiatočným písmenom („− 4,32 stará omietka“). */
export function popisOdpoctu(dl: Pick<Dlazdica, 'nazov'>): string {
  return priponaRiadku(dl).slice(3).slice(0, 60)
}

/**
 * Nový odpočet (kolo k22 C5): bez odpočítanej dlaždice – Admin ju vyberie sám (kým nie je, `chybyDefinicie` povie,
 * že bez nej sa dlaždica neuloží), popis prázdny (dostane ho s dlaždicou – `zmenDlazdicuOdpoctu`). Odpočíta sa od
 * prvej veličiny tejto dlaždice.
 */
export function novyOdpocet(dl: Pick<Dlazdica, 'mnozstvo'>): Odpocet {
  const clen = dl.mnozstvo.druh === 'miestnosti' ? (dl.mnozstvo.cleny[0]?.id ?? 'plocha') : 'plocha'
  return { ak: null, clen, odcitaj: { dlazdica: '', ak: null, cleny: [] }, popis: '' }
}

/** Odpočet ešte nemá vybranú dlaždicu (nový odpočet – kolo k22 C5). */
export const bezDlazdiceOdpoctu = (o: Pick<Odpocet, 'odcitaj'>) => o.odcitaj.dlazdica === ''

/**
 * Iná odpočítaná dlaždica (kolo k22 B4): prvá veličina jej plochy, podmienka výskytov preč a popis za dlaždicou,
 * kým ho Admin sám neprepísal – prázdny alebo rovný popisu doterajšej dlaždice (`popisOdpoctu`). „Stará omietka“ →
 * Dlažba = „dlažba“, nie „stará omietka“.
 */
export function zmenDlazdicuOdpoctu(o: Odpocet, nova: Dlazdica | undefined, stara: Pick<Dlazdica, 'nazov'> | undefined): Odpocet {
  const prvy = nova && nova.mnozstvo.druh === 'miestnosti' ? (nova.mnozstvo.cleny[0]?.id ?? 'plocha') : 'plocha'
  const autoPopis = o.popis.trim() === '' || (stara !== undefined && o.popis === popisOdpoctu(stara))
  return { ...o, odcitaj: { dlazdica: nova?.id ?? '', ak: null, cleny: nova ? [prvy] : [] }, popis: autoPopis ? (nova ? popisOdpoctu(nova) : '') : o.popis }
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

// ---------------------------------------------------------------------------------------------------------------
// Materiál k práci (docs/KONFIGURATOR-MATERIAL.md §7)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Názov práce vo štvrtom páde pre „Materiál na …“: prvé slovo (a pri prídavnom mene aj druhé) ženského rodu
 * -a → -u, -á → -ú („Stará omietka“ → „starú omietku“, „Maľba“ → „maľbu“); ostatné ostáva („Obklad stien“, „Nové
 * priečky“). Slovo písané veľkými (SDK) sa nemení, inak malé začiatočné písmeno.
 */
export function akuzativ(nazov: string): string {
  const slova = nazov.trim().split(/\s+/)
  const zmen = (w: string): { slovo: string; zmenene: boolean; pridavne: boolean } => {
    if (/á$/.test(w)) return { slovo: w.replace(/á$/, 'ú'), zmenene: true, pridavne: true }
    if (/[úi]ca$/.test(w)) return { slovo: w.replace(/a$/, 'u'), zmenene: true, pridavne: true }
    if (/a$/.test(w)) return { slovo: w.replace(/a$/, 'u'), zmenene: true, pridavne: false }
    return { slovo: w, zmenene: false, pridavne: false }
  }
  const prve = zmen(slova[0] ?? '')
  if (prve.zmenene) slova[0] = prve.slovo
  if (prve.pridavne && slova[1] !== undefined) {
    const druhe = zmen(slova[1])
    if (druhe.zmenene && !druhe.pridavne) slova[1] = druhe.slovo
  }
  const male = (w: string) => (w.length > 1 && w === w.toUpperCase() ? w : w.charAt(0).toLowerCase() + w.slice(1))
  return slova.map((w, i) => (i === 0 ? male(w) : w)).join(' ')
}

/** Predvolený názov skupiny k práci: „Materiál na obklad stien“. */
export function nazovSkupiny(praca: Pick<Dlazdica, 'nazov'>): string {
  return `Materiál na ${akuzativ(praca.nazov)}`
}

/** Prípona názvu riadku materiálu: „ – obklad stien“ (práca malými). */
export function priponaRiadku(praca: Pick<Dlazdica, 'nazov'>): string {
  const n = praca.nazov.trim()
  const prve = n.split(/\s+/)[0] ?? ''
  return ` – ${prve.length > 1 && prve === prve.toUpperCase() ? n : n.charAt(0).toLowerCase() + n.slice(1)}`
}

/** Názov riadku materiálu: položka cenníka zo snímky + „ – <práca malými>“ (ako skupiny zo seedu). */
export function sablonaRiadkuMaterialu(praca: Pick<Dlazdica, 'nazov'>): Sablona {
  return [{ material: true }, priponaRiadku(praca)]
}

/**
 * Dlaždica skupiny materiálu k práci zdroja: „Materiál na <práca>“, ikona a MJ práce, bez ceny hlavného riadku,
 * bez opakovania a súvislostí, s rezervou 0 / 5 / 10 / 15 % (predvolene 10 %), zatiaľ bez riadkov.
 */
export function novaDlazdicaZPrace(def: DefiniciaKonfiguratora, modul: string, praca: Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj'>): Dlazdica {
  const nazov = nazovSkupiny(praca)
  return {
    ...novaDlazdica(def, nazov, praca.mj),
    ikona: praca.ikona,
    nazovHlavnej: 'Materiál',
    mnozstvo: { druh: 'zPrace', modul, dlazdica: praca.id, ak: null },
    parametre: [novaRezerva({ parametre: [] })],
    nazovRiadku: [nazov],
  }
}

/**
 * Prepne dlaždicu na materiál k práci (zdroj množstva „Materiál k práci“): práca zdroja, MJ a podľa nej názov a ikona,
 * ak ich Admin ešte nezmenil (názov „Nová práca“ alebo „Materiál na <predošlá práca>“). Polia, ktoré skupina nemá
 * (opakovanie, skupina miestností, odpočty, návrh množstva, cena hlavného riadku), sa vynulujú; rezerva pribudne.
 */
export function naSkupinu(dl: Dlazdica, modul: string, praca: Pick<Dlazdica, 'id' | 'nazov' | 'ikona' | 'mj'>, predosla: Pick<Dlazdica, 'nazov' | 'ikona'> | null): Dlazdica {
  const autoNazov = dl.nazov.trim() === '' || dl.nazov === 'Nová práca' || (predosla !== null && dl.nazov === nazovSkupiny(predosla))
  const autoIkona = dl.ikona === 'plus' || (predosla !== null && dl.ikona === predosla.ikona)
  const nazov = autoNazov ? nazovSkupiny(praca) : dl.nazov
  const bolaSkupina = dl.mnozstvo.druh === 'zPrace'
  return {
    ...dl,
    nazov,
    ikona: autoIkona ? praca.ikona : dl.ikona,
    mj: praca.mj,
    mnozstvo: { druh: 'zPrace', modul, dlazdica: praca.id, ak: bolaSkupina && dl.mnozstvo.druh === 'zPrace' && dl.mnozstvo.dlazdica === praca.id ? dl.mnozstvo.ak : null },
    cena: { druh: 'ziadna' },
    opakovanie: null,
    skupinaMiestnosti: null,
    odpocty: [],
    navrhMnozstva: null,
    nazovHlavnej: bolaSkupina ? dl.nazovHlavnej : 'Materiál',
    nazovRiadku: autoNazov ? [nazov] : dl.nazovRiadku,
    parametre: dl.parametre.some((p) => p.typ === 'rezerva') ? dl.parametre : [...dl.parametre, novaRezerva(dl)],
  }
}

/** Dlaždica, ktorá prestala byť materiálom k práci: bez rezervy, spotreby, podmienok a značiek riadkov a názvu materiálu. */
export function bezSkupiny(dl: Dlazdica): Dlazdica {
  return {
    ...dl,
    parametre: dl.parametre.filter((p) => p.typ !== 'rezerva').map((p) => (p.typ === 'cena' && p.vlastna?.druh === 'material' ? { ...p, vlastna: null } : p)),
    sucasti: dl.sucasti.map((s) => {
      const zvysok = bezPoli(s, 'ak', 'znacky')
      const nazovRiadku = s.nazovRiadku.filter((c) => !(typeof c === 'object' && 'material' in c))
      return { ...zvysok, mnozstvo: s.mnozstvo.druh === 'spotreba' ? { druh: 'hlavne' } : s.mnozstvo, nazovRiadku: nazovRiadku.length > 0 ? nazovRiadku : [s.nazov] }
    }),
  }
}

/** Predvolená spotreba nového riadku: 1 ks na jednotku práce, bez balenia, s rezervou, ak ju skupina má. */
export function novaSpotreba(dl: Pick<Dlazdica, 'parametre'>): PravidloSpotreby {
  return {
    druh: 'spotreba',
    zaklad: { druh: 'mnozstvo' },
    spotreba: '1',
    delit: false,
    jednotka: 'ks',
    variant: null,
    nasobky: [],
    navyse: null,
    zaVyskyt: false,
    rezerva: dl.parametre.some((p) => p.typ === 'rezerva'),
    balenie: null,
    odporucane: [],
  }
}

/** Nový riadok materiálu skupiny: spotreba z práce, názov riadku „<položka cenníka> – <práca>“, MJ ks. */
export function novyRiadokMaterialu(dl: Dlazdica, nazov: string, praca: Pick<Dlazdica, 'nazov'> | null): Sucast {
  return {
    ...novaSucast(dl, nazov),
    nazovRiadku: praca ? sablonaRiadkuMaterialu(praca) : [nazov],
    mj: 'ks',
    mnozstvo: novaSpotreba(dl),
  }
}

/** Spotreba a balenie voľby variantu (null = ako riadok – pole z voľby zmizne). */
export function nastavSpotrebuVolby(p: ParameterCeny, volba: Id, zmena: { spotreba?: Cislo | null; balenie?: Cislo | null }): ParameterCeny {
  return {
    ...p,
    volby: p.volby.map((v) => {
      if (v.id !== volba) return v
      const { spotreba, balenie, ...zvysok } = v
      const sp = zmena.spotreba === undefined ? spotreba : (zmena.spotreba ?? undefined)
      const ba = zmena.balenie === undefined ? balenie : (zmena.balenie ?? undefined)
      return { ...zvysok, ...(sp !== undefined ? { spotreba: sp } : {}), ...(ba !== undefined ? { balenie: ba } : {}) }
    }),
  }
}

/**
 * Riadky, ktorých cena sa riadi voľbou `parameter` (cena podľa toho parametra): v skupine materiálu riadky so spotrebou
 * podľa toho istého variantu, vo veci bez hlavného riadku súčasti s cenou podľa voľby (`cenaPodlaVolby` – teleso
 * radiátora podľa typu). Ich mapa voľba → položka cenníka nesie cenu voľby („Uložiť do Správy“ zo zákazky).
 */
export function riadkyVariantu(dl: Dlazdica, parameter: Id): Sucast[] {
  return dl.sucasti.filter(
    (s) => s.cena.druh === 'podlaParametra' && s.cena.parameter === parameter && ((s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === parameter) || cenaPodlaVolby(dl, s)),
  )
}

/** Položka cenníka voľby variantu v cene všetkých riadkov, ktoré sa riadia variantom (cena podľa parametra). */
export function nastavPolozkuVariantu(dl: Dlazdica, parameter: Id, volba: Id, katalog: Uuid): Dlazdica {
  return {
    ...dl,
    sucasti: dl.sucasti.map((s) => (s.cena.druh === 'podlaParametra' && s.cena.parameter === parameter && riadkyVariantu(dl, parameter).includes(s) ? { ...s, cena: { ...s.cena, volby: { ...s.cena.volby, [volba]: katalog } } } : s)),
  }
}

/** Parameter je variant materiálu (cenový parameter skupiny, podľa ktorého sa ráta aspoň jeden riadok). */
export function jeVariant(dl: Dlazdica, p: Parameter): p is ParameterCeny {
  return p.typ === 'cena' && dl.mnozstvo.druh === 'zPrace' && dl.sucasti.some((s) => s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === p.id)
}

/** Vstup „Ako sa to ráta“ do Správy: spotreba a balenie do pravidla riadku alebo do voľby variantu. */
export type ZmenaSpotreby = { dlazdica: Id; sucast: Id; variant: Id | null; spotreba: Cislo | null; balenie: Cislo | null }

/**
 * Zapíše spotrebu a balenie zo zákazky do definície: bez variantu do pravidla riadku, s variantom do jeho voľby.
 * Vráti novú definíciu alebo ľudskú vetu, prečo to nejde (riadok alebo variant už nie je, riadok bez balenia).
 */
export function ulozSpotrebuDoDefinicie(def: DefiniciaKonfiguratora, z: ZmenaSpotreby): { definicia: DefiniciaKonfiguratora } | { chyba: string } {
  const dl = miestoDlazdice(def, z.dlazdica)?.dlazdica
  const s = dl?.sucasti.find((x) => x.id === z.sucast)
  if (!dl || dl.mnozstvo.druh !== 'zPrace' || !s || s.mnozstvo.druh !== 'spotreba') return { chyba: 'Tento riadok materiálu už v Správe nie je – upravte ho v Správe › Konfigurátory.' }
  if (z.spotreba === null && z.balenie === null) return { chyba: 'Spotreba ani balenie sa nezmenili – nie je čo uložiť.' }
  const pravidlo = s.mnozstvo
  const bezBalenia = `Riadok „${s.nazov}“ sa v Správe ráta bez balenia – veľkosť balenia nastavte v Správe › Konfigurátory.`
  if (z.variant === null) {
    if (z.balenie !== null && pravidlo.balenie === null) return { chyba: bezBalenia }
    const nove: PravidloSpotreby = { ...pravidlo, spotreba: z.spotreba ?? pravidlo.spotreba, balenie: z.balenie ?? pravidlo.balenie }
    return { definicia: nahradDlazdicu(def, { ...dl, sucasti: dl.sucasti.map((x) => (x.id === s.id ? { ...x, mnozstvo: nove } : x)) }) }
  }
  const p = pravidlo.variant === null ? undefined : dl.parametre.find((x): x is ParameterCeny => x.id === pravidlo.variant && x.typ === 'cena')
  if (!p) return { chyba: `Riadok „${s.nazov}“ už v Správe nemá varianty – upravte ho v Správe › Konfigurátory.` }
  const volba = p.volby.find((v) => v.id === z.variant)
  if (!volba) return { chyba: 'Vlastný variant najprv uložte do Správy („Uložiť do Správy“ pri jeho cene) – jeho spotrebu potom upravte v Správe.' }
  if (z.balenie !== null && (volba.balenie ?? pravidlo.balenie) === null) return { chyba: bezBalenia }
  const novy = nastavSpotrebuVolby(p, volba.id, { ...(z.spotreba !== null ? { spotreba: z.spotreba } : {}), ...(z.balenie !== null ? { balenie: z.balenie } : {}) })
  return { definicia: nahradDlazdicu(def, nahradParameter(dl, novy)) }
}

/**
 * Vstup „Uložiť do Správy“ čísla pravidla zo zákazky: „4 m na kus“ (`krat`), „1 na každé 5“ / „jedno vystačí na
 * 15 m²“ / „lišta má 2,4 m“ (`delitel`) alebo „+ 5 %“ (`rezerva` pravidla „Počet z množstva“ – 05; chýba = bez zmeny).
 */
export type ZmenaPravidla = { dlazdica: Id; sucast: Id; krat: Cislo | null; delitel: Cislo | null; rezerva?: Cislo | null }

/** Rovnaké číslo ako v Správe = pôvodný reťazec (zhoda „Správa už má tieto hodnoty“ aj pri „15“ a „15.0“). */
const rovnakeCislo = (nove: Cislo, stare: Cislo | undefined): Cislo => (stare !== undefined && d(nove).eq(d(stare)) ? stare : nove)

/**
 * Zapíše číslo pravidla zo zákazky do súčasti definície (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 9,
 * docs/KONFIGURATOR-PODLAHA.md §6.2 bod 12): `krat` do pravidla „podľa počtu kusov“ (1 = pole preč, ako formulár) alebo
 * pevného množstva, `delitel` do pravidla kusov so značkou (aj desatinný – m² v balení) alebo do pravidla „Počet
 * z množstva“ s dĺžkou kusu (lišta má 2,4 m), `rezerva` do pravidla „Počet z množstva“ s rezervou. Ostatné polia
 * pravidla ostávajú. Vráti novú definíciu alebo ľudskú vetu, prečo to nejde (riadok už nie je, ráta sa inak, nič sa
 * nezmenilo).
 */
export function ulozPravidloDoDefinicie(def: DefiniciaKonfiguratora, z: ZmenaPravidla): { definicia: DefiniciaKonfiguratora } | { chyba: string } {
  const dl = miestoDlazdice(def, z.dlazdica)?.dlazdica
  const s = dl?.sucasti.find((x) => x.id === z.sucast)
  if (!dl || !s) return { chyba: 'Tento riadok už v Správe nie je – upravte ho v Správe › Konfigurátory.' }
  const rezerva = z.rezerva ?? null
  if (z.krat === null && z.delitel === null && rezerva === null) return { chyba: 'Číslo sa nezmenilo – nie je čo uložiť.' }
  const inak = { chyba: `Riadok „${s.nazov}“ sa v Správe ráta inak – číslo upravte v Správe › Konfigurátory.` }
  let mnozstvo = s.mnozstvo
  if (z.krat !== null) {
    if (mnozstvo.druh === 'hlavne') {
      const zvysok = bezPoli(mnozstvo, 'krat')
      mnozstvo = d(z.krat).eq(1) ? zvysok : { ...zvysok, krat: rovnakeCislo(z.krat, mnozstvo.krat) }
    } else if (mnozstvo.druh === 'pevne') mnozstvo = { druh: 'pevne', mnozstvo: rovnakeCislo(z.krat, mnozstvo.mnozstvo) }
    else return inak
  }
  if (z.delitel !== null) {
    // „Počet z množstva“ smie dostať dĺžku kusu iba vtedy, keď ju v Správe má (lišty) – „4 m na kus“ 04 deliteľ nemá
    if (mnozstvo.druh === 'kusyDlazdic' || (mnozstvo.druh === 'hlavne' && mnozstvo.delitel !== undefined)) mnozstvo = { ...mnozstvo, delitel: rovnakeCislo(z.delitel, mnozstvo.delitel) }
    else return inak
  }
  if (rezerva !== null) {
    if (mnozstvo.druh !== 'hlavne' || mnozstvo.rezerva === undefined) return inak
    mnozstvo = { ...mnozstvo, rezerva: rovnakeCislo(rezerva, mnozstvo.rezerva) }
  }
  return { definicia: nahradDlazdicu(def, { ...dl, sucasti: dl.sucasti.map((x) => (x.id === s.id ? { ...x, mnozstvo } : x)) }) }
}

// ---------------------------------------------------------------------------------------------------------------
// Veci – kusy po miestnostiach, dlaždica bez hlavného riadku, značky (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §6)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Definícia má tvar „vecí“ (03 Zdravotechnika, neskôr Elektroinštalácia): dlaždica s kusmi po miestnostiach, bez
 * hlavného riadku alebo so značkami, súčasť iba pri voľbe, s čipom alebo s počtom kusov dlaždíc so značkou, alebo prepis
 * ceny podľa položky. Editor podľa toho ukáže nové polia aj tam, kde ešte nie sú vyplnené – definície bez vecí (01, 02)
 * ich nevidia (rozhoduje tvar, nie kód konfigurátora).
 */
/**
 * Definícia ráta z plôch miestností (01 – zdroj z miestností alebo odvodený). Bez plôch (02, 03) zadáva rozpočtár pri
 * vlastnej položke kroku množstvo – tá istá podmienka ako `VlastnaPraca` v zákazke (`pasMiestnosti(…).plochy`).
 */
export function ratanieZPloch(def: DefiniciaKonfiguratora): boolean {
  return vsetkyDlazdice(def).some(({ dlazdica: dl }) => dl.mnozstvo.druh === 'miestnosti' || dl.mnozstvo.druh === 'odvodene')
}

export function maVeci(def: DefiniciaKonfiguratora): boolean {
  if (def.prepisPodlaPolozky === true) return true
  return vsetkyDlazdice(def).some(({ dlazdica: dl }) => jeVec(dl) || dl.sucasti.some((s) => s.podmienka != null || s.cip !== undefined || s.mnozstvo.druh === 'kusyDlazdic' || (s.mnozstvo.druh === 'hlavne' && s.mnozstvo.krat !== undefined)))
}

/** Dlaždica je vec alebo má jej tvar: kusy po miestnostiach, bez hlavného riadku alebo so značkami. */
export function jeVec(dl: Pick<Dlazdica, 'mnozstvo' | 'bezHlavnehoRiadku' | 'znacky'>): boolean {
  return dl.mnozstvo.druh === 'kusyVMiestnostiach' || dl.bezHlavnehoRiadku === true || (dl.znacky?.length ?? 0) > 0
}

/** Hlavný riadok dlaždice ako súčasť (pri prepnutí na „bez hlavného riadku“ sa jeho cena a názov nestratia). */
function sucastZHlavneho(dl: Dlazdica): Sucast {
  const nazov = dl.nazovHlavnej.trim() || 'Montáž'
  const miestnosti = dl.nazovRiadku.some((c) => typeof c === 'object' && 'miestnosti' in c)
  return {
    id: idZNazvu(nazov, dl.sucasti.map((s) => s.id), 's'),
    nazov,
    nazovRiadku: miestnosti || dl.mnozstvo.druh !== 'kusyVMiestnostiach' ? dl.nazovRiadku : [...dl.nazovRiadku, { miestnosti: true }],
    mj: null,
    sekcia: null,
    cena: dl.cena,
    mnozstvo: { druh: 'hlavne' },
    zapnuta: true,
    upravitelna: false,
  }
}

/**
 * „Bez hlavného riadku – cenu tvoria súčasti“: zapnuté = cena hlavného riadku preč (dlaždica bez súčastí dostane
 * hlavný riadok ako prvú súčasť – názov, cena a názov riadku sa nestratia); vypnuté = pole preč (hlavný riadok
 * bez ceny – doplní ju Admin v Základe).
 */
export function nastavBezHlavnehoRiadku(dl: Dlazdica, bez: boolean): Dlazdica {
  if (!bez) return bezPoli(dl, 'bezHlavnehoRiadku')
  const sucasti = dl.sucasti.length > 0 ? dl.sucasti : [sucastZHlavneho(dl)]
  return { ...dl, bezHlavnehoRiadku: true, cena: { druh: 'ziadna' }, sucasti }
}

/**
 * Prepne dlaždicu na „Kusy po miestnostiach“: prvý kus do ktorejkoľvek miestnosti (Admin poradie zmení v „Kam ide
 * prvý kus“), bez skupiny miestností a odpočtov, bez hlavného riadku (vec skladajú súčasti); návrh množstva ostáva.
 */
export function naKusyPoMiestnostiach(dl: Dlazdica): Dlazdica {
  const zaklad: Dlazdica = { ...dl, mnozstvo: { druh: 'kusyVMiestnostiach', predvolene: [{ kazda: true }] }, odpocty: [], skupinaMiestnosti: null }
  return nastavBezHlavnehoRiadku(zaklad, true)
}

/** Značky dlaždíc definície (návrhy pri poli „Značky dlaždice“ a pri pravidle „Počet kusov dlaždíc so značkou“). */
export function znackyDlazdic(def: DefiniciaKonfiguratora): string[] {
  const out = new Set<string>()
  for (const { dlazdica } of vsetkyDlazdice(def)) {
    for (const z of dlazdica.znacky ?? []) out.add(z)
    for (const s of dlazdica.sucasti) if (s.mnozstvo.druh === 'kusyDlazdic') out.add(s.mnozstvo.znacka)
  }
  return [...out].sort()
}

/** Dlaždice so značkou (okrem `okrem`) – tie sa rátajú v pravidle „Počet kusov dlaždíc so značkou“. */
export function dlazdiceSoZnackou(def: DefiniciaKonfiguratora, znacka: string, okrem?: Id): Dlazdica[] {
  return vsetkyDlazdice(def)
    .map((m) => m.dlazdica)
    .filter((x) => x.id !== okrem && (x.znacky ?? []).includes(znacka))
}

/** Ďalšie súčasti s tým istým textom čipu „Ešte sa hodí“ (jeden čip ich pridá naraz). */
export function sucastiSCipom(dl: Pick<Dlazdica, 'sucasti'>, s: Pick<Sucast, 'id' | 'cip'>): Sucast[] {
  if (s.cip === undefined) return []
  return dl.sucasti.filter((x) => x.id !== s.id && !x.zapnuta && x.cip === s.cip)
}

/**
 * Nová súčasť veci zo zákazky („Uložiť do Správy“ pri vlastnej položke veci): vypnutá – rozpočtár ju pridá čipom
 * „Ešte sa hodí“ s jej názvom, množstvo = počet kusov, cena = položka cenníka (bez nej doplní rozpočtár).
 */
export function novaSucastVeci(dl: Dlazdica, nazov: string, mj: string | null, katalog: Uuid | null): Sucast {
  const meno = nazov.trim()
  return {
    ...novaSucast(dl, meno),
    mj: mj !== null && mj !== dl.mj ? mj : null,
    cena: katalog ? { druh: 'katalog', katalog } : { druh: 'ziadna' },
    zapnuta: false,
    cip: meno.slice(0, 60),
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Podlaha (docs/KONFIGURATOR-PODLAHA.md §6): karty výrobkov, „+ Podlaha z cenníka“, značky, na ktoré sa pýtajú
// pravidlá, hlavná súčasť, rezerva výskytu – editor ukáže nové polia podľa tvaru definície (karty), nie podľa kódu
// ---------------------------------------------------------------------------------------------------------------

/**
 * Definícia má tvar „podláh“ (05): aspoň jedna dlaždica s kartami výrobkov. Editor podľa toho ukáže polia 05 aj tam, kde
 * ešte nie sú vyplnené (rezerva pri dlaždici z miestností, dĺžka kusu, „Riadok nesie dlaždicu“, „okrem“ …) – definície
 * bez kariet (01 – 04) ich nevidia, kým ich samy nemajú.
 */
export function maKarty(def: DefiniciaKonfiguratora): boolean {
  return vsetkyDlazdice(def).some(({ dlazdica }) => dlazdica.kartyVolieb !== undefined)
}

/** Cenové parametre dlaždice, z ktorých sa dajú robiť karty (karty volieb – „karty výrobkov podľa …“). */
export function parametreKariet(dl: Pick<Dlazdica, 'parametre'>): ParameterCeny[] {
  return dl.parametre.filter((p): p is ParameterCeny => p.typ === 'cena')
}

/**
 * „Ako sa ukážu výskyty“: zoznam (pole preč) alebo karty výrobkov podľa cenového parametra s nadpisom nad blokmi. Karty
 * potrebujú „Dá sa pridať viackrát“ – zapnutie ho doplní; návrh množstva karty nemajú (vypne sa).
 */
export function nastavKarty(dl: Dlazdica, karty: { parameter: Id; nadpis: string } | null): Dlazdica {
  if (karty === null) return bezPoli(dl, 'kartyVolieb')
  return {
    ...dl,
    kartyVolieb: { parameter: karty.parameter, nadpis: karty.nadpis },
    opakovanie: dl.opakovanie ?? { pridatText: `ďalšiu ${dl.nazov.toLowerCase()}` },
    navrhMnozstva: null,
  }
}

/** Názov karty z položky cenníka bez krátkej prípony za čiarkou („Podlaha vinylová SPC, klik sys.“ → „Podlaha vinylová SPC“). */
export function nazovKartyZPolozky(nazov: string): string {
  const n = nazov.trim()
  const bez = n.replace(/,\s*[^,]{1,15}$/, '').trim()
  return (bez || n).slice(0, 120)
}

/** Značka, na ktorú sa pýta pravidlo inej dlaždice („Ráta sa do Podložka pod podlahu“): značka a názov tej dlaždice. */
export type ZnackaPravidla = { znacka: string; dlazdica: string }

/** Značky voľby v podmienke výskytu nad parametrom `parameter` (aj pod „nie“, „všetky“, „niektorá“). */
function znackyVPodmienke(p: PodmienkaVyskytu | undefined, parameter: Id, out: Set<string>): void {
  if (!p) return
  if ('nie' in p) return znackyVPodmienke(p.nie, parameter, out)
  if ('vsetky' in p) return p.vsetky.forEach((x) => znackyVPodmienke(x, parameter, out))
  if ('niektora' in p) return p.niektora.forEach((x) => znackyVPodmienke(x, parameter, out))
  if ('znacka' in p && p.parameter === parameter) out.add(p.znacka)
}

/**
 * Značky volieb parametra `parameter` dlaždice `dl`, na ktoré sa pýtajú pravidlá definície (`kusyDlazdic.ak` dlaždíc,
 * ktoré rátajú plochu alebo kusy dlaždíc so značkou, ktorú `dl` má): podložka ráta iba podlahy so značkou `podlozka`.
 * Editor ich pri voľbe ukáže ako zaškrtnutie s ľudským menom („Ráta sa do Podložka pod podlahu“), ostatné značky ako
 * dnes. Poradie podľa definície, bez opakovania.
 */
export function znackyPravidiel(def: DefiniciaKonfiguratora, dl: Pick<Dlazdica, 'id' | 'znacky'>, parameter: Id): ZnackaPravidla[] {
  const out: ZnackaPravidla[] = []
  const vlastne = new Set(dl.znacky ?? [])
  for (const { dlazdica } of vsetkyDlazdice(def)) {
    if (dlazdica.id === dl.id) continue
    for (const s of dlazdica.sucasti) {
      if (s.mnozstvo.druh !== 'kusyDlazdic' || !vlastne.has(s.mnozstvo.znacka)) continue
      const z = new Set<string>()
      znackyVPodmienke(s.mnozstvo.ak, parameter, z)
      for (const znacka of z) if (!out.some((x) => x.znacka === znacka)) out.push({ znacka, dlazdica: dlazdica.nazov })
    }
  }
  return out
}

/** Značka voľby zapnutá / vypnutá (zaškrtnutie „Ráta sa do …“); poradie ostatných značiek ostáva. */
export function nastavZnacku(znacky: readonly string[], znacka: string, ano: boolean): string[] {
  const bez = znacky.filter((z) => z !== znacka)
  return ano ? [...bez, znacka] : bez
}

/**
 * Vstup „+ Podlaha z cenníka“: položka cenníka, názov karty, krátky názov (agent, popis) a značky (podložka); `balenie`
 * = m² v balení (k17 U2 – null = bez balenia, chýba = bez zmeny).
 */
export type NovaKarta = { katalog: Uuid; nazov: string; kratko: string | null; znacky: readonly string[]; balenie?: Cislo | null }

/** Dlaždica s kartami a jej parameter kariet (cenový); inak null. */
export function dlazdicaKariet(def: DefiniciaKonfiguratora, id?: Id): { dlazdica: Dlazdica; parameter: ParameterCeny } | null {
  for (const { dlazdica } of vsetkyDlazdice(def)) {
    if (id !== undefined && dlazdica.id !== id) continue
    const k = dlazdica.kartyVolieb
    const p = k ? dlazdica.parametre.find((x): x is ParameterCeny => x.id === k.parameter && x.typ === 'cena') : undefined
    if (p) return { dlazdica, parameter: p }
  }
  return null
}

/**
 * „+ Podlaha z cenníka“ (§6.1, §10.1 bod 3): nová karta = nová voľba parametra kariet s položkou cenníka, názvom,
 * krátkym názvom a značkami (podložka). `upravit` = id existujúcej karty, ktorá sa nahradí (úprava karty v Správe).
 * Vráti definíciu a id karty, alebo ľudskú vetu, prečo to nejde.
 */
export function ulozKartu(def: DefiniciaKonfiguratora, dlazdica: Id, k: NovaKarta, upravit: Id | null = null): { definicia: DefiniciaKonfiguratora; volba: Id } | { chyba: string } {
  const m = dlazdicaKariet(def, dlazdica)
  if (!m) return { chyba: 'Dlaždica s kartami už v konfigurátore nie je – načítajte stránku znova.' }
  const { dlazdica: dl, parameter: p } = m
  const nazov = k.nazov.trim()
  if (!nazov) return { chyba: 'Doplňte názov karty – rozpočtár ho uvidí na karte.' }
  const ina = p.volby.find((v) => v.id !== upravit && v.nazov.trim().toLowerCase() === nazov.toLowerCase())
  if (ina) return { chyba: `Karta „${ina.nazov}“ už v konfigurátore je – zvoľte iný názov.` }
  const ta = p.volby.find((v) => v.katalog === k.katalog && v.id !== upravit)
  if (ta) return { chyba: `Položku cenníka už ponúka karta „${ta.nazov}“ – vyberte inú položku alebo upravte tú kartu.` }
  const kratko = k.kratko?.trim() ? k.kratko.trim().slice(0, 60) : null
  const povodna = upravit === null ? undefined : p.volby.find((v) => v.id === upravit)
  if (upravit !== null && !povodna) return { chyba: 'Táto karta už v konfigurátore nie je – načítajte stránku znova.' }
  const zaklad: VolbaCeny = povodna
    ? { ...povodna, nazov: nazov.slice(0, 120), kratko, katalog: k.katalog, znacky: [...k.znacky] }
    : { id: idZNazvu(nazov, p.volby.map((v) => v.id), 'v'), nazov: nazov.slice(0, 120), kratko, nazovVRiadku: null, neutralna: false, znacky: [...k.znacky], katalog: k.katalog, rozmer: null }
  // m² v balení (k17 U2): null = preč, chýba = ako bolo
  const volba: VolbaCeny = k.balenie === undefined ? zaklad : k.balenie === null ? bezPoli(zaklad, 'balenie') : { ...zaklad, balenie: k.balenie }
  const volby = povodna ? p.volby.map((v) => (v.id === volba.id ? volba : v)) : [...p.volby, volba]
  return { definicia: nahradDlazdicu(def, nahradParameter(dl, { ...p, volby })), volba: volba.id }
}

/**
 * Odstráni kartu (voľbu parametra kariet): predvolená voľba prejde na prvú zvyšnú, mapovanie prepojenia na ňu zmizne
 * (voľba tam sa potom riadi „iné“). Ostatné odkazy (rýchly štart s touto voľbou) overenie opíše vetou.
 */
export function odstranKartu(def: DefiniciaKonfiguratora, dlazdica: Id, volba: Id): DefiniciaKonfiguratora {
  const m = dlazdicaKariet(def, dlazdica)
  if (!m) return def
  const { dlazdica: dl, parameter: p } = m
  const volby = p.volby.filter((v) => v.id !== volba)
  const predvolena = p.predvolena === volba ? (volby[0]?.id ?? null) : p.predvolena
  let upravena = nahradParameter(dl, { ...p, volby, predvolena })
  const pr = upravena.prepojenie
  if (pr && pr.parameter === p.id) {
    const mapa = Object.fromEntries(Object.entries(pr.volby).filter(([, tu]) => tu !== volba))
    upravena = { ...upravena, prepojenie: { ...pr, volby: mapa, inak: pr.inak === volba ? null : pr.inak } }
  }
  return nahradDlazdicu(def, upravena)
}

/**
 * „Riadok nesie dlaždicu“ (`Sucast.hlavna`): najviac jedna súčasť – zapnutie pri jednej ju zruší pri ostatných; null =
 * žiadna (✕ v rozpočte potom iba vypne riadok).
 */
export function nastavHlavnu(dl: Dlazdica, sucast: Id | null): Dlazdica {
  return { ...dl, sucasti: dl.sucasti.map((s) => (s.id === sucast ? { ...s, hlavna: true as const } : bezPoli(s, 'hlavna'))) }
}

/** Rezerva → „Dá sa zadať vlastná (%)“: zapnuté s textom čipu („vlastná“), vypnuté = pole preč. */
export function nastavVlastnuRezervu(p: ParameterRezervy, text: string | null): ParameterRezervy {
  return text === null ? bezPoli(p, 'vlastna') : { ...p, vlastna: { text: text.slice(0, 40) } }
}

/**
 * Rezerva na prerez pri dlaždici z miestností (05): 5 % (predvolená, rovné kladenie) a 10 %, s vlastným percentom –
 * rovnako ako zo seedu; Admin ju potom upraví v zozname.
 */
export function novaRezervaNaPrerez(dl: Pick<Dlazdica, 'parametre'>): ParameterRezervy {
  const v = (percento: string, nazov: string, neutralna = false): VolbaPriplatku => ({ ...zakladVolby(`r${percento}`, nazov), kratko: `${percento} %`, neutralna, percento })
  return {
    id: idZNazvu('Rezerva na prerez', dl.parametre.map((p) => p.id), 'p'),
    nazov: 'Rezerva na prerez',
    podmienka: null,
    typ: 'rezerva',
    volby: [v('5', '5 % · rovné kladenie', true), v('10', '10 % · šikmo alebo členité miestnosti')],
    predvolena: 'r5',
    vlastna: { text: 'vlastná' },
  }
}

/**
 * Frázy alebo slová pre agenta z textu (oddelené čiarkou alebo novým riadkom) – normalizované, bez opakovania, najviac
 * `pocet` (predvolene 10; frázy dlaždice 20 – k17).
 */
export function frazyZTextu(text: string, max = 120, pocet = 10): string[] {
  const out: string[] = []
  for (const x of text.split(/[,\n]/)) {
    const f = norm(x).replace(/\s+/g, ' ').trim().slice(0, max)
    if (f && !out.includes(f)) out.push(f)
  }
  return out.slice(0, pocet)
}

/** Pole frázy (prázdny zoznam = pole preč). */
export function sFrazami<T extends object, K extends string>(o: T, kluc: K, frazy: readonly string[]): T {
  const kopia = { ...o } as Record<string, unknown>
  if (frazy.length > 0) kopia[kluc] = [...frazy]
  else delete kopia[kluc]
  return kopia as T
}

/**
 * Premenovanie sekcie ponuky v definícii (kolo k23 b-A2, rozhodnutie R8): krok, dlaždica aj súčasť, ktorá posiela
 * riadky do sekcie `stara` (bez ohľadu na veľkosť písmen a okrajové medzery – ako šablóna sekcií), ich pošle do `nova`.
 * Vráti novú definíciu a názvy krokov, v ktorých sa niečo premenovalo (prázdne = definícia sekciu nenesie, tá istá
 * definícia). Slová väzby na zákazku (`kZakazke.obsah.sekcia` – začiatky slov sekcií iného konfigurátora) sa nemenia.
 */
export function premenujSekciu(def: DefiniciaKonfiguratora, stara: string, nova: string): { definicia: DefiniciaKonfiguratora; kroky: string[] } {
  const kluc = klucSekcie(stara)
  const kroky: string[] = []
  const sekcia = <T extends string | null>(x: T): T => (x !== null && klucSekcie(x) === kluc ? (nova as T) : x)
  const dlazdica = (dl: Dlazdica): Dlazdica => {
    const sucasti = dl.sucasti.map((s) => (s.sekcia !== null && sekcia(s.sekcia) !== s.sekcia ? { ...s, sekcia: nova } : s))
    const zmenena = sekcia(dl.sekcia) !== dl.sekcia || sucasti.some((s, i) => s !== dl.sucasti[i])
    return zmenena ? { ...dl, sekcia: sekcia(dl.sekcia), sucasti } : dl
  }
  const noveKroky = def.kroky.map((k) => {
    const dlazdice = k.dlazdice.map(dlazdica)
    const detaily = k.detaily ? { ...k.detaily, dlazdice: k.detaily.dlazdice.map(dlazdica) } : null
    const zmeneny = sekcia(k.sekcia) !== k.sekcia || dlazdice.some((x, i) => x !== k.dlazdice[i]) || (detaily?.dlazdice.some((x, i) => x !== k.detaily?.dlazdice[i]) ?? false)
    if (!zmeneny) return k
    kroky.push(k.nazov)
    return { ...k, sekcia: sekcia(k.sekcia), dlazdice, detaily }
  })
  return kroky.length === 0 ? { definicia: def, kroky } : { definicia: { ...def, kroky: noveKroky }, kroky }
}
