/**
 * Kontext pre model a súkromie – **jediné miesto**, ktoré skladá údaje zákazky do textu pre Claude API.
 *
 * Do kontextu ide iba `Rozpocet` (moduly, sekcie, položky, výmery, DPH) a výsledky enginu. Nejde tam:
 * meno, adresa ani kontakty klienta (`zakazka_klient`), názov zákazky (môže obsahovať meno), poznámky položiek
 * (pre klienta aj interné – voľný text môže niesť osobné údaje), dodávateľ ani voľné údaje okrem technických polí
 * (`udajePreModel`). Nákupné ceny a prirážky sú iba v kontexte modulu (rozpočtár ich vidí; klient nie).
 *
 * Poistka: `maskujPoziadavku` pred odoslaním nahradí v celej požiadavke každý výskyt citlivých reťazcov zákazky
 * (meno, adresa, e-mail, telefón klienta, názov zákazky) zástupným textom – aj keby sa dostali do textu položky.
 */
import type { Cislo, Polozka, Rozpocet, VysledokZakazky } from '@/lib/kalkulacia'
import { vypocitajZakazku } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { dlazdiceModulu, jeVecVMriezke, sucetKusov } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, KonfigModulu, MiestoKusu, Parameter, VyberMiestnosti } from '@/lib/kalkulacia/konfigurator/typy'
import { podmienkaSlovami, popisVyskytu } from '@/lib/konfigurator/dynamicky/prace'

import { MODULY } from '@/lib/moduly'

import { normalizuj } from './text'

/**
 * Technické voľné údaje položky (stĺpce hárkov modulov 2 – 18, excel.md kap. 3), ktoré model smie vidieť: výrobca,
 * kód produktu a rozmer určujú výrobok (návrh ceny), blok je výrobok alebo skupina v hárku („02_ KUCHYNSKÁ LINKA
 * VYBAVENIE“), miestnosť je číslo miestnosti („1.02“). Dodávateľ, poznámky a interné poznámky nie (voľný text, môže
 * niesť mená a kontakty).
 */
const POVOLENE_UDAJE = ['miestnost', 'vyrobca', 'rozmer', 'kodProduktu', 'typ', 'orientacia', 'profesia', 'material', 'blok', 'popis'] as const

/** Najdlhší údaj v kontexte (viacriadkové popisy okien a svietidiel majú stovky znakov). */
const MAX_UDAJ = 240

/**
 * Technické údaje položky pre model: povolené polia, biele znaky zlúčené, dlhý text skrátený, výkres („10_13“);
 * blok sa vynechá, ak je už začiatkom predmetu (predmet = „blok – podnázov“). Žiadny údaj → undefined.
 */
export function udajePreModel(p: Pick<Polozka, 'predmet' | 'vykres' | 'udaje'>): Record<string, string> | undefined {
  const out: Record<string, string> = {}
  for (const k of POVOLENE_UDAJE) {
    const v = p.udaje[k]?.replace(/\s+/g, ' ').trim()
    if (!v) continue
    if (k === 'blok' && normalizuj(p.predmet).startsWith(normalizuj(v))) continue
    out[k] = v.length > MAX_UDAJ ? `${v.slice(0, MAX_UDAJ - 1)}…` : v
  }
  const vykres = p.vykres.trim()
  if (vykres) out.vykres = vykres
  return Object.keys(out).length > 0 ? out : undefined
}

/** Citlivé údaje aktívnej zákazky (z `zakazka` a `zakazka_klient`) – iba na maskovanie, nikdy do kontextu. */
export type CitliveUdaje = {
  nazovZakazky?: string | null
  meno?: string | null
  adresa?: string | null
  email?: string | null
  telefon?: string | null
  poznamkaKlienta?: string | null
  /** firemný odberateľ (kolo k9): IČO, DIČ, IČ DPH a čo k nemu vrátil VIES (názov, adresa) */
  ico?: string | null
  dic?: string | null
  icDph?: string | null
  viesNazov?: string | null
  viesAdresa?: string | null
}

export const ZASTUPNY_TEXT = '[OSOBNÝ ÚDAJ]'

/** Reťazce, ktoré sa v požiadavke maskujú: celé hodnoty a slová mena (≥ 3 znaky), časti adresy pred čiarkou. */
export function citliveRetazce(u: CitliveUdaje): string[] {
  const out = new Set<string>()
  const pridaj = (s: string | null | undefined) => {
    const t = s?.trim()
    if (t && t.length >= 3) out.add(t)
  }
  pridaj(u.nazovZakazky)
  pridaj(u.meno)
  for (const slovo of u.meno?.split(/\s+/) ?? []) if (slovo.length >= 3 && !/^(ing|mgr|bc|phd|mudr|judr)\.?$/i.test(slovo)) pridaj(slovo)
  pridaj(u.adresa)
  for (const cast of u.adresa?.split(/[,\n]/) ?? []) pridaj(cast)
  pridaj(u.email)
  pridaj(u.telefon)
  if (u.telefon) pridaj(u.telefon.replace(/\s+/g, ''))
  pridaj(u.poznamkaKlienta)
  pridaj(u.ico)
  pridaj(u.dic)
  pridaj(u.icDph)
  // IČ DPH aj bez predpony krajiny (model by ho inak videl ako číslo)
  if (u.icDph && /^[A-Z]{2}/.test(u.icDph)) pridaj(u.icDph.slice(2))
  pridaj(u.viesNazov)
  for (const riadok of u.viesAdresa?.split(/[,\n]/) ?? []) pridaj(riadok)
  pridaj(u.viesAdresa)
  // dlhšie skôr (aby sa celé meno nahradilo celé, nie po slovách)
  return [...out].sort((a, b) => b.length - a.length)
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Nahradí citlivé reťazce v texte (bez ohľadu na veľkosť písmen). */
export function maskujText(text: string, citlive: readonly string[]): string {
  let t = text
  for (const c of citlive) t = t.replace(new RegExp(escapeRe(c), 'giu'), ZASTUPNY_TEXT)
  return t
}

/**
 * Hlboké maskovanie požiadavky (system, messages, výsledky nástrojov). Base64 dáta dokumentov (`data`) sa nemenia.
 */
export function maskujPoziadavku<T>(hodnota: T, citlive: readonly string[]): T {
  if (citlive.length === 0) return hodnota
  const prejdi = (x: unknown, kluc: string | null): unknown => {
    if (typeof x === 'string') return kluc === 'data' ? x : maskujText(x, citlive)
    if (Array.isArray(x)) return x.map((y) => prejdi(y, null))
    if (x && typeof x === 'object') {
      return Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, prejdi(v, k)]))
    }
    return x
  }
  return prejdi(hodnota, null) as T
}

// ---------------------------------------------------------------------------------------------------------------
// Kontext rozpočtu
// ---------------------------------------------------------------------------------------------------------------

type Sucty = { naklad: Cislo; predaj: Cislo; zisk: Cislo }

/** Veta pre model, keď firma zákazky nie je platiteľ DPH (kolo k10) – v kontexte zákazky aj v kontexte textov pre klienta. */
export const VETA_NEPLATITELA_PRE_MODEL =
  'Firma, ktorá ponuku vystavuje, nie je platiteľ DPH: sumy sú konečné, ponuka je bez DPH. V textoch pre klienta nepíš „s DPH“ ani „bez DPH“ – suma je „spolu“.'

/**
 * Prehľad zákazky pre model. Platiteľ DPH: sadzba, prenesenie a súčty bez DPH aj s DPH. Neplatiteľ (kolo k10): veta
 * `dph`, súčty bez sumy s DPH (sadzba ani prenesenie sa neuplatnia).
 */
export type KontextZakazky = {
  /** firma zákazky je platiteľ DPH */
  platitelDph: boolean
  /** neplatiteľ: `VETA_NEPLATITELA_PRE_MODEL` */
  dph?: string
  sadzbaDph?: Cislo
  prenesenieDanovejPovinnosti?: boolean
  sucty: Sucty & { sDph?: Cislo }
  vymery: { kod: string; nazov: string; mj: string; hodnota: Cislo | null; vyraz: string | null }[]
  moduly: {
    kod: string
    nazov: string
    zapnuty: boolean
    prirazka: Cislo
    pocetPoloziek: number
    bezCeny: number
    sucty: Sucty
  }[]
}

export type KontextModulu = {
  kod: string
  nazov: string
  zapnuty: boolean
  prirazka: Cislo
  sucty: Sucty
  sekcie: { id: string; nazov: string }[]
  polozky: {
    id: string
    sekciaId: string
    predmet: string
    mj: string
    /** efektívne množstvo (výmera pri väzbe) */
    mnozstvo: Cislo | null
    vazba: string | null
    nakupMj: Cislo | null
    rezim: string
    vlastnaPrirazka: Cislo | null
    pevnaCena: Cislo | null
    /** iba režim „list“: predaj = cenníková cena, nákup = cenník × (1 − rabat) */
    cennikovaCena?: Cislo | null
    rabat?: Cislo | null
    predajMj: Cislo | null
    predaj: Cislo | null
    stav: string[]
    /** technické údaje (`udajePreModel`) */
    udaje?: Record<string, string>
    /**
     * riadok vzniká z volieb dynamického konfigurátora (`konfigKluc`) – názov, množstvo ani cenu AI nenavrhuje, mení
     * ich iba voľba (docs/KONFIGURATOR-DYNAMICKY.md §5.4); pri ručných riadkoch pole chýba
     */
    zKonfiguratora?: true
  }[]
  upozornenia: string[]
}

/** Prehľad zákazky (všetky moduly) bez osobných údajov; platiteľ DPH podľa výsledku enginu (`vysledok.platitelDph`). */
export function kontextZakazky(rozpocet: Rozpocet, vysledok: VysledokZakazky = vypocitajZakazku(rozpocet)): KontextZakazky {
  const sucty = { naklad: vysledok.naklad.zaokruhlene, predaj: vysledok.dph.zaklad, zisk: vysledok.zisk.zaokruhlene }
  return {
    ...(vysledok.platitelDph
      ? {
          platitelDph: true,
          sadzbaDph: vysledok.sadzbaDph,
          prenesenieDanovejPovinnosti: vysledok.prenesenieDanovejPovinnosti,
          sucty: { ...sucty, sDph: vysledok.dph.sDph },
        }
      : { platitelDph: false, dph: VETA_NEPLATITELA_PRE_MODEL, sucty }),
    vymery: rozpocet.vymery.map((v) => ({ kod: v.kod, nazov: v.nazov, mj: v.mj, hodnota: vysledok.vymery.hodnoty[v.kod] ?? v.hodnota, vyraz: v.vyraz })),
    moduly: rozpocet.moduly.map((m) => {
      const r = vysledok.moduly[m.kod]
      return {
        kod: m.kod,
        nazov: m.nazov,
        zapnuty: m.zapnuty,
        prirazka: m.prirazka,
        pocetPoloziek: m.polozky.length,
        bezCeny: r?.bezCeny ?? 0,
        sucty: { naklad: r?.naklad.zaokruhlene ?? '0.00', predaj: r?.predaj.zaokruhlene ?? '0.00', zisk: r?.zisk.zaokruhlene ?? '0.00' },
      }
    }),
  }
}

/**
 * Jeden modul s položkami (bez poznámok) a výsledkami enginu. Generovaný riadok dynamického konfigurátora má
 * `zKonfiguratora: true` (kľúč voľby `konfigKluc` do kontextu nejde – modelu nič nehovorí).
 */
export function kontextModulu(rozpocet: Rozpocet, modulKod: string, vysledok: VysledokZakazky = vypocitajZakazku(rozpocet)): KontextModulu | null {
  const m = rozpocet.moduly.find((x) => x.kod === modulKod)
  const r = vysledok.moduly[modulKod]
  if (!m || !r) return null
  const podlaId = new Map(m.polozky.map((p) => [p.id, p]))
  return {
    kod: m.kod,
    nazov: m.nazov,
    zapnuty: m.zapnuty,
    prirazka: m.prirazka,
    sucty: { naklad: r.naklad.zaokruhlene, predaj: r.predaj.zaokruhlene, zisk: r.zisk.zaokruhlene },
    sekcie: [...m.sekcie].sort((a, b) => a.poradie - b.poradie).map((s) => ({ id: s.id, nazov: s.nazov })),
    polozky: r.poradiePoloziek.map((id) => {
      const p = podlaId.get(id)!
      const v = r.polozky[id]!
      const stav = [v.bezCeny ? 'bez ceny' : null, v.bezMnozstva ? 'bez množstva' : null, v.mimoSuctu ? 'mimo súčtu' : null].filter(
        (x): x is string => x !== null,
      )
      const udaje = udajePreModel(p)
      return {
        id: p.id,
        sekciaId: p.sekciaId,
        predmet: p.predmet,
        mj: p.mj,
        mnozstvo: v.mnozstvo,
        vazba: v.naviazana ? p.vazba : null,
        nakupMj: v.nakupMj,
        rezim: p.rezim,
        vlastnaPrirazka: p.vlastnaPrirazka,
        pevnaCena: p.pevnaCena,
        ...(p.rezim === 'list' ? { cennikovaCena: p.cennikovaCena, rabat: p.rabat } : {}),
        predajMj: v.predajMj,
        predaj: v.predaj,
        stav,
        ...(udaje ? { udaje } : {}),
        ...(p.konfigKluc !== null ? { zKonfiguratora: true as const } : {}),
      }
    }),
    upozornenia: r.upozornenia.map((u) => u.sprava),
  }
}

/**
 * Text kontextu do prvej správy (JSON bez medzier – menej tokenov, deterministické poradie kľúčov). `platitelDph` =
 * firma zákazky je platiteľ DPH (kolo k10; predvolene áno).
 */
export function textKontextu(rozpocet: Rozpocet, modulKod: string | null, platitelDph = true): string {
  const vysledok = vypocitajZakazku(rozpocet, { platitelDph })
  const casti: string[] = [`<zakazka>${JSON.stringify(kontextZakazky(rozpocet, vysledok))}</zakazka>`]
  if (modulKod) {
    const k = kontextModulu(rozpocet, modulKod, vysledok)
    if (k) casti.push(`<otvoreny_modul>${JSON.stringify(k)}</otvoreny_modul>`)
  }
  return casti.join('\n')
}

// ---------------------------------------------------------------------------------------------------------------
// Dynamické konfigurátory – práce (kolo k11)
// ---------------------------------------------------------------------------------------------------------------

/** Konfigurátor s definíciou pre kontext prác (kód, názov, ako ho vidí rozpočtár, a revízia definície). */
export type KonfiguratorPrac = { kod: string; nazov: string; definicia: DefiniciaKonfiguratora }

/** Predvolené miestnosti dlaždice slovami (ako ich vyberie klik). */
function textVyberu(v: VyberMiestnosti): string {
  switch (v.druh) {
    case 'vsetky':
      return 'všetky miestnosti'
    case 'ziadne':
      return 'žiadne (zvolí rozpočtár)'
    case 'soZnackou':
      return `miestnosti so značkou ${v.znacky.join(' alebo ')}`
    case 'bezZnaciek':
      return `miestnosti bez značiek ${v.znacky.join(', ')}`
    case 'prvaSoZnackou':
      return `prvá miestnosť so značkou ${v.znacka}`
  }
}

const MNOZSTVO_DLAZDICE: Readonly<Record<Dlazdica['mnozstvo']['druh'], string>> = {
  miestnosti: 'z miestností',
  kusy: 'kusy',
  vypinac: 'raz (zapnúť)',
  rozmer: 'dĺžka × výška',
  rucne: 'zadané množstvo',
  odvodene: 'odvodené z inej práce',
  zPrace: 'materiál z prác iného konfigurátora',
  plochyPrace: 'plochy práce iného konfigurátora',
  // vec (kolo k14) má v kontexte namiesto množstva „kde“ – text pre úplnosť typu
  kusyVMiestnostiach: 'kusy po miestnostiach',
}

/**
 * Miesto prvého kusu veci krátko: „wc>kupelna>inde“ (značka miestnosti, okno = s oknom, kazda = ktorákoľvek); kolo k17
 * (N5 A-3) so značkou „okrem“: „izba okrem mokra kuchyna>kazda>inde“ (03 – 05 také miesto nemajú – bajtovo bez zmeny).
 */
function textMiesta(predvolene: readonly MiestoKusu[]): string {
  const miesto = (k: MiestoKusu) => ('znacka' in k ? (k.okrem && k.okrem.length > 0 ? `${k.znacka} okrem ${k.okrem.join(' ')}` : k.znacka) : 'okno' in k ? 'okno' : 'kazda')
  return [...predvolene.map(miesto), 'inde'].join('>')
}

/**
 * Ako sa s vecami pracuje nástrojom – jedna veta do bloku konfigurátora, ktorý veci má (pri 01 / 02 nie je – ich
 * blok sa nemení ani o bajt). Návrh sa zadáva ako `miestnosti: ["navrh"]` – schéma nástroja ostáva tá istá (cache).
 */
const VETA_VECI =
  'Dlaždica s „kde“ je vec: kusy po miestnostiach. V navrhni_prace: miestnosti = kódy miestností, kusy = počet v každej (predvolene 1), ["navrh"] = podľa „navrh“, vynechané = 1 kus podľa „kde“ (značka miestnosti, okno = miestnosť s oknom, kazda = ktorákoľvek, inde = bez miestnosti). Zapnutá vec s rovnakými voľbami dostane kusy navyše. „doplnky“ = súčasti, ktoré sa dajú zapnúť (sucasti).'

/**
 * Veta o veciach pre definíciu: celá `VETA_VECI` (03 – bajtovo rovnako), pri definícii s mriežkou (04, kolo k15) bez
 * častí, ktoré jej veci nepoužívajú (návrh, okno, „kazda“, doplnky) – kratší text pre AI.
 */
function vetaVeci(definicia: DefiniciaKonfiguratora): string {
  if (!definicia.kroky.some((k) => k.zobrazenie === 'mriezka')) return VETA_VECI
  const veci = definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).filter((dl) => !dl.skryta && dl.mnozstvo.druh === 'kusyVMiestnostiach')
  const miesta = veci.flatMap((dl) => (dl.mnozstvo.druh === 'kusyVMiestnostiach' ? dl.mnozstvo.predvolene : []))
  let t = VETA_VECI
  if (!veci.some((dl) => dl.navrhMnozstva)) t = t.replace(', ["navrh"] = podľa „navrh“', '')
  if (!miesta.some((x) => 'okno' in x)) t = t.replace(', okno = miestnosť s oknom', '')
  if (!miesta.some((x) => 'kazda' in x)) t = t.replace(', kazda = ktorákoľvek', '')
  if (!veci.some((dl) => dl.sucasti.some((x) => !x.zapnuta))) t = t.replace(' „doplnky“ = súčasti, ktoré sa dajú zapnúť (sucasti).', '')
  return t
}

/**
 * Mriežka miestností (04, kolo k15) – jedna veta do bloku konfigurátora, ktorý má krok s mriežkou (01 / 03 ju nemajú –
 * ich blok sa nemení ani o bajt; schéma nástroja tiež nie). Počet je cieľový, aby „v kuchyni 8 zásuviek“ pri 7 nedalo 15.
 */
const VETA_MRIEZKY =
  'V kroku s „mriezka“ je kusy cieľový počet v každej zadanej miestnosti (nie navyše, 0 = žiadne), miestnosti treba zadať, iné voľby = ďalší stĺpec; ["zvycajne"] = podľa zvyčajných počtov (vec so „zvycajne“) do miestností, kde ešte nie je.'

/**
 * Karty volieb (05 Podlaha, kolo k16) – jedna veta do bloku konfigurátora, ktorý má dlaždicu s kartami (01 – 04 ju
 * nemajú – ich blok sa nemení ani o bajt; schéma nástroja tiež nie): tá istá voľba = ten istý výskyt, miestnosti povinné.
 */
const VETA_KARIET =
  'Dlaždica s „jedenVyskytNaVolbu“: každá voľba toho parametra má najviac jeden výskyt – tá istá voľba pridá miestnosti k nemu (nie nový výskyt); miestnosti treba zadať; miestnosť iného výskytu sa nepresúva.'

/**
 * Karty veci (10 Svietidlá, kolo k17 – U10): jedna veta do bloku konfigurátora, ktorý má vec s kartami (01 – 05 ju
 * nemajú – ich blok sa nemení ani o bajt): voľba karty = karta, kusy po miestnostiach ako pri veciach.
 */
const VETA_KARIET_VECI = 'Vec s „karta“: voľba toho parametra je karta – tá istá voľba pridá kusy do svojej karty, iná voľba = nová karta; kusy a miestnosti ako pri veciach.'

/**
 * Plochy práce iného konfigurátora (09, kolo k17 – U1): jedna veta do bloku konfigurátora, ktorý má dlaždicu z plôch
 * práce (01 – 05 ju nemajú): m² sa berú z plôch tej práce, miestnosti vyberú plochy.
 */
const VETA_PLOCH =
  'Dlaždica s „plochy“: m² sa berú z plôch práce iného konfigurátora (každý výskyt tej práce je plocha); miestnosti = plochy, ktoré majú niektorú z tých miestností, vynechané = všetky voľné plochy; kusy, rozmer ani množstvo sa nezadávajú.'

/**
 * Voľba podľa plochy (17, kolo k17 – U7): jedna veta do bloku konfigurátora, ktorého vec má parameter s pásmami podľa
 * plochy miestnosti (01 – 05 ho nemajú).
 */
const VETA_PODLA_PLOCHY =
  'Parameter s „podlaPlochy“: keď ho príkaz nepovie, voľba sa vyberie podľa podlahovej plochy každej miestnosti (pásma do m²) a miestnosti s inou voľbou dostanú vlastný výskyt – zadaj ho iba, keď ho príkaz povie.'

/** Parameter dlaždice v kontexte: voľby [id, názov], predvolená, kedy sa uplatní. Farba (vzorka) iba v rozhraní – vynechá sa. */
function parameterKontextu(dl: Dlazdica, p: Parameter): Record<string, unknown> | null {
  const prazdny: KonfigModulu = { definiciaId: '', dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: {} }
  const kedy = p.podmienka ? { kedy: podmienkaSlovami(prazdny, dl, p) } : {}
  switch (p.typ) {
    case 'farba':
      return null
    case 'prepinac':
      return { id: p.id, nazov: p.nazov, typ: 'prepínač (true / false)', ...kedy }
    case 'cislo':
      return { id: p.id, nazov: p.nazov, typ: `číslo v ${p.jednotka}`, predvolene: p.predvolene, ...kedy }
    case 'text':
      return { id: p.id, nazov: p.nazov, typ: 'text', ...kedy }
    default:
      return {
        id: p.id,
        nazov: p.nazov,
        volby: p.volby.map((o) => [o.id, o.nazov]),
        predvolena: p.predvolena ?? p.volby[0]?.id ?? null,
        // rezerva s vlastným percentom (05, kolo k16) – aj číslo; 02 a ostatné bez zmeny
        ...(p.typ === 'rezerva' && p.vlastna !== undefined ? { vlastna: 'číslo v %' } : {}),
        // voľba podľa plochy miestnosti (17, kolo k17): pásma [do m², voľba] – posledné bez hornej hranice
        ...((p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy ? { podlaPlochy: p.podlaPlochy.pasma.map((x) => [x.do, x.volba]) } : {}),
        ...kedy,
      }
  }
}

/**
 * Definície dynamických konfigurátorov pre model (cachovaný blok systému – mení sa iba so zmenou definície v Správe):
 * kroky a dlaždice prác s parametrami a voľbami – názvy, ako ich vidí rozpočtár, id iba ako odkazy do vstupov
 * nástroja. Skryté dlaždice (Správa ich v nových zákazkách neponúka) sa vynechajú. JSON bez medzier, poradie
 * definície – rovnaký vstup = bajtovo rovnaký text.
 */
export function textKonfiguratorovPrac(konfiguratory: readonly KonfiguratorPrac[]): string {
  const dlazdica = (dl: Dlazdica, detail: string | null, mriezka = false) => {
    const z = dl.mnozstvo
    // vec a dlaždica bez hlavného riadku (kolo k14): skrátený tvar – riadky súčastí určujú voľby, uvedú sa iba doplnky
    if (z.druh === 'kusyVMiestnostiach' || dl.bezHlavnehoRiadku) return dlazdicaVeci(dl, detail, mriezka && z.druh === 'kusyVMiestnostiach')
    return {
      id: dl.id,
      nazov: dl.nazov,
      mj: dl.mj,
      mnozstvo: MNOZSTVO_DLAZDICE[z.druh],
      ...(z.druh === 'miestnosti' ? { predvoleneMiestnosti: textVyberu(z.predvoleneMiestnosti) } : {}),
      ...(z.druh === 'kusy' ? { predvoleneKusy: z.predvolene } : {}),
      ...(dl.opakovanie ? { viacVyskytov: true } : {}),
      ...(dl.skupinaMiestnosti ? { miestnostNajviacVJednej: dl.skupinaMiestnosti } : {}),
      // karty volieb (05, kolo k16): jedna voľba parametra kariet = jeden výskyt (veta `karty` pri module)
      ...(dl.kartyVolieb ? { jedenVyskytNaVolbu: dl.kartyVolieb.parameter } : {}),
      // plochy práce iného konfigurátora (09, kolo k17): veta `plochy` pri module
      ...(z.druh === 'plochyPrace' ? { plochy: true } : {}),
      ...(detail ? { ibaPri: detail } : {}),
      ...(dl.parametre.length > 0 ? { parametre: dl.parametre.flatMap((p) => parameterKontextu(dl, p) ?? []) } : {}),
      ...(dl.sucasti.length > 0 ? { sucasti: dl.sucasti.map((s) => [s.id, s.nazov, s.zapnuta ? 'zapnutá' : 'vypnutá']) } : {}),
    }
  }
  const moduly = konfiguratory.map((k) => ({
    modul: k.kod,
    nazov: k.nazov,
    ...(maVeci(k.definicia) ? { veci: vetaVeci(k.definicia) } : {}),
    // krok s mriežkou miestností (kolo k15): veta a príznak pri kroku – 01 / 03 bez zmeny
    ...(k.definicia.kroky.some((x) => x.zobrazenie === 'mriezka') ? { mriezka: VETA_MRIEZKY } : {}),
    // dlaždica s kartami volieb (kolo k16): veta pri module – 01 – 04 bez zmeny; kolo k17: iba karty z miestností
    // a plôch (karty veci majú vlastnú vetu)
    ...(ponukane(k.definicia).some((dl) => dl.kartyVolieb && dl.mnozstvo.druh !== 'kusyVMiestnostiach') ? { karty: VETA_KARIET } : {}),
    // kolo k17: karty veci (10), plochy práce (09), voľba podľa plochy (17) – vety iba pri definícii, ktorá ich má
    ...(ponukane(k.definicia).some((dl) => dl.kartyVolieb && dl.mnozstvo.druh === 'kusyVMiestnostiach') ? { kartyVeci: VETA_KARIET_VECI } : {}),
    ...(ponukane(k.definicia).some((dl) => dl.mnozstvo.druh === 'plochyPrace') ? { plochy: VETA_PLOCH } : {}),
    ...(ponukane(k.definicia).some((dl) => dl.parametre.some((p) => (p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy)) ? { podlaPlochy: VETA_PODLA_PLOCHY } : {}),
    kroky: k.definicia.kroky.map((krok) => {
      const m = krok.zobrazenie === 'mriezka'
      return {
        krok: krok.nazov,
        ...(m ? { mriezka: true } : {}),
        dlazdice: [
          ...krok.dlazdice.filter((dl) => !dl.skryta).map((dl) => dlazdica(dl, null, m)),
          ...(krok.detaily?.dlazdice ?? []).filter((dl) => !dl.skryta).map((dl) => dlazdica(dl, krok.detaily?.nazov ?? null, m)),
        ],
      }
    }),
  }))
  return `<konfiguratory_prac>${JSON.stringify(moduly)}</konfiguratory_prac>`
}

/**
 * Predpona agenta mimo konfigurátora (docs/KOLO-K17.md K2): celé bloky dostanú iba konfigurátory 01 – 05 (číslo
 * v katalógu `MODULY` do tohto čísla – ich blok ostáva bajtovo rovnaký a zaradený ako pred kolom k17); ostatné zapnuté
 * dynamické konfigurátory zastupuje krátky zoznam dlaždíc (`textDalsichKonfiguratorov`). Poradca v Skladaní dostáva
 * celý blok otvoreného konfigurátora ako doteraz.
 */
export const CISLO_PLNYCH_BLOKOV = 5

/** Konfigurátor má v predpone agenta celý blok (01 – 05, neznámy kód tiež – ako pred kolom k17). */
export function plnyBlokAgenta(kod: string): boolean {
  const cislo = MODULY.find((m) => m.kod === kod)?.cislo
  return cislo === undefined || cislo <= CISLO_PLNYCH_BLOKOV
}

const VETA_DALSICH =
  'Ďalšie zapnuté konfigurátory s dlaždicami (iba id a názov, voľby sú v konfigurátore): navrhni_prace v nich pridá dlaždicu ako klik – s predvolenými voľbami a predvoleným miestom; voľbu zadaj iba, keď ju rozpočtár povedal – nesprávnu nástroj odmietne s tým, čo je na výber.'

/**
 * Krátky zoznam ďalších konfigurátorov pre predponu agenta (K2): modul, názov a dlaždice [id, názov] bez parametrov
 * a volieb – JSON bez medzier v poradí definície (rovnaký vstup = bajtovo rovnaký text, stabilná predpona kvôli cache).
 */
export function textDalsichKonfiguratorov(konfiguratory: readonly KonfiguratorPrac[]): string {
  const moduly = konfiguratory.map((k) => ({ modul: k.kod, nazov: k.nazov, dlazdice: ponukane(k.definicia).map((dl) => [dl.id, dl.nazov]) }))
  return `<dalsie_konfiguratory>${VETA_DALSICH}${JSON.stringify(moduly)}</dalsie_konfiguratory>`
}

/** Ponúkané dlaždice definície (bez skrytých), aj v detailoch. */
function ponukane(definicia: DefiniciaKonfiguratora): Dlazdica[] {
  return definicia.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).filter((dl) => !dl.skryta)
}

/** Definícia má aspoň jednu vec (zdroj kusy po miestnostiach) medzi ponúkanými dlaždicami. */
function maVeci(definicia: DefiniciaKonfiguratora): boolean {
  return definicia.kroky.some((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((d) => !d.skryta && d.mnozstvo.druh === 'kusyVMiestnostiach'))
}

/**
 * Vec (kusy po miestnostiach) a dlaždica bez hlavného riadku v kontexte – skrátený tvar (§10.1, ~1 000 tokenov za
 * 03): bez MJ kusov, miesto prvého kusu „kde“, návrh, parametre ako pri 01, z riadkov iba tie, ktoré sa dajú zapnúť
 * („doplnky“; súčasti s rovnakým textom čipu ako jeden). Zapnuté riadky vyplývajú z volieb – model ich nepotrebuje.
 */
function dlazdicaVeci(dl: Dlazdica, detail: string | null, mriezka = false): Record<string, unknown> {
  const z = dl.mnozstvo
  const doplnky: [string, string][] = []
  for (const s of dl.sucasti) {
    if (s.zapnuta || (s.cip !== undefined && doplnky.some(([, text]) => text === s.cip))) continue
    doplnky.push([s.id, s.cip ?? s.nazov])
  }
  // vec v mriežke (kolo k15): miestnosti sa zadávajú vždy – „kde“ iba s predvoleným miestom; príznak zvyčajných počtov
  const kde = z.druh === 'kusyVMiestnostiach' && !(mriezka && z.predvolene.length === 0) ? { kde: textMiesta(z.predvolene) } : {}
  return {
    id: dl.id,
    nazov: dl.nazov,
    ...(z.druh === 'kusyVMiestnostiach' ? kde : { mj: dl.mj, mnozstvo: MNOZSTVO_DLAZDICE[z.druh] }),
    ...(mriezka && dl.zvycajne ? { zvycajne: true } : {}),
    ...(z.druh === 'kusyVMiestnostiach' && dl.navrhMnozstva ? { navrh: dl.navrhMnozstva.text } : {}),
    // karta veci (10, kolo k17): parameter, ktorého voľba je karta (veta `kartyVeci` pri module)
    ...(z.druh === 'kusyVMiestnostiach' && dl.kartyVolieb ? { karta: dl.kartyVolieb.parameter } : {}),
    // v mriežke je ďalší výskyt ďalší stĺpec – povie to veta mriežky (kratší blok)
    ...(dl.opakovanie && !mriezka ? { viacVyskytov: true } : {}),
    ...(detail ? { ibaPri: detail } : {}),
    ...(dl.parametre.length > 0 ? { parametre: dl.parametre.flatMap((p) => parameterKontextu(dl, p) ?? []) } : {}),
    ...(doplnky.length > 0 ? { doplnky } : {}),
  }
}

/**
 * Stav prác zákazky pre model (do správy – mení sa s každou zmenou): miestnosti (kód, názov, rozmery, značky) a čo je
 * v dynamických konfigurátoroch už zapnuté (výskyty slovami ako v konfigurátore; vypnutá dlaždica s pamäťou zvlášť).
 */
export function textPracZakazky(r: Rozpocet, konfiguratory: readonly (KonfiguratorPrac & { definiciaId: string })[]): string {
  const miestnosti = [...r.miestnosti]
    .sort((a, b) => a.poradie - b.poradie)
    .map((m) => ({ kod: m.kod, nazov: m.nazov, dlzka: m.dlzka, sirka: m.sirka, ...(m.vyska ? { vyska: m.vyska } : {}), dvere: m.dvere, okna: m.okna, znacky: m.znacky }))
  const prace = konfiguratory.map((k) => {
    const m = r.moduly.find((x) => x.kod === k.kod)
    const konfig = m?.konfig ?? null
    const zapnute: string[] = []
    const vypnute: string[] = []
    if (konfig && konfig.definiciaId === k.definiciaId) {
      for (const x of dlazdiceModulu(k.definicia, konfig)) {
        const s = konfig.dlazdice[x.dlazdica.id]
        if (!s || s.vyskyty.length === 0) continue
        // vec v mriežke (kolo k15): prázdny stĺpec sa vynechá, počty po miestnostiach (cieľový počet ráta s nimi)
        const mriezka = x.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach' && jeVecVMriezke(k.definicia, x.dlazdica.id)
        const vyskyty = mriezka ? s.vyskyty.filter((v) => d(sucetKusov(v)).gt(0)) : s.vyskyty
        if (mriezka && vyskyty.length === 0) continue
        if (s.zapnuta) for (const v of vyskyty) zapnute.push(popisVyskytu(k.definicia, konfig, x.dlazdica.id, v, r.miestnosti, { podrobne: mriezka }))
        else vypnute.push(x.dlazdica.nazov)
      }
    }
    return { modul: k.kod, zapnutyKonfigurator: m?.zapnuty ?? false, prace: zapnute, ...(vypnute.length > 0 ? { vypnuteSPamatou: vypnute } : {}) }
  })
  return `<miestnosti_zakazky>${JSON.stringify(miestnosti)}</miestnosti_zakazky>\n<prace_zakazky>${JSON.stringify(prace)}</prace_zakazky>`
}

/**
 * Interné id dynamických konfigurátorov → názov, ako ho vidí rozpočtár (dlaždice, parametre, voľby, súčasti) – pre
 * poistku textu (`ocista.ts`), ktorá nahradí id, čo by sa do textu predsa dostalo.
 */
export function kodyPrac(konfiguratory: readonly KonfiguratorPrac[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const k of konfiguratory) {
    for (const krok of k.definicia.kroky) {
      for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
        out.set(dl.id, dl.nazov)
        for (const p of dl.parametre) {
          out.set(p.id, p.nazov)
          if ('volby' in p) for (const o of p.volby) out.set(o.id, o.nazov)
        }
        for (const x of dl.sucasti) out.set(x.id, x.nazov)
      }
    }
  }
  return out
}
