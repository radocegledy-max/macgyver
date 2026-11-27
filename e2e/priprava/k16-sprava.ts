import { vypocitajZakazku } from '../../lib/kalkulacia/zakazka.ts'
import type { Polozka } from '../../lib/kalkulacia/index.ts'
import type { Id, KonfigModulu } from '../../lib/kalkulacia/konfigurator/typy.ts'
import { konfigZRychlehoStartu } from '../../lib/kalkulacia/konfigurator/volby.ts'
import { pridajKartu, pridajMiestnosti } from '../../lib/konfigurator/dynamicky/akcie.ts'
import { MIESTNOSTI_UKAZKY, nastavVolbyModulu, zalozZakazkuSMiestnostami, type KontextVolieb } from './k7.ts'
import { rozpocetZakazkyK7 } from './k7-sprava.ts'

/**
 * Príprava E2E balíka Správa – konfigurátor 05 Podlaha (kolo k16, docs/KONFIGURATOR-PODLAHA.md §6): zákazka so 7
 * miestnosťami ukážky (Obývačka 5,2 × 4,2 … – izby 46,24 m²) a zapnutým 05, ktorá pripne aktívnu revíziu; voľby jadrom
 * (rýchly štart, karta a miestnosti – obrazovka zákazky je iný balík) a riadky 05 z rozpočtu.
 *
 * ```ts
 * const zaloha = await zalohaDefinicie(KOD_05)
 * const id = await zakazkaS05(`${PREDPONA} nová`)                 // 05 zapnutý, prázdne voľby aktívnej revízie
 * await laminatDoIziebAKarta(id, idKarty, ['Kuchyňa', 'Chodba'])   // štart „Laminát do izieb“ + karta v miestnostiach
 * const s = await stav05(id)                                      // riadky podľa predmetu, suma
 * await upracK7(PREDPONA); await obnovDefiniciu(zaloha); await upracCennik(PREDPONA)
 * ```
 */

export const KOD_05 = 'podlaha'

/** Zákazka so 7 miestnosťami ukážky (m1 Obývačka … m7 Chodba) a prázdnymi voľbami 05 (pripne aktívnu revíziu). */
export async function zakazkaS05(nazov: string): Promise<string> {
  const id = await zalozZakazkuSMiestnostami(nazov, MIESTNOSTI_UKAZKY, [KOD_05])
  await nastavVolbyModulu(id, KOD_05, (konfig) => konfig)
  return id
}

/** Štart „Laminát do izieb“ (jadro `konfigZRychlehoStartu` – to isté robí karta štartu v zákazke). */
function laminatDoIzieb(konfig: KonfigModulu, k: KontextVolieb): KonfigModulu {
  const start = k.definicia.rychleStarty.find((s) => s.id === 'izby')
  if (!start) throw new Error('Rýchly štart „izby“ v definícii nie je.')
  return konfigZRychlehoStartu(k.definicia, start, konfig, k.rozpocet.miestnosti, k.rozpocet.vypocetMiestnosti, k.noveId)
}

/** „Laminát do izieb“ a k nemu karta `volba` v miestnostiach podľa mena (klik na kartu + čipy „Kam pôjde“ jadrom). */
export async function laminatDoIziebAKarta(zakazkaId: string, volba: Id | null, miestnosti: readonly string[] = []): Promise<void> {
  await nastavVolbyModulu(zakazkaId, KOD_05, (konfig, k) => {
    const x = laminatDoIzieb(konfig, k)
    if (volba === null) return x
    const ka = { definicia: k.definicia, miestnosti: k.rozpocet.miestnosti, vypocet: k.rozpocet.vypocetMiestnosti, noveId: k.noveId }
    const karta = pridajKartu(ka, x, 'podlaha', volba)
    if (!karta.vyskyt) throw new Error(`Karta „${volba}“ v definícii nie je.`)
    const kody = k.rozpocet.miestnosti.filter((m) => miestnosti.includes(m.nazov)).map((m) => m.kod)
    return pridajMiestnosti(k.definicia, karta.konfig, 'podlaha', karta.vyskyt, kody).konfig
  })
}

/** Stav 05 v poslednej verzii zákazky: riadok podľa začiatku predmetu, revízia a suma. */
export async function stav05(zakazkaId: string): Promise<{ riadok: (zaciatok: string) => Polozka | undefined; definiciaId: string | null; suma: string }> {
  const r = await rozpocetZakazkyK7(zakazkaId)
  const m = r.moduly.find((x) => x.kod === KOD_05)
  return {
    riadok: (zaciatok) => m?.polozky.find((p) => p.konfigKluc !== null && p.predmet.startsWith(zaciatok)),
    definiciaId: m?.konfig?.definiciaId ?? null,
    suma: vypocitajZakazku(r).moduly[KOD_05]?.predaj.zaokruhlene ?? '0.00',
  }
}
