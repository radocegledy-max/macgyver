/**
 * Ľudské hlášky overenia definície (docs/KONFIGURATOR-DYNAMICKY.md §7.2): `overDefiniciu` hlási cestu
 * („kroky.0.odporucania.1“) a id v úvodzovkách – editor v Správe ukazuje miesto názvami („Búranie › odporúčanie 2“)
 * a namiesto id názov kroku, dlaždice, parametra alebo voľby (aj z pôvodnej, uloženej definície, keď vec v novej už
 * nie je). Žiadne identifikátory na obrazovke.
 */
import type { DefiniciaKonfiguratora, Dlazdica } from '@/lib/kalkulacia/konfigurator/typy'
import { overDefiniciu, type ChybaDefinicie } from '@/lib/konfigurator/dynamicky/definicia'
import { MODULY } from '@/lib/moduly'
import { vsetkyDlazdice } from './upravy'
import { definicieZdrojov, type ZdrojDefinicieSpravy } from './zdroje'

/** Časť panela dlaždice, ku ktorej chyba patrí (editor na ňu prepne). */
export type CastDlazdice = 'zaklad' | 'nazov' | 'parametre' | 'sucasti' | 'odpocty' | 'navrhy'

export type ChybaEditora = {
  /** „Podlahy › Dlažba › parametre“ – miesto názvami; prázdne = celá definícia */
  miesto: string
  sprava: string
  /** kam patrí (editor podľa toho zvýrazní dlaždicu, krok alebo rýchly štart) */
  krok: string | null
  dlazdica: string | null
  cast: CastDlazdice | null
  rychlyStart: string | null
}

const CASTI: Record<string, { cast: CastDlazdice; text: string }> = {
  parametre: { cast: 'parametre', text: 'parametre' },
  sucasti: { cast: 'sucasti', text: 'súčasti' },
  odpocty: { cast: 'odpocty', text: 'odpočty' },
  nazovRiadku: { cast: 'nazov', text: 'názov riadku' },
  mnozstvo: { cast: 'zaklad', text: 'množstvo' },
  cena: { cast: 'zaklad', text: 'cena' },
  novyVyskyt: { cast: 'parametre', text: 'ďalší výskyt' },
  // veci (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §2.4)
  bezHlavnehoRiadku: { cast: 'zaklad', text: 'bez hlavného riadku' },
  znacky: { cast: 'zaklad', text: 'značky dlaždice' },
  skupinaMiestnosti: { cast: 'zaklad', text: 'skupina miestností' },
  navrhMnozstva: { cast: 'zaklad', text: 'návrh množstva' },
  opakovanie: { cast: 'zaklad', text: 'viac výskytov' },
  id: { cast: 'zaklad', text: 'názov' },
  // elektroinštalácia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.5) – zvyčajné počty sa upravujú v kroku s mriežkou
  zvycajne: { cast: 'zaklad', text: 'zvyčajné počty' },
  tvary: { cast: 'zaklad', text: 'ako sa to volá' },
  // podlaha (docs/KONFIGURATOR-PODLAHA.md §2.5) – karty v Základe, návrhy, prepojenie a vety v záložke Návrhy
  kartyVolieb: { cast: 'zaklad', text: 'ako sa ukážu výskyty' },
  navrhyMiestnosti: { cast: 'navrhy', text: 'návrhy „Naraz:“' },
  prepojenie: { cast: 'navrhy', text: 'návrh z iného konfigurátora' },
  poznamky: { cast: 'navrhy', text: 'vety v bloku' },
  // kolo k17 (docs/KOLO-K17.md U11, U18)
  kZakazke: { cast: 'zaklad', text: 'kedy sa hodí k zákazke' },
  frazy: { cast: 'zaklad', text: 'ďalšie mená pre agenta' },
}

/** Vety overenia pri veciach, ktoré editor povie konkrétnejšie (kde to Admin opraví). */
const VETY_VECI: readonly [RegExp, string][] = [
  [/^Miesto prvého kusu „([^“]+)“ je v definícii dvakrát\.$/, 'V „Kam ide prvý kus“ je „$1“ dvakrát – jedno odoberte.'],
  [/^Kusy po miestnostiach nemajú odpočty\.$/, 'Kusy po miestnostiach nemajú odpočty – odoberte ich v záložke Odpočty alebo zmeňte zdroj množstva.'],
  [/^Kusy po miestnostiach nemajú skupinu miestností\.$/, 'Kusy po miestnostiach nemajú skupinu miestností – vymažte ju v Základe.'],
  [/^Dlaždica bez hlavného riadku potrebuje aspoň jednu súčasť\.$/, 'Dlaždica bez hlavného riadku potrebuje aspoň jeden riadok v „Z čoho sa skladá“ – pridajte ho, alebo hlavný riadok zapnite.'],
  [/^Odporúčanie musí pridávať tú istú dlaždicu, ktorú odporúča\.$/, '„Čo pridá“ musí pridávať tú istú dlaždicu, ktorú odporúčanie ponúka.'],
  // elektroinštalácia (§2.5)
  [/^Typ miestnosti „([^“]+)“ je v definícii dvakrát\.$/, 'Typ miestnosti „$1“ je v zvyčajných počtoch dvakrát – jeden riadok odoberte.'],
  [/^Značku riadku „([^“]+)“ nemá žiadna súčasť – nie je čo rátať\.$/, 'Značku riadku „$1“ nemá žiadna súčasť – pridajte ju pri súčasti v „Značky riadku“ (napríklad krabici), inak nie je čo rátať.'],
  [/^Značky riadku patria iba do materiálu k práci\.$/, 'Značku riadku tu nič neráta – ráta ju pravidlo „Rátať riadky, ktoré vzniknú“ alebo súhrn riadkov pod krokom. Pridajte ho, alebo značku odoberte.'],
  // podlaha (docs/KONFIGURATOR-PODLAHA.md §2.5) – kde to Admin opraví
  [/^Karty volieb potrebujú cenový parameter dlaždice „([^“]+)“ – „([^“]+)“ ním nie je\.$/, 'Karty výrobkov sa robia z parametra s cenou – „$2“ ním nie je. Vyberte iný v Základe › Ako sa ukážu výskyty.'],
  [/^Dlaždica „([^“]+)“ s kartami volieb musí mať „\+ Pridať ďalšie …“\.$/, 'Karty výrobkov potrebujú „Dá sa pridať viackrát“ (Základ › Viac výskytov) – každá karta je ďalšia podlaha.'],
  [/^Dlaždica „([^“]+)“ s kartami volieb nemá návrh množstva\.$/, 'Karty výrobkov nemajú návrh množstva – vypnite ho v Základe.'],
  [/^Rezerva patrí iba do materiálu k práci alebo k dlaždici z miestností\.$/, 'Rezerva na prerez patrí iba k dlaždici s množstvom z miestností (alebo k materiálu k práci) – zmeňte zdroj množstva, alebo rezervu odoberte.'],
  [/^Dlaždica smie mať najviac jednu rezervu\.$/, 'Dlaždica smie mať iba jednu rezervu – druhú odoberte.'],
  [/^Hlavná súčasť patrí iba k dlaždici bez hlavného riadku \(„([^“]+)“\)\.$/, '„Riadok nesie dlaždicu“ patrí iba k dlaždici bez hlavného riadku – zapnite „Bez hlavného riadku“ v Základe, alebo zaškrtnutie zrušte.'],
  [/^Dlaždica „([^“]+)“ smie mať najviac jednu hlavnú súčasť\.$/, '„Riadok nesie dlaždicu“ smie mať iba jeden riadok – pri ostatných ho zrušte.'],
  [/^Dlaždica „([^“]+)“ so značkou „([^“]+)“ sa neráta na kusy – počet kusov z nej nevznikne\.$/, 'Dlaždica „$1“ sa ráta z plochy miestností – doplňte „Jedno vystačí na“ (napríklad 15 m² v balení), inak z nej počet nevznikne.'],
  [/^„O koľko menej“ patrí iba k počtu miestností\.$/, '„O koľko menej“ patrí iba k počtu miestností – pri obvode ho vymažte.'],
  [/^Prepojenie musí odkazovať na iný konfigurátor\.$/, 'Návrh z iného konfigurátora musí brať iný konfigurátor než tento.'],
  // kolo k17 – kde to Admin opraví
  [/^Dlaždica „([^“]+)“ z plôch práce potrebuje karty volieb\.$/, 'Výrobok na plochy práce potrebuje karty výrobkov – zapnite ich v Základe › Viac výskytov › Ako sa ukážu výskyty.'],
  [/^Plochy práce nemajú návrh množstva\.$/, 'Výrobok na plochy práce nemá návrh množstva – vypnite ho v Základe.'],
  [/^Prepojenie dlaždice z plôch práce musí ísť na tú istú prácu, z ktorej sa berú plochy\.$/, 'Návrh z iného konfigurátora musí ísť na tú istú prácu, z ktorej plôch sa výrobok ráta – vyberte ju v záložke Návrhy.'],
  [/^Cena celého kusu pri čipe potrebuje „pri čipoch ukázať cenu“\.$/, '„Pri čipe ukázať cenu celého výrobku“ potrebuje aj „Pri voľbách ukázať cenu“.'],
  [/^Štart „Podľa zákazky“ potrebuje aspoň jednu dlaždicu s väzbou na zákazku\.$/, 'Štart „Podľa zákazky“ potrebuje aspoň jednu dlaždicu, ktorá sa hodí k zákazke (Základ › Kedy sa hodí k zákazke).'],
]

/**
 * Mapa id → názov z oboch definícií (nová má prednosť) – dlaždice, kroky, rýchle štarty, parametre, voľby, súčasti;
 * za nimi kódy konfigurátorov („stavba-praca“ → „Stavba – práca“) a veci zdrojových definícií (práce materiálu).
 */
function nazvy(defs: readonly (DefiniciaKonfiguratora | null | undefined)[], dlazdicaVCeste: Dlazdica | null, zdroje: readonly DefiniciaKonfiguratora[] = []): Map<string, string> {
  const m = new Map<string, string>()
  const daj = (id: string, nazov: string) => {
    if (!m.has(id)) m.set(id, nazov)
  }
  // najprv dlaždica z cesty (parametre a voľby majú id iba v rámci dlaždice)
  if (dlazdicaVCeste) {
    for (const p of dlazdicaVCeste.parametre) {
      daj(p.id, p.nazov)
      if ('volby' in p) for (const v of p.volby) daj(v.id, v.nazov)
    }
    for (const s of dlazdicaVCeste.sucasti) daj(s.id, s.nazov)
  }
  for (const def of defs) {
    if (!def) continue
    for (const k of def.kroky) daj(k.id, k.nazov)
    for (const { dlazdica } of vsetkyDlazdice(def)) daj(dlazdica.id, dlazdica.nazov)
    for (const r of def.rychleStarty) daj(r.id, r.nazov)
  }
  for (const def of defs) {
    if (!def) continue
    for (const { dlazdica } of vsetkyDlazdice(def)) {
      for (const p of dlazdica.parametre) {
        daj(p.id, p.nazov)
        if ('volby' in p) for (const v of p.volby) daj(v.id, v.nazov)
      }
      for (const s of dlazdica.sucasti) daj(s.id, s.nazov)
    }
  }
  for (const x of MODULY) daj(x.kod, x.nazov)
  for (const def of zdroje) {
    for (const { dlazdica } of vsetkyDlazdice(def)) {
      daj(dlazdica.id, dlazdica.nazov)
      for (const p of dlazdica.parametre) {
        daj(p.id, p.nazov)
        if ('volby' in p) for (const v of p.volby) daj(v.id, v.nazov)
      }
      for (const s of dlazdica.sucasti) daj(s.id, s.nazov)
    }
  }
  return m
}

/** Hláška bez id: „…na neznámu dlaždicu „kontajner“.“ → „…na dlaždicu „Kontajner na odpad“, ktorá už nie je.“ */
function bezId(sprava: string, mena: ReadonlyMap<string, string>): string {
  let text = sprava.replace(/„([^“]+)“/g, (cele, id: string) => {
    const nazov = mena.get(id)
    return nazov === undefined ? cele : `„${nazov}“`
  })
  // „neznámu dlaždicu „X““ znamená, že dlaždicu niekto odstránil – povedať to tak
  text = text.replace(/na neznám(u|y) (dlaždicu|krok|parameter|člen)( s voľbami)? („[^“]+“)\./, (_c, _k, co: string, _s, nazov: string) => {
    const druh = co === 'dlaždicu' ? 'dlaždicu' : co
    const ktora = co === 'dlaždicu' ? 'ktorá' : 'ktorý'
    return `na ${druh} ${nazov}, ${ktora} v konfigurátore už nie je.`
  })
  return text
}

/** Číselné polia, ktoré musia byť viac ako 0 (kolo k24 b-C2) – ľudský názov poľa v pätke editora. */
const KLADNE_POLIA: Record<string, string> = { krat: 'počet na kus', balenie: 'v balení', spotreba: 'spotreba', delitel: 'jeden kus na' }

/** Hodnota v definícii na ceste overenia („kroky.0.dlazdice.1.sucasti.0.mnozstvo.krat“); neznáma = undefined. */
function hodnotaNaCeste(def: unknown, casti: readonly string[]): unknown {
  let x: unknown = def
  for (const c of casti) {
    if (x === null || typeof x !== 'object') return undefined
    x = (x as Record<string, unknown>)[c]
  }
  return x
}

/**
 * Nula v čísle, ktoré musí byť viac ako 0 (kolo k24 b-C2): pole (počet na kus, v balení, spotreba, jeden kus na) a miesto
 * ľudsky – pri karte výrobku „karta Dlažba 30 × 60“, pri voľbe „parameter Typ › voľba Laminát“, pri súčasti jej názov.
 * Iné chyby = null.
 */
function nulaVCisle(c: ChybaDefinicie, def: DefiniciaKonfiguratora, dl: Dlazdica | null, zvysok: readonly string[]): { miesto: string | null; sprava: string } | null {
  const pole = KLADNE_POLIA[zvysok[zvysok.length - 1] ?? '']
  if (!pole || !dl) return null
  const hodnota = hodnotaNaCeste(def, c.cesta.split('.'))
  if (typeof hodnota !== 'string' || !/^0(?:\.0+)?$/.test(hodnota)) return null
  const sprava = `${pole} 0 – musí byť viac ako 0.`
  if (zvysok[0] === 'parametre' && zvysok[2] === 'volby') {
    const p = dl.parametre[Number(zvysok[1])]
    const v = p && 'volby' in p ? (p.volby as readonly { nazov: string }[])[Number(zvysok[3])] : undefined
    if (p && v) return { miesto: dl.kartyVolieb?.parameter === p.id ? `karta ${v.nazov}` : `parameter ${p.nazov} › voľba ${v.nazov}`, sprava }
  }
  return { miesto: null, sprava }
}

/** Časti skupiny materiálu majú v editore iné názvy (záložky „Varianty a rezerva“, „Riadky materiálu“). */
const CASTI_SKUPINY: Record<string, string> = { parametre: 'varianty a rezerva', sucasti: 'riadky materiálu', mnozstvo: 'práca' }

/**
 * Ľudský popis jednej chyby `overDefiniciu` nad definíciou `def` (`povodna` = uložená – názvy odstránených vecí,
 * `zdroje` = definície zdrojov materiálu – názvy prác, ich volieb a súčastí).
 */
export function chybaEditora(c: ChybaDefinicie, def: DefiniciaKonfiguratora, povodna?: DefiniciaKonfiguratora | null, zdroje: readonly DefiniciaKonfiguratora[] = []): ChybaEditora {
  const casti = c.cesta.split('.')
  const out: ChybaEditora = { miesto: '', sprava: c.sprava, krok: null, dlazdica: null, cast: null, rychlyStart: null }
  const miesto: string[] = []
  let dl: Dlazdica | null = null
  let nula: ReturnType<typeof nulaVCisle> = null
  if (casti[0] === 'kroky' && casti[1] !== undefined) {
    const krok = def.kroky[Number(casti[1])]
    if (krok) {
      out.krok = krok.id
      miesto.push(krok.nazov)
      const zoznam = casti[2] === 'detaily' && casti[3] === 'dlazdice' ? krok.detaily?.dlazdice : casti[2] === 'dlazdice' ? krok.dlazdice : undefined
      const iDl = casti[2] === 'detaily' ? casti[4] : casti[3]
      if (zoznam && iDl !== undefined) {
        dl = zoznam[Number(iDl)] ?? null
        if (dl) {
          out.dlazdica = dl.id
          miesto.push(dl.nazov)
          const zvysok = casti.slice(casti[2] === 'detaily' ? 5 : 4)
          const cast = zvysok[0] ? CASTI[zvysok[0]] : undefined
          nula = nulaVCisle(c, def, dl, zvysok)
          if (cast) {
            out.cast = cast.cast
            const p = zvysok[0] === 'parametre' && zvysok[1] !== undefined ? dl.parametre[Number(zvysok[1])] : undefined
            const s = zvysok[0] === 'sucasti' && zvysok[1] !== undefined ? dl.sucasti[Number(zvysok[1])] : undefined
            const skupina = dl.mnozstvo.druh === 'zPrace'
            if (nula?.miesto) miesto.push(nula.miesto)
            else miesto.push(p ? `${skupina ? (p.typ === 'rezerva' ? 'rezerva' : 'variant') : 'parameter'} ${p.nazov}` : s ? `${skupina ? 'riadok' : 'súčasť'} ${s.nazov}` : skupina ? (CASTI_SKUPINY[zvysok[0]!] ?? cast.text) : cast.text)
          } else if (zvysok.length === 0 || zvysok[0] === 'nazov' || zvysok[0] === 'mj' || zvysok[0] === 'ikona') {
            out.cast = 'zaklad'
          }
        }
      } else if (casti[2] === 'odporucania' && casti[3] !== undefined) {
        miesto.push(`odporúčanie ${Number(casti[3]) + 1}`)
        if (casti[4] === 'zKonfiguratora') miesto.push('iba keď v inom konfigurátore')
        else if (casti[4] === 'vyskyt') miesto.push('čo pridá')
        else if (casti[4] === 'aj') miesto.push('pridá aj')
      } else if (casti[2] === 'detaily') {
        miesto.push('detaily kroku')
      } else if (casti[2] === 'zobrazenie') {
        miesto.push('ako sa ukážu veci')
      } else if (casti[2] === 'suhrnRiadkov') {
        miesto.push('súhrn riadkov pod krokom')
      }
    } else {
      miesto.push('kroky')
    }
  } else if (casti[0] === 'rychleStarty' && casti[1] !== undefined) {
    const r = def.rychleStarty[Number(casti[1])]
    out.rychlyStart = r?.id ?? null
    miesto.push(r ? `rýchly štart ${r.nazov}` : 'rýchle štarty')
  } else if (casti[0] === 'texty') {
    miesto.push('texty v názvoch')
  } else if (casti[0] === 'zlucitRiadky') {
    miesto.push('rovnaké položky v jednom riadku')
  } else if (casti[0] === 'sucetMnozstva') {
    miesto.push('súčty v jednotkách')
  } else if (casti[0] === 'zhodyPoctov') {
    const z = casti[1] !== undefined ? def.zhodyPoctov?.[Number(casti[1])] : undefined
    miesto.push(z ? `porovnanie ${z.nazov}` : 'porovnanie počtov')
  }
  out.miesto = miesto.join(' › ')
  if (nula) return { ...out, sprava: nula.sprava }
  const veta = VETY_VECI.find(([re]) => re.test(c.sprava))
  out.sprava = bezId(veta ? c.sprava.replace(veta[0], veta[1]) : c.sprava, nazvy([def, povodna], dl, zdroje))
  return out
}

/** Hláška strážcu o voľbe, ktorú parameter nemá („Parameter „Farba“ nemá voľbu „far“.“ – v úvodzovkách id voľby). */
const NEMA_VOLBU = /^Parameter „([^“]+)“ nemá voľbu „([^“]+)“\.$/

/** „A“, „A a B“, „A, B a C“. */
const zoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} a ${x[x.length - 1]}`)

/**
 * Kde sa odobratá voľba ešte používa – slovami ako pri odstránení dlaždice (`odkazyNa`): „rýchly štart Kompletná
 * rekonštrukcia bytu“, „ďalší výskyt dlaždice Maľba“, „odporúčanie v kroku Maľovanie“, „cena súčasti Penetrácia
 * v dlaždici Maľba“. Žiadne šípky cesty.
 */
export function miestoPouzitia(cesta: string, def: DefiniciaKonfiguratora): string {
  const c = cesta.split('.')
  if (c[0] === 'rychleStarty') {
    const r = def.rychleStarty[Number(c[1])]
    return r ? `rýchly štart ${r.nazov}` : 'rýchly štart'
  }
  const krok = c[0] === 'kroky' ? def.kroky[Number(c[1])] : undefined
  if (!krok) return 'iné miesto tohto konfigurátora'
  if (c[2] === 'odporucania') return `odporúčanie v kroku ${krok.nazov}`
  const detaily = c[2] === 'detaily' && c[3] === 'dlazdice'
  const dl = detaily ? krok.detaily?.dlazdice[Number(c[4])] : c[2] === 'dlazdice' ? krok.dlazdice[Number(c[3])] : undefined
  if (!dl) return c[2] === 'detaily' ? `podmienka detailov v kroku ${krok.nazov}` : `krok ${krok.nazov}`
  const z = c.slice(detaily ? 5 : 4)
  const p = z[0] === 'parametre' ? dl.parametre[Number(z[1])] : undefined
  const s = z[0] === 'sucasti' ? dl.sucasti[Number(z[1])] : undefined
  if (z[0] === 'novyVyskyt') return `ďalší výskyt dlaždice ${dl.nazov}`
  if (p) return `podmienka parametra ${p.nazov} v dlaždici ${dl.nazov}`
  if (s) return `${z[2] === 'cena' ? 'cena' : z[2] === 'nazovRiadku' ? 'názov riadku' : 'podmienka'} súčasti ${s.nazov} v dlaždici ${dl.nazov}`
  if (z[0] === 'cena') return `cena dlaždice ${dl.nazov}`
  if (z[0] === 'nazovRiadku') return `názov riadku dlaždice ${dl.nazov}`
  if (z[0] === 'odpocty') return `odpočet v dlaždici ${dl.nazov}`
  if (z[0] === 'mnozstvo') return `množstvo dlaždice ${dl.nazov}`
  return `dlaždica ${dl.nazov}`
}

/**
 * Voľba odobratá v editore, ktorú niečo ešte používa (kolo k21 B7): namiesto hlášky strážcu pri každom použití jedna
 * veta ako pri dlaždici – „Voľbu „Farebná“ ešte používa rýchly štart Kompletná rekonštrukcia bytu a ďalší výskyt
 * dlaždice Maľba – najprv ju odtiaľ odoberte.“ Odobratá = id je voľbou v pôvodnej (uloženej) definícii.
 */
function zlucOdobrateVolby(chyby: readonly ChybaDefinicie[], def: DefiniciaKonfiguratora, povodna: DefiniciaKonfiguratora | null | undefined): { zvysok: ChybaDefinicie[]; vety: ChybaEditora[] } {
  const volbyPovodnej = new Map<string, string>()
  for (const { dlazdica } of povodna ? vsetkyDlazdice(povodna) : []) for (const p of dlazdica.parametre) if ('volby' in p) for (const v of p.volby) volbyPovodnej.set(`${p.nazov}\n${v.id}`, v.nazov)
  const skupiny = new Map<string, { nazov: string; miesta: string[]; prva: ChybaDefinicie }>()
  const zvysok: ChybaDefinicie[] = []
  for (const c of chyby) {
    const m = NEMA_VOLBU.exec(c.sprava)
    const nazov = m ? volbyPovodnej.get(`${m[1]}\n${m[2]}`) : undefined
    if (!m || nazov === undefined) {
      zvysok.push(c)
      continue
    }
    const kluc = `${m[1]}\n${m[2]}`
    const s = skupiny.get(kluc) ?? { nazov, miesta: [], prva: c }
    const miesto = miestoPouzitia(c.cesta, def)
    if (!s.miesta.includes(miesto)) s.miesta.push(miesto)
    skupiny.set(kluc, s)
  }
  // rýchle štarty prvé (najčastejšie miesto), potom miesta v definícii v poradí
  const poradie = (x: string) => (x.startsWith('rýchly štart') ? 0 : 1)
  const vety = [...skupiny.values()].map((s) => ({
    ...chybaEditora(s.prva, def, povodna),
    miesto: '',
    sprava: `Voľbu „${s.nazov}“ ešte používa ${zoznam([...s.miesta].sort((a, b) => poradie(a) - poradie(b)))} – najprv ju odtiaľ odoberte.`,
  }))
  return { zvysok, vety }
}

/** Chyba pri poli Sekcia v rozpočte nového kroku, kým ju Admin nevyberie (kolo k22 C5). */
export const CHYBA_SEKCIE_KROKU = 'Vyberte sekciu, do ktorej pôjdu riadky dlaždíc kroku – bez nej sa krok neuloží.'
/** Chyba pri poli Odpočítať plochu dlaždice nového odpočtu, kým ju Admin nevyberie (kolo k22 C5). */
export const CHYBA_DLAZDICE_ODPOCTU = 'Vyberte dlaždicu, ktorej plochu odpočet odpočíta.'
/** Chyba pri názve nového rýchleho štartu, kým ho Admin nenapíše (kolo k23 b-C4 – bez predvoleného textu). */
export const CHYBA_NAZVU_STARTU = 'Napíšte názov – rozpočtár ho uvidí na karte štartu v zákazke.'
/** Chyba pri ikone nového rýchleho štartu, kým ju Admin nevyberie (kolo k23 b-C4 – bez predvoľby). */
export const CHYBA_IKONY_STARTU = 'Vyberte ikonu karty štartu.'
/** Chyba pri názve nového kroku, kým ho Admin nenapíše (kolo k24 b-C1 – bez predvoleného „Nový krok“). */
export const CHYBA_NAZVU_KROKU = 'Napíšte názov kroku – rozpočtár ho uvidí v páse krokov a otázka sa z neho zloží.'
/** Chyba pri otázke kroku, ktorú Admin vymazal (kolo k24 b-C1). */
export const CHYBA_OTAZKY_KROKU = 'Napíšte otázku – je to nadpis kroku v zákazke.'
/** Chyba pri názve novej dlaždice, kým ho Admin nenapíše (kolo k24 b-C1 – bez predvolenej „Nová práca“). */
export const CHYBA_NAZVU_DLAZDICE = 'Napíšte názov dlaždice – rozpočtár ho uvidí na karte v zákazke.'
/** Chyba pri názve riadku (súčasti), ktorý Admin vymazal (kolo k24 b-A2, b-C1 – bez predvoleného „Riadok“). */
export const CHYBA_NAZVU_RIADKU = 'Napíšte názov riadku – rozpočtár ho uvidí pri prepínači v zákazke.'
/** „+ Pridať riadok“ bez napísaného názvu (kolo k24 b-A2) – nepridá nič. */
export const CHYBA_NOVEHO_RIADKU = 'Napíšte názov – bez neho sa riadok nepridá.'
/** Návrh z iného konfigurátora bez vybraného konfigurátora (kolo k24 b-A1 – bez predvoľby). */
export const CHYBA_KONFIGURATORA_NAVRHU = 'Vyberte konfigurátor, podľa ktorého sa má navrhovať.'
/** Návrh z iného konfigurátora bez vybranej veci (práce) tam (kolo k24 b-A1). */
export const chybaVeciNavrhu = (vec: boolean) => (vec ? 'Vyberte vec v tom konfigurátore, podľa ktorej sa má navrhovať.' : 'Vyberte prácu v tom konfigurátore, podľa ktorej sa má navrhovať.')
/** Návrh z iného konfigurátora s vymazanou vetou pásu (kolo k24 b-A1). */
export const CHYBA_VETY_NAVRHU = 'Napíšte vetu pásu návrhu – rozpočtár ju uvidí v zákazke.'
/** Miesto prvého kusu „Miestnosť so značkou“ bez značky (kolo k24 b-B2 – bez predvoľby). */
export const CHYBA_ZNACKY_MIESTA = 'Vyberte značku miestnosti, kam ide prvý kus – bez nej sa dlaždica neuloží.'
/** Nová veličina bez výberu (kolo k24 b-C5 – bez predvoľby). */
export const CHYBA_VELICINY = 'Vyberte, čo sa v miestnostiach počíta – bez toho sa dlaždica neuloží.'

/**
 * Povinné voľby, ktoré editor nechá prázdne (kolo k22 C5 – nič predoznačené): sekcia nového kroku a dlaždica nového
 * odpočtu; od kola k23 (b-C4) aj názov a ikona nového rýchleho štartu; od kola k24 (R7) názov nového kroku, dlaždice
 * a riadku, konfigurátor a vec návrhu z iného konfigurátora, značka miesta prvého kusu a nová veličina. Overenie by o nich hovorilo technicky („Text nesmie byť prázdny.“, tvar id) – editor ich povie ľudsky; jeho
 * hlášky na tých cestách (aj pod nimi) sa vynechajú.
 */
function nevybrane(def: DefiniciaKonfiguratora): { chyby: ChybaEditora[]; cesty: string[] } {
  const chyby: ChybaEditora[] = []
  const cesty: string[] = []
  def.kroky.forEach((krok, i) => {
    // k24 b-C1: nový krok bez názvu (otázka je vtedy prázdna – jedna veta), otázka vymazaná pri názve
    if (krok.nazov.trim() === '') {
      cesty.push(`kroky.${i}.nazov`)
      if (krok.otazka.trim() === '') cesty.push(`kroky.${i}.otazka`)
      chyby.push({ miesto: 'nový krok', sprava: CHYBA_NAZVU_KROKU, krok: krok.id, dlazdica: null, cast: null, rychlyStart: null })
    } else if (krok.otazka.trim() === '') {
      cesty.push(`kroky.${i}.otazka`)
      chyby.push({ miesto: krok.nazov, sprava: CHYBA_OTAZKY_KROKU, krok: krok.id, dlazdica: null, cast: null, rychlyStart: null })
    }
    if (krok.sekcia.trim() === '') {
      cesty.push(`kroky.${i}.sekcia`)
      chyby.push({ miesto: krok.nazov || 'nový krok', sprava: CHYBA_SEKCIE_KROKU, krok: krok.id, dlazdica: null, cast: null, rychlyStart: null })
    }
    const zoznamy: [string, readonly Dlazdica[]][] = [
      [`kroky.${i}.dlazdice`, krok.dlazdice],
      [`kroky.${i}.detaily.dlazdice`, krok.detaily?.dlazdice ?? []],
    ]
    for (const [cesta, dlazdice] of zoznamy) {
      dlazdice.forEach((dl, j) => {
        const c = `${cesta}.${j}`
        const miestoDl = (...x: string[]) => [krok.nazov || 'nový krok', dl.nazov || 'nová dlaždica', ...x].join(' › ')
        const daj = (cesta: string, sprava: string, cast: CastDlazdice, ...x: string[]) => {
          cesty.push(cesta)
          chyby.push({ miesto: miestoDl(...x), sprava, krok: krok.id, dlazdica: dl.id, cast, rychlyStart: null })
        }
        // k24 b-C1: nová dlaždica bez názvu
        if (dl.nazov.trim() === '') daj(`${c}.nazov`, CHYBA_NAZVU_DLAZDICE, 'zaklad')
        dl.odpocty.forEach((o, k) => {
          if (o.odcitaj.dlazdica === '') daj(`${c}.odpocty.${k}.odcitaj`, CHYBA_DLAZDICE_ODPOCTU, 'odpocty', 'odpočty')
        })
        // k24 b-A2, b-C1: riadok (súčasť) bez názvu
        dl.sucasti.forEach((s, k) => {
          if (s.nazov.trim() === '') daj(`${c}.sucasti.${k}.nazov`, CHYBA_NAZVU_RIADKU, 'sucasti', dl.bezHlavnehoRiadku || dl.mnozstvo.druh === 'zPrace' ? 'riadok bez názvu' : 'súčasť bez názvu')
        })
        // k24 b-A1: návrh z iného konfigurátora bez konfigurátora alebo veci tam
        const pr = dl.prepojenie
        if (pr && (pr.modul === '' || pr.dlazdica === '')) {
          daj(`${c}.prepojenie`, pr.modul === '' ? CHYBA_KONFIGURATORA_NAVRHU : chybaVeciNavrhu(dl.mnozstvo.druh === 'kusyVMiestnostiach'), 'navrhy', 'návrh z iného konfigurátora')
        } else if (pr && pr.veta.trim() === '') daj(`${c}.prepojenie.veta`, CHYBA_VETY_NAVRHU, 'navrhy', 'návrh z iného konfigurátora')
        const m = dl.mnozstvo
        // k24 b-B2: miesto prvého kusu so značkou bez značky (aj „dvakrát“ dvoch prázdnych)
        if (m.druh === 'kusyVMiestnostiach' && m.predvolene.some((x) => 'znacka' in x && x.znacka === '')) daj(`${c}.mnozstvo.predvolene`, CHYBA_ZNACKY_MIESTA, 'zaklad', 'kam ide prvý kus')
        // k24 b-C5: nová veličina bez výberu
        if (m.druh === 'miestnosti') {
          m.cleny.forEach((x, k) => {
            if ((x.velicina as string) === '') daj(`${c}.mnozstvo.cleny.${k}`, CHYBA_VELICINY, 'zaklad', `${k + 1}. veličina`)
          })
        }
      })
    }
  })
  // nový rýchly štart bez názvu a ikony (k23 b-C4) – ľudsky namiesto „Text nesmie byť prázdny.“
  def.rychleStarty.forEach((r, i) => {
    const miesto = r.nazov.trim() === '' ? 'nový rýchly štart' : `rýchly štart ${r.nazov}`
    if (r.nazov.trim() === '') {
      cesty.push(`rychleStarty.${i}.nazov`)
      chyby.push({ miesto, sprava: CHYBA_NAZVU_STARTU, krok: null, dlazdica: null, cast: null, rychlyStart: r.id })
    }
    if (r.ikona === '') {
      cesty.push(`rychleStarty.${i}.ikona`)
      chyby.push({ miesto, sprava: CHYBA_IKONY_STARTU, krok: null, dlazdica: null, cast: null, rychlyStart: r.id })
    }
  })
  return { chyby, cesty }
}

/**
 * Overí definíciu (zod + krížové odkazy) a chyby opíše ľudsky. Prázdny zoznam = dá sa uložiť. Rovnaké hlášky sa
 * zlúčia (jedna chyba v podmienke sa inak hlási pri každom použití); odobratá voľba, ktorú niečo ešte používa, je
 * jedna veta (`zlucOdobrateVolby`). So `zdroje` (aktívne definície ostatných konfigurátorov – `zdrojeOverenia`) aj
 * odkazy na práce zdrojov a na iný konfigurátor v odporúčaní – ako pri uložení na serveri. Nevybraná sekcia nového
 * kroku a dlaždica nového odpočtu sú prvé (`nevybrane`).
 */
export function chybyDefinicie(def: DefiniciaKonfiguratora, povodna?: DefiniciaKonfiguratora | null, zdroje?: readonly ZdrojDefinicieSpravy[]): ChybaEditora[] {
  const v = overDefiniciu(def, zdroje ? { zdroje: definicieZdrojov(zdroje) } : {})
  if (v.ok) return []
  const videne = new Set<string>()
  const prazdne = nevybrane(def)
  const naPrazdnom = (cesta: string) => prazdne.cesty.some((c) => cesta === c || cesta.startsWith(`${c}.`))
  const { zvysok, vety } = zlucOdobrateVolby(
    v.chyby.filter((c) => !naPrazdnom(c.cesta)),
    def,
    povodna,
  )
  const out: ChybaEditora[] = [...prazdne.chyby, ...vety]
  for (const c of zvysok) {
    const e = chybaEditora(c, def, povodna, zdroje?.map((z) => z.definicia))
    const kluc = `${e.miesto}|${e.sprava}`
    if (videne.has(kluc)) continue
    videne.add(kluc)
    out.push(e)
  }
  return out
}

/**
 * Upozornenia overenia (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §2.5 bod 1 – mriežka bez veci, vec v mriežke bez
 * „+ Pridať ďalšie …“) ľudsky – uloženiu nebránia, editor ich ukáže pri ukladaní. Pri chybách overenia prázdne (najprv
 * chyby).
 */
export function upozorneniaDefinicie(def: DefiniciaKonfiguratora, povodna?: DefiniciaKonfiguratora | null, zdroje?: readonly ZdrojDefinicieSpravy[]): ChybaEditora[] {
  const v = overDefiniciu(def, zdroje ? { zdroje: definicieZdrojov(zdroje) } : {})
  if (!v.ok || !v.upozornenia) return []
  return v.upozornenia.map((c) => chybaEditora(c, def, povodna, zdroje?.map((z) => z.definicia)))
}

/** Jedna veta pre riadok stavu: „Podlahy › Dlažba › parametre: Parameter „Formát“ nemá žiadnu voľbu.“ */
export function textChyby(c: ChybaEditora): string {
  return c.miesto ? `${c.miesto}: ${c.sprava}` : c.sprava
}

/**
 * Definície ostatných konfigurátorov na overenie v editore – rovnaké ako na serveri (všetky aktívne, `ine`), doplnené
 * o zdroje materiálu (tie sú ich podmnožinou; staršie údaje bez `ine` = iba zdroje).
 */
export function zdrojeOverenia(data: { zdroje: readonly ZdrojDefinicieSpravy[]; ine?: readonly ZdrojDefinicieSpravy[] }): ZdrojDefinicieSpravy[] {
  const out = [...(data.ine ?? [])]
  for (const z of data.zdroje) if (!out.some((x) => x.kod === z.kod)) out.push(z)
  return out
}
