import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Stranka } from '@/components/ram/Stranka'
import { DetailZakazky } from '@/components/zakazky/DetailZakazky'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { firmyNaVyber } from '@/lib/data/firmy'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { vydanePonuky } from '@/lib/pohlady/evidencia'

export const metadata: Metadata = { title: 'Údaje zákazky' }

/**
 * Údaje zákazky (Vzhľad B §4.6, Koncept 3 §4.6): boxy Klient a adresa a Stav, tabuľky Verzie (s porovnaním) a Vydané
 * ponuky, posledné zmeny a archivácia. Zákazku neaktivuje – „Otvoriť zákazku“ vedie na `/zakazky/[id]/otvorit`. Vedie sem názov
 * zákazky v bočnom paneli a „Údaje a verzie“ v Zákazkách. Neexistujúca zákazka (aj neplatné id) → 404. Funguje aj pre
 * archivovanú zákazku (obnovenie).
 */
export default async function DetailZakazkyStranka({ params }: PageProps<'/zakazky/[id]'>) {
  const pouzivatel = await vyzadujPouzivatela()
  const { id } = await params
  const [detail, aktivny, upravy, firmy] = await Promise.all([detailZakazky(id), nacitajAktivnyRozpocetAkJe(), smieUpravovat(pouzivatel), firmyNaVyber()])
  if (!detail) notFound()
  return (
    <Stranka>
      <DetailZakazky
        zakazka={detail.zakazka}
        verzie={detail.verzie}
        vydane={vydanePonuky(detail.verzie)}
        zmeny={detail.zmeny}
        aktivnaId={aktivny?.zakazka.id ?? null}
        aktivnaVerziaId={aktivny?.verzia.id ?? null}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
        firmy={firmy.ok ? firmy.firmy : []}
      />
    </Stranka>
  )
}
