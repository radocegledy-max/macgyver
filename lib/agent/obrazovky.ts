/**
 * Obrazovky agenta (docs/AGENT.md §4, §6): ktorá obrazovka je otvorená, zástupný text poľa „Čo mám spraviť?“, tri
 * príklady pod prázdnym poľom (najprv názvy skriptov firmy, potom pravidlá obrazovky – nič napevno podľa vzorového
 * bytu) a ciele prechodov podľa roly. Čisté funkcie bez Reactu.
 */
import type { Rola } from '@/lib/auth/role'
import { TRASY } from '@/lib/moduly'
import type { CielPrechodu, ObrazovkaAgenta } from './prikaz'

/** Trasa Správy → Agent (záložka v adrese). */
export const TRASA_AGENTA = '/sprava/agent'
export type ZalozkaAgenta = 'skripty' | 'zvyklosti' | 'ai'
export const trasaAgenta = (zalozka: ZalozkaAgenta = 'skripty') => (zalozka === 'skripty' ? TRASA_AGENTA : `${TRASA_AGENTA}?zalozka=${zalozka}`)

/** Obrazovka podľa trasy (rám aplikácie). */
export function obrazovkaZCesty(cesta: string): ObrazovkaAgenta {
  if (cesta === TRASY.zakazky) return 'zakazky'
  if (cesta.startsWith(`${TRASY.zakazky}/`)) return 'zakazka'
  if (cesta === TRASY.konfiguratory) return 'konfiguratory'
  if (cesta === TRASY.vymery) return 'vymery'
  if (cesta.startsWith('/modul/')) return 'skladanie'
  if (cesta === TRASY.ponuka || cesta.startsWith(`${TRASY.ponuka}/`)) return 'ponuka'
  if (cesta === TRASY.sprava || cesta.startsWith(`${TRASY.sprava}/`)) return 'sprava'
  if (cesta === TRASY.ucet) return 'ucet'
  return 'ina'
}

/** Obrazovka kroku zákazky (1 – 4) – tam pracujú konfigurátory, miestnosti a skripty nad zákazkou. */
export function jeObrazovkaZakazky(o: ObrazovkaAgenta): boolean {
  return o === 'konfiguratory' || o === 'vymery' || o === 'skladanie' || o === 'ponuka'
}

/** Zástupný príklad „otvor <číslo>“ – doplní sa číslo naposledy zmenenej zákazky firmy (bez nej sa vynechá). */
const OTVOR = 'otvor {cislo}'

/** Príklady pravidiel obrazovky (bez skriptov) – krátke, aby sa zmestili do čipu. */
const PRAVIDLA_OBRAZOVKY: Record<ObrazovkaAgenta, readonly string[]> = {
  zakazky: ['nová zákazka Byt Nováková', OTVOR, 'cenník'],
  zakazka: ['ponuka', 'výmery', 'zákazky'],
  konfiguratory: ['zapni podlahy a elektro', 'výmery', 'ponuka'],
  vymery: ['obývačka 4x5, kúpeľňa 2x2,5', 'výška 2,6', 'ponuka'],
  skladanie: ['zaokrúhli predaj na 9 000 €', 'zapni podlahy', 'ponuka'],
  ponuka: ['text ponuky', 'e-mail klientovi', 'výmery'],
  sprava: ['skripty', 'cenník', 'zákazky'],
  ucet: ['zákazky', 'cenník', 'skripty'],
  ina: ['zákazky', 'cenník', 'skripty'],
}

/**
 * Tri príklady pod prázdnym poľom: najviac dva skripty firmy (na obrazovkách, kde skript ide spustiť), zvyšok
 * pravidlá obrazovky. `ukazkaKonfiguratora` = dnešný ukážkový príkaz otvoreného konfigurátora (Skladanie).
 */
export function prikladyObrazovky(
  o: ObrazovkaAgenta,
  k: { skripty: readonly { nazov: string }[]; ukazkaKonfiguratora?: string | null; rola: Rola; cisloZakazky?: string | null },
): string[] {
  const skripty = jeObrazovkaZakazky(o) || o === 'zakazky' ? k.skripty.slice(0, 2).map((s) => s.nazov) : []
  // Správa → Agent vidí iba Admin, cenník nevidí Čitateľ
  const pravidla = PRAVIDLA_OBRAZOVKY[o]
    .filter((p) => !(p === 'skripty' && k.rola !== 'admin') && !(p === 'cenník' && k.rola === 'citatel'))
    .flatMap((p) => (p !== OTVOR ? [p] : k.cisloZakazky ? [`otvor ${k.cisloZakazky}`] : []))
  const vlastne = o === 'skladanie' && k.ukazkaKonfiguratora ? [k.ukazkaKonfiguratora, ...pravidla.slice(1)] : [...pravidla]
  return [...new Set([...skripty, ...vlastne])].slice(0, 3)
}

/** Zástupný text poľa podľa obrazovky – prvý príklad („Napríklad „zapni podlahy a elektro““). */
export function zastupnyText(priklady: readonly string[]): string {
  const prvy = priklady[0]
  return prvy ? `Napríklad „${prvy}“` : 'Čo mám spraviť?'
}

/**
 * Ciele prechodov („ponuka“, „cenník“, „skripty“ …) podľa roly; kroky zákazky iba pri aktívnej zákazke (Skladanie =
 * prvý zapnutý konfigurátor). Slová sú bez diakritiky (porovnáva sa normalizovaný text).
 */
export function cielePrechodov(rola: Rola, zakazka: { prvyKonfigurator: string | null } | null): CielPrechodu[] {
  const out: CielPrechodu[] = [{ kluc: 'zakazky', nazov: 'Zákazky', href: TRASY.zakazky, slova: ['zakazky', 'prehlad zakaziek', 'zoznam zakaziek', 'vsetky zakazky'] }]
  if (zakazka) {
    out.push(
      { kluc: 'konfiguratory', nazov: 'Konfigurátory', href: TRASY.konfiguratory, slova: ['konfiguratory', 'krok 1', '1', 'vyber konfiguratorov'] },
      { kluc: 'vymery', nazov: 'Výmery', href: TRASY.vymery, slova: ['vymery', 'vymeru', 'krok 2', '2', 'miestnosti'] },
      ...(zakazka.prvyKonfigurator
        ? [{ kluc: 'skladanie', nazov: 'Skladanie', href: TRASY.modul(zakazka.prvyKonfigurator), slova: ['skladanie', 'krok 3', '3'] }]
        : []),
      { kluc: 'ponuka', nazov: 'Ponuka', href: TRASY.ponuka, slova: ['ponuka', 'ponuku', 'krok 4', '4', 'nahlad ponuky'] },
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
