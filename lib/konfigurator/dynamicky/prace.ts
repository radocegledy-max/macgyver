/**
 * Práce z príkazu (agent, kolo k11; docs/AGENT.md §10) – čisté funkcie nad voľbami dynamického konfigurátora, ktoré
 * zdieľa nástroj AI `navrhni_prace` (server), karta návrhu v paneli Agent a pravidlo bez AI „pridaj <práca>“
 * (prehliadač). Nový stav volieb sa skladá **iba** prechodmi z `akcie.ts` – tými istými, ktoré robí klik v rozhraní
 * (zapnúť dlaždicu, pridať výskyt, zvoliť voľbu, miestnosti, kusy, rozmer, súčasti). Zosúladenie riadkov, peniaze aj
 * množstvá robí volajúci cez `operacieKonfiguratora` a engine.
 *
 * Pravidlá: iba pridáva (zapne dlaždicu, pridá výskyt) – existujúce výskyty nemení, miestnosť z inej podlahy
 * nepresúva; nič nehádá – neznáma dlaždica, voľba alebo miestnosť je chyba (`ChybaPrace`) s tým, čo je na výber;
 * voľbu, ktorú príkaz nepovedal, nechá tak, ako ju necháva klik (predvolená), a povie ju (`ponechane`).
 *
 * Veci (zdroj `kusyVMiestnostiach`, kolo k14 – docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8): kusy sa kladú jadrom
 * `pridajKusy` – miestnosti = kde, kusy = počet v každej, „navrh“ = miestnosti návrhu veci, inak predvolené miesto
 * podľa značiek a okien; zapnutá vec s rovnakými voľbami dostane kusy navyše (aj pravidlo bez AI „pridaj 4 radiátory“).
 *
 * Vec v mriežke (04, kolo k15 – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1): v návrhu AI je počet **cieľový**
 * (`nastavKusyVMiestnosti` – „v kuchyni 8 zásuviek“ pri 7 dá 8, nie 15), `["zvycajne"]` = zvyčajné počty; pravidlo bez
 * AI „pridaj 6 zásuviek do obývačky“ ostáva pridávanie (k14), „vyplň zvyčajné počty“ = `vyplnZvycajneZPrikazu`.
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB, norm } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import {
  dlazdiceModulu,
  hodnotyVyskytu,
  jeVecVMriezke,
  kdeVyskytu,
  kusyVyskytu,
  miestoKusu,
  najdiDlazdicu,
  obsadeneKusmi,
  obsadeneMiestnosti,
  parameterKariet,
  parameterPodlaPlochy,
  plochyPreKartu,
  prazdneMiestnosti,
  zdrojPlochVolieb,
  predvolenaHodnota,
  rozdelenieNavrhu,
  rozdelenieZvycajne,
  sucetKusov,
  textMiestnosti,
  textRozmeru,
  veciKroku,
  volbaKarty,
  vyberMiestnosti,
  vyskytySPrepojenia,
} from '@/lib/kalkulacia/konfigurator'
import { jeParameterSVolbami, jeViditelny, volbyParametra } from '@/lib/kalkulacia/konfigurator/podmienky'
import { pracaExistuje, type PraceZdrojov } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, KonfigModulu, NavrhMiestnosti, Parameter, ParameterSVolbami, Rozmiestnenie, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku } from '@/lib/operacie'
import { naPresnost } from '@/lib/operacie/cisla'
import {
  dlazdicaKonfigu,
  jeZapnuta,
  nastavKusy,
  nastavKusyVMiestnosti,
  nastavRozmer,
  nastavVlastneMnozstvo,
  NAJVIAC_KUSOV,
  prepniSucast,
  pridajKartu,
  pridajKusy,
  pridajMiestnosti,
  pridajVyskyt,
  vyplnZvycajne,
  zapniDlazdicu,
  zmenVyskyt,
  zvolParameter,
  type DovodKusov,
  type KontextAkcie,
} from './akcie'
import type { Definicie } from './zosuladenie'

/** Chyba vstupu práce (neznáma dlaždica, voľba, miestnosť …) – veta, čo chýba a čo je na výber. */
export class ChybaPrace extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaPrace'
  }
}

/**
 * Miestnosti práce: kódy alebo názvy miestností zákazky, všetky, alebo tie, ktoré dlaždica vyberie sama (klik);
 * `navrh` = miestnosti návrhu veci („Do každej miestnosti s oknom“ – iba vec s návrhom); `zvycajne` = zvyčajné počty
 * veci v mriežke (kolo k15 – miestnosti, kde vec ešte nemá kus).
 */
export type MiestnostiPrace = readonly string[] | 'vsetky' | 'predvolene' | 'navrh' | 'zvycajne'

/** Jedna práca z príkazu: dlaždica a to, čo príkaz povedal (ostatné ostane ako po kliku). */
export type VstupPrace = {
  dlazdica: Id
  miestnosti?: MiestnostiPrace
  /** parameter → id (alebo presný názov) voľby, prepínač, číslo, text */
  volby?: Readonly<Record<Id, string | number | boolean>>
  kusy?: Cislo
  rozmer?: { dlzka: Cislo; vyska?: Cislo }
  /** vlastné množstvo (ručné množstvo dlaždice, vlastné množstvo miestností) */
  mnozstvo?: Cislo
  /** súčasť → zapnutá */
  sucasti?: Readonly<Record<Id, boolean>>
}

/**
 * Pridaný výskyt (pre výsledok nástroja a vety). Vec: kam koľko kusov pribudlo (null = „Inde“) a či je výskyt nový
 * (inak kusy prišli do existujúceho výskytu s rovnakými voľbami). Vec v mriežke (kolo k15): `ciel` = cieľové počty
 * v miestnostiach, ktoré sa zmenili („Kuchyňa 7 → 8“).
 */
export type PridanyVyskyt = {
  dlazdica: Id
  vyskyt: string
  nazov: string
  krok: string
  kusy?: { kod: string | null; kusy: Cislo }[]
  novy?: boolean
  ciel?: ZmenaPoctu[]
}

/** Zmena počtu kusov v miestnosti (vec v mriežke, cieľový počet z návrhu AI): pred → po. */
export type ZmenaPoctu = { kod: string; pred: Cislo; po: Cislo }

/** Výsledok skladania: nové voľby, pridané výskyty, ponechané predvolené voľby a vynechané miestnosti (vety). */
export type VysledokPrac = {
  konfig: KonfigModulu
  pridane: PridanyVyskyt[]
  /** „Plávajúca podlaha: Typ – Laminát“ – voľby, ktoré príkaz nepovedal (ostali predvolené ako po kliku) */
  ponechane: string[]
  /** „Kúpeľňa už má inú podlahu (Dlažba) – do Plávajúca podlaha sa nepridala.“ */
  vynechane: string[]
}

const NAJVIAC_CISLA = '1000'

const rovnakyNazov = (a: string, b: string) => norm(a.trim()).replace(/\s+/g, ' ') === norm(b.trim()).replace(/\s+/g, ' ')

/** Miestnosť zákazky podľa kódu alebo presného názvu (bez diakritiky a veľkosti); viac rovnakých názvov = chyba. */
export function najdiMiestnost(miestnosti: readonly Miestnost[], odkaz: string): Miestnost {
  const podlaKodu = miestnosti.find((m) => m.kod === odkaz.trim())
  if (podlaKodu) return podlaKodu
  const podlaNazvu = miestnosti.filter((m) => rovnakyNazov(m.nazov, odkaz))
  if (podlaNazvu.length === 1) return podlaNazvu[0] as Miestnost
  if (podlaNazvu.length > 1) throw new ChybaPrace(`Miestnosť „${odkaz}“ je v zákazke viackrát (${podlaNazvu.map((m) => `${m.nazov} = ${m.kod}`).join(', ')}) – zadaj jej kód.`)
  const zoznamMiestnosti = miestnosti.length > 0 ? `Miestnosti zákazky: ${miestnosti.map((m) => m.nazov).join(', ')}.` : 'Zákazka zatiaľ nemá miestnosti.'
  throw new ChybaPrace(`Miestnosť „${odkaz}“ v zákazke nie je. ${zoznamMiestnosti} Novú miestnosť pridaj iba vtedy, keď rozpočtár povedal jej rozmery.`)
}

/** Voľby parametra pre chybovú vetu: „biela (Biela), far (Farebná)“. */
function ponukaVolieb(konfig: KonfigModulu, dl: Dlazdica, p: Parameter): string {
  if (!jeParameterSVolbami(p)) return ''
  return volbyParametra(konfig, dl.id, p)
    .map((o) => `${o.id} (${o.nazov})`)
    .join(', ')
}

/** Hodnota parametra z príkazu → hodnota do volieb (iba to, čo parameter ponúka). */
function hodnotaZPrikazu(konfig: KonfigModulu, dl: Dlazdica, p: Parameter, x: string | number | boolean): HodnotaParametra {
  switch (p.typ) {
    case 'prepinac':
      if (typeof x !== 'boolean') throw new ChybaPrace(`„${p.nazov}“ pri „${dl.nazov}“ je prepínač – hodnota true alebo false.`)
      return x
    case 'cislo':
      if (typeof x === 'boolean') throw new ChybaPrace(`„${p.nazov}“ pri „${dl.nazov}“ je číslo v ${p.jednotka}.`)
      return cisloZPrikazu(String(x), `„${p.nazov}“ pri „${dl.nazov}“ (v ${p.jednotka})`)
    case 'text':
      if (typeof x !== 'string') throw new ChybaPrace(`„${p.nazov}“ pri „${dl.nazov}“ je text.`)
      return x.trim().slice(0, 120)
    case 'farba':
      if (typeof x !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(x)) throw new ChybaPrace(`„${p.nazov}“ pri „${dl.nazov}“ je farba v tvare #RRGGBB.`)
      return x
    default: {
      const volby = volbyParametra(konfig, dl.id, p)
      const t = String(x)
      const v = volby.find((o) => o.id === t) ?? volby.find((o) => rovnakyNazov(o.nazov, t))
      if (v) return v.id
      // rezerva s vlastným percentom (05, kolo k16): číslo v % (0 – 100) namiesto voľby
      const percento = p.typ === 'rezerva' && p.vlastna !== undefined ? vlastnePercento(t) : null
      if (percento !== null) return percento
      const aleboCislo = p.typ === 'rezerva' && p.vlastna !== undefined ? ' alebo číslo v % (0 – 100)' : ''
      throw new ChybaPrace(`Pri „${dl.nazov}“ parameter „${p.nazov}“ nemá voľbu „${t}“. Na výber: ${ponukaVolieb(konfig, dl, p)}${aleboCislo}. Inú voľbu nevymýšľaj ani nenahrádzaj – povedz rozpočtárovi, čo je na výber.`)
    }
  }
}

/** Vlastné percento rezervy z príkazu („8“, „8,5 %“) → kanonické číslo 0 – 100; iný text = null. */
function vlastnePercento(t: string): string | null {
  const s = t.replace(/%/g, '').replace(',', '.').trim()
  if (!/^\d+(\.\d+)?$/.test(s) || d(s).gt(100)) return null
  return naPresnost(s, 'mnozstvo')
}

/** Kódy miestností výskytu podľa príkazu (null = nechať, ako ich dal klik); návrh má iba vec. */
function kodyMiestnosti(k: KontextAkcie, m: MiestnostiPrace | undefined, dl: Dlazdica): string[] | null {
  if (m === undefined || m === 'predvolene') return null
  if (m === 'navrh') throw new ChybaPrace(`„${dl.nazov}“ nemá návrh miestností – zadaj miestnosti (kódy alebo názvy).`)
  if (m === 'zvycajne') throw new ChybaPrace(`„${dl.nazov}“ nemá zvyčajné počty – zadaj miestnosti (kódy alebo názvy).`)
  if (m === 'vsetky') return [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((x) => x.kod)
  return [...new Set(m.map((ref) => najdiMiestnost(k.miestnosti, ref).kod))]
}

/**
 * Pridá práce do volieb modulu – po jednej, v poradí príkazu; každá zapne dlaždicu (prvý výskyt ako klik, s predvolenými
 * miestnosťami) alebo pridá ďalší výskyt (ako „+ Pridať ďalšiu …“), potom nastaví, čo príkaz povedal. Neznáme veci
 * a to, čo by menilo existujúce výskyty, sú `ChybaPrace`.
 */
export function pridajPrace(k: KontextAkcie, konfig: KonfigModulu, prace: readonly VstupPrace[]): VysledokPrac {
  let c = konfig
  const pridane: PridanyVyskyt[] = []
  const ponechane: string[] = []
  const vynechane: string[] = []
  for (const vstup of prace) {
    const dl = najdiDlazdicu(k.definicia, vstup.dlazdica)
    if (!dl) throw new ChybaPrace(`Dlaždica „${vstup.dlazdica}“ v konfigurátore nie je – použi id dlaždice zo zoznamu prác.`)
    // skupina materiálu (02) sa počíta z prác iného konfigurátora – poistka, AI 02 v zozname prác nedostane (R9)
    if (dl.mnozstvo.druh === 'zPrace') throw new ChybaPrace(`„${dl.nazov}“ sa počíta z prác iného konfigurátora – navrhni prácu tam, materiál sa prepočíta sám.`)
    const krok = dlazdiceModulu(k.definicia, c).find((x) => x.dlazdica.id === dl.id)?.krok.nazov ?? ''
    const stav = c.dlazdice[dl.id]
    if (dl.skryta && !jeZapnuta(c, dl.id)) throw new ChybaPrace(`„${dl.nazov}“ sa v nových zákazkách neponúka (skrytá v Správe).`)
    // plochy práce iného konfigurátora (09, kolo k17 – U1): karta dostane plochy s miestnosťami príkazu
    if (dl.kartyVolieb && dl.mnozstvo.druh === 'plochyPrace') {
      const x = pridajPlochyPrace(k, c, dl, vstup, krok)
      c = x.konfig
      if (x.pridany) pridane.push(x.pridany)
      if (x.ponechane) ponechane.push(x.ponechane)
      vynechane.push(...x.vynechane)
      continue
    }
    // karty volieb (05, kolo k16): karta, ktorá už je, dostane miestnosti – nie druhý výskyt tej istej voľby; karta veci
    // (10, kolo k17) ide ako vec – kusy do karty s tou voľbou (`pridajVec`)
    if (dl.kartyVolieb && dl.mnozstvo.druh !== 'kusyVMiestnostiach') {
      const x = pridajKartuPrace(k, c, dl, vstup, krok)
      c = x.konfig
      if (x.pridany) pridane.push(x.pridany)
      if (x.ponechane) ponechane.push(x.ponechane)
      vynechane.push(...x.vynechane)
      continue
    }
    // vec v mriežke (kolo k15): cieľový počet v miestnostiach, nie pripočítanie
    if (dl.mnozstvo.druh === 'kusyVMiestnostiach' && jeVecVMriezke(k.definicia, dl.id)) {
      const x = nastavVecVMriezke(k, c, dl, vstup, krok)
      c = x.konfig
      if (x.pridany) pridane.push(x.pridany)
      if (x.ponechane) ponechane.push(x.ponechane)
      if (x.vynechane) vynechane.push(x.vynechane)
      continue
    }
    // vec: kusy do miestností (jadro `pridajKusy`) – zapnutá s rovnakými voľbami dostane kusy navyše
    if (dl.mnozstvo.druh === 'kusyVMiestnostiach') {
      const x = pridajVec(k, c, dl, vstup, krok)
      c = x.konfig
      pridane.push(x.pridany)
      if (x.ponechane) ponechane.push(x.ponechane)
      continue
    }
    if (stav && !stav.zapnuta && stav.vyskyty.length > 0) {
      throw new ChybaPrace(`„${dl.nazov}“ je vypnutá a pamätá si predošlé voľby – zapnutím by sa vrátili. Nenavrhuj ju; povedz rozpočtárovi, nech ju zapne v konfigurátore.`)
    }
    let vyskyt: string | null
    if (jeZapnuta(c, dl.id)) {
      if (dl.opakovanie === null) throw new ChybaPrace(`„${dl.nazov}“ už v zákazke je (jeden výskyt) – existujúcu prácu agent nemení; zmenu treba spraviť v konfigurátore.`)
      const p = pridajVyskyt(k, c, dl.id)
      c = p.konfig
      vyskyt = p.vyskyt
    } else {
      const z = zapniDlazdicu(k, c, dl.id)
      c = z.konfig
      vyskyt = z.vyskyt
    }
    if (!vyskyt) throw new ChybaPrace(`„${dl.nazov}“ sa nepodarilo zapnúť.`)
    const id = vyskyt
    const prvy = (c.dlazdice[dl.id]?.vyskyty.length ?? 0) === 1

    // voľby parametrov (iba ponúkané); nepovedané ostanú ako po kliku
    const zadane = new Set<string>()
    for (const [pid, x] of Object.entries(vstup.volby ?? {})) {
      const p = najdiParameter(dl, pid)
      c = zvolParameter(c, dl.id, id, p.id, hodnotaZPrikazu(c, dl, p, x))
      zadane.add(p.id)
    }
    overViditelnost(c, dl, id, zadane)

    // miestnosti (iba dlaždice z miestností); v skupine (podlaha) sa miestnosť z inej práce nepresúva
    const zdroj = dl.mnozstvo.druh
    const kody = kodyMiestnosti(k, vstup.miestnosti, dl)
    if (zdroj === 'miestnosti') {
      if (vstup.mnozstvo !== undefined && kody !== null) throw new ChybaPrace(`Pri „${dl.nazov}“ zadaj buď miestnosti, alebo vlastné množstvo.`)
      if (kody !== null) {
        let vybrane = kody
        if (dl.skupinaMiestnosti !== null) {
          const obsadene = obsadeneMiestnosti(k.definicia, c, dl.skupinaMiestnosti, id)
          const kolizia = vybrane.filter((x) => obsadene.has(x))
          for (const kod of kolizia) {
            const m = k.miestnosti.find((x) => x.kod === kod)
            const ina = inaPracaVMiestnosti(k.definicia, c, dl.skupinaMiestnosti, kod, id)
            vynechane.push(`${m?.nazov ?? kod} už má ${ina ? `prácu „${ina}“` : 'inú prácu tejto skupiny'} – do „${dl.nazov}“ sa nepridala (presun treba spraviť v konfigurátore).`)
          }
          vybrane = vybrane.filter((x) => !obsadene.has(x))
          // všetky zadané miestnosti má iná práca skupiny – prázdny výskyt (bez miestností, bez riadka) sa nenavrhuje
          if (vybrane.length === 0 && kody.length > 0) {
            throw new ChybaPrace(`„${dl.nazov}“ sa nedá pridať: všetky zadané miestnosti už majú inú prácu tej istej skupiny (miestnosť môže mať iba jednu). Existujúce práce agent nepresúva – povedz rozpočtárovi, že presun spraví v konfigurátore.`)
          }
        }
        c = zmenVyskyt(c, dl.id, id, (x) => ({ ...x, vlastne: null, miestnosti: vybrane }))
      } else if (!prvy && vstup.mnozstvo === undefined) {
        throw new ChybaPrace(`„${dl.nazov}“ už v zákazke je – ďalší výskyt potrebuje miestnosti (alebo vlastné množstvo). Napíš, v ktorých miestnostiach.`)
      }
    } else if (kody !== null && kody.length > 0) {
      vynechane.push(`Pri „${dl.nazov}“ sa miestnosti nezadávajú (${zdroj === 'kusy' ? 'množstvo sú kusy' : zdroj === 'rozmer' ? 'množstvo je dĺžka × výška' : 'množstvo sa zadáva priamo'}).`)
    }

    if (vstup.kusy !== undefined) {
      if (zdroj !== 'kusy') throw new ChybaPrace(`„${dl.nazov}“ sa nepočíta na kusy.`)
      c = nastavKusy(c, dl.id, id, cisloZPrikazu(vstup.kusy, `Kusy „${dl.nazov}“`))
    }
    if (vstup.rozmer !== undefined) {
      if (zdroj !== 'rozmer') throw new ChybaPrace(`„${dl.nazov}“ nemá rozmer (dĺžka × výška).`)
      const teraz = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === id)?.rozmer
      const dlzka = cisloZPrikazu(vstup.rozmer.dlzka, `Dĺžka „${dl.nazov}“`)
      const vyska = vstup.rozmer.vyska !== undefined ? cisloZPrikazu(vstup.rozmer.vyska, `Výška „${dl.nazov}“`) : (teraz?.vyska ?? '2.6')
      c = nastavRozmer(c, dl.id, id, { dlzka, vyska })
    }
    if (vstup.mnozstvo !== undefined) {
      if (zdroj !== 'rucne' && zdroj !== 'miestnosti' && zdroj !== 'odvodene') throw new ChybaPrace(`„${dl.nazov}“ nemá vlastné množstvo${zdroj === 'kusy' ? ' – zadaj kusy' : ''}.`)
      c = nastavVlastneMnozstvo(c, dl.id, id, cisloZPrikazu(vstup.mnozstvo, `Množstvo „${dl.nazov}“`))
    }
    for (const [sid, zap] of Object.entries(vstup.sucasti ?? {})) {
      c = prepniSucast(c, dl.id, id, najdiSucast(dl, sid).id, zap)
    }

    // čo príkaz nepovedal a ostalo predvolené (viditeľné voľby) – povie to veta
    const nechane = nechaneVolby(c, dl, id, zadane)
    if (nechane) ponechane.push(nechane)
    pridane.push({ dlazdica: dl.id, vyskyt: id, nazov: dl.nazov, krok })
  }
  return { konfig: c, pridane, ponechane, vynechane }
}

/** Parameter dlaždice podľa id alebo presného názvu; neznámy = chyba s tým, čo dlaždica má. */
function najdiParameter(dl: Dlazdica, pid: string): Parameter {
  const p = dl.parametre.find((y) => y.id === pid) ?? dl.parametre.find((y) => rovnakyNazov(y.nazov, pid))
  if (p) return p
  const moznosti = dl.parametre.filter((y) => y.typ !== 'farba').map((y) => `${y.id} (${y.nazov})`)
  throw new ChybaPrace(`„${dl.nazov}“ nemá parameter „${pid}“.${moznosti.length > 0 ? ` Parametre: ${moznosti.join(', ')}.` : ' Nemá žiadne voľby.'}`)
}

/** Súčasť dlaždice podľa id alebo presného názvu; neznáma = chyba so súčasťami dlaždice. */
function najdiSucast(dl: Dlazdica, sid: string): Dlazdica['sucasti'][number] {
  const s = dl.sucasti.find((x) => x.id === sid) ?? dl.sucasti.find((x) => rovnakyNazov(x.nazov, sid))
  if (s) return s
  throw new ChybaPrace(`„${dl.nazov}“ nemá súčasť „${sid}“.${dl.sucasti.length > 0 ? ` Súčasti: ${dl.sucasti.map((x) => `${x.id} (${x.nazov})`).join(', ')}.` : ''}`)
}

/** Zadaný parameter, ktorý sa pri ostatných voľbách výskytu neuplatní, je chyba (nič by nezmenil). */
function overViditelnost(c: KonfigModulu, dl: Dlazdica, vyskyt: string, zadane: ReadonlySet<string>): void {
  const v = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === vyskyt) as Vyskyt
  const hodnoty = hodnotyVyskytu(c, dl, v)
  for (const pid of zadane) {
    const p = dl.parametre.find((y) => y.id === pid) as Parameter
    if (!jeViditelny(p, hodnoty)) throw new ChybaPrace(`Pri „${dl.nazov}“ sa „${p.nazov}“ uplatní iba pri inej voľbe (${podmienkaSlovami(c, dl, p)}) – takto by nič nezmenil.`)
  }
}

/** Viditeľné voľby výskytu, ktoré príkaz nepovedal a ostali predvolené („Maľba: Čo – Steny aj stropy“); žiadne = null. */
function nechaneVolby(c: KonfigModulu, dl: Dlazdica, vyskyt: string, zadane: ReadonlySet<string>): string | null {
  const konecny = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === vyskyt) as Vyskyt
  const h = hodnotyVyskytu(c, dl, konecny)
  const nechane = dl.parametre.flatMap((p) => {
    if (zadane.has(p.id) || !jeParameterSVolbami(p) || !jeViditelny(p, h)) return []
    const z = h[p.id]
    return z?.typ === 'volba' && z.volba ? [`${p.nazov} – ${z.volba.nazov}`] : []
  })
  return nechane.length > 0 ? `${dl.nazov}: ${nechane.join(', ')}` : null
}

/**
 * Vec z príkazu AI (`navrhni_prace`): voľby z ponuky, miestnosti = kde (kódy / názvy, „vsetky“, „navrh“ = miestnosti
 * návrhu), kusy = počet v každej (predvolene 1), vynechané miestnosti = predvolené miesto podľa značiek a okien.
 * Kusy kladie `pridajKusy`: zapnutá vec s rovnakými voľbami (aj predvolenými) dostane kusy do existujúceho výskytu,
 * s opakovaním a inými voľbami pribudne ďalší výskyt, bez opakovania je iná voľba chyba. Súčasti sa nastavia iba
 * v novom výskyte (čip „Ešte sa hodí“ s rovnakým textom zapne všetky svoje riadky – ako klik); existujúci výskyt sa
 * nemení, okrem pribudnutých kusov.
 */
function pridajVec(k: KontextAkcie, c: KonfigModulu, dl: Dlazdica, vstup: VstupPrace, krok: string): { konfig: KonfigModulu; pridany: PridanyVyskyt; ponechane: string | null } {
  if (vstup.rozmer !== undefined) throw new ChybaPrace(`„${dl.nazov}“ nemá rozmer – ráta sa na kusy po miestnostiach (miestnosti a kusy v každej).`)
  if (vstup.mnozstvo !== undefined) throw new ChybaPrace(`„${dl.nazov}“ sa ráta na kusy po miestnostiach – namiesto množstva zadaj miestnosti a kusy (počet v každej).`)
  const volby: Record<Id, HodnotaParametra> = {}
  for (const [pid, x] of Object.entries(vstup.volby ?? {})) {
    const p = najdiParameter(dl, pid)
    volby[p.id] = hodnotaZPrikazu(c, dl, p, x)
  }
  // karta veci (kolo k17): voľba karty určí výskyt – nepovedaná = predvolená karta (ako klik na dlaždicu)
  const parKariet = parameterKariet(dl)
  if (parKariet && dl.kartyVolieb && !Object.hasOwn(volby, parKariet.id)) {
    const predvolena = predvolenaHodnota(parKariet)
    if (predvolena === null || predvolena === undefined) throw new ChybaPrace(`Pri „${dl.nazov}“ zadaj, ktorú voľbu „${parKariet.nazov}“ (karta): ${ponukaVolieb(c, dl, parKariet)}.`)
    volby[parKariet.id] = predvolena
  }
  const miestnosti = vstup.miestnosti === 'navrh' ? 'navrh' : kodyMiestnosti(k, vstup.miestnosti, dl)
  let kusy: Cislo | undefined
  if (vstup.kusy !== undefined) {
    kusy = cisloZPrikazu(vstup.kusy, `Kusy „${dl.nazov}“`)
    if (!d(kusy).isInteger()) throw new ChybaPrace(`Kusy „${dl.nazov}“ musia byť celé číslo (počet v každej miestnosti).`)
  }
  const r = pridajKusy(k, c, dl.id, { ...(kusy !== undefined ? { kusy } : {}), ...(miestnosti !== null ? { miestnosti } : {}), volby })
  if (!r.ok) throw new ChybaPrace(vetaKusov(k, c, dl, r.dovod))
  let konfig = r.konfig
  overViditelnost(konfig, dl, r.vyskyt, new Set(Object.keys(volby)))
  const v = konfig.dlazdice[dl.id]?.vyskyty.find((x) => x.id === r.vyskyt) as Vyskyt
  for (const [sid, zap] of Object.entries(vstup.sucasti ?? {})) {
    const s = najdiSucast(dl, sid)
    if (!r.novyVyskyt) {
      if ((v.sucasti[s.id]?.zapnuta ?? s.zapnuta) !== zap) {
        throw new ChybaPrace(`„${dl.nazov}“ už v zákazke je s rovnakými voľbami – kusy sa pridajú k nemu; ${zap ? 'zapnutie' : 'vypnutie'} riadku „${s.nazov}“ treba spraviť v konfigurátore.`)
      }
      continue
    }
    // čip „Ešte sa hodí“ s rovnakým textom zapne všetky svoje riadky (Práčka: montáž ventilu aj ventil)
    for (const x of zap && s.cip !== undefined ? dl.sucasti.filter((y) => y.cip === s.cip) : [s]) konfig = prepniSucast(konfig, dl.id, r.vyskyt, x.id, zap)
  }
  return {
    konfig,
    pridany: { dlazdica: dl.id, vyskyt: r.vyskyt, nazov: dl.nazov, krok, kusy: r.pridane, novy: r.novyVyskyt },
    ponechane: r.novyVyskyt ? nechaneVolby(konfig, dl, r.vyskyt, new Set(Object.keys(volby))) : null,
  }
}

/** Názov voľby karty (aj vlastnej voľby zákazky); neznáma = id. */
function nazovKarty(konfig: KonfigModulu, dl: Dlazdica, par: ParameterSVolbami, volba: Id | null): string {
  return volbyParametra(konfig, dl.id, par).find((o) => o.id === volba)?.nazov ?? volba ?? dl.nazov
}

/** Názov karty výskytu, ktorý má v skupine miestností danú miestnosť (veta „Kuchyňa už má inú podlahu (Vinyl SPC)“). */
function kartaVMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, skupina: Id, kod: string, okrem: string | null): string | null {
  for (const x of dlazdiceModulu(definicia, konfig)) {
    const s = konfig.dlazdice[x.dlazdica.id]
    if (x.dlazdica.skupinaMiestnosti !== skupina || !s?.zapnuta) continue
    const v = s.vyskyty.find((y) => y.id !== okrem && y.vlastne === null && y.miestnosti.includes(kod))
    if (!v) continue
    const par = parameterKariet(x.dlazdica)
    return par ? nazovKarty(konfig, x.dlazdica, par, volbaKarty(konfig, x.dlazdica, v)) : x.dlazdica.nazov
  }
  return null
}

/**
 * Dlaždica s kartami volieb z príkazu AI (05 Podlaha, kolo k16 – docs/KONFIGURATOR-PODLAHA.md §8.1): voľba karty
 * (inak predvolená – veta `ponechane` ju povie) určí výskyt. Karta, ktorá v zákazke už je, dostane chýbajúce miestnosti
 * (nie druhý výskyt tej istej voľby); nová karta pribudne ako klik na kartu (`pridajKartu`). Miestnosti sú povinné –
 * podlaha bez miestností sa nenavrhuje (chyba pre model s tým, čo zadať). Miestnosť, ktorú má iná podlaha, sa
 * nepresúva (veta `vynechane`); keď ju majú všetky zadané miestnosti, je to chyba. Rezerva voľbou alebo číslom v %
 * (vlastná, `hodnotaZPrikazu`). Existujúcej karte sa iné voľby nemenia – iná rezerva je chyba pre model.
 */
function pridajKartuPrace(
  k: KontextAkcie,
  c: KonfigModulu,
  dl: Dlazdica,
  vstup: VstupPrace,
  krok: string,
): { konfig: KonfigModulu; pridany: PridanyVyskyt | null; ponechane: string | null; vynechane: string[] } {
  const par = parameterKariet(dl) as ParameterSVolbami
  if (vstup.kusy !== undefined || vstup.rozmer !== undefined || vstup.mnozstvo !== undefined) {
    throw new ChybaPrace(`„${dl.nazov}“ sa ráta z plochy miestností – zadaj miestnosti (kódy alebo názvy), nie kusy, rozmer ani množstvo.`)
  }
  const stav = c.dlazdice[dl.id]
  if (stav && !stav.zapnuta && stav.vyskyty.length > 0) {
    throw new ChybaPrace(`„${dl.nazov}“ je vypnutá a pamätá si predošlé voľby – zapnutím by sa vrátili. Nenavrhuj ju; povedz rozpočtárovi, nech ju zapne v konfigurátore.`)
  }
  const kody = kodyMiestnosti(k, vstup.miestnosti, dl)
  if (kody === null || kody.length === 0) {
    const zoznam = k.miestnosti.length > 0 ? `Miestnosti zákazky: ${[...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.nazov).join(', ')}.` : 'Zákazka zatiaľ nemá miestnosti.'
    throw new ChybaPrace(`„${dl.nazov}“ potrebuje miestnosti – zadaj ich (kódy alebo názvy miestností zákazky, alebo „vsetky“); bez miestností sa nenavrhuje. ${zoznam}`)
  }
  const volby: Record<Id, HodnotaParametra> = {}
  for (const [pid, x] of Object.entries(vstup.volby ?? {})) {
    const p = najdiParameter(dl, pid)
    volby[p.id] = hodnotaZPrikazu(c, dl, p, x)
  }
  const volba = (volby[par.id] ?? predvolenaHodnota(par)) as Id
  const nazov = nazovKarty(c, dl, par, volba)
  const skupina = dl.skupinaMiestnosti
  const existujuci = jeZapnuta(c, dl.id) ? stav?.vyskyty.find((v) => volbaKarty(c, dl, v) === volba) : undefined
  const vyskytId = existujuci?.id ?? null
  // miestnosti iných podláh sa nepresúvajú (povie to veta), miestnosti, ktoré karta už má, sa nezopakujú
  const obsadene = skupina === null ? new Set<string>() : obsadeneMiestnosti(k.definicia, c, skupina, vyskytId)
  const vynechane: string[] = []
  for (const kod of kody.filter((x) => obsadene.has(x))) {
    const m = k.miestnosti.find((x) => x.kod === kod)
    const ina = skupina === null ? null : kartaVMiestnosti(k.definicia, c, skupina, kod, vyskytId)
    vynechane.push(`${m?.nazov ?? kod} už má inú podlahu${ina ? ` (${ina})` : ''} – do „${nazov}“ sa nepridala (presun treba spraviť v konfigurátore).`)
  }
  const volne = kody.filter((x) => !obsadene.has(x))
  if (volne.length === 0) {
    throw new ChybaPrace(`„${nazov}“ sa nedá pridať: všetky zadané miestnosti už majú inú podlahu (miestnosť môže mať iba jednu). Existujúce podlahy agent nepresúva – povedz rozpočtárovi, že presun spraví v konfigurátore.`)
  }
  if (existujuci) {
    // existujúca karta: iné voľby (rezerva) sa nemenia – rozdiel je chyba pre model
    for (const [pid, h] of Object.entries(volby)) {
      if (pid === par.id) continue
      const p = dl.parametre.find((x) => x.id === pid) as Parameter
      const teraz = Object.hasOwn(existujuci.parametre, pid) ? existujuci.parametre[pid] : predvolenaHodnota(p)
      if (teraz !== h) throw new ChybaPrace(`„${nazov}“ už v zákazke je s inou voľbou „${p.nazov}“ – existujúcu podlahu agent nemení (zmenu treba spraviť v konfigurátore); pridať jej miestnosti môžeš.`)
    }
    const nove = volne.filter((x) => !existujuci.miestnosti.includes(x))
    if (nove.length === 0) {
      vynechane.push(`„${nazov}“ už je v zadaných miestnostiach – nič sa nemení.`)
      return { konfig: c, pridany: null, ponechane: null, vynechane }
    }
    const konfig = pridajMiestnosti(k.definicia, c, dl.id, existujuci.id, nove).konfig
    return { konfig, pridany: { dlazdica: dl.id, vyskyt: existujuci.id, nazov: dl.nazov, krok, novy: false }, ponechane: null, vynechane }
  }
  const r = pridajKartu(k, c, dl.id, volba)
  if (r.vyskyt === null) throw new ChybaPrace(`„${dl.nazov}“ sa nepodarilo pridať.`)
  const id = r.vyskyt
  let konfig = r.konfig
  const zadane = new Set<string>(Object.keys(volby))
  for (const [pid, h] of Object.entries(volby)) if (pid !== par.id) konfig = zvolParameter(konfig, dl.id, id, pid, h)
  overViditelnost(konfig, dl, id, zadane)
  konfig = zmenVyskyt(konfig, dl.id, id, (x) => ({ ...x, vlastne: null, miestnosti: volne }))
  return { konfig, pridany: { dlazdica: dl.id, vyskyt: id, nazov: dl.nazov, krok, novy: true }, ponechane: nechaneVolby(konfig, dl, id, zadane), vynechane }
}

/**
 * Dlaždica z plôch práce iného konfigurátora z príkazu AI (09, kolo k17 – docs/KONFIGURATOR-SANITA.md §2.7): voľba
 * karty (inak predvolená) určí výskyt; miestnosti z nástroja vyberú plochy (výskyty práce zdroja), ktoré majú niektorú
 * z nich, vynechané = všetky voľné plochy pre tú kartu (`plochyPreKartu` – podľa prepojenia). Karta, ktorá už je,
 * dostane plochy navyše; plocha inej karty sa nepresúva (veta). Bez plôch = chyba pre model (čo zadať).
 */
function pridajPlochyPrace(
  k: KontextAkcie,
  c: KonfigModulu,
  dl: Dlazdica,
  vstup: VstupPrace,
  krok: string,
): { konfig: KonfigModulu; pridany: PridanyVyskyt | null; ponechane: string | null; vynechane: string[] } {
  const par = parameterKariet(dl) as ParameterSVolbami
  const z = dl.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'plochyPrace' }>
  if (vstup.kusy !== undefined || vstup.rozmer !== undefined || vstup.mnozstvo !== undefined) {
    throw new ChybaPrace(`„${dl.nazov}“ sa ráta z plôch práce iného konfigurátora – zadaj miestnosti (alebo nič = všetky voľné plochy), nie kusy, rozmer ani množstvo.`)
  }
  const stav = c.dlazdice[dl.id]
  if (stav && !stav.zapnuta && stav.vyskyty.length > 0) {
    throw new ChybaPrace(`„${dl.nazov}“ je vypnutá a pamätá si predošlé voľby – zapnutím by sa vrátili. Nenavrhuj ju; povedz rozpočtárovi, nech ju zapne v konfigurátore.`)
  }
  const volby: Record<Id, HodnotaParametra> = {}
  for (const [pid, x] of Object.entries(vstup.volby ?? {})) {
    const p = najdiParameter(dl, pid)
    volby[p.id] = hodnotaZPrikazu(c, dl, p, x)
  }
  const volba = (volby[par.id] ?? predvolenaHodnota(par)) as Id
  const nazov = nazovKarty(c, dl, par, volba)
  const zdroj = zdrojPlochVolieb(z.modul, k.zdroje, k.ine)?.[z.modul]
  const vyskytyZdroja = zdroj?.konfig?.dlazdice[z.dlazdica]?.vyskyty ?? []
  const kody = kodyMiestnosti(k, vstup.miestnosti, dl)
  const zapnuta = jeZapnuta(c, dl.id)
  const existujuci = zapnuta ? stav?.vyskyty.find((v) => volbaKarty(c, dl, v) === volba) : undefined
  // plochy iných kariet sa nepresúvajú; voľné plochy pre túto kartu (podľa prepojenia)
  const ine = new Set(zapnuta ? (stav?.vyskyty ?? []).filter((v) => v.id !== existujuci?.id).flatMap((v) => v.plochy ?? []) : [])
  const uz = new Set(existujuci?.plochy ?? [])
  const volne = plochyPreKartu(dl, volba, zdrojPlochVolieb(z.modul, k.zdroje, k.ine), k.miestnosti, k.vypocet, new Set([...ine, ...uz]))
  const sedi = (plocha: string) => kody === null || (vyskytyZdroja.find((v) => v.id === plocha)?.miestnosti ?? []).some((kod) => kody.includes(kod))
  const vynechane: string[] = []
  if (kody !== null) {
    const ineSMiestnostou = vyskytyZdroja.filter((v) => ine.has(v.id) && v.miestnosti.some((kod) => kody.includes(kod)))
    if (ineSMiestnostou.length > 0) vynechane.push(`Niektoré plochy tých miestností už majú iný výrobok v „${dl.nazov}“ – nepresúvajú sa (presun treba spraviť v konfigurátore).`)
  }
  const nove = volne.filter(sedi)
  if (nove.length === 0) {
    if (existujuci && kody !== null && [...uz].some(sedi)) {
      vynechane.push(`„${nazov}“ už má plochy v zadaných miestnostiach – nič sa nemení.`)
      return { konfig: c, pridany: null, ponechane: null, vynechane }
    }
    throw new ChybaPrace(`„${dl.nazov}“ nemá voľnú plochu${kody !== null ? ' v zadaných miestnostiach' : ''} – v konfigurátore, z ktorého sa m² berú, tam práca nie je, alebo plochy už majú iný výrobok. Povedz to rozpočtárovi.`)
  }
  if (existujuci) {
    const konfig = zmenVyskyt(c, dl.id, existujuci.id, (v) => ({ ...v, vlastne: null, plochy: [...new Set([...(v.plochy ?? []), ...nove])].sort() }))
    return { konfig, pridany: { dlazdica: dl.id, vyskyt: existujuci.id, nazov: dl.nazov, krok, novy: false }, ponechane: null, vynechane }
  }
  const r = pridajKartu(k, c, dl.id, volba)
  if (r.vyskyt === null) throw new ChybaPrace(`„${dl.nazov}“ sa nepodarilo pridať.`)
  const id = r.vyskyt
  let konfig = zmenVyskyt(r.konfig, dl.id, id, (v) => ({ ...v, vlastne: null, plochy: [...nove].sort() }))
  const zadane = new Set<string>(Object.keys(volby))
  for (const [pid, h] of Object.entries(volby)) if (pid !== par.id) konfig = zvolParameter(konfig, dl.id, id, pid, h)
  overViditelnost(konfig, dl, id, zadane)
  return { konfig, pridany: { dlazdica: dl.id, vyskyt: id, nazov: dl.nazov, krok, novy: true }, ponechane: nechaneVolby(konfig, dl, id, zadane), vynechane }
}

/** Cieľový počet kusov v mriežke z príkazu AI: celé 0 – 9 999 (0 = v miestnosti nič). */
function pocetVMriezke(x: Cislo, dl: Dlazdica): number {
  const t = String(x).replace(',', '.').trim()
  if (!/^\d+(\.0+)?$/.test(t) || d(t).gt(NAJVIAC_KUSOV)) throw new ChybaPrace(`Kusy „${dl.nazov}“ musia byť celé číslo 0 – ${NAJVIAC_KUSOV} (cieľový počet v každej miestnosti).`)
  return d(t).toNumber()
}

/**
 * Vec v mriežke z príkazu AI (kolo k15, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1): kusy sú **cieľový počet**
 * v každej zadanej miestnosti (`nastavKusyVMiestnosti` – „v kuchyni 8 zásuviek“ pri 7 dá 8, nie 15; 0 = v miestnosti
 * nič); `["zvycajne"]` = zvyčajný počet v miestnostiach, kde vec ešte nemá kus (ručné počty ostanú). Vec v mriežke bez
 * predvoleného miesta potrebuje miestnosti – nič sa nehádá. Cieľom je prvý výskyt so zhodnými voľbami (aj prázdny
 * stĺpec); s inými voľbami nový stĺpec (opakovanie), bez opakovania chyba. Nič sa nezmení = veta do `vynechane`.
 */
function nastavVecVMriezke(
  k: KontextAkcie,
  c: KonfigModulu,
  dl: Dlazdica,
  vstup: VstupPrace,
  krok: string,
): { konfig: KonfigModulu; pridany: PridanyVyskyt | null; ponechane: string | null; vynechane: string | null } {
  if (vstup.rozmer !== undefined) throw new ChybaPrace(`„${dl.nazov}“ nemá rozmer – ráta sa na kusy po miestnostiach (miestnosti a kusy v každej).`)
  if (vstup.mnozstvo !== undefined) throw new ChybaPrace(`„${dl.nazov}“ sa ráta na kusy po miestnostiach – namiesto množstva zadaj miestnosti a kusy (cieľový počet v každej).`)
  const z = dl.mnozstvo as Extract<Dlazdica['mnozstvo'], { druh: 'kusyVMiestnostiach' }>
  const volby: Record<Id, HodnotaParametra> = {}
  for (const [pid, x] of Object.entries(vstup.volby ?? {})) {
    const p = najdiParameter(dl, pid)
    volby[p.id] = hodnotaZPrikazu(c, dl, p, x)
  }
  const zapnuta = jeZapnuta(c, dl.id)
  // cieľové počty po miestnostiach (v poradí miestností zákazky)
  let ciele: [string, number][]
  const m = vstup.miestnosti
  if (m === 'zvycajne') {
    if (!dl.zvycajne) throw new ChybaPrace(`„${dl.nazov}“ nemá zvyčajné počty – zadaj miestnosti (kódy) a kusy.`)
    if (vstup.kusy !== undefined) throw new ChybaPrace(`Pri ["zvycajne"] sa kusy „${dl.nazov}“ nezadávajú – počty dajú zvyčajné počty miestností.`)
    const obsadene = zapnuta ? obsadeneKusmi(c, dl.id) : new Set<string>()
    ciele = Object.entries(rozdelenieZvycajne(dl, k.miestnosti)).flatMap(([kod, n]) => (obsadene.has(kod) ? [] : [[kod, Number(n)] as [string, number]]))
    if (ciele.length === 0) return { konfig: c, pridany: null, ponechane: null, vynechane: `„${dl.nazov}“: miestnosti, kde zvyčajne býva, už kusy majú – zvyčajné počty nič nepridajú.` }
  } else if (m === undefined || m === 'predvolene' || m === 'navrh') {
    const n = vstup.kusy === undefined ? 1 : pocetVMriezke(vstup.kusy, dl)
    if (m === 'navrh') {
      if (!dl.navrhMnozstva) throw new ChybaPrace(`„${dl.nazov}“ nemá návrh miestností – zadaj miestnosti (kódy) a kusy = cieľový počet v každej.`)
      ciele = Object.entries(rozdelenieNavrhu(dl.navrhMnozstva, k.miestnosti)).map(([kod, x]) => [kod, Number(x) * n])
    } else {
      const miesto = miestoKusu(z.predvolene, k.miestnosti)
      if (miesto === null) throw new ChybaPrace(`„${dl.nazov}“ je v mriežke miestností a nemá predvolené miesto – zadaj miestnosti (kódy) a kusy = cieľový počet v každej, alebo ["zvycajne"].`)
      ciele = [[miesto, n]]
    }
  } else {
    if (vstup.kusy === undefined) throw new ChybaPrace(`Pri „${dl.nazov}“ v mriežke zadaj kusy – cieľový počet v každej zadanej miestnosti (0 = žiadne).`)
    const n = pocetVMriezke(vstup.kusy, dl)
    ciele = (kodyMiestnosti(k, m, dl) ?? []).map((kod) => [kod, n])
  }
  // cieľový výskyt: prvý so zhodnými voľbami (aj prázdny stĺpec); inak nový stĺpec (opakovanie), bez opakovania chyba
  const stav = c.dlazdice[dl.id]
  const hodnota = (v: Vyskyt, pid: Id) => {
    const p = dl.parametre.find((x) => x.id === pid)
    return Object.hasOwn(v.parametre, pid) ? v.parametre[pid] : p ? predvolenaHodnota(p) : undefined
  }
  const zhodny = zapnuta && stav ? stav.vyskyty.find((v) => Object.entries(volby).every(([pid, h]) => hodnota(v, pid) === h)) : undefined
  if (zapnuta && !zhodny && dl.opakovanie === null) throw new ChybaPrace(vetaKusov(k, c, dl, 'inaVolba'))
  let novy = c
  let vyskyt: string | null = zhodny?.id ?? null
  if (zapnuta && !zhodny) {
    const p = pridajVyskyt(k, novy, dl.id)
    novy = p.konfig
    vyskyt = p.vyskyt
  }
  const zmeny: ZmenaPoctu[] = []
  for (const [kod, n] of ciele) {
    const v = vyskyt === null ? undefined : novy.dlazdice[dl.id]?.vyskyty.find((x) => x.id === vyskyt)
    const pred = v ? Number(new Map(kusyVyskytu(v, k.miestnosti).podla).get(kod) ?? '0') : 0
    if (pred === n) continue
    const r = nastavKusyVMiestnosti(k, novy, dl.id, vyskyt, kod, n)
    if (r.konfig === novy) continue
    novy = r.konfig
    vyskyt = r.vyskyt ?? vyskyt
    zmeny.push({ kod, pred: String(pred), po: String(n) })
  }
  if (zmeny.length === 0 || vyskyt === null) {
    return { konfig: c, pridany: null, ponechane: null, vynechane: `„${dl.nazov}“: v zadaných miestnostiach už je presne toľko kusov – nič sa nemení.` }
  }
  const id = vyskyt
  const novyVyskyt = !zhodny
  // voľby nového stĺpca (existujúci výskyt sa zhoduje – voľby netreba meniť)
  if (novyVyskyt) for (const [pid, h] of Object.entries(volby)) novy = zvolParameter(novy, dl.id, id, pid, h)
  overViditelnost(novy, dl, id, new Set(Object.keys(volby)))
  const v = novy.dlazdice[dl.id]?.vyskyty.find((x) => x.id === id) as Vyskyt
  for (const [sid, zap] of Object.entries(vstup.sucasti ?? {})) {
    const s = najdiSucast(dl, sid)
    if (!novyVyskyt) {
      if ((v.sucasti[s.id]?.zapnuta ?? s.zapnuta) !== zap) throw new ChybaPrace(`„${dl.nazov}“ už v zákazke je s rovnakými voľbami – mení sa iba počet; ${zap ? 'zapnutie' : 'vypnutie'} riadku „${s.nazov}“ treba spraviť v konfigurátore.`)
      continue
    }
    for (const x of zap && s.cip !== undefined ? dl.sucasti.filter((y) => y.cip === s.cip) : [s]) novy = prepniSucast(novy, dl.id, id, x.id, zap)
  }
  return {
    konfig: novy,
    pridany: { dlazdica: dl.id, vyskyt: id, nazov: dl.nazov, krok, ciel: zmeny, novy: novyVyskyt },
    ponechane: novyVyskyt ? nechaneVolby(novy, dl, id, new Set(Object.keys(volby))) : null,
    vynechane: null,
  }
}

/** Prečo sa kusy veci nepridali – veta pre model. */
function vetaKusov(k: KontextAkcie, c: KonfigModulu, dl: Dlazdica, dovod: DovodKusov): string {
  switch (dovod) {
    case 'zlyPocet':
      return `Kusy „${dl.nazov}“ musia byť celé číslo 1 – ${NAJVIAC_KUSOV} (počet v každej miestnosti).`
    case 'bezNavrhu':
      return dl.navrhMnozstva
        ? `Pri „${dl.nazov}“ návrh „${dl.navrhMnozstva.text}“ v tejto zákazke nemá žiadnu miestnosť – zadaj miestnosti (kódy alebo názvy).`
        : `„${dl.nazov}“ nemá návrh miestností – zadaj miestnosti (kódy alebo názvy).`
    case 'inaVolba': {
      const v = c.dlazdice[dl.id]?.vyskyty[0]
      const teraz = v ? ` (${popisVyskytu(k.definicia, c, dl.id, v, k.miestnosti)})` : ''
      return `„${dl.nazov}“ už v zákazke je s inou voľbou${teraz} a ďalší výskyt mať nemôže – kusy s inou voľbou agent nepridá; zmenu treba spraviť v konfigurátore.`
    }
    default:
      return `„${dl.nazov}“ sa nepodarilo pridať.`
  }
}

function cisloZPrikazu(x: Cislo, co: string): Cislo {
  const t = String(x).replace(',', '.').trim()
  if (!/^\d+(\.\d+)?$/.test(t) || !d(t).gt(0) || d(t).gt(NAJVIAC_CISLA)) throw new ChybaPrace(`${co} musí byť kladné číslo (najviac ${NAJVIAC_CISLA}).`)
  return naPresnost(t, 'mnozstvo')
}

/** Názov práce, ktorá v skupine miestností (podlaha) miestnosť už má. */
function inaPracaVMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, skupina: Id, kod: string, okrem: string): string | null {
  for (const x of dlazdiceModulu(definicia, konfig)) {
    const s = konfig.dlazdice[x.dlazdica.id]
    if (x.dlazdica.skupinaMiestnosti !== skupina || !s?.zapnuta) continue
    if (s.vyskyty.some((v) => v.id !== okrem && v.vlastne === null && v.miestnosti.includes(kod))) return x.dlazdica.nazov
  }
  return null
}

/** Podmienka viditeľnosti parametra slovami pre model („Farba = Farebná“). */
export function podmienkaSlovami(konfig: KonfigModulu, dl: Dlazdica, p: Pick<Parameter, 'podmienka'>): string {
  const nazovParametra = (id: Id) => dl.parametre.find((x) => x.id === id)?.nazov ?? id
  const volby = (id: Id) => {
    const q = dl.parametre.find((x) => x.id === id)
    return q && jeParameterSVolbami(q) ? volbyParametra(konfig, dl.id, q) : []
  }
  const text = (c: NonNullable<Parameter['podmienka']>): string => {
    if ('nie' in c) return `nie (${text(c.nie)})`
    if ('vsetky' in c) return c.vsetky.map(text).join(' a ')
    if ('niektora' in c) return c.niektora.map(text).join(' alebo ')
    if ('zapnuty' in c) return `${nazovParametra(c.parameter)} ${c.zapnuty ? 'zapnuté' : 'vypnuté'}`
    if ('je' in c) return `${nazovParametra(c.parameter)} = ${c.je.map((id) => volby(c.parameter).find((o) => o.id === id)?.nazov ?? id).join(' alebo ')}`
    return `${nazovParametra(c.parameter)} = ${volby(c.parameter)
      .filter((o) => o.znacky.includes(c.znacka))
      .map((o) => o.nazov)
      .join(' alebo ') || c.znacka}`
  }
  return p.podmienka ? text(p.podmienka) : ''
}

// ---------------------------------------------------------------------------------------------------------------
// Práce slovami (karta návrhu, vety)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Výskyt slovami: „Maľba – Obývačka, Spálňa · biela“, „Dlažba – Kúpeľňa · 30 × 30, na väzbu“, „Interiérové dvere ·
 * 4 ks“. Voľby = nie neutrálne voľby viditeľných parametrov, zapnuté prepínače, vyplnené texty (ako krátky popis
 * výskytu v konfigurátore); miestnosti v poradí zákazky („celý byt“ pri všetkých). Vec (kusy po miestnostiach):
 * „Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový“ (kusy z enginu `kusyVyskytu`, „Inde“ podľa
 * definície); `navyse` = kusy, ktoré pribudli do existujúceho výskytu („WC závesné – Kúpeľňa · +1 ks“). `podrobne`
 * (vec v mriežke, kolo k15) = každá miestnosť s počtom („Obývačka 6×, Kuchyňa 7×, Inde 1×“) – bez skrátenia
 * „a 2 ďalšie“ a „celý byt“.
 */
export function popisVyskytu(
  definicia: DefiniciaKonfiguratora,
  konfig: KonfigModulu,
  dlazdica: Id,
  v: Vyskyt,
  miestnosti: readonly Miestnost[],
  { navyse = false, podrobne = false }: { navyse?: boolean; podrobne?: boolean } = {},
): string {
  const n = dlazdicaKonfigu(definicia, konfig, dlazdica)
  if (!n) return dlazdica
  const dl = n.dlazdica
  const volby = volbySlovami(konfig, dl, v)
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  let kde = ''
  const z = dl.mnozstvo
  if (z.druh === 'kusyVMiestnostiach') {
    const k = kusyVyskytu(v, zoradene)
    const pocty = new Map(k.podla)
    const sKusmi = zoradene.filter((m) => pocty.has(m.kod))
    const inde = definicia.texty.inde ?? 'Inde'
    const miesta = podrobne
      ? [...sKusmi.map((m) => `${m.nazov} ${fcislo(pocty.get(m.kod) as string, 0, 0)}×`), ...(d(k.inde).gt(0) ? [`${inde} ${fcislo(k.inde, 0, 0)}×`] : [])].join(', ')
      : kdeVyskytu({ nazvy: sKusmi.map((m) => m.nazov), pocty: sKusmi.map((m) => Number(pocty.get(m.kod))), inde: Number(k.inde), pocetVsetkych: zoradene.length, vlastne: false }, definicia.texty)
    const kusy = `${navyse ? '+' : ''}${fcislo(k.spolu, 0, 0)}${NB}ks`
    return `${dl.nazov} – ${[miesta, kusy, volby.join(', ')].filter(Boolean).join(' · ')}`
  }
  if (z.druh === 'miestnosti' || z.druh === 'odvodene') {
    if (v.vlastne !== null) kde = `${definicia.texty.vlastneMnozstvo} ${fcislo(v.vlastne, 0, 2)}${NB}${dl.mj}`
    else if (z.druh === 'miestnosti') {
      const nazvy = zoradene.filter((m) => v.miestnosti.includes(m.kod)).map((m) => m.nazov)
      kde = textMiestnosti(nazvy, zoradene.length, definicia.texty) || definicia.texty.bezMiestnosti
    }
  } else if (z.druh === 'kusy') kde = `${fcislo(v.kusy ?? z.predvolene, 0, 0)}${NB}ks`
  else if (z.druh === 'rucne') kde = `${fcislo(v.vlastne ?? z.predvolene, 0, 2)}${NB}${dl.mj}`
  else if (z.druh === 'rozmer' && v.rozmer) kde = textRozmeru(v.rozmer)
  const casti = [kde, volby.join(', ')].filter(Boolean)
  const sKde = kde && (z.druh === 'miestnosti' || z.druh === 'odvodene')
  return sKde ? `${dl.nazov} – ${casti.join(' · ')}` : casti.length > 0 ? `${dl.nazov} · ${casti.join(' · ')}` : dl.nazov
}

/**
 * Množstvo dlaždice, ktorá sa neráta po miestnostiach, slovami (kolo k22 C4 – „pridal som 1 ks“): kusy alebo ručné
 * množstvo s MJ dlaždice, rozmer „3,00 × 2,60 m“ – prvý výskyt zapnutej dlaždice. Iný zdroj, vypnutá = null.
 */
export function mnozstvoBezMiestnosti(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id): string | null {
  const dl = dlazdicaKonfigu(definicia, konfig, dlazdica)?.dlazdica
  const v = jeZapnuta(konfig, dlazdica) ? konfig.dlazdice[dlazdica]?.vyskyty[0] : undefined
  if (!dl || !v) return null
  const z = dl.mnozstvo
  if (z.druh === 'kusy') return `${fcislo(v.kusy ?? z.predvolene, 0, 0)}${NB}${dl.mj}`
  if (z.druh === 'rucne') return `${fcislo(v.vlastne ?? z.predvolene, 0, 2)}${NB}${dl.mj}`
  return z.druh === 'rozmer' && v.rozmer ? textRozmeru(v.rozmer) : null
}

/**
 * Voľba alebo názov parametra uprostred vety (kolo k22 C3): prvé písmeno malé iba vtedy, keď je prvé slovo bežné slovo
 * („Stojanková páková“ → „stojanková páková“, „S vyťahovacou sprškou“ → „s vyťahovacou sprškou“, „Do sadrokartónu
 * (Aktive Standard)“ → „do sadrokartónu (Aktive Standard)“, „Vstavaná – Electrolux EW7W368SI“ → „vstavaná – …“).
 * Skratka („LED pás“, „WC“) a značka s modelom alebo menom („Electrolux EW7W368SI“, „Aktive Standard“, „Laminát HOME
 * Classic“ – druhé slovo veľkým písmenom alebo kód) ostávajú, ako ich má cenník; ostatné písmená sa nemenia nikdy.
 */
export function malymVolba(t: string): string {
  const [prve = '', druhe = ''] = t.trim().split(/\s+/)
  if (!/^\p{Lu}\p{Ll}*\p{P}?$/u.test(prve)) return t
  if (/^\p{Lu}/u.test(druhe) || (/\d/.test(druhe) && /\p{Lu}/u.test(druhe))) return t
  return `${t.charAt(0).toLocaleLowerCase('sk')}${t.slice(1)}`
}

/**
 * Voľby výskytu slovami (popis výskytu, karta návrhu): nie neutrálne voľby viditeľných parametrov, zapnuté prepínače,
 * vyplnené texty, čísla s jednotkou. Voľba s malým prvým písmenom iba ako bežné slovo (`malymVolba`, kolo k22 C3).
 */
function volbySlovami(konfig: KonfigModulu, dl: Dlazdica, v: Vyskyt): string[] {
  const h = hodnotyVyskytu(konfig, dl, v)
  const volby: string[] = []
  for (const p of dl.parametre) {
    if (!jeViditelny(p, h)) continue
    const z = h[p.id]
    if (z?.typ === 'volba' && z.volba && !z.volba.neutralna) volby.push(malymVolba(z.volba.kratko ?? z.volba.nazov))
    else if (z?.typ === 'prepinac' && z.hodnota && p.typ === 'prepinac') volby.push(p.kratko)
    else if (z?.typ === 'text' && z.hodnota.trim()) volby.push(z.hodnota.trim())
    else if (z?.typ === 'cislo' && p.typ === 'cislo') volby.push(`${malymVolba(p.nazov)} ${fcislo(z.hodnota, 0, 2)}${NB}${p.jednotka}`)
  }
  // vypnutý hlavný riadok (05 – „neráta sa, podlahu kupuje klient“); 01 – 04 ho nemajú
  if (v.hlavnyVypnuty === true) volby.push('neráta sa')
  return volby
}

/**
 * Zmena stĺpca mriežky medzi dvoma stavmi výskytu (karta návrhu AI s cieľovým počtom, kolo k15): „Zásuvky – Kuchyňa
 * 7 → 8, Spálňa 0 → 4 · sadrokartón“ – iba miestnosti (a „Inde“), kde sa počet zmenil, v poradí miestností; bez zmeny
 * null.
 */
export function zmenaStlpca(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id, pred: Vyskyt, po: Vyskyt, miestnosti: readonly Miestnost[]): string | null {
  const n = dlazdicaKonfigu(definicia, konfig, dlazdica)
  if (!n) return null
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  const a = kusyVyskytu(pred, zoradene)
  const b = kusyVyskytu(po, zoradene)
  const pa = new Map(a.podla)
  const pb = new Map(b.podla)
  const sipka = (x: Cislo, y: Cislo) => `${fcislo(x, 0, 0)}${NB}→${NB}${fcislo(y, 0, 0)}`
  const zmeny: string[] = []
  for (const m of zoradene) {
    const x = pa.get(m.kod) ?? '0'
    const y = pb.get(m.kod) ?? '0'
    if (!d(x).eq(y)) zmeny.push(`${m.nazov} ${sipka(x, y)}`)
  }
  if (!d(a.inde).eq(b.inde)) zmeny.push(`${definicia.texty.inde ?? 'Inde'} ${sipka(a.inde, b.inde)}`)
  if (zmeny.length === 0) return null
  return `${n.dlazdica.nazov} – ${[zmeny.join(', '), volbySlovami(konfig, n.dlazdica, po).join(', ')].filter(Boolean).join(' · ')}`
}

/** Práce a miestnosti, ktoré návrh pridáva, slovami (karta návrhu v paneli Agent). */
export type PraceNavrhu = { miestnosti: string[]; prace: string[] }

/**
 * Čo návrh (dávka operácií) pridáva v dynamických konfigurátoroch: nové miestnosti („Kúpeľňa 2 (2 × 2,5 m)“) a nové
 * výskyty („Maľba – Obývačka, Spálňa · biela“) – výskyty, ktoré v module pred návrhom neboli. Názvy miestností sú zo
 * stavu po návrhu (aj miestnosti, ktoré návrh pridáva). Dávka, ktorá sa nedá použiť, nedá nič.
 */
export function praceNavrhu(r: Rozpocet, definicie: Definicie, operacie: readonly Operacia[]): PraceNavrhu {
  const out: PraceNavrhu = { miestnosti: [], prace: [] }
  if (!operacie.some((o) => o.typ === 'konfig.nastav' || o.typ === 'miestnost.pridaj')) return out
  const a = aplikujDavku(r, [...operacie])
  if (!a.ok) return out
  for (const o of operacie) {
    if (o.typ !== 'miestnost.pridaj') continue
    const m = o.miestnost
    out.miestnosti.push(m.dlzka !== null && m.sirka !== null ? `${m.nazov} (${fcislo(m.dlzka, 0, 3)}${NB}×${NB}${fcislo(m.sirka, 0, 3)}${NB}m)` : m.nazov)
  }
  for (const o of operacie) {
    if (o.typ !== 'konfig.nastav' || o.konfig === null) continue
    const definicia = definicie[o.konfig.definiciaId]
    if (!definicia) continue
    const stary = r.moduly.find((m) => m.kod === o.modul)?.konfig ?? null
    const doteraz = new Set(Object.values(stary?.dlazdice ?? {}).flatMap((s) => s.vyskyty.map((v) => v.id)))
    for (const x of dlazdiceModulu(definicia, o.konfig)) {
      const s = o.konfig.dlazdice[x.dlazdica.id]
      if (!s?.zapnuta) continue
      // vec v mriežke (kolo k15): prázdny stĺpec sa nespomína, nový s počtom v každej miestnosti, zmenený „Kuchyňa 7 → 8“
      const mriezka = x.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach' && jeVecVMriezke(definicia, x.dlazdica.id)
      for (const v of s.vyskyty) {
        const pred = stary?.dlazdice[x.dlazdica.id]?.vyskyty.find((y) => y.id === v.id)
        if (mriezka) {
          const z = pred && stary?.dlazdice[x.dlazdica.id]?.zapnuta ? zmenaStlpca(definicia, o.konfig, x.dlazdica.id, pred, v, a.rozpocet.miestnosti) : d(sucetKusov(v)).gt(0) ? popisVyskytu(definicia, o.konfig, x.dlazdica.id, v, a.rozpocet.miestnosti, { podrobne: true }) : null
          if (z) out.prace.push(z)
          continue
        }
        if (!doteraz.has(v.id)) out.prace.push(popisVyskytu(definicia, o.konfig, x.dlazdica.id, v, a.rozpocet.miestnosti))
        else if (x.dlazdica.kartyVolieb) {
          // karta (05, kolo k16): existujúca podlaha dostala miestnosti – iba tie, ktoré pribudli („… · navyše“)
          const pred = stary?.dlazdice[x.dlazdica.id]?.vyskyty.find((y) => y.id === v.id)
          const nove = v.miestnosti.filter((kod) => !pred?.miestnosti.includes(kod))
          if (pred && nove.length > 0) out.prace.push(`${popisVyskytu(definicia, o.konfig, x.dlazdica.id, { ...v, miestnosti: nove }, a.rozpocet.miestnosti)} · navyše`)
        } else {
          // vec: kusy, ktoré pribudli do existujúceho výskytu („WC závesné – Kúpeľňa · +1 ks“)
          const pred = stary?.dlazdice[x.dlazdica.id]?.vyskyty.find((y) => y.id === v.id)
          const navyse = pred && x.dlazdica.mnozstvo.druh === 'kusyVMiestnostiach' ? pribudnuteKusy(pred, v, a.rozpocet.miestnosti) : null
          if (navyse) out.prace.push(popisVyskytu(definicia, o.konfig, x.dlazdica.id, { ...v, rozmiestnenie: navyse }, a.rozpocet.miestnosti, { navyse: true }))
        }
      }
    }
  }
  return out
}

/** Kusy, ktoré pribudli medzi dvoma stavmi výskytu veci (po miestnostiach zákazky a „Inde“); nič = null. */
function pribudnuteKusy(pred: Vyskyt, po: Vyskyt, miestnosti: readonly Miestnost[]): Rozmiestnenie | null {
  const a = kusyVyskytu(pred, miestnosti)
  const b = kusyVyskytu(po, miestnosti)
  const predtym = new Map(a.podla)
  const out: Rozmiestnenie = { miestnosti: {}, inde: '0' }
  for (const [kod, n] of b.podla) {
    const x = d(n).minus(predtym.get(kod) ?? '0')
    if (x.gt(0)) out.miestnosti[kod] = x.toString()
  }
  const inde = d(b.inde).minus(a.inde)
  if (inde.gt(0)) out.inde = inde.toString()
  return Object.keys(out.miestnosti).length > 0 || inde.gt(0) ? out : null
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „pridaj <práca>“
// ---------------------------------------------------------------------------------------------------------------

/**
 * Dlaždica pre pravidlo príkazu: id, názov (ako ju vidí používateľ), či je zapnutá a či sa ponúka. Kolo k14: `vec` =
 * dlaždica definície so zdrojom kusy po miestnostiach (počet a „do <miestnosť>“, návrh = text čipu návrhu,
 * `kusyNavrhu` = koľko kusov dá návrh v miestnostiach zákazky – príklad „pridaj 4 radiátory“), `kusy` = kusová dlaždica
 * (počet nastaví kusy). Kolo k15: `vec.bezMiesta` = vec bez predvoleného miesta (zásuvky – „pridaj 4 zásuvky“ bez
 * miestnosti sa opýta, kam), `vec.tvary` = „zásuvka / zásuvky / zásuviek“ (príkaz ich pozná ako názov, príklad
 * „pridaj 2 zásuvky …“), `vec.zvycajne` = vec mriežky so zvyčajnými počtami (`vyplni` = koľko kusov by „vyplň zvyčajné
 * počty“ pridalo do prázdnych miestností).
 */
export type DlazdicaPrikazu = {
  id: Id
  nazov: string
  krok: string
  zapnuta: boolean
  /**
   * kolo k17 (U18, U27): `slova` = ďalšie tvary koncovky návrhu (`NavrhMnozstva.slova` – „podla okien“), `cisla` =
   * číselné parametre veci („pridaj kuchynskú linku 3,6 m“ → dĺžka), `volby` = voľby parametrov, ktoré sa dajú
   * povedať v príkaze (`ParameterCeny.vPrikaze` – „pridaj klimatizáciu 3,5 kW“); každé pole iba keď ho vec má
   */
  vec?: {
    navrh: string | null
    kusyNavrhu?: number
    bezMiesta?: true
    tvary?: readonly [string, string, string]
    zvycajne?: { vyplni: number }
    slova?: readonly string[]
    cisla?: readonly CisloPrikazu[]
    volby?: readonly VolbaVPrikaze[]
    /** karta veci (kolo k17, U10 – svietidlá): parameter kariet; karta z príkazu = kusy s touto voľbou */
    parameterKariet?: Id
  }
  kusy?: true
  /**
   * kolo k17 (J-N6-6): MJ dlaždice na kusy alebo s ručným množstvom, keď nie je „ks“ („3 hodiny“, „150 km“ za názvom
   * nastaví počet) a `rucne` = množstvo sa zadáva priamo (doprava)
   */
  mj?: string
  rucne?: true
  /**
   * kolo k22 (C4): množstvo sa zadáva priamo alebo rozmerom (zdroj `rucne`, `rozmer`) – dlaždica sa po miestnostiach
   * neráta („pridaj priečky do kuchyne“ pridá bez miestnosti a povie to); kusovú dlaždicu hovorí `kusy`
   */
  bezMiest?: true
  /** kolo k17 (U18): ďalšie mená dlaždice pre príkaz (`Dlazdica.frazy` – synonymá aj frázy, normalizované) */
  frazy?: readonly string[]
  /**
   * kolo k17 (U4): prepojenie veci bez kariet s frázami agenta („predmety podľa zdravotechniky“) – fráza = pás
   * prepojenia za krok (`krok` = id kroku dlaždice)
   */
  prepojenie?: { frazy: readonly string[]; krok: Id }
  /**
   * kolo k17: karty z plôch práce (09) alebo karty veci (10) s prepojením – fráza prepojenia v `karty.frazy` = pás
   * prepojenia za tento krok („dlažba a obklad podľa stavby“); karty z miestností (05) ho nemajú (pás dlaždice ako v k16)
   */
  krokPrepojenia?: Id
  /**
   * kolo k17 (U1): karty z plôch práce iného konfigurátora (09) – karta bez miestnosti v príkaze dostane voľné plochy
   * (nepýta sa), koncovka „do kúpeľne“ = plochy, ktoré majú tú miestnosť
   */
  plochy?: true
  /**
   * dlaždica s kartami volieb (05, kolo k16): karty (voľby parametra kariet vrátane vlastných, s miestnosťami výskytu
   * tej karty), predvolená karta („pridaj podlahu“), návrhy „Naraz:“ (koncovka „do izieb“, „v celom byte okrem …“)
   * a frázy prepojenia („podlaha ako pokládka“) – normalizované
   */
  karty?: { volby: readonly KartaPrikazu[]; predvolena: Id | null; navrhy: readonly NavrhPrikazu[]; frazy: readonly string[] }
  /** dlaždica je hlavnou dlaždicou odporúčania kroku s frázami agenta („pridaj podložku a lišty“, kolo k16) */
  odporucanie?: { krok: Id; frazy: readonly string[] }
}

/**
 * Karta pre pravidlo príkazu: voľba, ako ju vidí rozpočtár, krátky názov („laminát“) a miestnosti jej výskytu. Karta
 * z plôch práce iného konfigurátora (09) so stavom zdroja má aj `volne` = miestnosti, kde jej zdroj dáva voľnú plochu –
 * príklad pod poľom agenta berie iba také (kolo k21 C2); bez stavu zdroja chýba.
 */
export type KartaPrikazu = { id: Id; nazov: string; kratko: string | null; kody: readonly string[]; volne?: readonly string[] }

/** Stav zdroja plôch pre karty z plôch práce (`KontextAkcie` – zdroje, iné konfigurátory, konštanty výpočtu). */
export type ZdrojKarietPrikazu = Pick<KontextAkcie, 'zdroje' | 'ine' | 'vypocet'>

/** Návrh „Naraz:“ pre pravidlo príkazu: id, text čipu a tvary pre agenta (`slova`). */
export type NavrhPrikazu = { id: Id; text: string; slova: readonly string[] }

/** Číselný parameter veci pre príkaz (kolo k17, N5 A-1): id, názov a jednotka („dlzka“, „Dĺžka“, „m“). */
export type CisloPrikazu = { id: Id; nazov: string; jednotka: string }

/** Voľba parametra veci, ktorú príkaz smie povedať (kolo k17, `ParameterCeny.vPrikaze`): parameter, voľba, názvy. */
export type VolbaVPrikaze = { parameter: Id; id: Id; nazov: string; kratko: string | null }

/** Karty dlaždice pre pravidlo príkazu (`dlazdicePrikazu`); dlaždica bez kariet = undefined. */
function kartyPrikazu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dl: Dlazdica, miestnosti: readonly Miestnost[] | null, zdroj?: ZdrojKarietPrikazu): DlazdicaPrikazu['karty'] {
  const par = parameterKariet(dl)
  if (!dl.kartyVolieb || !par) return undefined
  const stav = konfig.dlazdice[dl.id]
  const vyskyty = stav?.zapnuta ? stav.vyskyty.filter((v) => v.vlastne === null) : []
  const volne = (volba: Id) => volneMiestnostiKarty(konfig, dl, volba, miestnosti, zdroj)
  const volby = volbyParametra(konfig, dl.id, par).map((o) => {
    const v = volne(o.id)
    return {
      id: o.id,
      nazov: o.nazov,
      kratko: o.kratko,
      kody: vyskyty.find((x) => volbaKarty(konfig, dl, x) === o.id)?.miestnosti ?? [],
      ...(v ? { volne: v } : {}),
    }
  })
  const navrhy = (dl.navrhyMiestnosti ?? []).map((n) => ({ id: n.id, text: n.text, slova: n.slova ?? [] }))
  const predvolena = (predvolenaHodnota(par) as Id | null) ?? null
  return { volby, predvolena, navrhy, frazy: dl.prepojenie?.frazy ?? [] }
}

/**
 * Miestnosti, kde má karta z plôch práce voľnú plochu zdroja (kolo k21 C2): plochy pre túto kartu (`plochyPreKartu` –
 * podľa prepojenia), ktoré ešte nemá iný výskyt dlaždice, a ich miestnosti v poradí zákazky – to isté, čo pravidlo
 * „pridaj <karta> do miestnosti …“ (`pridajPlochyPrace`) naozaj pridá. Iná dlaždica alebo bez stavu zdroja undefined.
 */
function volneMiestnostiKarty(konfig: KonfigModulu, dl: Dlazdica, volba: Id, miestnosti: readonly Miestnost[] | null, zdroj?: ZdrojKarietPrikazu): string[] | undefined {
  if (dl.mnozstvo.druh !== 'plochyPrace' || miestnosti === null || zdroj === undefined) return undefined
  const z = dl.mnozstvo
  const zdroje = zdrojPlochVolieb(z.modul, zdroj.zdroje, zdroj.ine)
  const stav = konfig.dlazdice[dl.id]
  const ina = new Set(stav?.zapnuta ? stav.vyskyty.filter((v) => volbaKarty(konfig, dl, v) !== volba).flatMap((v) => v.plochy ?? []) : [])
  const uz = new Set(stav?.zapnuta ? stav.vyskyty.filter((v) => volbaKarty(konfig, dl, v) === volba).flatMap((v) => v.plochy ?? []) : [])
  const plochy = plochyPreKartu(dl, volba, zdroje, miestnosti, zdroj.vypocet, new Set([...ina, ...uz]))
  const vyskytyZdroja = zdroje?.[z.modul]?.konfig?.dlazdice[z.dlazdica]?.vyskyty ?? []
  const kody = new Set(plochy.flatMap((p) => vyskytyZdroja.find((v) => v.id === p)?.miestnosti ?? []))
  return [...miestnosti].sort((a, b) => a.poradie - b.poradie).flatMap((m) => (kody.has(m.kod) ? [m.kod] : []))
}

/** Odporúčania kroku s frázami agenta podľa hlavnej dlaždice (`Odporucanie.frazy`, kolo k16). */
function odporucaniaSFrazami(definicia: DefiniciaKonfiguratora): Map<Id, { krok: Id; frazy: readonly string[] }> {
  const out = new Map<Id, { krok: Id; frazy: readonly string[] }>()
  for (const k of definicia.kroky) for (const o of k.odporucania) if ((o.frazy?.length ?? 0) > 0 && !out.has(o.dlazdica)) out.set(o.dlazdica, { krok: k.id, frazy: o.frazy as string[] })
  return out
}

/** Kusy návrhu veci v miestnostiach zákazky („Do každej miestnosti s oknom“ = počet miestností s oknom). */
function kusyNavrhu(dl: Pick<Dlazdica, 'navrhMnozstva'>, miestnosti: readonly Miestnost[]): number {
  return dl.navrhMnozstva === null ? 0 : Object.values(rozdelenieNavrhu(dl.navrhMnozstva, miestnosti)).reduce((s, n) => s + Number(n), 0)
}

/**
 * Dlaždice, ktoré pravidlo „pridaj / zapni <názov>“ pozná: ponúkané dlaždice definície (skrytá iba zapnutá – aby
 * pravidlo povedalo, že už je) a vlastné práce zákazky, v poradí konfigurátora.
 *
 * Skupina materiálu (02, zdroj `zPrace`) iba vtedy, keď jej práca v zákazke je (`pracaExistuje` nad `prace` –
 * `praceZdrojov` so stavom zdrojov zákazky); bez `prace` žiadna – pravidlo by inak zaplo stíšenú skupinu. Dlaždice bez
 * väzby na práce (Ostatný materiál) a 01 sa nemenia. S `miestnosti` (zákazka) dostane vec s návrhom aj `kusyNavrhu`.
 */
export function dlazdicePrikazu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, prace: PraceZdrojov | null = null, miestnosti: readonly Miestnost[] | null = null, zdroj?: ZdrojKarietPrikazu): DlazdicaPrikazu[] {
  const odporucania = odporucaniaSFrazami(definicia)
  return dlazdiceModulu(definicia, konfig)
    .filter((x) => x.dlazdica.skryta !== true || jeZapnuta(konfig, x.dlazdica.id))
    .filter((x) => x.dlazdica.mnozstvo.druh !== 'zPrace' || (prace !== null && pracaExistuje(x.dlazdica, prace)))
    .map((x) => {
      const dl = x.dlazdica
      const z = dl.mnozstvo
      const navrh = dl.navrhMnozstva?.text ?? null
      // vec mriežky so zvyčajnými počtami: koľko by „vyplň zvyčajné počty“ pridalo do prázdnych riadkov kroku (kolo k15)
      const zvycajne =
        dl.zvycajne && jeVecVMriezke(definicia, dl.id)
          ? { vyplni: miestnosti === null ? 0 : Object.values(rozdelenieZvycajne(dl, miestnosti, prazdneMiestnosti(definicia, konfig, x.krok.id, miestnosti))).reduce((s, n) => s + Number(n), 0) }
          : null
      // kolo k17: slová návrhu, číselné parametre a voľby v príkaze – iba pri veci, ktorá ich má (01 – 05 bez zmeny)
      const slova = dl.navrhMnozstva?.slova ?? []
      const cisla = dl.parametre.flatMap((p) => (p.typ === 'cislo' && jednotkaPrikazu(p.jednotka) !== null ? [{ id: p.id, nazov: p.nazov, jednotka: p.jednotka }] : []))
      const volby = volbyVPrikaze(konfig, dl)
      const vec = {
        navrh,
        ...(navrh !== null && miestnosti !== null ? { kusyNavrhu: kusyNavrhu(dl, miestnosti) } : {}),
        ...(z.druh === 'kusyVMiestnostiach' && z.predvolene.length === 0 ? { bezMiesta: true as const } : {}),
        ...(dl.tvary ? { tvary: dl.tvary } : {}),
        ...(zvycajne ? { zvycajne } : {}),
        ...(slova.length > 0 ? { slova } : {}),
        ...(cisla.length > 0 ? { cisla } : {}),
        ...(volby.length > 0 ? { volby } : {}),
        // karta veci (kolo k17, U10): parameter kariet – „pridaj plafoniéru“ = kusy s voľbou karty
        ...(dl.kartyVolieb && z.druh === 'kusyVMiestnostiach' ? { parameterKariet: dl.kartyVolieb.parameter } : {}),
      }
      // MJ dlaždice na kusy / s ručným množstvom (kolo k17 – „3 hodiny“, „150 km“): iba keď nie je „ks“ (01 – 05 bez zmeny)
      const mj = (z.druh === 'kusy' || z.druh === 'rucne') && !x.vlastna && jednotkaPrikazu(dl.mj) !== null && jednotkaPrikazu(dl.mj) !== 'ks' ? { mj: dl.mj, ...(z.druh === 'rucne' ? { rucne: true as const } : {}) } : {}
      const druh = z.druh === 'kusyVMiestnostiach' && !x.vlastna ? { vec } : z.druh === 'kusy' ? { kusy: true as const } : z.druh === 'rucne' || z.druh === 'rozmer' ? { bezMiest: true as const } : {}
      // karty volieb a odporúčanie s frázami (05, kolo k16) – iba pri dlaždici, ktorá ich má (01 – 04 bez zmeny)
      const karty = x.vlastna ? undefined : kartyPrikazu(definicia, konfig, dl, miestnosti, zdroj)
      const odporucanie = odporucania.get(dl.id)
      const frazy = !x.vlastna && (dl.frazy?.length ?? 0) > 0 ? { frazy: dl.frazy as string[] } : {}
      // prepojenie veci bez kariet s frázami (kolo k17): pás kroku; karty (05, 09, 10) nesú frázy v `karty`
      const prepojenie = !x.vlastna && !karty && dl.prepojenie && (dl.prepojenie.frazy?.length ?? 0) > 0 ? { prepojenie: { frazy: dl.prepojenie.frazy as string[], krok: x.krok.id } } : {}
      const krokPrepojenia = karty && dl.prepojenie && (z.druh === 'plochyPrace' || z.druh === 'kusyVMiestnostiach') ? { krokPrepojenia: x.krok.id } : {}
      const plochy = karty && z.druh === 'plochyPrace' ? { plochy: true as const } : {}
      return {
        id: dl.id,
        nazov: dl.nazov,
        krok: x.krok.nazov,
        zapnuta: jeZapnuta(konfig, dl.id),
        ...druh,
        ...mj,
        ...frazy,
        ...(karty ? { karty } : {}),
        ...prepojenie,
        ...krokPrepojenia,
        ...plochy,
        ...(odporucanie && !x.vlastna ? { odporucanie } : {}),
      }
    })
}

/** Voľby parametrov veci, ktoré sa dajú povedať v príkaze (`ParameterCeny.vPrikaze`, kolo k17), aj vlastné voľby zákazky. */
function volbyVPrikaze(konfig: KonfigModulu, dl: Dlazdica): VolbaVPrikaze[] {
  if (dl.mnozstvo.druh !== 'kusyVMiestnostiach') return []
  return dl.parametre.flatMap((p) => (p.typ === 'cena' && p.vPrikaze ? volbyParametra(konfig, dl.id, p).map((o) => ({ parameter: p.id, id: o.id, nazov: o.nazov, kratko: o.kratko })) : []))
}

/**
 * Jednotka z príkazu alebo MJ dlaždice → trieda jednotky (kolo k17): „hod“ (h, hod, hodina, hodiny, hodín), „km“,
 * „m“ (m, meter, metre, metrov, bm), „m2“ (m2, m²), „ks“ (ks, kus, kusy, kusov); iná = null. Bez diakritiky.
 */
export function jednotkaPrikazu(t: string): 'hod' | 'km' | 'm' | 'm2' | 'ks' | null {
  const s = norm(t.trim()).replace(/\.$/, '')
  if (/^(h|hod|hodina|hodiny|hodin|hodinu)$/.test(s)) return 'hod'
  if (s === 'km') return 'km'
  if (/^(m|bm|meter|metre|metrov|metra|metr)$/.test(s)) return 'm'
  if (/^(m2|m²|m\^2)$/.test(s)) return 'm2'
  if (/^(ks|kus|kusy|kusov)$/.test(s)) return 'ks'
  return null
}

/**
 * Pravidlo bez AI: zapne dlaždice ako klik (`zapniDlazdicu` – prvý výskyt s predvolenými miestnosťami a voľbami,
 * vypnutá si vráti svoje voľby). Zapnuté ostanú, ako sú.
 */
export function zapniDlazdice(k: KontextAkcie, konfig: KonfigModulu, ids: readonly Id[]): { konfig: KonfigModulu; zapnute: Id[]; vyskyty: string[] } {
  let c = konfig
  const zapnute: Id[] = []
  const vyskyty: string[] = []
  for (const id of ids) {
    if (jeZapnuta(c, id)) continue
    const z = zapniDlazdicu(k, c, id)
    if (!z.vyskyt || z.konfig === c) continue
    c = z.konfig
    zapnute.push(id)
    vyskyty.push(z.vyskyt)
  }
  return { konfig: c, zapnute, vyskyty }
}

/**
 * Predvolené voľby nových výskytov slovami („Typ – laminát“) – veta „Ponechané: …“ pod pridanou prácou; značky a kódy
 * výrobkov ostávajú („Model – vstavaná – Electrolux EW7W368SI“, `malymVolba` – kolo k22 C3).
 */
export function predvoleneVolbyVyskytu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id, vyskyt: string): string[] {
  const n = dlazdicaKonfigu(definicia, konfig, dlazdica)
  const v = konfig.dlazdice[dlazdica]?.vyskyty.find((x) => x.id === vyskyt)
  if (!n || !v) return []
  const h = hodnotyVyskytu(konfig, n.dlazdica, v)
  return n.dlazdica.parametre.flatMap((p) => {
    if (!jeParameterSVolbami(p) || !jeViditelny(p, h)) return []
    const z = h[p.id]
    return z?.typ === 'volba' && z.volba ? [`${p.nazov} – ${malymVolba(z.volba.nazov)}`] : []
  })
}


// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“ (kolo k14)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Časť príkazu s vecou alebo s počtom: dlaždica, počet z príkazu (null = nepovedal) a kde – kódy miestností zákazky,
 * `navrh` (text čipu návrhu veci), `vsetky`, `inde` (bez miestnosti – čip „Inde“ otázky kam, kolo k15), null =
 * nepovedal.
 */
export type KusyPrikazu = {
  id: Id
  pocet: number | null
  miestnosti: readonly string[] | 'navrh' | 'vsetky' | 'inde' | null
  /**
   * kolo k17: voľby výskytu z príkazu – karta veci („pridaj plafoniéru“ = voľba parametra kariet), voľba povedaná
   * v príkaze (`vPrikaze` – „3,5 kW“), číselný parameter („3,6 m“ → dĺžka); vynechané = ako doteraz
   */
  volby?: Readonly<Record<Id, HodnotaParametra>>
}

/**
 * Počet alebo množstvo s jednotkou MJ dlaždice z príkazu (kolo k17, J-N6-6 – „pridaj dohľad pri osádzaní okien
 * 3 hodiny“, „pridaj dopravu 150 km“): dlaždica na kusy dostane kusy, s ručným množstvom množstvo; vypnutá sa zapne
 * ako klik s tým číslom, zapnutá s jedným výskytom ho pripočíta (kolo k22 A3 – veta „4 → 6 hod.“; prepisuje iba
 * „nastav / zmeň … na N“).
 */
export type NastavPrikazu = { id: Id; hodnota: Cislo }

/** Vec, do ktorej pravidlo pridalo kusy: kam koľko (null = „Inde“), či je výskyt nový a koľko kusov má vec v zákazke
 * spolu (všetky jej výskyty). Kolo k17: karta veci – `nazov` = názov karty a `spolu` = kusy karty; `popis` = čísla
 * z príkazu („dĺžka 3,6 m“). */
export type VecPrikazu = { id: Id; nazov: string; krok: string; vyskyt: string; novy: boolean; pridane: { kod: string | null; kusy: Cislo }[]; spolu: Cislo; popis?: string }

/** Zmena čísla dlaždice z príkazu s jednotkou (kolo k17): pred → po v MJ dlaždice (pred null = dlaždica sa zapla). */
export type NastavenePrikazu = { id: Id; nazov: string; krok: string; vyskyt: string; pred: Cislo | null; po: Cislo; mj: string }

export type VysledokPrikazuPrac = {
  konfig: KonfigModulu
  /** dlaždice zapnuté ako klik (aj kusová dlaždica s počtom) a ich nové výskyty */
  zapnute: Id[]
  vyskyty: string[]
  /** kusové dlaždice s počtom z príkazu */
  kusy: { id: Id; kusy: Cislo }[]
  veci: VecPrikazu[]
  /** počet, ktorý sa do zadaných miestností nedá rozdeliť rovnako (3 kusy do 2 miestností) – nič sa nepridalo */
  nerozdelene: { id: Id; pocet: number; miestnosti: number }[]
  /** veci, ktoré sa nepridali (návrh bez miestnosti …) */
  chyby: { id: Id; dovod: DovodKusov }[]
  /** kolo k17: čísla s jednotkou MJ dlaždice („3 hodiny“), ktoré sa nastavili; vynechané = žiadne */
  nastavene?: NastavenePrikazu[]
  /** kolo k17: dlaždice s číslom, ktoré sa nedalo nastaviť (viac výskytov) – zmení ho rozpočtár v konfigurátore */
  nenastavene?: Id[]
  /** predvolené voľby nových výskytov („Batéria – stojanková“) */
  ponechane: string[]
  /** výskyt, ktorý obrazovka ukáže (krok, rozbalenie) – posledný pridaný */
  ukaz: { dlazdica: Id; vyskyt: string } | null
}

/**
 * Čo príkaz alebo voľba podľa plochy povedali o výskyte veci (kolo k17), slovami do vety: čísla z príkazu („dĺžka
 * 3,6 m“) a voľba podľa plochy, ktorú príkaz nepovedal („2,5 kW“ – pri každom výskyte svoja); nič = null.
 */
function popisVeciPrikazu(c: KonfigModulu, dl: Dlazdica, vyskyt: string, volby: Readonly<Record<Id, HodnotaParametra>>): string | null {
  const casti: string[] = []
  const v = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === vyskyt)
  const hodnoty = v ? hodnotyVyskytu(c, dl, v) : null
  for (const p of dl.parametre) {
    const h = volby[p.id]
    // číslo, ktoré sa pri voľbách výskytu neuplatní (výrobok z cenníka namiesto odhadu podľa dĺžky), veta nepovie
    if (p.typ === 'cislo' && typeof h === 'string' && hodnoty !== null && jeViditelny(p, hodnoty)) casti.push(`${malymVolba(p.nazov)} ${fcislo(h, 0, 2)}${NB}${p.jednotka}`)
  }
  const plocha = parameterPodlaPlochy(dl)
  if (plocha && v && !Object.hasOwn(volby, plocha.id)) {
    const z = hodnotyVyskytu(c, dl, v)[plocha.id]
    if (z?.typ === 'volba' && z.volba) casti.push(z.volba.kratko ?? z.volba.nazov)
  }
  return casti.length > 0 ? casti.join(', ') : null
}

/** Rozdelí počet z príkazu do `n` miestností: jedna miestnosť = celý počet, inak rovnako v každej (inak null). */
function vKazdej(pocet: number, n: number): number | null {
  if (n <= 1) return pocet
  return pocet % n === 0 ? pocet / n : null
}

/**
 * Pravidlo bez AI „pridaj <vec / práca>“ s počtom a miestnosťou (docs/KONFIGURATOR-ZDRAVOTECHNIKA.md §8) – jedna
 * zmena volieb (jedna dávka, jedno Vrátiť), iba pridáva:
 * - `zapnut` – dlaždice ako klik (`zapniDlazdice`);
 * - vec – kusy jadrom `pridajKusy` (aj keď je zapnutá – pridá kusy): miestnosti z príkazu (počet rovnako do každej),
 *   návrh, všetky; počet bez miestnosti = návrh, ak má návrh presne toľko kusov, inak predvolené miesto podľa značiek
 *   a okien; bez počtu jeden kus;
 * - kusová dlaždica s počtom – zapne ako klik a nastaví kusy (zapnutú pravidlo nemení – povie to rozpoznanie);
 * - `nastavit` – číslo s jednotkou MJ dlaždice („2 hodiny“): vypnutá sa zapne s ním, zapnutá s jedným výskytom ho
 *   pripočíta („4 → 6 hod.“, kolo k22 A3), s viacerými výskytmi sa nemení (`nenastavene`).
 */
export function pridajZPrikazu(k: KontextAkcie, konfig: KonfigModulu, p: { zapnut: readonly Id[]; kusy: readonly KusyPrikazu[]; nastavit?: readonly NastavPrikazu[] }): VysledokPrikazuPrac {
  const z = zapniDlazdice(k, konfig, p.zapnut)
  let c = z.konfig
  const out: VysledokPrikazuPrac = { konfig: c, zapnute: [...z.zapnute], vyskyty: [...z.vyskyty], kusy: [], veci: [], nerozdelene: [], chyby: [], ponechane: [], ukaz: null }
  const nove: { dlazdica: Id; vyskyt: string; nazov: string }[] = z.zapnute.map((id, i) => ({ dlazdica: id, vyskyt: z.vyskyty[i] as string, nazov: dlazdicaKonfigu(k.definicia, c, id)?.dlazdica.nazov ?? id }))
  const kroky = new Map(dlazdiceModulu(k.definicia, c).map((x) => [x.dlazdica.id, x.krok.nazov]))
  // čísla s jednotkou MJ dlaždice (kolo k17 – „3 hodiny“, „150 km“): vypnutá sa zapne ako klik s tým číslom, zapnutá
  // s jedným výskytom ho **pripočíta** (kolo k22 A3 – „pridaj“ vždy pridáva: „4 → 6 hod.“; prepisuje iba „nastav / zmeň
  // … na N“ – `zmenZPrikazu`), s viacerými sa nemení (povie veta)
  for (const x of p.nastavit ?? []) {
    const dl = najdiDlazdicu(k.definicia, x.id)
    if (!dl || (dl.mnozstvo.druh !== 'kusy' && dl.mnozstvo.druh !== 'rucne')) continue
    const zapnuta = jeZapnuta(c, dl.id)
    const vyskyty = zapnuta ? (c.dlazdice[dl.id]?.vyskyty ?? []) : []
    if (zapnuta && vyskyty.length !== 1) {
      out.nenastavene = [...(out.nenastavene ?? []), dl.id]
      continue
    }
    let vyskyt: string
    let pred: Cislo | null = null
    if (zapnuta) {
      const v = vyskyty[0] as Vyskyt
      vyskyt = v.id
      pred = dl.mnozstvo.druh === 'kusy' ? (v.kusy ?? dl.mnozstvo.predvolene) : (v.vlastne ?? dl.mnozstvo.predvolene)
    } else {
      const zap = zapniDlazdicu(k, c, dl.id)
      if (!zap.vyskyt) continue
      c = zap.konfig
      vyskyt = zap.vyskyt
    }
    const hodnota = naPresnost(pred === null ? x.hodnota : d(pred).plus(x.hodnota).toString(), 'mnozstvo')
    c = dl.mnozstvo.druh === 'kusy' ? nastavKusy(c, dl.id, vyskyt, hodnota) : nastavVlastneMnozstvo(c, dl.id, vyskyt, hodnota)
    out.nastavene = [...(out.nastavene ?? []), { id: dl.id, nazov: dl.nazov, krok: kroky.get(dl.id) ?? '', vyskyt, pred, po: hodnota, mj: dl.mj }]
    if (!zapnuta) nove.push({ dlazdica: dl.id, vyskyt, nazov: dl.nazov })
    out.ukaz = { dlazdica: dl.id, vyskyt }
  }
  for (const x of p.kusy) {
    const dl = najdiDlazdicu(k.definicia, x.id)
    if (!dl) continue
    if (dl.mnozstvo.druh !== 'kusyVMiestnostiach') {
      // kusová dlaždica s počtom: zapnúť ako klik a nastaviť kusy (zapnutá ostane, ako je)
      if (jeZapnuta(c, dl.id)) continue
      const zap = zapniDlazdicu(k, c, dl.id)
      if (!zap.vyskyt) continue
      c = zap.konfig
      if (dl.mnozstvo.druh === 'kusy' && x.pocet !== null) {
        c = nastavKusy(c, dl.id, zap.vyskyt, String(x.pocet))
        out.kusy.push({ id: dl.id, kusy: String(x.pocet) })
      }
      out.zapnute.push(dl.id)
      out.vyskyty.push(zap.vyskyt)
      nove.push({ dlazdica: dl.id, vyskyt: zap.vyskyt, nazov: dl.nazov })
      continue
    }
    if (x.miestnosti === 'inde') {
      // „pridaj 4 zásuvky inde“ (čip „Inde“, kolo k15): kusy pod „Inde“ prvého výskytu (vec bez výskytu dostane nový)
      const zapnuta = jeZapnuta(c, dl.id)
      const v = zapnuta ? (c.dlazdice[dl.id]?.vyskyty[0] as Vyskyt) : null
      const pocet = x.pocet ?? 1
      const teraz = v ? Number(kusyVyskytu(v, k.miestnosti).inde) : 0
      const r = nastavKusyVMiestnosti(k, c, dl.id, v?.id ?? null, null, Math.min(teraz + pocet, NAJVIAC_KUSOV))
      if (r.konfig === c || r.vyskyt === null) {
        out.chyby.push({ id: dl.id, dovod: 'zlyPocet' })
        continue
      }
      c = r.konfig
      const spolu = (c.dlazdice[dl.id]?.vyskyty ?? []).reduce((n, y) => n.plus(d(kusyVyskytu(y, k.miestnosti).spolu)), d('0'))
      out.veci.push({ id: dl.id, nazov: dl.nazov, krok: kroky.get(dl.id) ?? '', vyskyt: r.vyskyt, novy: !zapnuta, pridane: [{ kod: null, kusy: String(pocet) }], spolu: spolu.toString() })
      if (!zapnuta) nove.push({ dlazdica: dl.id, vyskyt: r.vyskyt, nazov: dl.nazov })
      out.ukaz = { dlazdica: dl.id, vyskyt: r.vyskyt }
      continue
    }
    const kody = x.miestnosti === 'vsetky' ? [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.kod) : x.miestnosti
    let miestnosti: readonly string[] | 'navrh' | undefined = kody === null || kody.length === 0 ? undefined : kody
    let kusy = 1
    if (x.pocet !== null) {
      // kusy návrhu v zákazke („Do každej miestnosti s oknom“ = počet miestností s oknom)
      const navrh = kusyNavrhu(dl, k.miestnosti)
      if (miestnosti === undefined) {
        // počet bez miestnosti: návrh, ak má presne toľko kusov („pridaj 4 radiátory“ = 4 miestnosti s oknom)
        if (navrh > 0 && navrh === x.pocet) miestnosti = 'navrh'
        else kusy = x.pocet
      } else {
        const kazda = vKazdej(x.pocet, miestnosti === 'navrh' ? navrh : miestnosti.length)
        if (kazda === null) {
          out.nerozdelene.push({ id: dl.id, pocet: x.pocet, miestnosti: miestnosti === 'navrh' ? navrh : miestnosti.length })
          continue
        }
        kusy = kazda
      }
    }
    const volby = x.volby ?? {}
    const r = pridajKusy(k, c, dl.id, { kusy: String(kusy), ...(miestnosti !== undefined ? { miestnosti } : {}), ...(x.volby ? { volby } : {}) })
    if (!r.ok) {
      out.chyby.push({ id: dl.id, dovod: r.dovod })
      continue
    }
    c = r.konfig
    // karta veci (kolo k17): názov karty a kusy karty; inak „(spolu N ks)“ = kusy veci cez všetky jej výskyty
    const par = parameterKariet(dl)
    const karta = par && Object.hasOwn(volby, par.id) ? nazovKarty(c, dl, par, volby[par.id] as Id) : null
    const vyskytyVeci = (c.dlazdice[dl.id]?.vyskyty ?? []).filter((y) => karta === null || y.id === r.vyskyt)
    const spolu = vyskytyVeci.reduce((n, y) => n.plus(d(kusyVyskytu(y, k.miestnosti).spolu)), d('0'))
    const popis = (vyskyt: string) => popisVeciPrikazu(c, dl, vyskyt, volby)
    out.veci.push({ id: dl.id, nazov: karta ?? dl.nazov, krok: kroky.get(dl.id) ?? '', vyskyt: r.vyskyt, novy: r.novyVyskyt, pridane: r.pridane, spolu: spolu.toString(), ...(popis(r.vyskyt) ? { popis: popis(r.vyskyt) as string } : {}) })
    // voľba podľa plochy (J-N2-2): kusy z iných pásiem prišli do ďalších výskytov – veta ich povie pri tej istej veci
    for (const y of r.dalsie ?? []) {
      out.veci.push({ id: dl.id, nazov: karta ?? dl.nazov, krok: kroky.get(dl.id) ?? '', vyskyt: y.vyskyt, novy: y.novyVyskyt, pridane: y.pridane, spolu: spolu.toString(), ...(popis(y.vyskyt) ? { popis: popis(y.vyskyt) as string } : {}) })
      if (y.novyVyskyt) nove.push({ dlazdica: dl.id, vyskyt: y.vyskyt, nazov: dl.nazov })
    }
    if (r.novyVyskyt) nove.push({ dlazdica: dl.id, vyskyt: r.vyskyt, nazov: dl.nazov })
    out.ukaz = { dlazdica: dl.id, vyskyt: r.vyskyt }
  }
  // predvolené voľby nových výskytov (ako veta po kliku): pri jednej veci bez názvu, pri viacerých s názvom. Voľba podľa
  // plochy / objemu / výkonu (pásma) sa vybrala podľa miestnosti – povie ju „Pridané: … · typ“; výskyty tej istej veci
  // (iné pásmo = ďalší výskyt) majú vetu raz, nie „Radiátor: …, Radiátor: …“ pri každom (fáza C k25)
  const viacVeci = new Set(nove.map((n) => n.dlazdica)).size > 1
  const podlaVeci = new Map<string, string[]>()
  for (const n of nove) {
    const pasma = (najdiDlazdicu(k.definicia, n.dlazdica)?.parametre ?? []).filter((p) => (p as { podlaPlochy?: unknown }).podlaPlochy).map((p) => `${p.nazov} – `)
    const volby = predvoleneVolbyVyskytu(k.definicia, c, n.dlazdica, n.vyskyt).filter((t) => !pasma.some((x) => t.startsWith(x)))
    if (volby.length === 0) continue
    const m = podlaVeci.get(n.nazov) ?? []
    for (const v of volby) if (!m.includes(v)) m.push(v)
    podlaVeci.set(n.nazov, m)
  }
  for (const [nazov, volby] of podlaVeci) out.ponechane.push(...(viacVeci ? [`${nazov}: ${volby.join(', ')}`] : volby))
  if (out.ukaz === null && nove.length > 0) {
    const posledny = nove.at(-1) as (typeof nove)[number]
    out.ukaz = { dlazdica: posledny.dlazdica, vyskyt: posledny.vyskyt }
  }
  out.konfig = c
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „pridaj laminát do obývačky a spálne“ (kolo k16, docs/KONFIGURATOR-PODLAHA.md §8.1)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Karta z príkazu: dlaždica s kartami, voľba (karta), či je to predvolená karta („pridaj podlahu“ – veta povie ktorá)
 * a kam – kódy miestností zákazky, všetky, návrh „Naraz:“ dlaždice (`naraz` = id návrhu), null = príkaz miestnosť
 * nepovedal (panel sa opýta). `cast` = časť príkazu, ako ju používateľ napísal.
 */
export type KartaZPrikazu = { id: Id; volba: Id; predvolena: boolean; miestnosti: readonly string[] | 'vsetky' | { naraz: Id } | null; cast: string }

/**
 * Čo pravidlo s kartou spravilo: karta a jej výskyt (`novy` = karta pribudla), miestnosti, ktoré pribudli, ktoré karta
 * už mala, ktoré sa presunuli z inej podlahy (a z ktorej – názov karty), návrh „Naraz:“, cez ktorý prišli (a či nemal
 * miestnosť – `prazdny`).
 */
export type KartaPridana = {
  dlazdica: Id
  volba: Id
  nazov: string
  vyskyt: string | null
  novy: boolean
  predvolena: boolean
  pridane: string[]
  uz: string[]
  presunute: { kod: string; z: string }[]
  naraz: { id: Id; text: string; prepojenie: boolean; prazdny: boolean } | null
  /** kolo k17 (plochy práce): karta nemá voľnú plochu (v zadaných miestnostiach) – veta prečo */
  bezPlochy?: string
}

export type VysledokKarietPrikazu = {
  konfig: KonfigModulu
  karty: KartaPridana[]
  /** predvolené voľby nových kariet okrem samotnej karty („Rezerva na prerez – 5 % · rovné kladenie“) */
  ponechane: string[]
  /** výskyt, ktorý obrazovka ukáže (posledná karta s miestnosťou) */
  ukaz: { dlazdica: Id; vyskyt: string } | null
}

/**
 * Miestnosti návrhu „Naraz:“ v zákazke (v poradí miestností): výber miestností (izby, celý byt okrem …) alebo miestnosti
 * výskytov iného konfigurátora (`podlaPrepojenia` – `KontextAkcie.ine`; bez neho prázdne).
 */
export function kodyNavrhuMiestnosti(k: Pick<KontextAkcie, 'miestnosti' | 'ine'>, dl: Pick<Dlazdica, 'prepojenie' | 'parametre'>, n: Pick<NavrhMiestnosti, 'vyber'>): string[] {
  if (n.vyber.druh !== 'podlaPrepojenia') return vyberMiestnosti(n.vyber, k.miestnosti)
  const kody = new Set(vyskytySPrepojenia(dl, k.ine, k.miestnosti).flatMap((g) => g.kody))
  return [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).flatMap((m) => (kody.has(m.kod) ? [m.kod] : []))
}

/**
 * Veta, keď návrh z iného konfigurátora nemá čo navrhnúť (kolo k16): veta „nemá kam“ rýchleho štartu podľa prepojenia
 * tej dlaždice („V Stavbe – práca sa podlaha nekladie.“), inak všeobecná.
 */
export function vetaBezPrepojenia(definicia: DefiniciaKonfiguratora, dlazdica: Id): string {
  const s = definicia.rychleStarty.find((x) => x.bezMiesta && x.vyskyty.some((v) => v.dlazdica === dlazdica && v.podlaPrepojenia === true))
  return s?.bezMiesta ?? 'V druhom konfigurátore zatiaľ nie je nič, podľa čoho by sa to dalo navrhnúť.'
}

/**
 * Pravidlo bez AI s kartami („pridaj laminát do obývačky a spálne“, „pridaj podlahu do izieb“, „pridaj vinyl
 * v celom byte okrem kúpeľne a WC“): ako klik na kartu (`pridajKartu` – karta, ktorá už je, sa iba otvorí) a na
 * miestnosti alebo čip „Naraz:“ (`pridajMiestnosti` – miestnosť inej podlahy sa **presunie**, výsledok povie odkiaľ).
 * Karta bez miestností (príkaz ich nepovedal, návrh nemá v zákazke miestnosť) nič nepridá – nič sa nehádá. Jedna
 * zmena volieb (jedna dávka, jedno Vrátiť).
 */
export function pridajKartyZPrikazu(k: KontextAkcie, konfig: KonfigModulu, karty: readonly KartaZPrikazu[]): VysledokKarietPrikazu {
  let c = konfig
  const out: KartaPridana[] = []
  const ponechane: string[] = []
  let ukaz: VysledokKarietPrikazu['ukaz'] = null
  const poradie = [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.kod)
  for (const x of karty) {
    const dl = najdiDlazdicu(k.definicia, x.id)
    const par = dl ? parameterKariet(dl) : null
    // karty z plôch práce (09, kolo k17): plochy s miestnosťami príkazu, bez miestností všetky voľné (`pridajPlochyPrace`)
    if (dl && par && dl.mnozstvo.druh === 'plochyPrace') {
      const kam = x.miestnosti
      const kody = kam === null || kam === 'vsetky' ? undefined : 'naraz' in kam ? (() => {
        const n = dl.navrhyMiestnosti?.find((y) => y.id === kam.naraz)
        return n ? kodyNavrhuMiestnosti(k, dl, n) : []
      })() : [...kam]
      const nazov = nazovKarty(c, dl, par, x.volba)
      const zaklad = { dlazdica: dl.id, volba: x.volba, nazov, predvolena: x.predvolena, naraz: null }
      const z = dl.mnozstvo
      const zdroj = zdrojPlochVolieb(z.modul, k.zdroje, k.ine)?.[z.modul]
      const kodyPlochy = (plocha: string) => zdroj?.konfig?.dlazdice[z.dlazdica]?.vyskyty.find((v) => v.id === plocha)?.miestnosti ?? []
      try {
        const r = pridajPlochyPrace(k, c, dl, { dlazdica: dl.id, ...(kody !== undefined ? { miestnosti: kody } : {}), volby: { [par.id]: x.volba } }, '')
        if (!r.pridany) {
          out.push({ ...zaklad, vyskyt: null, novy: false, pridane: [], uz: kody ?? [], presunute: [] })
          continue
        }
        const vyskyt = r.pridany.vyskyt
        const pred = new Set(c.dlazdice[dl.id]?.vyskyty.find((v) => v.id === vyskyt)?.plochy ?? [])
        const nove = (r.konfig.dlazdice[dl.id]?.vyskyty.find((v) => v.id === vyskyt)?.plochy ?? []).filter((p) => !pred.has(p))
        const kodyNovych = new Set(nove.flatMap(kodyPlochy))
        c = r.konfig
        if (r.pridany.novy && r.ponechane) ponechane.push(...predvoleneVolbyVyskytu(k.definicia, c, dl.id, vyskyt).filter((t) => !t.startsWith(`${par.nazov} – `)))
        out.push({ ...zaklad, vyskyt, novy: r.pridany.novy === true, pridane: poradie.filter((kod) => kodyNovych.has(kod)), uz: [], presunute: [] })
        ukaz = { dlazdica: dl.id, vyskyt }
      } catch (e) {
        if (!(e instanceof ChybaPrace)) throw e
        out.push({ ...zaklad, vyskyt: null, novy: false, pridane: [], uz: [], presunute: [], bezPlochy: `Pri „${nazov}“ nie je voľná plocha${kody !== undefined ? ' v tých miestnostiach' : ''} – v konfigurátore, z ktorého sa m² berú, sa tam nekladie.` })
      }
      continue
    }
    if (!dl || !par || x.miestnosti === null) continue
    let kody: string[]
    let naraz: KartaPridana['naraz'] = null
    const kam = x.miestnosti
    if (kam === 'vsetky') kody = [...poradie]
    else if ('naraz' in kam) {
      const id = kam.naraz
      const n = dl.navrhyMiestnosti?.find((y) => y.id === id)
      if (!n) continue
      kody = kodyNavrhuMiestnosti(k, dl, n)
      naraz = { id: n.id, text: n.text, prepojenie: n.vyber.druh === 'podlaPrepojenia', prazdny: kody.length === 0 }
    } else kody = poradie.filter((kod) => kam.includes(kod))
    const nazov = nazovKarty(c, dl, par, x.volba)
    const zaklad = { dlazdica: dl.id, volba: x.volba, nazov, predvolena: x.predvolena, naraz }
    if (kody.length === 0) {
      out.push({ ...zaklad, vyskyt: null, novy: false, pridane: [], uz: [], presunute: [] })
      continue
    }
    const r = pridajKartu(k, c, dl.id, x.volba)
    if (r.vyskyt === null) continue
    const pred = r.konfig.dlazdice[dl.id]?.vyskyty.find((v) => v.id === r.vyskyt)?.miestnosti ?? []
    const m = pridajMiestnosti(k.definicia, r.konfig, dl.id, r.vyskyt, kody)
    const presunute = m.presunute.map((p) => {
      const v = m.konfig.dlazdice[p.z.dlazdica]?.vyskyty.find((y) => y.id === p.z.vyskyt)
      const z = najdiDlazdicu(k.definicia, p.z.dlazdica)
      const pz = z ? parameterKariet(z) : null
      return { kod: p.kod, z: z && pz && v ? nazovKarty(m.konfig, z, pz, volbaKarty(m.konfig, z, v)) : (z?.nazov ?? p.z.dlazdica) }
    })
    c = m.konfig
    if (r.novy) {
      // predvolené voľby novej karty (rezerva) – samotná karta je povedaná vetou „Pridané: …“
      const volby = predvoleneVolbyVyskytu(k.definicia, c, dl.id, r.vyskyt).filter((t) => !t.startsWith(`${par.nazov} – `))
      ponechane.push(...volby)
    }
    out.push({ ...zaklad, vyskyt: r.vyskyt, novy: r.novy, pridane: kody.filter((kod) => !pred.includes(kod)), uz: kody.filter((kod) => pred.includes(kod)), presunute })
    ukaz = { dlazdica: dl.id, vyskyt: r.vyskyt }
  }
  return { konfig: c, karty: out, ponechane: [...new Set(ponechane)], ukaz }
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „vyplň zvyčajné počty“ (kolo k15, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §8.1)
// ---------------------------------------------------------------------------------------------------------------

/** Čo „vyplň zvyčajné počty“ spravilo: kusy po veciach, vyplnené miestnosti, menované plné miestnosti, výskyt na ukázanie. */
export type VysledokZvycajnychPrikazu = {
  konfig: KonfigModulu
  /** vec → kusy spolu, v poradí definície (tvary pre vetu „25 zásuviek“) */
  pridane: { dlazdica: Id; nazov: string; tvary: readonly [string, string, string] | null; kusy: Cislo }[]
  /** miestnosti, do ktorých niečo pribudlo (kódy v poradí miestností) */
  miestnosti: string[]
  /** menované miestnosti, ktoré už niečo majú – zvyčajné počty sa do nich nedávajú (ručné počty ostanú) */
  plne: string[]
  /** prvý pridaný výskyt (obrazovka prejde na krok mriežky) */
  ukaz: { dlazdica: Id; vyskyt: string } | null
}

/**
 * „Vyplň zvyčajné počty“ (pravidlo bez AI): to isté ako tlačidlo „Vyplniť zvyčajné počty“ v každom kroku s mriežkou
 * (`vyplnZvycajne` – prvý výskyt každej veci so zvyčajnými počtami); `kody` = menované miestnosti („… do kuchyne“),
 * null = všetky prázdne riadky. Do miestnosti, ktorá už niečo má, sa nedáva nič (ako „Navrhnúť“ iba v prázdnom riadku)
 * – vráti ju v `plne`. Jedna zmena volieb, jedno Vrátiť; nič na vyplnenie = tie isté voľby.
 */
export function vyplnZvycajneZPrikazu(k: KontextAkcie, konfig: KonfigModulu, kody: readonly string[] | null): VysledokZvycajnychPrikazu {
  let c = konfig
  const pocty = new Map<Id, Cislo>()
  const vyplnene = new Set<string>()
  const prazdneNiekde = new Set<string>()
  let ukaz: VysledokZvycajnychPrikazu['ukaz'] = null
  for (const kr of k.definicia.kroky) {
    if (kr.zobrazenie !== 'mriezka' || !veciKroku(kr).some((dl) => dl.zvycajne)) continue
    const prazdne = prazdneMiestnosti(k.definicia, c, kr.id, k.miestnosti)
    for (const kod of prazdne) prazdneNiekde.add(kod)
    const ciele = kody === null ? prazdne : kody.filter((kod) => prazdne.includes(kod))
    if (ciele.length === 0) continue
    const r = vyplnZvycajne(k, c, kr.id, ciele)
    if (r.pridane.length === 0) continue
    const po = new Set(prazdneMiestnosti(k.definicia, r.konfig, kr.id, k.miestnosti))
    for (const kod of ciele) if (!po.has(kod)) vyplnene.add(kod)
    for (const p of r.pridane) pocty.set(p.dlazdica, d(pocty.get(p.dlazdica) ?? '0').plus(d(p.kusy)).toString())
    ukaz ??= r.pridane[0] ? { dlazdica: r.pridane[0].dlazdica, vyskyt: r.pridane[0].vyskyt } : null
    c = r.konfig
  }
  const poradie = [...k.miestnosti].sort((a, b) => a.poradie - b.poradie).map((m) => m.kod)
  const pridane = dlazdiceModulu(k.definicia, c).flatMap((x) => {
    const n = pocty.get(x.dlazdica.id)
    return n === undefined || x.vlastna ? [] : [{ dlazdica: x.dlazdica.id, nazov: x.dlazdica.nazov, tvary: x.dlazdica.tvary ?? null, kusy: n }]
  })
  return {
    konfig: c,
    pridane,
    miestnosti: poradie.filter((kod) => vyplnene.has(kod)),
    plne: kody === null ? [] : poradie.filter((kod) => kody.includes(kod) && !prazdneNiekde.has(kod)),
    ukaz,
  }
}
