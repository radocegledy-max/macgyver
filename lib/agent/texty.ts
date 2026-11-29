/**
 * Texty agenta (bez serverových závislostí): kroky skriptu ako čitateľné vety (Správa → Skripty, prehľad pred uložením),
 * výsledok spustenia ľudsky („Pridaných 14 položiek v 3 konfigurátoroch, +4 280,00 €.“) a dôvody preskočenia.
 * Čísla formátuje `lib/kalkulacia/format`, sumy počítal engine.
 */
import type { Cislo } from '@/lib/kalkulacia'
import { d, STO } from '@/lib/kalkulacia/desatinne'
import { eur, fcislo, NB, plural } from '@/lib/kalkulacia/format'
import { najdiDlazdicu, TEXT_MIESTA_VECI } from '@/lib/kalkulacia/konfigurator/volby'
import type { MiestoVeci } from '@/lib/kalkulacia/konfigurator/volby'
import type { DefiniciaKonfiguratora, Dlazdica } from '@/lib/kalkulacia/konfigurator/typy'
import type { PridaneZPrepojenia } from '@/lib/konfigurator/dynamicky/akcie'
import type { KartaPridana, VysledokPrikazuPrac } from '@/lib/konfigurator/dynamicky/prace'
import { vetaPresunu } from '@/lib/konfigurator/dynamicky/pohlad'
import type { KrokSkriptu } from './kroky'
import type { DovodPreskocenia, KusyZoSkriptu, PolozkaVDlazdici, VysledokSpustenia } from './spustenie'

/** Názov konfigurátora podľa kódu (zo zákazky alebo z katalógu modulov); neznámy → kód. */
export type NazovKonfiguratora = (kod: string) => string

/**
 * Dlaždica konfigurátora je vec (zdroj kusy po miestnostiach – kolo k20, C2): „3 veci“ namiesto „3 práce“ v kroku
 * skriptu. Bez nej sa všetky výskyty rátajú ako práce.
 */
export type JeVec = (modul: string, dlazdica: string) => boolean

/**
 * Čo dlaždica konfigurátora je, podľa tvaru definície (kolo k21 C12 – nie podľa kódu modulu): **vec** = zdroj kusy po
 * miestnostiach (k20 C2); **položka** = materiál alebo výrobok – dlaždica konfigurátora, ktorý počíta materiál z prác
 * (má skupinu materiálu k práci, zdroj `zPrace` – 02 Stavba – materiál, aj jeho Ostatný materiál), alebo ktorého riadky
 * nesú údaje výrobku z cenníka (`udajeDoRiadku` – výrobca, dekor, rozmer: 05 Podlaha, 06 – 16, 18); inak **práca** (01,
 * 03, 04, 17). Krok skriptu potom nepíše materiál ako „práce“ („Zvoliť 10 položiek v Stavbe – materiál“).
 */
export type DruhDlazdice = 'praca' | 'vec' | 'polozka'

export function druhDlazdice(definicia: Pick<DefiniciaKonfiguratora, 'udajeDoRiadku' | 'kroky'>, dl: Pick<Dlazdica, 'mnozstvo'>): DruhDlazdice {
  if (dl.mnozstvo.druh === 'kusyVMiestnostiach') return 'vec'
  return jeKonfiguratorVyrobkov(definicia) ? 'polozka' : 'praca'
}

/** Konfigurátor materiálu alebo výrobkov (`druhDlazdice`): skupina materiálu k práci (`zPrace`) alebo údaje výrobku v riadku. */
function jeKonfiguratorVyrobkov(definicia: Pick<DefiniciaKonfiguratora, 'udajeDoRiadku' | 'kroky'>): boolean {
  return definicia.udajeDoRiadku === true || definicia.kroky.some((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].some((x) => x.mnozstvo.druh === 'zPrace'))
}

/** Definícia modulu zákazky: pripnutá revízia modulu, inak aktívna (ako `KonfiguratoryZakazky` rámu). */
function definiciaVZakazke(moduly: readonly { kod: string; konfig: { definiciaId: string } | null }[], k: { definicie: Readonly<Record<string, DefiniciaKonfiguratora>>; aktivne: Readonly<Record<string, string>> }, modul: string): DefiniciaKonfiguratora | undefined {
  const id = moduly.find((m) => m.kod === modul)?.konfig?.definiciaId ?? k.aktivne[modul]
  return id ? k.definicie[id] : undefined
}

/**
 * `JeVec` nad definíciami zákazky (pripnutá revízia modulu, inak aktívna – ako `KonfiguratoryZakazky` rámu); dlaždica,
 * ktorú definícia nemá, nie je vec.
 */
export function jeVecVZakazke(moduly: readonly { kod: string; konfig: { definiciaId: string } | null }[], k: { definicie: Readonly<Record<string, DefiniciaKonfiguratora>>; aktivne: Readonly<Record<string, string>> }): JeVec {
  return (modul, dlazdica) => {
    const definicia = definiciaVZakazke(moduly, k, modul)
    return definicia ? najdiDlazdicu(definicia, dlazdica)?.mnozstvo.druh === 'kusyVMiestnostiach' : false
  }
}

/**
 * Dlaždica konfigurátora zákazky je položka – materiál alebo výrobok, nie práca ani vec (`druhDlazdice`, kolo k21 C12);
 * dlaždica, ktorú definícia nemá, nie je položka.
 */
export function jePolozkaVZakazke(moduly: readonly { kod: string; konfig: { definiciaId: string } | null }[], k: { definicie: Readonly<Record<string, DefiniciaKonfiguratora>>; aktivne: Readonly<Record<string, string>> }): JeVec {
  return (modul, dlazdica) => {
    const definicia = definiciaVZakazke(moduly, k, modul)
    const dl = definicia ? najdiDlazdicu(definicia, dlazdica) : null
    return definicia !== undefined && dl !== null && druhDlazdice(definicia, dl) === 'polozka'
  }
}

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

/**
 * Krok skriptu jednou vetou („Zapnúť konfigurátory: Stavba – práca, Batérie a sanita“, „Zvoliť 19 prác v Stavbe –
 * práca“, „Zvoliť 6 vecí v konfigurátore Elektrospotrebiče“ – kolo k20, C2). `jeVec` = ktoré výskyty sú veci,
 * `jePolozka` = ktoré sú materiál či výrobok („Zvoliť 10 položiek v Stavbe – materiál“ – kolo k21 C12).
 */
export function vetaKroku(k: KrokSkriptu, nazov: NazovKonfiguratora, jeVec?: JeVec, jePolozka?: JeVec): string {
  switch (k.druh) {
    case 'konfiguratory':
      return `Zapnúť ${k.kody.length === 1 ? 'konfigurátor' : 'konfigurátory'}: ${zoznam(k.kody.map(nazov))}`
    case 'zostava':
      return `Pridať zostavu „${k.nazov}“ ${doKonfiguratora(nazov(k.modul))}`
    case 'polozky':
      return `Pridať ${plural(k.polozky.length, 'položku', 'položky', 'položiek')} ${doKonfiguratora(nazov(k.modul))}`
    case 'rychlyStart': {
      if (k.start.druh === 'definicia') return `Rýchly štart „${k.nazov}“ ${vKonfiguratore(nazov(k.modul))}`
      const veci = jeVec ? k.start.vyskyty.filter((v) => jeVec(k.modul, v.dlazdica)).length : 0
      const polozky = jePolozka ? k.start.vyskyty.filter((v) => !jeVec?.(k.modul, v.dlazdica) && jePolozka(k.modul, v.dlazdica)).length : 0
      const prace = k.start.vyskyty.length - veci - polozky
      const casti = [
        ...(prace > 0 ? [plural(prace, 'prácu', 'práce', 'prác')] : []),
        ...(polozky > 0 ? [plural(polozky, 'položku', 'položky', 'položiek')] : []),
        ...(veci > 0 ? [plural(veci, 'vec', 'veci', 'vecí')] : []),
      ]
      return `Zvoliť ${zoznam(casti)} ${vKonfiguratore(nazov(k.modul))}`
    }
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
export function vKonfiguratore(nazov: string): string {
  return /^Stavba(\s|$)/.test(nazov) ? `v ${nazov.replace(/^Stavba/, 'Stavbe')}` : `v konfigurátore ${nazov}`
}

/** Kam sa pridáva (kolo k20, C2): „do Stavby – práca“ (Stavba → do Stavby), iný názov „do konfigurátora Okná“. */
function doKonfiguratora(nazov: string): string {
  return /^Stavba(\s|$)/.test(nazov) ? `do ${nazov.replace(/^Stavba/, 'Stavby')}` : `do konfigurátora ${nazov}`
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

/**
 * Výsledok skriptu v zákazke bez miestností (kolo k20, A3): práce nedostanú množstvo samy po doplnení miestností –
 * rozpočtár ich priradí v konfigurátore (pás „… nemajú miestnosti – Priradiť všetky miestnosti“).
 */
export const VETA_BEZ_MIESTNOSTI = 'Práce sú zatiaľ bez miestností – po doplnení miestností ich v konfigurátore priraďte.'

/** Prvé písmeno malé (začiatok vety ako vedľajšia veta za pomlčkou); skratka („LED pás“) ostáva. */
const malymVeta = (t: string) => (/^\p{Lu}(?!\p{Lu})/u.test(t) ? `${t.charAt(0).toLocaleLowerCase('sk')}${t.slice(1)}` : t)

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
  // kolo k20 (C2): „do Stavby – práca“ / „v konfigurátore Okná“; výskyty vecí ako „veci“, nie „práce“
  const jeden = moduly.length === 1 ? nazov(moduly[0] as string) : null
  const kde = jeden === null ? `v ${moduly.length}${NB}konfigurátoroch` : pocet > 0 ? doKonfiguratora(jeden) : vKonfiguratore(jeden)
  const veci = Math.min(v.veci ?? 0, vyskyty)
  // kolo k21 C12: materiál a výrobky (`druhDlazdice` – položky) nie sú „práce“
  const polozky = Math.min(v.polozky ?? 0, vyskyty - veci)
  const prace = vyskyty - veci - polozky
  const vyber = [...(prace > 0 ? [plural(prace, 'práca', 'práce', 'prác')] : []), ...(veci > 0 ? [plural(veci, 'vec', 'veci', 'vecí')] : [])]
  let hlavna: string
  if (pocet > 0) {
    // položky cenníka a dlaždice-položky v jednom čísle („Pridaných 17 položiek …“ – nie „14 položiek a 3 položky“)
    hlavna = `${pridanych(pocet + polozky)} ${zoznam([plural(pocet + polozky, 'položka', 'položky', 'položiek'), ...vyber])} ${kde}${suma}.`
  } else if (vyskyty > 0) {
    const s = [...(prace > 0 ? [plural(prace, 'práca', 'práce', 'prác')] : []), ...(polozky > 0 ? [plural(polozky, 'položka', 'položky', 'položiek')] : []), ...(veci > 0 ? [plural(veci, 'vec', 'veci', 'vecí')] : [])]
    const prvy = prace > 0 ? prace : polozky > 0 ? polozky : veci
    hlavna = `${prvy === 1 ? 'Zvolená' : prvy <= 4 ? 'Zvolené' : 'Zvolených'} ${zoznam(s)} ${kde}${suma}.`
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
  // kolo k20 (A3): práce bez miestností nedostanú množstvo samy – priradí ich rozpočtár (pás konfigurátora)
  if (v.bezMiestnosti) dalsie.push(VETA_BEZ_MIESTNOSTI)
  // veci (kusy po miestnostiach): kam išli kusy a čo sa nepridalo – pravdivo podľa toho, čo skript spravil
  if (v.veciInde !== null) dalsie.push(`Veci sú pod „${v.veciInde}“, kým zákazka nemá miestnosti – potom ich v konfigurátore presuniete.`)
  // kolo k16: podlaha ako pokládka bez pokládky v 01 – vlastná veta („v Stavbe – práca sa podlaha nekladie“); kolo k20
  // (C10): pokládka v 01 je, ale bez miestností – „plávajúca podlaha v Stavbe – práca zatiaľ nemá miestnosti“
  const vetaBez = (x: VysledokSpustenia['bezMiesta'][number]) => (x.zdroj ? `${malymVeta(x.zdroj.dlazdica)} ${vKonfiguratore(nazov(x.zdroj.modul))} zatiaľ nemá miestnosti.` : x.veta)
  for (const kluc of [...new Set(v.bezMiesta.map((x) => vetaBez(x) ?? x.miesto))]) {
    const tie = v.bezMiesta.filter((x) => (vetaBez(x) ?? x.miesto) === kluc)
    const nazvy = tie.map((x) => x.nazov)
    const veta = vetaBez(tie[0] as (typeof tie)[number])
    dalsie.push(veta ? `Nepridané: ${zoznam(nazvy)} – ${malymVeta(veta)}` : `Nepridané: ${zoznam(nazvy)} – zákazka nemá ${TEXT_MIESTA_VECI[(tie[0] as (typeof tie)[number]).miesto]}.`)
  }
  if (v.zapnute.length > 0) dalsie.push(`${ZAPNUTE}${zoznam(v.zapnute.map(nazov))}.`)
  // kolo k22 (A1, A5): kusy vecí, ktoré nešli tam, kde boli v pôvodnej zákazke, a pôvodné položky, ktoré rieši dlaždica
  const k22 = [...vetyKusovZoSkriptu(v.kusyVeci ?? []), ...vetyVDlazdici(v.vDlazdici ?? [], nazov)]
  dalsie.push(...k22)
  if (k22.length > 0 && v.operacie.length === 0) hlavna = 'Skript nič nepridal.'
  if (hlavna === '') {
    // bez nových položiek a prác: hlavná veta je prvá zmena (prirážka, texty, zapnuté) so zmenou sumy z enginu
    const prva = dalsie.shift() ?? 'Hotovo.'
    hlavna = suma ? prva.replace(/\.$/, `${suma}.`) : prva
  }
  const preskocene = v.preskocene.map((p) => `${p.nazov} – ${textDovodu(p.dovod, p.zdroj === undefined ? undefined : nazov(p.zdroj))}`)
  return { hlavna, dalsie, preskocene }
}

/** Najviac tri názvy, ďalšie počtom („A, B, C a ďalšie 2“). */
const kratkyZoznam = (x: readonly string[]) => (x.length <= 3 ? zoznam(x) : `${x.slice(0, 3).join(', ')} a ďalšie ${x.length - 3}`)

/** „3 miestnosti s oknom“, „3 okná“, inak „3 podľa návrhu „…““ – koľko kusov dá návrh dlaždice v tejto zákazke. */
function textNavrhu(navrh: Extract<KusyZoSkriptu, { druh: 'navrh' }>['navrh'], n: Cislo): string {
  const pocet = Number(n)
  if (navrh.velicina === 'miestnostiSOknom') return plural(pocet, 'miestnosť s oknom', 'miestnosti s oknom', 'miestností s oknom')
  if (navrh.velicina === 'okna') return plural(pocet, 'okno', 'okná', 'okien')
  return `${fcislo(n, 0, 0)} podľa návrhu „${malymVeta(navrh.text)}“`
}

/**
 * Vety kusov vecí zo skriptu (kolo k22 A1, R3): „Šatník v tejto zákazke nie je – vynechané: Šatníková skriňa 1 ks.“
 * (všetky veci tej istej miestnosti v jednej vete), „Radiátor: v skripte 5, tu 3 miestnosti s oknom – dal som 3.“,
 * „Šatníková skriňa: 2 ks som dal na predvolené miesto – ak patria do rôznych miestností, rozdeľte ich v konfigurátore.“
 * Názvy vecí za dvojbodkou (bez zhody rodu – „vynechané“ ako „Nepridané“).
 */
export function vetyKusovZoSkriptu(kusy: readonly KusyZoSkriptu[]): string[] {
  const out: string[] = []
  const chyby = kusy.filter((x): x is Extract<KusyZoSkriptu, { druh: 'chyba' }> => x.druh === 'chyba')
  for (const miestnost of [...new Set(chyby.map((x) => x.miestnost))]) {
    const veci = chyby.filter((x) => x.miestnost === miestnost).map((x) => `${x.vec} ${fcislo(x.kusy, 0, 0)}${NB}ks`)
    out.push(`${miestnost} v tejto zákazke nie je – vynechané: ${veci.join(', ')}.`)
  }
  for (const x of kusy) {
    if (x.druh === 'navrh') out.push(`${x.vec}: v skripte ${fcislo(x.skript, 0, 0)}, tu ${textNavrhu(x.navrh, x.tu)} – dal som ${fcislo(x.tu, 0, 0)}.`)
    else if (x.druh === 'predvolene') out.push(`${x.vec}: ${fcislo(x.kusy, 0, 0)}${NB}ks som dal na predvolené miesto – ak patria do rôznych miestností, rozdeľte ich v konfigurátore.`)
  }
  return out
}

/**
 * Pôvodné položky, ktoré rieši dlaždica (kolo k22 A5, R5): „Montáž a demontáž okna je v dlaždici Montáž – pridajte ju
 * tam.“ (dlaždica už v zákazke: „… – tá už je v zákazke.“), viac položiek jednej dlaždice „A a B sú v dlaždici Montáž –
 * …“, rôzne dlaždice „Pôvodné položky, ktoré riešia dlaždice, som nepridal: A (Montáž), B (Okno) – chýbajúce dlaždice
 * pridajte tam.“ Pri viacerých konfigurátoroch s miestom („… v konfigurátore Okná“).
 */
export function vetyVDlazdici(polozky: readonly PolozkaVDlazdici[], nazov: NazovKonfiguratora): string[] {
  const moduly = [...new Set(polozky.map((x) => x.modul))]
  return moduly.map((modul) => {
    const tie = polozky.filter((x) => x.modul === modul)
    const kde = moduly.length > 1 ? ` ${vKonfiguratore(nazov(modul))}` : ''
    const dlazdice = [...new Set(tie.map((x) => x.dlazdica))]
    const vsetkyZapnute = tie.every((x) => x.zapnuta)
    if (dlazdice.length === 1) return `${kratkyZoznam(tie.map((x) => x.nazov))} ${tie.length === 1 ? 'je' : 'sú'} v dlaždici ${dlazdice[0]}${kde} – ${vsetkyZapnute ? 'tá už je v zákazke' : 'pridajte ju tam'}.`
    return `Pôvodné položky, ktoré riešia dlaždice${kde}, som nepridal: ${kratkyZoznam(tie.map((x) => `${x.nazov} (${x.dlazdica})`))} – ${vsetkyZapnute ? 'tie dlaždice už sú v zákazke' : 'chýbajúce dlaždice pridajte tam'}.`
  })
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
  v: Pick<VysledokPrikazuPrac, 'zapnute' | 'kusy' | 'veci' | 'nerozdelene' | 'chyby' | 'ponechane'> & Partial<Pick<VysledokPrikazuPrac, 'nastavene' | 'nenastavene'>>,
  r: {
    uzZapnute: readonly string[]
    nenajdene: readonly string[]
    nejasne: readonly { cast: string; ids: readonly string[] }[]
    pocetNepouzity?: readonly PocetNepouzity[]
    bezMiesta?: readonly { cast: string }[]
  },
  dlazdice: readonly DlazdicaVety[],
  miestnosti: readonly { kod: string; nazov: string }[],
  inde: string,
): VetyVysledku {
  const dl = (id: string) => dlazdice.find((x) => x.id === id)
  const sKrokom = (x: DlazdicaVety) => `${x.nazov} (${x.krok})`
  const casti: string[] = []
  if (v.veci.length > 0) {
    casti.push(`Pridané: ${v.veci.map((x) => `${x.nazov} – ${kamPribudli(x.pridane, miestnosti, inde)}${x.popis ? ` · ${x.popis}` : ''}${x.novy ? '' : ` (spolu ${fcislo(x.spolu, 0, 0)}${NB}ks)`}`).join('; ')}.`)
  }
  // čísla s jednotkou MJ dlaždice (kolo k17 – „3 hodiny“): nová práca s číslom, zmena „2 → 3 hod“, rovnaké číslo
  for (const x of v.nastavene ?? []) {
    const mj = (n: Cislo) => `${fcislo(n, 0, 2)}${NB}${x.mj}`
    if (x.pred === null) casti.push(`Pridaná práca: ${x.nazov} (${x.krok}) · ${mj(x.po)}.`)
    else if (d(x.pred).eq(x.po)) casti.push(`${x.nazov} už má ${mj(x.po)}.`)
    else casti.push(`${x.nazov}: ${fcislo(x.pred, 0, 2)}${NB}→${NB}${mj(x.po)}.`)
  }
  for (const id of v.nenastavene ?? []) {
    const x = dl(id)
    if (x) casti.push(`„${x.nazov}“ je v zákazke viackrát – číslo zmeníte v konfigurátore.`)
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
    casti.push(
      x.dovod === 'bezNavrhu'
        ? `„${nazov}“: v zákazke nie je miestnosť pre návrh – napíšte, do ktorej miestnosti.`
        : x.dovod === 'inaVolba'
          ? `„${nazov}“ už v zákazke je s inou voľbou – zmeníte ju v konfigurátore.`
          : `„${nazov}“ sa nepodarilo pridať.`,
    )
  }
  if (r.nenajdene.length > 0) casti.push(`Nenašiel som: ${zoznam(r.nenajdene.map((n) => `„${n}“`))}.`)
  for (const n of r.nejasne) {
    const nazvy = n.ids.flatMap((id) => dl(id)?.nazov ?? [])
    casti.push(`Pri „${n.cast}“ neviem, ktorú prácu myslíte: ${nazvy.slice(0, -1).join(', ')} alebo ${nazvy.at(-1)} – napíšte celý názov.`)
  }
  // vec bez miesta bez miestnosti (kolo k15): nič sa nehádá – veta, čo napísať
  for (const b of r.bezMiesta ?? []) casti.push(vetaBezMiesta(b.cast, miestnosti))
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}

// ---------------------------------------------------------------------------------------------------------------
// Mriežka miestností (kolo k15, 04 Elektroinštalácia)
// ---------------------------------------------------------------------------------------------------------------

/** Počet veci jej tvarmi („25 zásuviek“, „3 internetové zásuvky“); bez tvarov „Zásuvky 25 ks“. */
export function pocetVeci(n: number, nazov: string, tvary: readonly [string, string, string] | null): string {
  return tvary ? plural(n, ...tvary) : `${nazov} ${fcislo(String(n), 0, 0)}${NB}ks`
}

/** Názvy miestností podľa kódov (v poradí kódov; neznámy kód sa vynechá). */
function nazvyMiestnosti(kody: readonly string[], miestnosti: readonly { kod: string; nazov: string }[]): string[] {
  return kody.flatMap((kod) => miestnosti.find((m) => m.kod === kod)?.nazov ?? [])
}

/**
 * Vety pravidla „vyplň zvyčajné počty“: „Vyplnené zvyčajné počty: 25 zásuviek, 12 vypínačov, 16 svetiel a 3 internetové
 * zásuvky.“ (menované miestnosti: „Vyplnené zvyčajné počty – Kuchyňa: 7 zásuviek …“), miestnosti, ktoré už niečo mali,
 * ostali; nič na vyplnenie = „Všetky miestnosti už niečo majú.“; miestnosť, ktorú zákazka nemá, a zákazka bez miestností
 * – veta, čo napísať. `miestnosti` = miestnosti zákazky v poradí.
 */
export function vetyZvycajnych(
  v: { pridane: readonly { nazov: string; tvary: readonly [string, string, string] | null; kusy: Cislo }[]; miestnosti: readonly string[]; plne: readonly string[] } | null,
  r: { miestnosti: readonly string[] | null; nenajdene: string | null },
  miestnosti: readonly { kod: string; nazov: string }[],
): VetyVysledku {
  const vety = (hlavna: string, dalsie: string[] = []): VetyVysledku => ({ hlavna, dalsie, preskocene: [] })
  if (miestnosti.length === 0) return vety('Zákazka zatiaľ nemá miestnosti – zvyčajné počty sa dávajú do miestností. Pridajte ich (napríklad „obývačka 4x5“).')
  if (r.nenajdene !== null) return vety(`Miestnosť „${r.nenajdene}“ v zákazke nie je. Miestnosti zákazky: ${zoznam(miestnosti.map((m) => m.nazov))}.`)
  const plne = nazvyMiestnosti(v?.plne ?? [], miestnosti)
  const vetaPlnych = plne.length > 0 ? `${zoznam(plne)} už ${plne.length === 1 ? 'niečo má' : 'niečo majú'} – zvyčajné počty dávam iba do prázdnych miestností, počty zmeníte v mriežke.` : null
  if (!v || v.pridane.length === 0) return vety(vetaPlnych ?? 'Všetky miestnosti už niečo majú.')
  const pocty = zoznam(v.pridane.map((p) => pocetVeci(Number(p.kusy), p.nazov, p.tvary)))
  const kde = r.miestnosti !== null ? ` – ${zoznam(nazvyMiestnosti(v.miestnosti, miestnosti))}` : ''
  const dalsie: string[] = []
  if (vetaPlnych) dalsie.push(vetaPlnych)
  // všetky prázdne: miestnosti, ktoré už niečo mali, ostali, ako sú
  const ostali = r.miestnosti === null ? miestnosti.filter((m) => !v.miestnosti.includes(m.kod)).map((m) => m.nazov) : []
  if (ostali.length > 0 && v.miestnosti.length > 0) dalsie.push(`${zoznam(ostali)} ${ostali.length === 1 ? 'ostala' : 'ostali'}, ako ${ostali.length === 1 ? 'bola' : 'boli'}.`)
  return vety(`Vyplnené zvyčajné počty${kde}: ${pocty}.`, dalsie)
}

/**
 * Otázka čipmi, keď vec bez predvoleného miesta príde bez miestnosti („pridaj 4 zásuvky“, kolo k15): „Kam mám pridať
 * 4 zásuvky?“ a čipy miestností zákazky + „Inde“; čip príkaz zopakuje s miestnosťou („pridaj 4 zásuvky do miestnosti
 * Kuchyňa“, „pridaj 4 zásuvky inde“). Nič sa nehádá ani nemení.
 */
export function otazkaMiesta(cast: string, zvysok: string, miestnosti: readonly { kod: string; nazov: string }[], inde: string): { text: string; volby: { kluc: string; nazov: string; prikaz: string }[] } {
  return {
    text: `Kam mám pridať ${cast}?`,
    volby: [
      ...miestnosti.map((m) => ({ kluc: m.kod, nazov: m.nazov, prikaz: `pridaj ${zvysok} do miestnosti ${m.nazov}` })),
      { kluc: 'inde', nazov: inde, prikaz: `pridaj ${zvysok} inde` },
    ],
  }
}

/**
 * Dlaždica, ktorá sa neráta po miestnostiach, s miestnosťou v príkaze (kolo k22 C4 – „pridaj stavebné púzdro do
 * kuchyne“): „Po miestnostiach sa neráta: Stavebné púzdro pre posuvné dvere – pridal som 1 ks.“; keď ju príkaz nepridal
 * (už v zákazke bola, alebo jej iba pripočítal), „… – miestnosť som vynechal.“ Názov za dvojbodkou – bez zhody slovesa
 * s názvom v množnom čísle („Priečky“), ako „Po miestnostiach sa neráta: …“ pri „odober“.
 */
export function vetaNeratanaPoMiestnostiach(nazov: string, pridane: string | null): string {
  return `Po miestnostiach sa neráta: ${nazov} – ${pridane ? `pridal som ${pridane}` : 'miestnosť som vynechal'}.`
}

/**
 * Vety `vetaNeratanaPoMiestnostiach` k dlaždiciam z rozpoznania (`Rozpoznanie.bezMiestnosti`): `mnozstvo` = množstvo
 * pridanej dlaždice slovami (`mnozstvoBezMiestnosti`), null = príkaz ju nepridal (miestnosť sa iba vynechala).
 */
export function vetyNeratanych(ids: readonly string[] | undefined, dlazdice: readonly DlazdicaVety[], mnozstvo: (id: string) => string | null): string[] {
  return (ids ?? []).flatMap((id) => {
    const x = dlazdice.find((y) => y.id === id)
    return x ? [vetaNeratanaPoMiestnostiach(x.nazov, mnozstvo(id))] : []
  })
}

/** Veta k veci bez miesta v príkaze s ďalšími časťami („pridaj 4 zásuvky a dosku“): pri nej napísať miestnosť. */
export function vetaBezMiesta(cast: string, miestnosti: readonly { nazov: string }[]): string {
  const prva = miestnosti[0]?.nazov
  return `Pri „${cast}“ napíšte, kam ich dať${prva ? ` – napríklad „pridaj ${cast} do miestnosti ${prva}“` : ''}.`
}

// ---------------------------------------------------------------------------------------------------------------
// Karty volieb, prepojenie a odporúčanie (kolo k16, 05 Podlaha – docs/KONFIGURATOR-PODLAHA.md §8.1)
// ---------------------------------------------------------------------------------------------------------------

/** Miestnosti „Obývačka, Spálňa“ podľa kódov v poradí kódov (neznámy kód sa vynechá). */
function miestnostiVety(kody: readonly string[], miestnosti: readonly { kod: string; nazov: string }[]): string {
  return nazvyMiestnosti(kody, miestnosti).join(', ')
}

/**
 * Vety pravidla s kartami („pridaj laminát do obývačky a spálne“, „pridaj podlahu do izieb“): „Pridané: Laminát HOME
 * Classic – Obývačka, Spálňa.“, presun z inej podlahy („Kuchyňa: Vinyl SPC, klik → Laminát HOME Classic.“), čo karta
 * už mala, predvolená karta („Laminát HOME Classic je predvolená voľba – inú vyberiete v konfigurátore.“), návrh „Naraz:“
 * bez miestnosti (`bezPrepojenia` = veta návrhu z iného konfigurátora, ktorý nič nemá), predvolené voľby nových kariet.
 * Nič = „Nič sa nezmenilo.“
 */
export function vetyKariet(
  v: { karty: readonly KartaPridana[]; ponechane: readonly string[] },
  miestnosti: readonly { kod: string; nazov: string }[],
  bezPrepojenia: string | null,
): VetyVysledku {
  const casti: string[] = []
  const pridane = v.karty.filter((x) => x.pridane.length > 0)
  if (pridane.length > 0) casti.push(`Pridané: ${pridane.map((x) => `${x.nazov} – ${miestnostiVety(x.pridane, miestnosti)}`).join('; ')}.`)
  for (const x of v.karty) {
    // presun z inej podlahy – ako oznam obrazovky („Kuchyňa: Vinyl SPC → Laminát HOME Classic“, kolo k21 C3)
    const podlaZdroja = new Map<string, string[]>()
    for (const p of x.presunute) podlaZdroja.set(p.z, [...(podlaZdroja.get(p.z) ?? []), p.kod])
    for (const [z, kody] of podlaZdroja) casti.push(`${zoznam(nazvyMiestnosti(kody, miestnosti))}: ${vetaPresunu(z, x.nazov)}.`)
  }
  for (const x of v.karty) {
    if (x.uz.length === 0 || x.pridane.length > 0) continue
    const nazvy = nazvyMiestnosti(x.uz, miestnosti)
    casti.push(`${zoznam(nazvy)} už ${nazvy.length === 1 ? 'má' : 'majú'} ${x.nazov}.`)
  }
  for (const x of v.karty) if (x.predvolena && x.vyskyt !== null) casti.push(`${x.nazov} je predvolená voľba – inú vyberiete v konfigurátore.`)
  // karty z plôch práce (kolo k17): bez voľnej plochy – veta prečo
  for (const x of v.karty) if (x.bezPlochy) casti.push(x.bezPlochy)
  for (const x of v.karty) {
    if (!x.naraz?.prazdny) continue
    casti.push(x.naraz.prepojenie && bezPrepojenia ? bezPrepojenia : `Pri „${x.naraz.text}“ zákazka nemá žiadnu miestnosť.`)
  }
  if (v.ponechane.length > 0) casti.push(`Predvolené voľby ostali: ${v.ponechane.join(', ')}. Zmeníte ich v konfigurátore.`)
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}

/** Veta ku karte bez miestnosti v príkaze s ďalšími časťami („pridaj laminát a podložku“): pri nej napísať miestnosti. */
export function vetaKartyBezMiesta(cast: string, miestnosti: readonly { nazov: string }[]): string {
  const prva = miestnosti[0]?.nazov
  return `Pri „${cast}“ napíšte miestnosti${prva ? ` – napríklad „pridaj ${cast} do miestnosti ${prva}“` : ''}.`
}

/**
 * Otázka čipmi, keď karta príde bez miestnosti („pridaj laminát“, kolo k16): „Kam mám pridať laminát?“ – čipy
 * miestností zákazky (miestnosť s inou podlahou: „Kuchyňa · vinyl“), ktoré karta ešte nemá, a návrhy „Naraz:“ s počtom
 * („Izby · 3“). Čip príkaz zopakuje s miestnosťou („pridaj laminát do miestnosti Kuchyňa“) alebo návrhom („pridaj
 * laminát pre izby“, `prikazy` – prvý, ktorý pravidlom prejde, vyberie volajúci). Nič sa nehádá ani nemení.
 */
export function otazkaKarty(
  cast: string,
  miestnosti: readonly { kod: string; nazov: string; ina: string | null; uz: boolean }[],
  navrhy: readonly { id: string; text: string; pocet: number }[],
): { text: string; volby: { kluc: string; nazov: string; prikazy: string[] }[] } {
  const malym = (t: string) => (t ? t.charAt(0).toLocaleLowerCase('sk') + t.slice(1) : t)
  return {
    text: `Kam mám pridať ${cast}?`,
    volby: [
      ...miestnosti.filter((m) => !m.uz).map((m) => ({ kluc: m.kod, nazov: m.ina ? `${m.nazov} · ${m.ina}` : m.nazov, prikazy: [`pridaj ${cast} do miestnosti ${m.nazov}`] })),
      ...navrhy.filter((n) => n.pocet > 0).map((n) => ({ kluc: `naraz:${n.id}`, nazov: `${n.text} · ${n.pocet}`, prikazy: [`pridaj ${cast} pre ${malym(n.text)}`, `pridaj ${cast} ${malym(n.text)}`] })),
    ],
  }
}

/**
 * Vety „podlaha ako pokládka“ (pás návrhu z iného konfigurátora, kolo k16): „Ako pokládka v Stavbe – práca: Laminát
 * HOME Classic – Obývačka, Spálňa, Detská izba, Chodba.“ (`uvod` = text návrhu „Naraz:“ podľa prepojenia, inak
 * „Pridané“); nič na pridanie – iný konfigurátor nič nemá (`bezPrepojenia`), alebo všetky tie miestnosti už podlahu majú
 * (`vsetkyMaju`).
 */
export function vetyPrepojenia(
  pridane: readonly { nazov: string; kody: readonly string[] }[],
  miestnosti: readonly { kod: string; nazov: string }[],
  t: { uvod: string | null; veta: string; bezPrepojenia: string },
  dovod: 'bezPrepojenia' | 'vsetkyMaju' | null,
): VetyVysledku {
  const vety = (hlavna: string): VetyVysledku => ({ hlavna, dalsie: [], preskocene: [] })
  if (pridane.length > 0) return vety(`${t.uvod ?? 'Pridané'}: ${pridane.map((p) => `${p.nazov} – ${miestnostiVety(p.kody, miestnosti)}`).join('; ')}.`)
  if (dovod === 'vsetkyMaju') return vety(`${t.veta} – tie miestnosti tu už všetky sú.`)
  return vety(t.bezPrepojenia)
}

/** Vety „pridaj podložku a lišty“ (odporúčanie kroku, kolo k16): „Pridané: Podložka pod podlahu, … .“, čo už bolo. */
export function vetyOdporucania(pridane: readonly string[], uz: readonly string[]): VetyVysledku {
  const casti: string[] = []
  if (pridane.length > 0) casti.push(`Pridané: ${zoznam(pridane)}.`)
  if (uz.length > 0) casti.push(`Už ${uz.length === 1 ? 'je' : 'sú'} v zákazke: ${zoznam(uz)}.`)
  const [hlavna = 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}

// ---------------------------------------------------------------------------------------------------------------
// Rýchly štart z príkazu (kolo k17, U18 – „kúpeľňa so sprchou“, „réžia podľa zákazky“)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Vety frázy rýchleho štartu: „Pridané: Umývadlo, Sprchový kút a WC.“ (dlaždica na kusy s MJ inou než ks aj s číslom
 * – „Osádzanie okien (2 hod)“), pri štarte „Podľa zákazky“ odkiaľ („Podľa zákazky: okná a stavebné práce.“), čo už je
 * („Už je v zákazke: …“) a čo nemalo kam ísť („Nepridané: Radiátor – zákazka nemá miestnosť s oknom.“). Nič na pridanie
 * pri „Podľa zákazky“ = „Už je tu všetko, čo sa k zákazke hodí.“, inak „Nič sa nezmenilo.“ `nepridane` (kolo k18 R3) =
 * veta karty štartu (`vetyNepridania` – aj miestnosť bez označenia šablóny, zákazka bez miestností, iný konfigurátor bez
 * zdroja) – povie sa namiesto viet o veciach bez miesta, aby panel povedal to isté, čo karta.
 */
export function vetyStartu(
  v: { pridane: readonly { nazov: string; mnozstvo: string | null }[]; uz: readonly string[]; bezMiesta: readonly { nazov: string; miesto: MiestoVeci }[]; zdroje: readonly string[]; nepridane?: string | null },
  podlaZakazky: boolean,
): VetyVysledku {
  const casti: string[] = []
  if (v.pridane.length > 0) casti.push(`Pridané: ${zoznam(v.pridane.map((x) => (x.mnozstvo ? `${x.nazov} (${x.mnozstvo})` : x.nazov)))}.`)
  if (v.pridane.length > 0 && v.zdroje.length > 0) casti.push(`Podľa zákazky: ${zoznam([...v.zdroje])}.`)
  if (v.nepridane) casti.push(v.nepridane)
  else {
    for (const miesto of [...new Set(v.bezMiesta.map((x) => x.miesto))]) {
      casti.push(`Nepridané: ${zoznam(v.bezMiesta.filter((x) => x.miesto === miesto).map((x) => x.nazov))} – zákazka nemá ${TEXT_MIESTA_VECI[miesto]}.`)
    }
  }
  if (v.uz.length > 0 && (v.pridane.length > 0 || !podlaZakazky)) casti.push(`Už ${v.uz.length === 1 ? 'je' : 'sú'} v zákazke: ${zoznam([...v.uz])}.`)
  const [hlavna = podlaZakazky ? 'Už je tu všetko, čo sa k zákazke hodí.' : 'Nič sa nezmenilo.', ...dalsie] = casti
  return { hlavna, dalsie, preskocene: [] }
}

/**
 * Vety pásu prepojenia pri veciach (kolo k17, U4 – „predmety podľa zdravotechniky“, tlačidlo súvislosti): „Pridané:
 * Umývadlo – Kúpeľňa; WC závesné – Kúpeľňa, WC 2×.“ (kusy po miestnostiach z prepojenia, „Inde“); nič na pridanie –
 * iný konfigurátor nič nemá (`bezPrepojenia`), alebo tu už je všetko.
 */
export function vetyPrepojeniaVeci(
  pridane: readonly { nazov: string; pridane: readonly PridaneZPrepojenia[] }[],
  miestnosti: readonly { kod: string; nazov: string }[],
  t: { bezPrepojenia: string; inde: string },
  dovod: 'bezPrepojenia' | 'vsetkyMaju' | null,
): VetyVysledku {
  const vety = (hlavna: string): VetyVysledku => ({ hlavna, dalsie: [], preskocene: [] })
  const kam = (p: PridaneZPrepojenia) => {
    const r = p.rozmiestnenie
    if (!r) return miestnostiVety(p.kody, miestnosti)
    const casti = miestnosti.flatMap((m) => {
      const n = r.miestnosti[m.kod]
      return n === undefined ? [] : [d(n).gt(1) ? `${m.nazov} ${fcislo(n, 0, 0)}×` : m.nazov]
    })
    if (d(r.inde).gt(0)) casti.push(d(r.inde).gt(1) ? `${t.inde} ${fcislo(r.inde, 0, 0)}×` : t.inde)
    return casti.join(', ')
  }
  const casti = pridane.flatMap((x) => x.pridane.map((p) => `${x.nazov} – ${kam(p)}`))
  if (casti.length > 0) return vety(`Pridané: ${casti.join('; ')}.`)
  return vety(dovod === 'vsetkyMaju' ? 'Čo je v druhom konfigurátore, tu už všetko je.' : t.bezPrepojenia)
}

/** Nástroj AI, ktorý navrhuje zmenu rozpočtu (`navrhni_prace`, `navrhni_polozky`, `navrhni_moduly` …). */
export const jeNavrhovyNastroj = (nazov: string) => nazov.startsWith('navrhni_')

/** Veta, keď AI navrhovala zmenu, ale návrh nič nezmenil (kolo k19 B8). */
export const VETA_BEZ_ZMENY = 'V rozpočte sa nič nezmenilo.'

/**
 * Odpoveď AI bez návrhu (kolo k19 B8): keď model počas behu volal navrhovací nástroj a výsledok nemá žiadnu operáciu
 * (všetko z návrhu už v rozpočte je alebo sa nedalo pridať), panel povie najprv, že sa nič nezmenilo, a vetu modelu
 * (prečo) pod ňou; bez navrhovacieho nástroja ostáva iba veta modelu (otázka, vysvetlenie). AI sa nemení – iba
 * zobrazenie výsledku.
 */
export function vetyOdpovedeAi(text: string, navrhoval: boolean): VetyVysledku {
  return navrhoval ? { hlavna: VETA_BEZ_ZMENY, dalsie: text.trim() ? [text] : [], preskocene: [] } : { hlavna: text, dalsie: [], preskocene: [] }
}
