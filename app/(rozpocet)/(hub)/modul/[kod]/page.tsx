import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AsistentModulu } from '@/components/asistent/AsistentModulu'
import { NahladPreKlientaVObchode } from '@/components/modul/ClientPreview'
import { KonfiguratorModulu } from '@/components/modul/KonfiguratorModulu'
import { modulPodlaKodu } from '@/lib/moduly'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/**
 * Konfigurátor v prekrytí nad rozcestníkom (R13): ten istý konfigurátor pre každý z 18 modulov (R49) – rám s hlavičkou
 * a živými súčtami, mriežka, spodné karty, náhľad Pre klienta a asistent (R41). Hlavičku aj obsah počíta klient
 * z obchodu rozpočtu (layout).
 */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  // aktívna zákazka (bez nej presmeruje na /zakazky)
  await nacitajVypocitanuZakazku()

  // náhľad pre klienta vykresľuje objekt zostavený serverom – bez nákupných cien, prirážok a zisku (R40);
  // asistent a kontrola (FAB a panel) iba v zobrazení Interné
  return <KonfiguratorModulu kod={modul.kod} asistent={<AsistentModulu />} nahladPreKlienta={<NahladPreKlientaVObchode kod={modul.kod} />} />
}
