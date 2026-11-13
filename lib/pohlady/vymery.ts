/**
 * Pohľad obrazovky Výmery zákazky (Main:211–254, `pageVals` Main:1423–1432, rozbor §3.5) a úpravy výmer
 * nad rámec dizajnu (R10): pridanie, odstránenie a úprava výrazu odvodenej výmery.
 *
 * Čisté funkcie bez Reactu. Hodnoty výmer počíta engine (`vyhodnotVymery`), zmeny sú operácie z lib/operacie.
 */
import type { ChybaVyrazu, Rozpocet, VysledokZakazky, Vymera } from '@/lib/kalkulacia/typy'
import { vyhodnotVymery, zavislostiVyrazu } from '@/lib/kalkulacia/vymery'
import { fcislo, mjL, norm, parseNum, plural } from '@/lib/kalkulacia/format'
import { d } from '@/lib/kalkulacia/desatinne'
import { castiVyrazu, type CastVyrazu } from '@/lib/konfigurator/vymery'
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
  /** „Naviazané položky: 4 (+1 prepísaná)“ (Main:1429 – „prepísaná“ vždy v jednotnom čísle ako v dizajne) */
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
      pocet: 'Naviazané položky: ' + aktivne + (polozky.length > aktivne ? ` (+${polozky.length - aktivne} prepísaná)` : ''),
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
