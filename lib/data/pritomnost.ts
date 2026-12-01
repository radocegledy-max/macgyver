'use server'

/**
 * Stav zákazky zo servera pre rám (kolo k23 a-A3, a-B6): pri prechode na inú obrazovku zákazky a pri návrate do karty
 * si ho prehliadač načíta, aby každý z dvoch ľudí na jednej zákazke videl pravdu – čerstvý rozpočet otvorenej verzie
 * (obchod ho prevezme, keď nič nečaká na uloženie), ktorú verziu by teraz otvorila stránka, či je otvorená verzia
 * odoslaná a ktorá je najnovšia, a kto zákazku pred chvíľou upravoval. Iba čítanie: bez migrácie, bez zámku, bez
 * stáleho dopytovania (volá ho rám iba pri prechode a návrate).
 */
import { cookies } from 'next/headers'
import { smieUpravovat, ziskajPouzivatela } from '@/lib/auth/straz'
import { db } from '@/lib/db/klient'
import type { StavVerzie } from '@/lib/db/typy'
import type { Rozpocet } from '@/lib/kalkulacia'
import type { OsobaNaZakazke, RezimUprav } from '@/lib/store'
import { citajVolbu, COOKIE_AKTIVNEJ, zistiAktivnu } from './jadro/aktivna'
import { jeUuid } from './jadro/prevod'
import { upravovaliDb } from './jadro/pritomnost'
import { nacitajVerziu } from './jadro/riadky'
import { verzieZakazky } from './jadro/zakazky'

export type StavZakazkyZoServera = {
  zakazkaId: string
  /**
   * verzia tejto zákazky, ktorú by teraz otvorila stránka (voľba v prehliadači, inak najnovšia) – iná než obchod =
   * obnoviť rám; null = voľba ukazuje na inú zákazku (iná karta) – rám zákazku sám nemení
   */
  aktivnaVerziaId: string | null
  /** režim úprav otvorenej verzie pre prihláseného (ako rám: odoslaná, staršia, rola bez práva) */
  rezim: RezimUprav
  /** číslo otvorenej verzie */
  cislo: number
  /** kto otvorenú verziu odoslal (meno), inak null */
  odoslal: string | null
  /** novšia verzia než otvorená (kto ju vytvoril) – pás „Otvoriť verziu N“, inak null */
  novsia: { cislo: number; stav: StavVerzie; vytvoril: string | null } | null
  /** kto iný zákazku upravoval za posledných ~15 minút (najnovší prvý) */
  upravovali: OsobaNaZakazke[]
  /** čerstvý rozpočet a verzie riadkov otvorenej verzie (iba keď si ho volajúci vypýtal) */
  stav: { rozpocet: Rozpocet; verzie: Record<string, number> } | null
}

/**
 * Stav zákazky otvorenej verzie `verziaId` (verzia z obchodu prehliadača). `sObsahom` = aj celý rozpočet (prechod na
 * obrazovku, návrat do karty); bez neho iba verzie a ľudia (prvé načítanie, odpoveď „uzamknutá“). Neznáma verzia → null.
 * Bez platného prihlásenia tiež null – nič nepresmeruje, neuložené zmeny obchodu ostanú (kolo k24 a-A3).
 */
export async function nacitajStavZakazky(verziaId: string, { sObsahom = false }: { sObsahom?: boolean } = {}): Promise<StavZakazkyZoServera | null> {
  const pouzivatel = await ziskajPouzivatela()
  if (!pouzivatel || pouzivatel.musiZmenitHeslo || !jeUuid(verziaId)) return null
  const tx = db()
  const nacitana = await nacitajVerziu(tx, verziaId)
  if (!nacitana) return null
  const { verzia } = nacitana
  const [verzie, aktivna, upravovali, smie] = await Promise.all([
    verzieZakazky(tx, verzia.zakazkaId),
    zistiAktivnu(tx, citajVolbu((await cookies()).get(COOKIE_AKTIVNEJ)?.value)),
    upravovaliDb(tx, verzia.zakazkaId, pouzivatel.id),
    smieUpravovat(pouzivatel),
  ])
  const najnovsia = verzie[0]
  const otvorena = verzie.find((v) => v.verzia.id === verzia.id)
  const posledna = !najnovsia || najnovsia.verzia.cislo <= verzia.cislo
  const rezim: RezimUprav = verzia.uzamknutaKedy !== null ? 'zamknute' : !posledna ? 'stara' : smie ? 'uprava' : 'iba-citanie'
  return {
    zakazkaId: verzia.zakazkaId,
    aktivnaVerziaId: aktivna?.zakazka.id === verzia.zakazkaId ? aktivna.verzia.id : null,
    rezim,
    cislo: verzia.cislo,
    odoslal: verzia.uzamknutaKedy !== null ? (otvorena?.uzamkolMeno ?? null) : null,
    novsia: !posledna && najnovsia ? { cislo: najnovsia.verzia.cislo, stav: najnovsia.verzia.stav, vytvoril: najnovsia.vytvorilMeno } : null,
    upravovali,
    stav: sObsahom ? { rozpocet: nacitana.rozpocet, verzie: nacitana.verzieRiadkov } : null,
  }
}
