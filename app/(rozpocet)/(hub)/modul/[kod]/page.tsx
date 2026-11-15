import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AsistentModulu } from '@/components/asistent/AsistentModulu'
import { KonfiguratorModulu } from '@/components/modul/KonfiguratorModulu'
import type { DataDynamicka } from '@/components/modul/dynamicky/KontextDynamicky'
import type { DataVyberu } from '@/components/modul/vyber/DataVyberu'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { nacitajKonfiguratorModulu, type KonfiguratorModulu as DataKonfiguratora } from '@/lib/data/konfigurator'
import { modulPodlaKodu } from '@/lib/moduly'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { cennikModulu, zostavyKonfiguratora, zoznamMernychJednotiek, zoznamSablonMiestnosti } from '@/lib/sprava/akcie'

/** Konfigurátor bez definície (tú dodá rám – `useKonfiguratoryZakazky`, aby nešla na klienta dvakrát). */
function bezDefinicie(k: DataKonfiguratora): DataDynamicka['konfigurator'] {
  return { definiciaId: k.definiciaId, revizia: k.revizia, aktivna: k.aktivna, cenyDefinicie: k.cenyDefinicie, polozkyDefinicie: k.polozkyDefinicie, sablonaMiestnosti: k.sablonaMiestnosti }
}

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/**
 * Krok 3 Skladanie (Koncept 3 §4.4) – ten istý konfigurátor pre každý z 18 modulov (R49): sekcie ako kroky
 * (`?krok=<n>`, bez neho prvý), vedľajší pohľad Tabuľka (`?pohlad=tabulka`) a asistent (R41). Krok a pohľad číta klient
 * z adresy (zmena kroku stránku nenačítava); obsah počíta klient z obchodu rozpočtu (layout); cenník modulu, zostavy
 * a merné jednotky prídu zo servera (Čitateľ cenník ani zostavy nedostane – vidí iba vybrané položky).
 */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  // aktívna zákazka (bez nej presmeruje na /zakazky)
  const [vstup, pouzivatel, cennik, jednotky, miestnosti, zostavy, konfigurator] = await Promise.all([
    nacitajVypocitanuZakazku(),
    vyzadujPouzivatela(),
    cennikModulu(modul.kod),
    zoznamMernychJednotiek({ ibaAktivne: true }),
    zoznamSablonMiestnosti({ ibaAktivne: true }),
    zostavyKonfiguratora(modul.kod, { ibaAktivne: true }),
    nacitajKonfiguratorModulu(modul.kod),
  ])
  const vyber: DataVyberu = {
    cennik: cennik.ok ? { modulKod: cennik.modulKod, prirazka: cennik.prirazka, datum: cennik.datum, sekcie: cennik.sekcie, dodavatelia: cennik.dodavatelia, pocetPoloziek: cennik.pocetPoloziek, staraCena: cennik.staraCena } : null,
    merneJednotky: jednotky.ok ? jednotky.jednotky.map((j) => j.znacka) : [],
    miestnosti: miestnosti.ok ? miestnosti.miestnosti.map((m) => `${m.kod} ${m.nazov}`.trim()) : [],
    verziaId: vstup.aktivny.verzia.id,
    ulozitDoCennika: pouzivatel.rola === 'admin' || pouzivatel.rola === 'rozpoctar',
    spravaCennika: pouzivatel.rola === 'admin',
    zostavy: zostavy.ok ? zostavy.zostavy : null,
    bezneVymery: zostavy.ok ? zostavy.bezneVymery : [],
    ulozitZostavu: pouzivatel.rola === 'admin' || pouzivatel.rola === 'rozpoctar',
  }

  // dynamický konfigurátor (KONFIGURATOR-DYNAMICKY §6.1): modul má voľby alebo aktívnu definíciu – nové ovládanie aj
  // s pôvodnými položkami. Definície zákazky (aj tohto modulu) má klient z rámu – sem ide iba id, ceny a šablóna.
  const dynamicky: DataDynamicka | null = konfigurator
    ? {
        konfigurator: bezDefinicie(konfigurator),
        admin: pouzivatel.rola === 'admin',
        verziaId: vstup.aktivny.verzia.id,
      }
    : null

  // náhľad pre klienta je iba v Ponuke (Koncept 3 §4.4)
  return <KonfiguratorModulu kod={modul.kod} vyber={vyber} asistent={<AsistentModulu />} dynamicky={dynamicky} />
}
