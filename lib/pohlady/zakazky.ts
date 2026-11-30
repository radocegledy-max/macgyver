/**
 * Pohľad Prehľadu zákaziek (Main:256–285, rozbor §3.6, R34) a verzií rozpočtu (nad rámec dizajnu, R20):
 * karty zákaziek, počet so skloňovaním, zoskupenie problémov importu Excelu a zobrazenie porovnania dvoch verzií.
 *
 * Čisté funkcie bez Reactu. Sumy sú desatinné reťazce z enginu (dátová vrstva), tu sa iba skladajú texty.
 */
import type { PorovnanieVerzii, ZmenaPola } from '@/lib/data/porovnanie'
import type { PrehladVerzie, PrehladZakazky } from '@/lib/data/typy'
import type { StavZakazky } from '@/lib/db/typy'
import type { KodProblemu, ProblemImportu } from '@/lib/import/typy'
import { d } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, fpr, mjL, pct, plural } from '@/lib/kalkulacia/format'
import type { Cislo, Zavaznost } from '@/lib/kalkulacia/typy'
import { nazovFirmy } from '@/lib/firmy/vstupy'
import { cisloNaDveMiesta, modulPodlaKodu } from '@/lib/moduly'
import { formatujCas } from '@/lib/store/texty'
import { STAV_VERZIE } from './verzia'
import { overenePre } from '@/lib/vies/normalizuj'
import { datumOverenia } from '@/lib/vies/texty'

// ---------------------------------------------------------------------------------------------------------------
// Karty zákaziek
// ---------------------------------------------------------------------------------------------------------------

/** „1 zákazka“, „2 zákazky“, „5 zákaziek“ (R34; Main:263 má „1 zákazka“ natvrdo). */
export function textPoctuZakaziek(n: number): string {
  return plural(n, 'zákazka', 'zákazky', 'zákaziek')
}

export type KartaZakazky = {
  id: string
  /** číslo zákazky „RRRR-NNN“ */
  cislo: string
  nazov: string
  /** „verzia 1 · [KLIENT] · [ADRESA]“ – zástupné texty, kým údaj chýba (Main:275) */
  popis: string
  verziaId: string | null
  cisloVerzie: number | null
  pocetVerzii: number
  bezDph: Cislo | null
  sDph: Cislo | null
  zisk: Cislo | null
  /** „14 z 18 bez upozornení“; bez rozpočtu prázdne */
  odznak: string
  /** odznak: `warn` = niektorý modul má upozornenie, `profit` = všetky bez upozornení */
  ton: 'warn' | 'profit'
  aktivna: boolean
  /** posledná verzia je odoslaná (uzamknutá) */
  odoslana: boolean
  /** posledná zmena: „12. 11. 2026 o 10:05 · Eva Nováková“ */
  zmenene: string
  /** posledná zmena – ISO 8601 (triedenie) a kto */
  zmeneneKedy: string
  zmeneneKto: string | null
  /** stav zákazky (evidencia, Koncept 2 §5) */
  stav: StavZakazky
  klient: PrehladZakazky['klient']
  /** firma, ktorá ponuku vystavuje (kolo k9; prázdny názov = „Firma bez názvu“) */
  firma: { id: string; nazov: string }
  verziaRiadku: number
  archivovana: boolean
  /** AI asistent pre zákazku (vypínač v úprave zákazky, iba Admin) */
  aiPovolene: boolean
}

/**
 * Kde pokračovať pri otvorení zákazky (Koncept 3 §4.1): zákazka s ocenenými položkami sa otvorí na Ponuke (prehľad
 * konfigurátorov, kontrola s tým, čo chýba, a „Upraviť“ do skladania), prázdna na kroku 1 (Konfigurátory).
 */
export function cielOtvorenia(bezDph: Cislo | null): 'ponuka' | 'konfiguratory' {
  return bezDph !== null && d(bezDph).gt(0) ? 'ponuka' : 'konfiguratory'
}

export function kartaZakazky(z: PrehladZakazky, aktivnaId: string | null): KartaZakazky {
  const sumy = z.sumy
  const bez = sumy ? sumy.pocetModulov - sumy.pocetSUpozornenim : 0
  const kedy = formatujCas(z.zmenene.kedy)
  return {
    id: z.id,
    cislo: z.cislo,
    nazov: z.nazov,
    popis: [z.verzia ? `verzia ${z.verzia.cislo}` : 'bez verzie', z.klient.meno ?? '[KLIENT]', z.klient.adresa ?? '[ADRESA]'].join(' · '),
    verziaId: z.verzia?.id ?? null,
    cisloVerzie: z.verzia?.cislo ?? null,
    pocetVerzii: z.pocetVerzii,
    bezDph: sumy?.bezDph ?? null,
    sDph: sumy?.sDph ?? null,
    zisk: sumy?.zisk ?? null,
    odznak: sumy ? `${bez} z ${sumy.pocetModulov} bez upozornení` : '',
    ton: sumy && sumy.pocetSUpozornenim === 0 ? 'profit' : 'warn',
    aktivna: z.id === aktivnaId,
    odoslana: z.verzia?.uzamknuta ?? false,
    zmenene: [kedy, z.zmenene.kto].filter(Boolean).join(' · '),
    zmeneneKedy: z.zmenene.kedy,
    zmeneneKto: z.zmenene.kto,
    stav: z.stav,
    klient: z.klient,
    firma: { id: z.firma.id, nazov: nazovFirmy(z.firma) },
    verziaRiadku: z.verziaRiadku,
    archivovana: z.archivovana !== null,
    aiPovolene: z.aiPovolene,
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Firemný odberateľ (kolo k9) – IČO, DIČ, IČ DPH a overenie vo VIES v údajoch zákazky a v kontrole ponuky
// ---------------------------------------------------------------------------------------------------------------

/** Stav IČ DPH klienta: platne / neplatne overené vo VIES pre číslo v zákazke, neoverené, alebo IČ DPH chýba. */
export type StavIcDphKlienta = 'platne' | 'neplatne' | 'neoverene' | 'chyba'

/** Stav IČ DPH klienta – uložený výsledok VIES platí, iba ak patrí k číslu v zákazke (`overenePre`). */
export function stavIcDphKlienta(k: Pick<PrehladZakazky['klient'], 'icDph' | 'vies'>): StavIcDphKlienta {
  if (!k.icDph?.trim()) return 'chyba'
  if (!k.vies || !overenePre(k.vies, k.icDph)) return 'neoverene'
  return k.vies.stav
}

/**
 * IČ DPH je slovenské („SK2020000001“, aj s medzerami a malými písmenami) – prenesenie daňovej povinnosti pri
 * stavebných prácach sa ponúkne iba pri ňom (kolo k23 a-B9).
 */
export function jeSlovenskeIcDph(icDph: string | null | undefined): boolean {
  return /^SK/.test((icDph ?? '').replace(/\s+/g, '').toUpperCase())
}

/** Má klient firemné údaje (IČO, DIČ alebo IČ DPH)? Fyzická osoba nie – obrazovka sa netvári ako formulár pre firmu. */
export function maFiremneUdaje(k: Pick<PrehladZakazky['klient'], 'ico' | 'dic' | 'icDph'>): boolean {
  return Boolean(k.ico?.trim() || k.dic?.trim() || k.icDph?.trim())
}

/**
 * Tichý riadok overenia pod IČ DPH v údajoch zákazky: „Platné vo VIES · overené 24. 11. 2026“, „Vo VIES nie je
 * platné · overené …“ (výstražne), „Neoverené vo VIES“; bez IČ DPH null.
 */
export function textOvereniaKlienta(k: Pick<PrehladZakazky['klient'], 'icDph' | 'vies'>): { text: string; ton: 'platne' | 'vystraha' | 'tichy' } | null {
  const stav = stavIcDphKlienta(k)
  if (stav === 'chyba') return null
  if (stav === 'neoverene' || !k.vies) return { text: 'Neoverené vo VIES', ton: 'tichy' }
  const kedy = datumOverenia(k.vies.kedy)
  const datum = kedy ? ` · overené ${kedy}` : ''
  return stav === 'platne' ? { text: `Platné vo VIES${datum}`, ton: 'platne' } : { text: `Vo VIES nie je platné${datum}`, ton: 'vystraha' }
}

// ---------------------------------------------------------------------------------------------------------------
// Verzie
// ---------------------------------------------------------------------------------------------------------------

export type RiadokVerzie = {
  id: string
  cislo: number
  /** „Verzia 2“ */
  nazov: string
  /** „rozpracovaná“, „odoslaná“ … */
  stav: string
  uzamknuta: boolean
  /** „odoslaná 12. 11. 2026 o 10:05 · Eva Nováková“ alebo „vytvorená … · …“ */
  kto: string
  bezDph: Cislo
  /** najnovšia verzia zákazky (iba tá sa dá upravovať a odoslať) */
  posledna: boolean
  /** verzia otvorená v aplikácii */
  otvorena: boolean
}

export function riadkyVerzii(verzie: readonly PrehladVerzie[], otvorenaId: string | null): RiadokVerzie[] {
  const najvyssia = Math.max(0, ...verzie.map((v) => v.cislo))
  return verzie.map((v) => {
    const udalost = v.uzamknuta ? { slovo: 'odoslaná', ...v.uzamknuta } : { slovo: 'vytvorená', ...v.vytvorene }
    return {
      id: v.id,
      cislo: v.cislo,
      nazov: `Verzia ${v.cislo}`,
      stav: STAV_VERZIE[v.stav],
      uzamknuta: v.uzamknuta !== null,
      kto: [`${udalost.slovo} ${formatujCas(udalost.kedy)}`, udalost.kto].filter(Boolean).join(' · '),
      bezDph: v.sumy.bezDph,
      posledna: v.cislo === najvyssia,
      otvorena: v.id === otvorenaId,
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Problémy importu Excelu – zoskupené podľa závažnosti a kódu (nie stovky riadkov pod sebou)
// ---------------------------------------------------------------------------------------------------------------

/** Krátky názov druhu problému importéra. */
export const NAZVY_PROBLEMOV: Record<KodProblemu, string> = {
  chybaHarok: 'Chýbajúci hárok',
  nepouzityHarok: 'Hárok sa neimportuje',
  chybaHlavicka: 'Chýba hlavička tabuľky',
  chybaSuctovyRiadok: 'Chýba riadok so súčtom',
  sadzbaDph: 'Sadzba DPH',
  chybaPredmet: 'Položka bez názvu',
  chybaMj: 'Chýba merná jednotka',
  textVCiselnomPoli: 'Text v číselnom poli',
  cisloAkoText: 'Číslo zapísané ako text',
  chybaVBunke: 'Chyba v bunke',
  vzorecSOdkazom: 'Vzorec s odkazom na iný hárok',
  nerozpoznanyVzorec: 'Nerozpoznaný vzorec',
  chybaVzorecPredaja: 'Chybný vzorec predaja',
  nulovaCena: 'Nákup 0 € – položka bez ceny',
  prirazkaExcelu: 'Prirážka hárku z Excelu',
  prirazkaZParametra: 'Prirážka z Nastavení',
  odkazNaInyRiadok: 'Vzorec berie iný riadok',
  chybnyVzorecRiadka: 'Chybný vzorec riadka',
  mimoSuctu: 'Položka mimo súčtu',
  mimoSuctuBezCeny: 'Mimo súčtu a bez ceny',
  dvojitySucet: 'Dvojitý súčet',
  skryteRiadky: 'Skryté riadky',
  rozdielRiadku: 'Rozdiel v riadku oproti Excelu',
  rozdielSuctu: 'Rozdiel v súčte oproti Excelu',
  nezaradenyText: 'Nezaradený text',
  bezTerminu: 'Bez termínu',
}

const PORADIE_ZAVAZNOSTI: readonly Zavaznost[] = ['chyba', 'varovanie', 'info']
const NAZVY_ZAVAZNOSTI: Record<Zavaznost, string> = { chyba: 'Chyby', varovanie: 'Upozornenia', info: 'Na vedomie' }

export type SkupinaProblemov = {
  zavaznost: Zavaznost
  /** „Chyby“, „Upozornenia“, „Na vedomie“ */
  nazov: string
  pocet: number
  druhy: {
    kod: KodProblemu
    nazov: string
    pocet: number
    /** prvé výskyty: „Stavba!F12 – Nákup 0 € …“ */
    priklady: string[]
    /** ďalšie výskyty, ktoré sa nevypisujú */
    dalsie: number
  }[]
}

/** Zoskupí problémy importu podľa závažnosti (chyby, upozornenia, na vedomie) a kódu, s najviac `priklady` výskytmi. */
export function zoskupProblemy(problemy: readonly ProblemImportu[], priklady = 3): SkupinaProblemov[] {
  return PORADIE_ZAVAZNOSTI.flatMap((zavaznost) => {
    const tieto = problemy.filter((p) => p.zavaznost === zavaznost)
    if (tieto.length === 0) return []
    const podlaKodu = new Map<KodProblemu, ProblemImportu[]>()
    for (const p of tieto) podlaKodu.set(p.kod, [...(podlaKodu.get(p.kod) ?? []), p])
    const druhy = [...podlaKodu]
      .map(([kod, zoznam]) => ({
        kod,
        nazov: NAZVY_PROBLEMOV[kod] ?? kod,
        pocet: zoznam.length,
        priklady: zoznam.slice(0, priklady).map((p) => {
          const miesto = [p.harok, p.bunka].filter(Boolean).join('!')
          return miesto ? `${miesto} – ${p.text}` : p.text
        }),
        dalsie: Math.max(0, zoznam.length - priklady),
      }))
      .sort((a, b) => b.pocet - a.pocet)
    return [{ zavaznost, nazov: NAZVY_ZAVAZNOSTI[zavaznost], pocet: tieto.length, druhy }]
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Porovnanie verzií
// ---------------------------------------------------------------------------------------------------------------

const NAZVY_POLI: Record<string, string> = {
  predmet: 'Predmet',
  mj: 'MJ',
  vykres: 'Výkres',
  dodavatel: 'Dodávateľ',
  poznamka: 'Poznámka',
  internaPoznamka: 'Interná poznámka',
  mnozstvo: 'Množstvo',
  vazba: 'Väzba na výmeru',
  vazbaPrerusena: 'Väzba ručne prepísaná',
  nakupMj: 'Nákup / MJ',
  rezim: 'Režim ceny',
  vlastnaPrirazka: 'Vlastná prirážka',
  pevnaCena: 'Pevná predajná cena',
  cennikovaCena: 'Cenníková cena',
  rabat: 'Rabat',
  zapocitana: 'Započítaná do súčtu',
  katalogPolozkaId: 'Položka cenníka',
  poradie: 'Poradie',
  modul: 'Modul',
  sekcia: 'Sekcia',
  nazov: 'Názov',
  zapnuty: 'Zapnutý',
  prirazka: 'Prirážka modulu',
  poznamky: 'Poznámky',
  termin: 'Termín',
  platby: 'Platobné podmienky',
  hodnota: 'Hodnota',
  vyraz: 'Výraz',
  sadzbaDph: 'Sadzba DPH',
  prenesenieDanovejPovinnosti: 'Prenesenie daňovej povinnosti',
}

const REZIMY: Record<string, string> = { inherit: 'prirážka modulu', own: 'vlastná prirážka', fixed: 'pevná cena', list: 'cenník − rabat' }
const CENY = new Set(['nakupMj', 'pevnaCena', 'cennikovaCena'])
const PODIELY = new Set(['vlastnaPrirazka', 'prirazka', 'rabat', 'sadzbaDph'])
/**
 * Polia s interným údajom (náklad, prirážka, rabat) – ukážu sa iba pri zapnutom „Zobraziť náklad a zisk“ (kolo k20 C4);
 * aj režim ceny („prirážka modulu → vlastná prirážka“ hovorí o prirážke – kolo k23 b-C2).
 */
const INTERNE_POLIA = new Set(['nakupMj', 'vlastnaPrirazka', 'prirazka', 'rabat', 'rezim'])

export function nazovPola(pole: string): string {
  return pole.startsWith('udaje.') ? `Údaje – ${pole.slice(6)}` : (NAZVY_POLI[pole] ?? pole)
}

/** Hodnota poľa na zobrazenie: cena „4,80 €“, prirážka „20,0 %“, áno / nie, „—“ pri prázdnej. */
export function hodnotaPola(pole: string, x: unknown): string {
  if (x === null || x === undefined || x === '') return '—'
  if (typeof x === 'boolean') return x ? 'áno' : 'nie'
  if (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x)) {
    if (CENY.has(pole)) return `${fpr(x)} €`
    if (PODIELY.has(pole)) return pct(x)
    if (pole === 'mnozstvo' || pole === 'hodnota') return fcislo(x, 0, 3)
  }
  if (pole === 'rezim' && typeof x === 'string') return REZIMY[x] ?? x
  if (pole === 'mj' && typeof x === 'string') return mjL(x)
  if (pole === 'modul' && typeof x === 'string') return modulPodlaKodu(x)?.nazov ?? x
  if (typeof x === 'object') return Array.isArray(x) ? plural(x.length, 'záznam', 'záznamy', 'záznamov') : 'zmenené'
  return String(x)
}

/** Rozdiel so znamienkom: „+126,00 €“, „-12,00 €“, „0,00 €“. */
export function rozdielEur(x: Cislo): string {
  return d(x).gt(0) ? `+${eur(x)}` : eur(x)
}

/** `interne` = náklad, prirážka alebo rabat – obrazovka ho ukáže iba pri zapnutých interných údajoch. */
export type ZmenaNaZobrazenie = { pole: string; stara: string; nova: string; interne?: true }

const zobrazZmeny = (zmeny: readonly ZmenaPola[]): ZmenaNaZobrazenie[] =>
  zmeny.map((z) => ({
    pole: nazovPola(z.pole),
    stara: hodnotaPola(z.pole, z.stara),
    nova: hodnotaPola(z.pole, z.nova),
    ...(INTERNE_POLIA.has(z.pole) ? { interne: true as const } : {}),
  }))

/** Krátke označenie verzie „v1“ – riadky porovnania pri úzkej šírke (kolo k22 C7). */
export function skratkaVerzie(cislo: number): string {
  return `v${cislo}`
}

/**
 * Riadok porovnania pri úzkej šírke (pod 768 px, kde nie je hlavička stĺpcov – kolo k22 C7): všetky tri čísla s jasným
 * priradením – „v1 57 886,52 €“, „v2 54 655,37 €“, „(−3 231,15 €)“ (obrazovka ich spojí šípkou).
 */
export function uzkyRiadokPorovnania(
  skratky: { stara: string; nova: string },
  r: { stara: Cislo; nova: Cislo; rozdiel: string },
): { stara: string; nova: string; rozdiel: string } {
  return { stara: `${skratky.stara} ${eur(r.stara)}`, nova: `${skratky.nova} ${eur(r.nova)}`, rozdiel: `(${r.rozdiel})` }
}

/** `interne` = riadok Zisk – iba pri zapnutých interných údajoch. */
export type RiadokPorovnaniaSum = { popis: string; stara: Cislo; nova: Cislo; rozdiel: string; zmenene: boolean; interne?: true }

export type PohladPorovnania = {
  bezZmien: boolean
  /** súčty zákazky: bez DPH, DPH, s DPH, zisk (obe verzie neplatiteľa DPH: Spolu, zisk) */
  sucty: RiadokPorovnaniaSum[]
  /** iba zmenené moduly */
  moduly: {
    kod: string
    cislo: number | null
    nazov: string
    stara: Cislo
    nova: Cislo
    rozdiel: string
    /** „+1 · −2 · 1 zmenená“, „6 zmenených“ (kolo k23 b-C2) */
    polozky: string
    zmeny: ZmenaNaZobrazenie[]
  }[]
  pridane: { id: string; predmet: string; modul: string; predaj: string }[]
  odobrate: { id: string; predmet: string; modul: string; predaj: string }[]
  zmenene: { id: string; predmet: string; modul: string; zmeny: ZmenaNaZobrazenie[]; predaj: string }[]
  /** počet položiek, ktorým sa iba prepočítala suma (výmera, prirážka modulu) */
  prepocitane: number
  vymery: { nazov: string; zmeny: ZmenaNaZobrazenie[] }[]
  sekcie: string[]
  zakazka: ZmenaNaZobrazenie[]
}

/** „08 Kovovýroba“ – číslo na dve miesta ako v Ponuke a Skladaní (kolo k20 C4). */
const nazovModulu = (kod: string) => {
  const m = modulPodlaKodu(kod)
  return m ? `${cisloNaDveMiesta(m.cislo)} ${m.nazov}` : kod
}

const zmenaSumy = (popis: string, s: { stara: Cislo; nova: Cislo; rozdiel: Cislo }): RiadokPorovnaniaSum => ({
  popis,
  stara: s.stara,
  nova: s.nova,
  rozdiel: rozdielEur(s.rozdiel),
  zmenene: !d(s.rozdiel).isZero(),
})

const predajRiadku = (stara: Cislo | null, nova: Cislo | null) =>
  stara === nova ? eur(nova) : `${eur(stara)} → ${eur(nova)}`

/**
 * Porovnanie dvoch verzií (`porovnajRozpocty`) → texty na zobrazenie v štýle tabuľky modulov Zhrnutia. Zisk a zmeny
 * nákupu, prirážok a rabatu sú označené `interne` – obrazovka ich pri vypnutých interných údajoch vynechá
 * (`bezInternych`).
 */
export function pohladPorovnania(p: PorovnanieVerzii): PohladPorovnania {
  // obe verzie bez DPH (firma nie je platiteľ – kolo k10): jedna suma „Spolu“, nie tri rovnaké čísla
  const bezDph = !p.zakazka.platitelDph.stara && !p.zakazka.platitelDph.nova
  return {
    bezZmien: p.bezZmien,
    sucty: bezDph
      ? [zmenaSumy('Spolu', p.zakazka.bezDph), { ...zmenaSumy('Zisk', p.zakazka.zisk), interne: true }]
      : [
          zmenaSumy('Spolu bez DPH', p.zakazka.bezDph),
          zmenaSumy('DPH', p.zakazka.dph),
          zmenaSumy('Spolu s DPH', p.zakazka.sDph),
          { ...zmenaSumy('Zisk', p.zakazka.zisk), interne: true },
        ],
    moduly: p.moduly
      .filter((m) => !d(m.predaj.rozdiel).isZero() || !d(m.naklad.rozdiel).isZero() || m.zmeny.length > 0 || m.pridane + m.odobrate + m.zmenene > 0)
      .map((m) => ({
        kod: m.kod,
        cislo: modulPodlaKodu(m.kod)?.cislo ?? null,
        nazov: m.nazov,
        stara: m.predaj.stara,
        nova: m.predaj.nova,
        rozdiel: rozdielEur(m.predaj.rozdiel),
        polozky: [m.pridane && `+${m.pridane}`, m.odobrate && `−${m.odobrate}`, m.zmenene && plural(m.zmenene, 'zmenená', 'zmenené', 'zmenených')].filter(Boolean).join(' · '),
        zmeny: zobrazZmeny(m.zmeny),
      })),
    pridane: p.polozky.pridane.map((x) => ({ id: x.id, predmet: x.predmet || 'Bez názvu', modul: nazovModulu(x.modul), predaj: eur(x.predaj) })),
    odobrate: p.polozky.odobrate.map((x) => ({ id: x.id, predmet: x.predmet || 'Bez názvu', modul: nazovModulu(x.modul), predaj: eur(x.predaj) })),
    zmenene: p.polozky.zmenene.map((x) => ({
      id: x.id,
      predmet: x.predmet || 'Bez názvu',
      modul: nazovModulu(x.modul),
      zmeny: zobrazZmeny(x.zmeny),
      predaj: predajRiadku(x.predaj.stara, x.predaj.nova),
    })),
    prepocitane: p.polozky.prepocitane.length,
    vymery: [
      ...p.vymery.pridane.map((v) => ({ nazov: v.nazov, zmeny: [{ pole: 'Výmera', stara: '—', nova: 'pridaná' }] })),
      ...p.vymery.odobrate.map((v) => ({ nazov: v.nazov, zmeny: [{ pole: 'Výmera', stara: 'bola', nova: 'odobratá' }] })),
      ...p.vymery.zmenene.map((v) => ({
        nazov: v.nazov,
        zmeny: v.zmeny.length > 0 ? zobrazZmeny(v.zmeny) : [{ pole: 'Hodnota', stara: hodnotaPola('hodnota', v.hodnota.stara), nova: hodnotaPola('hodnota', v.hodnota.nova) }],
      })),
    ],
    sekcie: [
      ...p.sekcie.pridane.map((s) => `Pridaná sekcia „${s.nazov}“ (${nazovModulu(s.modul)})`),
      ...p.sekcie.odobrate.map((s) => `Odobratá sekcia „${s.nazov}“ (${nazovModulu(s.modul)})`),
      ...p.sekcie.premenovane.map((s) => `Sekcia „${s.stara}“ → „${s.nova}“ (${nazovModulu(s.modul)})`),
    ],
    zakazka: zobrazZmeny(p.zakazka.zmeny),
  }
}

/**
 * Porovnanie bez interných údajov (vypnuté „Zobraziť náklad a zisk“ – kolo k20 C4): bez riadku Zisk a bez zmien
 * nákupu, prirážok a rabatu; položka či konfigurátor, ktorým sa zmenila iba suma, ostávajú (rozdiel predaja nie je
 * interný údaj).
 */
export function bezInternych(p: PohladPorovnania): PohladPorovnania {
  const zmeny = (z: readonly ZmenaNaZobrazenie[]) => z.filter((x) => !x.interne)
  return {
    ...p,
    sucty: p.sucty.filter((s) => !s.interne),
    moduly: p.moduly.map((m) => ({ ...m, zmeny: zmeny(m.zmeny) })),
    zmenene: p.zmenene.map((x) => ({ ...x, zmeny: zmeny(x.zmeny) })),
    vymery: p.vymery.map((v) => ({ ...v, zmeny: zmeny(v.zmeny) })),
    zakazka: zmeny(p.zakazka),
  }
}
