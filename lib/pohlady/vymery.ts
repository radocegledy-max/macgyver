/**
 * Pohľad kroku 2 zákazky – Výmery (Koncept 3 §4.3; doterajšia obrazovka Main:211–254, rozbor §3.5) a úpravy výmer
 * nad rámec dizajnu (R10): jednoduché polia zadaných a bežných výmer, pridanie, premenovanie, odstránenie a úprava
 * výrazu odvodenej výmery, návrat do konfigurátora.
 *
 * Čisté funkcie bez Reactu. Hodnoty výmer počíta engine (`vyhodnotVymery`), zmeny sú operácie z lib/operacie.
 */
import type { ChybaVyrazu, Rozpocet, VysledokZakazky, Vymera } from '@/lib/kalkulacia/typy'
import { vyhodnotVymery, zavislostiVyrazu } from '@/lib/kalkulacia/vymery'
import { fcislo, mjL, norm, parseNum, plural } from '@/lib/kalkulacia/format'
import { d } from '@/lib/kalkulacia/desatinne'
import { jeDynamicky, type KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'
import { castiVyrazu, type CastVyrazu } from '@/lib/konfigurator/vymery'
import type { BeznaVymera } from '@/lib/zostavy/typy'
import { modulPodlaKodu } from '@/lib/moduly'
import { aplikujDavku, type Operacia } from '@/lib/operacie'
import { naPresnost, vRozsahu } from '@/lib/operacie/cisla'

export type PolozkaVymery = {
  id: string
  modul: string
  /** predmet položky */
  nazov: string
  /** „1 · Stavba – práca“ alebo „ručne prepísané“ (Main:1430) */
  tag: string
  prerusena: boolean
}

export type KartaVymery = {
  kod: string
  nazov: string
  /** „m²“ */
  mj: string
  odvodena: boolean
  /** „zadaná“ / „odvodená“ */
  druh: string
  /** hodnota s 2 desatinnými miestami („72,80“); bez hodnoty alebo pri chybe výrazu prázdne */
  hodnota: string
  vyraz: string | null
  casti: CastVyrazu[]
  chyba: ChybaVyrazu | null
  /** „Kde sa používa“: „5 položiek“, „4 položky + 1 prepísaná“ („prepísaná“ vždy v jednotnom čísle ako v dizajne) */
  pocet: string
  polozky: PolozkaVymery[]
  /** prečo sa výmera nedá odstrániť (väzby, výrazy iných výmer); null = dá sa */
  pouzita: string | null
}

const zoradene = (vymery: readonly Vymera[]) => [...vymery].sort((a, b) => a.poradie - b.poradie)

/** Prečo sa výmera nedá odstrániť: naviazané položky (aj ručne prepísané) a výrazy iných výmer. */
export function dovodPouzitia(rozpocet: Rozpocet, kod: string): string | null {
  const polozky = rozpocet.moduly.flatMap((m) => m.polozky.filter((p) => p.vazba === kod))
  const vyrazy = zoradene(rozpocet.vymery).filter((v) => v.kod !== kod && v.vyraz !== null && zavislostiVyrazu(v.vyraz).includes(kod))
  const casti: string[] = []
  const n = polozky.length
  if (n > 0) casti.push(`${n === 1 ? 'je na ňu naviazaná' : n <= 4 ? 'sú na ňu naviazané' : 'je na ňu naviazaných'} ${plural(n, 'položka', 'položky', 'položiek')}`)
  if (vyrazy.length > 0) casti.push(`používa ju výraz výmery ${vyrazy.map((v) => `„${v.nazov}“`).join(', ')}`)
  return casti.length > 0 ? `Výmeru nemožno odstrániť – ${casti.join(' a ')}.` : null
}

export function pohladVymer(rozpocet: Rozpocet, vysledok: VysledokZakazky): KartaVymery[] {
  const moduly = [...rozpocet.moduly].sort((a, b) => a.poradie - b.poradie)
  return zoradene(rozpocet.vymery).map((v): KartaVymery => {
    const polozky: PolozkaVymery[] = []
    for (const m of moduly) {
      const katalog = modulPodlaKodu(m.kod)
      const poradie = vysledok.moduly[m.kod]?.poradiePoloziek ?? m.polozky.map((p) => p.id)
      const podlaId = new Map(m.polozky.map((p) => [p.id, p]))
      for (const id of poradie) {
        const p = podlaId.get(id)
        if (!p || p.vazba !== v.kod) continue
        polozky.push({
          id: p.id,
          modul: m.kod,
          nazov: p.predmet || 'Nová položka',
          tag: p.vazbaPrerusena ? 'ručne prepísané' : `${katalog?.cislo ?? m.poradie} · ${katalog?.nazov ?? m.nazov}`,
          prerusena: p.vazbaPrerusena,
        })
      }
    }
    const aktivne = polozky.filter((p) => !p.prerusena).length
    const vys = vysledok.vymery.vymery[v.kod]
    const hodnota = vys?.hodnota ?? null
    return {
      kod: v.kod,
      nazov: v.nazov,
      mj: mjL(v.mj || 'm2'),
      odvodena: v.vyraz !== null,
      druh: v.vyraz !== null ? 'odvodená' : 'zadaná',
      hodnota: hodnota === null ? '' : fcislo(hodnota, 2, 2),
      vyraz: v.vyraz,
      casti: v.vyraz === null ? [] : castiVyrazu(v.vyraz, rozpocet.vymery),
      chyba: vys?.chyba ?? null,
      pocet: plural(aktivne, 'položka', 'položky', 'položiek') + (polozky.length > aktivne ? ` + ${polozky.length - aktivne} prepísaná` : ''),
      polozky,
      pouzita: dovodPouzitia(rozpocet, v.kod),
    }
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Úpravy výmer (nad rámec dizajnu, R10)
// ---------------------------------------------------------------------------------------------------------------

/** Výsledok návrhu zmeny: operácie, alebo zrozumiteľná chyba (pri výraze aj miesto chyby na podčiarknutie). */
export type NavrhZmeny =
  | { ok: true; operacie: Operacia[] }
  | { ok: false; chyba: string; pozicia?: number | null; dlzka?: number; pole: 'nazov' | 'hodnota' | 'vyraz' | 'vymera' }

/**
 * Kód novej výmery z názvu: malé písmená bez diakritiky, medzery a znaky → „_“, nesmie začínať číslicou,
 * najviac 60 znakov, jedinečný v zákazke („plocha_stien“, „plocha_stien_2“ …).
 */
export function kodZNazvu(nazov: string, existujuce: readonly string[]): string {
  let zaklad = norm(nazov)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
    .replace(/_+$/, '')
  if (!zaklad) zaklad = 'vymera'
  if (/^\d/.test(zaklad)) zaklad = `v_${zaklad}`
  const pouzite = new Set(existujuce)
  if (!pouzite.has(zaklad)) return zaklad
  let i = 2
  while (pouzite.has(`${zaklad}_${i}`)) i++
  return `${zaklad}_${i}`
}

/** Chyba výrazu výmery `kod` v zozname výmer (engine); null = výraz je v poriadku. */
function chybaVyrazu(vymery: Vymera[], kod: string): ChybaVyrazu | null {
  const chyba = vyhodnotVymery(vymery).vymery[kod]?.chyba ?? null
  // výmera bez hodnoty v závislosti nie je chyba výrazu (hodnota sa doplní neskôr)
  return chyba && chyba.kod !== 'bezHodnoty' && chyba.kod !== 'chybaZavislosti' ? chyba : null
}

function sOperaciami(rozpocet: Rozpocet, operacie: Operacia[], pole: 'vymera' | 'vyraz'): NavrhZmeny {
  const v = aplikujDavku(rozpocet, operacie)
  return v.ok ? { ok: true, operacie } : { ok: false, chyba: v.chyba.dovod, pole }
}

/** Jednotka novej výmery: plocha (m²) alebo dĺžka (m, bm – lišty, obvod, potrubie). */
export type JednotkaVymery = 'm2' | 'm' | 'bm'

/** Nová výmera z formulára; `mj` vynechaná = m². */
export type NovaVymera = { nazov: string; odvodena: boolean; hodnota: string; vyraz: string; mj?: JednotkaVymery }

/** Pridanie výmery z formulára (na koniec zoznamu). */
export function navrhNovejVymery(rozpocet: Rozpocet, vstup: NovaVymera): NavrhZmeny {
  const nazov = vstup.nazov.trim()
  if (!nazov) return { ok: false, chyba: 'Zadajte názov výmery, napr. „Plocha kuchyne“.', pole: 'nazov' }
  if (nazov.length > 200) return { ok: false, chyba: 'Názov výmery smie mať najviac 200 znakov.', pole: 'nazov' }
  if (rozpocet.vymery.some((v) => norm(v.nazov.trim()) === norm(nazov))) {
    return { ok: false, chyba: `Výmera „${nazov}“ už v zákazke je.`, pole: 'nazov' }
  }
  const kod = kodZNazvu(nazov, rozpocet.vymery.map((v) => v.kod))
  let hodnota: string | null = null
  let vyraz: string | null = null
  if (vstup.odvodena) {
    vyraz = vstup.vyraz.trim()
    const chyba = chybaVyrazu([...rozpocet.vymery, { kod, nazov, mj: vstup.mj ?? 'm2', poradie: Number.MAX_SAFE_INTEGER, hodnota: null, vyraz }], kod)
    if (chyba) return { ok: false, chyba: chyba.sprava, pozicia: chyba.pozicia, dlzka: chyba.dlzka, pole: 'vyraz' }
  } else if (vstup.hodnota.trim() !== '') {
    const num = parseNum(vstup.hodnota)
    const h = num === null ? null : naPresnost(num, 'vymera')
    if (num === null || h === null || d(num).isNeg() || !vRozsahu(h, 'vymera')) {
      return { ok: false, chyba: 'Hodnota výmery musí byť nezáporné číslo, napr. „12,5“.', pole: 'hodnota' }
    }
    hodnota = h
  }
  return sOperaciami(rozpocet, [{ typ: 'vymera.pridaj', vymera: { kod, nazov, mj: vstup.mj ?? 'm2', hodnota, vyraz } }], 'vyraz')
}

/** Nový výraz odvodenej výmery (rovnaký výraz = žiadna operácia). */
export function navrhVyrazu(rozpocet: Rozpocet, kod: string, text: string): NavrhZmeny {
  const v = rozpocet.vymery.find((x) => x.kod === kod)
  if (!v) return { ok: false, chyba: 'Výmera už v zákazke nie je.', pole: 'vymera' }
  const vyraz = text.trim()
  if (vyraz === v.vyraz) return { ok: true, operacie: [] }
  const chyba = chybaVyrazu(
    rozpocet.vymery.map((x) => (x.kod === kod ? { ...x, vyraz } : x)),
    kod,
  )
  if (chyba) return { ok: false, chyba: chyba.sprava, pozicia: chyba.pozicia, dlzka: chyba.dlzka, pole: 'vyraz' }
  return sOperaciami(rozpocet, [{ typ: 'vymera.uprav', kod, zmeny: { vyraz } }], 'vyraz')
}

/** Odstránenie výmery; použitá výmera sa odstrániť nedá (dôvod ako na karte). */
export function navrhOdstranenia(rozpocet: Rozpocet, kod: string): NavrhZmeny {
  if (!rozpocet.vymery.some((v) => v.kod === kod)) return { ok: false, chyba: 'Výmera už v zákazke nie je.', pole: 'vymera' }
  const dovod = dovodPouzitia(rozpocet, kod)
  if (dovod) return { ok: false, chyba: dovod, pole: 'vymera' }
  return sOperaciami(rozpocet, [{ typ: 'vymera.odstran', kod }], 'vymera')
}

/** Čipy výmer na vloženie do výrazu (krátke názvy ako v dizajne); bez upravovanej výmery. */
export function cipyNaVlozenie(rozpocet: Rozpocet, bez: string | null): { kod: string; text: string }[] {
  return zoradene(rozpocet.vymery)
    .filter((v) => v.kod !== bez)
    .map((v) => {
      const [cast] = castiVyrazu(v.kod, rozpocet.vymery)
      return { kod: v.kod, text: cast?.druh === 'vymera' ? cast.text : v.nazov }
    })
}

// ---------------------------------------------------------------------------------------------------------------
// Krok 2 zákazky (Koncept 3 §4.3): jednoduché polia výmer, bežné výmery, premenovanie, návrat do konfigurátora
// ---------------------------------------------------------------------------------------------------------------

/**
 * Pole jednoduchej mriežky kroku 2: zadaná výmera zákazky, alebo bežná výmera firmy, ktorú zákazka ešte nemá
 * (`bezna` – vznikne až vyplnením hodnoty, s kódom bežnej výmery, aby na ňu sadli väzby cenníka a zostáv).
 */
export type PoleVymery = {
  kod: string
  nazov: string
  /** „m²“, „m“, „bm“ */
  mj: string
  /** hodnota s 2 desatinnými miestami („72,80“); bez hodnoty prázdne */
  hodnota: string
  /** bežná výmera, ktorú zákazka ešte nemá; null = výmera zákazky */
  bezna: BeznaVymera | null
}

/**
 * Bežné výmery pre polia kroku 2 (`poliaVymer`) aj pre ich vyplnenie (`navrhBeznejVymery`) – v pôvodnom poradí iba tie,
 * ktoré zákazka potrebuje alebo už má:
 * - **potrebné** = v `moduly` je zapnutý konfigurátor zákazky bez definície (dynamický – pripnutá definícia alebo
 *   aktívna definícia v Správe – počíta z miestností, výmery nepotrebuje; vypnutý sa neráta) a operandy takto
 *   potrebných odvodených výmer (aj odvodených z odvodených);
 * - výmery, ktoré zákazka **už má** (rovnaký kód), ostávajú – existujúce dáta vyzerajú ako doteraz.
 * Ostatné bežné výmery (napr. výmery vzorového bytu pre konfigurátor, ktorý dnes počíta z miestností) krok 2 neponúkne
 * ani potichu nezaloží; pridať sa dajú vo „Viac výmer a úpravy“.
 */
export function bezneVymeryKroku(
  bezne: readonly BeznaVymera[],
  rozpocet: Pick<Rozpocet, 'moduly' | 'vymery'>,
  konfiguratory: Pick<KonfiguratoryZakazky, 'aktivne'>,
): BeznaVymera[] {
  const moduly = new Set(rozpocet.moduly.filter((m) => m.zapnuty && !jeDynamicky(m, konfiguratory)).map((m) => m.kod))
  const podlaKodu = new Map(bezne.map((b) => [b.kod, b]))
  const fronta = bezne.filter((b) => b.moduly?.some((m) => moduly.has(m))).map((b) => b.kod)
  const potrebne = new Set(fronta)
  // uzáver cez výrazy: operand potrebnej odvodenej je tiež potrebný (iba bežný – iný by sa nezaložil)
  for (let kod = fronta.pop(); kod !== undefined; kod = fronta.pop()) {
    const vyraz = podlaKodu.get(kod)?.vyraz
    if (!vyraz) continue
    for (const o of zavislostiVyrazu(vyraz)) {
      if (podlaKodu.has(o) && !potrebne.has(o)) {
        potrebne.add(o)
        fronta.push(o)
      }
    }
  }
  const maZakazka = new Set(rozpocet.vymery.map((v) => v.kod))
  return bezne.filter((b) => potrebne.has(b.kod) || maZakazka.has(b.kod))
}

/** Zadaná výmera zákazky ako pole (hodnota z enginu, rovnaký tvar ako na karte výmery). */
function poleZakazky(v: Vymera, vysledok: VysledokZakazky): PoleVymery {
  const h = vysledok.vymery.vymery[v.kod]?.hodnota ?? null
  return { kod: v.kod, nazov: v.nazov, mj: mjL(v.mj || 'm2'), hodnota: h === null ? '' : fcislo(h, 2, 2), bezna: null }
}

/**
 * Polia jednoduchej mriežky kroku 2. Zákazka, ktorá má iba bežné výmery (aj prázdna zákazka bez výmer), dostane polia
 * zadaných bežných výmer `bezne` v ich poradí – vyplnené aj zatiaľ prázdne (prázdne nezmiznú, keď sa vyplní prvé);
 * krok 2 sem dáva iba výmery, ktoré zákazka potrebuje alebo má (`bezneVymeryKroku`). Odvodené bežné výmery (s výrazom
 * vzoru) pole nedostanú – vzniknú samy (`navrhBeznejVymery`). Zákazka s vlastnými výmerami dostane iba svoje zadané
 * výmery v poradí zákazky. Odvodené výmery sú v „Viac výmer“.
 */
export function poliaVymer(rozpocet: Rozpocet, vysledok: VysledokZakazky, bezne: readonly BeznaVymera[]): PoleVymery[] {
  const vymery = zoradene(rozpocet.vymery)
  const podlaKodu = new Map(vymery.map((v) => [v.kod, v]))
  const kodyBeznych = new Set(bezne.map((b) => b.kod))
  if (bezne.length === 0 || !vymery.every((v) => kodyBeznych.has(v.kod))) {
    return vymery.filter((v) => v.vyraz === null).map((v) => poleZakazky(v, vysledok))
  }
  const out: PoleVymery[] = []
  for (const b of bezne) {
    const v = podlaKodu.get(b.kod)
    if (!v && b.vyraz) continue
    if (!v) out.push({ kod: b.kod, nazov: b.nazov, mj: mjL(b.mj || 'm2'), hodnota: '', bezna: b })
    else if (v.vyraz === null) out.push(poleZakazky(v, vysledok))
  }
  return out
}

/** Hodnota výmery z textu poľa („12,5“ → „12.5“); prázdny text → null, neplatný → chyba. */
function hodnotaZTextu(text: string): { ok: true; hodnota: string | null } | { ok: false; chyba: string } {
  const t = text.trim()
  if (t === '') return { ok: true, hodnota: null }
  const num = parseNum(t)
  const h = num === null ? null : naPresnost(num, 'vymera')
  if (num === null || h === null || d(num).isNeg() || !vRozsahu(h, 'vymera')) {
    return { ok: false, chyba: 'Hodnota výmery musí byť nezáporné číslo, napr. „12,5“.' }
  }
  return { ok: true, hodnota: h }
}

/**
 * Vyplnenie bežnej výmery, ktorú zákazka ešte nemá: pridá výmeru s kódom, názvom a MJ bežnej výmery za najbližšiu
 * predchádzajúcu bežnú výmeru zákazky (poradie mriežky ostane). Prázdny text = nič; ak ju zákazka medzitým má
 * (zadanú), zmení sa iba hodnota. Odvodená bežná výmera (výraz vzoru) vznikne, hneď ako má zákazka aspoň jeden jej
 * operand: chýbajúce zadané operandy sa založia s hodnotou 0 a odvodená pribudne s výrazom – všetko v tej istej dávke
 * (používateľ odvodené nepočíta; jedno Vrátiť zmenu vráti všetko). Operand, ktorý nie je bežná výmera, ani odvodený
 * operand, ktorý zatiaľ nevznikol, sa nezakladá – takú odvodenú nechá na neskôr.
 */
export function navrhBeznejVymery(rozpocet: Rozpocet, bezna: BeznaVymera, text: string, bezne: readonly BeznaVymera[]): NavrhZmeny {
  const h = hodnotaZTextu(text)
  if (!h.ok) return { ok: false, chyba: h.chyba, pole: 'hodnota' }
  if (h.hodnota === null) return { ok: true, operacie: [] }
  const existujuca = rozpocet.vymery.find((v) => v.kod === bezna.kod)
  if (existujuca) {
    if (existujuca.vyraz !== null) return { ok: false, chyba: `Výmera „${existujuca.nazov}“ je odvodená – jej výraz upravte vo „Viac výmer“.`, pole: 'hodnota' }
    return sOperaciami(rozpocet, [{ typ: 'vymera.uprav', kod: bezna.kod, zmeny: { hodnota: h.hodnota } }], 'vymera')
  }
  const kody = new Set(rozpocet.vymery.map((v) => v.kod))
  const umiestnenie = (kod: string): { za?: string | null } => {
    const i = bezne.findIndex((b) => b.kod === kod)
    return i < 0 ? {} : { za: bezne.slice(0, i).findLast((b) => kody.has(b.kod))?.kod ?? null }
  }
  const operacie: Operacia[] = [
    { typ: 'vymera.pridaj', vymera: { kod: bezna.kod, nazov: bezna.nazov, mj: bezna.mj || 'm2', hodnota: h.hodnota, vyraz: null }, ...umiestnenie(bezna.kod) },
  ]
  kody.add(bezna.kod)
  // odvodené bežné výmery s aspoň jedným operandom v zákazke (aj odvodené z odvodených – kým niečo pribúda)
  const podlaKodu = new Map(bezne.map((b) => [b.kod, b]))
  for (let pribudla = true; pribudla; ) {
    pribudla = false
    for (const b of bezne) {
      if (!b.vyraz || kody.has(b.kod)) continue
      const zavislosti = zavislostiVyrazu(b.vyraz)
      if (!zavislosti.some((k) => kody.has(k))) continue
      const chybajuce = zavislosti.filter((k) => !kody.has(k))
      // chýbajúci operand založíme s nulou iba ako zadanú bežnú výmeru; inak odvodenú zatiaľ nie
      if (!chybajuce.every((k) => podlaKodu.get(k) && !podlaKodu.get(k)?.vyraz)) continue
      for (const k of chybajuce) {
        const o = podlaKodu.get(k) as BeznaVymera
        operacie.push({ typ: 'vymera.pridaj', vymera: { kod: o.kod, nazov: o.nazov, mj: o.mj || 'm2', hodnota: '0', vyraz: null }, ...umiestnenie(o.kod) })
        kody.add(o.kod)
      }
      operacie.push({ typ: 'vymera.pridaj', vymera: { kod: b.kod, nazov: b.nazov, mj: b.mj || 'm2', hodnota: null, vyraz: b.vyraz }, ...umiestnenie(b.kod) })
      kody.add(b.kod)
      pribudla = true
    }
  }
  return sOperaciami(rozpocet, operacie, 'vymera')
}

/** Premenovanie výmery (kód ostáva – väzby a výrazy sa nezmenia); rovnaký názov = žiadna operácia. */
export function navrhPremenovania(rozpocet: Rozpocet, kod: string, text: string): NavrhZmeny {
  const v = rozpocet.vymery.find((x) => x.kod === kod)
  if (!v) return { ok: false, chyba: 'Výmera už v zákazke nie je.', pole: 'vymera' }
  const nazov = text.trim()
  if (!nazov) return { ok: false, chyba: 'Zadajte názov výmery, napr. „Plocha kuchyne“.', pole: 'nazov' }
  if (nazov.length > 200) return { ok: false, chyba: 'Názov výmery smie mať najviac 200 znakov.', pole: 'nazov' }
  if (nazov === v.nazov) return { ok: true, operacie: [] }
  if (rozpocet.vymery.some((x) => x.kod !== kod && norm(x.nazov.trim()) === norm(nazov))) {
    return { ok: false, chyba: `Výmera „${nazov}“ už v zákazke je.`, pole: 'nazov' }
  }
  return sOperaciami(rozpocet, [{ typ: 'vymera.uprav', kod, zmeny: { nazov } }], 'vymera')
}

/** Návrat do konfigurátora z adresy Výmer (`TRASY.vymeryZKonfiguratora`). */
export type NavratDoKonfiguratora = {
  kod: string
  nazov: string
  cislo: number
  /** položka, pri ktorej sa výmera hľadala (späť na ňu s výberom „z výmery“) */
  polozka: string | null
  /** zostava, ktorej panel bol otvorený (otvorí sa znova) */
  zostava: string | null
  /** jednotka novej výmery (formulár „Pridať výmeru“ je hneď otvorený) */
  mj: JednotkaVymery | undefined
}

const JEDNOTKY_VYMERY: readonly string[] = ['m2', 'm', 'bm']

/** Návrat z parametrov adresy (`z`, `polozka`, `zostava`, `mj`); neznámy konfigurátor = bez návratu. */
export function navratZAdresy(p: Pick<URLSearchParams, 'get'> | null): NavratDoKonfiguratora | null {
  const m = modulPodlaKodu(p?.get('z') ?? '')
  if (!m) return null
  const mj = p?.get('mj') ?? ''
  return {
    kod: m.kod,
    nazov: m.nazov,
    cislo: m.cislo,
    polozka: p?.get('polozka') || null,
    zostava: p?.get('zostava') || null,
    mj: JEDNOTKY_VYMERY.includes(mj) ? (mj as JednotkaVymery) : undefined,
  }
}

/** Text bloku návratu: „Späť do konfigurátora 09 … – k položke Obklad“ (zostava „– k zostave“, inak bez dovetku). */
export function textNavratu(n: NavratDoKonfiguratora, rozpocet: Pick<Rozpocet, 'moduly'>): string {
  const zaklad = `Späť do konfigurátora ${String(n.cislo).padStart(2, '0')} ${n.nazov}`
  if (n.zostava) return `${zaklad} – k zostave`
  if (!n.polozka) return zaklad
  const p = rozpocet.moduly.find((m) => m.kod === n.kod)?.polozky.find((x) => x.id === n.polozka)
  return p ? `${zaklad} – k položke ${p.predmet || 'Nová položka'}` : zaklad
}

/**
 * Jedna veta, prečo sa výmery nedajú meniť (verzia alebo rola iba na čítanie); upraviteľná verzia null. `lenCitanie` =
 * používateľ s prístupom iba na čítanie (`ZakazkaShellu.lenCitanie`) – veta ho neposiela robiť novú verziu ani zmeny,
 * ktoré spraviť nemôže (kolo k21 C5, staršia verzia kolo k22 A2); `novsia` = zákazka má novšiu verziu – odoslaná
 * neposiela „urobiť zmeny v novej verzii“ (k najnovšej vedie odkaz pri vete, kolo k22 A2).
 */
export function vetaIbaNaCitanieVymer(rezim: 'uprava' | 'zamknute' | 'stara' | 'iba-citanie', lenCitanie = false, novsia = false): string | null {
  switch (rezim) {
    case 'zamknute':
      if (lenCitanie) return 'Táto verzia je odoslaná. Máte prístup iba na čítanie – výmery nemôžete meniť.'
      if (novsia) return 'Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny sa robia v najnovšej verzii.'
      return 'Táto verzia je odoslaná (uzamknutá), preto sa výmery nedajú meniť. Zmeny urobte v novej verzii.'
    case 'stara':
      if (lenCitanie) return 'Prezeráte staršiu verziu zákazky. Máte prístup iba na čítanie – výmery nemôžete meniť.'
      return 'Prezeráte staršiu verziu zákazky – výmery sa dajú meniť iba v poslednej verzii.'
    case 'iba-citanie':
      return 'Máte prístup iba na čítanie – výmery nemôžete meniť.'
    case 'uprava':
      return null
  }
}
