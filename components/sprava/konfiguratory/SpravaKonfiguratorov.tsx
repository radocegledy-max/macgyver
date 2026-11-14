import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Chip } from '@/components/ui/Chip'
import { RiadokZoznamu, ZoznamRiadkov } from '@/components/ui/RiadokZoznamu'
import { plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta } from '@/lib/moduly'
import { obrazovkaSpravy, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'

export type SpravaKonfiguratorovProps = {
  /** 18 konfigurátorov v poradí čísel */
  moduly: readonly NastavenieKonfiguratora[]
  /** aktívne položky cenníka podľa kódu konfigurátora; null = počty sa nepodarilo načítať */
  polozky: Readonly<Record<string, number>> | null
  /** aktívne zostavy podľa kódu konfigurátora; null pri konfigurátore = nepodarilo sa načítať */
  zostavy: Readonly<Record<string, number | null>>
}

/** Tichý riadok pod názvom: „48 položiek · 3 zostavy“ (čo sa nepodarilo zistiť, vynechá). */
export function popisKonfiguratora(polozky: number | null, zostavy: number | null): string {
  return [polozky === null ? null : plural(polozky, 'položka', 'položky', 'položiek'), zostavy === null ? null : plural(zostavy, 'zostava', 'zostavy', 'zostáv')]
    .filter(Boolean)
    .join(' · ')
}

/**
 * Správa · Konfigurátory (Koncept 3 §4.7, iba Admin): zoznam 18 konfigurátorov v poradí čísel ako zoznam zákaziek –
 * číslo a názov, pod ním počet položiek cenníka a zostáv, vpravo iba výnimky (predvybraný v novej zákazke, skrytý
 * v kroku 1). Celý riadok otvorí nastavenie konfigurátora (záložky Položky a ceny · Zostavy · Kroky · Prirážka
 * a zobrazenie · Texty ponuky).
 */
export function SpravaKonfiguratorov({ moduly, polozky, zostavy }: SpravaKonfiguratorovProps) {
  return (
    <div>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('konfiguratory')} />
      <ZoznamRiadkov aria-label="Konfigurátory" className="mt-8" data-rz="zoznam-konfiguratorov">
        {moduly.map((m) => (
          <RiadokZoznamu
            key={m.kod}
            href={trasaKonfiguratora(m.kod)}
            liProps={{ 'data-konfigurator': m.kod }}
            nazov={
              <>
                <span className="font-semibold text-ink-2 num">{cisloNaDveMiesta(m.cislo)}</span> {m.nazov}
              </>
            }
            popis={popisKonfiguratora(polozky?.[m.kod] ?? (polozky ? 0 : null), zostavy[m.kod] ?? null)}
            vpravo={
              m.predvoleneZapnuty || m.skryty ? (
                <span className="flex flex-wrap justify-end gap-1.5 font-normal">
                  {m.predvoleneZapnuty && <Chip>predvybraný v novej zákazke</Chip>}
                  {m.skryty && <Chip>skrytý</Chip>}
                </span>
              ) : undefined
            }
          />
        ))}
      </ZoznamRiadkov>
    </div>
  )
}
