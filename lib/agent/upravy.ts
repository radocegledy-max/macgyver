/**
 * Odobratie a zmena z príkazu agenta bez AI (kolo k18, R1 – docs/KOLO-K18.md): „odober radiátor zo spálne“, „odober
 * 2 zásuvky z kuchyne“, „vypni sušičku“, „zruš búracie práce“, „zmeň batériu v kúpeľni na podomietkovú“, „laminát
 * v obývačke zmeň na vinyl“, „dohľad nastav na 5 hodín“. Čisté funkcie nad voľbami dynamického konfigurátora – nový
 * stav sa skladá iba prechodmi z `lib/konfigurator/dynamicky/akcie.ts`, tými istými, ktoré robí klik na obrazovke:
 * hlavička dlaždice (vypne, pamätá si voľby), ✕ výskytu / karty, „−“ a bunka mriežky (`nastavKusyVMiestnosti`), čip
 * miestnosti a plochy (`prepniMiestnost`, `prepniPlochu`), voľba parametra (`zvolParameter`), počítadlo a pole množstva;
 * zmena iba v niektorých miestnostiach presunie ich miesta do výskytu s novou voľbou (`presunDoVyskytu`). Volajúci
 * (panel Agent) dá výsledok do jednej zmeny volieb – jedna dávka, jedno Vrátiť.
 *
 * Rozhoduje tvar definície (vec = kusy po miestnostiach, výskyt z miestností, plochy práce, karty, kusy, ručné
 * množstvo), nikde kód modulu. **Nič sa nehádá:** vec na viacerých miestach bez miestnosti v príkaze = otázka čipmi
 * miestností, kde je (+ „Všade“); čo v rozpočte nie je, povie veta; nejasná voľba = čipy volieb.
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB } from '@/lib/kalkulacia/format'
import {
  dlazdiceModulu,
  hodnotaParametra,
  jeParameterSVolbami,
  kusyVyskytu,
  parameterKariet,
  volbaKarty,
  generujModul,
  volbyParametra,
  zdrojPlochVolieb,
} from '@/lib/kalkulacia/konfigurator'
import type { Cena, DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, KonfigModulu, Parameter, ParameterSVolbami, PravidloRozsahu, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import {
  dlazdicaKonfigu,
  jeZapnuta,
  nastavKusy,
  nastavKusyVMiestnosti,
  nastavVlastneMnozstvo,
  odoberVyskyt,
  prepniDlazdicu,
  prepniMiestnost,
  prepniPlochu,
  presunDoVyskytu,
  zvolParameter,
  type KontextAkcie,
} from '@/lib/konfigurator/dynamicky/akcie'
import { plural, type Modul, type VysledokModulu } from '@/lib/kalkulacia'
import { jednotkaPrikazu, malymVolba } from '@/lib/konfigurator/dynamicky/prace'
import { textMnozstvaRiadku, vetaPresunu } from '@/lib/konfigurator/dynamicky/pohlad'
import type { CastPovodnych, CielZmeny, DlazdicaZmenyPrikazu, MiestaUpravy, ParameterZmenyPrikazu, PovodnaPrikazu, Rozpoznanie, VolbaCasti } from './prikaz'
import { vecVHlaveNazvu } from './prikaz'
import { modulPodlaKodu } from '@/lib/moduly'
import { pocetVeci, vKonfiguratore, zoznam } from './texty'

// ---------------------------------------------------------------------------------------------------------------
// Parametre pre rozpoznanie „zmeň … na …“
// ---------------------------------------------------------------------------------------------------------------

/**
 * Parametre dlaždíc pre „zmeň … na …“ (`KontextPrikazu.zmeny`): voľby každého parametra s voľbami (aj vlastné voľby
 * zákazky, aj parameter kariet), číselné parametre s jednotkou, ktorú príkaz pozná, a MJ dlaždice na kusy / s ručným
 * množstvom („nastav na 5 hodín“). Vlastné práce zákazky sa nemenia (nemajú parametre).
 */
export function zmenyPrikazu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu): DlazdicaZmenyPrikazu[] {
  return dlazdiceModulu(definicia, konfig).flatMap((x) => {
    if (x.vlastna) return []
    const dl = x.dlazdica
    const parametre = dl.parametre.flatMap((p): ParameterZmenyPrikazu[] => {
      if (jeParameterSVolbami(p)) return [{ id: p.id, nazov: p.nazov, volby: volbyParametra(konfig, dl.id, p).map((o) => ({ id: o.id, nazov: o.nazov, kratko: o.kratko })) }]
      return p.typ === 'cislo' && jednotkaPrikazu(p.jednotka) !== null ? [{ id: p.id, nazov: p.nazov, jednotka: p.jednotka }] : []
    })
    const mj = (dl.mnozstvo.druh === 'kusy' || dl.mnozstvo.druh === 'rucne') && jednotkaPrikazu(dl.mj) !== null ? { mj: dl.mj } : {}
    return [{ id: dl.id, parametre, ...mj }]
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Spoločné
// ---------------------------------------------------------------------------------------------------------------

/**
 * Otázka čipmi (miesta, voľby): čip príkaz zopakuje tak, aby pravidlom prešiel (overí panel). Kolo k19 (S2): čip
 * pôvodnej položky (`ids`) ju odoberie priamo – riadky s rovnakým názvom by príkaz nerozlíšil; `prikaz` je text do poľa.
 */
export type OtazkaUpravy = { text: string; volby: { kluc: string; nazov: string; popis?: string; prikaz: string; ids?: string[]; mnozstvo?: string }[] }

/**
 * Výsledok odobratia / zmeny: nové voľby (tie isté = nič), vety, otázka čipmi a výskyt, ktorý obrazovka ukáže. Kolo
 * k19 (S2): `povodne` = id pôvodných položiek, ktoré volajúci odoberie tou istou operáciou ako ✕ v zozname Pôvodné
 * položky (jedna dávka, jedno Vrátiť) – voľby konfigurátora sa vtedy nemenia (`konfig` je ten istý).
 */
export type VysledokUpravy = {
  konfig: KonfigModulu
  vety: string[]
  otazka: OtazkaUpravy | null
  ukaz: { dlazdica: string; vyskyt: string; rozbalit?: false } | null
  povodne?: string[]
}

/** Miesta výskytu: miestnosti zákazky (v poradí), kusy v nich a pod „Inde“ (vec), plochy s ich miestnosťami. */
type MiestaVyskytu = { druh: 'vec' | 'miestnosti' | 'plochy' | 'ziadne'; kody: string[]; kusy: Map<string, number>; inde: number; plochy: Map<string, string[]> }

/** Voľba a parameter uprostred vety: malé iba prvé písmeno bežného slova, značky a kódy ostávajú (kolo k22 C3). */
const malym = malymVolba

/** Číslo a jednotka v názve voľby ostanú v riadku spolu („do 5 kW“, „LED 10 W“). */
const vRiadku = (t: string) => t.replace(/(\d) (?=\p{L})/gu, `$1${NB}`)

/** „v miestnosti Kuchyňa“ / „v miestnostiach Kuchyňa a Chodba“ (názvy miestností sa neskloňujú). */
const vMiestnostiach = (nazvy: readonly string[]) => `v ${nazvy.length === 1 ? 'miestnosti' : 'miestnostiach'} ${zoznam(nazvy)}`

/** Zoznam „A, B alebo C“. */
const aleboZoznam = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} alebo ${x.at(-1)}`)

/** Zoznam „A, B ani C“ (za „nie je:“ – kolo k22 B2). */
const zoznamAni = (x: readonly string[]) => (x.length <= 1 ? (x[0] ?? '') : `${x.slice(0, -1).join(', ')} ani ${x.at(-1)}`)

function miestaVyskytu(k: KontextAkcie, dl: Dlazdica, v: Vyskyt): MiestaVyskytu {
  const poradie = [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.kod)
  const prazdne: MiestaVyskytu = { druh: 'ziadne', kody: [], kusy: new Map(), inde: 0, plochy: new Map() }
  const z = dl.mnozstvo
  if (z.druh === 'kusyVMiestnostiach') {
    const x = kusyVyskytu(v, k.miestnosti)
    return { ...prazdne, druh: 'vec', kody: x.podla.map(([kod]) => kod), kusy: new Map(x.podla.map(([kod, n]) => [kod, Number(n)])), inde: Number(x.inde) }
  }
  if (z.druh === 'miestnosti') return { ...prazdne, druh: 'miestnosti', kody: v.vlastne === null ? poradie.filter((kod) => v.miestnosti.includes(kod)) : [] }
  if (z.druh === 'plochyPrace') {
    // plocha = výskyt práce iného konfigurátora; jej miestnosti sú miestnosti toho výskytu (vlastné množstvo = žiadne)
    const zdroj = zdrojPlochVolieb(z.modul, k.zdroje, k.ine)?.[z.modul]
    const vyskytyZdroja = zdroj?.konfig?.dlazdice[z.dlazdica]?.vyskyty ?? []
    const plochy = new Map((v.plochy ?? []).map((p) => {
      const w = vyskytyZdroja.find((y) => y.id === p)
      return [p, w && w.vlastne === null ? poradie.filter((kod) => w.miestnosti.includes(kod)) : []] as [string, string[]]
    }))
    return { ...prazdne, druh: 'plochy', kody: poradie.filter((kod) => [...plochy.values()].some((x) => x.includes(kod))), plochy }
  }
  return prazdne
}

/** Výskyt sedí na voľbu z príkazu (karta, voľba parametra); bez voľby každý. */
function sediVolba(konfig: KonfigModulu, dl: Dlazdica, v: Vyskyt, volba: VolbaCasti | null): boolean {
  if (volba === null) return true
  if ('karta' in volba) return volbaKarty(konfig, dl, v) === volba.karta
  const p = dl.parametre.find((x) => x.id === volba.parameter)
  if (!p) return false
  const h = hodnotaParametra(konfig, dl.id, p, v)
  return h.typ === 'volba' && h.volba?.id === volba.volba
}

/** Názov voľby parametra (aj vlastnej voľby zákazky). */
function nazovVolby(konfig: KonfigModulu, dl: Dlazdica, parameter: Id, volba: Id): string | null {
  const p = dl.parametre.find((x) => x.id === parameter)
  return p && jeParameterSVolbami(p) ? (volbyParametra(konfig, dl.id, p).find((o) => o.id === volba)?.nazov ?? null) : null
}

/** Názov toho, čo príkaz menuje: karta („Laminát HOME Classic“), vec s voľbou („Drez (nerezový jednodrez …)“), dlaždica. */
function nazovCasti(konfig: KonfigModulu, dl: Dlazdica, volba: VolbaCasti | null): string {
  if (volba === null) return dl.nazov
  if ('karta' in volba) {
    const p = parameterKariet(dl)
    return (p && nazovVolby(konfig, dl, p.id, volba.karta)) ?? dl.nazov
  }
  const o = nazovVolby(konfig, dl, volba.parameter, volba.volba)
  return o ? `${dl.nazov} (${malym(o)})` : dl.nazov
}

/** Miesta v poradí miestností a „Inde“ na konci (null). */
function poradieMiest(k: KontextAkcie, miesta: Iterable<MiestaVyskytu>): (string | null)[] {
  const kody = new Set<string>()
  let inde = false
  for (const m of miesta) {
    m.kody.forEach((kod) => kody.add(kod))
    if (m.inde > 0) inde = true
  }
  const poradie = [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.kod)
  return [...poradie.filter((kod) => kody.has(kod)), ...(inde ? [null] : [])]
}

function nazovMiesta(k: KontextAkcie, kod: string | null): string {
  return kod === null ? (k.definicia.texty.inde ?? 'Inde') : (k.miestnosti.find((m) => m.kod === kod)?.nazov ?? kod)
}

/** Koncovka príkazu čipu pre miesta („ z miestnosti Kuchyňa“, „ všade“; null = žiadna). */
function koncovka(k: KontextAkcie, m: MiestaUpravy, predlozka: 'z' | 'v'): string {
  if (m === null) return ''
  if (m === 'vsetky') return ' všade'
  return ` ${predlozka} miestnosti ${zoznam(m.map((kod) => nazovMiesta(k, kod)))}`
}

/** Miesta „– Kuchyňa, Obývačka“ do vety (bez „Inde“ v zákazke bez miestností). */
function kdeVety(k: KontextAkcie, miesta: readonly (string | null)[]): string {
  const m = k.miestnosti.length === 0 ? miesta.filter((x) => x !== null) : miesta
  return m.length > 0 ? ` – ${m.map((x) => nazovMiesta(k, x)).join(', ')}` : ''
}

/** Veta, že miestnosť z príkazu zákazka nemá (nič sa nehádá). */
function vetaBezMiestnosti(k: KontextAkcie, text: string): string {
  const nazvy = [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.nazov)
  return `Miestnosť „${text}“ v zákazke nie je.${nazvy.length > 0 ? ` Miestnosti zákazky: ${zoznam(nazvy)}.` : ' Zákazka zatiaľ nemá miestnosti.'}`
}

/**
 * Vety bez zhody slovesa s názvom (fáza C kola k18): názov z definície môže byť v množnom čísle („Búracie práce“,
 * „Zásuvky“) – názov ide za dvojbodku ako v oznamoch („Odobraté: …“), sloveso sa riadi miestom vety.
 */
const nieJe = (nazov: string) => `V konfigurátore nie je: ${nazov}.`

/**
 * „zmeň …“ s voľbou alebo parametrom veci, ktorá v rozpočte nie je (kolo k19 C7 – „zmeň čerpadielko na iné“, „zmeň výkon
 * na 5 kW“ v 17 bez klimatizácie): „Voľba „výkon“ patrí k veciam, ktoré v konfigurátore nie sú: Klimatizácia a Kazetová
 * klimatizácia.“ – bez zhody slovesa s názvom (názov za dvojbodkou ako „V konfigurátore nie je: …“).
 */
export const vetaVolbyMimo = (cast: string, nazvy: readonly string[]) =>
  nazvy.length === 1 ? `Voľba „${cast}“ patrí k veci, ktorá v konfigurátore nie je: ${nazvy[0]}.` : `Voľba „${cast}“ patrí k veciam, ktoré v konfigurátore nie sú: ${zoznam(nazvy)}.`

/**
 * Pôvodné položky (bez kľúča konfigurátora – zákazka spred dynamického konfigurátora, položky z AI) agent nemení. Keď
 * vec medzi položkami konfigurátora nenašiel („… nie je: …“) a modul pôvodné položky má, povie, kde ich rozpočtár
 * upraví – inak by „nie je“ odporovalo rozpočtu, v ktorom tú vec vidí (generálka k18 nad kópiou dát firmy).
 */
export function vetyPovodnych(vety: readonly string[], povodnych: number): string[] {
  if (povodnych <= 0 || !vety.some((x) => / nie (?:je|sú): /.test(x))) return [...vety]
  return [...vety, `Pôvodné položky (${povodnych}) agent nemení – upravíte ich v zozname Pôvodné položky.`]
}

// ---------------------------------------------------------------------------------------------------------------
// Pôvodné položky (kolo k19, S2)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pôvodné položky modulu pre panel Agent (kolo k19, S2): riadky bez kľúča konfigurátora v poradí zoznamu Pôvodné
 * položky (`vm.poradiePoloziek`) s množstvom tak, ako ho zoznam ukazuje (engine, inak vlastné množstvo). Kolo k20
 * (B6): aj položka cenníka riadku (`katalog`, iba keď ju riadok má).
 */
export function povodnePolozky(modul: Pick<Modul, 'polozky'>, vm: Pick<VysledokModulu, 'polozky' | 'poradiePoloziek'> | undefined): PovodnaPrikazu[] {
  const poradie = new Map((vm?.poradiePoloziek ?? []).map((id, i) => [id, i]))
  return modul.polozky
    .filter((p) => p.konfigKluc === null)
    .sort((a, b) => (poradie.get(a.id) ?? 0) - (poradie.get(b.id) ?? 0))
    .map((p) => ({ id: p.id, predmet: p.predmet, mnozstvo: textMnozstvaRiadku(vm?.polozky[p.id]?.mnozstvo ?? p.mnozstvo ?? '0', p.mj), ...(p.katalogPolozkaId ? { katalog: p.katalogPolozkaId } : {}) }))
}

/**
 * Položky cenníka hlavného riadku každej dlaždice definície (kolo k20, B6 – `KontextPrikazu.katalogDlazdic`): cena
 * dlaždice (pevná, podľa parametra aj pásma), voľby a pásma cenového parametra a súčasť, ktorá nesie dlaždicu bez
 * hlavného riadku. Pôvodná položka s takou položkou cenníka je tá istá vec ako dlaždica („Parapety“ = „Demontáž
 * parapetných dosiek“). Ostatné súčasti (špárovanie, penetrácia) sa nerátajú – patria k viacerým dlaždiciam. Dlaždica
 * bez položky cenníka tu nie je. `vsetkySucasti` (kolo k22 A5 – z čoho sa dlaždica skladá, skript zo zvyklosti) = aj
 * ostatné súčasti („Montáž a demontáž okien“ v dlaždici Montáž a demontáž).
 */
export function katalogyDlazdic(definicia: DefiniciaKonfiguratora, { vsetkySucasti = false }: { vsetkySucasti?: boolean } = {}): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const s = new Set<string>()
      const pasma = (p: PravidloRozsahu | null) => p?.pasma.forEach((x) => x.katalog && s.add(x.katalog))
      const cena = (c: Cena) => {
        if (c.druh === 'katalog') s.add(c.katalog)
        if (c.druh !== 'podlaParametra') return
        Object.values(c.volby).forEach((x) => s.add(x))
        if (c.inak) s.add(c.inak)
        pasma(c.pravidlo)
      }
      cena(dl.cena)
      for (const x of dl.sucasti) if (x.hlavna || vsetkySucasti) cena(x.cena)
      for (const p of dl.parametre) {
        if (p.typ !== 'cena') continue
        p.volby.forEach((o) => o.katalog && s.add(o.katalog))
        pasma(p.pravidlo)
      }
      if (s.size > 0) out[dl.id] = [...s]
    }
  }
  return out
}

/** Najviac znakov názvu pôvodnej položky na čipe a v dlhšom zozname vety. */
const DLZKA_NAZVU = 44

/** Názov pôvodnej položky na čip: prázdny ako v zozname „(bez názvu)“, dlhý skrátený na celé slovo s „…“. */
export function skratenyNazov(predmet: string): string {
  const t = predmet.trim() || '(bez názvu)'
  if (t.length <= DLZKA_NAZVU) return t
  const rez = t.slice(0, DLZKA_NAZVU - 1)
  const medzera = rez.lastIndexOf(' ')
  return `${(medzera >= DLZKA_NAZVU / 2 ? rez.slice(0, medzera) : rez).replace(/[\s,;:–—-]+$/u, '')}…`
}

/** „Odobraté z pôvodných položiek: A.“, „…: A, B a C.“, od štyroch „… (5): A, B, C a ďalšie 2.“ */
export function vetaOdobratychPovodnych(nazvy: readonly string[]): string {
  const n = nazvy.map((x) => x.trim() || '(bez názvu)')
  if (n.length <= 3) return `Odobraté z pôvodných položiek: ${zoznam(n)}.`
  return `Odobraté z pôvodných položiek (${n.length}): ${n.slice(0, 3).map(skratenyNazov).join(', ')} a ďalšie ${n.length - 3}.`
}

/** Názvy pôvodných položiek do vety: do troch celé („A, B a C“), inak tri skrátené „a ďalšie N“. */
function nazvyPovodnych(nazvy: readonly string[]): string {
  return nazvy.length <= 3 ? zoznam(nazvy) : `${nazvy.slice(0, 3).map(skratenyNazov).join(', ')} a ďalšie ${nazvy.length - 3}`
}

/** Vec nie je v konfigurátore ani medzi pôvodnými položkami (kolo k19 – nahrádza „agent nemení“ z k18 pri „odober“). */
const nenasielPovodne = (n: number) => `Nenašiel som to ani medzi pôvodnými položkami (${n}) – upravíte ich v zozname Pôvodné položky.`

/**
 * Otázka čipmi pri viacerých pôvodných položkách (kolo k19, S2): riadky ako v zozname (skrátený názov, celý v `popis`,
 * a množstvo) a „Všetky (N)“ – čip ich odoberie priamo (`ids`); nič sa nehádá, kým rozpočtár nevyberie.
 */
function otazkaPovodnych(p: CastPovodnych, riadky: readonly PovodnaPrikazu[], uvod: string | null): OtazkaUpravy {
  const volby = p.ids.flatMap((id) => {
    const x = riadky.find((r) => r.id === id)
    if (!x) return []
    const nazov = x.predmet.trim() || '(bez názvu)'
    return [{ kluc: id, nazov: skratenyNazov(nazov), popis: nazov, prikaz: `odober ${nazov}`, ids: [id], ...(x.mnozstvo ? { mnozstvo: x.mnozstvo } : {}) }]
  })
  if (volby.length === 1) {
    // riadok vec iba spomína („… škatula na prípravu pod klimatizáciu“, generálka k19) – ponúkne sa, nič sa nehádá
    return { text: `${uvod ? `${uvod} ` : ''}„${p.vec}“ spomína iba táto pôvodná položka – ak ju chcete odobrať, ťuknite na ňu:`, volby }
  }
  return {
    text: `${uvod ? `${uvod} ` : ''}Ktorú pôvodnú položku mám odobrať?`,
    volby: [...volby, { kluc: 'vsetky', nazov: `Všetky (${volby.length})`, prikaz: `odober všetky ${p.vec}`, ids: volby.map((x) => x.kluc) }],
  }
}

/**
 * Otázka čipmi by nemala čo ponúknuť – žiadna voľba pravidlom neprejde (kolo k22 B2, otázka bez volieb sa nikdy
 * neukáže): veta, čo agent vie urobiť. „odober …“: „Pri „kamenárstvo“ nie je v rozpočte nič, čo by som odobral. Celý
 * konfigurátor vypnete príkazom „vypni konfigurátor Kamenárstvo“.“; „zmeň …“: „Pri „…“ neviem, čo mám zmeniť – napíšte
 * názov veci a voľbu tak, ako ich vidíte v konfigurátore.“
 */
export function vetaBezVolieb(r: Extract<Rozpoznanie, { druh: 'odobrat' | 'zmenit' }>, konfigurator: string | null): string {
  if (r.druh === 'zmenit') return `Pri „${r.cast}“ neviem, čo mám zmeniť – napíšte názov veci a voľbu tak, ako ich vidíte v konfigurátore.`
  const cast = r.nejasne[0]?.cast ?? r.casti[0]?.cast ?? r.povodne?.[0]?.cast ?? r.nenajdene[0] ?? ''
  return `Pri „${cast}“ nie je v rozpočte nič, čo by som odobral.${konfigurator ? ` Celý konfigurátor vypnete príkazom „vypni konfigurátor ${konfigurator}“.` : ''}`
}

/** „V miestnosti Kuchyňa nie je: Radiátor. Nájdete v miestnostiach Obývačka a Spálňa.“ */
const nieJeV = (nazov: string, chyba: readonly string[], je: readonly string[]) =>
  `${vMiestnostiach(chyba).replace(/^v/, 'V')} nie je: ${nazov}.${je.length > 0 ? ` Nájdete ${vMiestnostiach(je)}.` : ''}`

/** Prvý výskyt z `ids`, ktorý po zmene ešte je (zapnutá dlaždica) – obrazovka prejde na jeho krok. */
function ukazanie(c: KonfigModulu, dl: Id, ids: readonly string[], rozbalit: boolean): VysledokUpravy['ukaz'] {
  if (!jeZapnuta(c, dl)) return null
  const v = (c.dlazdice[dl]?.vyskyty ?? []).find((x) => ids.includes(x.id))
  return v ? { dlazdica: dl, vyskyt: v.id, ...(rozbalit ? {} : { rozbalit: false as const }) } : null
}

// ---------------------------------------------------------------------------------------------------------------
// Odobratie
// ---------------------------------------------------------------------------------------------------------------

/** „zostáva 1“, „zostávajú 3“, „zostáva 5“. */
const zostava = (n: number) => `${n >= 2 && n <= 4 ? 'zostávajú' : 'zostáva'} ${n}`

/**
 * „odober …“ (kolo k18): pre každú časť príkazu výskyty dlaždice (zúžené kartou alebo voľbou z príkazu) a ich miesta.
 * Bez miestnosti v príkaze: vec na jednom mieste (aj bez miest – kusy, hodiny) sa odoberie celá, na viacerých otázka čipmi
 * miestností, kde je, + „Všade“. Celá dlaždica = klik na hlavičku (vypne, pamätá si voľby); časť výskytov = ✕ výskytu;
 * miestnosti = kusy v nich na 0 (vec – ako „−“ a bunka mriežky), čip miestnosti / plochy (výskyt bez miesta sa odoberie);
 * počet = o toľko menej (väčší počet odoberie všetky a povie to). Jedna zmena volieb.
 *
 * Kolo k19 (S2) – `povodne` = pôvodné položky modulu (`povodnePolozky`): časť, ktorá v konfigurátore nie je (dlaždica
 * mimo rozpočtu, výskyt s tou voľbou nie je, alebo iba pôvodné položky), a sedí na pôvodné položky (`r.povodne`): jedna
 * (alebo „všetky …“) → `povodne` s ich id a veta „Odobraté z pôvodných položiek: …“, viac → otázka čipmi + „Všetky (N)“;
 * iba keď sa v tom istom príkaze nemenia voľby (inak by to boli dva kroky – veta povie, nech ju napíše samostatne).
 * Miestnosť v príkaze, ktorú riadky nemenujú – veta, nič sa nehádá. Vec v konfigurátore aj v pôvodných položkách sa
 * odoberie z konfigurátora a veta povie, že pôvodné ostali. Bez zhody veta „Nenašiel som to ani medzi pôvodnými …“.
 *
 * Kolo k20 (B6): časť, ktorá sedí na dlaždicu konfigurátora mimo rozpočtu – pôvodné položky s položkou cenníka tej
 * dlaždice (`CastPovodnych.iste`) sa odoberú hneď, riadky iba so slovom ostanú a veta ich vymenuje („V pôvodných
 * položkách je aj: …“); bez istej zhody je zhoda slovom vždy otázka čipmi (aj jeden riadok) – nič sa nehádá.
 */
export function odoberZPrikazu(k: KontextAkcie, konfig: KonfigModulu, r: Extract<Rozpoznanie, { druh: 'odobrat' }>, povodne: readonly PovodnaPrikazu[] = []): VysledokUpravy {
  const out: VysledokUpravy = { konfig, vety: [], otazka: null, ukaz: null }
  if (r.bezMiestnosti !== undefined) {
    out.vety.push(vetaBezMiestnosti(k, r.bezMiestnosti))
    return out
  }
  let c = konfig
  const nazovDlazdice = (id: Id) => dlazdicaKonfigu(k.definicia, c, id)?.dlazdica.nazov ?? id
  // pôvodné položky (kolo k19, S2): časti s dlaždicou a časti iba medzi pôvodnými položkami
  const pov = povodne.length > 0 ? (r.povodne ?? []) : []
  const lenPovodne = pov.filter((p) => p.dlazdica === undefined)
  /** časti, ktoré v konfigurátore nie sú a sedia na ne pôvodné položky (s vetou „nie je“ dlaždice) – na koniec */
  const kPovodnym: { p: CastPovodnych; veta: string | null }[] = lenPovodne.map((p) => ({ p, veta: null }))
  /** „V konfigurátore nie je: …“ – alebo k pôvodným položkám, keď na časť sedia */
  const nieJeAlebo = (nazov: string, p: CastPovodnych | undefined) => {
    if (p) kPovodnym.push({ p, veta: nieJe(nazov) })
    else out.vety.push(nieJe(nazov))
  }
  const jediny = r.casti.length + r.nejasne.length === 1 && r.mimo.length + r.nenajdene.length + lenPovodne.length === 0
  for (const n of r.nejasne) {
    // kolo k22 (B2): odobrať sa dá iba to, čo v rozpočte je – žiadna z nich v rozpočte nie je = veta, nie otázka bez čipov
    const vRozpocte = n.ids.filter((id) => jeZapnuta(c, id))
    if (vRozpocte.length === 0) {
      out.vety.push(nieJe(zoznamAni(n.ids.map(nazovDlazdice))))
      continue
    }
    const nazvy = vRozpocte.map(nazovDlazdice)
    if (jediny) {
      out.otazka = { text: `Čo mám odobrať pri „${n.cast}“?`, volby: vRozpocte.map((id) => ({ kluc: id, nazov: nazovDlazdice(id), prikaz: `odober ${nazovDlazdice(id)}${koncovka(k, r.miestnosti, 'z')}` })) }
      return out
    }
    out.vety.push(`Pri „${n.cast}“ neviem, čo myslíte: ${aleboZoznam(nazvy)} – napíšte celý názov.`)
  }
  /** časti v konfigurátore, pri ktorých sú aj pôvodné položky – veta „V pôvodných položkách je aj: …“ */
  const aj: CastPovodnych[] = []
  for (const x of r.casti) {
    const dk = dlazdicaKonfigu(k.definicia, c, x.id)
    if (!dk) continue
    const dl = dk.dlazdica
    const nazov = nazovCasti(c, dl, x.volba)
    const p = pov.find((y) => y.cast === x.cast && y.dlazdica === x.id)
    if (!jeZapnuta(c, dl.id)) {
      nieJeAlebo(nazov, p)
      continue
    }
    const vsetky = c.dlazdice[dl.id]?.vyskyty ?? []
    const vyskyty = vsetky.filter((v) => sediVolba(c, dl, v, x.volba))
    if (vyskyty.length === 0) {
      nieJeAlebo(nazov, p)
      continue
    }
    if (p) aj.push(p)
    const miesta = new Map(vyskyty.map((v) => [v.id, miestaVyskytu(k, dl, v)]))
    const kde = poradieMiest(k, miesta.values())
    let ciel: (string | null)[] | 'vsade'
    if (r.miestnosti === null || r.miestnosti === 'vsetky') {
      if (kde.length > 1 && (r.miestnosti === null || x.pocet !== null)) {
        // viac miest bez miestnosti v príkaze (alebo počet „všade“): nič sa nehádá – otázka čipmi miestností, kde vec je
        if (jediny) {
          out.otazka = {
            text: `Odkiaľ mám odobrať ${x.cast}?`,
            volby: [
              ...kde.flatMap((kod) => {
                if (kod === null) return []
                const pocet = [...miesta.values()].reduce((s, m) => s + (m.kusy.get(kod) ?? 0), 0)
                // počet kusov na čipe („Spálňa · 2 ks“, ako „Kuchyňa · vinyl“ pri kartách)
                return [{ kluc: kod, nazov: pocet > 0 ? `${nazovMiesta(k, kod)} · ${pocet}${NB}ks` : nazovMiesta(k, kod), prikaz: `odober ${x.cast}${koncovka(k, [kod], 'z')}` }]
              }),
              ...(x.pocet === null ? [{ kluc: 'vsade', nazov: 'Všade', prikaz: `odober ${x.cast} všade` }] : []),
            ],
          }
          return out
        }
        const prva = kde.find((y) => y !== null)
        out.vety.push(`Pri „${x.cast}“ napíšte, odkiaľ${prva ? ` – napríklad „odober ${x.cast}${koncovka(k, [prva], 'z')}“` : ''}.`)
        continue
      }
      ciel = x.pocet !== null && kde.length === 1 ? kde : 'vsade'
    } else ciel = [...r.miestnosti]
    const druh = (miesta.values().next().value as MiestaVyskytu).druh

    if (ciel === 'vsade') {
      if (x.pocet !== null) {
        // kusová dlaždica (hodiny, kusy) s počtom: o toľko menej; inde sa počet nepoužije
        if (dl.mnozstvo.druh === 'kusy' && vyskyty.length === 1) {
          const v = vyskyty[0] as Vyskyt
          const pred = Number(v.kusy ?? dl.mnozstvo.predvolene)
          if (x.pocet >= pred) {
            c = vyskyty.length === vsetky.length ? prepniDlazdicu(k, c, dl.id).konfig : odoberVyskyt(c, dl.id, v.id)
            out.vety.push(`Odobraté: ${nazov}.`)
          } else {
            c = nastavKusy(c, dl.id, v.id, String(pred - x.pocet))
            out.vety.push(`${nazov}: ${fcislo(String(pred), 0, 2)}${NB}→${NB}${fcislo(String(pred - x.pocet), 0, 2)}${NB}${dl.mj}.`)
            out.ukaz = ukazanie(c, dl.id, [v.id], false)
          }
          continue
        }
        out.vety.push(`Počet pri „${nazov}“ som nepoužil – množstvo sa tam ráta inak než na kusy.`)
        continue
      }
      c = vyskyty.length === vsetky.length ? prepniDlazdicu(k, c, dl.id).konfig : vyskyty.reduce((s, v) => odoberVyskyt(s, dl.id, v.id), c)
      out.vety.push(`Odobraté: ${nazov}${kdeVety(k, kde)}.`)
      continue
    }

    // miestnosti z príkazu: iba tie, kde vec je; ostatné povie veta
    const tu = ciel.filter((kod) => [...miesta.values()].some((m) => (kod === null ? m.inde > 0 : m.kody.includes(kod))))
    const chyba = ciel.filter((kod) => !tu.includes(kod))
    if (tu.length === 0) {
      const je = kde.map((kod) => nazovMiesta(k, kod))
      out.vety.push(nieJeV(nazov, chyba.map((kod) => nazovMiesta(k, kod)), kde.some((y) => y !== null) ? je : []))
      continue
    }
    if (druh === 'ziadne') {
      out.vety.push(`Po miestnostiach sa neráta: ${nazov} – napíšte „odober ${x.cast}“.`)
      continue
    }
    if (x.pocet !== null) {
      if (druh !== 'vec') {
        out.vety.push(`Počet pri „${nazov}“ som nepoužil – množstvo sa tam ráta inak než na kusy.`)
        continue
      }
      const kazda = tu.length <= 1 ? x.pocet : x.pocet % tu.length === 0 ? x.pocet / tu.length : null
      if (kazda === null) {
        out.vety.push(`${x.pocet} ks „${nazov}“ neviem rovnako rozdeliť do ${tu.length} miestností – napíšte počet pre každú miestnosť zvlášť.`)
        continue
      }
      const casti: string[] = []
      const dalsie: string[] = []
      for (const kod of tu) {
        const s = vyskyty.flatMap((v) => {
          const m = miesta.get(v.id) as MiestaVyskytu
          const n = kod === null ? m.inde : (m.kusy.get(kod) ?? 0)
          return n > 0 ? [{ v, n }] : []
        })
        const spolu = s.reduce((a, b) => a + b.n, 0)
        const miesto = nazovMiesta(k, kod)
        if (s.length > 1 && kazda < spolu) {
          dalsie.push(`${vMiestnostiach([miesto]).replace(/^v/, 'V')} je vo viacerých výskytoch: ${nazov} – počet zmeníte v konfigurátore.`)
          continue
        }
        const odobrat = Math.min(kazda, spolu)
        for (const y of s) c = nastavKusyVMiestnosti(k, c, dl.id, y.v.id, kod, Math.max(0, y.n - odobrat)).konfig
        casti.push(`${pocetVeci(odobrat, nazov, dl.tvary ?? null)} – ${miesto}${spolu > odobrat ? ` (${zostava(spolu - odobrat)})` : ''}`)
        // „kus“ nesie rod pri jednom (vec môže byť ženského rodu – „Klimatizácia“), od piatich „bolo“
        if (kazda > spolu) dalsie.push(`${vMiestnostiach([miesto]).replace(/^v/, 'V')} ${spolu === 1 ? 'bol iba 1 kus – je odobratý' : `${spolu < 5 ? 'boli' : 'bolo'} iba ${spolu} – odobraté sú všetky`}.`)
      }
      if (casti.length > 0) out.vety.push(`Odobraté: ${casti.join('; ')}.`)
      out.vety.push(...dalsie)
      out.ukaz ??= ukazanie(c, dl.id, vyskyty.map((v) => v.id), false)
      continue
    }
    // celá dlaždica by ostala prázdna → klik na hlavičku (pamätá si voľby aj miesta)
    const vsetkyMiesta = vsetky.map((v) => miestaVyskytu(k, dl, v))
    const nicNeostane =
      vyskyty.length === vsetky.length &&
      vsetkyMiesta.every((m) => m.kody.every((kod) => tu.includes(kod)) && (m.inde === 0 || tu.includes(null)) && [...m.plochy.values()].every((kody) => kody.length > 0 && kody.every((kod) => tu.includes(kod))))
    const ciastocne: string[] = []
    if (nicNeostane) c = prepniDlazdicu(k, c, dl.id).konfig
    else {
      for (const v of vyskyty) {
        const m = miesta.get(v.id) as MiestaVyskytu
        if (druh === 'vec') {
          for (const kod of tu) if ((kod === null ? m.inde : (m.kusy.get(kod) ?? 0)) > 0) c = nastavKusyVMiestnosti(k, c, dl.id, v.id, kod, 0).konfig
          continue
        }
        if (druh === 'miestnosti') {
          const prec = m.kody.filter((kod) => tu.includes(kod))
          if (prec.length === 0) continue
          if (prec.length === m.kody.length && (c.dlazdice[dl.id]?.vyskyty.length ?? 0) > 1) c = odoberVyskyt(c, dl.id, v.id)
          else for (const kod of prec) c = prepniMiestnost(k.definicia, c, dl.id, v.id, kod).konfig
          continue
        }
        // plochy práce: plocha s inou miestnosťou navyše sa neodoberie (m² by zmizli aj tam)
        const plochy = [...m.plochy].filter(([, kody]) => kody.length > 0 && kody.some((kod) => tu.includes(kod)))
        const cele = plochy.filter(([, kody]) => kody.every((kod) => tu.includes(kod))).map(([p]) => p)
        for (const [, kody] of plochy) if (!kody.every((kod) => tu.includes(kod))) ciastocne.push(zoznam(kody.map((kod) => nazovMiesta(k, kod))))
        if (cele.length === 0) continue
        if (cele.length === m.plochy.size && (c.dlazdice[dl.id]?.vyskyty.length ?? 0) > 1) c = odoberVyskyt(c, dl.id, v.id)
        else for (const p of cele) c = prepniPlochu(c, dl.id, v.id, p).konfig
      }
    }
    if (ciastocne.length > 0 && c === konfig) {
      out.vety.push(`${nazov}: plocha ${[...new Set(ciastocne)].join('; ')} je spolu – odoberiete ju v konfigurátore.`)
      continue
    }
    out.vety.push(`Odobraté: ${nazov}${kdeVety(k, tu)}.`)
    if (ciastocne.length > 0) out.vety.push(`${nazov}: plocha ${[...new Set(ciastocne)].join('; ')} je spolu – odoberiete ju v konfigurátore.`)
    if (chyba.length > 0) out.vety.push(nieJeV(nazov, chyba.map((kod) => nazovMiesta(k, kod)), []))
    out.ukaz ??= ukazanie(c, dl.id, vyskyty.map((v) => v.id), false)
  }
  // dlaždice mimo rozpočtu: časť s pôvodnými položkami k nim (každá časť raz – „vynášku a dopravu“ sú dve časti jednej dlaždice)
  const mimoPov = pov.filter((y) => y.dlazdica !== undefined && r.mimo.includes(y.dlazdica) && !r.casti.some((x) => x.id === y.dlazdica))
  for (const p of mimoPov) nieJeAlebo(nazovDlazdice(p.dlazdica as string), p)
  for (const id of r.mimo) if (!mimoPov.some((p) => p.dlazdica === id)) out.vety.push(nieJe(nazovDlazdice(id)))
  if (r.nenajdene.length > 0) out.vety.push(`Nenašiel som: ${zoznam(r.nenajdene.map((t) => `„${t}“`))}.`)
  out.konfig = c
  if (povodne.length === 0) return out
  const nazov = (id: string) => povodne.find((x) => x.id === id)?.predmet.trim() || '(bez názvu)'
  /** „V pôvodných položkách je aj: …“ – každý riadok raz (kolo k20: aj riadky s položkou cenníka dlaždice) */
  const vetaAj = (ids: readonly string[]) => `V pôvodných položkách je aj: ${nazvyPovodnych([...new Set(ids)].map(nazov))} – upravíte ich v zozname Pôvodné položky.`
  for (const p of aj) out.vety.push(vetaAj([...p.ids, ...(p.iste ?? []), ...(p.bezMiestnosti ?? [])]))
  // „nie je“ pri časti, na ktorú pôvodné položky nesedia (časti s pôvodnými položkami idú cez `kPovodnym` a `aj`)
  const bezZhody = aj.length === 0 && out.vety.some((v) => v.includes(' nie je: '))
  const odobrat: string[] = []
  // voľby sa v tom istom príkaze zmenili alebo panel sa pýta – pôvodné položky by boli druhý krok
  const iny = c !== konfig || out.otazka !== null
  const casti = r.casti.length + r.mimo.length + r.nejasne.length + r.nenajdene.length + lenPovodne.length
  /** riadky so slovom popri istej zhode (kolo k20, B6) – ostanú, veta „V pôvodných položkách je aj: …“ */
  const ostali: string[] = []
  for (const { p, veta } of kPovodnym) {
    const iste = p.iste ?? []
    if (p.ids.length === 0 && iste.length === 0) {
      // miestnosť v príkaze: riadky s vecou ju nemenujú – nič sa nehádá
      const n = p.bezMiestnosti?.length ?? 0
      if (veta) out.vety.push(veta)
      out.vety.push(`Pôvodné položky nie sú rozdelené po miestnostiach – ${n === 1 ? `riadok „${nazov(p.bezMiestnosti?.[0] as string)}“` : `${plural(n, 'riadok', 'riadky', 'riadkov')} s touto vecou`} upravíte v zozname Pôvodné položky.`)
      continue
    }
    if (iny) {
      out.vety.push(`„${p.vec}“ je medzi pôvodnými položkami – napíšte samostatne „odober ${p.vec}“.`)
      continue
    }
    if (p.vsetky) {
      for (const id of [...p.ids, ...iste]) if (!odobrat.includes(id)) odobrat.push(id)
      continue
    }
    // kolo k20 (B6): riadky s položkou cenníka dlaždice sú tá istá vec – odoberú sa hneď; riadky iba so slovom ostanú
    if (iste.length > 0) {
      for (const id of iste) if (!odobrat.includes(id)) odobrat.push(id)
      ostali.push(...p.ids.filter((id) => !iste.includes(id)))
      continue
    }
    // zhoda iba slovom: sama sa odoberie, iba keď časť nesedí na dlaždicu konfigurátora (k19); inak čipy (B6)
    if (!p.naDlazdici && p.ids.length === 1 && vecVHlaveNazvu(p.vec, nazov(p.ids[0] as string))) {
      for (const id of p.ids) if (!odobrat.includes(id)) odobrat.push(id)
      continue
    }
    if (p.ids.length === 1 && casti !== 1) {
      out.vety.push(`„${p.vec}“ spomína iba pôvodná položka „${nazov(p.ids[0] as string)}“ – ak ju chcete odobrať, napíšte to samostatne.`)
      continue
    }
    if (casti === 1) {
      out.otazka = otazkaPovodnych(p, povodne, veta)
      return out
    }
    out.vety.push(`Pri „${p.vec}“ je viac pôvodných položiek (${p.ids.length}) – napíšte samostatne „odober ${p.vec}“.`)
  }
  if (bezZhody) out.vety.push(nenasielPovodne(povodne.length))
  const ostaliBez = ostali.filter((id) => !odobrat.includes(id))
  if (ostaliBez.length > 0) out.vety.push(vetaAj(ostaliBez))
  if (odobrat.length > 0) {
    out.povodne = odobrat
    out.vety.unshift(vetaOdobratychPovodnych(odobrat.map(nazov)))
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Zmena
// ---------------------------------------------------------------------------------------------------------------

/** Hodnota parametra výskytu ako porovnateľný kľúč (voľba = id, číslo = kanonické číslo). */
function kluc(konfig: KonfigModulu, dl: Dlazdica, p: Parameter, v: Pick<Vyskyt, 'parametre'>): string {
  const h = hodnotaParametra(konfig, dl.id, p, v)
  return h.typ === 'volba' ? `v:${h.volba?.id ?? ''}` : h.typ === 'prepinac' ? `p:${h.hodnota}` : `${h.typ}:${h.hodnota}`
}

/** Text hodnoty parametra do vety („stojanková“, „5 m“). */
function textHodnoty(konfig: KonfigModulu, dl: Dlazdica, p: Parameter, v: Pick<Vyskyt, 'parametre'>): string {
  const h = hodnotaParametra(konfig, dl.id, p, v)
  if (h.typ === 'volba') return h.volba ? vRiadku(malym(h.volba.nazov)) : '–'
  if (h.typ === 'cislo') return `${fcislo(h.hodnota, 0, 2)}${NB}${p.typ === 'cislo' ? p.jednotka : ''}`.trim()
  return String(h.hodnota)
}

/** Iný výskyt dlaždice s rovnakými voľbami, ako by mal `v` po zmene parametra (presun miest doň namiesto kópie). */
function rovnakyVyskyt(konfig: KonfigModulu, dl: Dlazdica, v: Vyskyt, p: Parameter, hodnota: HodnotaParametra): Vyskyt | undefined {
  const po = { parametre: { ...v.parametre, [p.id]: hodnota } }
  return (konfig.dlazdice[dl.id]?.vyskyty ?? []).find((o) => o.id !== v.id && dl.parametre.every((x) => kluc(konfig, dl, x, o) === kluc(konfig, dl, x, po)))
}

/** Text cieľa do čipu a vety. */
function textCiela(konfig: KonfigModulu, dl: Dlazdica, c: CielZmeny): string {
  if (c.druh === 'volba') return nazovVolby(konfig, dl, c.parameter, c.volba) ?? c.volba
  const p = c.parameter === null ? null : dl.parametre.find((x) => x.id === c.parameter)
  return `${fcislo(c.hodnota, 0, 2)}${NB}${p?.typ === 'cislo' ? p.jednotka : dl.mj}`
}

/**
 * „zmeň … na …“ (kolo k18): voľba parametra, karta alebo číslo existujúcich výskytov. Bez miestnosti v príkaze: jeden
 * výskyt = ten (celý), viac výskytov = otázka čipmi miestností, kde sú, + „Všade“. S miestnosťou: výskyt, ktorého
 * všetky miesta sú v nej, sa zmení celý; výskyt aj s inými miestami presunie tieto miesta do výskytu s novou voľbou
 * (rovnaký už je – doň, inak kópia); karta = presun do karty s tou voľbou (ak je), inak zmena karty. Dlaždica bez
 * opakovania sa po miestnostiach rozdeliť nedá – veta. Číslo MJ (hodiny, km) = počítadlo / pole množstva jediného výskytu.
 */
export function zmenZPrikazu(k: KontextAkcie, konfig: KonfigModulu, r: Extract<Rozpoznanie, { druh: 'zmenit' }>): VysledokUpravy {
  const out: VysledokUpravy = { konfig, vety: [], otazka: null, ukaz: null }
  if (r.bezMiestnosti !== undefined) return { ...out, vety: [vetaBezMiestnosti(k, r.bezMiestnosti)] }
  if (r.mimo !== null) return { ...out, vety: [r.volbaVeci && r.volbaVeci.length > 0 ? vetaVolbyMimo(r.cast, r.volbaVeci) : nieJe(r.mimo)] }
  const dlazdica = (id: Id) => dlazdicaKonfigu(k.definicia, konfig, id)?.dlazdica ?? null
  /** dlaždica má niečo v miestnostiach príkazu (bez miestností = je zapnutá) */
  const maTam = (id: Id) => {
    const dl = dlazdica(id)
    if (!dl || !jeZapnuta(konfig, id)) return false
    if (r.miestnosti === null || r.miestnosti === 'vsetky') return true
    const kody = r.miestnosti
    return (konfig.dlazdice[id]?.vyskyty ?? []).some((v) => miestaVyskytu(k, dl, v).kody.some((kod) => kody.includes(kod)))
  }
  let ciel = r.ciel
  if (ciel === null && r.moznosti.length > 1) {
    const tam = r.moznosti.filter((m) => maTam(m.dlazdica))
    if (tam.length === 1) ciel = tam[0] as CielZmeny
    else {
      const moznosti = tam.length > 0 ? tam : r.moznosti
      out.otazka = {
        // možnosti môžu byť rôzne veci aj rôzne voľby jednej veci – čip pomenuje oboje
        text: 'Čo presne mám zmeniť?',
        volby: moznosti.flatMap((m, i) => {
          const dl = dlazdica(m.dlazdica)
          if (!dl) return []
          const p = m.parameter === null ? null : dl.parametre.find((x) => x.id === m.parameter)
          const naco = textCiela(konfig, dl, m)
          // čip pomenuje dlaždicu aj parameter – pravidlom prejde jednoznačne
          return [{ kluc: `${i}`, nazov: `${dl.nazov} – ${malym(naco)}`, prikaz: `zmeň ${dl.nazov}${p ? ` ${malym(p.nazov)}` : ''}${koncovka(k, r.miestnosti, 'v')} na ${naco}` }]
        }),
      }
      return out
    }
  }
  if (ciel === null) {
    const dl = r.dlazdice.length === 1 ? dlazdica(r.dlazdice[0] as Id) : null
    if (!dl) return { ...out, vety: [`Voľbu „${r.na}“ som pri „${r.cast}“ nenašiel.`] }
    const zdroj = r.zdroj
    const par = dl.parametre.filter((p): p is ParameterSVolbami => jeParameterSVolbami(p) && (zdroj === null || 'karta' in zdroj || p.id === zdroj.parameter))
    const naVyber = par.map((p) => `${malym(p.nazov)} – ${aleboZoznam(volbyParametra(konfig, dl.id, p).map((o) => malym(o.nazov)))}`)
    return { ...out, vety: [`${dl.nazov} nemá voľbu „${r.na}“.${naVyber.length > 0 ? ` Na výber: ${naVyber.join('; ')}.` : ''}`] }
  }
  const dl = dlazdica(ciel.dlazdica)
  if (!dl) return out
  // voľba, ktorú vec povedala („laminát“), patrí k cieľu z rozpoznania; cieľ vybraný podľa miestností ju nemá
  const zdroj = r.ciel ? r.zdroj : null
  const nazov = nazovCasti(konfig, dl, zdroj)
  if (!jeZapnuta(konfig, dl.id)) return { ...out, vety: [nieJe(nazov)] }
  const vsetky = konfig.dlazdice[dl.id]?.vyskyty ?? []
  const vyskyty = vsetky.filter((v) => sediVolba(konfig, dl, v, zdroj))
  if (vyskyty.length === 0) return { ...out, vety: [nieJe(nazov)] }

  // číslo MJ dlaždice („dohľad nastav na 5 hodín“): počítadlo / pole množstva jediného výskytu
  if (ciel.druh === 'cislo' && ciel.parameter === null) {
    if (vyskyty.length !== 1) return { ...out, vety: [`„${dl.nazov}“ je v zákazke viackrát – číslo zmeníte v konfigurátore.`] }
    const v = vyskyty[0] as Vyskyt
    const z = dl.mnozstvo
    const pred = z.druh === 'kusy' ? (v.kusy ?? z.predvolene) : z.druh === 'rucne' ? (v.vlastne ?? z.predvolene) : null
    if (pred === null) return out
    const po = ciel.hodnota
    const mj = (x: string) => `${fcislo(x, 0, 2)}${NB}${dl.mj}`
    if (d(pred).eq(po)) return { ...out, vety: [`${dl.nazov} už má ${mj(po)}.`] }
    if (z.druh === 'kusy' && !d(po).isInteger()) return { ...out, vety: [`${dl.nazov} sa ráta na celé ${dl.mj} – napíšte celé číslo.`] }
    const c = z.druh === 'kusy' ? nastavKusy(konfig, dl.id, v.id, po) : nastavVlastneMnozstvo(konfig, dl.id, v.id, po)
    return { konfig: c, vety: [`${dl.nazov}: ${fcislo(pred, 0, 2)}${NB}→${NB}${mj(po)}.`], otazka: null, ukaz: ukazanie(c, dl.id, [v.id], false) }
  }

  const par = dl.parametre.find((p) => p.id === ciel.parameter)
  if (!par) return out
  const hodnota: HodnotaParametra = ciel.druh === 'volba' ? ciel.volba : ciel.hodnota
  const novy = { parametre: { [par.id]: hodnota } }
  const poText = textHodnoty(konfig, dl, par, novy)
  const karta = parameterKariet(dl)?.id === par.id
  const miesta = new Map(vyskyty.map((v) => [v.id, miestaVyskytu(k, dl, v)]))
  const naco = textCiela(konfig, dl, ciel)

  // ktoré výskyty a či celé: bez miestnosti jeden výskyt (viac = otázka), „všade“ všetky, miestnosti = ich miesta
  let ciele: { v: Vyskyt; kody: (string | null)[] | null }[]
  if (r.miestnosti === null && vyskyty.length > 1) {
    const kde = poradieMiest(k, miesta.values()).filter((x): x is string => x !== null)
    if (kde.length === 0) return { ...out, vety: [`„${dl.nazov}“ je v zákazke viackrát – voľbu zmeníte v konfigurátore.`] }
    out.otazka = {
      text: `Kde mám zmeniť ${r.cast}?`,
      volby: [...kde.map((kod) => ({ kluc: kod, nazov: nazovMiesta(k, kod), prikaz: `zmeň ${r.cast}${koncovka(k, [kod], 'v')} na ${r.na}` })), { kluc: 'vsade', nazov: 'Všade', prikaz: `zmeň ${r.cast} všade na ${r.na}` }],
    }
    return out
  }
  if (r.miestnosti === null || r.miestnosti === 'vsetky') ciele = vyskyty.map((v) => ({ v, kody: null }))
  else {
    const kody = r.miestnosti
    ciele = vyskyty.flatMap((v) => {
      const m = miesta.get(v.id) as MiestaVyskytu
      // dlaždica bez miest (kusy, vypínač) sa mení celá – miestnosť jej nič nezúži
      if (m.druh === 'ziadne') return [{ v, kody: null }]
      const tu = m.kody.filter((kod) => kody.includes(kod))
      if (tu.length === 0) return []
      const cely = m.kody.every((kod) => kody.includes(kod)) && m.inde === 0
      return [{ v, kody: cely ? null : tu }]
    })
    if (ciele.length === 0) {
      const je = poradieMiest(k, miesta.values()).filter((x): x is string => x !== null)
      return { ...out, vety: [nieJeV(nazov, kody.map((kod) => nazovMiesta(k, kod)), je.map((kod) => nazovMiesta(k, kod)))] }
    }
  }

  let c = konfig
  const vety: string[] = []
  /** „… už je …“ pri výskyte, ktorý voľbu má – povie sa, iba keď sa nič nezmenilo (fáza C k19: „Maľba – Obývačka:
   *  farba biela → farebná.“ a hneď „… farba už je farebná.“ pri druhom výskyte v tej istej miestnosti si odporovalo);
   *  rovnaká veta pri dvoch výskytoch sa povie raz */
  const uz = new Set<number>()
  const zmenene: string[] = []
  for (const { v, kody } of ciele) {
    const m = miesta.get(v.id) as MiestaVyskytu
    const kde = kody ?? poradieMiest(k, [m])
    const predText = textHodnoty(c, dl, par, v)
    if (kluc(c, dl, par, v) === kluc(c, dl, par, novy)) {
      uz.add(vety.length)
      vety.push(karta ? `${zoznam(kde.map((x) => nazovMiesta(k, x)))} už ${kde.length === 1 ? 'má' : 'majú'} ${naco}.` : `${dl.nazov}${kdeVety(k, kde)}: ${malym(par.nazov)} už je ${poText}.`)
      continue
    }
    // miesta, ktoré sa presúvajú (časť výskytu): miestnosti, pri plochách práce plochy s miestnosťami príkazu
    const presun = kody === null ? null : m.druh === 'plochy' ? { plochy: [...m.plochy].filter(([, x]) => x.length > 0 && x.every((kod) => kody.includes(kod))).map(([p]) => p) } : { kody: kody.filter((x): x is string => x !== null) }
    if (presun && m.druh === 'plochy' && (presun.plochy?.length ?? 0) === 0) {
      vety.push(`${nazov}: plocha ${zoznam(m.kody.map((kod) => nazovMiesta(k, kod)))} je spolu – voľbu zmeníte v konfigurátore.`)
      continue
    }
    if (karta) {
      const ina = (c.dlazdice[dl.id]?.vyskyty ?? []).find((o) => o.id !== v.id && volbaKarty(c, dl, o) === hodnota)
      if (presun === null) {
        if (ina) {
          const vsetkoPresun = m.druh === 'plochy' ? { plochy: [...m.plochy.keys()] } : { kody: m.kody }
          c = odoberVyskyt(presunDoVyskytu(k, c, dl.id, v.id, vsetkoPresun, { vyskyt: ina.id }).konfig, dl.id, v.id)
          zmenene.push(ina.id)
        } else {
          c = zvolParameter(c, dl.id, v.id, par.id, hodnota)
          zmenene.push(v.id)
        }
      } else {
        const p = presunDoVyskytu(k, c, dl.id, v.id, presun, ina ? { vyskyt: ina.id } : { parametre: { [par.id]: hodnota } })
        c = p.konfig
        if (p.vyskyt) zmenene.push(p.vyskyt)
      }
      // ako oznam presunu medzi kartami („Obývačka: Laminát HOME Classic → Vinyl SPC, klik.“ – kolo k21 C3)
      const predNazov = nazovVolby(konfig, dl, par.id, volbaKarty(konfig, dl, v) ?? '') ?? predText
      vety.push(`${kde.length > 0 ? zoznam(kde.map((x) => nazovMiesta(k, x))) : dl.nazov}: ${vetaPresunu(vRiadku(predNazov), vRiadku(naco))}.`)
      continue
    }
    if (presun === null) c = zvolParameter(c, dl.id, v.id, par.id, hodnota)
    else if (dl.opakovanie === null) {
      vety.push(`${dl.nazov}: ${zoznam(m.kody.map((kod) => nazovMiesta(k, kod)))} majú spoločnú voľbu – zmeníte ju pre všetky naraz: „zmeň ${r.cast} všade na ${r.na}“.`)
      continue
    } else {
      const rovnaky = rovnakyVyskyt(c, dl, v, par, hodnota)
      const p = presunDoVyskytu(k, c, dl.id, v.id, presun, rovnaky ? { vyskyt: rovnaky.id } : { parametre: { [par.id]: hodnota } })
      c = p.konfig
      if (p.vyskyt) zmenene.push(p.vyskyt)
    }
    if (presun === null) zmenene.push(v.id)
    vety.push(`${dl.nazov}${kdeVety(k, kde)}: ${malym(par.nazov)} ${predText} → ${poText}.`)
  }
  const hotove = [...new Set(c === konfig ? vety : vety.filter((_, i) => !uz.has(i)))]
  // karta z plôch práce iného konfigurátora (kolo k21 B13): práca tam ostala – povie sa, ktorá
  const praca = karta && c !== konfig ? vetaPraceZdroja(k, dl, c, zmenene) : null
  return { konfig: c, vety: praca ? [...hotove, praca] : hotove, otazka: null, ukaz: zmenene.length > 0 ? ukazanie(c, dl.id, zmenene.slice(-1), true) : null }
}

/**
 * Po zmene karty z plôch práce iného konfigurátora (kolo k21 B13 – „zmeň obklad na mozaiku“ v 09): práca, z ktorej plôch
 * sa m² berú, sa nemení – veta povie, ktorá ostala, podľa jej riadku („V Stavbe – práca ostáva „Montáž obkladu 120 × 60
 * cm, po strop – Kúpeľňa“ – ak sa má zmeniť aj práca, zmeňte ju tam.“). Iná dlaždica, vypnutý zdroj alebo bez riadku null.
 */
function vetaPraceZdroja(k: KontextAkcie, dl: Dlazdica, konfig: KonfigModulu, vyskyty: readonly string[]): string | null {
  if (dl.mnozstvo.druh !== 'plochyPrace') return null
  const z = dl.mnozstvo
  const zdroj = zdrojPlochVolieb(z.modul, k.zdroje, k.ine)?.[z.modul]
  if (!zdroj?.zapnuty || !zdroj.definicia || !zdroj.konfig) return null
  const plochy = new Set((konfig.dlazdice[dl.id]?.vyskyty ?? []).filter((v) => vyskyty.includes(v.id)).flatMap((v) => v.plochy ?? []))
  if (plochy.size === 0) return null
  const g = generujModul({ definicia: zdroj.definicia, konfig: zdroj.konfig, miestnosti: k.miestnosti, vypocet: k.vypocet, zdroje: {} })
  const predmety = [...new Set(g.riadky.filter((r) => plochy.has(r.vyskyt) && r.konfigKluc === `${r.vyskyt}:hl`).map((r) => r.predmet))]
  if (predmety.length === 0) return null
  const kde = vKonfiguratore(modulPodlaKodu(z.modul)?.nazov ?? z.modul)
  return `${kde.charAt(0).toLocaleUpperCase('sk')}${kde.slice(1)} ${predmety.length === 1 ? 'ostáva' : 'ostávajú'} ${zoznam(predmety.map((p) => `„${p}“`))} – ak sa má zmeniť aj práca, zmeňte ju tam.`
}
