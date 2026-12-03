import Link from 'next/link'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { textMarze } from '@/components/sprava/ceny/marza'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { IkonaKonfiguratora } from '@/components/ui/IkonaKonfiguratora'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { RIADOK_CIN, TABULKA_NAD_RIADKOM, Tabulka, TabulkaBunka, TabulkaHlavicka, TabulkaRiadok, TabulkaStlpec } from '@/components/ui/Tabulka'
import { pct, plural } from '@/lib/kalkulacia/format'
import { cisloNaDveMiesta, SKUPINY } from '@/lib/moduly'
import { obrazovkaSpravy, trasaKonfiguratora } from '@/lib/pohlady/sprava'
import type { NastavenieKonfiguratora } from '@/lib/sprava/typy'
import { adresaZalozky, zalozkyKonfiguratora } from './zalozky'

export type SpravaKonfiguratorovProps = {
  /** 18 konfigurátorov v poradí čísel */
  moduly: readonly NastavenieKonfiguratora[]
  /** aktívne položky cenníka podľa kódu konfigurátora; null = počty sa nepodarilo načítať */
  polozky: Readonly<Record<string, number>> | null
  /**
   * aktívne zostavy podľa kódu konfigurátora; null pri konfigurátore = nepodarilo sa načítať; konfigurátor s dlaždicami
   * (`maDefiniciu`) zostavy nepoužíva – počet sa pri ňom neukáže (kolo k21 B5)
   */
  zostavy: Readonly<Record<string, number | null>>
}

/** Stĺpec Zostavy: iba keď ich používa aspoň jeden konfigurátor (bez definície – skladá sa zostavami a sekciami). */
export function ukazatZostavy(moduly: readonly Pick<NastavenieKonfiguratora, 'maDefiniciu'>[]): boolean {
  return moduly.some((m) => !m.maDefiniciu)
}

/**
 * Tichý riadok pod názvom (pod 768 px, keď stĺpce nie sú): „48 položiek · 3 zostavy · prirážka 25,0 % · marža 20 %“
 * (marža z predaja – k25 R2).
 */
export function popisKonfiguratora(polozky: number | null, zostavy: number | null, prirazka?: string, marza?: string | null): string {
  return [
    polozky === null ? null : plural(polozky, 'položka', 'položky', 'položiek'),
    zostavy === null ? null : plural(zostavy, 'zostava', 'zostavy', 'zostáv'),
    prirazka ? `prirážka\u00a0${prirazka}` : null,
    prirazka && marza ? marza : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Názov skupiny konfigurátora v kroku 1. */
function nazovSkupiny(skupina: NastavenieKonfiguratora['skupina']): string {
  return SKUPINY.find((s) => s.kluc === skupina)?.nazov ?? ''
}

const POMLCKA = <span className="font-medium text-ink-2">—</span>

/** Veta obrazovky, keď žiadny konfigurátor zostavy nepoužíva (všetky majú dlaždice). */
export const POPIS_BEZ_ZOSTAV = 'Položky, dlaždice a voľby, sekcie ponuky, prirážka a texty ponuky každého konfigurátora.'

/**
 * Správa · Konfigurátory (Vzhľad B §4.7, iba Admin): tabuľka 18 konfigurátorov v poradí čísel v boxe – Č., Konfigurátor
 * (názov, výnimka „skrytý v kroku 1“), Skupina, Položky, Zostavy, Prirážka (vlastná alebo spoločná), Predvybraný v novej
 * zákazke a ⋯ (skok rovno na záložku nastavenia). **Celý riadok otvorí nastavenie konfigurátora** (záložky Položky
 * a ceny · Zostavy · Kroky · Prirážka a zobrazenie · Texty ponuky). Poradie dlaždíc a predvýber sa menia v nastavení
 * (Prirážka a zobrazenie). Pod 1 280 px nie je stĺpec Skupina, pod 768 px sú počty a prirážka pod názvom.
 *
 * Kolo k21 B5: stĺpec Zostavy je iba vtedy, keď ich používa aspoň jeden konfigurátor (bez definície); konfigurátor
 * s dlaždicami počet zostáv nemá a ⋯ ponúkne jeho záložky (`zalozkyKonfiguratora`).
 */
export function SpravaKonfiguratorov({ moduly, polozky, zostavy }: SpravaKonfiguratorovProps) {
  const soZostavami = ukazatZostavy(moduly)
  const obrazovka = obrazovkaSpravy('konfiguratory')
  return (
    <div>
      {/* bez zostáv veta bez „zostavy, kroky“ (k21 B4, B5) */}
      <HlavickaSpravy obrazovka={soZostavami ? obrazovka : { nazov: obrazovka.nazov, popis: POPIS_BEZ_ZOSTAV }} />
      <Tabulka nazov="Konfigurátory" className="mt-6" data-rz="zoznam-konfiguratorov">
        <TabulkaHlavicka>
          <TabulkaStlpec className="w-12 pr-0 md:w-14">Č.</TabulkaStlpec>
          <TabulkaStlpec>Konfigurátor</TabulkaStlpec>
          <TabulkaStlpec className="hidden xl:table-cell">Skupina</TabulkaStlpec>
          <TabulkaStlpec cislo className="hidden md:table-cell">
            Položky
          </TabulkaStlpec>
          {soZostavami && (
            <TabulkaStlpec cislo className="hidden md:table-cell">
              Zostavy
            </TabulkaStlpec>
          )}
          <TabulkaStlpec cislo className="hidden md:table-cell">
            Prirážka
          </TabulkaStlpec>
          {/* štítok v jednom riadku ako ostatné (hlavička 37 px); celý názov stĺpca pre čítačku */}
          <TabulkaStlpec className="hidden whitespace-nowrap md:table-cell">
            Predvybraný<span className="sr-only"> v novej zákazke</span>
          </TabulkaStlpec>
          <TabulkaStlpec className="w-14">
            <span className="sr-only">Akcie</span>
          </TabulkaStlpec>
        </TabulkaHlavicka>
        <tbody>
          {moduly.map((m) => (
            <RiadokKonfiguratora key={m.kod} m={m} polozky={polozky ? (polozky[m.kod] ?? 0) : null} zostavy={m.maDefiniciu ? undefined : (zostavy[m.kod] ?? null)} stlpecZostav={soZostavami} />
          ))}
        </tbody>
      </Tabulka>
    </div>
  )
}

/**
 * Riadok konfigurátora: celý otvára nastavenie (odkaz s názvom v bunke Konfigurátor), ⋯ je nad ním. `zostavy`
 * undefined = konfigurátor zostavy nepoužíva (s dlaždicami) – v stĺpci pomlčka, pod názvom nič.
 */
function RiadokKonfiguratora({ m, polozky, zostavy, stlpecZostav }: { m: NastavenieKonfiguratora; polozky: number | null; zostavy: number | null | undefined; stlpecZostav: boolean }) {
  const trasa = trasaKonfiguratora(m.kod)
  const prirazka = pct(m.efektivnaPrirazka)
  const marza = textMarze(m.efektivnaPrirazka)
  const skoky: PolozkaPonuky[] = zalozkyKonfiguratora(m.maDefiniciu).map((z) => ({ druh: 'odkaz', text: z.nazov, href: adresaZalozky(trasa, z.kluc), rz: `zalozka-${z.kluc}` }))
  return (
    <TabulkaRiadok aktivny data-konfigurator={m.kod}>
      <TabulkaBunka className="pr-0 align-top text-[15px] font-extrabold text-ink-2 num md:align-middle">
        <span className="inline-flex min-h-11 items-center">{cisloNaDveMiesta(m.cislo)}</span>
      </TabulkaBunka>
      <TabulkaBunka>
        <Link href={trasa} className={cx(RIADOK_CIN, 'flex min-h-11 items-center gap-3')}>
          <IkonaKonfiguratora cislo={m.cislo} velkost="md" ticha={m.skryty} />
          <span className="min-w-0">
            <span className="block text-[15px] font-bold leading-snug text-ink">{m.nazov}</span>
            <span className="block text-sm font-medium text-ink-2 md:hidden">{popisKonfiguratora(polozky, zostavy ?? null, prirazka, marza)}</span>
          </span>
        </Link>
        {(m.skryty || m.predvoleneZapnuty) && (
          <span className={cx('mt-1 flex flex-wrap gap-1.5 pl-[50px]', !m.skryty && 'md:hidden')}>
            {m.skryty && <Chip>skrytý v kroku 1</Chip>}
            {m.predvoleneZapnuty && (
              <Chip tone="accent" className="md:hidden">
                predvybraný v novej zákazke
              </Chip>
            )}
          </span>
        )}
      </TabulkaBunka>
      <TabulkaBunka className="hidden whitespace-nowrap text-sm font-medium text-ink-2 xl:table-cell">{nazovSkupiny(m.skupina)}</TabulkaBunka>
      <TabulkaBunka cislo className="hidden font-semibold md:table-cell">
        {polozky === null ? POMLCKA : polozky}
      </TabulkaBunka>
      {stlpecZostav && (
        <TabulkaBunka cislo className="hidden font-semibold md:table-cell">
          {zostavy === null || zostavy === undefined ? POMLCKA : zostavy}
        </TabulkaBunka>
      )}
      <TabulkaBunka cislo className="hidden md:table-cell">
        <span className="block font-extrabold num">{prirazka}</span>
        {marza && (
          <span className="block whitespace-nowrap text-xs font-semibold text-ink-2 num" data-rz="marza-konfiguratora">
            {marza}
          </span>
        )}
        {m.predvolenaPrirazka === null && <span className="block text-xs font-semibold text-ink-2">spoločná</span>}
      </TabulkaBunka>
      <TabulkaBunka className="hidden md:table-cell">
        {m.predvoleneZapnuty ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-accent-ink">
            <Icon name="fajka" size={16} strokeWidth={2.6} />
            áno
          </span>
        ) : (
          POMLCKA
        )}
      </TabulkaBunka>
      <TabulkaBunka className="w-14 pl-0 last:pr-2.5">
        <PonukaAkcii nazov={`Ďalšie akcie – ${m.nazov}`} polozky={skoky} rz="akcie-konfiguratora" className={TABULKA_NAD_RIADKOM} />
      </TabulkaBunka>
    </TabulkaRiadok>
  )
}
