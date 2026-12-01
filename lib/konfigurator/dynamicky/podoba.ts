/**
 * Podoba (revízia) definície v rozpracovanej zákazke (kolo k24 b-B3, R8 – docs/KOLO-K24.md §1). Zákazka si drží podobu,
 * kým je v konfigurátore niečo z dlaždíc (k21 – existujúce si nechajú svoju podobu). Konfigurátor **bez obsahu z dlaždíc**
 * (nikdy nezačatý, po „Začať odznova“, alebo iba s pôvodnými / vlastnými položkami) ukáže a pri prvej zmene uloží
 * najnovšiu aktívnu podobu – nie je v ňom nič, čo by sa zmenilo. Uzamknutá verzia sa nemení nikdy (iba úpravy).
 *
 * Jedno pravidlo pre stránku (server – `nacitajKonfiguratorModulu`), obrazovku konfigurátora (klient), „Začať odznova“
 * a strážcu na serveri (`chybaStrazcu` – prechod na inú podobu iba pri konfigurátore bez obsahu z dlaždíc). Čisté funkcie.
 */
import type { DefiniciaKonfiguratora, KonfigModulu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'

/**
 * Konfigurátor nemá obsah z dlaždíc: žiadna dlaždica definície nemá výskyt (ani vypnutá so zapamätanými výskytmi).
 * Vlastné položky konfigurátora (`vlastneDlazdice`) nie sú obsah z dlaždíc – s `nova` (podoba, na ktorú sa prechádza) však
 * musí každá z nich mať svoj krok aj v nej, inak by sa stratila a konfigurátor ostáva na svojej podobe.
 */
export function bezObsahuZDlazdic(konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneDlazdice'>, nova?: Pick<DefiniciaKonfiguratora, 'kroky'>): boolean {
  const vlastne = new Set(konfig.vlastneDlazdice.map((v) => v.id))
  if (Object.entries(konfig.dlazdice).some(([id, s]) => !vlastne.has(id) && s.vyskyty.length > 0)) return false
  return nova === undefined || konfig.vlastneDlazdice.every((v) => nova.kroky.some((k) => k.id === v.krok))
}

/**
 * Podoba, ktorú konfigurátor ukáže a pri prvej zmene uloží: bez volieb tú, ktorú dala stránka (aktívnu); s voľbami bez
 * obsahu z dlaždíc v upraviteľnej verzii najnovšiu aktívnu (`najnovsia`, ak ju rám pozná); inak pripnutú. Pripnutá, ktorú
 * rám nepozná, = podoba stránky.
 */
export function podobaKonfiguratora(
  konfig: Pick<KonfigModulu, 'definiciaId' | 'dlazdice' | 'vlastneDlazdice'> | null,
  zoStranky: Uuid,
  najnovsia: Uuid | undefined,
  upravy: boolean,
  definicie: Readonly<Record<string, DefiniciaKonfiguratora>>,
): Uuid {
  if (konfig === null) return zoStranky
  const nova = najnovsia === undefined ? undefined : definicie[najnovsia]
  if (upravy && najnovsia !== undefined && nova && konfig.definiciaId !== najnovsia && bezObsahuZDlazdic(konfig, nova)) return najnovsia
  return definicie[konfig.definiciaId] ? konfig.definiciaId : zoStranky
}

/** Voľby v podobe `definiciaId` (iná podoba = to isté bez obsahu z dlaždíc, vlastné položky ostávajú). */
export function vPodobe(konfig: KonfigModulu, definiciaId: Uuid): KonfigModulu {
  return konfig.definiciaId === definiciaId ? konfig : { ...konfig, definiciaId }
}
