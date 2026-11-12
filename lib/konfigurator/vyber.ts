/**
 * Pohľad Konfigurátor (docs/KONCEPT-2.md §3) – čisté funkcie výberu z cenníka: kroky (sekcie cenníka v poradí šablóny
 * + sekcie zákazky mimo nich), obsah kroku (karty cenníka s vybranými položkami zákazky a položky mimo cenníka),
 * hľadanie naprieč sekciami, stepper množstva a operácie pridania. Peniaze a množstvá počíta engine a decimal.js,
 * zmeny dát sú operácie z `lib/operacie`. Párovanie s cenníkom a položku zákazky z cenníka robí `lib/cennik`.
 */
import { polozkaZCennika, sekciaZakazky, zhodaHladania, type PolozkaCennikaZaklad } from '@/lib/cennik'
import type { Cislo, Polozka, Rozpocet, Sekcia, VysledokModulu } from '@/lib/kalkulacia'
import { parseNum } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { NovaPolozka, Operacia } from '@/lib/operacie'
import { naPresnost, novaPolozka, odstranPolozku, pridajPolozku, zapisBunku } from '@/lib/operacie'
import { vRozsahu } from '@/lib/operacie/cisla'
import type { PolozkaKonfiguratora, SekciaKonfiguratora } from '@/lib/sprava/typy'

/** Názov kroku pre položky cenníka bez sekcie („nezaradené“) a sekcia zákazky, ktorá pre ne vznikne. */
export const NAZOV_NEZARADENYCH = 'Ostatné'

/** Krok konfigurátora = sekcia. */
export type KrokVyberu = {
  /** `s:<id sekcie zákazky>`, alebo `c:<kľúč sekcie cenníka>`, kým zákazka sekciu nemá */
  id: string
  /** názov sekcie (nezaradené položky cenníka: „Ostatné“) */
  nazov: string
  /** sekcia zákazky; null = vznikne pri prvom výbere (tá istá dávka operácií) */
  sekciaId: string | null
  /** kľúč sekcie cenníka (`klucSekcie`; nezaradené = ''); null = sekcia zákazky, ktorú cenník nemá */
  klucCennika: string | null
  /** položky cenníka kroku v poradí cenníka */
  cennik: PolozkaKonfiguratora[]
}

/** Výber kroku: sekcia zákazky má prednosť, inak kľúč sekcie cenníka (po Späť pridania sekcie ostane ten istý krok). */
export type VybranyKrok = { sekciaId?: string | null; klucCennika?: string | null }

/**
 * Kroky konfigurátora: sekcie cenníka modulu v poradí šablóny (aj prázdne), sekcie mimo šablóny a nezaradené
 * (ako ich vráti `cennikModulu`) – každá spárovaná so sekciou zákazky podľa názvu (`sekciaZakazky`, každá sekcia
 * zákazky najviac raz) – a za nimi sekcie zákazky, ktoré cenník nemá, v poradí zákazky. Bez cenníka (Čitateľ, chyba)
 * = sekcie zákazky.
 */
export function krokyVyberu(cennik: readonly SekciaKonfiguratora[] | null, sekcie: readonly Sekcia[]): KrokVyberu[] {
  const zoradene = [...sekcie].sort((a, b) => a.poradie - b.poradie)
  const pouzite = new Set<string>()
  const kroky: KrokVyberu[] = []
  for (const s of cennik ?? []) {
    const nazov = s.nezaradene ? NAZOV_NEZARADENYCH : s.nazov
    const zs = sekciaZakazky(
      zoradene.filter((x) => !pouzite.has(x.id)),
      nazov,
    )
    if (zs) pouzite.add(zs.id)
    kroky.push({
      id: zs ? `s:${zs.id}` : `c:${s.kluc}`,
      nazov,
      sekciaId: zs?.id ?? null,
      klucCennika: s.kluc,
      cennik: s.polozky,
    })
  }
  for (const s of zoradene) {
    if (!pouzite.has(s.id)) kroky.push({ id: `s:${s.id}`, nazov: s.nazov, sekciaId: s.id, klucCennika: null, cennik: [] })
  }
  return kroky
}

/** Aktívny krok: podľa sekcie zákazky, potom podľa sekcie cenníka; inak prvý. */
export function aktivnyKrok<K extends Pick<KrokVyberu, 'sekciaId' | 'klucCennika'>>(kroky: readonly K[], vybrany: VybranyKrok | null): K | null {
  if (vybrany) {
    const podlaSekcie = vybrany.sekciaId ? kroky.find((k) => k.sekciaId === vybrany.sekciaId) : undefined
    if (podlaSekcie) return podlaSekcie
    const podlaCennika =
      vybrany.klucCennika !== undefined && vybrany.klucCennika !== null ? kroky.find((k) => k.klucCennika === vybrany.klucCennika) : undefined
    if (podlaCennika) return podlaCennika
  }
  return kroky[0] ?? null
}

/** Krok, v ktorom je položka zákazky (podľa jej sekcie). */
export function krokPolozky(kroky: readonly KrokVyberu[], sekciaId: string): KrokVyberu | null {
  return kroky.find((k) => k.sekciaId === sekciaId) ?? null
}

/** Karta cenníka v kroku: položka cenníka a jej položky v zákazke (v tejto sekcii, v poradí sekcie). */
export type KartaVyberu = { polozka: PolozkaKonfiguratora; instancie: Polozka[] }

/** Položka zákazky v sekcii, ktorá nie je kartou cenníka tohto kroku. */
export type IneVKroku = {
  polozka: Polozka
  /** bez odkazu na cenník (import, AI, ručne) – „mimo cenníka“ a „Uložiť do cenníka“ */
  mimoCennika: boolean
  /** položka cenníka modulu z inej sekcie (presunutá položka); null = mimo cenníka modulu */
  cennik: PolozkaKonfiguratora | null
}

export type ObsahKroku = { ine: IneVKroku[]; karty: KartaVyberu[] }

/** Položky sekcie zákazky v poradí sekcie (poradie, pri zhode poradie v poli – ako engine). */
export function polozkySekcie(polozky: readonly Polozka[], sekciaId: string | null): Polozka[] {
  if (sekciaId === null) return []
  return polozky
    .map((p, i) => ({ p, i }))
    .filter((x) => x.p.sekciaId === sekciaId)
    .sort((a, b) => a.p.poradie - b.p.poradie || a.i - b.i)
    .map((x) => x.p)
}

/**
 * Obsah kroku: karty cenníka (s vybranými položkami zákazky tej istej sekcie – jedna položka cenníka môže byť
 * v zákazke viackrát) a ostatné položky sekcie (mimo cenníka, alebo z inej sekcie cenníka). `cennikModulu` = všetky
 * položky cenníka modulu podľa id.
 */
export function obsahKroku(
  krok: Pick<KrokVyberu, 'sekciaId' | 'cennik'>,
  polozky: readonly Polozka[],
  cennikModulu: ReadonlyMap<string, PolozkaKonfiguratora>,
): ObsahKroku {
  const vKroku = new Set(krok.cennik.map((p) => p.id))
  const podlaCennika = new Map<string, Polozka[]>()
  const ine: IneVKroku[] = []
  for (const p of polozkySekcie(polozky, krok.sekciaId)) {
    const kat = p.katalogPolozkaId
    if (kat !== null && vKroku.has(kat)) {
      const zoznam = podlaCennika.get(kat)
      if (zoznam) zoznam.push(p)
      else podlaCennika.set(kat, [p])
    } else {
      ine.push({ polozka: p, mimoCennika: kat === null, cennik: kat === null ? null : (cennikModulu.get(kat) ?? null) })
    }
  }
  return { ine, karty: krok.cennik.map((p) => ({ polozka: p, instancie: podlaCennika.get(p.id) ?? [] })) }
}

/** Filter dodávateľa: '' = všetci, `bez` = položky bez dodávateľa, inak id. Vybrané karty ostávajú vždy. */
export function zodpovedaDodavatelovi(karta: KartaVyberu, dodavatel: string): boolean {
  if (dodavatel === '' || karta.instancie.length > 0) return true
  if (dodavatel === 'bez') return karta.polozka.dodavatel === null
  return karta.polozka.dodavatel?.id === dodavatel
}

/** Skupina výsledkov hľadania – krok (sekcia) a jeho karty, ktoré sedia na dotaz. */
export type SkupinaHladania = { krok: KrokVyberu; karty: KartaVyberu[] }

/**
 * Hľadanie v celom cenníku modulu (názov, kód, výrobca, kód produktu, popis, typ – `zhodaHladania`): výsledky po krokoch v ich
 * poradí, iba kroky s výsledkom. Karta nesie vybrané položky zákazky svojej sekcie.
 */
export function hladajVKrokoch(
  kroky: readonly KrokVyberu[],
  polozky: readonly Polozka[],
  cennikModulu: ReadonlyMap<string, PolozkaKonfiguratora>,
  dotaz: string,
  dodavatel = '',
): SkupinaHladania[] {
  const out: SkupinaHladania[] = []
  for (const krok of kroky) {
    const karty = obsahKroku(krok, polozky, cennikModulu).karty.filter(
      (k) => zhodaHladania(k.polozka, dotaz) && zodpovedaDodavatelovi(k, dodavatel),
    )
    if (karty.length > 0) out.push({ krok, karty })
  }
  return out
}

/** Súhrn kroku z výsledku enginu: počet vybraných položiek, predaj sekcie a upozornenia. */
export type SuhrnKroku = { pocet: number; predaj: Cislo; bezCeny: number; bezMnozstva: number }

export function suhrnKroku(krok: Pick<KrokVyberu, 'sekciaId'>, vm: Pick<VysledokModulu, 'sekcie'>): SuhrnKroku {
  const s = krok.sekciaId === null ? undefined : vm.sekcie.find((x) => x.sekciaId === krok.sekciaId)
  if (!s) return { pocet: 0, predaj: '0', bezCeny: 0, bezMnozstva: 0 }
  return { pocet: s.pocetPoloziek, predaj: s.predaj.zaokruhlene, bezCeny: s.bezCeny, bezMnozstva: s.bezMnozstva }
}

/** Stav kroku na zobrazenie: prázdna, vybrané, upozornenie (bez ceny alebo bez množstva). */
export function stavKroku(s: SuhrnKroku): 'prazdna' | 'vybrane' | 'upozornenie' {
  if (s.bezCeny > 0 || s.bezMnozstva > 0) return 'upozornenie'
  return s.pocet > 0 ? 'vybrane' : 'prazdna'
}

// ---------------------------------------------------------------------------------------------------------------
// Pridanie, množstvo
// ---------------------------------------------------------------------------------------------------------------

/** Kam pridať položku: krok (sekcia zákazky, alebo názov sekcie, ktorá vznikne) a sekcia, za ktorú sa nová vloží. */
export type CielPridania = {
  sekciaId: string | null
  nazov: string
  /**
   * sekcia zákazky predchádzajúceho kroku – nová sekcia sa vloží za ňu (poradie krokov = poradie v ponuke); null = na
   * začiatok; undefined = na koniec
   */
  za?: string | null
}

/**
 * Sekcia, za ktorú sa vloží nová sekcia kroku `index`: najbližší predchádzajúci krok, ktorý sekciu v zákazke má;
 * bez neho na začiatok (ak zákazka nejaké sekcie má), inak na koniec.
 */
export function sekciaPredKrokom(kroky: readonly Pick<KrokVyberu, 'sekciaId'>[], index: number): string | null | undefined {
  for (let i = index - 1; i >= 0; i--) {
    const s = kroky[i]?.sekciaId
    if (s) return s
  }
  return kroky.some((k) => k.sekciaId !== null) ? null : undefined
}

export type Pridanie = { operacie: Operacia[]; sekciaId: string; polozkaId: string }

/**
 * Operácie pridania položky do kroku jednou dávkou (jedno Späť): ak zákazka sekciu kroku ešte nemá, najprv
 * `sekcia.pridaj` (za sekciu predchádzajúceho kroku), potom `polozka.pridaj` (na koniec sekcie, alebo za `za` –
 * „Pridať ďalšiu“). Sekcia, ktorá medzičasom zmizla (Späť), sa založí znova.
 */
function pridanie(
  r: Rozpocet,
  kod: string,
  ciel: CielPridania,
  nova: NovaPolozka,
  idSekcie: string,
  za?: string,
): Pridanie | null {
  const m = r.moduly.find((x) => x.kod === kod)
  if (!m) return null
  const ops: Operacia[] = []
  let sekciaId = ciel.sekciaId !== null && m.sekcie.some((s) => s.id === ciel.sekciaId) ? ciel.sekciaId : null
  if (sekciaId === null) {
    sekciaId = idSekcie
    const zaSekciu = ciel.za === undefined || ciel.za === null || m.sekcie.some((s) => s.id === ciel.za) ? ciel.za : undefined
    ops.push(
      zaSekciu === undefined
        ? { typ: 'sekcia.pridaj', modul: kod, sekcia: { id: idSekcie, nazov: ciel.nazov } }
        : { typ: 'sekcia.pridaj', modul: kod, sekcia: { id: idSekcie, nazov: ciel.nazov }, za: zaSekciu },
    )
  }
  const zaPolozku = za !== undefined && m.polozky.some((p) => p.id === za && p.sekciaId === sekciaId) ? za : undefined
  ops.push(...pridajPolozku(kod, sekciaId, nova, zaPolozku))
  return { operacie: ops, sekciaId, polozkaId: nova.id }
}

/** „Pridať“ / „Pridať ďalšiu“ z cenníka: položka zákazky z aktuálnej ceny cenníka (`polozkaZCennika`). */
export function pridanieZCennika(
  r: Rozpocet,
  kod: string,
  ciel: CielPridania,
  p: PolozkaCennikaZaklad,
  ids: { polozka: string; sekcia: string },
  za?: string,
): Pridanie | null {
  return pridanie(r, kod, ciel, polozkaZCennika(p, { id: ids.polozka, vymery: r.vymery }), ids.sekcia, za)
}

/** „Pridať ako novú položku“ (vlastná položka, mimo cenníka). */
export function pridanieVlastnej(r: Rozpocet, kod: string, ciel: CielPridania, nova: NovaPolozka, idSekcie: string): Pridanie | null {
  return pridanie(r, kod, ciel, nova, idSekcie)
}

/**
 * Stepper: množstvo ± 1 (decimal.js, presnosť množstva). Bez množstva: + dá 1, − nič. Výsledok ≤ 0 = položku
 * odobrať (null). Mimo rozsahu → bez zmeny (`'bezZmeny'`).
 */
export function krokMnozstva(mnozstvo: Cislo | null, smer: 1 | -1): Cislo | null | 'bezZmeny' {
  if (mnozstvo === null) return smer === 1 ? '1' : 'bezZmeny'
  const x = d(mnozstvo).plus(smer)
  if (x.lte(0)) return null
  const q = naPresnost(x.toFixed(), 'mnozstvo')
  return vRozsahu(q, 'mnozstvo') ? q : 'bezZmeny'
}

/** Zápis množstva z poľa steppera: 0 položku z ponuky vyradí (`polozka.odstran`), inak bunka `q:` (aj väzba). */
export function operacieMnozstva(r: Rozpocet, kod: string, id: string, text: string): Operacia[] {
  const num = parseNum(text)
  if (num !== null && d(num).isZero()) return odstranPolozku(r, kod, id)
  return zapisBunku(r, kod, `q:${id}`, text)
}

/** Ide položka z ponuky preč (pole s 0)? – na presun focusu a oznámenie pred vykonaním. */
export function jeOdobratie(text: string): boolean {
  const num = parseNum(text)
  return num !== null && d(num).isZero()
}

// ---------------------------------------------------------------------------------------------------------------
// Vlastná položka
// ---------------------------------------------------------------------------------------------------------------

export type VstupVlastnejPolozky = { nazov: string; mj: string; mnozstvo: string; nakup: string }

export type PoleVlastnej = keyof VstupVlastnejPolozky

export type VysledokVlastnej = { ok: true; polozka: NovaPolozka } | { ok: false; chyby: Partial<Record<PoleVlastnej, string>> }

/** MJ zo značky číselníka do položky zákazky („m²“ → „m2“, ako pole MJ v detaile riadku). */
export function mjPolozky(znacka: string): string {
  return znacka.trim().replace('m²', 'm2').slice(0, 20)
}

/**
 * Nová položka mimo cenníka z formulára „Pridať ako novú položku“: názov povinný, množstvo kladné (prázdne = 1),
 * nákup / MJ nepovinný (prázdny = bez ceny), režim nákup + prirážka modulu. Neplatné polia → hlášky pri poliach.
 */
export function vlastnaPolozka(id: string, vstup: VstupVlastnejPolozky): VysledokVlastnej {
  const chyby: Partial<Record<PoleVlastnej, string>> = {}
  const nazov = vstup.nazov.trim().slice(0, 500)
  if (nazov === '') chyby.nazov = 'Zadajte názov položky.'
  let mnozstvo: Cislo | null = '1'
  if (vstup.mnozstvo.trim() !== '') {
    const q = parseNum(vstup.mnozstvo)
    const x = q === null ? null : naPresnost(q, 'mnozstvo')
    if (x === null || d(x).lte(0) || !vRozsahu(x, 'mnozstvo')) chyby.mnozstvo = 'Zadajte množstvo, napr. 2 alebo 12,5.'
    else mnozstvo = x
  }
  let nakup: Cislo | null = null
  if (vstup.nakup.trim() !== '') {
    const c = parseNum(vstup.nakup)
    const x = c === null ? null : naPresnost(c, 'cena')
    if (x === null || d(x).isNeg() || !vRozsahu(x, 'cena')) chyby.nakup = 'Zadajte cenu, napr. 12,50.'
    else nakup = x
  }
  if (Object.keys(chyby).length > 0) return { ok: false, chyby }
  return { ok: true, polozka: novaPolozka(id, { predmet: nazov, mj: mjPolozky(vstup.mj), mnozstvo, nakupMj: nakup, rezim: 'inherit' }) }
}

/** Pohľad modulu v adrese (`?pohlad=`): Konfigurátor je predvolený. */
export type Pohlad = 'konfigurator' | 'tabulka' | 'klient'

export function pohladZAdresy(hodnota: string | string[] | null | undefined): Pohlad {
  const h = Array.isArray(hodnota) ? hodnota[0] : hodnota
  return h === 'tabulka' || h === 'klient' ? h : 'konfigurator'
}

/** Hľadanie adresy so zmeneným pohľadom (Konfigurátor = bez parametra); ostatné parametre ostanú. */
export function adresaPohladu(search: string, pohlad: Pohlad): string {
  const p = new URLSearchParams(search)
  if (pohlad === 'konfigurator') p.delete('pohlad')
  else p.set('pohlad', pohlad)
  const s = p.toString()
  return s ? `?${s}` : ''
}
