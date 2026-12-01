/**
 * Podoba (revízia) definície v rozpracovanej zákazke (kolo k24 b-B3, R8 – docs/KOLO-K24.md §1). Zákazka si drží podobu,
 * kým je v konfigurátore niečo z dlaždíc (k21 – existujúce si nechajú svoju podobu). Konfigurátor **bez obsahu z dlaždíc**
 * (nikdy nezačatý, po „Začať odznova“, alebo iba s pôvodnými položkami) ukáže a pri prvej zmene uloží najnovšiu aktívnu
 * podobu – nie je v ňom nič, čo by sa zmenilo. Uzamknutá verzia sa nemení nikdy (iba úpravy).
 *
 * Jedno pravidlo pre stránku (server – `nacitajKonfiguratorModulu`), obrazovku konfigurátora (klient), „Začať odznova“,
 * strážcu na serveri (`chybaStrazcu` – prechod na inú podobu iba pri konfigurátore bez obsahu z dlaždíc), skript agenta
 * na serveri (`lib/agent/spustenie.ts` – fáza C k24) a vetu editora (`zakazkyNaStarejPodobeDb`). Čisté funkcie.
 */
import type { DefiniciaKonfiguratora, KonfigModulu, Uuid } from '@/lib/kalkulacia/konfigurator/typy'

/**
 * Voľby konfigurátora majú obsah z dlaždíc: zapnutá dlaždica alebo vlastná dlaždica (práca, materiál, vlastná položka).
 * Pôvodné položky (riadky bez dlaždice) sa nerátajú – podoba ich nemení. **Jediný zdroj pravidla** (fáza C k24): strana
 * zákazky (`bezObsahuZDlazdic`) aj editor (`lib/sprava/definicia/podoba.ts` ho vyváža pre `zakazkyNaStarejPodobeDb`
 * nad jsonb `modul.volby`) – veta editora „Starú podobu si nechá zákazka …“ tak menuje presne zákazky, ktoré na starej
 * podobe ostanú. Neznámy tvar (staré alebo poškodené voľby) = bez obsahu.
 */
export function maObsahZDlazdic(volby: unknown): boolean {
  if (volby === null || typeof volby !== 'object') return false
  const v = volby as { dlazdice?: unknown; vlastneDlazdice?: unknown }
  const dlazdice = v.dlazdice !== null && typeof v.dlazdice === 'object' ? Object.values(v.dlazdice as Record<string, unknown>) : []
  if (dlazdice.some((d) => d !== null && typeof d === 'object' && (d as { zapnuta?: unknown }).zapnuta === true)) return true
  return Array.isArray(v.vlastneDlazdice) && v.vlastneDlazdice.length > 0
}

/** Konfigurátor nemá obsah z dlaždíc (opak {@link maObsahZDlazdic}). */
export function bezObsahuZDlazdic(konfig: Pick<KonfigModulu, 'dlazdice' | 'vlastneDlazdice'>): boolean {
  return !maObsahZDlazdic(konfig)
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
