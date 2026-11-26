/**
 * Texty agenta (bez serverových závislostí): kroky skriptu ako čitateľné vety (Správa → Skripty, prehľad pred uložením),
 * výsledok spustenia ľudsky („Pridaných 14 položiek v 3 konfigurátoroch, +4 280,00 €.“) a dôvody preskočenia.
 * Čísla formátuje `lib/kalkulacia/format`, sumy počítal engine.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { d, STO } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, NB, plural } from '@/lib/kalkulacia/format'
import { TEXT_MIESTA_VECI } from '@/lib/kalkulacia/konfigurator/volby'
import type { VysledokPrikazuPrac } from '@/lib/konfigurator/dynamicky/prace'
import type { KrokSkriptu } from './kroky'
import type { DovodPreskocenia, VysledokSpustenia } from './spustenie'

/** Názov konfigurátora podľa kódu (zo zákazky alebo z katalógu modulov); neznámy → kód. */
export type NazovKonfiguratora = (kod: string) => string

/** Percentá bez zbytočných desatinných miest: 0.25 → „25 %“, 0.125 → „12,5 %“. */
export function percenta(x: Cislo): string {
  return `${fcislo(d(x).times(STO), 0, 2)}${NB}%`
}

/** Zoznam „A, B a C“. */
export function zoznam(casti: readonly string[]): string {
  if (casti.length <= 1) return casti[0] ?? ''
  return `${casti.slice(0, -1).join(', ')} a ${casti.at(-1)}`
}

const POLIA_TEXTOV = { poznamky: 'poznámky', termin: 'termín', platby: 'splátky' } as const

/** Krok skriptu jednou vetou („Zapnúť konfigurátory: Stavba – práca, Batérie a sanita“). */
export function vetaKroku(k: KrokSkriptu, nazov: NazovKonfiguratora): string {
  switch (k.druh) {
    case 'konfiguratory':
      return `Zapnúť ${k.kody.length === 1 ? 'konfigurátor' : 'konfigurátory'}: ${zoznam(k.kody.map(nazov))}`
    case 'zostava':
      return `Pridať zostavu „${k.nazov}“ do ${nazov(k.modul)}`
    case 'polozky':
      return `Pridať ${plural(k.polozky.length, 'položku', 'položky', 'položiek')} do ${nazov(k.modul)}`
    case 'rychlyStart':
      return k.start.druh === 'definicia'
        ? `Rýchly štart „${k.nazov}“ v ${nazov(k.modul)}`
        : `Zvoliť ${plural(k.start.vyskyty.length, 'prácu', 'práce', 'prác')} v ${nazov(k.modul)}`
    case 'prirazka':
      return `Prirážka ${nazov(k.modul)}: ${percenta(k.prirazka)}`
    case 'texty': {
      const polia = (['poznamky', 'termin', 'platby'] as const).filter((p) => k[p] !== undefined).map((p) => POLIA_TEXTOV[p])
      return `Texty ${nazov(k.modul)}: ${zoznam(polia)}`
    }
  }
}

/** Pridaná / pridané / pridaných podľa počtu. */
function pridanych(n: number): string {
  return n === 1 ? 'Pridaná' : n >= 2 && n <= 4 ? 'Pridané' : 'Pridaných'
}

/** Miesto v konfigurátore: „v Stavbe – práca“ (Stavba → v Stavbe), iný názov „v konfigurátore Okná“. */
function vKonfiguratore(nazov: string): string {
  return /^Stavba(\s|$)/.test(nazov) ? `v ${nazov.replace(/^Stavba/, 'Stavbe')}` : `v konfigurátore ${nazov}`
}

/** Dôvod preskočenia ako vedľajšia veta; `zdroj` = názov zdrojového konfigurátora pri dôvode `bezPrace`. */
export function textDovodu(d: DovodPreskocenia, zdroj?: string): string {
  switch (d) {
    case 'bezPrace':
      return zdroj ? `práca ${vKonfiguratore(zdroj)} nie je` : 'práca, z ktorej sa materiál počíta, v zákazke nie je'
    case 'uzVZakazke':
      return 'už v zákazke je'
    case 'archivovana':
      return 'položka cenníka je archivovaná'
    case 'mimoKonfiguratora':
      return 'položka už nie je v cenníku tohto konfigurátora'
    case 'neznamyKonfigurator':
      return 'konfigurátor v zákazke nie je'
    case 'zostavaNeexistuje':
      return 'zostava už neexistuje'
    case 'bezDefinicie':
      return 'konfigurátor nemá dlaždice a voľby'
    case 'rychlyStartNeexistuje':
      return 'rýchly štart už neexistuje'
    case 'dlazdicaUzMaVyskyt':
      return 'práca už je zvolená – skript ju nemení'
    case 'materialUzPridany':
      return 'materiál už je pridaný – skript ho nemení'
  }
}

/** Začiatok vety o zapnutých konfigurátoroch (hláška na kroku 1 ju vynechá – výber je tam vidieť). */
export const ZAPNUTE = 'Zapnuté: '

export type VetyVysledku = {
  /** hlavná veta („Pridaných 14 položiek v 3 konfigurátoroch, +4 280,00 €.“) */
  hlavna: string
  /** ďalšie vety (zapnuté, prirážky, texty, čakajúce výmery) */
  dalsie: string[]
  /** preskočené položky a kroky s dôvodom */
  preskocene: string[]
}

/**
 * Výsledok spustenia ľudsky. `rozdielPredaja` = zmena predaja zákazky bez DPH z enginu (`rozdielDavky`); null = bez
 * zmeny súčtu (napr. iba zapnutie). Nič nepribudlo → „Skript nič nepridal – všetko už v zákazke je.“
 */
export function vetyVysledku(v: VysledokSpustenia, nazov: NazovKonfiguratora, rozdielPredaja: Cislo | null): VetyVysledku {
  const pocet = v.pridane.reduce((n, x) => n + x.pocet, 0)
  const vyskyty = v.vyskyty.reduce((n, x) => n + x.pocet, 0)
  const suma = rozdielPredaja !== null && !d(rozdielPredaja).isZero() ? `, ${d(rozdielPredaja).isNeg() ? '−' : '+'}${eur(d(rozdielPredaja).abs().toString())}` : ''
  const moduly = [...new Set([...v.pridane.map((x) => x.modul), ...v.vyskyty.map((x) => x.modul)])]
  const kde = moduly.length === 1 ? `do ${nazov(moduly[0] as string)}` : `v ${moduly.length}${NB}konfigurátoroch`
  const prace = plural(vyskyty, 'práca', 'práce', 'prác')
  let hlavna: string
  if (pocet > 0) {
    hlavna = `${pridanych(pocet)} ${plural(pocet, 'položka', 'položky', 'položiek')}${vyskyty > 0 ? ` a ${prace}` : ''} ${kde}${suma}.`
  } else if (vyskyty > 0) {
    hlavna = `${vyskyty === 1 ? 'Zvolená' : vyskyty <= 4 ? 'Zvolené' : 'Zvolených'} ${prace} ${kde}${suma}.`
  } else if (v.operacie.length > 0) {
    hlavna = '' // doplní sa prvou vetou o zmene nižšie (zapnuté konfigurátory, prirážka, texty)
  } else {
    hlavna = 'Skript nič nepridal – všetko už v zákazke je.'
  }
  // poradie podľa dôležitosti: čo sa zmenilo inak než pridaním, čo treba doplniť, nakoniec zapnuté konfigurátory
  const dalsie: string[] = []
  for (const p of v.prirazky) dalsie.push(`Prirážka ${nazov(p.modul)}: ${percenta(p.pred)} → ${percenta(p.po)}.`)
  for (const t of v.texty) dalsie.push(`Texty ${nazov(t.modul)}: ${zoznam(t.polia.map((x) => POLIA_TEXTOV[x]))}.`)
  for (const c of v.cakajuNaVymery) {
    dalsie.push(`Doplňte výmeru „${c.nazov}“ – ${plural(c.polozky, 'položka na ňu čaká', 'položky na ňu čakajú', 'položiek na ňu čaká')}.`)
  }
  if (v.bezMnozstva > 0) dalsie.push(`${plural(v.bezMnozstva, 'položka je', 'položky sú', 'položiek je')} bez množstva – doplňte ho v konfigurátore.`)
  if (v.bezMiestnosti) dalsie.push('Práce dostanú množstvo, keď vo Výmerach doplníte miestnosti.')
  // veci (kusy po miestnostiach): kam išli kusy a čo sa nepridalo – pravdivo podľa toho, čo skript spravil
  if (v.veciInde !== null) dalsie.push(`Veci sú pod „${v.veciInde}“, kým zákazka nemá miestnosti – potom ich v konfigurátore presuniete.`)
  for (const miesto of [...new Set(v.bezMiesta.map((x) => x.miesto))]) {
    const nazvy = v.bezMiesta.filter((x) => x.miesto === miesto).map((x) => x.nazov)
    dalsie.push(`Nepridané: ${zoznam(nazvy)} – zákazka nemá ${TEXT_MIESTA_VECI[miesto]}.`)
  }
  if (v.zapnute.length > 0) dalsie.push(`${ZAPNUTE}${zoznam(v.zapnute.map(nazov))}.`)
  if (hlavna === '') {
    // bez nových položiek a prác: hlavná veta je prvá zmena (prirážka, texty, zapnuté) so zmenou sumy z enginu
    const prva = dalsie.shift() ?? 'Hotovo.'
    hlavna = suma ? prva.replace(/\.$/, `${suma}.`) : prva
  }
  const preskocene = v.preskocene.map((p) => `${p.nazov} – ${textDovodu(p.dovod, p.zdroj === undefined ? undefined : nazov(p.zdroj))}`)
  return { hlavna, dalsie, preskocene }
}

/** Krátky súhrn preskočených („2 položky sa preskočili“) pre jeden riadok. */
export function textPreskocenych(n: number): string {
  return plural(n, 'vec sa preskočila', 'veci sa preskočili', 'vecí sa preskočilo')
}

// ---------------------------------------------------------------------------------------------------------------
// Pravidlo „pridaj <vec>“ (kolo k14)
// ---------------------------------------------------------------------------------------------------------------

/** Dlaždica vo vete: id, názov a krok („Radiátor (Kúrenie)“). */
type DlazdicaVety = { id: string; nazov: string; krok: string }

/** Počet, ktorý pravidlo nepoužilo (dlaždica sa nepočíta na kusy / kusová už je v zákazke). */
type PocetNepouzity = { id: string; dovod: 'nieKusy' | 'zapnuta' }

/** Vety o počte, ktorý pravidlo nepoužilo („pridaj 2 maľby“). */
export function vetyPoctu(nepouzity: readonly PocetNepouzity[], dlazdice: readonly DlazdicaVety[]): string[] {
  return nepouzity.flatMap((x) => {
    const d = dlazdice.find((y) => y.id === x.id)
    if (!d) return []
    return x.dovod === 'nieKusy' ? `Počet pri „${d.nazov}“ som nepoužil – množstvo sa tam ráta inak než na kusy.` : `Počet pri „${d.nazov}“ som nezmenil – zmeníte ho v konfigurátore.`
  })
}

/** Kam kusy pribudli: „Obývačka, Kuchyňa, Spálňa“, „Kúpeľňa 2×“, „Inde“ (všetky miesta, v poradí miestností). */
function kamPribudli(pridane: VysledokPrikazuPrac['veci'][number]['pridane'], miestnosti: readonly { kod: string; nazov: string }[], inde: string): string {
  return pridane
    .map((x) => {
      const nazov = x.kod === null ? inde : (miestnosti.find((m) => m.kod === x.kod)?.nazov ?? inde)
      return d(x.kusy).gt(1) ? `${nazov} ${fcislo(x.kusy, 0, 0)}×` : nazov
    })
    .join(', ')
}

/**
 * Vety pravidla „pridaj <vec>“ s počtom a miestnosťou: „Pridané: Radiátor – Obývačka, Kuchyňa, Spálňa, Detská izba.“
 * (do existujúceho výskytu „… (spolu 2 ks)“), pridané práce („Pridaná práca: Presun meračov (Rozvody) · 2 ks.“),
 * predvolené voľby nových výskytov, už zapnuté, nepoužitý alebo nerozdelený počet, nenájdené a nejasné časti.
 * `inde` = názov miesta bez miestnosti z definície („Inde“).
 */
export function vetyVeci(
  v: Pick<VysledokPrikazuPrac, 'zapnute' | 'kusy' | 'veci' | 'nerozdelene' | 'chyby' | 'ponechane'>,
  r: { uzZapnute: readonly string[]; nenajdene: readonly string[]; nejasne: readonly { cast: string; ids: readonly string[] }[]; pocetNepouzity?: readonly PocetNepouzity[] },
  dlazdice: readonly DlazdicaVety[],
  miestnosti: readonly { kod: string; nazov: string }[],
  inde: string,
): VetyVysledku {
  const dl = (id: string) => dlazdice.find((x) => x.id === id)
  const sKrokom = (x: DlazdicaVety) => `${x.nazov} (${x.krok})`
  const casti: string[] = []
  if (v.veci.length > 0) {
    casti.push(`Pridané: ${v.veci.map((x) => `${x.nazov} – ${kamPribudli(x.pridane, miestnosti, inde)}${x.novy ? '' : ` (spolu ${fcislo(x.spolu, 0, 0)}${NB}ks)`}`).join('; ')}.`)
  }
  const prace = v.zapnute.flatMap((id) => {
    const x = dl(id)
    if (!x) return []
    const kusy = v.kusy.find((y) => y.id === id)
    return [`${sKrokom(x)}${kusy ? ` · ${fcislo(kusy.kusy, 0, 0)}${NB}ks` : ''}`]
  })
  if (prace.length > 0) casti.push(`${prace.length === 1 ? 'Pridaná práca' : 'Pridané práce'}: ${zoznam(prace)}.`)
  if (v.ponechane.length > 0) casti.push(`Predvolené voľby ostali: ${v.ponechane.join(', ')}. Zmeníte ich v konfigurátore.`)
  const uz = r.uzZapnute.flatMap((id) => dl(id) ?? [])
  if (uz.length > 0) casti.push(`Už ${uz.length === 1 ? 'je' : 'sú'} v zákazke: ${zoznam(uz.map(sKrokom))}.`)
  casti.push(...vetyPoctu(r.pocetNepouzity ?? [], dlazdice))
  for (const x of v.nerozdelene) {
    casti.push(`${plural(x.pocet, 'kus', 'kusy', 'kusov')} „${dl(x.id)?.nazov ?? x.id}“ neviem rovnako rozdeliť do ${plural(x.miestnosti, 'miestnosti', 'miestností', 'miestností')} – napíšte počet pre každú miestnosť zvlášť.`)
  }
  for (const x of v.chyby) {
    const nazov = dl(x.id)?.nazov ?? x.id
    casti.push(x.dovod === 'bezNavrhu' ? `„${nazov}“: v zákazke nie je miestnosť pre návrh – napíšte, do ktorej miestnosti.` : `„${nazov}“ sa nepodarilo pridať.`)
  }
  if (r.nenajdene.length > 0) casti.push(`Nenašiel som: ${zoznam(r.nenajdene.map((n) => `„${n}“`))}.`)
  for (const n of r.nejasne) {
    const nazvy = n.ids.flatMap((id) => dl(id)?.nazov ?? [])
    casti.push(`Pri „${n.cast}“ neviem, ktorú prácu myslíte: ${nazvy.slice(0, -1).join(', ')} alebo ${nazvy.at(-1)} – napíšte celý názov.`)
  }
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}
