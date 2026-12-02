/**
 * Obrazovky agenta (docs/AGENT.md §4, §6): ktorá obrazovka je otvorená, zástupný text poľa „Čo mám spraviť?“, tri
 * príklady pod prázdnym poľom (najprv názvy skriptov firmy, potom pravidlá obrazovky – nič napevno podľa vzorového
 * bytu) a ciele prechodov podľa roly. Čisté funkcie bez Reactu.
 */
import type { Rola } from '@/lib/auth/role'
import { TRASY } from '@/lib/moduly'
import { rozpoznajPrikaz, type CielPrechodu, type KontextPrikazu, type ObrazovkaAgenta } from './prikaz'

/** Trasa Správy → Agent (záložka v adrese). */
export const TRASA_AGENTA = '/sprava/agent'
export type ZalozkaAgenta = 'skripty' | 'zvyklosti' | 'ai'
export const trasaAgenta = (zalozka: ZalozkaAgenta = 'skripty') => (zalozka === 'skripty' ? TRASA_AGENTA : `${TRASA_AGENTA}?zalozka=${zalozka}`)

/** Obrazovka podľa trasy (rám aplikácie). */
export function obrazovkaZCesty(cesta: string): ObrazovkaAgenta {
  if (cesta === TRASY.dashboard || cesta === TRASY.zakazky) return 'zakazky'
  if (cesta.startsWith(`${TRASY.zakazky}/`)) return 'zakazka'
  if (cesta === TRASY.konfiguratory) return 'konfiguratory'
  if (cesta === TRASY.vymery) return 'vymery'
  if (cesta.startsWith('/modul/')) return 'skladanie'
  if (cesta === TRASY.ponuka || cesta.startsWith(`${TRASY.ponuka}/`)) return 'ponuka'
  if (cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)) return 'sprava'
  if (cesta === TRASY.ucet) return 'ucet'
  return 'ina'
}

/** Id zákazky z adresy jej detailu (`/zakazky/<id>`), inak null. */
export function zakazkaZCesty(cesta: string): string | null {
  return /^\/zakazky\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i.exec(cesta)?.[1] ?? null
}

/** Obrazovka kroku zákazky (1 – 4) – tam pracujú konfigurátory, miestnosti a skripty nad zákazkou. */
export function jeObrazovkaZakazky(o: ObrazovkaAgenta): boolean {
  return o === 'konfiguratory' || o === 'vymery' || o === 'skladanie' || o === 'ponuka'
}

/** Zástupný príklad „otvor <číslo>“ – doplní sa číslo naposledy zmenenej zákazky firmy (bez nej sa vynechá). */
const OTVOR = 'otvor {cislo}'
/** Zástupný príklad „pridaj <práca>“ – skutočná dlaždica otvoreného dynamického konfigurátora (bez nej sa vynechá). */
const PRACA = 'pridaj {praca}'

/**
 * Príklad pravidla obrazovky. `upravy` = mení zákazku alebo dáta (Čitateľ a odoslaná verzia ho nedostanú),
 * `zakazka` = potrebuje aktívnu zákazku, `detail` = potrebuje zákazku z detailu (`/zakazky/<id>`), `ukazka` = miesto pre
 * ukážkový príkaz otvoreného konfigurátora, `text` = text pre klienta (v paneli Ponuky má vlastnú časť).
 */
type PrikladObrazovky = { text: string; upravy?: true; zakazka?: true; detail?: true; ukazka?: true; textPonuky?: true }

/** Príklady pravidiel obrazovky (bez skriptov) – krátke, aby sa zmestili do čipu; prvé tri, ktoré obrazovka pustí. */
const PRAVIDLA_OBRAZOVKY: Record<ObrazovkaAgenta, readonly PrikladObrazovky[]> = {
  zakazky: [{ text: 'nová zákazka Byt Nováková', upravy: true }, { text: OTVOR }, { text: 'cenník' }],
  zakazka: [{ text: 'ponuka', detail: true }, { text: 'výmery', detail: true }, { text: 'zákazky' }],
  konfiguratory: [
    { text: 'zapni podlahy a elektro', upravy: true, zakazka: true },
    { text: 'výmery', zakazka: true },
    { text: 'ponuka', zakazka: true },
  ],
  vymery: [
    { text: 'obývačka 4x5, kúpeľňa 2x2,5', upravy: true, zakazka: true },
    { text: 'spálňa 4x3,5, výška 2,6', upravy: true, zakazka: true },
    { text: 'ponuka', zakazka: true },
  ],
  skladanie: [
    { text: 'zaokrúhli predaj na 9 000 €', upravy: true, zakazka: true, ukazka: true },
    { text: PRACA, upravy: true, zakazka: true },
    { text: 'zapni podlahy', upravy: true, zakazka: true },
    { text: 'ponuka', zakazka: true },
  ],
  ponuka: [
    { text: 'text ponuky', upravy: true, zakazka: true, textPonuky: true },
    { text: 'e-mail klientovi', upravy: true, zakazka: true, textPonuky: true },
    { text: 'výmery', zakazka: true },
    { text: 'zapni podlahy', upravy: true, zakazka: true },
  ],
  sprava: [{ text: 'skripty' }, { text: 'cenník' }, { text: 'zákazky' }],
  ucet: [{ text: 'zákazky' }, { text: 'cenník' }, { text: 'skripty' }],
  ina: [{ text: 'zákazky' }, { text: 'cenník' }, { text: 'skripty' }],
}

export type KontextPrikladov = {
  rola: Rola
  /** je aktívna zákazka a obrazovka je jej krokom (konfigurátory, miestnosti, skripty nad zákazkou) */
  vZakazke: boolean
  /** skripty, ktoré rola smie spúšťať (Čitateľ žiadne) */
  skripty?: readonly { nazov: string }[]
  /** dnešný ukážkový príkaz otvoreného konfigurátora (Skladanie) */
  ukazkaKonfiguratora?: string | null
  /** číslo naposledy zmenenej zákazky firmy (príklad „otvor <číslo>“) */
  cisloZakazky?: string | null
  /** id zákazky z detailu (`zakazkaZCesty`) – na detaile „ponuka“ a „výmery“ zákazku otvoria */
  detailZakazky?: string | null
  /** zákazku teraz nemožno meniť (odoslaná verzia, prístup len na čítanie) – ako pri Čitateľovi */
  lenCitanie?: boolean
  /** panel Ponuky má texty pre klienta vlastnou časťou – príklady ich neopakujú */
  bezTextovPonuky?: boolean
  /**
   * príkaz „pridaj <práca>“ so skutočnou dlaždicou otvoreného dynamického konfigurátora (Skladanie, kolo k11 –
   * `prikladPrace`); null / vynechané = príklad nie je
   */
  pracaKonfiguratora?: string | null
  /**
   * príklad, na ktorý by sa panel na tejto obrazovke musel spýtať (v Skladaní dynamického konfigurátora sedí „zapni
   * podlahy“ na prácu aj na konfigurátor) – vynechá sa, príklad má niečo spraviť rovno
   */
  nejednoznacny?: (text: string) => boolean
  /**
   * kolo k19 (C2): kontext príkazu zákazky (konfigurátory a ich zapnutie) – príklad „zapni …“, ktorý by nič nespravil
   * (konfigurátor je už zapnutý – „Už zapnutý: Podlaha.“), sa nahradí zapnutím iného, vypnutého (`prikladZapnutia`),
   * alebo vynechá
   */
  prikaz?: KontextPrikazu
}

/**
 * „zapni …“, ktoré by nič nespravilo (kolo k19 C2): príkaz sedí na konfigurátory jednoznačne a všetky, ktoré zapína, sú
 * už zapnuté (a ktoré vypína, už vypnuté).
 */
export function zapnutieNicNespravi(text: string, k: KontextPrikazu): boolean {
  const r = rozpoznajPrikaz(text, k)
  if (r.druh !== 'konfiguratory' || r.nejasne.length + r.nenajdene.length > 0) return false
  const zapnuty = (kod: string) => k.konfiguratory.find((x) => x.kod === kod)?.zapnuty === true
  return r.zapnut.every(zapnuty) && r.vypnut.every((kod) => !zapnuty(kod))
}

/**
 * Príklad „zapni <konfigurátor>“ s vypnutým konfigurátorom zákazky (kolo k19 C2): prvý vypnutý s jednoslovným názvom,
 * ktorý sa vo 4. páde nemení (nie ženský rod na -a – „zapni okná“, „zapni dvere“, nie „zapni podlaha“) a ktorý príkaz
 * naozaj zapne – jednoznačne a ako konfigurátor (nie práca ani otázka); inak null.
 */
export function prikladZapnutia(k: KontextPrikazu): string | null {
  for (const x of k.konfiguratory) {
    if (x.zapnuty || x.nazov.trim().split(/\s+/).length !== 1 || /a$/i.test(x.nazov.trim())) continue
    const text = `zapni ${x.nazov.trim().toLocaleLowerCase('sk')}`
    const r = rozpoznajPrikaz(text, k)
    if (r.druh === 'konfiguratory' && r.zapnut.length === 1 && r.zapnut[0] === x.kod && r.nejasne.length + r.nenajdene.length + r.vypnut.length === 0) return text
  }
  return null
}

/**
 * Tri príklady pod prázdnym poľom: najviac dva skripty firmy (na obrazovkách, kde skript ide spustiť), zvyšok
 * pravidlá obrazovky. Každý príklad na danej obrazovke a pre danú rolu naozaj niečo spraví: bez aktívnej zákazky
 * nie sú príklady kroku zákazky, Čitateľ (a odoslaná verzia) nedostane príklad, ktorý mení dáta, na detaile zákazky
 * „ponuka“ a „výmery“ iba s jej id; „zapni …“ pri už zapnutom konfigurátore sa nahradí vypnutým (kolo k19 C2).
 */
export function prikladyObrazovky(o: ObrazovkaAgenta, k: KontextPrikladov): string[] {
  const upravy = k.rola !== 'citatel' && !k.lenCitanie
  const skripty = upravy && (o === 'zakazky' || (jeObrazovkaZakazky(o) && k.vZakazke)) ? (k.skripty ?? []).slice(0, 2).map((s) => s.nazov) : []
  const pravidla = PRAVIDLA_OBRAZOVKY[o]
    .filter(
      (p) =>
        (upravy || !p.upravy) &&
        (k.vZakazke || !p.zakazka) &&
        (Boolean(k.detailZakazky) || !p.detail) &&
        !(k.bezTextovPonuky && p.textPonuky) &&
        // Správa → Agent vidí iba Admin, cenník nevidí Čitateľ
        !(p.text === 'skripty' && k.rola !== 'admin') &&
        !(p.text === 'cenník' && k.rola === 'citatel'),
    )
    .flatMap((p) => {
      if (p.text === OTVOR) return k.cisloZakazky ? [`otvor ${k.cisloZakazky}`] : []
      if (p.text === PRACA) return k.pracaKonfiguratora ? [k.pracaKonfiguratora] : []
      // „zapni podlahy“ pri zapnutej Podlahe nič nespraví – iný vypnutý konfigurátor, alebo nič (kolo k19 C2); v Skladaní
      // 05 je „podlahy“ jeho vlastná dlaždica – príkaz by sa pýtal na miestnosti, nie zapol konfigurátor (kolo k21 C2)
      if (k.prikaz && p.text.startsWith('zapni ') && (zapnutieNicNespravi(p.text, k.prikaz) || rozpoznajPrikaz(p.text, k.prikaz).druh === 'dlazdice')) {
        const ina = prikladZapnutia(k.prikaz)
        return ina ? [ina] : []
      }
      return [p.ukazka && k.ukazkaKonfiguratora ? k.ukazkaKonfiguratora : p.text]
    })
    .filter((text) => !k.nejednoznacny?.(text))
  return [...new Set([...skripty, ...pravidla])].slice(0, 3)
}

/** Zástupný text poľa podľa obrazovky – prvý príklad („Napríklad „zapni podlahy a elektro““). */
export function zastupnyText(priklady: readonly string[]): string {
  const prvy = priklady[0]
  return prvy ? `Napríklad „${prvy}“` : 'Čo mám spraviť?'
}

/** Slová prechodov na kroky zákazky (aj z detailu zákazky). */
const SLOVA_KONFIGURATOROV = ['konfiguratory', 'krok 1', '1', 'vyber konfiguratorov']
const SLOVA_VYMER = ['vymery', 'vymeru', 'krok 2', '2', 'miestnosti']
const SLOVA_PONUKY = ['ponuka', 'ponuku', 'krok 4', '4', 'nahlad ponuky']

/**
 * Ciele prechodov („ponuka“, „cenník“, „skripty“ …) podľa roly; kroky zákazky iba pri aktívnej zákazke (Skladanie =
 * prvý zapnutý konfigurátor). Na detaile zákazky (`detailZakazky` = jej id, bez aktívnej zákazky v kroku) zákazku
 * otvoria – Konfigurátory, Výmery a Ponuka cez `TRASY.otvoritZakazku`. Slová sú bez diakritiky (porovnáva sa
 * normalizovaný text).
 */
export function cielePrechodov(rola: Rola, zakazka: { prvyKonfigurator: string | null } | null, detailZakazky: string | null = null): CielPrechodu[] {
  const out: CielPrechodu[] = [{ kluc: 'zakazky', nazov: 'Zákazky', href: TRASY.zakazky, slova: ['zakazky', 'prehlad zakaziek', 'zoznam zakaziek', 'vsetky zakazky'] }]
  if (!zakazka && detailZakazky) {
    out.push(
      { kluc: 'konfiguratory', nazov: 'Konfigurátory', href: TRASY.otvoritZakazku(detailZakazky), slova: SLOVA_KONFIGURATOROV },
      { kluc: 'vymery', nazov: 'Výmery', href: TRASY.otvoritZakazku(detailZakazky, { ciel: 'vymery' }), slova: SLOVA_VYMER },
      { kluc: 'ponuka', nazov: 'Ponuka', href: TRASY.otvoritZakazku(detailZakazky, { ciel: 'ponuka' }), slova: SLOVA_PONUKY },
    )
  }
  if (zakazka) {
    out.push(
      { kluc: 'konfiguratory', nazov: 'Konfigurátory', href: TRASY.konfiguratory, slova: SLOVA_KONFIGURATOROV },
      { kluc: 'vymery', nazov: 'Výmery', href: TRASY.vymery, slova: SLOVA_VYMER },
      ...(zakazka.prvyKonfigurator
        ? [{ kluc: 'skladanie', nazov: 'Skladanie', href: TRASY.modul(zakazka.prvyKonfigurator), slova: ['skladanie', 'krok 3', '3'] }]
        : []),
      { kluc: 'ponuka', nazov: 'Ponuka', href: TRASY.ponuka, slova: SLOVA_PONUKY },
    )
  }
  if (rola !== 'citatel') {
    out.push(
      { kluc: 'cennik', nazov: 'Položky a ceny', href: '/sprava/cennik', slova: ['cennik', 'polozky a ceny', 'ceny poloziek'] },
      { kluc: 'dodavatelia', nazov: 'Dodávatelia', href: '/sprava/dodavatelia', slova: ['dodavatelia', 'dodavatelov', 'dodavatel'] },
      { kluc: 'ciselniky', nazov: 'Jednotky a miestnosti', href: '/sprava/ciselniky', slova: ['jednotky', 'jednotky a miestnosti', 'sablony miestnosti'] },
    )
  }
  if (rola === 'admin') {
    out.push(
      { kluc: 'ceny', nazov: 'Ceny a prirážky', href: '/sprava/ceny', slova: ['prirazky', 'ceny a prirazky'] },
      { kluc: 'sprava-konfiguratorov', nazov: 'Konfigurátory v Správe', href: '/sprava/konfiguratory', slova: ['nastavenia konfiguratorov', 'sprava konfiguratorov', 'zostavy'] },
      { kluc: 'firmy', nazov: 'Firmy a ponuka', href: '/sprava/firma', slova: ['firmy', 'firma', 'firmy a ponuka'] },
      { kluc: 'pouzivatelia', nazov: 'Používatelia', href: '/sprava/pouzivatelia', slova: ['pouzivatelia', 'pouzivatelov', 'kolegovia'] },
      { kluc: 'skripty', nazov: 'Skripty', href: trasaAgenta('skripty'), slova: ['skripty', 'skripty firmy', 'agent'] },
      { kluc: 'zvyklosti', nazov: 'Zvyklosti', href: trasaAgenta('zvyklosti'), slova: ['zvyklosti', 'navrhy zo zvyklosti'] },
      { kluc: 'ai', nazov: 'AI a kredit', href: trasaAgenta('ai'), slova: ['ai a kredit', 'kredit', 'nastavenia ai', 'spotreba ai'] },
      { kluc: 'historia', nazov: 'História zmien', href: '/sprava/historia', slova: ['historia', 'historia zmien'] },
    )
  }
  out.push({ kluc: 'ucet', nazov: 'Účet', href: TRASY.ucet, slova: ['ucet', 'moj ucet', 'zmena hesla', 'heslo'] })
  return out
}

/**
 * Text príkladu „pridaj <práca>“ pre dlaždicu (kolo k11): názov malými písmenami, keď sa 4. pád netvorí koncovkou
 * („pridaj stierkovanie“, „pridaj priečky“); inak názov v úvodzovkách („pridaj „Maľba““) – názov sa neskloňuje
 * hádaním. Pravidlo príkazu ho rozpozná v oboch tvaroch.
 */
export function textPrikladuPrace(nazov: string): string {
  const slova = nazov.trim().split(/\s+/)
  const bezKoncovky = slova.every((w) => !/[aá]$/i.test(w))
  return bezKoncovky ? `pridaj ${nazov.trim().toLocaleLowerCase('sk')}` : `pridaj „${nazov.trim()}“`
}

/**
 * Text príkladu s počtom pre vec s návrhom množstva (kolo k14): „pridaj 4× radiátor“ – počet = kusy návrhu v zákazke
 * (pravidlo ich dá podľa návrhu), názov ako pri práci; množné číslo sa nehádá („4×“ ako „Kúpeľňa 2×“ v aplikácii).
 */
export function textPrikladuVeci(nazov: string, pocet: number): string {
  return textPrikladuPrace(nazov).replace(/^pridaj /, `pridaj ${pocet}× `)
}
