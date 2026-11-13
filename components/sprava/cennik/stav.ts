/**
 * Správa → Cenník: čisté funkcie obrazovky (server aj prehliadač, bez Reactu a DB) – stav filtrov v adrese, filter pre
 * `zoznamCennika` / `exportCennika`, počty pri filtroch z celého cenníka (každý filter počíta s ostatnými zvolenými),
 * možnosti sekcií podľa šablóny, skupiny strany (konfigurátor → sekcia) a texty obrazovky.
 */
import { klucSekcie, zhodaHladania, type ZdrojCenyCennika } from '@/lib/cennik'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { fpr, NB, plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, modulPodlaKodu, MODULY } from '@/lib/moduly'
import type { CenaPolozkyCennika, PolozkaCennika, SablonaSekcie, Strana } from '@/lib/sprava/typy'

/** Šablóna sekcie, ako ju obrazovka potrebuje (bez verzie a počtov). */
export type SekciaSablony = Pick<SablonaSekcie, 'id' | 'modulKod' | 'nazov' | 'poradie' | 'aktivna'>
import type { VstupFiltraCennika } from '@/lib/sprava/vstupy'

/** Položiek na stranu (dátová vrstva dovolí 1–500). */
export const NA_STRANU = 50

/** Ktoré položky zoznam ukazuje: aktívne, aktívne bez ceny, archivované. */
export type ZobrazenieCennika = 'aktivne' | 'bezCeny' | 'archivovane'

export const ZOBRAZENIA: readonly { kluc: ZobrazenieCennika; nazov: string }[] = [
  { kluc: 'aktivne', nazov: 'Aktívne' },
  { kluc: 'bezCeny', nazov: 'Bez ceny' },
  { kluc: 'archivovane', nazov: 'Archív' },
]

/** Stav obrazovky v adrese (dá sa poslať odkaz, Späť v prehliadači funguje). */
export type StavCennika = {
  /** kód konfigurátora; null = všetky */
  modul: string | null
  /** názov sekcie (iba pri zvolenom konfigurátore); '' = nezaradené; null = všetky */
  sekcia: string | null
  /** id dodávateľa; 'bez' = bez dodávateľa; null = všetci */
  dodavatel: string | null
  zobrazenie: ZobrazenieCennika
  hladat: string
  /** strana od 1 */
  strana: number
  /** otvorený panel: id položky, 'nova' = nová položka, null = zatvorený */
  polozka: string | null
}

export const PREDVOLENY_STAV: StavCennika = {
  modul: null,
  sekcia: null,
  dodavatel: null,
  zobrazenie: 'aktivne',
  hladat: '',
  strana: 1,
  polozka: null,
}

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const KODY_MODULOV = new Set(MODULY.map((m) => m.kod))

type Parametre = URLSearchParams | Readonly<Record<string, string | string[] | undefined>>

function parameter(p: Parametre, kluc: string): string | null {
  if (p instanceof URLSearchParams) return p.get(kluc)
  const v = p[kluc]
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null)
}

/** Stav z adresy; neplatné hodnoty (neznámy konfigurátor, zlé id, strana 0) sa ticho vynechajú. */
export function stavZAdresy(p: Parametre): StavCennika {
  const modul = parameter(p, 'modul')
  const zvolenyModul = modul !== null && KODY_MODULOV.has(modul) ? modul : null
  const sekcia = parameter(p, 'nezaradene') === '1' ? '' : parameter(p, 'sekcia')?.trim().slice(0, 200) || null
  const dodavatel = parameter(p, 'dodavatel')
  const zobrazit = parameter(p, 'zobrazit')
  const strana = Number(parameter(p, 'strana') ?? '1')
  const polozka = parameter(p, 'polozka')
  return {
    modul: zvolenyModul,
    sekcia: zvolenyModul === null ? null : sekcia,
    dodavatel: dodavatel === 'bez' || (dodavatel !== null && RE_UUID.test(dodavatel)) ? dodavatel : null,
    zobrazenie: zobrazit === 'bez-ceny' ? 'bezCeny' : zobrazit === 'archivovane' ? 'archivovane' : 'aktivne',
    hladat: (parameter(p, 'hladat') ?? '').slice(0, 200),
    strana: Number.isInteger(strana) && strana >= 1 && strana <= 100_000 ? strana : 1,
    polozka: polozka === 'nova' || (polozka !== null && RE_UUID.test(polozka)) ? polozka : null,
  }
}

/**
 * Adresa (časť `?…`) zo stavu; predvolené hodnoty sa vynechajú, prázdny stav = ''. `bezModulu` = konfigurátor je
 * v trase (cenník na stránke nastavení konfigurátora), do adresy nejde.
 */
export function adresaZoStavu(s: StavCennika, { bezModulu = false }: { bezModulu?: boolean } = {}): string {
  const p = new URLSearchParams()
  if (s.modul && !bezModulu) p.set('modul', s.modul)
  if (s.modul && s.sekcia === '') p.set('nezaradene', '1')
  else if (s.modul && s.sekcia) p.set('sekcia', s.sekcia)
  if (s.dodavatel) p.set('dodavatel', s.dodavatel)
  if (s.zobrazenie === 'bezCeny') p.set('zobrazit', 'bez-ceny')
  if (s.zobrazenie === 'archivovane') p.set('zobrazit', 'archivovane')
  if (s.hladat.trim()) p.set('hladat', s.hladat)
  if (s.strana > 1) p.set('strana', String(s.strana))
  if (s.polozka) p.set('polozka', s.polozka)
  const text = p.toString()
  return text ? `?${text}` : ''
}

const FILTRE: readonly (keyof StavCennika)[] = ['modul', 'sekcia', 'dodavatel', 'zobrazenie', 'hladat']

/**
 * Nový stav po zmene: zmena filtra vráti zoznam na prvú stranu, zmena konfigurátora zruší sekciu (sekcie sú
 * v každom konfigurátore iné) – ak ich zmena výslovne neuvádza.
 */
export function zmenStav(s: StavCennika, zmena: Partial<StavCennika>): StavCennika {
  const novy = { ...s, ...zmena }
  const zmenenyFilter = FILTRE.some((k) => k in zmena && zmena[k] !== s[k])
  if (zmenenyFilter && !('strana' in zmena)) novy.strana = 1
  if ('modul' in zmena && zmena.modul !== s.modul && !('sekcia' in zmena)) novy.sekcia = null
  if (novy.modul === null) novy.sekcia = null
  return novy
}

/** Je zvolený nejaký filter (okrem zobrazenia)? `pevnyModul` = konfigurátor sa nedá zrušiť (nepočíta sa). */
export function maFilter(s: StavCennika, { pevnyModul = false }: { pevnyModul?: boolean } = {}): boolean {
  return (s.modul !== null && !pevnyModul) || s.dodavatel !== null || s.hladat.trim() !== ''
}

/** Filter pre `zoznamCennika` (strana) zo stavu. */
export function filterZoStavu(s: StavCennika, naStranu: number = NA_STRANU): VstupFiltraCennika {
  return {
    ...(s.modul ? { modul: s.modul } : {}),
    ...(s.modul && s.sekcia !== null ? { sekcia: s.sekcia } : {}),
    ...(s.dodavatel ? { dodavatelId: s.dodavatel } : {}),
    ...(s.zobrazenie === 'bezCeny' ? { bezCeny: true } : {}),
    archivovane: s.zobrazenie === 'archivovane' ? 'archivovane' : 'aktivne',
    ...(s.hladat.trim() ? { hladat: s.hladat.trim() } : {}),
    strana: s.strana,
    naStranu,
  }
}

/** Filter pre `exportCennika` (všetky strany aktuálneho filtra). */
export function filterExportu(s: StavCennika): VstupFiltraCennika {
  const filter = filterZoStavu(s)
  delete filter.strana
  delete filter.naStranu
  return filter
}

// ---------------------------------------------------------------------------------------------------------------
// Počty pri filtroch
// ---------------------------------------------------------------------------------------------------------------

export type PolozkaFiltra = Pick<PolozkaCennika, 'nazov' | 'kod' | 'udaje' | 'modulKod' | 'sekcia' | 'dodavatel' | 'aktivna' | 'rezim'>

type Rozmer = 'zobrazenie' | 'modul' | 'sekcia' | 'dodavatel' | 'hladat'

function sedi(p: PolozkaFiltra, s: StavCennika, okrem: readonly Rozmer[] = []): boolean {
  if (!okrem.includes('zobrazenie')) {
    if (s.zobrazenie === 'archivovane' ? p.aktivna : !p.aktivna) return false
    if (s.zobrazenie === 'bezCeny' && p.rezim !== 'bezCeny') return false
  }
  if (!okrem.includes('modul') && s.modul !== null && p.modulKod !== s.modul) return false
  if (!okrem.includes('sekcia') && s.modul !== null && s.sekcia !== null && klucSekcie(p.sekcia) !== klucSekcie(s.sekcia)) return false
  if (!okrem.includes('dodavatel') && s.dodavatel !== null) {
    if (s.dodavatel === 'bez' ? p.dodavatel !== null : p.dodavatel?.id !== s.dodavatel) return false
  }
  if (!okrem.includes('hladat') && !zhodaHladania(p, s.hladat)) return false
  return true
}

/** Kľúč skupiny zoznamu (konfigurátor + sekcia). */
export function klucSkupiny(modulKod: string | null, sekcia: string): string {
  return `${modulKod ?? ''}\u0000${klucSekcie(sekcia)}`
}

export type PocetSekcie = { kluc: string; nazov: string; pocet: number }

export type PoctyFiltrov = {
  /** Aktívne / Bez ceny / Archivované pri ostatných filtroch */
  zobrazenie: Record<ZobrazenieCennika, number>
  /** kód konfigurátora → počet (bez ohľadu na zvolený konfigurátor a sekciu) */
  moduly: Record<string, number>
  spoluModuly: number
  /** sekcie zvoleného konfigurátora s počtom (bez ohľadu na zvolenú sekciu); bez konfigurátora prázdne */
  sekcie: PocetSekcie[]
  spoluSekcie: number
  /** id dodávateľa (alebo 'bez') → počet (bez ohľadu na zvoleného dodávateľa) */
  dodavatelia: Record<string, number>
  spoluDodavatelia: number
  /** kľúč skupiny (`klucSkupiny`) → počet položiek pri celom filtri – hlavičky sekcií v zozname */
  skupiny: Record<string, number>
  /** položky pri celom filtri */
  spolu: number
}

const pridaj = (o: Record<string, number>, k: string) => {
  o[k] = (o[k] ?? 0) + 1
}

/**
 * Počty pri filtroch z celého cenníka (aj archivovaného): každý filter ukazuje, koľko položiek by zostalo, keby sa
 * zvolila jeho hodnota a ostatné filtre ostali (konfigurátor ignoruje aj sekciu, ktorá od neho závisí).
 */
export function poctyFiltrov(polozky: readonly PolozkaFiltra[], s: StavCennika): PoctyFiltrov {
  const out: PoctyFiltrov = {
    zobrazenie: { aktivne: 0, bezCeny: 0, archivovane: 0 },
    moduly: {},
    spoluModuly: 0,
    sekcie: [],
    spoluSekcie: 0,
    dodavatelia: {},
    spoluDodavatelia: 0,
    skupiny: {},
    spolu: 0,
  }
  const sekcie = new Map<string, PocetSekcie>()
  for (const p of polozky) {
    if (sedi(p, s, ['zobrazenie'])) {
      if (p.aktivna) out.zobrazenie.aktivne += 1
      else out.zobrazenie.archivovane += 1
      if (p.aktivna && p.rezim === 'bezCeny') out.zobrazenie.bezCeny += 1
    }
    if (sedi(p, s, ['modul', 'sekcia'])) {
      pridaj(out.moduly, p.modulKod ?? '')
      out.spoluModuly += 1
    }
    if (s.modul !== null && sedi(p, s, ['sekcia'])) {
      const kluc = klucSekcie(p.sekcia)
      const x = sekcie.get(kluc) ?? { kluc, nazov: p.sekcia.trim(), pocet: 0 }
      x.pocet += 1
      sekcie.set(kluc, x)
      out.spoluSekcie += 1
    }
    if (sedi(p, s, ['dodavatel'])) {
      pridaj(out.dodavatelia, p.dodavatel?.id ?? 'bez')
      out.spoluDodavatelia += 1
    }
    if (sedi(p, s)) {
      pridaj(out.skupiny, klucSkupiny(p.modulKod, p.sekcia))
      out.spolu += 1
    }
  }
  out.sekcie = [...sekcie.values()]
  return out
}

/** Počty skupín iba pre skupiny, ktoré sú na strane (menej údajov do prehliadača). */
export function poctySkupinStrany(pocty: Readonly<Record<string, number>>, polozky: readonly Pick<PolozkaCennika, 'modulKod' | 'sekcia'>[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of polozky) {
    const k = klucSkupiny(p.modulKod, p.sekcia)
    if (pocty[k] !== undefined) out[k] = pocty[k]
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Sekcie a skupiny
// ---------------------------------------------------------------------------------------------------------------

export type MoznostSekcie = {
  /** hodnota filtra: názov sekcie, '' = nezaradené */
  hodnota: string
  nazov: string
  pocet: number
  /** sekcia, ktorú šablóna konfigurátora nemá */
  mimoSablony: boolean
}

/** Aktívne sekcie šablóny konfigurátora v poradí krokov (bez duplicít podľa kľúča). */
export function sablonaModulu<S extends SekciaSablony>(sablony: readonly S[], modulKod: string | null): S[] {
  if (modulKod === null) return []
  const videne = new Set<string>()
  return sablony
    .filter((s) => s.modulKod === modulKod && s.aktivna)
    .sort((a, b) => a.poradie - b.poradie || a.nazov.localeCompare(b.nazov, 'sk'))
    .filter((s) => {
      const k = klucSekcie(s.nazov)
      if (k === '' || videne.has(k)) return false
      videne.add(k)
      return true
    })
}

/**
 * Možnosti filtra sekcie zvoleného konfigurátora: sekcie šablóny v poradí (aj prázdne), potom sekcie mimo šablóny,
 * ktoré majú položky (podľa názvu), nakoniec „Nezaradené“ (ak v nich niečo je). Zvolená sekcia je v zozname vždy.
 */
export function moznostiSekcii(sablona: readonly SekciaSablony[], pocty: readonly PocetSekcie[], zvolena: string | null): MoznostSekcie[] {
  const podlaKluca = new Map(pocty.map((p) => [p.kluc, p]))
  const out: MoznostSekcie[] = sablona.map((s) => ({ hodnota: s.nazov.trim(), nazov: s.nazov.trim(), pocet: podlaKluca.get(klucSekcie(s.nazov))?.pocet ?? 0, mimoSablony: false }))
  const vSablone = new Set(out.map((m) => klucSekcie(m.hodnota)))
  const mimo = pocty
    .filter((p) => p.kluc !== '' && !vSablone.has(p.kluc))
    .map((p) => ({ hodnota: p.nazov, nazov: p.nazov, pocet: p.pocet, mimoSablony: true }))
    .sort((a, b) => a.nazov.localeCompare(b.nazov, 'sk'))
  out.push(...mimo)
  const nezaradene = podlaKluca.get('')?.pocet ?? 0
  if (nezaradene > 0 || zvolena === '') out.push({ hodnota: '', nazov: 'Nezaradené', pocet: nezaradene, mimoSablony: false })
  if (zvolena && !out.some((m) => klucSekcie(m.hodnota) === klucSekcie(zvolena))) {
    out.push({ hodnota: zvolena, nazov: zvolena, pocet: 0, mimoSablony: true })
  }
  return out
}

export type SkupinaStrany<T> = {
  kluc: string
  modulKod: string | null
  /** názov sekcie ('' = nezaradené) */
  sekcia: string
  /** prvá skupina konfigurátora na strane – nad ňou je hlavička konfigurátora */
  prvaVModule: boolean
  polozky: T[]
}

/** Položky strany (zoradené dátovou vrstvou: konfigurátor → sekcia → poradie) po skupinách za sebou. */
export function skupinyStrany<T extends Pick<PolozkaCennika, 'modulKod' | 'sekcia'>>(polozky: readonly T[]): SkupinaStrany<T>[] {
  const out: SkupinaStrany<T>[] = []
  for (const p of polozky) {
    const kluc = klucSkupiny(p.modulKod, p.sekcia)
    const posledna = out.at(-1)
    if (posledna && posledna.kluc === kluc) posledna.polozky.push(p)
    else out.push({ kluc, modulKod: p.modulKod, sekcia: p.sekcia.trim(), prvaVModule: posledna?.modulKod !== p.modulKod, polozky: [p] })
  }
  return out
}

/** Názov konfigurátora; položka bez neho = „Bez konfigurátora“. */
export function nazovModulu(kod: string | null): string {
  return (kod && modulPodlaKodu(kod)?.nazov) || 'Bez konfigurátora'
}

/** Číslo konfigurátora na štítku („01“ … „18“); bez konfigurátora „–“. */
export function cisloModulu(kod: string | null): string {
  const m = kod ? modulPodlaKodu(kod) : undefined
  return m ? cisloNaDveMiesta(m.cislo) : '–'
}

/** Skupina farieb konfigurátora (`data-g`). */
export function skupinaModulu(kod: string | null): string {
  return (kod && modulPodlaKodu(kod)?.skupina) || 'rezia'
}

export function nazovSekcie(nazov: string): string {
  return nazov.trim() || 'Nezaradené'
}

/** Tichý riadok pod názvom: výrobca, rozmer, kód produktu a kód cenníka (iba vyplnené). */
export function udajeRiadku(p: Pick<PolozkaCennika, 'kod' | 'udaje'>): string[] {
  const out: string[] = []
  const u = p.udaje
  if (u.vyrobca?.trim()) out.push(u.vyrobca.trim())
  if (u.typ?.trim()) out.push(u.typ.trim())
  if (u.rozmer?.trim()) out.push(u.rozmer.trim())
  if (u.kodProduktu?.trim()) out.push(u.kodProduktu.trim())
  if (p.kod?.trim()) out.push(`kód ${p.kod.trim()}`)
  return out
}

/** Čísla strán: prvá, posledná a okolie aktuálnej; null = vynechané („…“). */
export function cislaStran(strana: number, pocet: number): (number | null)[] {
  if (pocet <= 7) return Array.from({ length: pocet }, (_, i) => i + 1)
  const out: (number | null)[] = []
  for (let s = 1; s <= pocet; s++) {
    if (s === 1 || s === pocet || Math.abs(s - strana) <= 1) out.push(s)
    else if (out.at(-1) !== null) out.push(null)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Texty
// ---------------------------------------------------------------------------------------------------------------

const polozky = (n: number) => plural(n, 'položka', 'položky', 'položiek')

/** Cena za MJ: „6,50 €“, „6,4930 €“ (fpr – 2, inak 4 desatinné miesta); bez ceny „—“. */
export function cenaMj(x: Cislo | null): string {
  return x === null ? '—' : `${fpr(x)}${NB}€`
}

/** Rabat v percentách: „−10 %“; nulový alebo žiadny = ''. */
export function textRabatu(rabat: Cislo | null): string {
  if (rabat === null || d(rabat).isZero()) return ''
  return `−${prirazkaVPoli(rabat)}${NB}%`
}

/** Prirážka konfigurátora: „20 %“. */
export function textPrirazky(prirazka: Cislo): string {
  return `${prirazkaVPoli(prirazka)}${NB}%`
}

const ZDROJE: Record<ZdrojCenyCennika, string> = {
  rucne: 'ručne',
  cennik: 'cenník dodávateľa',
  ponuka_dodavatela: 'ponuka dodávateľa',
  zakazka: 'zo zákazky',
  import: 'import',
}

/** Zdroj ceny v histórii: „import · Cenník Baumit 2026“, „zo zákazky Byt Ružinov“. */
export function textZdroja(c: Pick<CenaPolozkyCennika, 'zdroj' | 'zdrojPopis' | 'zdrojZakazka'>): string {
  const zaklad = c.zdroj === 'zakazka' && c.zdrojZakazka ? `zo zákazky ${c.zdrojZakazka.nazov}` : ZDROJE[c.zdroj]
  return c.zdrojPopis.trim() ? `${zaklad} · ${c.zdrojPopis.trim()}` : zaklad
}

/** „Použitá v 3 zákazkách“ / „Nepoužitá v žiadnej zákazke“. */
export function textPouzitia(n: number): string {
  if (n === 0) return 'Zatiaľ nie je v žiadnej zákazke'
  return `Použitá v ${n === 1 ? '1 zákazke' : `${n}${NB}zákazkách`}`
}

/** Karta Cenník na úvodnej stránke Správy: „349 položiek · 67 bez ceny“. */
export function textPoctuCennika(spolu: number, bezCeny: number): string {
  if (spolu === 0) return 'Zatiaľ bez položiek'
  return bezCeny > 0 ? `${polozky(spolu)} · ${bezCeny} bez ceny` : polozky(spolu)
}

/** Rozsah strany pod nadpisom zoznamu: „1–50 z 349 položiek“, „12 položiek“. */
export function textRozsahu(s: Pick<Strana<unknown>, 'spolu' | 'strana' | 'naStranu' | 'pocetStran'>): string {
  if (s.spolu === 0) return 'Žiadna položka'
  if (s.pocetStran <= 1) return polozky(s.spolu)
  const od = (s.strana - 1) * s.naStranu + 1
  const po = Math.min(s.spolu, s.strana * s.naStranu)
  return `${od}–${po} z ${polozky(s.spolu)}`
}

/** Prázdny zoznam: nadpis a jedna veta podľa toho, čo je zvolené. */
export function textPrazdneho(s: StavCennika, upravy: boolean): { nadpis: string; text: string } {
  if (s.hladat.trim()) {
    return { nadpis: `„${s.hladat.trim()}“ sa v cenníku nenašlo`, text: 'Skúste iné slovo alebo kód, prípadne zrušte filtre. Hľadá sa v názve, kóde a výrobcovi.' }
  }
  if (s.zobrazenie === 'archivovane') return { nadpis: 'Žiadna archivovaná položka', text: 'Archivované položky sa v konfigurátore neponúkajú. Archivovať sa dá v paneli položky alebo hromadne.' }
  if (s.zobrazenie === 'bezCeny') return { nadpis: 'Všetky položky majú cenu', text: 'Žiadna aktívna položka v tomto výbere nie je bez ceny.' }
  if (s.modul !== null && s.sekcia === null && s.dodavatel === null) {
    return {
      nadpis: `${nazovModulu(s.modul)} zatiaľ nemá v cenníku nič`,
      text: upravy
        ? 'Pridajte prvú položku alebo naimportujte cenník z Excelu. Konfigurátor ju potom ponúkne pri výbere.'
        : 'Položky cenníka pridáva administrátor. Kým tu nič nie je, rozpočtár v konfigurátore pridá vlastnú položku.',
    }
  }
  return { nadpis: 'Pre tento výber tu nič nie je', text: 'Zmeňte alebo zrušte filtre.' }
}
