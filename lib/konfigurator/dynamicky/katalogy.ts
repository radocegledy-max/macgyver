/**
 * Položky cenníka dlaždíc definície (kolo k20 B6, presunuté v kole k24 z `lib/agent/upravy.ts`, aby ich mohol použiť aj
 * pohľad konfigurátora – a-B2): pôvodná položka s takou položkou cenníka je tá istá vec ako dlaždica. Čistá funkcia nad
 * definíciou; `lib/agent/upravy.ts` ju ďalej vyváža pod tým istým menom.
 */
import type { Cena, DefiniciaKonfiguratora, PravidloRozsahu } from '@/lib/kalkulacia/konfigurator/typy'

/**
 * Položky cenníka hlavného riadku každej dlaždice definície (kolo k20, B6 – `KontextPrikazu.katalogDlazdic`): cena
 * dlaždice (pevná, podľa parametra aj pásma), voľby a pásma cenového parametra a súčasť, ktorá nesie dlaždicu bez
 * hlavného riadku. Pôvodná položka s takou položkou cenníka je tá istá vec ako dlaždica („Parapety“ = „Demontáž
 * parapetných dosiek“). Ostatné súčasti (špárovanie, penetrácia) sa nerátajú – patria k viacerým dlaždiciam. Dlaždica
 * bez položky cenníka tu nie je. `vsetkySucasti` (kolo k22 A5 – z čoho sa dlaždica skladá, skript zo zvyklosti) = aj
 * ostatné súčasti („Montáž a demontáž okien“ v dlaždici Montáž a demontáž).
 */
export function katalogyDlazdic(definicia: DefiniciaKonfiguratora, { vsetkySucasti = false }: { vsetkySucasti?: boolean } = {}): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const krok of definicia.kroky) {
    for (const dl of [...krok.dlazdice, ...(krok.detaily?.dlazdice ?? [])]) {
      const s = new Set<string>()
      const pasma = (p: PravidloRozsahu | null) => p?.pasma.forEach((x) => x.katalog && s.add(x.katalog))
      const cena = (c: Cena) => {
        if (c.druh === 'katalog') s.add(c.katalog)
        if (c.druh !== 'podlaParametra') return
        Object.values(c.volby).forEach((x) => s.add(x))
        if (c.inak) s.add(c.inak)
        pasma(c.pravidlo)
      }
      cena(dl.cena)
      for (const x of dl.sucasti) if (x.hlavna || vsetkySucasti) cena(x.cena)
      for (const p of dl.parametre) {
        if (p.typ !== 'cena') continue
        p.volby.forEach((o) => o.katalog && s.add(o.katalog))
        pasma(p.pravidlo)
      }
      if (s.size > 0) out[dl.id] = [...s]
    }
  }
  return out
}
