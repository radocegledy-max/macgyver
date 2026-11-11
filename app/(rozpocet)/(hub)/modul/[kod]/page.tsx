import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Prekrytie } from '@/components/shell/Prekrytie'
import { Pripravuje } from '@/components/shell/Pripravuje'
import { cisloNaDveMiesta, modulPodlaKodu, skupina } from '@/lib/moduly'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/** Konfigurátor v prekrytí nad rozcestníkom (zatiaľ zástupný blok). */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()

  return (
    <Prekrytie skupina={modul.skupina} aria-labelledby="nadpis-modulu">
      <Pripravuje>
        <p className="text-[13px] font-semibold text-(--g-ink)">
          Konfigurátor {cisloNaDveMiesta(modul.cislo)} · {skupina(modul.skupina).nazov}
        </p>
        <h1 id="nadpis-modulu" className="mt-1 font-display text-[28px] font-extrabold leading-9 tracking-tight">
          {modul.nazov}
        </h1>
      </Pripravuje>
    </Prekrytie>
  )
}
