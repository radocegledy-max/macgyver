import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DetailZakazky } from '@/components/zakazky/DetailZakazky'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'

export const metadata: Metadata = { title: 'Detail zákazky' }

/**
 * Detail zákazky v evidencii (Koncept 2 §5): údaje klienta, stav, súčty, vydané ponuky, verzie a ich porovnanie,
 * posledné zmeny a archivácia. Zákazku neaktivuje – „Otvoriť do práce“ vedie na `/zakazky/[id]/otvorit`.
 * Neexistujúca zákazka (aj neplatné id) → 404. Funguje aj pre archivovanú zákazku (obnovenie).
 */
export default async function DetailZakazkyStranka({ params }: PageProps<'/zakazky/[id]'>) {
  const pouzivatel = await vyzadujPouzivatela()
  const { id } = await params
  const [detail, aktivny, upravy] = await Promise.all([detailZakazky(id), nacitajAktivnyRozpocetAkJe(), smieUpravovat(pouzivatel)])
  if (!detail) notFound()
  return (
    <main data-g="rezia" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <DetailZakazky
        zakazka={detail.zakazka}
        verzie={detail.verzie}
        zmeny={detail.zmeny}
        aktivnaId={aktivny?.zakazka.id ?? null}
        aktivnaVerziaId={aktivny?.verzia.id ?? null}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
      />
    </main>
  )
}
