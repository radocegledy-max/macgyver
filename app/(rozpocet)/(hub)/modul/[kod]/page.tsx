import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { HlavickaStavbyDocasna } from '@/components/modul/HlavickaStavbyDocasna'
import { MiestoAsistenta } from '@/components/modul/MiestoAsistenta'
import { Stavba } from '@/components/modul/Stavba'
import { StavbaProvider } from '@/components/modul/StavbaKontext'
import { Prekrytie } from '@/components/shell/Prekrytie'
import { Pripravuje } from '@/components/shell/Pripravuje'
import { nacitajAktivnyRozpocet } from '@/lib/data/rozpocet'
import { KOD_STAVBY } from '@/lib/konfigurator/stavba'
import { cisloNaDveMiesta, modulPodlaKodu, skupina } from '@/lib/moduly'

export async function generateMetadata({ params }: PageProps<'/modul/[kod]'>): Promise<Metadata> {
  const { kod } = await params
  return { title: modulPodlaKodu(kod)?.nazov ?? 'Konfigurátor' }
}

/** Konfigurátor v prekrytí nad rozcestníkom: Stavba – práca kompletná, ostatné moduly zatiaľ zástupný blok. */
export default async function KonfiguratorStranka({ params }: PageProps<'/modul/[kod]'>) {
  const { kod } = await params
  const modul = modulPodlaKodu(kod)
  if (!modul) notFound()
  const nadtitulok = `Konfigurátor ${cisloNaDveMiesta(modul.cislo)} · ${skupina(modul.skupina).nazov}`

  if (modul.kod === KOD_STAVBY) {
    // obsah Stavby je z obchodu rozpočtu (layout); bez aktívnej zákazky presmeruje na /zakazky
    await nacitajAktivnyRozpocet()
    // StavbaProvider obaľuje celé prekrytie: stav Stavby vidí hlavička aj plávajúci asistent (slot `plavajuce`)
    return (
      <StavbaProvider>
        <Prekrytie skupina={modul.skupina} aria-labelledby="nadpis-modulu" plavajuce={<MiestoAsistenta />}>
          {/* DOČASNÁ hlavička – pri zlúčení ju nahradí ModuleHeader (rám z vetvy rozcestnik) */}
          <HlavickaStavbyDocasna nadtitulok={nadtitulok} />
          <Stavba />
        </Prekrytie>
      </StavbaProvider>
    )
  }

  return (
    <Prekrytie skupina={modul.skupina} aria-labelledby="nadpis-modulu">
      <Pripravuje>
        <p className="text-[13px] font-semibold text-(--g-ink)">{nadtitulok}</p>
        <h1 id="nadpis-modulu" className="mt-1 font-display text-[28px] font-extrabold leading-9 tracking-tight">
          {modul.nazov}
        </h1>
      </Pripravuje>
    </Prekrytie>
  )
}
