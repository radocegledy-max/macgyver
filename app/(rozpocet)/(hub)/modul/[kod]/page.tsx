import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AsistentModulu } from '@/components/asistent/AsistentModulu'
import { NahladPreKlientaVObchode } from '@/components/modul/ClientPreview'
import { KonfiguratorModulu } from '@/components/modul/KonfiguratorModulu'
import type { DataVyberu } from '@/components/modul/vyber/DataVyberu'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { pohladZAdresy } from '@/lib/konfigurator/vyber'
import { modulPodlaKodu } from '@/lib/moduly'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'
import { cennikModulu, zostavyKonfiguratora, zoznamMernychJednotiek, zoznamSablonMiestnosti } from '@/lib/sprava/akcie'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/**
 * Konfigurátor v prekrytí nad rozcestníkom (R13): ten istý konfigurátor pre každý z 18 modulov (R49) – rám s hlavičkou
 * a živými súčtami, pohľady Konfigurátor (výber z cenníka firmy, predvolený), Tabuľka (mriežka) a Pre klienta
 * (`?pohlad=tabulka|klient`, KONCEPT-2 §3), asistent (R41). Hlavičku aj obsah počíta klient z obchodu rozpočtu
 * (layout); cenník modulu, zostavy a merné jednotky prídu zo servera (Čitateľ cenník ani zostavy nedostane – vidí iba
 * vybrané položky).
 */
export default async function KonfiguratorStranka({ params, searchParams }: PageProps<'/modul/[kod]'>) {
  const [{ kod }, adresa] = await Promise.all([params, searchParams])
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  // aktívna zákazka (bez nej presmeruje na /zakazky)
  const [vstup, pouzivatel, cennik, jednotky, miestnosti, zostavy] = await Promise.all([
    nacitajVypocitanuZakazku(),
    vyzadujPouzivatela(),
    cennikModulu(modul.kod),
    zoznamMernychJednotiek({ ibaAktivne: true }),
    zoznamSablonMiestnosti({ ibaAktivne: true }),
    zostavyKonfiguratora(modul.kod, { ibaAktivne: true }),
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

  // náhľad pre klienta vykresľuje objekt zostavený serverom – bez nákupných cien, prirážok a zisku (R40);
  // asistent a kontrola (FAB a panel) iba v internom pohľade
  return (
    <KonfiguratorModulu
      kod={modul.kod}
      pohlad={pohladZAdresy(adresa.pohlad)}
      vyber={vyber}
      asistent={<AsistentModulu />}
      nahladPreKlienta={<NahladPreKlientaVObchode kod={modul.kod} />}
    />
  )
}
