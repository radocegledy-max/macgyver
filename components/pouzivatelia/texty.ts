/**
 * Používatelia (Správa): texty riadku, potvrdení a dialógu zmeny roly a hlášky pri poliach nového používateľa –
 * čisté funkcie bez Reactu a servera (testuje ich texty.test.ts). Poistky (vlastný účet, posledný admin) stráži
 * server; obrazovka ich iba vysvetlí vopred.
 */
import { NAZVY_ROL, type Rola } from '@/lib/auth/role'
import type { PouzivatelVSprave } from '@/lib/data/pouzivatelia'
import { formatujCas } from '@/lib/store/texty'

/** Čo rola smie (nápoveda pri výbere roly). */
export const POPIS_ROLY: Record<Rola, string> = {
  admin: 'Všetko vrátane Správy a používateľov.',
  rozpoctar: 'Zakladá a skladá zákazky, číta cenník a dodávateľov, používa agenta a AI.',
  citatel: 'Iba prezerá zákazky a sťahuje PDF ponuky; nič nemení.',
}

type Riadok = Pick<PouzivatelVSprave, 'email' | 'rola' | 'aktivny' | 'musiZmenitHeslo' | 'dvojfaktor' | 'poslednePrihlasenie'>

/** Tichý riadok pod menom: „eva@firma.sk · Admin · dvojstupňové overenie“. */
export function popisPouzivatela(p: Riadok): string {
  return [p.email, NAZVY_ROL[p.rola], p.dvojfaktor ? 'dvojstupňové overenie' : null].filter(Boolean).join(' · ')
}

/** „Posledné prihlásenie 12. 11. 2026 o 21:05“; ešte sa neprihlásil = null. */
export function textPrihlasenia(p: Pick<PouzivatelVSprave, 'poslednePrihlasenie'>): string | null {
  return p.poslednePrihlasenie ? `Posledné prihlásenie ${formatujCas(p.poslednePrihlasenie)}` : null
}

/** Štítky stavu vedľa mena: deaktivovaný, čaká na zmenu hesla (aktívny bez dočasného hesla = žiadny). */
export function stitkyPouzivatela(p: Pick<PouzivatelVSprave, 'aktivny' | 'musiZmenitHeslo'>): string[] {
  if (!p.aktivny) return ['deaktivovaný']
  return p.musiZmenitHeslo ? ['čaká na zmenu hesla'] : []
}

/**
 * „Kopírovať prihlásenie“ pri dočasnom hesle (kolo k24 a-B5): adresa aplikácie, e-mail a heslo v troch riadkoch
 * (bez adresy v dvoch).
 */
export function textKopirovaniaPrihlasenia(u: { email: string; heslo: string }, adresa: { url: string } | null): string {
  return [adresa ? `Adresa: ${adresa.url}` : null, `E-mail: ${u.email}`, `Dočasné heslo: ${u.heslo}`].filter(Boolean).join('\n')
}

/** Veta pri dočasnom hesle – komu a ako ho odovzdať (kolo k24 a-B5, jednoduchšie ako „iným kanálom“). */
export const VETA_ODOVZDANIA_HESLA = 'Heslo povedzte osobne alebo telefonicky, nie v tom istom e-maile ako adresu.'

/** Akcia s potvrdením v riadku (ponuka ⋯). */
export type AkciaPouzivatela = 'reset' | 'deaktivovat' | 'aktivovat'

/** Otázka, vysvetlenie a tlačidlo potvrdenia (`Potvrdenie` – modálne, pod riadkom). */
export function textPotvrdenia(druh: AkciaPouzivatela, meno: string): { otazka: string; popis: string; tlacidlo: string } {
  switch (druh) {
    case 'reset':
      return {
        otazka: `Resetovať heslo pre ${meno}?`,
        popis: 'Vytvorí sa nové dočasné heslo, staré prestane platiť a všetky jeho prihlásenia zaniknú. Pri prihlásení si heslo musí zmeniť.',
        tlacidlo: 'Resetovať heslo',
      }
    case 'deaktivovat':
      return {
        otazka: `Deaktivovať ${meno}?`,
        popis: 'Neprihlási sa a jeho prihlásenia zaniknú hneď. Údaje a história zmien ostanú; účet môžete neskôr znova aktivovať.',
        tlacidlo: 'Deaktivovať',
      }
    case 'aktivovat':
      return { otazka: `Znova aktivovať ${meno}?`, popis: 'Bude sa môcť prihlásiť svojím doterajším heslom.', tlacidlo: 'Aktivovať' }
  }
}

/** Hláška po akcii v riadku stavu. */
export function spravaPoAkcii(druh: Exclude<AkciaPouzivatela, 'reset'> | 'rola', meno: string, rola?: Rola): string {
  if (druh === 'rola') return `${meno} má rolu ${NAZVY_ROL[rola ?? 'citatel']}.`
  return druh === 'deaktivovat' ? `${meno} je deaktivovaný – neprihlási sa.` : `${meno} je znova aktívny.`
}

/**
 * Nápoveda dialógu zmeny roly podľa vybranej roly: jediný aktívny admin si rolu odobrať nemôže, vlastná rola admina
 * zoberie prístup k Správe, inak čo rola smie (a že zmena platí hneď).
 */
export function napovedaRoly(o: { ja: boolean; povodna: Rola; vybrana: Rola; poslednyAdmin: boolean }): string {
  if (o.poslednyAdmin) return 'Jediný aktívny správca si rolu nemôže odobrať – najprv urobte správcom niekoho iného.'
  if (o.ja && o.vybrana !== 'admin') return 'Prídete o prístup k Správe (firma, AI, používatelia). Vrátiť ho môže iba iný správca.'
  return o.vybrana === o.povodna ? POPIS_ROLY[o.vybrana] : `${POPIS_ROLY[o.vybrana]} Zmena platí hneď, aj v otvorených oknách po ich obnovení.`
}

/** Nápoveda pri poli Rola, kým nie je vybraná – zároveň dôvod, prečo je „Založiť používateľa“ nečinné (kolo k24 a-C1). */
export const BEZ_ROLY = 'Vyberte, čo smie robiť – bez roly sa používateľ nezaloží.'

/**
 * Hlášky pri poliach nového používateľa (rovnaké ako na serveri – meno povinné, e-mail v platnom tvare); rola bez
 * predvoľby (kolo k24 a-C1) – `null` = ešte nevybraná.
 */
export function chybyNovehoPouzivatela(v: { meno: string; email: string; rola?: Rola | null }): Partial<Record<'meno' | 'email' | 'rola', string>> {
  const chyby: Partial<Record<'meno' | 'email' | 'rola', string>> = {}
  const meno = v.meno.trim()
  if (!meno) chyby.meno = 'Zadajte meno.'
  else if (meno.length > 200) chyby.meno = 'Meno je príliš dlhé.'
  const email = v.email.trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) chyby.email = 'Zadajte platný e-mail.'
  else if (email.length > 254) chyby.email = 'E-mail je príliš dlhý.'
  if (v.rola === null) chyby.rola = 'Vyberte rolu.'
  return chyby
}

/** Ku ktorému poľu patrí hláška servera pri založení (inak do riadku stavu). */
export function poleChybyServera(sprava: string): 'meno' | 'email' | null {
  if (/e-mail/i.test(sprava)) return 'email'
  if (/meno/i.test(sprava)) return 'meno'
  return null
}
