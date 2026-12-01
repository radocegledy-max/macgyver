/**
 * Príkaz agenta – rozpoznanie bez AI (docs/AGENT.md §4). Čistá funkcia: beží v prehliadači nad tým, čo panel vie
 * (skripty firmy, konfigurátory zákazky, šablóny miestností, ciele prechodov podľa roly). Poradie:
 *
 * 1. **skript firmy** – zhoda s názvom alebo spúšťacou frázou (presná, alebo všetky slová frázy v krátkom texte);
 * 2. **pravidlá bez AI** – cieľový príkaz konfigurátora (iba Skladanie; vykoná ho dnešný server poradcu), „ulož ako
 *    skript“, „nová zákazka …“, „otvor …“, prechody, „vyplň zvyčajné počty“ (kolo k15, iba Skladanie definície so
 *    zvyčajnými počtami), „zapni / vypni konfigurátory“, „pridaj <práca>“ (iba Skladanie dynamického konfigurátora;
 *    keď príkaz sedí na prácu aj na konfigurátor, panel sa opýta; vec bez miesta bez miestnosti – otázka kam), miestnosti;
 *    kolo k16 (dlaždica s kartami volieb – 05 Podlaha): karty ako kandidáti „pridaj laminát do obývačky a spálne“
 *    (aj návrhy „Naraz:“ – „do izieb“), frázy prepojenia („podlaha ako pokládka“) a odporúčania („pridaj podložku
 *    a lišty“); karta bez miestnosti – otázka čipmi; kolo k18: „odober / zmeň …“; kolo k19: názov rýchleho štartu
 *    (S1, po frázach z definície) a pôvodné položky modulu pri „odober …“ (S2, `povodne`, „odober všetky pôvodné položky“);
 * 3. nič z toho → `nic` (panel potom skúsi AI, ak na obrazovke beží, inak pokojná veta s príkladmi).
 *
 * Nič tu nemení dáta – výsledok vykoná panel (operácie cez obchod, server actions, prechod).
 */
import type { Cislo } from '@/lib/kalkulacia'
import { norm, parseNum } from '@/lib/kalkulacia/format'
import { d } from '@/lib/kalkulacia/desatinne'
import { rozoberPrikaz } from '@/lib/ai/prikaz'
import type { DlazdicaPrikazu, KartaZPrikazu, KusyPrikazu, NastavPrikazu, NavrhPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { jednotkaPrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { naPresnost } from '@/lib/operacie'
import { normalizujText, rovnakyTvar, slova, velkymZaciatok, vsetkySlova, vyznamneSlova, zhodaSlova, zvysokTextu } from './slova'

export type { DlazdicaPrikazu, KartaZPrikazu, KusyPrikazu, NastavPrikazu }

/** Obrazovka, na ktorej je panel otvorený (`obrazovkaZCesty`). */
export type ObrazovkaAgenta = 'zakazky' | 'zakazka' | 'konfiguratory' | 'vymery' | 'skladanie' | 'ponuka' | 'sprava' | 'ucet' | 'ina'

export type SkriptPrikazu = { id: string; nazov: string; frazy: readonly string[] }
export type KonfiguratorPrikazu = { kod: string; nazov: string; zapnuty: boolean }
/*
 * Dlaždica práce otvoreného dynamického konfigurátora (Skladanie) – `DlazdicaPrikazu` z
 * `lib/konfigurator/dynamicky/prace.ts`: pravidlo „pridaj / zapni <práca>“ (kolo k11), `vec` = kusy po miestnostiach
 * (kolo k14: počet a „do <miestnosť>“), `kusy` = kusová dlaždica; kolo k15: vec bez miesta, tvary, zvyčajné počty.
 */

/**
 * Rýchly štart otvoreného dynamického konfigurátora: frázy agenta (kolo k17, `RychlyStart.frazy`) a názov, ktorý je na
 * karte – od kola k19 (S1) je aj on frázou štartu.
 */
export type StartPrikazu = { id: string; nazov: string; frazy: readonly string[] }

/**
 * Pôvodná položka otvoreného modulu (kolo k19, S2): riadok bez kľúča konfigurátora (zákazka spred dynamického
 * konfigurátora, položka z AI) – id, názov a množstvo tak, ako ich ukazuje zoznam Pôvodné položky. Kolo k20 (B6):
 * `katalog` = položka cenníka riadku (riadok s položkou cenníka dlaždice je istá zhoda „odober <dlaždica>“).
 */
export type PovodnaPrikazu = { id: string; predmet: string; mnozstvo?: string; katalog?: string | null }

/**
 * Pôvodné položky, na ktoré sedí časť „odober …“ (kolo k19, S2): `cast` ako ju používateľ napísal (aj s „všetky“ – ten
 * istý text ako pri dlaždiciach), `vec` bez „všetky“; `ids` = riadky, ktorých názov obsahuje všetky slová veci (pri
 * miestnosti v príkaze iba tie, ktoré ju tiež menujú); `bezMiestnosti` = riadky s vecou, ktoré miestnosť z príkazu
 * nemenujú (pôvodné položky nie sú po miestnostiach); `vsetky` = príkaz povedal „všetky“; `dlazdica` = časť sedí aj
 * na dlaždicu konfigurátora (v rozpočte je alebo nie – rozhodne vykonanie). Kolo k20 (B6): `iste` = riadky s položkou
 * cenníka dlaždice, na ktorú časť sedí (istá zhoda – aj keď slovo v názve riadku nie je, „parapety“ = „Demontáž
 * parapetných dosiek“); `naDlazdici` = časť sedí na dlaždicu otvoreného konfigurátora (aj mimo rozpočtu, aj na viac) –
 * zhoda iba slovom sa vtedy neodoberie sama, ponúkne sa čipmi.
 */
export type CastPovodnych = { cast: string; vec: string; ids: string[]; bezMiestnosti?: string[]; vsetky?: true; dlazdica?: string; iste?: string[]; naDlazdici?: true }

/** Miestnosť otvorenej zákazky (pravidlo „pridaj umývadlo do kúpeľne“). */
export type MiestnostZakazkyPrikazu = { kod: string; nazov: string }

/** Cieľ prechodu („ponuka“, „cenník“ …): adresa a slová, ktorými sa dá pomenovať. */
export type CielPrechodu = { kluc: string; nazov: string; href: string; slova: readonly string[] }

export type KontextPrikazu = {
  obrazovka: ObrazovkaAgenta
  /** je aktívna zákazka (konfigurátory, miestnosti, uloženie zákazky ako skriptu) */
  vZakazke: boolean
  /** aktívne skripty, ktoré rola smie spúšťať (Čitateľ žiadne) */
  skripty: readonly SkriptPrikazu[]
  /** konfigurátory aktívnej zákazky */
  konfiguratory: readonly KonfiguratorPrikazu[]
  /** názvy šablón miestností zo Správy (rozpoznanie „obývačka 4x5“) */
  miestnosti: readonly string[]
  /** ciele prechodov, ktoré rola vidí */
  ciele: readonly CielPrechodu[]
  /** dlaždice prác otvoreného dynamického konfigurátora (iba Skladanie s definíciou) */
  dlazdice?: readonly DlazdicaPrikazu[]
  /** miestnosti otvorenej zákazky v poradí (koncovka „do / v <miestnosť>“ pri veciach, kolo k14) */
  miestnostiZakazky?: readonly MiestnostZakazkyPrikazu[]
  /**
   * kolo k17 (J-N1-7): kód otvoreného dynamického konfigurátora – jeho názov nesúperí s jeho dlaždicami („pridaj
   * radiátor“ v Batérie / sanita / … / radiátory pridá radiátor, nepýta sa „práca, alebo konfigurátor?“)
   */
  otvoreny?: string
  /** kolo k17 (U18): rýchle štarty otvoreného konfigurátora s frázami („kúpeľňa so sprchou“, „réžia podľa zákazky“) */
  starty?: readonly StartPrikazu[]
  /**
   * kolo k18 (R1): parametre dlaždíc otvoreného konfigurátora pre „zmeň … na …“ (`zmenyPrikazu` v
   * `lib/agent/upravy.ts` – voľby aj vlastné voľby zákazky, čísla s jednotkou, MJ dlaždice na kusy / s ručným množstvom)
   */
  zmeny?: readonly DlazdicaZmenyPrikazu[]
  /** kolo k19 (S2): pôvodné položky otvoreného modulu v poradí zoznamu („odober …“ ich nájde podľa názvu) */
  povodne?: readonly PovodnaPrikazu[]
  /**
   * kolo k20 (B6): položky cenníka hlavného riadku dlaždíc otvoreného konfigurátora (`katalogyDlazdic` v
   * `lib/agent/upravy.ts`) – „odober <dlaždica>“ odoberie najprv pôvodné položky s tou položkou cenníka
   */
  katalogDlazdic?: Readonly<Record<string, readonly string[]>>
  /**
   * kolo k24 (a-B7): súčasti dlaždíc otvoreného konfigurátora (`sucastiDlazdic` v `lib/agent/sucasti.ts`) – „zmeň
   * penetráciu …“, keď vec sedí iba na súčasť („Penetrácia“ v dlaždici Materiál na stierkovanie), povie, kde ju zmeniť
   */
  sucasti?: readonly SucastiDlazdicePrikazu[]
}

/** Súčasti dlaždice pre „zmeň …“ (kolo k24, a-B7): dlaždica, id jej kroku (odkaz Otvoriť) a názvy súčastí. */
export type SucastiDlazdicePrikazu = { id: string; nazov: string; krok: string; zapnuta: boolean; sucasti: readonly string[] }

/** Voľba parametra pre „zmeň … na …“ (kolo k18): id, názov a krátky názov, ako ich vidí rozpočtár. */
export type VolbaZmenyPrikazu = { id: string; nazov: string; kratko: string | null }

/** Parameter dlaždice pre „zmeň … na …“ (kolo k18): voľby (`volby`) alebo číslo s jednotkou (`jednotka`). */
export type ParameterZmenyPrikazu = { id: string; nazov: string; volby?: readonly VolbaZmenyPrikazu[]; jednotka?: string }

/** Dlaždica pre „zmeň … na …“ (kolo k18): parametre a MJ dlaždice na kusy / s ručným množstvom („nastav na 5 hodín“). */
export type DlazdicaZmenyPrikazu = { id: string; parametre: readonly ParameterZmenyPrikazu[]; mj?: string }

/**
 * Čím časť príkazu zúži, čo sa odoberie alebo zmení (kolo k18): karta (`karta` – „laminát“, „plafoniéru“) alebo voľba
 * parametra veci (`parameter` + `volba` – „nerezový drez“, „podomietkovú batériu“).
 */
export type VolbaCasti = { karta: string } | { parameter: string; volba: string }

/** Miesta príkazu „odober / zmeň …“ (kolo k18): kódy miestností zákazky, všade (`vsetky`), null = príkaz ich nepovedal. */
export type MiestaUpravy = readonly string[] | 'vsetky' | null

/** Časť príkazu „odober …“ (kolo k18): dlaždica, voľba, ktorou sa zúži, počet (null = všetky) a časť, ako ju napísal. */
export type CastOdobratia = { id: string; volba: VolbaCasti | null; pocet: number | null; cast: string }

/**
 * Cieľ zmeny (kolo k18): voľba parametra (aj karty) alebo číslo – číselný parameter veci (`parameter`) alebo MJ dlaždice
 * na kusy / s ručným množstvom (`parameter: null` – „dohľad nastav na 5 hodín“).
 */
export type CielZmeny = { druh: 'volba'; dlazdica: string; parameter: string; volba: string } | { druh: 'cislo'; dlazdica: string; parameter: string | null; hodnota: Cislo }

/** Miestnosť z príkazu: názov ako ho používateľ napísal (veľké začiatočné písmeno), rozmery v m. */
export type MiestnostPrikazu = { nazov: string; dlzka: Cislo; sirka: Cislo; vyska: Cislo | null }

/** Texty Ponuky, ktoré agent vie pripraviť (`/api/ai/generuj`). */
export type TypTextu = 'text_ponuky' | 'email' | 'zhrnutie_zmien'

const TEXTY: { typ: TypTextu; re: RegExp }[] = [
  { typ: 'text_ponuky', re: /^(?:napis\s+|priprav\s+|navrhni\s+)?(?:text|uvodny\s+text|sprievodny\s+text)\s+(?:k\s+|do\s+)?ponuky$/ },
  { typ: 'email', re: /^(?:napis\s+|priprav\s+|navrhni\s+)?(?:sprievodny\s+)?(?:e\s?-?\s?mail|mail)(?:\s+(?:klientovi|pre\s+klienta|k\s+ponuke|s\s+ponukou))?$/ },
  { typ: 'zhrnutie_zmien', re: /^(?:napis\s+|priprav\s+|ukaz\s+)?(?:zhrnutie|prehlad)\s+zmien(?:\s+(?:oproti\s+)?(?:minulej|predchadzajucej|poslednej)\s+verzii)?$/ },
]

/** Text Ponuky podľa príkazu („text ponuky“, „e-mail klientovi“, „zhrnutie zmien“). */
export function textPrikazu(text: string): TypTextu | null {
  const n = normalizujText(text).replace(/[.,]+$/, '')
  return TEXTY.find((t) => t.re.test(n))?.typ ?? null
}

export type Rozpoznanie =
  | { druh: 'prazdny' }
  | { druh: 'skript'; skriptId: string }
  | { druh: 'vyberSkriptu'; skriptIds: string[] }
  /** cieľový príkaz konfigurátora („zaokrúhli predaj na 9 000 €“) – vykoná server poradcu bez AI */
  | { druh: 'ciel' }
  | { druh: 'ulozitSkript'; nazov: string | null }
  | { druh: 'novaZakazka'; nazov: string }
  /** „nová zákazka <dlhý popis>“ → AI sprievodca s predvyplneným popisom */
  | { druh: 'sprievodca'; popis: string }
  | { druh: 'otvor'; hladanie: string }
  | { druh: 'prechod'; ciel: CielPrechodu }
  /** `nejasne` = časť príkazu sedí rovnako na viac konfigurátorov („elektro“) – panel sa opýta čipmi, nič nehádá */
  | { druh: 'konfiguratory'; zapnut: string[]; vypnut: string[]; nenajdene: string[]; nejasne: { cast: string; kody: string[] }[] }
  | { druh: 'miestnosti'; miestnosti: MiestnostPrikazu[] }
  /**
   * „pridaj / zapni <práca>“ v Skladaní dynamického konfigurátora (kolo k11): dlaždice na zapnutie ako klik, už
   * zapnuté, nenájdené časti a nejasné časti (rovnako silná zhoda na viac dlaždíc – čipy, nič sa nehádá). Kolo k14:
   * `kusy` = veci (vždy – pridajú kusy aj zapnutej) a vypnuté kusové dlaždice s počtom („pridaj 4 radiátory“, „pridaj
   * umývadlo do kúpeľne“); `pocetNepouzity` = počet pri dlaždici, ktorá sa nepočíta na kusy, alebo pri zapnutej kusovej.
   * Kolo k15: `bezMiesta` = vec bez predvoleného miesta bez miestnosti v príkaze („pridaj 4 zásuvky“) – nič sa nehádá,
   * panel sa opýta čipmi miestností zákazky + „Inde“ (`cast` = časť príkazu tak, ako ju používateľ napísal)
   */
  | {
      druh: 'dlazdice'
      zapnut: string[]
      uzZapnute: string[]
      nenajdene: string[]
      /**
       * kolo k22 (A3): `pred` / `za` = počet alebo číslo s jednotkou pred názvom a za ním („2 hodiny“ v „pridaj 2 hodiny
       * kontroly“) – čip práce ho zopakuje („pridaj 2 hodiny Murárske práce“), aby sa číslo nestratilo
       */
      nejasne: { cast: string; ids: string[]; pred?: string; za?: string }[]
      kusy?: KusyPrikazu[]
      pocetNepouzity?: { id: string; dovod: 'nieKusy' | 'zapnuta' }[]
      bezMiesta?: { id: string; pocet: number | null; cast: string }[]
      /**
       * kolo k16: karty dlaždice s kartami volieb („pridaj laminát do obývačky a spálne“, „pridaj podlahu do izieb“) –
       * voľba a kam; bez miestnosti (`miestnosti: null`) sa panel opýta čipmi miestností a návrhov „Naraz:“
       */
      karty?: KartaZPrikazu[]
      /**
       * kolo k17 (J-N6-6): číslo s jednotkou MJ dlaždice („pridaj dohľad pri osádzaní okien 3 hodiny“, „pridaj dopravu
       * 150 km“) – vypnutá sa zapne s týmto číslom, zapnutá ho pripočíta (kolo k22 A3 – „pridaj“ vždy pridáva)
       */
      nastavit?: NastavPrikazu[]
      /**
       * kolo k22 (C4): dlaždice, ktoré sa nerátajú po miestnostiach (kusy, ručné množstvo, rozmer – `DlazdicaPrikazu.kusy`,
       * `rucne`, `bezMiest`), pri ktorých príkaz povedal miestnosť („pridaj stavebné púzdro do kuchyne“) – pridajú sa bez
       * nej a veta to povie
       */
      bezMiestnosti?: string[]
    }
  /**
   * „podlaha ako pokládka“ (kolo k16) – fráza prepojenia dlaždice (`Prepojenie.frazy`): to isté ako pás návrhu
   * z iného konfigurátora (`pridajPodlaPrepojenia`)
   */
  | { druh: 'prepojenie'; dlazdica: string; krok?: string }
  /**
   * „kúpeľňa so sprchou“, „réžia podľa zákazky“, „doplň réžiu“ (kolo k17, U18) – fráza rýchleho štartu
   * (`RychlyStart.frazy`) = klik na štart; štart „Podľa zákazky“ v konfigurátore, ktorý už niečo má, = doplnenie
   */
  | { druh: 'start'; start: string }
  /** „pridaj podložku a lišty“ (kolo k16) – fráza odporúčania kroku (`Odporucanie.frazy`) = klik na odporúčanie */
  | { druh: 'odporucanie'; dlazdica: string; krok: string }
  /**
   * kolo k18 (R1): „odober radiátor zo spálne“, „odober 2 zásuvky z kuchyne“, „vypni sušičku“, „zruš búracie práce“
   * (aj „odstráň“, „daj preč“) – iba Skladanie dynamického konfigurátora. `casti` = dlaždice, ktoré v rozpočte sú
   * (jednoznačne), `mimo` = dlaždice, ktoré sa našli, ale v rozpočte nie sú; `nejasne` = rovnako silná zhoda na viac
   * zapnutých dlaždíc (čipy); `bezMiestnosti` = text za predložkou, ktorý nie je miestnosť zákazky. Čo sa odoberie
   * (miesta, otázka čipmi pri viacerých miestach), rozhodne vykonanie nad voľbami (`odoberZPrikazu`).
   */
  | {
      druh: 'odobrat'
      casti: CastOdobratia[]
      miestnosti: MiestaUpravy
      mimo: string[]
      nenajdene: string[]
      nejasne: { cast: string; ids: string[] }[]
      bezMiestnosti?: string
      /** kolo k19 (S2): časti, na ktoré sedia pôvodné položky modulu (iba keď ich kontext má a niečo sedí) */
      povodne?: CastPovodnych[]
    }
  /** „odober všetky pôvodné položky“ (kolo k19, S2) = tlačidlo „Odobrať všetky“ v zozname Pôvodné položky */
  | { druh: 'odobratPovodne' }
  /**
   * kolo k18 (R1): „zmeň batériu v kúpeľni na podomietkovú“, „laminát v obývačke zmeň na vinyl“, „dohľad nastav na
   * 5 hodín“ (aj „prepni … na“). `cast` / `na` = čo a na čo, ako to používateľ napísal; `ciel` = jednoznačná voľba alebo
   * číslo; `moznosti` = rovnako silné voľby (čipy); `dlazdice` = zapnuté dlaždice, na ktoré sedí `cast` (bez cieľa =
   * voľba sa nenašla); `mimo` = názov dlaždice, ktorá sa našla, ale v rozpočte nie je; `zdroj` = voľba, ktorú `cast`
   * povedala („laminát“ – iba výskyty s ňou). Výskyty a miesta rozhodne vykonanie (`zmenZPrikazu`).
   */
  | {
      druh: 'zmenit'
      cast: string
      na: string
      miestnosti: MiestaUpravy
      dlazdice: string[]
      zdroj: VolbaCasti | null
      ciel: CielZmeny | null
      moznosti: CielZmeny[]
      mimo: string | null
      bezMiestnosti?: string
      /**
       * kolo k19 (C7): `cast` sedí iba na voľbu alebo parameter vecí, ktoré v rozpočte nie sú („čerpadielko“, „výkon“) –
       * názvy tých vecí (veta povie, že ide o ich voľbu, nie o samostatnú vec)
       */
      volbaVeci?: string[]
      /**
       * kolo k24 (a-B7): `cast` nesedí na žiadnu dlaždicu, iba na súčasť dlaždíc („penetráciu“ – Penetrácia v Materiáli
       * na stierkovanie) – názov súčasti a dlaždice s ňou (zapnuté najprv); veta povie, kde ju zmeniť, a „Otvoriť“
       */
      sucast?: { nazov: string; dlazdice: { id: string; nazov: string; krok: string }[] }
    }
  /**
   * „vyplň zvyčajné počty“ (kolo k15) – iba Skladanie definície so zvyčajnými počtami: `miestnosti` = menované
   * miestnosti zákazky (kódy), null = všetky prázdne; `nenajdene` = text za „do / v“, ktorý nesedí na miestnosť zákazky
   */
  | { druh: 'zvycajne'; miestnosti: string[] | null; nenajdene: string | null }
  /**
   * Skladanie dynamického konfigurátora: celý príkaz sedí na prácu (dlaždicu) aj na konfigurátor („pridaj dlažbu“ =
   * práca Dlažba aj konfigurátor Batérie / sanita / obklad / dlažba …) – panel sa opýta čipmi, nič nehádá. `zvysok` =
   * čo používateľ napísal za slovesom; čip príkaz zopakuje so slovom „prácu“ alebo „konfigurátor“. Kolo k18:
   * `odobrat` = príkaz odoberá („odober dlažbu“ – čipy „odober prácu …“ / „vypni konfigurátor …“).
   */
  | { druh: 'pracaCiKonfigurator'; zvysok: string; dlazdice: string[]; konfiguratory: string[]; odobrat?: true }
  /** text pre klienta v Ponuke (text ponuky, sprievodný e-mail – AI; zhrnutie zmien – bez AI) */
  | { druh: 'text'; typ: TypTextu }
  /** pravidlo platí iba v zákazke (konfigurátory, miestnosti, uloženie ako skript) */
  | { druh: 'mimoZakazky'; co: 'konfiguratory' | 'miestnosti' | 'ulozitSkript' }
  | { druh: 'nic' }

// ---------------------------------------------------------------------------------------------------------------
// Skripty
// ---------------------------------------------------------------------------------------------------------------

/** Slovesá na začiatku, ktoré iba hovoria „spusti skript“ („spusti Kúpeľňu“, „skript Kúpeľňa“). */
const SPUSTI = new Set(['spusti', 'spustit', 'pouzi', 'pouzit', 'skript', 'skriptom', 'urob', 'sprav', 'daj'])

/** Slovesá pravidiel – text, ktorý nimi začína, berie skript iba pri presnej zhode. */
const SLOVESA_PRAVIDIEL = new Set([
  'zapni', 'zapnut', 'vypni', 'vypnut', 'otvor', 'otvorit', 'nova', 'novu', 'zaloz', 'uloz', 'ulozit', 'chod', 'prejdi', 'zobraz', 'ukaz', 'pridaj', 'odober',
  // kolo k18 (R1): odobratie a zmena v Skladaní
  'odobrat', 'odstran', 'odstranit', 'zrus', 'zrusit', 'zmen', 'zmenit', 'nastav', 'nastavit', 'prepni', 'prepnut',
])

/** Text pre porovnanie so skriptom: bez úvodného „spusti / skript“. */
function textSkriptu(text: string): string[] {
  const s = slova(text)
  let i = 0
  while (i < s.length - 1 && SPUSTI.has(s[i] as string)) i++
  return s.slice(i)
}

/**
 * Skripty, ktoré text spúšťa: presná zhoda s názvom alebo frázou má prednosť; inak všetky významné slová frázy sú
 * v krátkom texte (najviac o dve slová dlhšom) – a vtedy iba frázy s najviac zhodnými slovami.
 */
export function skriptyPrikazu(text: string, skripty: readonly SkriptPrikazu[]): string[] {
  const t = textSkriptu(text)
  const spojene = t.join(' ')
  if (spojene === '') return []
  // fráza aj text bez úvodného „spusti / daj …“ – fráza uložená z príkazu („daj svietidlám prirážku“) sa zhoduje sama so sebou
  const presne = skripty.filter((s) => [s.nazov, ...s.frazy].some((f) => textSkriptu(f).join(' ') === spojene)).map((s) => s.id)
  if (presne.length > 0) return presne
  if (SLOVESA_PRAVIDIEL.has(slova(text)[0] ?? '')) return []
  const vyznamne = t.filter((x) => vyznamneSlova(x).length > 0)
  let najlepsie = 0
  const podlaPoctu = new Map<string, number>()
  for (const s of skripty) {
    for (const f of [s.nazov, ...s.frazy]) {
      const fs = vyznamneSlova(f)
      if (fs.length === 0 || vyznamne.length > fs.length + 2 || !vsetkySlova(fs, vyznamne)) continue
      podlaPoctu.set(s.id, Math.max(podlaPoctu.get(s.id) ?? 0, fs.length))
      najlepsie = Math.max(najlepsie, fs.length)
    }
  }
  return [...podlaPoctu].filter(([, n]) => n === najlepsie).map(([id]) => id)
}

/**
 * Skripty, ktorých názov alebo fráza obsahuje všetky významné slová krátkeho textu („kúpeľňa“ → „Kúpeľňa komplet“,
 * „Kúpeľňa malá“) – iba ponuka na výber, skript sa sám nespustí. Slová kratšie ako 4 znaky sa nerátajú.
 */
export function skriptyCiastocne(text: string, skripty: readonly SkriptPrikazu[]): string[] {
  const t = textSkriptu(text).filter((x) => x.length >= 4 && vyznamneSlova(x).length > 0)
  if (t.length === 0 || t.length > 3) return []
  return skripty.filter((s) => [s.nazov, ...s.frazy].some((f) => vsetkySlova(t, vyznamneSlova(f)))).map((s) => s.id)
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlá
// ---------------------------------------------------------------------------------------------------------------

const RE_ULOZ = /^(?:uloz|ulozit|uloz\s+mi)\s+(?:(?:tuto\s+|celu\s+)?zakazku\s+)?(?:ako|do|za)\s+skript(?:u)?\b/

/** Viac slov alebo veta = popis pre sprievodcu, nie názov zákazky. */
const SLOV_POPISU = 6

function novaZakazka(text: string, n: string): Rozpoznanie | null {
  const m = /^(?:nova|novu|zaloz|zalozit|vytvor|vytvorit)\s+(?:novu\s+)?zakazk[aauy]\b/.exec(n)
  if (!m) return null
  const pocet = m[0].split(' ').length
  let zvysok = zvysokTextu(text, pocet)
  const zPopisu = /^z\s+popisu\b/.exec(normalizujText(zvysok))
  if (zPopisu) zvysok = zvysokTextu(zvysok, 2)
  const slovZvysku = zvysok.split(/\s+/).filter(Boolean).length
  if (zPopisu || slovZvysku >= SLOV_POPISU) return zvysok ? { druh: 'sprievodca', popis: zvysok } : { druh: 'novaZakazka', nazov: '' }
  return { druh: 'novaZakazka', nazov: zvysok }
}

const VYPLN_PRECHODU = /^(?:chod|chodte|prejdi|prejdite|zobraz|ukaz|otvor|otvorit|na|do|mi|stranku|obrazovku|krok)\s+/

/** Cieľ prechodu podľa textu („ponuka“, „choď na cenník“, „otvor skripty“). */
export function cielPrechodu(text: string, ciele: readonly CielPrechodu[]): CielPrechodu | null {
  let t = normalizujText(text).replace(/[.,]+$/, '')
  for (let i = 0; i < 4; i++) t = t.replace(VYPLN_PRECHODU, '')
  t = t.trim()
  if (t === '') return null
  return ciele.find((c) => c.slova.some((s) => normalizujText(s) === t)) ?? null
}

const RE_KONFIGURATORY = /^(zapni|zapnut|zapnite|pridaj|pridat|pridajte|vypni|vypnut|vypnite|odober|odobrat|odstran)\s+(?:(?:aj\s+)?(?:konfiguratory|konfigurator)\s+)?(.+)$/
const VYPINA = new Set(['vypni', 'vypnut', 'vypnite', 'odober', 'odobrat', 'odstran'])

/** Sila zhody slova príkazu so slovom názvu: 3 rovnaké, 2 začiatok slova, 1 iná koncovka, 0 nič. */
function silaZhody(prikaz: string, nazov: string): number {
  if (prikaz === nazov) return 3
  if (prikaz.length >= 3 && nazov.startsWith(prikaz)) return 2
  return zhodaSlova(prikaz, nazov) ? 1 : 0
}

/**
 * Kandidáti (konfigurátory, dlaždice prác), na ktorých názov sedí časť príkazu (každé slovo časti je začiatkom slova
 * názvu alebo rovnaký základ). Pri viacerých vyhrá najsilnejšia zhoda (rovnaké slovo pred inou koncovkou, prvé slovo
 * názvu navyše): „batérie“ = „Batérie / sanita …“, nie „Drez, batéria …“; „stavbu“ ostane oboje (Stavba – práca aj
 * materiál); „priečky“ = „Priečky“ pred „Nové priečky“. `vynechat` = slová, ktoré iba hovoria, čo je to za vec.
 */
function najsilnejsieZhody(cast: string, kandidati: readonly { kluc: string; nazov: string }[], vynechat: ReadonlySet<string>): string[] {
  const hladane = vyznamneSlova(cast).filter((s) => !vynechat.has(s))
  if (hladane.length === 0) return []
  const skore = kandidati.flatMap((k) => {
    const slovaNazvu = vyznamneSlova(k.nazov)
    let spolu = 0
    for (const h of hladane) {
      let najlepsie = 0
      slovaNazvu.forEach((s, i) => (najlepsie = Math.max(najlepsie, silaZhody(h, s) * 2 + (i === 0 && silaZhody(h, s) > 0 ? 1 : 0))))
      if (najlepsie === 0) return []
      spolu += najlepsie
    }
    return [{ kluc: k.kluc, spolu }]
  })
  const max = Math.max(0, ...skore.map((x) => x.spolu))
  return [...new Set(skore.filter((x) => x.spolu === max).map((x) => x.kluc))]
}

const SLOVA_KONFIGURATORA = new Set(['konfigurator', 'konfiguratory'])

function konfiguratoryCasti(cast: string, konfiguratory: readonly KonfiguratorPrikazu[]): string[] {
  return najsilnejsieZhody(
    cast,
    konfiguratory.map((k) => ({ kluc: k.kod, nazov: k.nazov })),
    SLOVA_KONFIGURATORA,
  )
}

/**
 * Časti príkazu oddelené čiarkou, „a“, „aj“, „+“, „plus“, „i“ (čiarka medzi číslicami je desatinná – „7,5 m“, kolo k17).
 * Spojka je celé slovo aj v texte s diakritikou (kolo k19: `\b` je iba pre ASCII – „sušičku“ sa delilo na „suš“ a „čku“,
 * „kúpeľňa“ na „kúpeľň“; normalizovaný text sa delí rovnako ako doteraz).
 */
function castiPrikazu(text: string): string[] {
  return text
    .split(/\s*(?:(?<!\d),|,(?!\d)|;|\+|(?<![\p{L}\p{N}_])(?:a|aj|plus|i)(?![\p{L}\p{N}_]))\s*/u)
    .map((c) => c.trim())
    .filter(Boolean)
}

function konfiguratory(n: string, k: KontextPrikazu): Rozpoznanie | null {
  const m = RE_KONFIGURATORY.exec(n)
  if (!m) return null
  const vypnut = VYPINA.has(m[1] as string)
  const casti = castiPrikazu(m[2] as string)
  const najdene: string[] = []
  const nenajdene: string[] = []
  const nejasne: { cast: string; kody: string[] }[] = []
  for (const c of casti) {
    const kody = konfiguratoryCasti(c, k.konfiguratory)
    if (kody.length === 0) nenajdene.push(c)
    else if (kody.length > 1) nejasne.push({ cast: c, kody })
    else if (!najdene.includes(kody[0] as string)) najdene.push(kody[0] as string)
  }
  if (najdene.length === 0 && nejasne.length === 0) return null
  if (!k.vZakazke) return { druh: 'mimoZakazky', co: 'konfiguratory' }
  return { druh: 'konfiguratory', zapnut: vypnut ? [] : najdene, vypnut: vypnut ? najdene : [], nenajdene, nejasne }
}

const RE_DLAZDICE = /^(?:zapni|zapnut|zapnite|pridaj|pridat|pridajte)\s+(?:(?:aj\s+)?(?:pracu|prace|dlazdicu|dlazdice)\s+)?(.+)$/
const SLOVA_PRACE = new Set(['praca', 'pracu', 'prace', 'dlazdica', 'dlazdicu', 'dlazdice'])

/** Čísla slovom na začiatku časti príkazu („pridaj dve umývadlá“) – bez diakritiky. */
const CISLA_SLOVOM: Readonly<Record<string, number>> = { jeden: 1, jedna: 1, jedno: 1, dva: 2, dve: 2, tri: 3, styri: 4, pat: 5, sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10 }
const RE_POCET = /^(\d{1,4})\s*(x|×|ks|kus|kusy|kusov|h|hod|hodina|hodiny|hodin|hodinu)?\s+(.+)$/

/**
 * Počet na začiatku časti („4 radiatory“, „dve umyvadla“, kolo k17 aj s hodinami – „3 hodiny tieniacej techniky“)
 * a zvyšok; `jednotka` = trieda jednotky (`jednotkaPrikazu`, „hod“), keď ju príkaz povedal a nie je „ks“; bez počtu null.
 */
function pocetCasti(c: string): { pocet: number; zvysok: string; jednotka: string | null } | null {
  const m = RE_POCET.exec(c)
  if (m) {
    const j = m[2] === undefined || m[2] === 'x' || m[2] === '×' ? null : jednotkaPrikazu(m[2])
    return Number(m[1]) >= 1 ? { pocet: Number(m[1]), zvysok: m[3] as string, jednotka: j === 'ks' ? null : j } : null
  }
  const s = /^(\S+)\s+(.+)$/.exec(c)
  const n = s ? CISLA_SLOVOM[s[1] as string] : undefined
  return s && n !== undefined ? { pocet: n, zvysok: s[2] as string, jednotka: null } : null
}

/** Číslo s jednotkou za názvom („dohlad pri osadzani okien 3 hodiny“, „kuchynsku linku 3,6 m“, „dopravu 150 km“). */
const RE_CISLO_ZA = /^(.+?)\s+(\d{1,5}(?:[.,]\d{1,3})?)\s*(h|hod|hodina|hodiny|hodin|hodinu|km|m|bm|meter|metre|metrov|metra|m2|m²)$/

/** Číslo s jednotkou za názvom časti (kolo k17 – J-N6-6, N5 A-1): zvyšok, kanonické číslo (> 0) a trieda jednotky; inak null. */
function cisloZaNazvom(c: string): { zvysok: string; hodnota: Cislo; jednotka: string } | null {
  const m = RE_CISLO_ZA.exec(c)
  if (!m) return null
  const hodnota = parseNum((m[2] as string).replace(',', '.'))
  const j = jednotkaPrikazu(m[3] as string)
  if (hodnota === null || j === null || !d(hodnota).gt(0) || d(hodnota).gt('9999')) return null
  return { zvysok: m[1] as string, hodnota: naPresnost(hodnota, 'mnozstvo'), jednotka: j }
}

/** Predložky pred miestnosťou („do kúpeľne“, „v kuchyni“, „vo WC“, „na chodbu“). */
const PREDLOZKY_MIESTA = new Set(['do', 'v', 'vo', 'na', 'k', 'ku'])

/** Najväčší rozdiel dĺžky slov pri voľnejšej zhode (kolo k24 a-B7 – „penetráciu“ 10 znakov nie je „pena“ 4). */
const ROZDIEL_VOLNEJSEJ = 2

/**
 * Voľnejšia zhoda slova (miestnosti a veci, kolo k14): ako `zhodaSlova`, krátke slová aj s inou poslednou hláskou
 * („izby“ – „izba“, „vaňu“ – „vaňa“, „celého“ – „celý“). Pre konfigurátory a práce 01 / 02 ostáva `zhodaSlova`. Kolo k24
 * (a-B7): iná koncovka iba pri slovách podobnej dĺžky – slovo príkazu ani názvu nie je dlhšie o viac ako 2 znaky (inak
 * by krátky názov „pena“ sedel na každé slovo, ktoré začína „pen…“).
 */
export function zhodaVolnejsia(prikaz: string, nazov: string): boolean {
  if (zhodaSlova(prikaz, nazov)) return true
  const n = Math.min(prikaz.length, nazov.length)
  if (Math.abs(prikaz.length - nazov.length) > ROZDIEL_VOLNEJSEJ) return false
  return n >= 3 && prikaz.slice(0, n - 1) === nazov.slice(0, n - 1)
}

/**
 * Miestnosti zákazky z textu za predložkou („kupelne“, „obyvacky a spalne“, „kupelni a vo wc“): každá časť musí sedieť
 * na práve jednu miestnosť – všetky slová časti aj všetky významné slová názvu („kúpeľne“ = Kúpeľňa, nie Kúpeľňa 2);
 * inak null (nič sa nehádá).
 */
function miestnostiTextu(text: string, miestnosti: readonly MiestnostZakazkyPrikazu[]): string[] | null {
  const kody: string[] = []
  const zhodyMiestnosti = (hladane: readonly string[]) =>
    miestnosti.filter((m) => {
      const n = vyznamneSlova(m.nazov)
      return n.length > 0 && hladane.every((h) => n.some((x) => zhodaVolnejsia(h, x))) && n.every((x) => hladane.some((h) => zhodaVolnejsia(h, x)))
    })
  for (const c of castiPrikazu(text)) {
    const s = slova(c)
    while (s.length > 0 && PREDLOZKY_MIESTA.has(s[0] as string)) s.shift()
    const hladane = s.filter((x) => vyznamneSlova(x).length > 0)
    if (hladane.length === 0) return null
    let zhody = zhodyMiestnosti(hladane)
    // „do miestnosti Obývačka“ (čip otázky kam, príklad pod poľom – kolo k15): názov miestnosti v 1. páde
    if (zhody.length === 0 && hladane.length > 1 && SLOVO_MIESTNOSTI.has(hladane[0] as string)) zhody = zhodyMiestnosti(hladane.slice(1))
    if (zhody.length !== 1) return null
    const kod = (zhody[0] as MiestnostZakazkyPrikazu).kod
    if (!kody.includes(kod)) kody.push(kod)
  }
  return kody.length > 0 ? kody : null
}

/** Slovo „miestnosť“ pred názvom miestnosti („do miestnosti Kuchyňa“). */
const SLOVO_MIESTNOSTI = new Set(['miestnosti', 'miestnost'])

/** Koncovka bez miestnosti („pridaj 4 zásuvky inde“ – čip „Inde“ otázky kam, kolo k15). */
const SLOVA_INDE = new Set(['inde'])

/** „do všetkých miestností“, „do každej miestnosti“ (bez predložky). */
const VSETKY_MIESTNOSTI = new Set(['vsetkych miestnosti', 'kazdej miestnosti', 'vsetky miestnosti'])

/** Kam z koncovky príkazu: miestnosti veci (kolo k14, k15) alebo návrh „Naraz:“ dlaždice s kartami (kolo k16). */
type MiestaPrikazu = KusyPrikazu['miestnosti'] | { naraz: string }

/** Predložky pred návrhom „Naraz:“ („do izieb“, „v celom byte …“, „pre izby“ – čip otázky kam, kolo k16). */
const PREDLOZKY_NAVRHU = new Set([...PREDLOZKY_MIESTA, 'pre'])

/**
 * Slová koncovky sedia na návrh „Naraz:“ (kolo k16): na jeho text alebo niektorý tvar (`slova` – „izieb“, „celý byt
 * okrem kúpeľne a WC“) slovo po slove voľnejšou zhodou („v celom byte“ = „celý byt“). Vráti id návrhu, inak null.
 */
function navrhKoncovky(s: readonly string[], navrhy: readonly NavrhPrikazu[]): string | null {
  for (const n of navrhy) {
    for (const tvar of [n.text, ...n.slova]) {
      const t = slova(tvar)
      if (t.length > 0 && t.length === s.length && t.every((x, i) => zhodaVolnejsia(s[i] as string, x))) return n.id
    }
  }
  return null
}

/**
 * Koncovka „do / v / vo / na <miestnosti zákazky>“ (kolo k14, iba veci): najskoršia predložka, za ktorou sú iba
 * miestnosti zákazky, text čipu návrhu niektorej veci („do každej miestnosti s oknom“) alebo všetky miestnosti. Vráti
 * počet slov pred predložkou a kde; inak null. Kolo k16 (dlaždica s kartami): aj návrh „Naraz:“ – s predložkou
 * („do izieb“, „pre izby“) aj bez nej („ako pokládka v Stavbe – práca“); bez kariet sa nič nemení.
 */
function koncovkaMiestnosti(s: readonly string[], k: KontextPrikazu): { hlava: number; miestnosti: MiestaPrikazu } | null {
  const navrhy = (k.dlazdice ?? []).flatMap((d) => (d.vec?.navrh ? [vyznamneSlova(d.vec.navrh).filter((x) => !PREDLOZKY_MIESTA.has(x)).join(' ')] : []))
  // kolo k17 (U18): ďalšie tvary koncovky návrhu veci (`NavrhMnozstva.slova` – „podla okien“, „do kazdej izby“)
  const slovaNavrhu = (k.dlazdice ?? []).flatMap((d) => (d.vec?.navrh ? (d.vec.slova ?? []).map((x) => slova(x).join(' ')) : []))
  const narazy = (k.dlazdice ?? []).flatMap((d) => d.karty?.navrhy ?? [])
  if (s.length > 1 && SLOVA_INDE.has(s.at(-1) as string)) return { hlava: s.length - 1, miestnosti: 'inde' }
  for (let i = 1; i < s.length; i++) {
    if (slovaNavrhu.includes(s.slice(i).join(' '))) return { hlava: i, miestnosti: 'navrh' }
    if (narazy.length > 0) {
      const bez = navrhKoncovky(s.slice(i), narazy)
      if (bez) return { hlava: i, miestnosti: { naraz: bez } }
      const sPredlozkou = PREDLOZKY_NAVRHU.has(s[i] as string) && i < s.length - 1 ? navrhKoncovky(s.slice(i + 1), narazy) : null
      if (sPredlozkou) return { hlava: i, miestnosti: { naraz: sPredlozkou } }
    }
    if (i >= s.length - 1 || !PREDLOZKY_MIESTA.has(s[i] as string)) continue
    const za = s.slice(i + 1).join(' ')
    if (navrhy.includes(vyznamneSlova(za).join(' '))) return { hlava: i, miestnosti: 'navrh' }
    if (VSETKY_MIESTNOSTI.has(za)) return { hlava: i, miestnosti: 'vsetky' }
    const kody = miestnostiTextu(za, k.miestnostiZakazky ?? [])
    if (kody) return { hlava: i, miestnosti: kody }
  }
  return null
}

type Dlazdice = Extract<Rozpoznanie, { druh: 'dlazdice' }>

/** Veci, na ktorých názov (alebo tvar – kolo k15) sedia všetky významné slová časti voľnejšou zhodou („vaňu“ = Vaňa). */
function zhodyVeci(cast: string, dlazdice: readonly DlazdicaPrikazu[]): string[] {
  const hladane = vyznamneSlova(cast).filter((s) => !SLOVA_PRACE.has(s))
  if (hladane.length === 0) return []
  return dlazdice.filter((d) => d.vec && [d.nazov, ...(d.vec.tvary ?? []), ...(d.frazy ?? [])].some((n) => hladane.every((h) => vyznamneSlova(n).some((x) => zhodaVolnejsia(h, x))))).map((d) => d.id)
}

/**
 * Názvy dlaždíc pre zhodu: názov a pri veci s tvarmi aj tvary („zásuvka / zásuvky / zásuviek“, „internetová zásuvka …“
 * – kolo k15); kľúč je id dlaždice (`najsilnejsieZhody` vráti každú raz).
 */
function kandidatiDlazdic(dlazdice: readonly DlazdicaPrikazu[]): { kluc: string; nazov: string }[] {
  // kolo k17 (U18): aj ďalšie mená dlaždice z definície (`Dlazdica.frazy` – „gauč“, „dohľad pri oknách“)
  return dlazdice.flatMap((d) => [{ kluc: d.id, nazov: d.nazov }, ...(d.vec?.tvary ?? []).map((t) => ({ kluc: d.id, nazov: t })), ...(d.frazy ?? []).map((f) => ({ kluc: d.id, nazov: f }))])
}

/**
 * Karta časti príkazu (kolo k16 – dlaždica s kartami volieb, 05 Podlaha): slová, ktoré pomenúvajú samotnú dlaždicu
 * („podlahu“), sa pri ďalších slovách iba vynechajú („vinylovú podlahu“ = Vinyl); sama dlaždica = predvolená karta
 * („pridaj podlahu“ – veta povie ktorá). Ostatné slová musia sedieť na názov alebo krátky názov práve jednej karty
 * (`najsilnejsieZhody`). Inak null – časť ide k ostatným dlaždiciam ako doteraz („podložku“ = Podložka pod podlahu).
 */
function kartaCasti(c: string, dlazdice: readonly DlazdicaPrikazu[]): Omit<KartaZPrikazu, 'miestnosti' | 'cast'> | null {
  const hladane = vyznamneSlova(c).filter((s) => !SLOVA_PRACE.has(s))
  if (hladane.length === 0) return null
  const najdene: Omit<KartaZPrikazu, 'miestnosti' | 'cast'>[] = []
  for (const d of dlazdice) {
    if (!d.karty) continue
    const nazov = vyznamneSlova(d.nazov)
    const zvysok = hladane.filter((h) => !nazov.some((x) => zhodaVolnejsia(h, x)))
    if (zvysok.length === 0) {
      if (d.karty.predvolena !== null) najdene.push({ id: d.id, volba: d.karty.predvolena, predvolena: true })
      continue
    }
    const kandidati = d.karty.volby.flatMap((v) => [{ kluc: v.id, nazov: v.nazov }, ...(v.kratko ? [{ kluc: v.id, nazov: v.kratko }] : [])])
    for (const volba of bezRemizy(zvysok, najsilnejsieZhody(zvysok.join(' '), kandidati, SLOVA_PRACE), kandidati)) najdene.push({ id: d.id, volba, predvolena: false })
  }
  return najdene.length === 1 ? (najdene[0] as Omit<KartaZPrikazu, 'miestnosti' | 'cast'>) : null
}

/**
 * Remíza medzi voľbami (kolo k17 – „plafoniéru“ = „Plafoniéra LED 10 W“ s krátkym názvom „plafoniéra“ aj „Plafoniéra LED
 * 30 W“ s „veľká plafoniéra“): vyhrá jediná voľba, ktorej názov alebo krátky názov má práve tie slová, čo príkaz (bez
 * slov navyše); inak ostáva remíza (nič sa nehádá). Jediná zhoda = bez zmeny.
 */
function bezRemizy(hladane: readonly string[], zhody: string[], kandidati: readonly { kluc: string; nazov: string }[]): string[] {
  if (zhody.length < 2) return zhody
  const presne = [...new Set(kandidati.filter((x) => zhody.includes(x.kluc)).filter((x) => {
    const n = vyznamneSlova(x.nazov)
    return n.length === hladane.length && hladane.every((h, i) => zhodaVolnejsia(h, n[i] as string))
  }).map((x) => x.kluc))]
  return presne.length === 1 ? presne : zhody
}

/** Miesta koncovky pre kartu (kolo k16): kódy, všetky, návrh „Naraz:“ alebo nič; miesto veci („navrh“, „inde“) = nesedí. */
function miestaKarty(m: MiestaPrikazu): KartaZPrikazu['miestnosti'] | undefined {
  if (m === null || m === 'vsetky' || Array.isArray(m)) return m
  if (typeof m === 'object' && 'naraz' in m) return m
  return undefined
}

/**
 * Voľba veci povedaná v príkaze (kolo k17, `ParameterCeny.vPrikaze` – „pridaj klimatizáciu 3,5 kW“, „pridaj nerezový
 * drez“, „pridaj balkónové dvere“): slová, ktoré nesedia na názov veci, musia sedieť na názov alebo krátky názov práve
 * jednej voľby (`najsilnejsieZhody`). Časť s názvom veci má prednosť; časť iba s voľbou platí, keď ju má jediná vec
 * (viac vecí = nejasné). Inak null – časť ide ďalej ako doteraz.
 */
function volbaVeciCasti(c: string, dlazdice: readonly DlazdicaPrikazu[]): { id: string; volby: Record<string, string> } | { nejasne: string[] } | null {
  const hladane = vyznamneSlova(c).filter((s) => !SLOVA_PRACE.has(s))
  if (hladane.length === 0) return null
  const sNazvom: { id: string; volby: Record<string, string> }[] = []
  const bezNazvu: { id: string; volby: Record<string, string> }[] = []
  for (const d of dlazdice) {
    const volby = d.vec?.volby ?? []
    if (volby.length === 0) continue
    const nazvy = [d.nazov, ...(d.vec?.tvary ?? []), ...(d.frazy ?? [])].flatMap((n) => vyznamneSlova(n))
    const zvysok = hladane.filter((h) => !nazvy.some((x) => zhodaVolnejsia(h, x)))
    if (zvysok.length === 0) continue
    const kandidati = volby.flatMap((o) => [{ kluc: `${o.parameter}\u0000${o.id}`, nazov: o.nazov }, ...(o.kratko ? [{ kluc: `${o.parameter}\u0000${o.id}`, nazov: o.kratko }] : [])])
    const zhody = bezRemizy(zvysok, najsilnejsieZhody(zvysok.join(' '), kandidati, SLOVA_PRACE), kandidati)
    if (zhody.length !== 1) continue
    const [parameter, volba] = (zhody[0] as string).split('\u0000') as [string, string]
    ;(zvysok.length < hladane.length ? sNazvom : bezNazvu).push({ id: d.id, volby: { [parameter]: volba } })
  }
  if (sNazvom.length === 1) return sNazvom[0] as { id: string; volby: Record<string, string> }
  if (sNazvom.length > 1) return { nejasne: sNazvom.map((x) => x.id) }
  if (bezNazvu.length === 1) return bezNazvu[0] as { id: string; volby: Record<string, string> }
  return bezNazvu.length > 1 ? { nejasne: bezNazvu.map((x) => x.id) } : null
}

/**
 * Časti príkazu „pridaj …“ → dlaždice (`najsilnejsieZhody`); časť bez zhody skúsi počet na začiatku („4 radiátory“ –
 * kolo k14). Vec ide vždy do `kusy` (aj zapnutá – pridá kusy) s miestnosťami koncovky; vypnutá kusová dlaždica
 * s počtom tiež; inde sa počet nepoužije (`pocetNepouzity`). `veci` = všetky časti sú jednoznačné veci (kolo k16 aj
 * karty), ktorým koncovka sedí. Kolo k16: karta dlaždice s kartami volieb (`kartaCasti`) má prednosť pred dlaždicami.
 *
 * Kolo k17: karta veci (svietidlá) = vec s voľbou karty („pridaj 3 bodové do kuchyne“); číslo s jednotkou MJ dlaždice
 * na kusy alebo s ručným množstvom („… 3 hodiny“, „3 h …“, „dopravu 150 km“) → `nastavit`; číslo s jednotkou
 * číselného parametra veci („kuchynskú linku 3,6 m“) → voľba výskytu; voľba veci v príkaze (`vPrikaze`).
 */
function castiDlazdic(text: string, povodne: readonly string[], k: KontextPrikazu, miestnosti: MiestaPrikazu): { r: Dlazdice; veci: boolean } {
  const dlazdice = k.dlazdice ?? []
  const kandidati = kandidatiDlazdic(dlazdice)
  const r: Dlazdice = { druh: 'dlazdice', zapnut: [], uzZapnute: [], nenajdene: [], nejasne: [] }
  const kusy: KusyPrikazu[] = []
  const karty: KartaZPrikazu[] = []
  const bezMiesta: NonNullable<Dlazdice['bezMiesta']> = []
  const pocetNepouzity: NonNullable<Dlazdice['pocetNepouzity']> = []
  const nastavit: NastavPrikazu[] = []
  const bezMiestnosti: string[] = []
  // vec bez predvoleného miesta bez miestnosti v príkaze: v zákazke s miestnosťami sa nehádá – otázka kam (kolo k15)
  const pytatSa = miestnosti === null && (k.miestnostiZakazky?.length ?? 0) > 0
  const naraz = miestnosti !== null && typeof miestnosti === 'object' && 'naraz' in miestnosti
  // kolo k22 (C4): miestnosť pri dlaždici, ktorá sa po miestnostiach neráta (kusy, ručné množstvo, rozmer – tvar
  // definície), koncovku nezhodí – dlaždica sa pridá bez miestnosti a veta to povie
  const sMiestnostami = Array.isArray(miestnosti) || miestnosti === 'vsetky'
  const neratanePoMiestnostiach = (d: DlazdicaPrikazu) => sMiestnostami && !d.vec && !d.karty && (d.kusy === true || d.rucne === true || d.bezMiest === true)
  /** dlaždica bez vecí pri koncovke: tá, čo sa po miestnostiach neráta, koncovku nezhodí (zapamätá sa pre vetu) */
  const neVec = (d: DlazdicaPrikazu) => {
    if (!neratanePoMiestnostiach(d)) veci = false
    else if (!bezMiestnosti.includes(d.id)) bezMiestnosti.push(d.id)
  }
  let veci = true
  const casti = castiPrikazu(text)
  // časti tak, ako ich používateľ napísal (s diakritikou) – do viet a otázky nad čipmi
  const ako = (i: number, c: string) => (povodne.length === casti.length ? (povodne[i] as string) : c)
  /** vec s voľbami (karta veci, voľba v príkaze, číslo parametra) → kusy, alebo otázka kam */
  const pridajVec = (id: string, pocet: number | null, cast: string, volby?: Record<string, HodnotaParametraPrikazu>) => {
    const d = dlazdice.find((x) => x.id === id) as DlazdicaPrikazu
    if (d.vec?.bezMiesta && pytatSa) bezMiesta.push({ id, pocet, cast })
    else kusy.push({ id, pocet, miestnosti: miestnosti as KusyPrikazu['miestnosti'], ...(volby && Object.keys(volby).length > 0 ? { volby } : {}) })
  }
  for (const [i, c0] of casti.entries()) {
    // číslo s jednotkou za názvom (kolo k17) – najprv bez neho; keď ho dlaždica nevie použiť, časť sa číta celá
    const za = cisloZaNazvom(c0)
    const c = za ? za.zvysok : c0
    // karta (kolo k16) – pri karte veci aj s počtom na začiatku („3 bodové“, kolo k17)
    const pocetKarty = pocetCasti(c)
    let karta = kartaCasti(c, dlazdice)
    let pocetK: number | null = null
    if (!karta && pocetKarty) {
      const x = kartaCasti(pocetKarty.zvysok, dlazdice)
      if (x && dlazdice.find((y) => y.id === x.id)?.vec) [karta, pocetK] = [x, pocetKarty.pocet]
    }
    const dKarty = karta ? dlazdice.find((y) => y.id === karta?.id) : undefined
    if (karta && dKarty?.vec?.parameterKariet) {
      // karta veci (kolo k17): kusy s voľbou karty do miestností koncovky; „Naraz:“ pri nej nie je (K9)
      if (naraz || miestnosti === 'navrh') {
        veci = false
        continue
      }
      const volby: Record<string, HodnotaParametraPrikazu> = { [dKarty.vec.parameterKariet]: karta.volba }
      const cislo = za ? cisloVeci(dKarty, za) : null
      if (za && !cislo) {
        veci = false
        r.nenajdene.push(ako(i, c0))
        continue
      }
      pridajVec(karta.id, pocetK, ako(i, c0), { ...volby, ...(cislo ?? {}) })
      continue
    }
    if (karta && !za) {
      const m = miestaKarty(miestnosti)
      if (m === undefined) veci = false
      else karty.push({ ...karta, miestnosti: m, cast: ako(i, c0) })
      continue
    }
    // návrh „Naraz:“ (kolo k16) patrí iba karte – pri inej časti koncovka nesedí
    if (naraz) {
      veci = false
      continue
    }
    let ids = najsilnejsieZhody(c, kandidati, SLOVA_PRACE)
    let pocet: number | null = null
    let jednotka: string | null = null
    /** počet pred názvom tak, ako ho príkaz povedal („2 hodiny“) – čip nejasnej práce ho zopakuje (kolo k22 A3) */
    let pred: string | null = null
    if (ids.length === 0) {
      const p = pocetCasti(c)
      const sPoctom = p ? najsilnejsieZhody(p.zvysok, kandidati, SLOVA_PRACE) : []
      if (p && sPoctom.length > 0) [ids, pocet, jednotka, pred] = [sPoctom, p.pocet, p.jednotka, c.slice(0, c.length - p.zvysok.length).trim()]
    }
    // vec s krátkym názvom v inom páde („pridaj vaňu“) – voľnejšia zhoda iba medzi vecami
    if (ids.length === 0) {
      const p = pocetCasti(c)
      ids = zhodyVeci(c, dlazdice)
      if (ids.length === 0 && p) [ids, pocet, jednotka] = [zhodyVeci(p.zvysok, dlazdice), p.pocet, p.jednotka]
      if (ids.length === 0) [pocet, jednotka] = [null, null]
    }
    // voľba veci povedaná v príkaze (kolo k17, K8 – posledné): „klimatizáciu 3,5 kW“, „nerezový drez“
    let volbyVeci: Record<string, HodnotaParametraPrikazu> | undefined
    if (ids.length === 0) {
      const p = pocetCasti(c)
      const v = volbaVeciCasti(c, dlazdice) ?? (p ? volbaVeciCasti(p.zvysok, dlazdice) : null)
      if (v && 'nejasne' in v) ids = v.nejasne
      else if (v) {
        ids = [v.id]
        volbyVeci = v.volby
        if (!volbaVeciCasti(c, dlazdice) && p) pocet = p.pocet
      }
    }
    if (ids.length !== 1) {
      veci = false
      if (ids.length === 0) r.nenajdene.push(ako(i, c0))
      else {
        // kolo k22 (A3): počet pred názvom a číslo za ním ostanú pri čipe („pridaj 2 hodiny Murárske práce“)
        const zaText = za ? c0.slice(za.zvysok.length).trim() : null
        r.nejasne.push({ cast: ako(i, c0), ids, ...(pocet !== null && pred ? { pred } : {}), ...(zaText ? { za: zaText } : {}) })
      }
      continue
    }
    const id = ids[0] as string
    const d = dlazdice.find((x) => x.id === id) as DlazdicaPrikazu
    if (za) {
      // číslo s jednotkou za názvom: číselný parameter veci („3,6 m“), MJ dlaždice na kusy / ručnej („3 hodiny“)
      const cislo = d.vec ? cisloVeci(d, za) : null
      if (cislo) {
        pridajVec(id, pocet, ako(i, c0), { ...(volbyVeci ?? {}), ...cislo })
        continue
      }
      if (!d.vec && (d.kusy || d.rucne) && d.mj !== undefined && jednotkaPrikazu(d.mj) === za.jednotka && pocet === null && (d.rucne || celeCislo(za.hodnota))) {
        neVec(d)
        if (!nastavit.some((x) => x.id === id)) nastavit.push({ id, hodnota: za.hodnota })
        continue
      }
      veci = false
      r.nenajdene.push(ako(i, c0))
      continue
    }
    if (d.vec) {
      pridajVec(id, pocet, ako(i, c0), volbyVeci)
      continue
    }
    neVec(d)
    // počet s jednotkou MJ dlaždice na začiatku („3 hodiny tieniacej techniky“, kolo k17) – ako za názvom
    if (pocet !== null && jednotka !== null && d.kusy && d.mj !== undefined && jednotkaPrikazu(d.mj) === jednotka) {
      if (!nastavit.some((x) => x.id === id)) nastavit.push({ id, hodnota: String(pocet) })
      continue
    }
    if (pocet !== null && d.kusy && !d.zapnuta) {
      if (!kusy.some((x) => x.id === id)) kusy.push({ id, pocet, miestnosti: null })
      continue
    }
    const ciel = d.zapnuta ? r.uzZapnute : r.zapnut
    if (!ciel.includes(id)) ciel.push(id)
    if (pocet !== null && !pocetNepouzity.some((x) => x.id === id)) pocetNepouzity.push({ id, dovod: d.kusy ? 'zapnuta' : 'nieKusy' })
  }
  if (kusy.length > 0) r.kusy = kusy
  if (pocetNepouzity.length > 0) r.pocetNepouzity = pocetNepouzity
  if (bezMiesta.length > 0) r.bezMiesta = bezMiesta
  if (karty.length > 0) r.karty = karty
  if (nastavit.length > 0) r.nastavit = nastavit
  if (bezMiestnosti.length > 0) r.bezMiestnosti = bezMiestnosti
  return { r, veci: veci && kusy.length + karty.length + bezMiestnosti.length > 0 }
}

/** Hodnota voľby z príkazu (id voľby alebo kanonické číslo). */
type HodnotaParametraPrikazu = string

/** Kusová dlaždica dostane z príkazu iba celé kusy („3 hodiny“, nie „2,5 hodiny“). */
function celeCislo(hodnota: Cislo): boolean {
  return d(hodnota).isInteger()
}

/** Číslo s jednotkou → číselný parameter veci s tou jednotkou (prvý taký), inak null. */
function cisloVeci(d: DlazdicaPrikazu, za: { hodnota: Cislo; jednotka: string }): Record<string, HodnotaParametraPrikazu> | null {
  const p = (d.vec?.cisla ?? []).find((x) => jednotkaPrikazu(x.jednotka) === za.jednotka)
  return p ? { [p.id]: za.hodnota } : null
}

/**
 * „pridaj / zapni <práca>“ (kolo k11) – iba v Skladaní dynamického konfigurátora: každá časť príkazu sedí na dlaždicu
 * prác rovnako ako na konfigurátor (`najsilnejsieZhody`); rovnako silná zhoda na viac dlaždíc = nejasné (čipy), časť
 * bez zhody = nenájdená. Nič nenájdené → null (ďalšie pravidlá, AI). Čo spraviť, keď príkaz sedí aj na konfigurátor,
 * rozhoduje `pracaAleboKonfigurator`.
 *
 * Kolo k14 (veci): počet na začiatku časti („pridaj 4 radiátory“) a koncovka „do / v / vo <miestnosť zákazky>“
 * („pridaj umývadlo do kúpeľne“, „pridaj wc a umývadlo do kúpeľne“) – koncovka platí, iba keď sú všetky časti pred
 * ňou veci; inak sa príkaz číta celý ako doteraz („pridaj nivelizáciu do kúpeľne“ = AI).
 */
function dlazdice(t: string, n: string, k: KontextPrikazu): Rozpoznanie | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice || k.dlazdice.length === 0) return null
  const m = RE_DLAZDICE.exec(n)
  if (!m) return null
  const zvysok = m[1] as string
  const slovaZvysku = zvysok.split(' ')
  const uvod = n.split(' ').length - slovaZvysku.length
  const povodny = zvysokTextu(t, uvod)
  const povodneSlova = povodny.split(/\s+/)
  const kon = koncovkaMiestnosti(slovaZvysku, k)
  if (kon) {
    const hlava = slovaZvysku.slice(0, kon.hlava).join(' ')
    const povodnaHlava = povodneSlova.length === slovaZvysku.length ? povodneSlova.slice(0, kon.hlava).join(' ') : hlava
    const x = castiDlazdic(hlava, castiPrikazu(povodnaHlava), k, kon.miestnosti)
    if (x.veci) return x.r
  }
  const { r } = castiDlazdic(zvysok, castiPrikazu(povodny), k, null)
  if (r.zapnut.length + r.uzZapnute.length + r.nejasne.length + (r.kusy?.length ?? 0) + (r.bezMiesta?.length ?? 0) + (r.karty?.length ?? 0) + (r.nastavit?.length ?? 0) === 0) return null
  return r
}

/** Úvodné slovesá frázy agenta („pridaj podložku a lišty“, „sprav podlahu ako pokládku“) – fráza ich nemá. */
const RE_UVOD_FRAZY = /^(?:pridaj|pridat|pridajte|daj|dajte|dopln|doplnte|zapni|zapnite|sprav|urob|navrhni)\s+(?:mi\s+)?(?:aj\s+)?/

/** Text príkazu ako fráza: normalizovaný, bez interpunkcie na konci a bez úvodného slovesa. */
function textFrazy(n: string): string {
  return n.replace(/[.,]+$/, '').replace(RE_UVOD_FRAZY, '').trim()
}

const rovnakaFraza = (t: string, f: string) => slova(f).join(' ') === t

/**
 * Frázy dlaždíc otvoreného dynamického konfigurátora (kolo k16, iba Skladanie): prepojenie na iný konfigurátor
 * („podlaha ako pokládka“, „podlaha podľa stavby“ – `Prepojenie.frazy`) a odporúčanie kroku („pridaj podložku
 * a lišty“ – `Odporucanie.frazy`). Celý príkaz (bez úvodného slovesa) sa musí zhodovať s frázou; inak null.
 *
 * Kolo k17: prepojenie veci bez kariet („predmety podľa zdravotechniky“) = pás prepojenia za krok tej dlaždice
 * (`krok`); fráza rýchleho štartu („kúpeľňa so sprchou“, „réžia podľa zákazky“ – `RychlyStart.frazy`) = klik na štart.
 */
function frazaDlazdice(n: string, k: KontextPrikazu): Rozpoznanie | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice) return null
  // celý príkaz alebo príkaz bez úvodného slovesa (fráza sama môže slovesom začínať)
  const texty = [...new Set([slova(textFrazy(n)).join(' '), slova(n).join(' ')])].filter((t) => t !== '')
  const sedi = (frazy: readonly string[] | undefined) => (frazy ?? []).some((f) => texty.some((t) => rovnakaFraza(t, f)))
  const prepojenie = k.dlazdice.find((d) => sedi(d.karty?.frazy))
  if (prepojenie) return { druh: 'prepojenie', dlazdica: prepojenie.id, ...(prepojenie.krokPrepojenia ? { krok: prepojenie.krokPrepojenia } : {}) }
  const prepojenieVeci = k.dlazdice.find((d) => sedi(d.prepojenie?.frazy))
  if (prepojenieVeci?.prepojenie) return { druh: 'prepojenie', dlazdica: prepojenieVeci.id, krok: prepojenieVeci.prepojenie.krok }
  const odporucanie = k.dlazdice.find((d) => sedi(d.odporucanie?.frazy))
  if (odporucanie?.odporucanie) return { druh: 'odporucanie', dlazdica: odporucanie.id, krok: odporucanie.odporucanie.krok }
  const start = (k.starty ?? []).find((x) => sedi(x.frazy))
  if (start) return { druh: 'start', start: start.id }
  return null
}

/** Slovo na začiatku, ktoré iba hovorí „spusti štart“ (kolo k19, S1): „spusti“, „daj“; za ním „štart“ / „rýchly štart“. */
const UVOD_STARTU = new Set(['spusti', 'spustit', 'spustite', 'daj', 'dajte'])

/** Rovnaký názov: tie isté významné slová v tom istom poradí, každé v tom istom alebo inom tvare (`rovnakyTvar`). */
function rovnakyNazov(a: readonly string[], b: readonly string[]): boolean {
  return a.length > 0 && a.length === b.length && a.every((x, i) => rovnakyTvar(x, b[i] as string))
}

/**
 * Názov rýchleho štartu ako fráza (kolo k19, S1 – „obývačka a spálňa“, „spusti Háčiky do chodby a kúpeľne“): celý názov
 * z karty po normalizácii (bez diakritiky, veľkosti, spojok a predložiek; slová aj v inom páde), voliteľne s „spusti“ /
 * „daj“ / „štart“ na začiatku. Časť názvu nestačí. Štart, ktorého názov je zároveň názvom dlaždice (aj tvar, ďalšie
 * meno, karta) alebo konfigurátora, sa názvom nespustí – platí doterajšie správanie (otvorený konfigurátor nesúperí,
 * k17). Volá sa až po frázach z definície (fráza > názov > ostatné pravidlá); rovnaký názov viacerých štartov = nič.
 */
function startPodlaNazvu(n: string, k: KontextPrikazu): Rozpoznanie | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice || !k.starty || k.starty.length === 0) return null
  let s = slova(n)
  if (s.length > 1 && UVOD_STARTU.has(s[0] as string)) s = s.slice(1)
  if (s.length > 2 && s[0] === 'rychly' && s[1] === 'start') s = s.slice(2)
  else if (s.length > 1 && s[0] === 'start') s = s.slice(1)
  const text = vyznamneSlova(s.join(' '))
  const zhody = k.starty.filter((x) => rovnakyNazov(text, vyznamneSlova(x.nazov)))
  if (zhody.length !== 1) return null
  const start = zhody[0] as StartPrikazu
  const nazov = vyznamneSlova(start.nazov)
  const ine = [
    ...k.dlazdice.flatMap((d) => [d.nazov, ...(d.vec?.tvary ?? []), ...(d.frazy ?? []), ...(d.karty?.volby ?? []).flatMap((v) => [v.nazov, ...(v.kratko ? [v.kratko] : [])])]),
    ...k.konfiguratory.map((x) => x.nazov),
  ]
  if (ine.some((x) => rovnakyNazov(nazov, vyznamneSlova(x)))) return null
  return { druh: 'start', start: start.id }
}

/**
 * „vyplň zvyčajné počty“ (kolo k15) – aj „vyplniť / navrhni / daj (mi) zvyčajné / obvyklé počty“, „vyplň zvyčajnými
 * počtami“, voliteľne „do / v / vo / pre <miestnosti zákazky>“; nad normalizovaným textom.
 */
const RE_ZVYCAJNE = /^(?:vypln|vyplnte|vyplnit|navrhni|navrhnite|daj|dajte)\s+(?:mi\s+)?(?:(?:zvycajne|obvykle)\s+pocty|(?:zvycajnymi|obvyklymi)\s+poctami)(?:\s+(?:do|v|vo|pre)\s+(.+))?$/

/**
 * „vyplň zvyčajné počty“ – iba v Skladaní definície, ktorá má veci mriežky so zvyčajnými počtami (inde príkaz nesedí –
 * ďalšie pravidlá, AI). Menované miestnosti zákazky → ich kódy; „do všetkých miestností“ ani nič = všetky prázdne;
 * text, ktorý nesedí na miestnosť zákazky, sa vráti v `nenajdene` (nič sa nehádá, nič sa nevyplní).
 */
function zvycajnePocty(t: string, n: string, k: KontextPrikazu): Rozpoznanie | null {
  const m = RE_ZVYCAJNE.exec(n.replace(/[.,]+$/, ''))
  if (!m) return null
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !(k.dlazdice ?? []).some((d) => d.vec?.zvycajne)) return null
  const za = m[1]
  if (za === undefined || VSETKY_MIESTNOSTI.has(za)) return { druh: 'zvycajne', miestnosti: null, nenajdene: null }
  const kody = miestnostiTextu(za, k.miestnostiZakazky ?? [])
  if (kody) return { druh: 'zvycajne', miestnosti: kody, nenajdene: null }
  return { druh: 'zvycajne', miestnosti: null, nenajdene: zvysokTextu(t, n.split(' ').length - za.split(' ').length) || za }
}

/** Príkaz výslovne povedal, čo myslí: „zapni konfigurátor podlahy“, „pridaj prácu dlažba“. */
const RE_VYSLOVNE_KONFIGURATOR = /^\S+\s+(?:aj\s+)?(?:konfiguratory|konfigurator)\s/
const RE_VYSLOVNE_PRACA = /^\S+\s+(?:aj\s+)?(?:pracu|prace|dlazdicu|dlazdice)\s/
/** „vypni …“ – v otvorenom konfigurátore bez dlaždice v rozpočte vypne konfigurátor (kolo k19, fáza C) */
const RE_VYPNI = /^(?:vypni|vypnut|vypnite)\s/

type Konfiguratory = Extract<Rozpoznanie, { druh: 'konfiguratory' }>

/**
 * Skladanie dynamického konfigurátora, príkaz „pridaj / zapni …“ sedí na konfigurátor aj na prácu (dlaždicu):
 * 1. príkaz to povedal slovom („konfigurátor“, „prácu“) → to;
 * 2. iba jedno z pravidiel vysvetlí všetky časti príkazu („pridaj dlažbu a maľbu“ = dve práce, „zapni dlažbu
 *    a elektroinštaláciu“ = dva konfigurátory) → to;
 * 3. obe vysvetlia celý príkaz („pridaj dlažbu“, „zapni podlahy“) → otázka čipmi (`pracaCiKonfigurator`);
 * 4. obe iba časť → konfigurátory ako pred kolom k11 (veta povie, čo sa nenašlo).
 */
function pracaAleboKonfigurator(t: string, n: string, konf: Konfiguratory, dl: Dlazdice): Rozpoznanie {
  if (RE_VYSLOVNE_KONFIGURATOR.test(n)) return konf
  if (RE_VYSLOVNE_PRACA.test(n)) return dl
  const celyKonf = konf.nenajdene.length === 0
  const celyDl = dl.nenajdene.length === 0
  if (celyDl && !celyKonf) return dl
  if (!celyKonf || !celyDl) return konf
  return {
    druh: 'pracaCiKonfigurator',
    zvysok: zvysokTextu(t, 1),
    dlazdice: [...new Set([...dl.zapnut, ...dl.uzZapnute, ...(dl.kusy ?? []).map((x) => x.id), ...(dl.bezMiesta ?? []).map((x) => x.id), ...(dl.karty ?? []).map((x) => x.id), ...(dl.nastavit ?? []).map((x) => x.id), ...dl.nejasne.flatMap((x) => x.ids)])],
    konfiguratory: [...new Set([...konf.zapnut, ...konf.nejasne.flatMap((x) => x.kody)])],
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Odobratie a zmena (kolo k18, R1) – „odober radiátor zo spálne“, „zmeň batériu v kúpeľni na podomietkovú“
// ---------------------------------------------------------------------------------------------------------------

/** Slovesá odobratia (bez diakritiky) – „odober“, „odstráň“, „zruš“, „vypni“, „daj preč“; voliteľne „prácu“. */
const RE_ODOBER = /^(?:odober|odobrat|odoberte|odstran|odstranit|odstrante|zrus|zrusit|zruste|vypni|vypnut|vypnite|(?:daj|dajte)\s+prec)\s+(?:(?:aj\s+)?(?:pracu|prace|dlazdicu|dlazdice)\s+)?(.+)$/
/** „daj radiátor preč“ */
const RE_DAJ_PREC = /^(?:daj|dajte)\s+(?:(?:pracu|dlazdicu)\s+)?(.+)\s+prec$/
const SLOVESA_ZMENY = 'zmen|zmenit|zmente|nastav|nastavit|nastavte|prepni|prepnut|prepnite'
/** „zmeň batériu v kúpeľni na podomietkovú“ – sloveso na začiatku, cieľ za posledným „na“ */
const RE_ZMENA_SPREDU = new RegExp(`^(?:${SLOVESA_ZMENY})\\s+(?:(?:pracu|dlazdicu)\\s+)?(.+)\\s+na\\s+(.+)$`)
/** „laminát v obývačke zmeň na vinyl“, „dohľad nastav na 5 hodín“ – sloveso v strede */
const RE_ZMENA_V_STREDE = new RegExp(`^(.+?)\\s+(?:${SLOVESA_ZMENY})\\s+na\\s+(.+)$`)

/** Predložky pred miestnosťou pri odobratí a zmene („zo spálne“, „v kúpeľni“, „na chodbe“). */
const PREDLOZKY_UPRAVY = new Set(['z', 'zo', 'v', 'vo', 'na', 'do', 'k', 'ku'])
/** „zo všetkých miestností“, „z celého bytu“ … (bez predložky); „všade“ ako posledné slovo. */
const VSADE_ZA = new Set([...VSETKY_MIESTNOSTI, 'vsetkych', 'celeho bytu', 'celom byte'])
const SLOVO_VSADE = 'vsade'
/** Slovo na začiatku časti, ktoré hovorí „všetky kusy“ („odober všetky zásuvky z kuchyne“). */
const SLOVA_VSETKY = new Set(['vsetky', 'vsetko', 'vsetkych', 'celu', 'cely', 'cele'])

/** Kam z koncovky odobratia / zmeny: miestnosti, všade, alebo text za predložkou, ktorý miestnosťou zákazky nie je. */
type KoncovkaUpravy = { hlava: number; miestnosti: readonly string[] | 'vsetky' } | { hlava: number; nenajdena: true }

/**
 * Koncovka „z / zo / v / vo / na <miestnosti zákazky>“, „zo všetkých miestností“, „všade“ (kolo k18): najskoršia
 * predložka, za ktorou sú iba miestnosti zákazky. `nenajdena` = posledná predložka, za ktorou je niečo, čo miestnosťou
 * nie je (volajúci ju použije, iba keď bez nej príkaz nesedí – „odober radiátor zo spálne“ v zákazke bez spálne).
 */
function koncovkaUpravy(s: readonly string[], k: KontextPrikazu): KoncovkaUpravy | null {
  if (s.length > 1 && s.at(-1) === SLOVO_VSADE) return { hlava: s.length - 1, miestnosti: 'vsetky' }
  let posledna: number | null = null
  for (let i = 1; i < s.length - 1; i++) {
    if (!PREDLOZKY_UPRAVY.has(s[i] as string)) continue
    const za = s.slice(i + 1).join(' ')
    if (VSADE_ZA.has(za)) return { hlava: i, miestnosti: 'vsetky' }
    const kody = miestnostiTextu(za, k.miestnostiZakazky ?? [])
    if (kody) return { hlava: i, miestnosti: kody }
    posledna = i
  }
  return posledna === null ? null : { hlava: posledna, nenajdena: true }
}

/** Pôvodné slová (s diakritikou), keď sa počet zhoduje s normalizovanými – inak normalizované. */
function povodneSlova(t: string, n: string): { norm: string[]; povodne: string[] } {
  const norm = n.split(' ')
  const povodne = t.trim().split(/\s+/)
  return { norm, povodne: povodne.length === norm.length ? povodne : norm }
}

/** Úsek pôvodného textu podľa indexov normalizovaných slov (bez úvodzoviek na okrajoch). */
function usek(p: { povodne: string[] }, od: number, po: number): string {
  return p.povodne
    .slice(od, po)
    .join(' ')
    .replace(/^[„“"']+|[„“"'.,]+$/g, '')
    .trim()
}

/** Zhoda časti „odober …“ s dlaždicami (ako „pridaj …“ – karta, názov, tvary, voľnejšia zhoda veci, voľba v príkaze). */
function zhodaCastiUpravy(c: string, dlazdice: readonly DlazdicaPrikazu[]): { ids: string[]; volba: VolbaCasti | null } {
  const karta = kartaCasti(c, dlazdice)
  // „podlahu“ (dlaždica s kartami sama) = celá dlaždica, nie predvolená karta
  if (karta) return { ids: [karta.id], volba: karta.predvolena ? null : { karta: karta.volba } }
  const ids = najsilnejsieZhody(c, kandidatiDlazdic(dlazdice), SLOVA_PRACE)
  if (ids.length > 0) return { ids, volba: null }
  const veci = zhodyVeci(c, dlazdice)
  if (veci.length > 0) return { ids: veci, volba: null }
  const v = volbaVeciCasti(c, dlazdice)
  if (v && 'nejasne' in v) return { ids: v.nejasne, volba: null }
  if (v) {
    const [parameter, volba] = Object.entries(v.volby)[0] as [string, string]
    return { ids: [v.id], volba: { parameter, volba } }
  }
  return { ids: [], volba: null }
}

/** Slová, ktoré iba hovoria „pôvodná položka“ („odober pôvodnú položku montáž …“) – pri hľadaní riadku sa vynechajú. */
const SLOVA_POVODNYCH = new Set(['povodna', 'povodnu', 'povodne', 'povodnych', 'polozka', 'polozku', 'polozky', 'poloziek'])

/** Všetky slová `hladane` sú medzi slovami názvu (to isté slovo v inom tvare, celé slová – `rovnakyTvar`). */
const vsetkyVNazve = (hladane: readonly string[], nazov: string) => {
  const s = vyznamneSlova(nazov)
  return hladane.length > 0 && hladane.every((h) => s.some((x) => rovnakyTvar(h, x)))
}

/**
 * Pôvodné položky, ktorých názov obsahuje časť príkazu (kolo k19, S2): všetky významné slová časti (bez „prácu“,
 * „pôvodnú položku“) sú celé slová názvu riadku – bez diakritiky, v inom páde, nie začiatok slova („hadicu“ = „PVC Hadica
 * 16mm …“, „umývačku“ = „Vstavaná umývačka riadu …“). Vráti id riadkov v poradí zoznamu.
 */
export function zhodyPovodnych(cast: string, riadky: readonly PovodnaPrikazu[]): string[] {
  const hladane = vyznamneSlova(cast).filter((s) => !SLOVA_PRACE.has(s) && !SLOVA_POVODNYCH.has(s))
  return riadky.filter((r) => vsetkyVNazve(hladane, r.predmet)).map((r) => r.id)
}

/** Predložky, za ktorými názov riadku už iba spresňuje („škatula na prípravu pod klimatizáciu“). */
const PREDLOZKY = new Set(['na', 'pod', 'pre', 'k', 'ku', 'do', 's', 'so', 'z', 'zo', 'bez', 'od', 'v', 'vo', 'o', 'po', 'za', 'nad', 'pred', 'pri', 'cez', 'medzi', 'u'])

/**
 * Riadok je vec, ktorú rozpočtár menuje (generálka k19): prvé slovo časti je v **hlave** názvu – pred prvou predložkou,
 * pomlčkou, zátvorkou alebo čiarkou („Vstavaná umývačka riadu 45 – Electrolux“ = umývačka; „PVC škatula na prípravu
 * pod klimatizáciu“ ≠ klimatizácia, iba ju spomína). Riadok, ktorý vec iba spomína, sa neodoberie bez výberu čipom.
 */
export function vecVHlaveNazvu(cast: string, predmet: string): boolean {
  const hladane = vyznamneSlova(cast).filter((s) => !SLOVA_PRACE.has(s) && !SLOVA_POVODNYCH.has(s))
  const pred = predmet.split(/\s[–—-]\s|[(,]/)[0] ?? ''
  const slova = pred.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/)
  const koniec = slova.findIndex((s, i) => i > 0 && PREDLOZKY.has(s))
  // stačí prvé slovo veci („chladničku s mrazničkou“, celý názov riadku z čipu) – ďalšie slová smú spresňovať
  const prve = hladane[0]
  return prve !== undefined && vsetkyVNazve([prve], (koniec < 0 ? slova : slova.slice(0, koniec)).join(' '))
}

/**
 * Pôvodné položky časti „odober …“ (kolo k19, S2) a miesta príkazu: pôvodné položky nie sú po miestnostiach – pri
 * miestnosti v príkaze sedia iba riadky, ktoré ju v názve menujú („LED pás kúpeľňa“); ostatné riadky s vecou sú
 * `bezMiestnosti` (nič sa nehádá). Bez pôvodných položiek v kontexte alebo bez zhody null. Kolo k20 (B6): `dlazdice` =
 * dlaždice otvoreného konfigurátora, na ktoré časť sedí – riadky s položkou cenníka niektorej z nich sú `iste` (aj keď
 * slovo v názve riadku nie je) a časť je `naDlazdici`.
 */
function povodneCasti(c: string, cast: string, vsetky: boolean, miestnosti: MiestaUpravy, k: KontextPrikazu, dlazdice: readonly string[]): CastPovodnych | null {
  const riadky = k.povodne ?? []
  if (riadky.length === 0) return null
  const ids = zhodyPovodnych(c, riadky)
  const katalogy = new Set(dlazdice.flatMap((id) => k.katalogDlazdic?.[id] ?? []))
  const iste = katalogy.size > 0 ? riadky.filter((r) => typeof r.katalog === 'string' && katalogy.has(r.katalog)).map((r) => r.id) : []
  if (ids.length === 0 && iste.length === 0) return null
  const vec = vsetky ? cast.split(/\s+/).slice(1).join(' ') : cast
  const zaklad: CastPovodnych = { cast, vec, ids, ...(vsetky ? { vsetky: true as const } : {}), ...(dlazdice.length > 0 ? { naDlazdici: true as const } : {}) }
  if (miestnosti === null || miestnosti === 'vsetky') return { ...zaklad, ...(iste.length > 0 ? { iste } : {}) }
  const nazvy = miestnosti.flatMap((kod) => k.miestnostiZakazky?.find((m) => m.kod === kod)?.nazov ?? [])
  const predmet = (id: string) => riadky.find((r) => r.id === id)?.predmet ?? ''
  const menuje = (id: string) => nazvy.some((n) => vsetkyVNazve(vyznamneSlova(n), predmet(id)))
  const sMiestnostou = ids.filter(menuje)
  const isteSMiestnostou = iste.filter(menuje)
  const bez = [...new Set([...ids, ...iste])].filter((id) => !menuje(id))
  return { ...zaklad, ids: sMiestnostou, ...(isteSMiestnostou.length > 0 ? { iste: isteSMiestnostou } : {}), ...(bez.length > 0 ? { bezMiestnosti: bez } : {}) }
}

/**
 * Časti „odober …“ → dlaždice; `vsetkyNajdene` = každá časť sedí na dlaždicu (koncovka potom platí). Kolo k19 (S2):
 * časť, na ktorú sedia pôvodné položky modulu, je nájdená aj bez dlaždice (`povodne`); časť, ktorá sedí iba na
 * dlaždice mimo rozpočtu (viac rovnako silných), ide k pôvodným položkám namiesto otázky.
 */
function castiOdobratia(
  text: string,
  povodne: readonly string[],
  k: KontextPrikazu,
  miestnosti: MiestaUpravy,
): { r: Omit<Extract<Rozpoznanie, { druh: 'odobrat' }>, 'miestnosti'>; vsetkyNajdene: boolean } {
  const dlazdice = k.dlazdice ?? []
  const casti = castiPrikazu(text)
  const ako = (i: number, c: string) => (povodne.length === casti.length ? (povodne[i] as string) : c)
  const r: Omit<Extract<Rozpoznanie, { druh: 'odobrat' }>, 'miestnosti'> = { druh: 'odobrat', casti: [], mimo: [], nenajdene: [], nejasne: [] }
  let vsetkyNajdene = true
  for (const [i, c0] of casti.entries()) {
    const s = slova(c0)
    const vsetky = s.length > 1 && SLOVA_VSETKY.has(s[0] as string)
    const c = vsetky ? s.slice(1).join(' ') : c0
    let z = zhodaCastiUpravy(c, dlazdice)
    // odoberá sa iba to, čo v rozpočte je: keď najsilnejšia zhoda v rozpočte nie je, rozhodne zhoda medzi zapnutými
    // („odober omietku“ = Stará omietka v zákazke, nie Omietka jadrová z doplnenia k25, ktorá tam nie je – fáza C k25)
    if (z.ids.length > 0 && !z.ids.some((id) => dlazdice.find((d) => d.id === id)?.zapnuta)) {
      const zapnute = zhodaCastiUpravy(c, dlazdice.filter((d) => d.zapnuta))
      if (zapnute.ids.length > 0) z = zapnute
    }
    let pocet: number | null = null
    if (z.ids.length === 0) {
      const p = pocetCasti(c)
      const sPoctom = p ? zhodaCastiUpravy(p.zvysok, dlazdice) : null
      if (p && sPoctom && sPoctom.ids.length > 0) [z, pocet] = [sPoctom, p.pocet]
    }
    const pov = povodneCasti(c, ako(i, c0), vsetky, miestnosti, k, z.ids)
    if (pov) (r.povodne ??= []).push(pov)
    if (z.ids.length === 0) {
      // vec iba medzi pôvodnými položkami (kolo k19): nájdená, odoberie ju vykonanie
      if (pov) continue
      vsetkyNajdene = false
      r.nenajdene.push(ako(i, c0))
      continue
    }
    // odoberá sa iba to, čo v rozpočte je – rovnaká zhoda na viac dlaždíc sa rozhodne zapnutými
    const zapnute = z.ids.filter((id) => dlazdice.find((d) => d.id === id)?.zapnuta)
    if (zapnute.length === 1) {
      r.casti.push({ id: zapnute[0] as string, volba: z.volba, pocet, cast: ako(i, c0) })
      if (pov) pov.dlazdica = zapnute[0] as string
    } else if (zapnute.length > 1) r.nejasne.push({ cast: ako(i, c0), ids: zapnute })
    else if (z.ids.length === 1) {
      r.mimo.push(z.ids[0] as string)
      if (pov) pov.dlazdica = z.ids[0] as string
    } else if (!pov) r.nejasne.push({ cast: ako(i, c0), ids: z.ids })
  }
  return { r, vsetkyNajdene }
}

/**
 * „odober / odstráň / zruš / vypni / daj preč …“ (kolo k18) – iba Skladanie dynamického konfigurátora: časti príkazu
 * sedia na dlaždice ako pri „pridaj“ a koncovka „z / zo / v <miestnosti>“, „všade“ platí, iba keď sú všetky časti pred
 * ňou dlaždice. Nič sa nenašlo → null (konfigurátory, AI).
 */
function odobratie(t: string, n: string, k: KontextPrikazu): Extract<Rozpoznanie, { druh: 'odobrat' }> | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice || k.dlazdice.length === 0) return null
  const ciste = n.replace(/[.,]+$/, '')
  const dajPrec = RE_DAJ_PREC.exec(ciste)
  const m = dajPrec ?? RE_ODOBER.exec(ciste)
  if (!m) return null
  const zvysok = m[1] as string
  const sz = zvysok.split(' ')
  const p = povodneSlova(t.replace(/[.,]+$/, ''), ciste)
  // index prvého slova veci v celom texte („daj radiátor preč“ – za ním je ešte „preč“)
  const uvod = p.norm.length - sz.length - (dajPrec ? 1 : 0)
  const kon = koncovkaUpravy(sz, k)
  const vysledok = (hlava: number, miestnosti: MiestaUpravy, bezMiestnosti?: string) => {
    const x = castiOdobratia(sz.slice(0, hlava).join(' '), castiPrikazu(usek(p, uvod, uvod + hlava)), k, miestnosti)
    return { x, r: { ...x.r, miestnosti, ...(bezMiestnosti ? { bezMiestnosti } : {}) } }
  }
  if (kon && 'miestnosti' in kon) {
    const a = vysledok(kon.hlava, kon.miestnosti)
    if (a.x.vsetkyNajdene) return a.r
  }
  const cely = vysledok(sz.length, null)
  if (cely.x.vsetkyNajdene) return cely.r
  // „odober radiátor zo spálne“ bez spálne v zákazke: veci sedia, miestnosť nie – veta, nič sa nehádá
  if (kon && 'nenajdena' in kon) {
    const b = vysledok(kon.hlava, null, usek(p, uvod + kon.hlava + 1, uvod + sz.length))
    if (b.x.vsetkyNajdene) return b.r
  }
  return cely.r.casti.length + cely.r.mimo.length + cely.r.nejasne.length + (cely.r.povodne?.length ?? 0) > 0 ? cely.r : null
}

/** „odober / zruš / daj preč (všetky) pôvodné položky“ (kolo k19, S2) – nad normalizovaným textom bez bodky na konci. */
const RE_ODOBER_POVODNE =
  /^(?:(?:odober|odobrat|odoberte|odstran|odstranit|odstrante|zrus|zrusit|zruste|vypni|vypnite|(?:daj|dajte)\s+prec)\s+(?:vsetky\s+)?povodne\s+polozky|(?:daj|dajte)\s+(?:vsetky\s+)?povodne\s+polozky\s+prec)$/

/**
 * Niektorá časť „odober …“ sedí na dlaždicu otvoreného konfigurátora (kolo k20, B5): v rozpočte (`casti`), mimo neho
 * (`mimo`), na viac dlaždíc (`nejasne`), alebo na viac dlaždíc mimo rozpočtu pri pôvodných položkách (`naDlazdici`).
 */
function sediNaDlazdicu(odob: Extract<Rozpoznanie, { druh: 'odobrat' }>): boolean {
  return odob.casti.length + odob.mimo.length + odob.nejasne.length > 0 || (odob.povodne ?? []).some((p) => p.naDlazdici === true)
}

/**
 * Presnosť zhody textu s názvom (kolo k18 – odobratie proti konfigurátoru): každé slovo textu musí sedieť na slovo názvu;
 * rovnaké slovo 1000, slovo je začiatkom slova názvu 500 + dĺžka, iná koncovka = dĺžka spoločného začiatku; nesedí = 0.
 */
function presnostZhody(text: string, nazov: string): number {
  const hladane = vyznamneSlova(text)
  const slovaNazvu = vyznamneSlova(nazov)
  if (hladane.length === 0) return 0
  let spolu = 0
  for (const h of hladane) {
    let najlepsie = 0
    for (const x of slovaNazvu) {
      let s = 0
      if (h === x) s = 1000
      else if (h.length >= 3 && x.startsWith(h)) s = 500 + h.length
      else if (zhodaVolnejsia(h, x)) {
        let i = 0
        while (i < h.length && i < x.length && h[i] === x[i]) i++
        s = i
      }
      najlepsie = Math.max(najlepsie, s)
    }
    if (najlepsie === 0) return 0
    spolu += najlepsie
  }
  return spolu
}

/** „60x120“ → „60 × 120“ (formát v cieli zmeny – voľby majú „120 × 60“). */
const formatCiela = (t: string) => t.replace(/(\d)\s*[x×*]\s*(\d)/g, '$1 × $2')

/** Číslo s jednotkou (alebo bez nej) v cieli zmeny („5 hodín“, „8 m“, „5“); inak null. */
function cisloCiela(t: string): { hodnota: Cislo; jednotka: string | null } | null {
  const m = /^(\d{1,5}(?:[.,]\d{1,3})?)(?:\s*(\S+))?$/.exec(t.trim())
  if (!m) return null
  const j = m[2] === undefined ? null : jednotkaPrikazu(m[2])
  if (m[2] !== undefined && j === null) return null
  const hodnota = parseNum((m[1] as string).replace(',', '.'))
  if (hodnota === null || !d(hodnota).gt(0) || d(hodnota).gt('9999')) return null
  return { hodnota: naPresnost(hodnota, 'mnozstvo'), jednotka: j }
}

/** Dlaždica, na ktorú sedí vec zmeny: sila zhody názvu, menované parametre a voľba, ktorú vec povedala („laminát“). */
type VecZmeny = { id: string; skore: number; parametre: string[]; zdroj: VolbaCasti | null }

/**
 * Vec zmeny („batériu“, „výkon klimatizácie“, „laminát“, „dohľad“): každé významné slovo musí sedieť na názov
 * dlaždice (aj tvary, ďalšie mená), na názov jej parametra, alebo na voľbu jej parametra (`zdroj` – iba výskyty s ňou).
 * Sila zhody = sila slov na názve (ako `najsilnejsieZhody`); dlaždica iba cez parameter má silu 0.
 */
function vecZmeny(cast: string, k: KontextPrikazu): VecZmeny[] {
  const hladane = vyznamneSlova(cast).filter((s) => !SLOVA_PRACE.has(s))
  if (hladane.length === 0) return []
  const out: VecZmeny[] = []
  for (const d of k.dlazdice ?? []) {
    const z = (k.zmeny ?? []).find((x) => x.id === d.id)
    const nazvy = [d.nazov, ...(d.vec?.tvary ?? []), ...(d.frazy ?? [])].map((x) => vyznamneSlova(x))
    let skore = 0
    const parametre: string[] = []
    const zvysne: string[] = []
    for (const h of hladane) {
      let najlepsie = 0
      for (const sl of nazvy) sl.forEach((x, i) => (najlepsie = Math.max(najlepsie, silaZhody(h, x) * 2 + (i === 0 && silaZhody(h, x) > 0 ? 1 : 0))))
      if (najlepsie === 0 && nazvy.some((sl) => sl.some((x) => zhodaVolnejsia(h, x)))) najlepsie = 1
      if (najlepsie > 0) {
        skore += najlepsie
        continue
      }
      const p = (z?.parametre ?? []).filter((x) => vyznamneSlova(x.nazov).some((y) => zhodaVolnejsia(h, y)))
      if (p.length > 0) {
        for (const x of p) if (!parametre.includes(x.id)) parametre.push(x.id)
        continue
      }
      zvysne.push(h)
    }
    let zdroj: VolbaCasti | null = null
    if (zvysne.length > 0) {
      // slová, ktoré nie sú názov ani parameter, musia byť voľbou (karta „laminát“, „stojankovú“)
      const kandidati = (z?.parametre ?? []).flatMap((x) => (x.volby ?? []).flatMap((o) => [{ kluc: `${x.id}\u0000${o.id}`, nazov: o.nazov }, ...(o.kratko ? [{ kluc: `${x.id}\u0000${o.id}`, nazov: o.kratko }] : [])]))
      const zhody = bezRemizy(zvysne, najsilnejsieZhody(zvysne.join(' '), kandidati, SLOVA_PRACE), kandidati)
      if (zhody.length !== 1) continue
      const [parameter, volba] = (zhody[0] as string).split('\u0000') as [string, string]
      zdroj = d.karty?.volby.some((o) => o.id === volba) && !d.vec?.volby?.some((o) => o.parameter === parameter) ? { karta: volba } : { parameter, volba }
      if (!parametre.includes(parameter)) parametre.push(parameter)
    }
    out.push({ id: d.id, skore, parametre, zdroj })
  }
  return out
}

/**
 * Súčasť, na ktorú sedí vec zmeny, keď nesedí na žiadnu dlaždicu (kolo k24, a-B7): každé významné slovo veci sedí na
 * slovo názvu súčasti (`zhodaVolnejsia`); dlaždice s takou súčasťou v poradí konfigurátora – iba zapnuté, ak také sú.
 * Názov súčasti z definície (prvá zhoda). Nič = null.
 */
function sucastZmeny(cast: string, k: KontextPrikazu): NonNullable<Extract<Rozpoznanie, { druh: 'zmenit' }>['sucast']> | null {
  const hladane = vyznamneSlova(cast).filter((s) => !SLOVA_PRACE.has(s))
  if (hladane.length === 0 || !k.sucasti) return null
  let nazov: string | null = null
  const zhody: SucastiDlazdicePrikazu[] = []
  for (const d of k.sucasti) {
    const s = d.sucasti.find((x) => {
      const n = vyznamneSlova(x)
      return n.length > 0 && hladane.every((h) => n.some((y) => zhodaVolnejsia(h, y)))
    })
    if (s === undefined) continue
    nazov ??= s
    zhody.push(d)
  }
  if (nazov === null) return null
  // zapnuté dlaždice s ňou (tam sa zmení), inak všetky, ktoré pravidlo vidí
  const zapnute = zhody.filter((d) => d.zapnuta)
  return { nazov, dlazdice: (zapnute.length > 0 ? zapnute : zhody).map((d) => ({ id: d.id, nazov: d.nazov, krok: d.krok })) }
}

/** Dlaždica má parameter s voľbami pre „zmeň … na …“ (vlastná položka ani dlaždica bez parametrov nie). */
function maVolby(id: string, k: KontextPrikazu): boolean {
  return (k.zmeny ?? []).some((x) => x.id === id && x.parametre.some((p) => (p.volby?.length ?? 0) > 0))
}

/** Cieľ zmeny pre vybrané veci: voľba (najsilnejšia zhoda, remízu rozhodne presný názov) alebo číslo. */
function cieleZmeny(na: string, veci: readonly VecZmeny[], k: KontextPrikazu): CielZmeny[] {
  const cislo = cisloCiela(na)
  if (cislo) {
    const out: CielZmeny[] = []
    for (const v of veci) {
      const z = (k.zmeny ?? []).find((x) => x.id === v.id)
      if (!z) continue
      const povolene = (p: ParameterZmenyPrikazu) => v.parametre.length === 0 || v.parametre.includes(p.id)
      const cisla = z.parametre.filter((p) => p.jednotka !== undefined && povolene(p) && (cislo.jednotka === null || jednotkaPrikazu(p.jednotka) === cislo.jednotka))
      const mj = z.mj !== undefined && v.parametre.length === 0 && (cislo.jednotka === null || jednotkaPrikazu(z.mj) === cislo.jednotka)
      if (mj) out.push({ druh: 'cislo', dlazdica: v.id, parameter: null, hodnota: cislo.hodnota })
      else if (cisla.length === 1) out.push({ druh: 'cislo', dlazdica: v.id, parameter: (cisla[0] as ParameterZmenyPrikazu).id, hodnota: cislo.hodnota })
    }
    if (out.length > 0) return out
  }
  const kandidati = veci.flatMap((v) => {
    const z = (k.zmeny ?? []).find((x) => x.id === v.id)
    const povolene = (z?.parametre ?? []).filter((p) => p.volby !== undefined && (v.parametre.length === 0 || v.parametre.includes(p.id)))
    return povolene.flatMap((p) => (p.volby ?? []).flatMap((o) => [{ kluc: `${v.id}\u0000${p.id}\u0000${o.id}`, nazov: o.nazov }, ...(o.kratko ? [{ kluc: `${v.id}\u0000${p.id}\u0000${o.id}`, nazov: o.kratko }] : [])]))
  })
  const hladane = vyznamneSlova(na).filter((s) => !SLOVA_PRACE.has(s))
  const zhody = bezRemizy(hladane, najsilnejsieZhody(na, kandidati, SLOVA_PRACE), kandidati)
  return zhody.map((x) => {
    const [dlazdica, parameter, volba] = x.split('\u0000') as [string, string, string]
    return { druh: 'volba', dlazdica, parameter, volba }
  })
}

/**
 * „zmeň / nastav / prepni … na …“ (kolo k18) – iba Skladanie dynamického konfigurátora: vec (dlaždica, jej parameter
 * alebo voľba) s koncovkou miestností pred „na“ alebo za cieľom, cieľ = voľba parametra alebo číslo. Vec, ktorá nesedí na
 * žiadnu dlaždicu → null (AI). Zapnuté dlaždice majú prednosť; vec iba mimo rozpočtu = `mimo`.
 */
function zmena(t: string, n: string, k: KontextPrikazu): Extract<Rozpoznanie, { druh: 'zmenit' }> | null {
  if (k.obrazovka !== 'skladanie' || !k.vZakazke || !k.dlazdice || k.dlazdice.length === 0) return null
  const ciste = n.replace(/[.,]+$/, '')
  const spredu = RE_ZMENA_SPREDU.exec(ciste)
  const vStrede = spredu ? null : RE_ZMENA_V_STREDE.exec(ciste)
  const m = spredu ?? vStrede
  if (!m) return null
  const p = povodneSlova(t.replace(/[.,]+$/, ''), ciste)
  const hlava = (m[1] as string).split(' ')
  const ciel = (m[2] as string).split(' ')
  // indexy v celom texte: sloveso spredu = 1 slovo (aj „prácu“), v strede za vecou
  const odHlavy = spredu ? p.norm.length - hlava.length - ciel.length - 1 : 0
  const odCiela = p.norm.length - ciel.length
  let vec = hlava
  let na = ciel
  let miestnosti: MiestaUpravy = null
  let bezMiestnosti: string | undefined
  const konH = koncovkaUpravy(hlava, k)
  const konC = konH && 'miestnosti' in konH ? null : koncovkaUpravy(ciel, k)
  if (konH && 'miestnosti' in konH) [vec, miestnosti] = [hlava.slice(0, konH.hlava), konH.miestnosti]
  else if (konC && 'miestnosti' in konC) [na, miestnosti] = [ciel.slice(0, konC.hlava), konC.miestnosti]
  let veci = vecZmeny(vec.join(' '), k)
  if (veci.length === 0 && konH && 'nenajdena' in konH) {
    // „zmeň batériu v spálni na …“ bez spálne v zákazke – vec sedí, miestnosť nie
    veci = vecZmeny(hlava.slice(0, konH.hlava).join(' '), k)
    if (veci.length > 0) [vec, bezMiestnosti] = [hlava.slice(0, konH.hlava), usek(p, odHlavy + konH.hlava + 1, odHlavy + hlava.length)]
  }
  const cast = usek(p, odHlavy, odHlavy + vec.length)
  const naText = usek(p, odCiela, odCiela + na.length)
  const zaklad = { druh: 'zmenit' as const, cast, na: naText, miestnosti, ...(bezMiestnosti ? { bezMiestnosti } : {}) }
  if (veci.length === 0) {
    // kolo k24 (a-B7): vec je iba súčasťou dlaždíc („penetráciu“ – Penetrácia v Materiáli na stierkovanie) – veta, kde ju
    // zmeniť, nie AI ani „V konfigurátore nie je: …“
    const sucast = sucastZmeny(vec.join(' '), k)
    return sucast ? { ...zaklad, dlazdice: [], zdroj: null, ciel: null, moznosti: [], mimo: null, sucast } : null
  }
  const zapnute = veci.filter((v) => k.dlazdice?.find((d) => d.id === v.id)?.zapnuta)
  if (zapnute.length === 0) {
    // vec mimo rozpočtu: najsilnejšia zhoda názvu („klimatizáciu“ = Klimatizácia, nie aj Kazetová klimatizácia – kolo k19)
    const maxMimo = Math.max(...veci.map((v) => v.skore))
    const najsilnejsie = maxMimo > 0 ? veci.filter((v) => v.skore === maxMimo) : veci
    const jedna = najsilnejsie.length === 1 ? k.dlazdice.find((d) => d.id === (najsilnejsie[0] as VecZmeny).id) : undefined
    // vec povedaná iba voľbou alebo parametrom („zmeň čerpadielko na …“, „zmeň výkon na 5 kW“) – veta povie, čia je to
    // voľba (kolo k19 C7); vec menovaná názvom ostáva „V konfigurátore nie je: …“
    const volbaVeci = veci.every((v) => v.skore === 0) ? veci.flatMap((v) => k.dlazdice?.find((d) => d.id === v.id)?.nazov ?? []) : []
    return { ...zaklad, dlazdice: [], zdroj: null, ciel: null, moznosti: [], mimo: jedna?.nazov ?? `„${cast}“`, ...(volbaVeci.length > 0 ? { volbaVeci } : {}) }
  }
  // dlaždica menovaná názvom má prednosť pred dlaždicou iba s takým parametrom („výkon klimatizácie“)
  const max = Math.max(...zapnute.map((v) => v.skore))
  let najlepsie = zapnute.filter((v) => v.skore === max)
  const naCiel = formatCiela(na.join(' '))
  let ciele = cieleZmeny(naCiel, najlepsie, k)
  // kolo k23 (a-B4): dlaždica bez parametra s voľbami (vlastná položka „Bidet závesný s batériou“ – slovo z názvu) nie je
  // cieľ „zmeň … na <voľba>“, keď inú zapnutú dlaždicu príkaz menuje parametrom s takou voľbou („batériu“ = Batéria
  // umývadla); keď voľbu má viac dlaždíc, ostáva otázka čipmi ako doteraz
  if (ciele.length === 0 && !najlepsie.some((v) => maVolby(v.id, k))) {
    const ine = zapnute.filter((v) => !najlepsie.includes(v) && maVolby(v.id, k))
    const cieleIne = ine.length > 0 ? cieleZmeny(naCiel, ine, k).filter((c) => c.druh === 'volba') : []
    if (cieleIne.length > 0) {
      najlepsie = ine.filter((v) => cieleIne.some((c) => c.dlazdica === v.id))
      ciele = cieleIne
    }
  }
  const jeden = ciele.length === 1 ? (ciele[0] as CielZmeny) : null
  return {
    ...zaklad,
    dlazdice: najlepsie.map((v) => v.id),
    zdroj: jeden ? (najlepsie.find((v) => v.id === jeden.dlazdica)?.zdroj ?? null) : null,
    ciel: jeden,
    moznosti: ciele.length > 1 ? ciele : [],
    mimo: null,
  }
}

/**
 * V rozpočte je dlaždica, ktorú „vypni …“ menuje tým istým slovom (aj v inom tvare – `rovnakyTvar`: „klimatizácie“ =
 * Klimatizácia; nie iba podobným začiatkom – „kamenárstvo“ ≠ „Kamenné parapety“) – názov, tvary, ďalšie mená, karty
 * (kolo k22 B2). Dlaždice mimo rozpočtu sa nerátajú.
 */
function tymIstymSlovomVRozpocte(n: string, k: KontextPrikazu, odob: Extract<Rozpoznanie, { druh: 'odobrat' }>): boolean {
  const hladane = slova(zvysokTextu(n, 1)).filter((s) => !SLOVA_PRACE.has(s) && !SLOVA_KONFIGURATORA.has(s) && vyznamneSlova(s).length > 0)
  if (hladane.length === 0) return false
  const ids = new Set([...odob.casti.map((x) => x.id), ...odob.nejasne.flatMap((x) => x.ids)])
  return (k.dlazdice ?? []).some((d) => {
    if (!ids.has(d.id) || !d.zapnuta) return false
    const nazvy = [d.nazov, ...(d.vec?.tvary ?? []), ...(d.frazy ?? []), ...(d.karty?.volby ?? []).flatMap((v) => [v.nazov, ...(v.kratko ? [v.kratko] : [])])]
    return nazvy.some((x) => {
      const s = vyznamneSlova(x)
      return hladane.every((h) => s.some((y) => rovnakyTvar(h, y)))
    })
  })
}

/**
 * Odobratie sedí na dlaždicu aj na konfigurátor (kolo k18): doterajšia prednosť – otvorený konfigurátor nesúperí so
 * svojimi dlaždicami (k17), slovo „prácu“ / „konfigurátor“ rozhodne, inak vyhrá to, čo vysvetlí celý príkaz, obe =
 * otázka čipmi. Dlaždica, ktorá v rozpočte nie je, nesúperí – ostáva konfigurátor („vypni dlažbu“ ako doteraz).
 * Kolo k19 (fáza C): keď slovo sedí iba na otvorený konfigurátor a na jeho dlaždicu mimo rozpočtu (alebo na pôvodnú
 * položku), „odober / zruš / odstráň / daj preč …“ ide cestou dlaždice; „vypni …“ vypne konfigurátor ako v k18.
 * Kolo k20 (B5): to isté platí, aj keď slovo sedí na **iný** konfigurátor – prednosť k18 a čipy „práca, alebo
 * konfigurátor?“ ostávajú iba pre „vypni …“.
 */
function odobratieAleboKonfigurator(t: string, n: string, k: KontextPrikazu, konf: Konfiguratory, odob: Extract<Rozpoznanie, { druh: 'odobrat' }>): Rozpoznanie {
  if (RE_VYSLOVNE_KONFIGURATOR.test(n)) return konf
  if (RE_VYSLOVNE_PRACA.test(n)) return odob
  // kolo k20 (B5, rozširuje k19 §5): slovo, ktoré sedí na dlaždicu otvoreného konfigurátora (aj mimo rozpočtu),
  // „odober / zruš / odstráň / daj preč …“ nikdy nevypne iný konfigurátor – ide cestou dlaždice a pôvodných položiek;
  // iný konfigurátor vypne iba „vypni …“ alebo „odober konfigurátor …“ („odober dlažbu“ v 01 ≠ vypnúť 09)
  if (!RE_VYPNI.test(n) && sediNaDlazdicu(odob)) return odob
  const bez = k.otvoreny ? konfiguratory(n, { ...k, konfiguratory: k.konfiguratory.filter((x) => x.kod !== k.otvoreny) }) : konf
  // otvorený konfigurátor nesúperí so svojimi dlaždicami (k17) – keď dlaždica v rozpočte je („vypni klimatizácie“
  // v 17 s klimatizáciou = dlaždica); bez nej (kolo k19, fáza C) „odober / zruš / odstráň / daj preč“ ide cestou
  // dlaždice („V konfigurátore nie je: …“, pôvodné položky – S2) a celý konfigurátor vypne iba „vypni …“
  if (bez?.druh !== 'konfiguratory') {
    // kolo k22 (B2): „vypni kamenárstvo“ v otvorenom Kamenárstve – slovo sedí na jeho názov a v rozpočte nie je dlaždica
    // s tým istým slovom (iná koncovka áno – „klimatizácie“ = Klimatizácia, k17), iba podobné („kamenné“) alebo nič:
    // vypne konfigurátor ako z iného konfigurátora (nie otázka bez možností)
    if (RE_VYPNI.test(n) && !tymIstymSlovomVRozpocte(n, k, odob)) return konf
    if (odob.casti.length + odob.nejasne.length > 0) return odob
    return !RE_VYPNI.test(n) && odob.mimo.length + (odob.povodne?.length ?? 0) > 0 ? odob : konf
  }
  // jedna vec: presnejšia zhoda rozhodne („odober radiátor“ v 03 = Radiátor, nie „… / radiátory“; „odober práčku“ =
  // Práčka, nie „Stavba – práca“); rovnako presná ostáva doterajšia prednosť
  const jedna = odob.casti.length + odob.mimo.length === 1 && odob.nejasne.length + odob.nenajdene.length === 0 && bez.zapnut.length + bez.vypnut.length === 1 && bez.nejasne.length + bez.nenajdene.length === 0
  if (jedna) {
    const id = (odob.casti[0]?.id ?? odob.mimo[0]) as string
    const d = (k.dlazdice ?? []).find((x) => x.id === id)
    const kod = (bez.vypnut[0] ?? bez.zapnut[0]) as string
    const nazovKonf = k.konfiguratory.find((x) => x.kod === kod)?.nazov ?? ''
    const zvysok = slova(zvysokTextu(n, /^(?:daj|dajte)\s+prec\b/.test(n) ? 2 : 1)).filter((s) => !SLOVA_PRACE.has(s) && !SLOVA_KONFIGURATORA.has(s)).join(' ')
    const dlazdica = d ? Math.max(...[d.nazov, ...(d.vec?.tvary ?? []), ...(d.frazy ?? []), ...(d.karty?.volby ?? []).flatMap((v) => [v.nazov, ...(v.kratko ? [v.kratko] : [])])].map((x) => presnostZhody(zvysok, x))) : 0
    const konfigurator = presnostZhody(zvysok, nazovKonf)
    if (dlazdica > konfigurator) return odob
    if (konfigurator > dlazdica) return bez
  }
  // dlaždica, ktorá v rozpočte nie je, nesúperí – ostáva konfigurátor („vypni dlažbu“ ako doteraz)
  if (odob.casti.length + odob.nejasne.length === 0) return bez
  const celyOdob = odob.nenajdene.length === 0 && odob.mimo.length === 0 && odob.bezMiestnosti === undefined
  const celyKonf = bez.nenajdene.length === 0
  if (celyOdob && !celyKonf) return odob
  if (!celyKonf || !celyOdob) return bez
  return {
    druh: 'pracaCiKonfigurator',
    zvysok: zvysokTextu(t, /^(?:daj|dajte)\s+prec\b/.test(n) ? 2 : 1),
    dlazdice: [...new Set([...odob.casti.map((x) => x.id), ...odob.nejasne.flatMap((x) => x.ids)])],
    konfiguratory: [...new Set([...bez.vypnut, ...bez.zapnut, ...bez.nejasne.flatMap((x) => x.kody)])],
    odobrat: true,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Slovosled (kolo k22 C4) – „v detskej izbe zmeň laminát na vinyl“
// ---------------------------------------------------------------------------------------------------------------

/** Slovesá príkazov pridaj / odober / zmeň, pred ktorými môže stáť miestnosť (bez diakritiky). */
const RE_SLOVESO_S_MIESTNOSTOU = new RegExp(`^(?:pridaj|pridat|pridajte|zapni|zapnite|odober|odobrat|odoberte|odstran|odstranit|odstrante|zrus|zrusit|zruste|vypni|vypnite|daj|dajte|${SLOVESA_ZMENY})$`)
const RE_SLOVESO_ZMENY = new RegExp(`^(?:${SLOVESA_ZMENY})$`)

/**
 * Miestnosť na začiatku príkazu („v detskej izbe zmeň laminát na vinyl“, „v obývačke zmeň výkon klimatizácie na 3,5 kW“,
 * „do kuchyne pridaj zásuvku“, „zo spálne odober radiátor“) → ten istý príkaz so slovesom na začiatku a miestnosťou
 * za vecou („zmeň laminát v detskej izbe na vinyl“) – pri zmene pred posledným „na“, inak na koniec. Predložka
 * a za ňou iba miestnosti zákazky (alebo „všetkých miestnostiach“, „celom byte“); inak null (príkaz sa číta, ako je).
 */
export function presunMiestnosti(t: string, k: Pick<KontextPrikazu, 'miestnostiZakazky'>): string | null {
  const n = normalizujText(t).replace(/[.,]+$/, '')
  const p = povodneSlova(t.trim().replace(/[.,]+$/, ''), n)
  const s = p.norm
  if (s.length < 3 || !(PREDLOZKY_UPRAVY.has(s[0] as string) || PREDLOZKY_MIESTA.has(s[0] as string))) return null
  for (let j = 2; j < s.length - 1; j++) {
    if (!RE_SLOVESO_S_MIESTNOSTOU.test(s[j] as string)) continue
    const za = s.slice(1, j).join(' ')
    if (!VSADE_ZA.has(za) && !miestnostiTextu(za, k.miestnostiZakazky ?? [])) return null
    const miesto = p.povodne.slice(0, j)
    const prikaz = p.povodne.slice(j)
    // zmena: miestnosť pred posledné „na“ („zmeň laminát v detskej izbe na vinyl“) – cieľ ostane za ním
    const na = RE_SLOVESO_ZMENY.test(s[j] as string) ? s.lastIndexOf('na') - j : -1
    const slova = na > 1 ? [...prikaz.slice(0, na), ...miesto, ...prikaz.slice(na)] : [...prikaz, ...miesto]
    return slova.join(' ')
  }
  return null
}

/** Najväčší rozmer miestnosti z príkazu (m) – „dlažba 60x60“ nie je miestnosť. */
const MAX_ROZMER = '50'
const CISLO = String.raw`(\d+(?:[.,]\d+)?)`
const KRAT = String.raw`\s*(?:m\s*)?[x×*]\s*`
/** nad normalizovaným textom (bez diakritiky, malými písmenami) */
const RE_MIESTNOST = new RegExp(String.raw`([\p{L}][\p{L}\d .\-]*?)\s+${CISLO}${KRAT}${CISLO}(?:${KRAT}${CISLO})?\s*(?:m2|m²|m)?(?=\s|,|;|$)`, 'gu')
const RE_VYSKA = new RegExp(String.raw`(?:^|[\s,;])(?:svetla\s+)?(?:vyska|vysky|vyske)(?:\s+(?:miestnosti|stropu))?\s*[:=]?\s*${CISLO}\s*m?(?=\s|,|;|$)`, 'u')
/** slová, ktoré môžu stáť pred názvom miestnosti alebo medzi miestnosťami */
const UVODNE = new Set(['a', 'aj', 'pridaj', 'pridat', 'pridajte', 'miestnost', 'miestnosti', 'nova', 'nove', 'zaloz'])

function rozmer(text: string): Cislo | null {
  const num = parseNum(text)
  if (num === null) return null
  const x = naPresnost(num, 'mnozstvo')
  return d(x).gt(0) && d(x).lte(MAX_ROZMER) ? x : null
}

/** Úsek textu nahradený medzerami (pozície ostatných častí sa nezmenia). */
function vymaz(text: string, od: number, dlzka: number): string {
  return text.slice(0, od) + ' '.repeat(dlzka) + text.slice(od + dlzka)
}

/**
 * Miestnosti z príkazu „obývačka 4x5, kúpeľňa 2 × 2,5, výška 2,6“ (aj „kúpeľňa 2x2,5x2,6“ s výškou miestnosti).
 * Celý text musí tvoriť iba miestnosti, výška a oddeľovače; prvé slovo názvu musí sedieť so slovom šablóny miestností
 * zo Správy, alebo príkaz začína slovom „miestnosť“. Výška „výška 2,6“ platí pre miestnosti príkazu bez vlastnej
 * výšky. Rozmer 0 alebo nad 50 m → nie je to miestnosť (null).
 */
export function miestnostiPrikazu(text: string, sablony: readonly string[]): MiestnostPrikazu[] | null {
  const povodny = text.normalize('NFC').trim()
  const n = norm(povodny)
  // názov sa berie z pôvodného textu (diakritika); normalizácia zloženého písma dĺžku nemení
  const zdroj = n.length === povodny.length ? povodny : n
  const vyslovne = /^(?:pridaj\s+|pridat\s+)?miestnost/.test(n)
  let praca = n
  let vyska: Cislo | null = null
  const v = RE_VYSKA.exec(praca)
  if (v) {
    vyska = rozmer(v[1] as string)
    if (vyska === null) return null
    praca = vymaz(praca, v.index, v[0].length)
  }
  const miestnosti: MiestnostPrikazu[] = []
  let zostatok = praca
  for (const m of praca.matchAll(RE_MIESTNOST)) {
    const slovaNazvu = zdroj.slice(m.index, m.index + (m[1] as string).length).trim().split(/\s+/)
    while (slovaNazvu.length > 0 && UVODNE.has(norm(slovaNazvu[0] as string).replace(/[,;]/g, ''))) slovaNazvu.shift()
    const nazov = slovaNazvu.join(' ').replace(/^[,;\s]+/, '').trim()
    const dlzka = rozmer(m[2] as string)
    const sirka = rozmer(m[3] as string)
    const vlastnaVyska = m[4] !== undefined ? rozmer(m[4]) : null
    if (!nazov || dlzka === null || sirka === null || (m[4] !== undefined && vlastnaVyska === null)) return null
    miestnosti.push({ nazov: velkymZaciatok(nazov), dlzka, sirka, vyska: vlastnaVyska })
    zostatok = vymaz(zostatok, m.index, m[0].length)
  }
  if (miestnosti.length === 0) return null
  // okrem miestností, výšky a oddeľovačov nič iné
  const zvysne = zostatok
    .replace(/[,;.]/g, ' ')
    .split(/\s+/)
    .filter((s) => s && !UVODNE.has(s))
  if (zvysne.length > 0) return null
  if (!vyslovne) {
    const slovaSablon = sablony.flatMap((s) => vyznamneSlova(s))
    const sedi = (nazov: string) => {
      const prve = vyznamneSlova(nazov)[0]
      return prve !== undefined && slovaSablon.some((s) => zhodaSlova(prve, s) || zhodaSlova(s, prve))
    }
    if (!miestnosti.every((m) => sedi(m.nazov))) return null
  }
  return miestnosti.map((m) => ({ ...m, vyska: m.vyska ?? vyska }))
}

// ---------------------------------------------------------------------------------------------------------------
// Rozpoznanie
// ---------------------------------------------------------------------------------------------------------------

/** Rozpozná príkaz v poradí skript → pravidlá (docs/AGENT.md §4). `nic` = nič bez AI. */
export function rozpoznajPrikaz(text: string, k: KontextPrikazu): Rozpoznanie {
  const t = text.trim()
  const n = normalizujText(t)
  if (n === '') return { druh: 'prazdny' }

  // 1. skript firmy
  const skripty = skriptyPrikazu(t, k.skripty)
  if (skripty.length === 1) return { druh: 'skript', skriptId: skripty[0] as string }
  if (skripty.length > 1) return { druh: 'vyberSkriptu', skriptIds: skripty }

  // 2. pravidlá bez AI
  if (k.obrazovka === 'skladanie' && rozoberPrikaz(t) !== null) return { druh: 'ciel' }

  // miestnosť na začiatku („v detskej izbe zmeň laminát na vinyl“, kolo k22 C4) = ten istý príkaz so slovesom spredu
  if (k.obrazovka === 'skladanie' && k.vZakazke && k.dlazdice) {
    const presun = presunMiestnosti(t, k)
    if (presun) return rozpoznajPrikaz(presun, k)
  }

  if (RE_ULOZ.test(n)) {
    if (!k.vZakazke) return { druh: 'mimoZakazky', co: 'ulozitSkript' }
    const pocet = (RE_ULOZ.exec(n) as RegExpExecArray)[0].split(' ').length
    const nazov = zvysokTextu(t, pocet)
    return { druh: 'ulozitSkript', nazov: nazov || null }
  }

  const nova = novaZakazka(t, n)
  if (nova) return nova

  if (k.obrazovka === 'ponuka') {
    const typ = textPrikazu(t)
    if (typ) return { druh: 'text', typ }
  }

  const prechod = cielPrechodu(t, k.ciele)
  if (prechod) return { druh: 'prechod', ciel: prechod }

  const otvor = /^(?:otvor|otvorit|otvorte)\s+(?:mi\s+)?(?:zakazku\s+|zakazky\s+)?(.+)$/.exec(n) ?? /^(?:najdi|najst|hladaj)\s+(?:mi\s+)?(?:zakazku|zakazky)\s+(.+)$/.exec(n)
  if (otvor) {
    const pocet = n.split(' ').length - (otvor[1] as string).split(' ').length
    const hladanie = zvysokTextu(t, pocet)
    if (hladanie) return { druh: 'otvor', hladanie }
  }

  // „vyplň zvyčajné počty“ v mriežke miestností (kolo k15)
  const zvycajne = zvycajnePocty(t, n, k)
  if (zvycajne) return zvycajne

  // frázy dlaždíc: „podlaha ako pokládka“, „pridaj podložku a lišty“ (kolo k16)
  const fraza = frazaDlazdice(n, k)
  if (fraza) return fraza
  // názov rýchleho štartu (kolo k19, S1): po frázach z definície, pred dlaždicami, kartami a „pridaj …“
  const start = startPodlaNazvu(n, k)
  if (start) return start
  // „odober všetky pôvodné položky“ (kolo k19, S2) = „Odobrať všetky“ v zozname Pôvodné položky
  if (k.obrazovka === 'skladanie' && k.vZakazke && k.dlazdice && RE_ODOBER_POVODNE.test(n.replace(/[.,]+$/, ''))) return { druh: 'odobratPovodne' }

  // konfigurátory a práce otvoreného dynamického konfigurátora (kolo k11); sedí oboje → `pracaAleboKonfigurator`
  const konf = konfiguratory(n, k)
  // odobratie a zmena v Skladaní (kolo k18): odobratie súperí s „vypni / odober <konfigurátor>“ podľa doterajšej
  // prednosti; zmena konfigurátory nemá
  const odob = odobratie(t, n, k)
  if (odob) return konf?.druh === 'konfiguratory' ? odobratieAleboKonfigurator(t, n, k, konf, odob) : odob
  const zm = zmena(t, n, k)
  if (zm) return zm
  const dl = dlazdice(t, n, k)
  if (konf?.druh === 'konfiguratory' && dl?.druh === 'dlazdice') {
    // otvorený konfigurátor nesúperí so svojimi dlaždicami (kolo k17, J-N1-7): „pridaj radiátor“ v „Batérie / sanita /
    // obklad / dlažba / radiátory“ = práca; iné konfigurátory ostávajú (v 01 „pridaj dlažbu“ = otázka ako v k11)
    const bezOtvoreneho = k.otvoreny && !RE_VYSLOVNE_KONFIGURATOR.test(n) ? konfiguratory(n, { ...k, konfiguratory: k.konfiguratory.filter((x) => x.kod !== k.otvoreny) }) : konf
    if (bezOtvoreneho?.druh !== 'konfiguratory') return dl
    return pracaAleboKonfigurator(t, n, bezOtvoreneho, dl)
  }
  if (konf) return konf
  if (dl) return dl

  const miestnosti = miestnostiPrikazu(t, k.miestnosti)
  if (miestnosti) return k.vZakazke ? { druh: 'miestnosti', miestnosti } : { druh: 'mimoZakazky', co: 'miestnosti' }

  // časť názvu skriptu – ponuka na výber (nič sa nespustí samo)
  const ciastocne = skriptyCiastocne(t, k.skripty)
  if (ciastocne.length > 0) return { druh: 'vyberSkriptu', skriptIds: ciastocne }

  return { druh: 'nic' }
}

/** Slová, podľa ktorých panel spozná, že text je iba prechod (pre testy a príklady). */
export function jePrechod(text: string, ciele: readonly CielPrechodu[]): boolean {
  return cielPrechodu(text, ciele) !== null
}

export { zhodaSlova }
