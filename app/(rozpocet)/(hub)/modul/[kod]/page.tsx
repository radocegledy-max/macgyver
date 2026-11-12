import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AsistentStavby } from '@/components/asistent/AsistentStavby'
import { NahladPreKlientaVObchode } from '@/components/modul/ClientPreview'
import { KonfiguratorStavby } from '@/components/modul/KonfiguratorStavby'
import { RamModulu } from '@/components/modul/RamModulu'
import { ZastupnyObsahModulu } from '@/components/modul/ZastupnyObsahModulu'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import { modulPodlaKodu } from '@/lib/moduly'
import { zastupnyTextModulu } from '@/lib/pohlady/rozcestnik'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/**
 * Konfigurátor v prekrytí nad rozcestníkom (R13): rám s hlavičkou a živými súčtami modulu z enginu (obchod rozpočtu).
 * Obsah: „1 · Stavba – práca“ kompletný konfigurátor s asistentom (R41), moduly 2–18 zástupný blok z dizajnu.
 */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  // aktívna zákazka (bez nej presmeruje na /zakazky); hlavičku a obsah počíta klient z obchodu rozpočtu (layout)
  await nacitajVypocitanuZakazku()

  if (modul.kod === KOD_STAVBY) {
    // náhľad pre klienta vykresľuje objekt zostavený serverom – bez nákupných cien, prirážok a zisku (R40);
    // asistent a kontrola (FAB a panel) iba v zobrazení Interné
    return <KonfiguratorStavby asistent={<AsistentStavby />} nahladPreKlienta={<NahladPreKlientaVObchode kod={modul.kod} />} />
  }
  return (
    <RamModulu kod={modul.kod}>
      <ZastupnyObsahModulu text={zastupnyTextModulu(modul.cislo, modul.nazov)} />
    </RamModulu>
  )
}
