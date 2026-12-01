/**
 * Obchod stavu rozpočtu na klientovi (nezávislý od Reactu).
 *
 * - `vykonaj(operacie)` aplikuje dávku optimisticky, uloží inverziu do histórie (najviac 80 krokov, rovnaká značka
 *   do 900 ms = jeden krok) a zaradí dávku na uloženie.
 * - `spat()` / `znova()` aplikujú inverznú / pôvodnú dávku a tiež ju ukladajú (zdroj „ručne“, príznak späť / znova).
 * - Každý krok histórie má id (`poslednyKrok`, `StavObchodu.poslednyKrok`): oznam s „Vrátiť“ si pamätá krok, ku
 *   ktorému patrí – kým je posledný, „Vrátiť“ = krok späť (to isté ako Ctrl Z, kolo k18 R4).
 * - Ukladanie: dávky idú na server v poradí, naraz letí jedna požiadavka; rýchle zmeny tých istých entít sa pred
 *   odoslaním zlúčia. Dávka nesie očakávané verzie dotknutých entít (optimistic locking).
 * - Konflikt: obchod prevezme stav servera, zahodí dávku a ďalšie neuložené zmeny tých istých (alebo inými zmenených)
 *   entít, odstráni z histórie kroky, ktoré už neplatia, a vystaví hlášku, kto a kedy riadok zmenil (pri Vrátiť / Znova
 *   „Vrátiť sa nedalo: …“ – kolo k23 a-A3). Hláška platí, kým používateľ niečo nezmení alebo ju nezavrie.
 * - Čerstvý stav zo servera (`prevezmiStav`, kolo k23 a-A3): pri prechode na inú obrazovku a návrate do karty ho rám
 *   načíta a obchod ho prevezme, iba keď nič nečaká na uloženie a od žiadosti sa nič nezmenilo (`znacka`); kroky
 *   Vrátiť entít, ktoré zmenil niekto iný, zmiznú a hláška to povie.
 * - Oznam s Vrátiť (`ohlas`) pre spodnú lištu ľubovoľnej obrazovky – platí pre krok, ktorý je práve posledný.
 * - Prihlásenie skončilo (odpoveď `neprihlaseny`, kolo k24 a-A3): nič sa nezahodí – dávka ostane prvá vo fronte, ďalšie
 *   zmeny sa hromadia za ňou a stav ukladania je `neprihlaseny`, kým server niečo neprijme. Každá ďalšia zmena
 *   a `zopakujUlozenie` (návrat do karty po prihlásení v inej) ich pošle znova s tým istým id dávky.
 * - Návrhy (AI, príkaz, plán sprievodcu) čakajú s rozdielom voči aktuálnemu stavu; prijatie = jedna dávka, jedno Späť.
 * - Doplnenie dávky (`doplnDavku`, `nastavDoplnenieDavky`): pred aplikovaním dávky bez návrhu ju obchod dá doplniť –
 *   rám ňou pripojí zosúladenie závislých konfigurátorov (materiál z prác, docs/KONFIGURATOR-MATERIAL.md §4.2), keď
 *   dávka zmení zapnutie alebo voľby ich zdroja z ľubovoľnej obrazovky. Späť / Znova a prijatie návrhu (operácie
 *   zložil server úplné) sa nedopĺňajú.
 */
import type { MinimalnaPrirazka, Rozpocet, VysledokModulu, VysledokZakazky } from '@/lib/kalkulacia'
import type {
  Davka,
  KlucEntity,
  KonfliktUlozenia,
  Operacia,
  RozdielDavky,
  Ulozit,
  VerzieEntit,
  VysledokUlozenia,
  ZdrojZmeny,
} from '@/lib/operacie'
import { aplikujDavku, dotknuteEntity, rozdielDavky, zlucOperacie } from '@/lib/operacie'

import { nazovEntity, textKonfliktu, textObnovy, TEXTY } from './texty'
import type { Vypocitaj } from './vypocet'
import { vytvorVypocet } from './vypocet'

// ---------------------------------------------------------------------------------------------------------------
// Typy
// ---------------------------------------------------------------------------------------------------------------

/**
 * Režim úprav: „zamknute“ = odoslaná verzia, „stara“ = staršia verzia zákazky otvorená na prezretie,
 * „iba-citanie“ = rola bez práva meniť.
 */
export type RezimUprav = 'uprava' | 'zamknute' | 'stara' | 'iba-citanie'

export type StavUkladania = 'ulozene' | 'uklada' | 'chyba' | 'neprihlaseny' | 'konflikt' | 'zamknute' | 'stara' | 'iba-citanie'

export type Ukladanie = {
  stav: StavUkladania
  /** počet dávok, ktoré ešte nie sú uložené (vrátane tej, ktorá práve letí) */
  cakajuce: number
  /**
   * počet zmien v neuložených dávkach – „Neuložené (3)“ pri lište (kolo k23 a-A2): krok Vrátiť (písanie do jedného poľa
   * je jedna zmena), Späť, Znova; aspoň 1, kým niečo čaká
   */
  zmeny: number
  /** text stavu pre riadok `role="status"` */
  sprava: string
}

export type Hlaska = {
  /** `oznam` = veta po čine s Vrátiť (`ohlas`), ostatné = zmena sa neuložila */
  druh: 'konflikt' | 'zamietnute' | 'chyba' | 'oznam'
  text: string
  /** pri konflikte: entita, kto a kedy (ISO) ju zmenil */
  entita?: KlucEntity
  kto?: string
  kedy?: string
  /** zamietnutá dávka: dôvod servera – pri „zamknute“ obrazovka zistí najnovšiu verziu (kolo k23 a-B6) */
  dovod?: 'zamknute' | 'pristup' | 'neplatne'
  /** oznam: krok histórie, ku ktorému patrí – kým je posledný, Vrátiť = krok späť */
  krok?: number | null
}

export type NovyNavrh = {
  id: string
  zdroj: ZdrojZmeny
  /** krátky popis na zobrazenie, napr. „Cieľ predaja 9 000 €“ */
  nazov: string
  operacie: Operacia[]
}

export type Navrh = NovyNavrh & {
  /** dotknuté entity – UI podľa „polozka:<id>“ nájde duchový riadok */
  entity: KlucEntity[]
  /** rozdiel voči aktuálnemu stavu; null, ak sa návrh už nedá aplikovať */
  rozdiel: RozdielDavky | null
  /** prečo sa návrh nedá aplikovať */
  chyba: string | null
}

export type StavObchodu = {
  /** id verzie rozpočtu, ktorú obchod drží (čerstvý stav, obrazovka s údajmi inej verzie – kolo k23 a-B6) */
  readonly verziaRozpoctuId: string
  readonly rozpocet: Rozpocet
  /** výsledok enginu pre celú zákazku (aj `moduly[kod]` pre otvorený modul) – počíta sa lenivo a pamätá sa */
  readonly vysledok: VysledokZakazky
  readonly rezim: RezimUprav
  readonly historia: { readonly spat: number; readonly znova: number }
  /**
   * id kroku navrchu „Späť“ (null = nič na vrátenie); zlúčená zmena (rovnaká značka) id nemení, Späť / Znova ho posunú
   * – oznam s „Vrátiť“ podľa neho vie, či patrí k poslednému kroku
   */
  readonly poslednyKrok: number | null
  readonly ukladanie: Ukladanie
  readonly hlaska: Hlaska | null
  /** návrhy s rozdielom voči tomuto stavu – počítajú sa lenivo pri prvom čítaní */
  readonly navrhy: readonly Navrh[]
}

export type PociatocnyStav = {
  rozpocet: Rozpocet
  /** id verzie rozpočtu (VerziaRozpočtu) */
  verziaRozpoctuId: string
  /** verzie riadkov entít zo servera */
  verzie: VerzieEntit
  rezim?: RezimUprav
}

/** Doplnenie dávky pred aplikovaním (rovnaká dávka = nič netreba); musí byť idempotentné a nesmie vyhodiť výnimku. */
export type DoplnenieDavky = (r: Rozpocet, operacie: readonly Operacia[]) => Operacia[]

export type MoznostiObchodu = {
  /** transport (dátová vrstva); výnimka = chyba siete */
  ulozit: Ulozit
  /** doplnenie dávky bez návrhu (zosúladenie závislých konfigurátorov); mení ho `nastavDoplnenieDavky` */
  doplnDavku?: DoplnenieDavky
  /** minimálna prirážka z Nastavení a Správy (upozornenia enginu) */
  minimalnaPrirazka?: MinimalnaPrirazka
  /**
   * firma zákazky je platiteľ DPH (predvolene áno; rozpracovaná verzia zo živej firmy, odoslaná zo snímky) – mení ho
   * `nastavPlatitelaDph` bez nového obchodu (história ostane)
   */
  platitelDph?: boolean
  /** hodiny v ms (testy podajú falošné) */
  hodiny?: () => number
  /** id novej dávky (predvolene crypto.randomUUID) */
  noveId?: () => string
  /** najviac krokov histórie (predvolene 80) */
  maxKrokov?: number
  /** okno zlúčenia krokov s rovnakou značkou v ms (predvolene 900) */
  oknoZlucenia?: number
  /** zapamätaný výpočet zákazky (predvolene `vytvorVypocet(minimalnaPrirazka)`) */
  vypocitaj?: Vypocitaj
}

export type MoznostiVykonania = {
  /** rovnaká značka do 900 ms od predchádzajúcej zmeny = jeden krok histórie (ťahanie posuvníka prirážky) */
  znacka?: string
  zdroj?: ZdrojZmeny
  navrhId?: string
}

export type VysledokVykonania = { ok: true } | { ok: false; chyba: string }

/** Čerstvý stav verzie zo servera (rozpočet a verzie riadkov – `lib/data/pritomnost.ts`). */
export type CerstvyStav = { rozpocet: Rozpocet; verzie: VerzieEntit }

/**
 * Výsledok `prevezmiStav`: `neskoro` = medzitým sa niečo zmenilo alebo čaká na uloženie (stav sa neprevzal),
 * `bez-zmeny` = server má to isté, `prevzate` = obrazovka ukazuje stav servera.
 */
export type VysledokPrevzatia = 'neskoro' | 'bez-zmeny' | 'prevzate'

export type Obchod = {
  /** aktuálna snímka stavu (rovnaký objekt, kým sa nič nezmení) */
  stav(): StavObchodu
  /** prihlásenie na zmeny; vráti odhlásenie */
  prihlas(posluchac: () => void): () => void
  vykonaj(operacie: readonly Operacia[], moznosti?: MoznostiVykonania): VysledokVykonania
  spat(): VysledokVykonania
  znova(): VysledokVykonania
  /** id kroku navrchu „Späť“ (to isté ako `stav().poslednyKrok`) */
  poslednyKrok(): number | null
  /** znova pošle dávku, ktorej uloženie zlyhalo (stav „chyba“) alebo čaká na prihlásenie (stav „neprihlaseny“) */
  zopakujUlozenie(): void
  /** počká, kým sa front vyprázdni (aj zamknutím verzie) alebo ukladanie zlyhá na chybe siete či skončenom prihlásení */
  cakajNaUlozenie(): Promise<void>
  pridajNavrh(navrh: NovyNavrh): VysledokVykonania
  /**
   * Prijme návrh = jedna dávka so zdrojom a id návrhu. `znacka` zlúči rýchlo za sebou prijaté návrhy do jedného kroku
   * histórie („Prijať všetky“ = jedno Späť); každý návrh sa aj tak uloží vlastnou dávkou so svojím id.
   */
  prijmiNavrh(id: string, moznosti?: { znacka?: string }): VysledokVykonania
  zamietniNavrh(id: string): void
  zavriHlasku(): void
  /**
   * Oznam s Vrátiť pre spodnú lištu (kolo k23 a-C5 – „Zapnuté: Svietidlá“, a-B7 – „Opravené: …“): patrí kroku, ktorý
   * je práve posledný (`Hlaska.krok`); ďalšia zmena ho zavrie.
   */
  ohlas(text: string): void
  /** značka stavu – mení sa pri každej zmene snímky; `prevezmiStav` ňou zistí, či sa od žiadosti nič nezmenilo */
  znacka(): number
  /**
   * Prevezme čerstvý stav tej istej verzie zo servera (kolo k23 a-A3), ak od `znacka` nič nepribudlo a nič nečaká na
   * uloženie: entity s inou verziou riadku prevezme, kroky Vrátiť nad nimi zahodí (hláška s menom `kto`, keď nejaký
   * zmizol), Znova vyprázdni. Rovnaké verzie = nič (obrazovka nebliká).
   */
  prevezmiStav(stav: CerstvyStav, znacka: number, kto?: string | null): VysledokPrevzatia
  /** výsledok jedného modulu (z výsledku zákazky) */
  vysledokModulu(kod: string): VysledokModulu | undefined
  /** nahradí celý stav (iná verzia, obnovenie zo servera); zahodí históriu, front a návrhy */
  nahradStav(stav: PociatocnyStav): void
  /**
   * Firma zákazky je / nie je platiteľ DPH (zmena firmy zákazky alebo jej nastavenia): prepočíta výsledok, história,
   * front ani návrhy sa nemenia. Rovnaká hodnota nič nezmení.
   */
  nastavPlatitelaDph(platitelDph: boolean): void
  /**
   * Doplnenie dávok bez návrhu pred aplikovaním (rám: zosúladenie závislých konfigurátorov s definíciami zákazky);
   * null = bez doplnenia. Stav, história ani front sa nemenia.
   */
  nastavDoplnenieDavky(doplnDavku: DoplnenieDavky | null): void
}

type Krok = { id: number; dopredu: Operacia[]; spat: Operacia[]; znacka: string | null; entity: Set<KlucEntity> }

type Cakajuca = {
  id: string
  operacie: Operacia[]
  zdroj: ZdrojZmeny
  spatZnova: Davka['spatZnova']
  navrhId: string | null
  entity: Set<KlucEntity>
  /** dávka už raz odišla (server ju mohol uložiť) – nesmie sa do nej nič zlúčiť */
  odoslana: boolean
  /** koľko zmien (nový krok histórie, Späť, Znova) je v dávke zlúčených */
  pocet: number
}

// ---------------------------------------------------------------------------------------------------------------

const prienik = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].some((x) => b.has(x))
const rovnakeMnoziny = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x))

/** Aplikuje dávku, o ktorej obchod vie, že platí (už raz sa na ten istý stav aplikovala). */
export function aplikujIsto(r: Rozpocet, operacie: readonly Operacia[]): Rozpocet {
  const v = aplikujDavku(r, operacie)
  if (!v.ok) throw new Error(`Obchod: potvrdená dávka sa nedá aplikovať (${v.chyba.sprava}).`)
  return v.rozpocet
}

export function vytvorObchod(pociatocny: PociatocnyStav, moznosti: MoznostiObchodu): Obchod {
  const hodiny = moznosti.hodiny ?? (() => Date.now())
  const noveId = moznosti.noveId ?? (() => globalThis.crypto.randomUUID())
  const maxKrokov = moznosti.maxKrokov ?? 80
  const okno = moznosti.oknoZlucenia ?? 900
  const vypocet = moznosti.vypocitaj ?? vytvorVypocet(moznosti.minimalnaPrirazka ?? null)
  let platitelDph = moznosti.platitelDph ?? true
  let doplnDavku: DoplnenieDavky | null = moznosti.doplnDavku ?? null
  /** výpočet s aktuálnym platiteľom DPH (snímka stavu aj rozdiely návrhov) */
  const vypocitaj = (r: Rozpocet) => vypocet(r, platitelDph)

  let verziaRozpoctuId = pociatocny.verziaRozpoctuId
  let rozpocet = pociatocny.rozpocet
  /** stav potvrdený serverom (rozpocet = potvrdeny + čakajúce dávky) */
  let potvrdeny = pociatocny.rozpocet
  let verzie: VerzieEntit = { ...pociatocny.verzie }
  let rezim: RezimUprav = pociatocny.rezim ?? 'uprava'
  let spat: Krok[] = []
  let znova: Krok[] = []
  /** id posledného nového kroku histórie */
  let idKroku = 0
  let posledna: { znacka: string | null; cas: number } | null = null
  let fronta: Cakajuca[] = []
  let letiaca: Cakajuca | null = null
  let chybaSiete = false
  /** server povedal, že prihlásenie skončilo – front čaká (kolo k24 a-A3); zhasne pri prvej odpovedi s iným dôvodom */
  let neprihlaseny = false
  /** text posledného konfliktu, kým používateľ niečo nezmení alebo hlášku nezavrie */
  let konflikt: string | null = null
  let hlaska: Hlaska | null = null
  /** čakajúce návrhy bez rozdielu (rozdiel sa počíta lenivo pri čítaní snímky) */
  let navrhy: (NovyNavrh & { entity: KlucEntity[] })[] = []
  let pamatNavrhov: { r: Rozpocet; zoznam: typeof navrhy; vysledok: Navrh[] } | null = null
  /** zvýši sa pri nahradení stavu – odpovede na staršie požiadavky sa zahodia */
  let generacia = 0
  /** zvýši sa pri každej novej snímke (`znacka`, `prevezmiStav`) */
  let poradie = 0

  const posluchaci = new Set<() => void>()
  const cakajuci: (() => void)[] = []
  let snimka: StavObchodu

  // ---------------------------------------------------------------------------------------------------------- stav

  function stavUkladania(): StavUkladania {
    if (rezim !== 'uprava') return rezim
    if (neprihlaseny) return 'neprihlaseny'
    if (chybaSiete) return 'chyba'
    if (fronta.length > 0) return 'uklada'
    return konflikt === null ? 'ulozene' : 'konflikt'
  }

  function textStavu(stav: StavUkladania): string {
    switch (stav) {
      case 'zamknute':
        return TEXTY.zamknute
      case 'stara':
        return TEXTY.stara
      case 'iba-citanie':
        return TEXTY.ibaCitanie
      case 'chyba':
        return TEXTY.chyba
      case 'neprihlaseny':
        return TEXTY.neprihlaseny
      case 'uklada':
        return TEXTY.uklada
      case 'konflikt':
        return konflikt as string
      case 'ulozene':
        return TEXTY.ulozene
    }
  }

  /** Návrhy s rozdielom voči stavu `r` (zapamätané, kým sa nezmení stav ani zoznam návrhov). */
  function navrhyPre(r: Rozpocet, zoznam: typeof navrhy): Navrh[] {
    if (pamatNavrhov?.r === r && pamatNavrhov.zoznam === zoznam) return pamatNavrhov.vysledok
    const vysledok = zoznam.map((n): Navrh => {
      const v = rozdielDavky(r, n.operacie, { vypocitaj })
      return v.ok ? { ...n, rozdiel: v.rozdiel, chyba: null } : { ...n, rozdiel: null, chyba: v.chyba.dovod }
    })
    pamatNavrhov = { r, zoznam, vysledok }
    return vysledok
  }

  function vytvorSnimku(predosla: StavObchodu | undefined): StavObchodu {
    const r = rozpocet
    const zoznam = navrhy
    const stav = stavUkladania()
    const zmeny = Math.max(fronta.reduce((n, d) => n + d.pocet, 0), fronta.length > 0 ? 1 : 0)
    const ukladanie: Ukladanie = { stav, cakajuce: fronta.length, zmeny, sprava: textStavu(stav) }
    const historia = { spat: spat.length, znova: znova.length }
    return {
      verziaRozpoctuId,
      rozpocet: r,
      poslednyKrok: spat.at(-1)?.id ?? null,
      get vysledok() {
        return vypocitaj(r)
      },
      rezim,
      historia:
        predosla && predosla.historia.spat === historia.spat && predosla.historia.znova === historia.znova ? predosla.historia : historia,
      ukladanie:
        predosla &&
        predosla.ukladanie.stav === ukladanie.stav &&
        predosla.ukladanie.cakajuce === ukladanie.cakajuce &&
        predosla.ukladanie.zmeny === ukladanie.zmeny &&
        predosla.ukladanie.sprava === ukladanie.sprava
          ? predosla.ukladanie
          : ukladanie,
      hlaska,
      get navrhy() {
        return navrhyPre(r, zoznam)
      },
    }
  }

  function zmena(): void {
    poradie++
    snimka = vytvorSnimku(snimka)
    for (const p of [...posluchaci]) p()
    // front sa pri zamknutí vyprázdni, takže stačí prázdny front, chyba siete alebo skončené prihlásenie
    if (letiaca === null && (fronta.length === 0 || chybaSiete || neprihlaseny)) {
      for (const c of cakajuci.splice(0)) c()
    }
  }

  // ---------------------------------------------------------------------------------------------------------- front

  /** `novyKrok` = zmena pridala krok histórie (nie pokračovanie písania do toho istého poľa) – ráta sa do „Neuložené (N)“. */
  function zarad(operacie: Operacia[], zdroj: ZdrojZmeny, spatZnova: Davka['spatZnova'], navrhId: string | null, novyKrok = true): void {
    const entity = new Set(dotknuteEntity(operacie))
    const koniec = fronta[fronta.length - 1]
    const zlucit =
      koniec !== undefined &&
      !koniec.odoslana &&
      koniec.zdroj === zdroj &&
      koniec.spatZnova === spatZnova &&
      koniec.navrhId === null &&
      navrhId === null &&
      rovnakeMnoziny(koniec.entity, entity)
    if (zlucit) {
      koniec.operacie = zlucOperacie([...koniec.operacie, ...operacie])
      if (novyKrok) koniec.pocet++
    } else {
      fronta.push({ id: noveId(), operacie, zdroj, spatZnova, navrhId, entity, odoslana: false, pocet: novyKrok ? 1 : 0 })
    }
  }

  function ocakavaneVerzie(d: Cakajuca): Davka['ocakavaneVerzie'] {
    return Object.fromEntries([...d.entity].map((k) => [k, verzie[k] ?? null]))
  }

  function odosli(): void {
    if (letiaca !== null || fronta.length === 0 || rezim !== 'uprava') return
    const d = fronta[0] as Cakajuca
    letiaca = d
    d.odoslana = true
    chybaSiete = false
    const davka: Davka = {
      id: d.id,
      verziaRozpoctuId,
      operacie: d.operacie,
      ocakavaneVerzie: ocakavaneVerzie(d),
      zdroj: d.zdroj,
      spatZnova: d.spatZnova,
      navrhId: d.navrhId,
    }
    const gen = generacia
    void (async () => {
      let vysledok: VysledokUlozenia
      try {
        vysledok = await moznosti.ulozit(davka)
      } catch {
        if (gen !== generacia) return
        letiaca = null
        chybaSiete = true
        zmena()
        return
      }
      if (gen !== generacia) return
      letiaca = null
      spracuj(d, vysledok)
      // bez prihlásenia sa ďalšia dávka neposiela – čaká na ďalšiu zmenu alebo `zopakujUlozenie`
      if (!neprihlaseny) odosli()
      zmena()
    })()
  }

  /** Nový stav = základ + čakajúce dávky, ktoré sa nedotýkajú zahodených entít a stále sa dajú aplikovať. */
  function prestav(zaklad: Rozpocet, zahodene: Set<KlucEntity>): void {
    let r = zaklad
    const ponechane: Cakajuca[] = []
    for (const d of fronta) {
      const v = prienik(d.entity, zahodene) ? null : aplikujDavku(r, d.operacie)
      if (v?.ok) {
        r = v.rozpocet
        ponechane.push(d)
      } else {
        for (const k of d.entity) zahodene.add(k)
      }
    }
    fronta = ponechane
    rozpocet = r
    spat = spat.filter((k) => !prienik(k.entity, zahodene))
    znova = []
    posledna = null
  }

  function spracujKonflikt(d: Cakajuca, v: KonfliktUlozenia): void {
    const server = v.aktualnyStav
    const zahodene = new Set<KlucEntity>([...d.entity, v.entita])
    // entity, ktoré medzitým zmenil niekto iný (verzia na serveri sa líši od potvrdenej)
    for (const k of new Set([...Object.keys(server.verzie), ...Object.keys(verzie)])) {
      if (server.verzie[k] !== verzie[k]) zahodene.add(k)
    }
    const nazov = nazovEntity(v.entita, server.rozpocet, rozpocet)
    verzie = { ...server.verzie }
    potvrdeny = server.rozpocet
    prestav(server.rozpocet, zahodene)
    // neuložené Vrátiť / Znova povie pravdu, nie „vaša posledná zmena“ (kolo k23 a-A3)
    konflikt = textKonfliktu(nazov, v.kto, v.kedy, d.spatZnova)
    hlaska = { druh: 'konflikt', text: konflikt, entita: v.entita, kto: v.kto, kedy: v.kedy }
  }

  function spracuj(d: Cakajuca, v: VysledokUlozenia): void {
    if (v.ok) {
      neprihlaseny = false
      fronta.shift()
      for (const [k, verzia] of Object.entries(v.verzie)) {
        if (verzia === null) delete verzie[k]
        else verzie[k] = verzia
      }
      potvrdeny = aplikujIsto(potvrdeny, d.operacie)
      return
    }
    // prihlásenie skončilo: server nič neuložil – dávka ostane prvá vo fronte (rovnaké id) a zmeny sa nezahodia
    if (v.dovod === 'neprihlaseny') {
      neprihlaseny = true
      return
    }
    neprihlaseny = false
    fronta.shift()
    if (v.dovod === 'konflikt') {
      spracujKonflikt(d, v)
      return
    }
    if (v.dovod === 'neplatne') {
      prestav(potvrdeny, new Set(d.entity))
      hlaska = { druh: 'zamietnute', text: v.sprava, dovod: v.dovod }
      return
    }
    // zamknutá verzia alebo rola bez práva meniť: všetky neuložené zmeny sa vrátia
    rezim = v.dovod === 'zamknute' ? 'zamknute' : 'iba-citanie'
    fronta = []
    rozpocet = potvrdeny
    spat = []
    znova = []
    posledna = null
    hlaska = { druh: 'zamietnute', text: v.sprava, dovod: v.dovod }
  }

  // ---------------------------------------------------------------------------------------------------------- akcie

  function zakaz(): VysledokVykonania | null {
    if (rezim === 'uprava') return null
    return { ok: false, chyba: rezim === 'zamknute' ? TEXTY.zamknute : rezim === 'stara' ? TEXTY.stara : TEXTY.ibaCitanie }
  }

  function vykonaj(operacie: readonly Operacia[], m: MoznostiVykonania = {}): VysledokVykonania {
    const z = zakaz()
    if (z) return z
    // dávka bez návrhu sa doplní (závislé konfigurátory); prijatie návrhu nesie presne operácie návrhu
    const ops = doplnDavku !== null && m.navrhId === undefined ? doplnDavku(rozpocet, operacie) : [...operacie]
    const v = aplikujDavku(rozpocet, ops)
    if (!v.ok) return { ok: false, chyba: v.chyba.sprava }
    if (v.rozpocet === rozpocet) return { ok: true }
    const cas = hodiny()
    const znacka = m.znacka ?? null
    const vrch = spat[spat.length - 1]
    const entity = new Set(dotknuteEntity(ops))
    const zlucitKrok = Boolean(vrch && znacka !== null && posledna?.znacka === znacka && vrch.znacka === znacka && cas - posledna.cas < okno)
    if (vrch && zlucitKrok) {
      vrch.dopredu = zlucOperacie([...vrch.dopredu, ...ops])
      vrch.spat = zlucOperacie([...v.inverzne, ...vrch.spat])
      for (const k of entity) vrch.entity.add(k)
    } else {
      spat.push({ id: ++idKroku, dopredu: ops, spat: v.inverzne, znacka, entity })
      if (spat.length > maxKrokov) spat.shift()
    }
    posledna = { znacka, cas }
    znova = []
    konflikt = null
    // hláška (aj oznam s Vrátiť) platí, kým používateľ niečo nezmení
    hlaska = null
    rozpocet = v.rozpocet
    zarad(ops, m.zdroj ?? 'rucne', null, m.navrhId ?? null, !zlucitKrok)
    odosli()
    zmena()
    return { ok: true }
  }

  function krokHistorie(odkial: Krok[], kam: Krok[], smer: 'spat' | 'znova'): VysledokVykonania {
    const z = zakaz()
    if (z) return z
    const krok = odkial.pop()
    if (!krok) return { ok: false, chyba: smer === 'spat' ? TEXTY.nicNaVratenie : TEXTY.nicNaZopakovanie }
    const operacie = smer === 'spat' ? krok.spat : krok.dopredu
    const v = aplikujDavku(rozpocet, operacie)
    posledna = null
    if (!v.ok) {
      hlaska = { druh: 'chyba', text: TEXTY.krokNeplatny }
      zmena()
      return { ok: false, chyba: TEXTY.krokNeplatny }
    }
    kam.push(krok)
    konflikt = null
    hlaska = null
    if (v.rozpocet !== rozpocet) {
      rozpocet = v.rozpocet
      zarad(operacie, 'rucne', smer, null)
      odosli()
    }
    zmena()
    return { ok: true }
  }

  function pridajNavrh(n: NovyNavrh): VysledokVykonania {
    const v = rozdielDavky(rozpocet, n.operacie, { vypocitaj })
    if (!v.ok) return { ok: false, chyba: v.chyba.sprava }
    navrhy = [...navrhy.filter((x) => x.id !== n.id), { ...n, operacie: [...n.operacie], entity: dotknuteEntity(n.operacie) }]
    zmena()
    return { ok: true }
  }

  function prijmiNavrh(id: string, m: { znacka?: string } = {}): VysledokVykonania {
    const n = navrhy.find((x) => x.id === id)
    if (!n) return { ok: false, chyba: TEXTY.navrhNeexistuje }
    navrhy = navrhy.filter((x) => x.id !== id)
    const pred = snimka
    const v = vykonaj(n.operacie, { zdroj: n.zdroj, navrhId: n.id, znacka: m.znacka })
    if (!v.ok) navrhy = [...navrhy, n]
    // vykonaj obnoví snímku iba pri zmene rozpočtu
    if (snimka === pred) zmena()
    return v
  }

  function nastavPlatitelaDph(p: boolean): void {
    if (p === platitelDph) return
    platitelDph = p
    pamatNavrhov = null
    zmena()
  }

  function prevezmiStav(s: CerstvyStav, znackaZiadosti: number, kto: string | null = null): VysledokPrevzatia {
    if (znackaZiadosti !== poradie || letiaca !== null || fronta.length > 0) return 'neskoro'
    const zmenene = new Set<KlucEntity>()
    for (const k of new Set([...Object.keys(s.verzie), ...Object.keys(verzie)])) {
      if (s.verzie[k] !== verzie[k]) zmenene.add(k)
    }
    if (zmenene.size === 0) return 'bez-zmeny'
    // prvý krok Vrátiť (od posledného), ktorý zmizne – veta menuje jeho entitu
    const zahodeny = spat.findLast((k) => prienik(k.entity, zmenene))
    const entita = zahodeny && [...zahodeny.entity].find((k) => zmenene.has(k))
    const nazov = entita && nazovEntity(entita, s.rozpocet, rozpocet)
    verzie = { ...s.verzie }
    potvrdeny = s.rozpocet
    prestav(s.rozpocet, zmenene)
    konflikt = null
    if (nazov) hlaska = { druh: 'konflikt', text: textObnovy(nazov, kto), entita, ...(kto ? { kto } : {}) }
    zmena()
    return 'prevzate'
  }

  function nahradStav(s: PociatocnyStav): void {
    generacia++
    verziaRozpoctuId = s.verziaRozpoctuId
    rozpocet = s.rozpocet
    potvrdeny = s.rozpocet
    verzie = { ...s.verzie }
    rezim = s.rezim ?? 'uprava'
    spat = []
    znova = []
    posledna = null
    fronta = []
    letiaca = null
    chybaSiete = false
    neprihlaseny = false
    konflikt = null
    hlaska = null
    navrhy = []
    zmena()
  }

  snimka = vytvorSnimku(undefined)

  return {
    stav: () => snimka,
    prihlas(posluchac) {
      posluchaci.add(posluchac)
      return () => posluchaci.delete(posluchac)
    },
    vykonaj,
    spat: () => krokHistorie(spat, znova, 'spat'),
    znova: () => krokHistorie(znova, spat, 'znova'),
    poslednyKrok: () => snimka.poslednyKrok,
    zopakujUlozenie() {
      odosli()
      zmena()
    },
    cakajNaUlozenie() {
      if (letiaca === null && (fronta.length === 0 || chybaSiete || neprihlaseny)) return Promise.resolve()
      return new Promise<void>((resolve) => cakajuci.push(resolve))
    },
    pridajNavrh,
    prijmiNavrh,
    zamietniNavrh(id) {
      navrhy = navrhy.filter((x) => x.id !== id)
      zmena()
    },
    zavriHlasku() {
      hlaska = null
      konflikt = null
      zmena()
    },
    ohlas(text) {
      hlaska = { druh: 'oznam', text, krok: spat.at(-1)?.id ?? null }
      zmena()
    },
    znacka: () => poradie,
    prevezmiStav,
    vysledokModulu: (kod) => snimka.vysledok.moduly[kod],
    nahradStav,
    nastavPlatitelaDph,
    nastavDoplnenieDavky(fn) {
      doplnDavku = fn
    },
  }
}
