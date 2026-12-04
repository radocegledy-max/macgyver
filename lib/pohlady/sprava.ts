/**
 * Časť Správa (Koncept 3 §4.7): zoznam obrazoviek – JEDINÉ miesto, z ktorého sa kreslí bočné menu Správy (tri tiché
 * skupiny Cenník · Konfigurátory · Firma v bočnom paneli), položka „Správa“ v paneli a ciele v palete Ctrl K.
 *
 * Nová obrazovka Správy = nový priečinok trasy `app/(rozpocet)/sprava/<kluc>/page.tsx` a jeden riadok v
 * `OBRAZOVKY_SPRAVY` (poradie riadkov = poradie v menu, `skupina` = skupina menu). Kľúč je časť adresy – na
 * `/sprava/cennik`, `/sprava/firma` … odkazujú aj iné obrazovky (Ponuka, Skladanie), preto sa pri premenovaní
 * obrazovky nemení.
 *
 * `vidia` = roly, ktoré obrazovku vidia (v menu aj na adrese). Zapisovať v Správe smie iba Admin – to stráži
 * dátová vrstva každej obrazovky; Rozpočtár niektoré obrazovky iba číta (cenník, dodávatelia, jednotky a miestnosti).
 * Rola, ktorá nevidí žiadnu obrazovku, nevidí ani „Správa“ v bočnom paneli (Len na čítanie nikdy).
 *
 * Čisté údaje a funkcie bez servera – používa ich klient (menu, paleta) aj server (stránky, stráž).
 */
import type { Rola } from '@/lib/auth/role'
import { plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'

/** Skupina menu Správy (Koncept 3 §4.7). */
export type SkupinaSpravy = 'cennik' | 'konfiguratory' | 'firma'

/** Skupiny menu v poradí s tichým názvom. */
export const SKUPINY_SPRAVY: readonly { kluc: SkupinaSpravy; nazov: string }[] = [
  { kluc: 'cennik', nazov: 'Cenník' },
  { kluc: 'konfiguratory', nazov: 'Konfigurátory' },
  { kluc: 'firma', nazov: 'Firma' },
]

export type ObrazovkaSpravy = {
  /** kľúč = posledná časť trasy (`/sprava/<kluc>`) */
  kluc: string
  /** názov v menu a nadpis obrazovky */
  nazov: string
  /** jedna veta pod nadpisom obrazovky */
  popis: string
  /** skupina menu */
  skupina: SkupinaSpravy
  /** roly, ktoré obrazovku vidia */
  vidia: readonly Rola[]
  /** štítok v palete Ctrl K (1–3 znaky) */
  tag: string
  /** ďalšie slová, podľa ktorých obrazovku nájde paleta Ctrl K (napr. „ai kredit“ pri Agentovi) */
  hladanie?: string
}

/** Obrazovky Správy v poradí menu (Koncept 3 §4.7). */
export const OBRAZOVKY_SPRAVY = [
  {
    kluc: 'cennik',
    nazov: 'Položky a ceny',
    popis: 'Položky, z ktorých sa skladajú konfigurátory, a ich ceny.',
    skupina: 'cennik',
    vidia: ['admin', 'rozpoctar'],
    tag: 'C',
  },
  {
    kluc: 'dodavatelia',
    nazov: 'Dodávatelia',
    popis: 'Firmy, od ktorých nakupujete: kontakty, rabat a ich položky v cenníku.',
    skupina: 'cennik',
    vidia: ['admin', 'rozpoctar'],
    tag: 'D',
  },
  {
    kluc: 'ceny',
    nazov: 'Ceny a prirážky',
    popis: 'Prirážky firmy aj konfigurátorov, sadzba DPH, rabaty dodávateľov a upozornenie na starú cenu.',
    skupina: 'cennik',
    vidia: ['admin'],
    tag: '%',
  },
  {
    kluc: 'konfiguratory',
    nazov: 'Konfigurátory',
    // ukáže ho iba zoznam, keď niektorý konfigurátor nemá dlaždice (`ukazatZostavy`); inak `POPIS_BEZ_ZOSTAV` (k21 B5, fáza C)
    popis: 'Položky, dlaždice a voľby so sekciami ponuky alebo zostavy a kroky, prirážka a texty ponuky každého konfigurátora.',
    skupina: 'konfiguratory',
    vidia: ['admin'],
    tag: 'K',
  },
  {
    kluc: 'ciselniky',
    nazov: 'Jednotky a miestnosti',
    popis: 'Merné jednotky položiek a miestnosti, z ktorých sa skladá nová zákazka.',
    skupina: 'konfiguratory',
    vidia: ['admin', 'rozpoctar'],
    tag: '#',
  },
  {
    kluc: 'harmonogram',
    nazov: 'Harmonogram a profesie',
    popis: 'Číselník profesií s farbami a predvolené nadväznosti etáp pre harmonogram prác.',
    skupina: 'konfiguratory',
    vidia: ['admin', 'rozpoctar'],
    tag: 'HR',
    hladanie: 'harmonogram profesie etapy nadvaznosti kalendar stavbari elektrikari stolari',
  },
  {
    kluc: 'diktator',
    nazov: 'Diktátor',
    popis: 'Zapnutie Diktátora podľa firiem, skladačka číslovania projektov, šablóny krokov a osoby.',
    skupina: 'konfiguratory',
    vidia: ['admin', 'rozpoctar'],
    tag: 'DI',
    hladanie: 'diktator terminovanie gantt kalendar cislovanie sablony kroky ulohy',
  },
  {
    kluc: 'firma',
    nazov: 'Firmy a ponuka',
    popis: 'Firmy, ktoré vystavujú ponuky: údaje a logo do PDF, úvod, záver a platnosť ponuky.',
    skupina: 'firma',
    vidia: ['admin'],
    tag: 'F',
  },
  {
    kluc: 'pouzivatelia',
    nazov: 'Používatelia',
    popis: 'Prístupy kolegov: založenie s dočasným heslom, rola, reset hesla a deaktivácia.',
    skupina: 'firma',
    vidia: ['admin'],
    tag: '@',
  },
  {
    kluc: 'agent',
    nazov: 'Agent',
    popis: 'Skripty firmy, návrhy zo zvyklostí, AI a kredit.',
    skupina: 'firma',
    vidia: ['admin'],
    tag: 'AG',
    hladanie: 'ai kredit skripty zvyklosti spotreba',
  },
  {
    kluc: 'historia',
    nazov: 'História zmien',
    popis: 'Kto, kedy a čo zmenil v zákazkách, cenníku a Správe – so starou a novou hodnotou.',
    skupina: 'firma',
    vidia: ['admin'],
    tag: 'H',
  },
] as const satisfies readonly ObrazovkaSpravy[]

export type KlucSpravy = (typeof OBRAZOVKY_SPRAVY)[number]['kluc']

/** Trasa obrazovky Správy: `/sprava/firma`. */
export function trasaSpravy(kluc: KlucSpravy): string {
  return `${TRASY.sprava}/${kluc}`
}

export function obrazovkaSpravy(kluc: KlucSpravy): ObrazovkaSpravy {
  return OBRAZOVKY_SPRAVY.find((o) => o.kluc === kluc) as ObrazovkaSpravy
}

/** Obrazovky, ktoré rola vidí (v poradí menu). */
export function obrazovkySpravy(rola: Rola): ObrazovkaSpravy[] {
  return OBRAZOVKY_SPRAVY.filter((o) => (o.vidia as readonly Rola[]).includes(rola))
}

/** Menu Správy pre rolu: skupiny s obrazovkami, ktoré rola vidí (prázdne skupiny vynechané). */
export function skupinySpravy(rola: Rola): { kluc: SkupinaSpravy; nazov: string; obrazovky: ObrazovkaSpravy[] }[] {
  const vidi = obrazovkySpravy(rola)
  return SKUPINY_SPRAVY.map((s) => ({ ...s, obrazovky: vidi.filter((o) => o.skupina === s.kluc) })).filter((s) => s.obrazovky.length > 0)
}

/** Prvá obrazovka, ktorú rola vidí (úvod `/sprava` na ňu presmeruje); bez oprávnenia null. */
export function prvaObrazovkaSpravy(rola: Rola): KlucSpravy | null {
  return (obrazovkySpravy(rola)[0]?.kluc as KlucSpravy | undefined) ?? null
}

/** Smie rola vidieť obrazovku? (stránka Správy bez oprávnenia ukáže „Nemáte oprávnenie“) */
export function smieVidietSpravu(kluc: KlucSpravy, rola: Rola): boolean {
  return (obrazovkaSpravy(kluc).vidia as readonly Rola[]).includes(rola)
}

/** „Správa“ v bočnom paneli a palete: iba rola, ktorá vidí aspoň jednu obrazovku. */
export function vidiSpravu(rola: Rola): boolean {
  return obrazovkySpravy(rola).length > 0
}

/** Kľúč obrazovky Správy pre cestu (`/sprava/firma/…` → `firma`); úvodná stránka a iné cesty → null. */
export function klucZCesty(cesta: string): string | null {
  const zhoda = OBRAZOVKY_SPRAVY.find((o) => cesta === trasaSpravy(o.kluc) || cesta.startsWith(`${trasaSpravy(o.kluc)}/`))
  return zhoda?.kluc ?? null
}

/** Názov skupiny menu (pre druh v palete). */
function nazovSkupiny(kluc: SkupinaSpravy): string {
  return SKUPINY_SPRAVY.find((s) => s.kluc === kluc)?.nazov ?? ''
}

/**
 * Obrazovky Správy v palete Ctrl K po skupinách menu („Správa · Cenník“) – ukážu sa až pri hľadaní (prázdna paleta
 * ukazuje cestu zákazky).
 */
export function polozkySpravyVPalete(rola: Rola): PolozkaPalety[] {
  const obrazovky: PolozkaPalety[] = obrazovkySpravy(rola).map((o) => ({
    id: `sprava-${o.kluc}`,
    tag: o.tag,
    nazov: o.nazov,
    druh: `Správa · ${nazovSkupiny(o.skupina)}`,
    kluceHladania: [`správa ${nazovSkupiny(o.skupina)}`, o.hladanie].filter(Boolean).join(' '),
    odZnakov: 1,
    ciel: { href: trasaSpravy(o.kluc as KlucSpravy) },
  }))
  // záložky Agenta ako samostatné ciele („kredit“ → AI a kredit) – nehľadajú sa slovom „správa“
  const agent = smieVidietSpravu('agent', rola)
    ? ZALOZKY_AGENTA.map((z) => ({
        id: `sprava-agent-${z.kluc}`,
        tag: z.tag,
        nazov: z.nazov,
        druh: 'Správa · Agent',
        kluceHladania: `agent ${z.hladanie}`,
        odZnakov: 2,
        ciel: { href: trasaZalozkyAgenta(z.kluc) },
      }))
    : []
  return [...obrazovky, ...agent]
}

/** Záložky Správy → Agent v poradí (`?zalozka=`, bez parametra Skripty); štítok a slová pre paletu Ctrl K. */
export const ZALOZKY_AGENTA = [
  { kluc: 'skripty', nazov: 'Skripty', tag: 'SK', hladanie: 'skripty firmy postupy' },
  { kluc: 'zvyklosti', nazov: 'Zvyklosti', tag: 'ZV', hladanie: 'zvyklosti navrhy zvycajne aj' },
  { kluc: 'ai', nazov: 'AI a kredit', tag: 'AI', hladanie: 'ai kredit limity spotreba kluc' },
] as const

export type ZalozkaAgentaSpravy = (typeof ZALOZKY_AGENTA)[number]['kluc']

const KLUCE_ZALOZIEK_AGENTA = new Set<string>(ZALOZKY_AGENTA.map((z) => z.kluc))

/** Záložka Agenta z adresy; neznáma alebo žiadna = Skripty. */
export function zalozkaAgentaZAdresy(hodnota: string | string[] | undefined | null): ZalozkaAgentaSpravy {
  const x = Array.isArray(hodnota) ? hodnota[0] : hodnota
  return x && KLUCE_ZALOZIEK_AGENTA.has(x) ? (x as ZalozkaAgentaSpravy) : 'skripty'
}

/** Adresa záložky Agenta: `/sprava/agent?zalozka=ai`; Skripty bez parametra. */
export function trasaZalozkyAgenta(zalozka: ZalozkaAgentaSpravy): string {
  return zalozka === 'skripty' ? trasaSpravy('agent') : `${trasaSpravy('agent')}?zalozka=${zalozka}`
}

/** Detail skriptu v Správe → Agent → Skripty: `/sprava/agent/<id>`; nový skript `/sprava/agent/novy`. */
export function trasaSkriptu(id: string | 'novy'): string {
  return `${trasaSpravy('agent')}/${id}`
}

/**
 * Staré adresy obrazoviek Správy, ktoré sa premenovali (kolo k10: „AI“ → záložka „AI a kredit“ obrazovky Agent) –
 * `/sprava/ai` a `/nastavenia/ai` presmerujú sem.
 */
export const STARE_ADRESY_SPRAVY: Readonly<Record<string, string>> = {
  ai: trasaZalozkyAgenta('ai'),
}

/** Trasa úpravy jednej firmy (Správa → Firmy a ponuka s viacerými firmami): `/sprava/firma/<id>`. */
export function trasaFirmy(id: string): string {
  return `${trasaSpravy('firma')}/${id}`
}

/** Trasa nastavení jedného konfigurátora (záložky v `?zalozka=`): `/sprava/konfiguratory/stavba-praca`. */
export function trasaKonfiguratora(kod: string): string {
  return `${trasaSpravy('konfiguratory')}/${kod}`
}

/** Počet používateľov pod nadpisom Používateľov: „4 používatelia“, „5 používateľov · 1 deaktivovaný“. */
export function textPoctuPouzivatelov(pouzivatelia: readonly { aktivny: boolean }[]): string {
  const deaktivovani = pouzivatelia.filter((p) => !p.aktivny).length
  const pocet = plural(pouzivatelia.length, 'používateľ', 'používatelia', 'používateľov')
  return deaktivovani > 0 ? `${pocet} · ${plural(deaktivovani, 'deaktivovaný', 'deaktivovaní', 'deaktivovaných')}` : pocet
}

/**
 * Úprava firmy v Správe → Firmy a ponuka (kolo k9): `/sprava/firma/<id>`; pri jedinej firme stránka presmeruje na
 * `/sprava/firma` (úprava jedinej firmy). Ponuka odtiaľto vedie na firmu, ktorá ju vystavuje.
 */
export function adresaFirmyVSprave(firmaId: string): string {
  return `${trasaSpravy('firma')}/${firmaId}`
}
