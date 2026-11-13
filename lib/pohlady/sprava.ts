/**
 * Časť Správa (Koncept 3 §4.7): zoznam obrazoviek – JEDINÉ miesto, z ktorého sa kreslí bočné menu Správy (tri tiché
 * skupiny Cenník · Konfigurátory · Firma), položka „Správa“ v hornej lište a ciele v palete Ctrl K.
 *
 * Nová obrazovka Správy = nový priečinok trasy `app/(rozpocet)/sprava/<kluc>/page.tsx` a jeden riadok v
 * `OBRAZOVKY_SPRAVY` (poradie riadkov = poradie v menu, `skupina` = skupina menu). Kľúč je časť adresy – na
 * `/sprava/cennik`, `/sprava/firma` … odkazujú aj iné obrazovky (Ponuka, Skladanie), preto sa pri premenovaní
 * obrazovky nemení.
 *
 * `vidia` = roly, ktoré obrazovku vidia (v menu aj na adrese). Zapisovať v Správe smie iba Admin – to stráži
 * dátová vrstva každej obrazovky; Rozpočtár niektoré obrazovky iba číta (cenník, dodávatelia, jednotky a miestnosti).
 * Rola, ktorá nevidí žiadnu obrazovku, nevidí ani „Správa“ v hornej lište (Len na čítanie nikdy).
 *
 * Čisté údaje a funkcie bez servera – používa ich klient (menu, paleta) aj server (stránky, stráž).
 */
import type { Rola } from '@/lib/auth/role'
import { plural, prirazkaVPoli } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { formatujCas } from '@/lib/store/texty'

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
}

/** Obrazovky Správy v poradí menu (Koncept 3 §4.7). */
export const OBRAZOVKY_SPRAVY = [
  {
    kluc: 'cennik',
    nazov: 'Položky a ceny',
    popis: 'Položky, z ktorých sa skladajú konfigurátory: ceny a ich história, import a export.',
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
    popis: 'Položky, zostavy, kroky, prirážka a texty ponuky každého konfigurátora.',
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
    kluc: 'firma',
    nazov: 'Firma a ponuka',
    popis: 'Údaje firmy a logo do PDF ponuky, úvod a záver ponuky a jej platnosť.',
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
    kluc: 'ai',
    nazov: 'AI',
    popis: 'Asistent AI pre celú aplikáciu: vypínač, denné limity, stav kľúča a spotreba.',
    skupina: 'firma',
    vidia: ['admin'],
    tag: 'AI',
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

/** „Správa“ v hornej lište a palete: iba rola, ktorá vidí aspoň jednu obrazovku. */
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
  return obrazovkySpravy(rola).map((o) => ({
    id: `sprava-${o.kluc}`,
    tag: o.tag,
    nazov: o.nazov,
    druh: `Správa · ${nazovSkupiny(o.skupina)}`,
    kluceHladania: `správa ${nazovSkupiny(o.skupina)}`,
    odZnakov: 1,
    ciel: { href: trasaSpravy(o.kluc as KlucSpravy) },
  }))
}

// ---------------------------------------------------------------------------------------------------------------
// Úvodná stránka Správy – texty počtov na kartách (iba tam, kde sa dajú zistiť lacno)
// ---------------------------------------------------------------------------------------------------------------

/** „4 používatelia“, „5 používateľov · 1 deaktivovaný“. */
export function textPoctuPouzivatelov(pouzivatelia: readonly { aktivny: boolean }[]): string {
  const deaktivovani = pouzivatelia.filter((p) => !p.aktivny).length
  const pocet = plural(pouzivatelia.length, 'používateľ', 'používatelia', 'používateľov')
  return deaktivovani > 0 ? `${pocet} · ${plural(deaktivovani, 'deaktivovaný', 'deaktivovaní', 'deaktivovaných')}` : pocet
}

/** „Všetky údaje firmy sú vyplnené“ alebo „V ponuke chýbajú 3 údaje firmy“ (zástupné texty v PDF). */
export function textUdajovFirmy(chybaju: readonly string[]): string {
  if (chybaju.length === 0) return 'Všetky údaje firmy sú vyplnené'
  return `V ponuke ${chybaju.length === 1 ? 'chýba' : chybaju.length < 5 ? 'chýbajú' : 'chýba'} ${plural(chybaju.length, 'údaj', 'údaje', 'údajov')} firmy`
}

/** „Zapnutá · dnes 12 volaní“ / „Vypnutá“. */
export function textStavuAi(zapnute: boolean, volaniaDnes: number): string {
  return zapnute ? `Zapnutá · dnes ${plural(volaniaDnes, 'volanie', 'volania', 'volaní')}` : 'Vypnutá pre celú aplikáciu'
}

/** „27 dodávateľov“, „27 dodávateľov · 2 neaktívni“; prázdne „Zatiaľ žiadny dodávateľ“. */
export function textPoctuDodavatelov(dodavatelia: readonly { aktivny: boolean }[]): string {
  if (dodavatelia.length === 0) return 'Zatiaľ žiadny dodávateľ'
  const neaktivni = dodavatelia.filter((x) => !x.aktivny).length
  const pocet = plural(dodavatelia.length, 'dodávateľ', 'dodávatelia', 'dodávateľov')
  return neaktivni > 0 ? `${pocet} · ${plural(neaktivni, 'neaktívny', 'neaktívni', 'neaktívnych')}` : pocet
}

/** „9 merných jednotiek · 48 sekcií · 8 miestností“ (iba aktívne záznamy). */
export function textPoctuCiselnikov(pocty: { jednotky: number; sekcie: number; miestnosti: number }): string {
  return [
    plural(pocty.jednotky, 'merná jednotka', 'merné jednotky', 'merných jednotiek'),
    plural(pocty.sekcie, 'sekcia', 'sekcie', 'sekcií'),
    plural(pocty.miestnosti, 'miestnosť', 'miestnosti', 'miestností'),
  ].join(' · ')
}

/** „18 konfigurátorov · 2 skryté · 1 vypnutý v novej zákazke“ (iba nenulové doplnky). */
export function textPoctuKonfiguratorov(moduly: readonly { skryty: boolean; predvoleneZapnuty: boolean }[]): string {
  const skryte = moduly.filter((m) => m.skryty).length
  const vypnute = moduly.filter((m) => !m.predvoleneZapnuty).length
  return [
    plural(moduly.length, 'konfigurátor', 'konfigurátory', 'konfigurátorov'),
    skryte > 0 ? plural(skryte, 'skrytý', 'skryté', 'skrytých') : 'všetky na rozcestníku',
    vypnute > 0 ? `${plural(vypnute, 'vypnutý', 'vypnuté', 'vypnutých')} v novej zákazke` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** „Prirážka 20 % · minimum 15 % · DPH 23 %“ (minimum iba ak je; vlastné prirážky konfigurátorov s počtom). */
export function textPravidielCien(p: { predvolenaPrirazka: string; minimalnaPrirazka: string | null; sadzbaDph: string }, vlastnych = 0): string {
  return [
    `Prirážka ${prirazkaVPoli(p.predvolenaPrirazka)} %`,
    p.minimalnaPrirazka === null ? 'bez minima' : `minimum ${prirazkaVPoli(p.minimalnaPrirazka)} %`,
    `DPH ${prirazkaVPoli(p.sadzbaDph)} %`,
    vlastnych > 0 ? `${plural(vlastnych, 'konfigurátor', 'konfigurátory', 'konfigurátorov')} s vlastnou` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Trasa nastavení jedného konfigurátora: `/sprava/konfiguratory/stavba-praca`. */
export function trasaKonfiguratora(kod: string): string {
  return `${trasaSpravy('konfiguratory')}/${kod}`
}

/** „Posledná zmena 12. 11. 2026 o 21:05 · Eva“; bez záznamov „Zatiaľ bez zmien“. */
export function textPoslednejZmeny(posledna: { kedy: string; kto: { meno: string } | null } | null): string {
  if (!posledna) return 'Zatiaľ bez zmien'
  return [`Posledná zmena ${formatujCas(posledna.kedy)}`, posledna.kto?.meno].filter(Boolean).join(' · ')
}
