/**
 * Evidencia zákaziek (Koncept 2 §5): stavy zákazky, filtre podľa stavu s počtami, hľadanie bez diakritiky,
 * triedenie, pravidlá potvrdenia pri zmene stavu a vydané ponuky (odoslané verzie). Čisté funkcie bez Reactu
 * a servera – sumy sú desatinné reťazce z enginu (dátová vrstva), tu sa iba porovnávajú a skladajú texty.
 */
import type { PrehladVerzie } from '@/lib/data/typy'
import type { StavZakazky } from '@/lib/db/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import { norm, plural } from '@/lib/kalkulacia/format'
import type { Cislo } from '@/lib/kalkulacia/typy'
import { cisloNaDveMiesta, modulPodlaKodu } from '@/lib/moduly'
import { formatujCas } from '@/lib/store/texty'

// ---------------------------------------------------------------------------------------------------------------
// Stavy zákazky
// ---------------------------------------------------------------------------------------------------------------

export type InfoStavu = {
  kluc: StavZakazky
  /** stav jednej zákazky: „Rozpracovaná“ */
  nazov: string
  /** filter (množné číslo): „Rozpracované“ */
  filter: string
}

/** Stavy v poradí životného cyklu (Rozpracovaná → Odoslaná → Schválená → Realizácia → Ukončená). */
export const STAVY_ZAKAZKY: readonly InfoStavu[] = [
  { kluc: 'rozpracovane', nazov: 'Rozpracovaná', filter: 'Rozpracované' },
  { kluc: 'odoslane', nazov: 'Odoslaná', filter: 'Odoslané' },
  { kluc: 'schvalene', nazov: 'Schválená', filter: 'Schválené' },
  { kluc: 'realizacia', nazov: 'Realizácia', filter: 'Realizácia' },
  { kluc: 'ukoncene', nazov: 'Ukončená', filter: 'Ukončené' },
]

export function nazovStavu(stav: StavZakazky): string {
  return STAVY_ZAKAZKY.find((s) => s.kluc === stav)?.nazov ?? stav
}

/**
 * Dovetok k stavu zákazky, keď sa po odoslaní pracuje na novej verzii (kolo k20 C11): zákazka ostáva napr.
 * „odoslaná“ (stav sa po „Vytvoriť novú verziu“ nemení – mení ho rozpočtár), ale jej posledná verzia je rozpracovaná –
 * „rozpracovaná v2“. null = posledná verzia je odoslaná, zákazka je rozpracovaná alebo má iba prvú verziu.
 */
export function rozpracovanaVerzia(k: { stav: StavZakazky; odoslana: boolean; cisloVerzie: number | null }): string | null {
  if (k.stav === 'rozpracovane' || k.odoslana || k.cisloVerzie === null || k.cisloVerzie < 2) return null
  return `rozpracovaná v${k.cisloVerzie}`
}

const PORADIE_STAVU = new Map(STAVY_ZAKAZKY.map((s, i) => [s.kluc, i]))

// ---------------------------------------------------------------------------------------------------------------
// Filtre, hľadanie, triedenie
// ---------------------------------------------------------------------------------------------------------------

/** `vsetky` = všetky okrem ukončených (tie sú v samostatnom filtri „Ukončené“ – archív). */
export type FilterEvidencie = 'vsetky' | StavZakazky

export const FILTRE_EVIDENCIE: readonly { kluc: FilterEvidencie; nazov: string }[] = [
  { kluc: 'vsetky', nazov: 'Všetky' },
  ...STAVY_ZAKAZKY.map((s) => ({ kluc: s.kluc, nazov: s.filter })),
]

export function jeFilterEvidencie(x: unknown): x is FilterEvidencie {
  return typeof x === 'string' && FILTRE_EVIDENCIE.some((f) => f.kluc === x)
}

export function prejdeFiltromStavu(stav: StavZakazky, filter: FilterEvidencie): boolean {
  return filter === 'vsetky' ? stav !== 'ukoncene' : stav === filter
}

export type PoctyEvidencie = Record<FilterEvidencie, number>

export function poctyEvidencie(zakazky: readonly { stav: StavZakazky }[]): PoctyEvidencie {
  const pocty = Object.fromEntries(FILTRE_EVIDENCIE.map((f) => [f.kluc, 0])) as PoctyEvidencie
  for (const z of zakazky) {
    pocty[z.stav]++
    if (z.stav !== 'ukoncene') pocty.vsetky++
  }
  return pocty
}

export type HladanaZakazka = {
  nazov: string
  /** číslo zákazky „RRRR-NNN“ (hľadá sa aj podľa neho) */
  cislo?: string
  klient: { meno: string | null; adresa: string | null }
}

/**
 * Hľadanie v čísle zákazky, názve, klientovi a adrese – bez diakritiky a veľkosti písmen; viac slov = každé musí niekde
 * sedieť („novak hlavna“ nájde Jána Nováka z Hlavnej ulice, „2026-014“ zákazku podľa čísla). Prázdny dopyt = všetko.
 */
export function zhodaHladania(z: HladanaZakazka, dopyt: string): boolean {
  const slova = norm(dopyt).split(/\s+/).filter(Boolean)
  if (slova.length === 0) return true
  const text = norm([z.cislo ?? '', z.nazov, z.klient.meno ?? '', z.klient.adresa ?? ''].join(' '))
  return slova.every((s) => text.includes(s))
}

export type TriedenieEvidencie = 'zmena' | 'nazov' | 'klient' | 'stav' | 'predaj' | 'zisk'

export const TRIEDENIA_EVIDENCIE: readonly { kluc: TriedenieEvidencie; nazov: string }[] = [
  { kluc: 'zmena', nazov: 'Posledná zmena' },
  { kluc: 'nazov', nazov: 'Názov (A – Z)' },
  { kluc: 'klient', nazov: 'Klient (A – Z)' },
  { kluc: 'stav', nazov: 'Stav' },
  { kluc: 'predaj', nazov: 'Predaj bez DPH (najvyšší)' },
  { kluc: 'zisk', nazov: 'Zisk (najvyšší)' },
]

export function jeTriedenieEvidencie(x: unknown): x is TriedenieEvidencie {
  return typeof x === 'string' && TRIEDENIA_EVIDENCIE.some((t) => t.kluc === x)
}

export type TriedenaZakazka = HladanaZakazka & {
  stav: StavZakazky
  /** ISO 8601 */
  zmeneneKedy: string
  bezDph: Cislo | null
  zisk: Cislo | null
}

const ABECEDA = new Intl.Collator('sk', { sensitivity: 'base', numeric: true })

/** Zostupne podľa sumy; bez rozpočtu (null) na koniec. */
function podlaSumy(a: Cislo | null, b: Cislo | null): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  return d(b).comparedTo(d(a))
}

/**
 * Triedenie (stabilné, pri zhode rozhoduje posledná zmena – najnovšia prvá): posledná zmena (najnovšia prvá),
 * názov a klient podľa slovenskej abecedy (bez klienta na koniec), stav v poradí životného cyklu, predaj a zisk
 * od najvyššieho.
 */
export function zoradZakazky<T extends TriedenaZakazka>(zakazky: readonly T[], triedenie: TriedenieEvidencie): T[] {
  const zmena = (a: T, b: T) => b.zmeneneKedy.localeCompare(a.zmeneneKedy)
  const porovnaj: (a: T, b: T) => number = {
    zmena,
    nazov: (a: T, b: T) => ABECEDA.compare(a.nazov, b.nazov),
    klient: (a: T, b: T) =>
      a.klient.meno === null || b.klient.meno === null
        ? Number(a.klient.meno === null) - Number(b.klient.meno === null)
        : ABECEDA.compare(a.klient.meno, b.klient.meno),
    stav: (a: T, b: T) => (PORADIE_STAVU.get(a.stav) ?? 0) - (PORADIE_STAVU.get(b.stav) ?? 0),
    predaj: (a: T, b: T) => podlaSumy(a.bezDph, b.bezDph),
    zisk: (a: T, b: T) => podlaSumy(a.zisk, b.zisk),
  }[triedenie]
  return [...zakazky].sort((a, b) => porovnaj(a, b) || zmena(a, b))
}

/** Filter stavu + hľadanie + triedenie naraz (zoznam evidencie). */
export function vyberZakazky<T extends TriedenaZakazka>(
  zakazky: readonly T[],
  { filter, dopyt, triedenie }: { filter: FilterEvidencie; dopyt: string; triedenie: TriedenieEvidencie },
): T[] {
  return zoradZakazky(
    zakazky.filter((z) => prejdeFiltromStavu(z.stav, filter) && zhodaHladania(z, dopyt)),
    triedenie,
  )
}

/** „Žiadna rozpracovaná zákazka“, „Nič sa nenašlo pre „novak“.“ – prázdny výsledok filtra / hľadania. */
export function textPrazdnehoVyberu(filter: FilterEvidencie, dopyt: string): string {
  if (dopyt.trim()) return `Pre „${dopyt.trim()}“ sa nenašla žiadna zákazka${filter === 'vsetky' ? '' : ` v stave ${FILTRE_EVIDENCIE.find((f) => f.kluc === filter)?.nazov}`}.`
  if (filter === 'vsetky') return 'Všetky zákazky sú ukončené – nájdete ich vo filtri Ukončené.'
  return `Žiadna zákazka v stave ${FILTRE_EVIDENCIE.find((f) => f.kluc === filter)?.nazov}.`
}

/** „3 zo 12 zákaziek“ pri filtri / hľadaní, inak „12 zákaziek“. */
export function textPoctuVyberu(zobrazene: number, spolu: number): string {
  return zobrazene === spolu
    ? plural(spolu, 'zákazka', 'zákazky', 'zákaziek')
    : `${zobrazene} z ${plural(spolu, 'zákazky', 'zákaziek', 'zákaziek')}`
}

// ---------------------------------------------------------------------------------------------------------------
// Zmena stavu – kedy potvrdiť
// ---------------------------------------------------------------------------------------------------------------

/**
 * Potvrdenie zmeny stavu (nevratné vo vzťahu k verzii):
 * - `odoslat` – zákazka ide do stavu Odoslaná a ďalej, ale posledná verzia ešte nie je odoslaná (uzamknutá):
 *   ponúkne sa „Odoslať verziu N a zmeniť stav“ (uzamknutie sa nedá vrátiť) alebo „Iba zmeniť stav“;
 * - `rozpracovat` – späť do stavu Rozpracovaná, hoci posledná verzia je odoslaná: zmeny pôjdu do novej verzie;
 * - `null` – zmena je voľná (stav sa dá kedykoľvek zmeniť späť).
 */
export type PotvrdenieStavu = 'odoslat' | 'rozpracovat' | null

export function potvrdenieStavu(cielovy: StavZakazky, poslednaOdoslana: boolean, maVerziu = true): PotvrdenieStavu {
  if (!maVerziu) return null
  if (cielovy !== 'rozpracovane' && !poslednaOdoslana) return 'odoslat'
  if (cielovy === 'rozpracovane' && poslednaOdoslana) return 'rozpracovat'
  return null
}

// ---------------------------------------------------------------------------------------------------------------
// Vydané ponuky (odoslané verzie)
// ---------------------------------------------------------------------------------------------------------------

export type VydanaPonuka = {
  verziaId: string
  cislo: number
  /** „Verzia 2“ */
  nazov: string
  /** pridelené číslo ponuky; null = zatiaľ bez čísla */
  cisloPonuky: string | null
  /** „12. 11. 2026 o 10:05“ */
  odoslana: string
  /** kto verziu odoslal (null = systém / zmazaný používateľ) */
  kto: string | null
  bezDph: Cislo
  sDph: Cislo
}

/** Odoslané (uzamknuté) verzie, najnovšia prvá. */
export function vydanePonuky(verzie: readonly PrehladVerzie[]): VydanaPonuka[] {
  return verzie
    .filter((v): v is PrehladVerzie & { uzamknuta: NonNullable<PrehladVerzie['uzamknuta']> } => v.uzamknuta !== null)
    .sort((a, b) => b.cislo - a.cislo)
    .map((v) => ({
      verziaId: v.id,
      cislo: v.cislo,
      nazov: `Verzia ${v.cislo}`,
      cisloPonuky: v.cisloPonuky,
      odoslana: formatujCas(v.uzamknuta.kedy),
      kto: v.uzamknuta.kto,
      bezDph: v.sumy.bezDph,
      sDph: v.sumy.sDph,
    }))
}

// ---------------------------------------------------------------------------------------------------------------
// Posledné zmeny zákazky (AuditLog zoskupený po dávkach)
// ---------------------------------------------------------------------------------------------------------------

const TEXTY_OPERACII: Record<string, string> = {
  'zakazka.zaloz': 'Založená zákazka',
  'zakazka.zoVzoru': 'Založená zákazka zo vzoru',
  'zakazka.import': 'Založená zákazka z Excelu',
  'zakazka.archivuj': 'Zákazka archivovaná',
  'zakazka.obnov': 'Zákazka obnovená z archívu',
  'verzia.nova': 'Nová verzia rozpočtu',
  'verzia.odosli': 'Verzia odoslaná a uzamknutá',
  'polozka.pridaj': 'Pridané položky',
  'polozka.uprav': 'Upravené položky',
  'polozka.odstran': 'Odstránené položky',
  'polozka.presun': 'Presunuté položky',
  'sekcia.pridaj': 'Pridaná sekcia',
  'sekcia.uprav': 'Upravená sekcia',
  'sekcia.odstran': 'Odstránená sekcia',
  'vymera.pridaj': 'Pridaná výmera',
  'vymera.uprav': 'Upravené výmery',
  'vymera.odstran': 'Odstránená výmera',
  'modul.uprav': 'Upravený konfigurátor',
  'konfig.nastav': 'Zmenené voľby konfigurátora',
  'miestnost.pridaj': 'Pridaná miestnosť',
  'miestnost.uprav': 'Upravená miestnosť',
  'miestnost.odstran': 'Odstránená miestnosť',
  'rozpocet.uprav': 'Zmenená DPH zákazky',
  seed: 'Vzorová zákazka z Excelu',
}

const ZDROJE: Record<string, string> = { ai: 'AI', import: 'import', system: 'systém' }

export type RiadokZmeny = {
  /** „Stav: Schválená“, „Upravené položky“ … */
  text: string
  /** „12. 11. 2026 o 10:05 · Eva Nováková · AI“ */
  kto: string
}

/** Zmena zákazky z AuditLogu (lib/data/evidencia `ZmenaZakazky`) → veta na zobrazenie. */
export function textZmenyZakazky(z: {
  kedy: string
  kto: string | null
  zdroj: string
  operacia: string | null
  entita: string
  pole: string | null
  nova: string | null
  pocet: number
  /** názov prvej položky / sekcie / výmery dávky (lib/data/evidencia) */
  predmet?: string | null
  /** počet rôznych položiek, sekcií a výmer v dávke (pri miestnostiach počet miestností) */
  entit?: number
  /** kód konfigurátora pri zmene jeho volieb (`konfig.nastav`) */
  modul?: string | null
}): RiadokZmeny {
  let text: string
  if (z.operacia === 'zakazka.uprav') {
    if (z.entita === 'zakazka_klient') text = 'Upravené údaje klienta'
    else if (z.pole === 'stav' && z.nova) text = `Stav: ${nazovStavu(z.nova as StavZakazky)}`
    else if (z.pole === 'nazov' && z.nova) text = `Premenovaná na „${z.nova}“`
    else if (z.pole === 'aiPovolene') text = 'Zmenená AI pre zákazku'
    else text = 'Upravené údaje zákazky'
  } else {
    text = (z.operacia && TEXTY_OPERACII[z.operacia]) || 'Zmena zákazky'
    // „Zmenené voľby konfigurátora 08 Kovovýroba“ (kolo k20 C6)
    const konfigurator = z.operacia === 'konfig.nastav' && z.modul ? modulPodlaKodu(z.modul) : undefined
    if (konfigurator) text += ` ${cisloNaDveMiesta(konfigurator.cislo)} ${konfigurator.nazov}`
    // čoho sa zmena rozpočtu týka – „Upravené položky · „Dlažba“ a ďalšie (2)“
    if (z.predmet) text += ` · „${z.predmet}“${(z.entit ?? 1) > 1 ? ` a ďalšie (${(z.entit ?? 1) - 1})` : ''}`
  }
  const zdroj = ZDROJE[z.zdroj]
  return { text, kto: [formatujCas(z.kedy), z.kto, zdroj].filter(Boolean).join(' · ') }
}
