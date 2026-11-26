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
 */
import { d } from '@/lib/kalkulacia/desatinne'
import { fcislo, NB, norm } from '@/lib/kalkulacia/format'
import type { Cislo, Miestnost, Rozpocet } from '@/lib/kalkulacia/typy'
import { dlazdiceModulu, hodnotyVyskytu, najdiDlazdicu, obsadeneMiestnosti, textMiestnosti, textRozmeru } from '@/lib/kalkulacia/konfigurator'
import { jeParameterSVolbami, jeViditelny, volbyParametra } from '@/lib/kalkulacia/konfigurator/podmienky'
import { pracaExistuje, type PraceZdrojov } from '@/lib/kalkulacia/konfigurator/praca'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaParametra, Id, KonfigModulu, Parameter, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import type { Operacia } from '@/lib/operacie'
import { aplikujDavku } from '@/lib/operacie'
import { naPresnost } from '@/lib/operacie/cisla'
import { dlazdicaKonfigu, jeZapnuta, nastavKusy, nastavRozmer, nastavVlastneMnozstvo, prepniSucast, pridajVyskyt, zapniDlazdicu, zmenVyskyt, zvolParameter, type KontextAkcie } from './akcie'
import type { Definicie } from './zosuladenie'

/** Chyba vstupu práce (neznáma dlaždica, voľba, miestnosť …) – veta, čo chýba a čo je na výber. */
export class ChybaPrace extends Error {
  constructor(sprava: string) {
    super(sprava)
    this.name = 'ChybaPrace'
  }
}

/** Miestnosti práce: kódy alebo názvy miestností zákazky, všetky, alebo tie, ktoré dlaždica vyberie sama (klik). */
export type MiestnostiPrace = readonly string[] | 'vsetky' | 'predvolene'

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

/** Pridaný výskyt (pre výsledok nástroja a vety). */
export type PridanyVyskyt = { dlazdica: Id; vyskyt: string; nazov: string; krok: string }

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

/** Kódy miestností výskytu podľa príkazu (null = nechať, ako ich dal klik). */
function kodyMiestnosti(k: KontextAkcie, m: MiestnostiPrace | undefined): string[] | null {
  if (m === undefined || m === 'predvolene') return null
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
      const p = dl.parametre.find((y) => y.id === pid) ?? dl.parametre.find((y) => rovnakyNazov(y.nazov, pid))
      if (!p) {
        const moznosti = dl.parametre.filter((y) => y.typ !== 'farba').map((y) => `${y.id} (${y.nazov})`)
        throw new ChybaPrace(`„${dl.nazov}“ nemá parameter „${pid}“.${moznosti.length > 0 ? ` Parametre: ${moznosti.join(', ')}.` : ' Nemá žiadne voľby.'}`)
      }
      c = zvolParameter(c, dl.id, id, p.id, hodnotaZPrikazu(c, dl, p, x))
      zadane.add(p.id)
    }
    const v = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === id) as Vyskyt
    const hodnoty = hodnotyVyskytu(c, dl, v)
    for (const pid of zadane) {
      const p = dl.parametre.find((y) => y.id === pid) as Parameter
      if (!jeViditelny(p, hodnoty)) throw new ChybaPrace(`Pri „${dl.nazov}“ sa „${p.nazov}“ uplatní iba pri inej voľbe (${podmienkaSlovami(c, dl, p)}) – takto by nič nezmenil.`)
    }

    // miestnosti (iba dlaždice z miestností); v skupine (podlaha) sa miestnosť z inej práce nepresúva
    const zdroj = dl.mnozstvo.druh
    const kody = kodyMiestnosti(k, vstup.miestnosti)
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
      const s = dl.sucasti.find((x) => x.id === sid) ?? dl.sucasti.find((x) => rovnakyNazov(x.nazov, sid))
      if (!s) throw new ChybaPrace(`„${dl.nazov}“ nemá súčasť „${sid}“.${dl.sucasti.length > 0 ? ` Súčasti: ${dl.sucasti.map((x) => `${x.id} (${x.nazov})`).join(', ')}.` : ''}`)
      c = prepniSucast(c, dl.id, id, s.id, zap)
    }

    // čo príkaz nepovedal a ostalo predvolené (viditeľné voľby) – povie to veta
    const konecny = c.dlazdice[dl.id]?.vyskyty.find((x) => x.id === id) as Vyskyt
    const h = hodnotyVyskytu(c, dl, konecny)
    const nechane = dl.parametre.flatMap((p) => {
      if (zadane.has(p.id) || !jeParameterSVolbami(p) || !jeViditelny(p, h)) return []
      const z = h[p.id]
      return z?.typ === 'volba' && z.volba ? [`${p.nazov} – ${z.volba.nazov}`] : []
    })
    if (nechane.length > 0) ponechane.push(`${dl.nazov}: ${nechane.join(', ')}`)
    pridane.push({ dlazdica: dl.id, vyskyt: id, nazov: dl.nazov, krok })
  }
  return { konfig: c, pridane, ponechane, vynechane }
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
 * výskytu v konfigurátore); miestnosti v poradí zákazky („celý byt“ pri všetkých).
 */
export function popisVyskytu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, dlazdica: Id, v: Vyskyt, miestnosti: readonly Miestnost[]): string {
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
      for (const v of s.vyskyty) if (!doteraz.has(v.id)) out.prace.push(popisVyskytu(definicia, o.konfig, x.dlazdica.id, v, a.rozpocet.miestnosti))
    }
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlo bez AI „pridaj <práca>“
// ---------------------------------------------------------------------------------------------------------------

/** Dlaždica pre pravidlo príkazu: id, názov (ako ju vidí používateľ), či je zapnutá a či sa ponúka. */
export type DlazdicaPrikazu = { id: Id; nazov: string; krok: string; zapnuta: boolean }

/**
 * Dlaždice, ktoré pravidlo „pridaj / zapni <názov>“ pozná: ponúkané dlaždice definície (skrytá iba zapnutá – aby
 * pravidlo povedalo, že už je) a vlastné práce zákazky, v poradí konfigurátora.
 *
 * Skupina materiálu (02, zdroj `zPrace`) iba vtedy, keď jej práca v zákazke je (`pracaExistuje` nad `prace` –
 * `praceZdrojov` so stavom zdrojov zákazky); bez `prace` žiadna – pravidlo by inak zaplo stíšenú skupinu. Dlaždice bez
 * väzby na práce (Ostatný materiál) a 01 sa nemenia.
 */
export function dlazdicePrikazu(definicia: DefiniciaKonfiguratora, konfig: KonfigModulu, prace: PraceZdrojov | null = null): DlazdicaPrikazu[] {
  return dlazdiceModulu(definicia, konfig)
    .filter((x) => x.dlazdica.skryta !== true || jeZapnuta(konfig, x.dlazdica.id))
    .filter((x) => x.dlazdica.mnozstvo.druh !== 'zPrace' || (prace !== null && pracaExistuje(x.dlazdica, prace)))
    .map((x) => ({ id: x.dlazdica.id, nazov: x.dlazdica.nazov, krok: x.krok.nazov, zapnuta: jeZapnuta(konfig, x.dlazdica.id) }))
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

