import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DetailProjektu } from '@/components/projekty/DetailProjektu'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailRozsiahlehoProjektuDb } from '@/lib/data/projekty'

type Props = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await vyzadujPouzivatela()
  const { slug } = await params
  const projekt = await detailRozsiahlehoProjektuDb(slug)
  return {
    title: projekt ? `${projekt.nazov} · Rozsiahle projekty` : 'Projekt sa nenašiel',
  }
}

export default async function DetailRozsiahlehoProjektuStranka({ params }: Props) {
  const pouzivatel = await vyzadujPouzivatela()
  const { slug } = await params
  const [projekt, upravy] = await Promise.all([detailRozsiahlehoProjektuDb(slug), smieUpravovat(pouzivatel)])

  if (!projekt) notFound()

  return (
    <Stranka>
      <DetailProjektu pociatocnyProjekt={projekt} upravy={upravy} />
    </Stranka>
  )
}
