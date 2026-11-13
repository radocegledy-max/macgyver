import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Stranka } from '@/components/ram/Stranka'
import { DetailZakazky } from '@/components/zakazky/DetailZakazky'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'

export const metadata: Metadata = { title: 'Údaje zákazky' }

/**
 * Údaje zákazky (Koncept 3 §4.6): klient a adresa, stav, verzie s vydanými ponukami a porovnaním, posledné zmeny
 * a archivácia – jeden stĺpec. Zákazku neaktivuje – „Otvoriť zákazku“ vedie na `/zakazky/[id]/otvorit`. Vedie sem názov
 * zákazky v hornej lište a „Údaje a verzie“ v Zákazkách. Neexistujúca zákazka (aj neplatné id) → 404. Funguje aj pre
 * archivovanú zákazku (obnovenie).
 */
export default async function DetailZakazkyStranka({ params }: PageProps<'/zakazky/[id]'>) {
  const pouzivatel = await vyzadujPouzivatela()
  const { id } = await params
  const [detail, aktivny, upravy] = await Promise.all([detailZakazky(id), nacitajAktivnyRozpocetAkJe(), smieUpravovat(pouzivatel)])
  if (!detail) notFound()
  return (
    <Stranka>
      <DetailZakazky
        zakazka={detail.zakazka}
        verzie={detail.verzie}
        zmeny={detail.zmeny}
        aktivnaId={aktivny?.zakazka.id ?? null}
        aktivnaVerziaId={aktivny?.verzia.id ?? null}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
      />
    </Stranka>
  )
}
