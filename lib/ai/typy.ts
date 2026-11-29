/**
 * Verejné typy AI vrstvy pre UI (panel asistenta, sprievodca, generovanie). **Bez serverových závislostí** –
 * súbor importuje iba typy, smie ho importovať klientský komponent.
 *
 * Pravidlá, na ktoré sa UI môže spoľahnúť:
 * - Čísla sú desatinné reťazce s bodkou (`Cislo`), nikdy `number`; formátuje ich `lib/kalkulacia/format`.
 * - Každú sumu a rozdiel počítal engine (`rozdielDavky`), nikdy model. Text od modelu je iba vysvetlenie.
 * - Návrh (`NavrhAi`) sa zapíše až po Prijať: UI ho podá obchodu (`obchod.pridajNavrh({ id, zdroj: 'ai', nazov,
 *   operacie })` → `obchod.prijmiNavrh(id)`); obchod ho uloží dávkou so zdrojom `ai` a `navrhId = id` a server návrh
 *   označí ako prijatý. Zamietnuť = `obchod.zamietniNavrh(id)` + server action `zamietniNavrh(id)`.
 * - Keď AI nebeží, funkcia nevyhodí výnimku, ale vráti stav `nedostupne` | `vypnute` | `limit` s pokojnou vetou
 *   (`sprava`), ktorú UI zobrazí v riadku `role="status"`. Deterministické časti (cieľové príkazy, kontrola súvislostí,
 *   ceny z katalógu a histórie, základ plánu sprievodcu) fungujú aj vtedy.
 */
import type { CastOdhadu, Cislo, Upozornenie } from '@/lib/kalkulacia'
import type { Operacia, RozdielDavky } from '@/lib/operacie'

// ---------------------------------------------------------------------------------------------------------------
// Stav AI
// ---------------------------------------------------------------------------------------------------------------

/** Prečo AI práve nebeží: chýba kľúč alebo API neodpovedá · vypnutá adminom (aplikácia / zákazka) · denný limit. */
export type DovodBezAi = 'nedostupne' | 'vypnute' | 'limit'

export type BezAi = { stav: DovodBezAi; sprava: string }

/** Požiadavku nebolo možné spracovať (neprihlásený, bez práva, uzamknutá verzia, neexistujúci modul …). */
export type ChybaAi = { stav: 'chyba'; sprava: string }

/** Stav AI časti výsledku, ktorý má aj deterministickú časť. */
export type StavCastiAi =
  | { stav: 'ok' }
  /** AI sa nevolala, lebo nebola potrebná (deterministická časť stačila) alebo si ju UI nevyžiadalo */
  | { stav: 'nepouzite' }
  | BezAi

/** `stavAi()` – pre odznak a hlásku v paneli asistenta. */
export type StavAi = {
  stav: 'ok' | DovodBezAi
  /** pokojná veta pri inom stave než `ok`, inak null */
  sprava: string | null
  /** AI zapnutá v Nastaveniach (celá aplikácia) */
  zapnuteVNastaveniach: boolean
  /** AI povolená pre aktívnu zákazku (null = žiadna aktívna zákazka) */
  povoleneVZakazke: boolean | null
  /** kľúč Claude API je nastavený (alebo beží náhradný mock pre testy) */
  kluc: boolean
  model: string
  limity: { tokeny: number | null; nakladUsd: Cislo | null }
  /** spotreba prihláseného používateľa dnes (deň v Europe/Bratislava) */
  dnes: { tokeny: number; nakladUsd: Cislo; volania: number }
}

// ---------------------------------------------------------------------------------------------------------------
// Návrh operácií
// ---------------------------------------------------------------------------------------------------------------

export type TypNavrhu = 'prikaz' | 'cena' | 'polozky' | 'suvislost' | 'prirazka' | 'vymery' | 'moduly' | 'import' | 'plan'

/** Odkiaľ návrh pochádza – údaje z DB alebo enginu, nie text modelu. */
export type ZdrojNavrhu =
  | { typ: 'engine'; popis: string }
  | { typ: 'pravidlo'; popis: string; pravidlo: string }
  | {
      typ: 'katalog'
      /** „posledná cena z katalógu (cenník Siko 2026/03, platná od 1. 3. 2026)“ */
      popis: string
      katalogPolozkaId: string
      katalogCenaId: string
      nazov: string
      mj: string
      nakupMj: Cislo
      platnostOd: string
    }
  | {
      typ: 'historia'
      /** „priemer zo 6 zákaziek za 12 mesiacov“ */
      popis: string
      predmet: string
      mj: string
      nakupMj: Cislo
      metoda: 'priemer' | 'jedna'
      pocetZakaziek: number
      obdobieMesiacov: number
      min: Cislo
      max: Cislo
    }
  | { typ: 'vzor'; popis: string }
  | { typ: 'ponuka'; popis: string; subor: string }
  /** odhad AI (výmery, výber konfigurátorov) – vždy označený ako odhad, nikdy cena */
  | { typ: 'odhad'; popis: string }

export type NavrhAi = {
  /** id záznamu `ai_navrh` (UUID) = `navrhId` dávky po prijatí */
  id: string
  typ: TypNavrhu
  /** krátky názov, napr. „Cieľ predaja 9 000,00 €“ */
  nazov: string
  /** kód modulu, ktorého sa návrh týka (null = celá zákazka) */
  modul: string | null
  operacie: Operacia[]
  /** rozdiel od enginu voči stavu, nad ktorým návrh vznikol (obchod si ho prepočíta voči aktuálnemu stavu) */
  rozdiel: RozdielDavky
  /** vysvetlenie pre používateľa (veta enginu, pravidla alebo krátky text modelu) */
  vysvetlenie: string
  zdroje: ZdrojNavrhu[]
  /** `engine` = deterministický výpočet alebo pravidlo, `ai` = navrhol model (cez nástroje) */
  povod: 'engine' | 'ai'
}

// ---------------------------------------------------------------------------------------------------------------
// Poradca – príkaz v prirodzenom jazyku
// ---------------------------------------------------------------------------------------------------------------

/** Riadok výsledku príkazu v dizajne: „prirážka 20,0 % → 21,44 %“, „predaj 8 893,58 € → 9 000,00 €“. */
export type RiadokZhrnutia = { popis: string; pred: Cislo | null; po: Cislo | null; format: 'eur' | 'percento' | 'cislo' }

export type VysledokPrikazu =
  | {
      stav: 'navrh'
      navrh: NavrhAi
      /** riadky „stará → nová hodnota“ z enginu */
      riadky: RiadokZhrnutia[]
      /** odôvodnenie, napr. „2 položky s vlastnou cenou sa nemenia … Zdroj: výpočtový engine.“ */
      odovodnenie: string
      /** false = rozpoznal ho deterministický rozbor bez AI */
      ai: boolean
    }
  /** príkaz sa nepodarilo rozpoznať (ANALYZA R27) */
  | { stav: 'nerozpoznany'; sprava: string }
  /** engine cieľ odmietol (záporná prirážka, žiadne zdedené položky …) */
  | { stav: 'chyba'; sprava: string }
  /** AI odpovedala bez návrhu (otázka, vysvetlenie) */
  | { stav: 'odpoved'; text: string }
  | BezAi

// ---------------------------------------------------------------------------------------------------------------
// Návrhy cien
// ---------------------------------------------------------------------------------------------------------------

export type NavrhCeny = {
  polozkaId: string
  predmet: string
  mj: string
  /** `bezZdroja` = cenu nemá odkiaľ vziať, položka ostane „bez ceny“ (UI ukáže [CENA] / [ODÔVODNENIE…]) */
  stav: 'navrh' | 'bezZdroja'
  navrh: NavrhAi | null
  /** navrhnutý nákup / MJ (zo záznamu zdroja) */
  nakupMj: Cislo | null
  /** predaj / MJ po prijatí (engine, prirážka modulu alebo vlastná) */
  predajMj: Cislo | null
  /** rozdiel predaja riadku po prijatí (engine; duchový riadok „rozdiel +126,00 €“) */
  rozdielPredaja: Cislo | null
  /** použitý zdroj; `popis` je text do riadku („priemer zo 6 zákaziek za 12 mesiacov“) */
  zdroj: ZdrojNavrhu | null
  /** ďalšie nájdené zdroje (iná cena z katalógu alebo histórie) */
  alternativy: ZdrojNavrhu[]
}

export type VysledokNavrhovCien = {
  modul: string
  /** všetky položky modulu bez ceny v poradí modulu */
  navrhy: NavrhCeny[]
  /** či AI pomáhala párovať podobné predmety (iba pri `sAi: true`) */
  ai: StavCastiAi
}

// ---------------------------------------------------------------------------------------------------------------
// Kontrola súvislostí a kontrola modulu
// ---------------------------------------------------------------------------------------------------------------

export type KontrolaSuvislosti = {
  /** kód pravidla, napr. „sprcha-hydroizolacia“; pri doplnení od AI „ai-…“ */
  pravidlo: string
  /** splnené · chýba súvisiaca položka · je, ale iba mimo súčtu alebo bez množstva */
  stav: 'splnene' | 'chyba' | 'upozornenie'
  /** „Stierkovanie má penetráciu“, „Sprchový kút nemá hydroizoláciu“ */
  text: string
  /** podrobnosť, napr. „Penetrácia je iba mimo súčtu.“ */
  poznamka: string | null
  /** položky, ktoré pravidlo spustili */
  spustace: { id: string; predmet: string }[]
  /** položky, ktoré požiadavku spĺňajú */
  splnajuce: { id: string; predmet: string }[]
  /** návrh „Pridať položku“ (položka bez množstva, MJ a ceny); null pri splnenom pravidle */
  navrh: NavrhAi | null
  povod: 'pravidlo' | 'ai'
}

export type VysledokSuvislosti = {
  modul: string
  kontroly: KontrolaSuvislosti[]
  /** AI doplnenie a vysvetlenie (iba pri `sAi: true`) */
  ai: StavCastiAi
  /** krátke vysvetlenie od AI (null bez AI) */
  vysvetlenie: string | null
}

export type CenaMimoRozsahu = {
  polozkaId: string
  predmet: string
  mj: string
  nakupMj: Cislo
  rozsah: { min: Cislo; max: Cislo; pocet: number; zdroj: 'katalog' | 'historia' }
  smer: 'nizka' | 'vysoka'
  sprava: string
}

export type VysledokKontrolyModulu = {
  modul: string
  /** upozornenia enginu (bez ceny, bez množstva, prirážka pod minimom, súčet splátok …) */
  upozornenia: Upozornenie[]
  suvislosti: KontrolaSuvislosti[]
  cenyMimoRozsahu: CenaMimoRozsahu[]
  /**
   * počet na odznaku „Asistent a kontrola“ bez čakajúcich návrhov prehliadača – to isté pravidlo ako tlačidlo
   * (`pocetNaTlacidle` v lib/asistent/pohlad.ts): položky so zoznamu upozornení (každá raz, aj s cenou mimo rozsahu),
   * upozornenia modulu a súvislosti „!“
   */
  pocet: number
}

// ---------------------------------------------------------------------------------------------------------------
// Sprievodca nového rozpočtu
// ---------------------------------------------------------------------------------------------------------------

/** Vstup sprievodcu (polia artboardu sprievodcu + Poznámka, ANALYZA R35). PDF výkres ide zvlášť (FormData `pdf`). */
export type VstupSprievodcu = {
  /** „byt“ · „dom“ · „komerčný priestor“ (alebo iný text) */
  typ: string
  /** „kompletná rekonštrukcia“ · „čiastočná rekonštrukcia“ · „kúpeľňa“ · „kuchyňa“ · „podlahy a maľovanie“ · „iba zariadenie“ (alebo iný text) */
  rozsah: string
  /** „základný“ · „stredný“ · „vyšší“ */
  standard: string
  /** m², napr. „68“ */
  plocha: Cislo
  /** svetlá výška v m, napr. „2.65“; prázdne = 2,6 m */
  vyska: Cislo | null
  izby: number
  kupelne: number
  wc: number
  /** rozpočet klienta s DPH v €; null = neuvedený */
  rozpocet: Cislo | null
  /** termín RRRR-MM-DD; null = neuvedený */
  termin: string | null
  poznamka: string
}

export type ModulPlanu = { kod: string; cislo: number; nazov: string; zapnuty: boolean; dovod: string }

export type VymeraPlanu = {
  kod: string
  nazov: string
  mj: string
  /** zadaná výmera: odhad; odvodená: výraz a vypočítaná hodnota (engine) */
  hodnota: Cislo | null
  vyraz: string | null
  /** vždy true – v UI štítok „odhad, overiť zameraním“ */
  odhad: true
  dovod: string
}

export type PlanSprievodcu = {
  /** id záznamu `ai_navrh` (typ `plan`) – podáva sa do `pouziPlan` */
  id: string
  /** false = deterministický základ bez AI (šablóna podľa rozsahu a štandardu) */
  ai: boolean
  /** prečo AI v pláne nie je (nedostupná, vypnutá, limit) – UI ukáže pokojnú vetu */
  stavAi: StavCastiAi
  /** „AI plán“ alebo „Odhad bez AI – šablóna podľa rozsahu a štandardu“ */
  oznacenie: string
  /** všetkých 18 konfigurátorov s dôvodom */
  moduly: ModulPlanu[]
  /** [ODÔVODNENIE VÝBERU KONFIGURÁTOROV A ZDROJ] */
  dovodVyberu: string
  vymery: VymeraPlanu[]
  /** úvodné položky po moduloch (počty a príklady; celé položky sú v návrhu na serveri) */
  polozky: { modul: string; pocet: number; bezCeny: number; priklady: string[] }[]
  /** odhad sumy vypočítaný enginom z úvodných položiek pri spodnom a hornom odhade výmer */
  odhadSumy: {
    /** stred bez DPH */
    bezDph: Cislo
    /** stred s DPH */
    sDph: Cislo
    /** ± v percentách, napr. „12.5“ */
    rozptylPercent: Cislo
    min: Cislo
    max: Cislo
    /** položky bez ceny, ktoré v odhade chýbajú */
    bezCeny: number
    /** ako sa odhad počítal (jedna veta) */
    metoda: string
    /**
     * Časti odhadu po konfigurátoroch (kolo k20 B1): nezaokrúhlený predaj bez DPH zapnutého konfigurátora pri
     * odhadnutých, menších a väčších výmerách, efektívna sadzba DPH a najmenší rozptyl – obrazovka z nich ráta odhad
     * iba zo zapnutých konfigurátorov (`odhadZCasti`). Veta o položkách bez ceny je potom mimo `metoda` (obrazovka ju
     * ráta zo zapnutých). Chýba v pláne spred kola k20 – vtedy platí odhad pri všetkých navrhnutých konfigurátoroch.
     */
    casti?: { sadzbaDph: Cislo; minRozptyl: Cislo; moduly: Record<string, CastOdhadu> }
  }
  rozpocetKlienta: Cislo | null
  /** odhad s DPH voči rozpočtu klienta */
  porovnanieSRozpoctom: 'pod' | 'v-rozpocte' | 'nad' | null
  kroky: string[]
  otazky: string[]
  /** napr. „PDF výkres sa nepodarilo prečítať.“ */
  upozornenia: string[]
}

export type VolbyPlanu = {
  /** názov novej zákazky; prázdny = „Byt 68 m² – kompletná rekonštrukcia“ */
  nazov?: string
  /** kódy konfigurátorov, ktoré ostanú zapnuté (UI zaškrtávacie políčka); vynechané = podľa plánu */
  zapnuteModuly?: string[]
}

export type VysledokPouzitiaPlanu =
  | {
      ok: true
      zakazkaId: string
      verziaId: string
      navrhId: string
      /** operácie, ktoré použitie plánu vrátia jednou dávkou (jedno Späť: `obchod.vykonaj(inverzne)`) */
      inverzne: Operacia[]
    }
  | { ok: false; dovod: 'pristup' | 'neexistuje' | 'neplatne' | 'chyba'; sprava: string }

// ---------------------------------------------------------------------------------------------------------------
// Generovanie a import ponuky dodávateľa
// ---------------------------------------------------------------------------------------------------------------

export type TypGenerovania = 'text_ponuky' | 'poznamky' | 'email' | 'zhrnutie_zmien'

export type VstupGenerovania =
  | { typ: 'text_ponuky'; pokyn?: string }
  | { typ: 'poznamky'; modul: string; pokyn?: string }
  | { typ: 'email'; pokyn?: string }
  | { typ: 'zhrnutie_zmien'; staraVerziaId: string; novaVerziaId: string; pokyn?: string }

export type VysledokGenerovania =
  | {
      stav: 'ok'
      typ: TypGenerovania
      text: string
      /** poznámky modulu ako zoznam (iba typ `poznamky`) – UI ich môže ponúknuť ako návrh `modul.uprav` */
      zoznam: string[] | null
      /** false = deterministický text bez AI (zhrnutie zmien) */
      ai: boolean
    }
  | { stav: 'chyba'; sprava: string }
  | BezAi

export type PolozkaImportu = {
  /** poradie v ponuke (od 1) */
  riadok: number
  predmet: string
  mj: string
  mnozstvo: Cislo | null
  /** cena za MJ bez DPH z ponuky */
  nakupMj: Cislo | null
  /** suma riadku z ponuky (na kontrolu množstvo × cena) */
  spolu: Cislo | null
  kodProduktu: string
  /** problémy validácie riadku; neprázdne = riadok sa neimportuje */
  problemy: string[]
}

export type NahladImportu = {
  stav: 'ok'
  subor: string
  dodavatel: string
  datumPonuky: string | null
  polozky: PolozkaImportu[]
  /** súčet z ponuky (ak ho model v PDF našiel) a súčet platných riadkov (engine) */
  sucetPonuky: Cislo | null
  sucetPoloziek: Cislo
  problemy: string[]
  /** návrh „pridať položky“ do zvoleného modulu (iba platné riadky); null = nič na import */
  navrh: NavrhAi | null
}

export type VysledokImportu = NahladImportu | { stav: 'chyba'; sprava: string } | BezAi

// ---------------------------------------------------------------------------------------------------------------
// Stream (route handlery app/api/ai/**)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Udalosť streamu: jeden riadok NDJSON (`application/x-ndjson`). Poradie: ľubovoľne veľa `stav` / `text` /
 * `nastroj`, nakoniec práve jedna `vysledok` (alebo `chyba` pri neočakávanej chybe servera).
 */
export type UdalostAi<V> =
  /** krátky stav pre `role="status"`, napr. „Hľadám v katalógu…“ */
  | { typ: 'stav'; text: string }
  /** pokračovanie textu modelu (vysvetlenie), skladá sa za sebou */
  | { typ: 'text'; text: string }
  /** model zavolal nástroj (na zobrazenie priebehu) */
  | { typ: 'nastroj'; nazov: string; popis: string }
  | { typ: 'vysledok'; vysledok: V }
  /** `http` = chyba pred streamom (401 neprihlásený, 403 bez práva, 409 uzamknutá verzia, 413, 422 …) */
  | { typ: 'chyba'; sprava: string; http?: number }

export type UdalostPrikazu = UdalostAi<VysledokPrikazu>
export type VysledokSprievodcu = { stav: 'plan'; plan: PlanSprievodcu } | { stav: 'chyba'; sprava: string }

export type UdalostSprievodcu = UdalostAi<VysledokSprievodcu>
export type UdalostGenerovania = UdalostAi<VysledokGenerovania>
export type UdalostImportu = UdalostAi<VysledokImportu>
