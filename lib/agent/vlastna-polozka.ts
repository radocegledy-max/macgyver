/**
 * „Pridať položku“ zo súvislosti v konfigurátore s dlaždicami (kolo k23 R6, a-B8): namiesto pôvodnej položky v Tabuľke
 * (bez MJ, ceny a množstva – 7 polí na telefóne) otvorí vlastnú položku konfigurátora – formulár „Vlastná práca“ /
 * „Vlastná položka“ na konci kroku – s predvyplneným názvom a ostane v Skladaní. Krok: krok výskytu, ktorý súvislosť
 * spustil, ak vlastnú položku má, inak prvý krok, ktorý ju má (tvar definície `Krok.vlastnaPraca`). Konfigurátor bez nej
 * dostane vetu, kam vec patrí – nikdy nie prepnutie na Tabuľku bez slova.
 */
import type { Modul } from '@/lib/kalkulacia'
import { dlazdiceModulu } from '@/lib/kalkulacia/konfigurator/generuj'
import type { DefiniciaKonfiguratora, Id } from '@/lib/kalkulacia/konfigurator/typy'
import { najdiVyskyt } from '@/lib/konfigurator/dynamicky/akcie'
import type { Operacia } from '@/lib/operacie'

/** Formulár vlastnej položky v kroku `krok` s názvom `nazov`; `bez` = konfigurátor vlastnú položku nemá. */
export type VlastnaPolozkaSuvislosti = { krok: Id; krokNazov: string; nazov: string; formular: string } | { bez: true; nazov: string }

/** Názvy položiek, ktoré by pridal návrh „Pridať položku“ (v poradí pravidla). */
export function nazvyNavrhu(operacie: readonly Operacia[]): string[] {
  return operacie.flatMap((o) => (o.typ === 'polozka.pridaj' && o.polozka.predmet.trim() !== '' ? [o.polozka.predmet] : []))
}

/**
 * Kam „Pridať položku“: prvá chýbajúca vec (`nazvy`) do formulára vlastnej položky kroku spúšťača (riadky `spustace`),
 * inak prvého kroku s vlastnou položkou. Žiadna vec = null.
 */
export function vlastnaPolozkaSuvislosti(definicia: DefiniciaKonfiguratora, modul: Pick<Modul, 'polozky' | 'konfig'>, spustace: readonly string[], nazvy: readonly string[]): VlastnaPolozkaSuvislosti | null {
  const nazov = nazvy[0]
  if (nazov === undefined) return null
  const formular = definicia.texty.vlastnaPraca ?? 'Vlastná práca'
  const konfig = modul.konfig
  // krok výskytu prvého spúšťača s vlastnou položkou (generovaný riadok `<výskyt>:<časť>`)
  for (const id of spustace) {
    const kluc = modul.polozky.find((p) => p.id === id)?.konfigKluc ?? null
    const i = kluc?.lastIndexOf(':') ?? -1
    const n = konfig && kluc && i > 0 ? najdiVyskyt(konfig, kluc.slice(0, i)) : null
    const krok = n && konfig ? dlazdiceModulu(definicia, konfig).find((x) => x.dlazdica.id === n.dlazdica)?.krok : undefined
    if (krok?.vlastnaPraca) return { krok: krok.id, krokNazov: krok.nazov, nazov, formular }
  }
  const prvy = definicia.kroky.find((k) => k.vlastnaPraca)
  return prvy ? { krok: prvy.id, krokNazov: prvy.nazov, nazov, formular } : { bez: true, nazov }
}

/** Veta pod súvislosťou: „Vlastná práca v kroku Obklady: Hydroizolácia sprchového kúta“; bez formulára, kam to patrí. */
export function textVlastnejPolozky(v: VlastnaPolozkaSuvislosti): string {
  if ('bez' in v) return `${v.nazov} pridáte v tabuľke konfigurátora (⋯ → Upraviť v tabuľke).`
  return `${v.formular} v kroku ${v.krokNazov}: ${v.nazov}`
}
