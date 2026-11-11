import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ObsahStavby } from '@/components/modul/ObsahStavby'
import { RamKonfiguratora } from '@/components/modul/RamKonfiguratora'
import { ZastupnyObsahModulu } from '@/components/modul/ZastupnyObsahModulu'
import { modulPodlaKodu } from '@/lib/moduly'
import { pohladHlavickyModulu, zastupnyTextModulu } from '@/lib/pohlady/rozcestnik'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/**
 * Konfigurátor v prekrytí nad rozcestníkom (R13): rám s hlavičkou a súčtami modulu z enginu.
 * Obsah: „1 · Stavba – práca“ má vlastný komponent (ObsahStavby), moduly 2–18 zástupný blok z dizajnu.
 */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  const { vysledok } = await nacitajVypocitanuZakazku()

  return (
    <RamKonfiguratora hlavicka={pohladHlavickyModulu(modul, vysledok)}>
      {modul.kod === 'stavba-praca' ? <ObsahStavby /> : <ZastupnyObsahModulu text={zastupnyTextModulu(modul.cislo, modul.nazov)} />}
    </RamKonfiguratora>
  )
}
