/**
 * „Otvoriť <konfigurátor>“ pri súvislosti, ktorá menuje iný konfigurátor zákazky (kolo k23 a-C4): „Dvere nemajú
 * osadenie · Osadenie patrí do konfigurátora „Stavba – práca“.“ + „Otvoriť Stavbu – práca“ so skokom na krok, kde
 * požiadavku rieši dlaždica (01 – Interiérové dvere v kroku Dvere), ako odkaz súvislostí kola k22 B6. Krok sa hľadá
 * v textoch definície (názov dlaždice, šablóna názvu riadku, súčasti) tým istým porovnaním ako pravidlo (`zodpoveda`) –
 * rozhoduje tvar definície, nie kód modulu. Krok nevedno (klasický konfigurátor, žiadna dlaždica) = začiatok konfigurátora.
 */
import { zodpoveda, type InyKonfigurator, type Poziadavka } from '@/lib/ai/suvislosti'
import type { Rozpocet } from '@/lib/kalkulacia'
import { dlazdiceModulu } from '@/lib/kalkulacia/konfigurator/generuj'
import type { DefiniciaKonfiguratora, Dlazdica, Id, KonfigModulu, Sablona } from '@/lib/kalkulacia/konfigurator/typy'
import { otvorit } from '@/lib/konfigurator/dynamicky/poznamky'
import { adresaKroku, definiciaModulu, type KonfiguratoryZakazky } from '@/lib/konfigurator/ciel'

export type OdkazSuvislosti = { kod: string; href: string; text: string }

/** Konfigurátor bez volieb (zatiaľ nič nevybrané) – žiadne vlastné práce. */
const BEZ_VLASTNYCH: Pick<KonfigModulu, 'vlastneDlazdice'> = { vlastneDlazdice: [] }

/** Pevné texty šablóny názvu riadku („Osadenie interiérových dverí“, „Stierkovanie “ + „stien a stropov“). */
const textySablony = (s: Sablona): string[] => s.flatMap((c) => (typeof c === 'string' ? [c] : 'text' in c ? [c.text] : []))

/** Texty dlaždice, v ktorých sa hľadá požiadavka: názov, názov hlavného riadku, šablóna riadku a súčasti. */
function textyDlazdice(dl: Dlazdica): string[] {
  const riadok = textySablony(dl.nazovRiadku).join('')
  return [dl.nazov, dl.nazovHlavnej, riadok, ...dl.sucasti.flatMap((s) => [s.nazov, textySablony(s.nazovRiadku).join('')])].filter((t) => t.trim() !== '')
}

/** Krok definície, kde niektorú z požiadaviek rieši dlaždica (prvá v poradí konfigurátora); null = nevedno. */
export function krokPoziadaviek(definicia: DefiniciaKonfiguratora, konfig: Pick<KonfigModulu, 'vlastneDlazdice'>, poziadavky: readonly Poziadavka[]): Id | null {
  const x = dlazdiceModulu(definicia, konfig).find((d) => !d.vlastna && d.dlazdica.skryta !== true && textyDlazdice(d.dlazdica).some((t) => poziadavky.some((z) => zodpoveda(t, z))))
  return x?.krok.id ?? null
}

/**
 * Odkazy „Otvoriť <konfigurátor>“ k súvislosti (`ine` z `vyhodnotSuvislosti`): iba konfigurátory tejto zákazky, každý
 * raz, s adresou kroku (`adresaKroku`). Konfigurátor mimo zákazky odkaz nemá (veta povie, kam patrí).
 */
export function odkazySuvislosti(r: Pick<Rozpocet, 'moduly'>, konfiguratory: KonfiguratoryZakazky, ine: readonly InyKonfigurator[]): OdkazSuvislosti[] {
  return ine.flatMap((x) => {
    const m = r.moduly.find((y) => y.kod === x.kod)
    if (!m) return []
    const def = definiciaModulu(m, konfiguratory)
    const krok = def ? krokPoziadaviek(def, m.konfig ?? BEZ_VLASTNYCH, x.poziadavky) : null
    return [{ kod: m.kod, href: adresaKroku(m.kod, def, krok), text: otvorit(m.nazov) }]
  })
}
