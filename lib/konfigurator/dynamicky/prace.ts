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
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB, norm } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import { dlazdiceModulu, hodnotyVyskytu, kdeVyskytu, kusyVyskytu, najdiDlazdicu, obsadeneMiestnosti, rozdelenieNavrhu, textMiestnosti, textRozmeru } from '@/lib/kalkulacia/konfigurator'
import { jeParameterSVolbami, jeViditelny, volbyParametra } from '@/lib/kalkulacia/konfigurator/podmienky'
import { pracaExistuje, type PraceZdrojov } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, KonfigModulu, Parameter, Rozmiestnenie, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku } from '@/lib/operacie'
import { naPresnost } from '@/lib/operacie/cisla'
import {
  dlazdicaKonfigu,
  jeZapnuta,
  nastavKusy,
  nastavRozmer,
  nastavVlastneMnozstvo,
  NAJVIAC_KUSOV,
  prepniSucast,
  pridajKusy,
  pridajVyskyt,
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
 * `navrh` = miestnosti návrhu veci („Do každej miestnosti s oknom“ – iba vec s návrhom).
 */
export type MiestnostiPrace = readonly string[] | 'vsetky' | 'predvolene' | 'navrh'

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
 * (inak kusy prišli do existujúceho výskytu s rovnakými voľbami).
 */
export type PridanyVyskyt = { dlazdica: Id; vyskyt: string; nazov: string; krok: string; kusy?: { kod: string | null; kusy: Cislo }[]; novy?: boolean }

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
      if (!v) throw new ChybaPrace(`Pri „${dl.nazov}“ parameter „${p.nazov}“ nemá voľbu „${t}“. Na výber: ${ponukaVolieb(konfig, dl, p)}. Inú voľbu nevymýšľaj ani nenahrádzaj – povedz rozpočtárovi, čo je na výber.`)
      return v.id
    }
  }
}

/** Kódy miestností výskytu podľa príkazu (null = nechať, ako ich dal klik); návrh má iba vec. */
function kodyMiestnosti(k: KontextAkcie, m: MiestnostiPrace | undefined, dl: Dlazdica): string[] | null {
  if (m === undefined || m === 'predvolene') return null
  if (m === 'navrh') throw new ChybaPrace(`„${dl.nazov}“ nemá návrh miestností – zadaj miestnosti (kódy alebo názvy).`)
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
 * definície); `navyse` = kusy, ktoré pribudli do existujúceho výskytu („WC závesné – Kúpeľňa · +1 ks“).
 */
export function popisVyskytu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id, v: Vyskyt, miestnosti: readonly Miestnost[], { navyse = false }: { navyse?: boolean } = {}): string {
  const n = dlazdicaKonfigu(definicia, konfig, dlazdica)
  if (!n) return dlazdica
  const dl = n.dlazdica
  const h = hodnotyVyskytu(konfig, dl, v)
  const volby: string[] = []
  for (const p of dl.parametre) {
    if (!jeViditelny(p, h)) continue
    const z = h[p.id]
    if (z?.typ === 'volba' && z.volba && !z.volba.neutralna) volby.push((z.volba.kratko ?? z.volba.nazov).toLowerCase())
    else if (z?.typ === 'prepinac' && z.hodnota && p.typ === 'prepinac') volby.push(p.kratko)
    else if (z?.typ === 'text' && z.hodnota.trim()) volby.push(z.hodnota.trim())
    else if (z?.typ === 'cislo' && p.typ === 'cislo') volby.push(`${p.nazov.toLowerCase()} ${fcislo(z.hodnota, 0, 2)}${NB}${p.jednotka}`)
  }
  const zoradene = [...miestnosti].sort((a, b) => a.poradie - b.poradie)
  let kde = ''
  const z = dl.mnozstvo
  if (z.druh === 'kusyVMiestnostiach') {
    const k = kusyVyskytu(v, zoradene)
    const pocty = new Map(k.podla)
    const sKusmi = zoradene.filter((m) => pocty.has(m.kod))
    const miesta = kdeVyskytu({ nazvy: sKusmi.map((m) => m.nazov), pocty: sKusmi.map((m) => Number(pocty.get(m.kod))), inde: Number(k.inde), pocetVsetkych: zoradene.length, vlastne: false }, definicia.texty)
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
      for (const v of s.vyskyty) {
        if (!doteraz.has(v.id)) out.prace.push(popisVyskytu(definicia, o.konfig, x.dlazdica.id, v, a.rozpocet.miestnosti))
        else {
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
 * (počet nastaví kusy).
 */
export type DlazdicaPrikazu = { id: Id; nazov: string; krok: string; zapnuta: boolean; vec?: { navrh: string | null; kusyNavrhu?: number }; kusy?: true }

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
export function dlazdicePrikazu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, prace: PraceZdrojov | null = null, miestnosti: readonly Miestnost[] | null = null): DlazdicaPrikazu[] {
  return dlazdiceModulu(definicia, konfig)
    .filter((x) => x.dlazdica.skryta !== true || jeZapnuta(konfig, x.dlazdica.id))
    .filter((x) => x.dlazdica.mnozstvo.druh !== 'zPrace' || (prace !== null && pracaExistuje(x.dlazdica, prace)))
    .map((x) => {
      const z = x.dlazdica.mnozstvo.druh
      const navrh = x.dlazdica.navrhMnozstva?.text ?? null
      const vec = { navrh, ...(navrh !== null && miestnosti !== null ? { kusyNavrhu: kusyNavrhu(x.dlazdica, miestnosti) } : {}) }
      const druh = z === 'kusyVMiestnostiach' && !x.vlastna ? { vec } : z === 'kusy' ? { kusy: true as const } : {}
      return { id: x.dlazdica.id, nazov: x.dlazdica.nazov, krok: x.krok.nazov, zapnuta: jeZapnuta(konfig, x.dlazdica.id), ...druh }
    })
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

/** Predvolené voľby nových výskytov slovami („Typ – Laminát“) – veta „Ponechané: …“ pod pridanou prácou. */
export function predvoleneVolbyVyskytu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id, vyskyt: string): string[] {
  const n = dlazdicaKonfigu(definicia, konfig, dlazdica)
  const v = konfig.dlazdice[dlazdica]?.vyskyty.find((x) => x.id === vyskyt)
  if (!n || !v) return []
  const h = hodnotyVyskytu(konfig, n.dlazdica, v)
  return n.dlazdica.parametre.flatMap((p) => {
    if (!jeParameterSVolbami(p) || !jeViditelny(p, h)) return []
    const z = h[p.id]
    return z?.typ === 'volba' && z.volba ? [`${p.nazov} – ${z.volba.nazov.toLowerCase()}`] : []
  })
}


// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „pridaj 4 radiátory“, „pridaj umývadlo do kúpeľne“ (kolo k14)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Časť príkazu s vecou alebo s počtom: dlaždica, počet z príkazu (null = nepovedal) a kde – kódy miestností zákazky,
 * `navrh` (text čipu návrhu veci), `vsetky`, null = nepovedal.
 */
export type KusyPrikazu = { id: Id; pocet: number | null; miestnosti: readonly string[] | 'navrh' | 'vsetky' | null }

/** Vec, do ktorej pravidlo pridalo kusy: kam koľko (null = „Inde“), či je výskyt nový a koľko kusov má vec v zákazke
 * spolu (všetky jej výskyty). */
export type VecPrikazu = { id: Id; nazov: string; krok: string; vyskyt: string; novy: boolean; pridane: { kod: string | null; kusy: Cislo }[]; spolu: Cislo }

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
  /** predvolené voľby nových výskytov („Batéria – stojanková“) */
  ponechane: string[]
  /** výskyt, ktorý obrazovka ukáže (krok, rozbalenie) – posledný pridaný */
  ukaz: { dlazdica: Id; vyskyt: string } | null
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
 * - kusová dlaždica s počtom – zapne ako klik a nastaví kusy (zapnutú pravidlo nemení – povie to rozpoznanie).
 */
export function pridajZPrikazu(k: KontextAkcie, konfig: KonfigModulu, p: { zapnut: readonly Id[]; kusy: readonly KusyPrikazu[] }): VysledokPrikazuPrac {
  const z = zapniDlazdice(k, konfig, p.zapnut)
  let c = z.konfig
  const out: VysledokPrikazuPrac = { konfig: c, zapnute: [...z.zapnute], vyskyty: [...z.vyskyty], kusy: [], veci: [], nerozdelene: [], chyby: [], ponechane: [], ukaz: null }
  const nove: { dlazdica: Id; vyskyt: string; nazov: string }[] = z.zapnute.map((id, i) => ({ dlazdica: id, vyskyt: z.vyskyty[i] as string, nazov: dlazdicaKonfigu(k.definicia, c, id)?.dlazdica.nazov ?? id }))
  const kroky = new Map(dlazdiceModulu(k.definicia, c).map((x) => [x.dlazdica.id, x.krok.nazov]))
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
    const r = pridajKusy(k, c, dl.id, { kusy: String(kusy), ...(miestnosti !== undefined ? { miestnosti } : {}) })
    if (!r.ok) {
      out.chyby.push({ id: dl.id, dovod: r.dovod })
      continue
    }
    c = r.konfig
    // „(spolu N ks)“ = kusy veci v zákazke cez všetky jej výskyty (umývadlo v kúpeľni aj „Inde“)
    const spolu = (c.dlazdice[dl.id]?.vyskyty ?? []).reduce((n, y) => n.plus(d(kusyVyskytu(y, k.miestnosti).spolu)), d('0'))
    out.veci.push({ id: dl.id, nazov: dl.nazov, krok: kroky.get(dl.id) ?? '', vyskyt: r.vyskyt, novy: r.novyVyskyt, pridane: r.pridane, spolu: spolu.toString() })
    if (r.novyVyskyt) nove.push({ dlazdica: dl.id, vyskyt: r.vyskyt, nazov: dl.nazov })
    out.ukaz = { dlazdica: dl.id, vyskyt: r.vyskyt }
  }
  // predvolené voľby nových výskytov (ako veta po kliku): pri jednom bez názvu, pri viacerých s názvom
  for (const n of nove) {
    const volby = predvoleneVolbyVyskytu(k.definicia, c, n.dlazdica, n.vyskyt)
    if (volby.length === 0) continue
    out.ponechane.push(...(nove.length === 1 ? volby : [`${n.nazov}: ${volby.join(', ')}`]))
  }
  if (out.ukaz === null && nove.length > 0) {
    const posledny = nove.at(-1) as (typeof nove)[number]
    out.ukaz = { dlazdica: posledny.dlazdica, vyskyt: posledny.vyskyt }
  }
  out.konfig = c
  return out
}
