import Link from 'next/link'
import { TABULKA_S_PONUKOU as T } from '@/components/nastavenia/spolocne'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { RIADOK_CIN, TABULKA_NAD_RIADKOM } from '@/components/ui/Tabulka'
import { pct, plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, SKUPINY } from '@/lib/moduly'
import { obrazovkaSpravy, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { adresaZalozky, ZALOZKY_KONFIGURATORA } from './zalozky'

export type SpravaKonfiguratorovProps = {
  /** 18 konfigurátorov v poradí čísel */
  moduly: readonly NastavenieKonfiguratora[]
  /** aktívne položky cenníka podľa kódu konfigurátora; null = počty sa nepodarilo načítať */
  polozky: Readonly<Record<string, number>> | null
  /** aktívne zostavy podľa kódu konfigurátora; null pri konfigurátore = nepodarilo sa načítať */
  zostavy: Readonly<Record<string, number | null>>
}

/** Tichý riadok pod názvom (pod 768 px, keď stĺpce nie sú): „48 položiek · 3 zostavy · prirážka 25,0 %“. */
export function popisKonfiguratora(polozky: number | null, zostavy: number | null, prirazka?: string): string {
  return [
    polozky === null ? null : plural(polozky, 'položka', 'položky', 'položiek'),
    zostavy === null ? null : plural(zostavy, 'zostava', 'zostavy', 'zostáv'),
    prirazka ? `prirážka\u00a0${prirazka}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Názov skupiny konfigurátora v kroku 1. */
function nazovSkupiny(skupina: NastavenieKonfiguratora['skupina']): string {
  return SKUPINY.find((s) => s.kluc === skupina)?.nazov ?? ''
}

const POMLCKA = <span className="font-medium text-ink-2">—</span>

/**
 * Správa · Konfigurátory (Vzhľad B §4.7, iba Admin): tabuľka 18 konfigurátorov v poradí čísel v boxe – Č., Konfigurátor
 * (názov, výnimka „skrytý v kroku 1“), Skupina, Položky, Zostavy, Prirážka (vlastná alebo spoločná), Predvybraný v novej
 * zákazke a ⋯ (skok rovno na záložku nastavenia). **Celý riadok otvorí nastavenie konfigurátora** (záložky Položky
 * a ceny · Zostavy · Kroky · Prirážka a zobrazenie · Texty ponuky). Poradie dlaždíc a predvýber sa menia v nastavení
 * (Prirážka a zobrazenie). Pod 1 280 px nie je stĺpec Skupina, pod 768 px sú počty a prirážka pod názvom.
 */
export function SpravaKonfiguratorov({ moduly, polozky, zostavy }: SpravaKonfiguratorovProps) {
  return (
    <div>
      <HlavickaSpravy obrazovka={obrazovkaSpravy('konfiguratory')} />
      <div className={cx(T.box, 'mt-6')}>
        <table aria-label="Konfigurátory" className={T.tabulka} data-rz="zoznam-konfiguratorov">
          <thead>
            <tr>
              <th scope="col" className={cx(T.stlpec, 'w-12 pr-0 md:w-14')}>
                Č.
              </th>
              <th scope="col" className={T.stlpec}>
                Konfigurátor
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden xl:table-cell')}>
                Skupina
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden text-right md:table-cell')}>
                Položky
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden text-right md:table-cell')}>
                Zostavy
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden text-right md:table-cell')}>
                Prirážka
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden w-28 md:table-cell xl:w-40')}>
                Predvybraný v novej zákazke
              </th>
              <th scope="col" className={cx(T.stlpec, 'w-14')}>
                <span className="sr-only">Akcie</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {moduly.map((m) => (
              <RiadokKonfiguratora key={m.kod} m={m} polozky={polozky ? (polozky[m.kod] ?? 0) : null} zostavy={zostavy[m.kod] ?? null} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Riadok konfigurátora: celý otvára nastavenie (odkaz s názvom v bunke Konfigurátor), ⋯ je nad ním. */
function RiadokKonfiguratora({ m, polozky, zostavy }: { m: NastavenieKonfiguratora; polozky: number | null; zostavy: number | null }) {
  const trasa = trasaKonfiguratora(m.kod)
  const prirazka = pct(m.efektivnaPrirazka)
  const bunka = cx(T.bunka, T.posledny)
  const skoky: PolozkaPonuky[] = ZALOZKY_KONFIGURATORA.map((z) => ({ druh: 'odkaz', text: z.nazov, href: adresaZalozky(trasa, z.kluc), rz: `zalozka-${z.kluc}` }))
  return (
    <tr data-konfigurator={m.kod} className="relative [&>td]:transition-colors [&>td]:duration-150 hover:[&>td]:bg-pas">
      <td className={cx(bunka, 'pr-0 align-top text-[15px] font-extrabold text-ink-2 num md:align-middle')}>
        <span className="inline-flex min-h-11 items-center">{cisloNaDveMiesta(m.cislo)}</span>
      </td>
      <td className={bunka}>
        <Link href={trasa} className={cx(RIADOK_CIN, 'flex min-h-11 flex-col justify-center')}>
          <span className="text-[15px] font-bold leading-snug text-ink">{m.nazov}</span>
          <span className="text-sm font-medium text-ink-2 md:hidden">{popisKonfiguratora(polozky, zostavy, prirazka)}</span>
        </Link>
        {(m.skryty || m.predvoleneZapnuty) && (
          <span className={cx('mt-1 flex flex-wrap gap-1.5', !m.skryty && 'md:hidden')}>
            {m.skryty && <Chip>skrytý v kroku 1</Chip>}
            {m.predvoleneZapnuty && (
              <Chip tone="accent" className="md:hidden">
                predvybraný v novej zákazke
              </Chip>
            )}
          </span>
        )}
      </td>
      <td className={cx(bunka, 'hidden whitespace-nowrap text-sm font-medium text-ink-2 xl:table-cell')}>{nazovSkupiny(m.skupina)}</td>
      <td className={cx(bunka, 'hidden text-right font-semibold num md:table-cell')}>{polozky === null ? POMLCKA : polozky}</td>
      <td className={cx(bunka, 'hidden text-right font-semibold num md:table-cell')}>{zostavy === null ? POMLCKA : zostavy}</td>
      <td className={cx(bunka, 'hidden whitespace-nowrap text-right md:table-cell')}>
        <span className="block font-extrabold num">{prirazka}</span>
        {m.predvolenaPrirazka === null && <span className="block text-xs font-semibold text-ink-2">spoločná</span>}
      </td>
      <td className={cx(bunka, 'hidden md:table-cell')}>
        {m.predvoleneZapnuty ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-accent-ink">
            <Icon name="fajka" size={16} strokeWidth={2.6} />
            áno
          </span>
        ) : (
          POMLCKA
        )}
      </td>
      <td className={cx(bunka, 'w-14 py-2 pl-0 last:pr-2.5')}>
        <PonukaAkcii nazov={`Ďalšie akcie – ${m.nazov}`} polozky={skoky} rz="akcie-konfiguratora" className={TABULKA_NAD_RIADKOM} />
      </td>
    </tr>
  )
}
