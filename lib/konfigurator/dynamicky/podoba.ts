/**
 * Podoba (revízia) definície v rozpracovanej zákazke (kolo k24 b-B3, R8 – docs/KOLO-K24.md §1). Zákazka si drží podobu,
 * kým je v konfigurátore niečo z dlaždíc (k21 – existujúce si nechajú svoju podobu). Konfigurátor **bez obsahu z dlaždíc**
 * (nikdy nezačatý, po „Začať odznova“, alebo iba s pôvodnými položkami) ukáže a pri prvej zmene uloží najnovšiu aktívnu
 * podobu – nie je v ňom nič, čo by sa zmenilo. Uzamknutá verzia sa nemení nikdy (iba úpravy).
 *
 * Jedno pravidlo pre stránku (server – `nacitajKonfiguratorModulu`), obrazovku konfigurátora (klient), „Začať odznova“
 * a strážcu na serveri (`chybaStrazcu` – prechod na inú podobu iba pri konfigurátore bez obsahu z dlaždíc). Čisté funkcie.
 */
import type { DefiniciaKonfiguratora, KonfigModulu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'

/**
 * Konfigurátor nemá obsah z dlaždíc: žiadna zapnutá dlaždica a žiadna vlastná dlaždica (práca, materiál, položka).
 * Pôvodné položky (riadky bez dlaždice) sa nerátajú – podoba ich nemení. **To isté pravidlo ako strana editora**
 * (`maObsahZDlazdic` v `lib/sprava/definicia/podoba.ts`, balík B3) – veta editora „Starú podobu si nechá zákazka …“
 * tak menuje presne zákazky, ktoré tu ostanú na starej podobe.
 */
export function bezObsahuZDlazdic(konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneDlazdice'>): boolean {
  return !Object.values(konfig.dlazdice).some((s) => s.zapnuta === true) && konfig.vlastneDlazdice.length === 0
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
  if (upravy && najnovsia !== undefined && definicie[najnovsia] && konfig.definiciaId !== najnovsia && bezObsahuZDlazdic(konfig)) return najnovsia
  return definicie[konfig.definiciaId] ? konfig.definiciaId : zoStranky
}

/** Voľby v podobe `definiciaId` (iná podoba = to isté bez obsahu z dlaždíc). */
export function vPodobe(konfig: KonfigModulu, definiciaId: Uuid): KonfigModulu {
  return konfig.definiciaId === definiciaId ? konfig : { ...konfig, definiciaId }
}
