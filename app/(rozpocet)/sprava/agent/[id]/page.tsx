import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { EditorSkriptu } from '@/components/sprava/agent/EditorSkriptu'
import { detailSkriptu } from '@/lib/agent/akcie'
import { navrhNaUpravu, podkladyEditoraSkriptov } from '@/lib/agent/akcie-zvyklosti'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('agent')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export async function generateMetadata({ params }: PageProps<'/sprava/agent/[id]'>): Promise<Metadata> {
  const { id } = await params
  if (id === 'novy') return { title: `Nový skript · ${OBRAZOVKA.nazov}` }
  const v = UUID.test(id) ? await detailSkriptu(id) : null
  return { title: v?.ok ? `${v.skript.nazov} · ${OBRAZOVKA.nazov}` : OBRAZOVKA.nazov }
}

/** Jeden textový parameter adresy (prvý, ak je ich viac); prázdny = null. */
function parameter(adresa: Record<string, string | string[] | undefined>, kluc: string): string | null {
  const x = adresa[kluc]
  const v = Array.isArray(x) ? x[0] : x
  return v ? v.slice(0, 300) : null
}

/**
 * Správa · Agent · jeden skript (iba Admin): detail uloženého skriptu (`/sprava/agent/<id>`), nový skript
 * (`/sprava/agent/novy`) a „Upraviť a prijať“ návrh zo zvyklostí (`/sprava/agent/novy?navrh=<id>`) – editor
 * s predvyplnenými krokmi. Neznámy skript → 404; rozhodnutý návrh → pokojná veta. `?hlaska=` = tichá hláška.
 */
export default async function SkriptStranka({ params, searchParams }: PageProps<'/sprava/agent/[id]'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('agent', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const [{ id }, adresa] = await Promise.all([params, searchParams])
  const hlaska = parameter(adresa, 'hlaska')
  if (id === 'novy') {
    const navrhId = parameter(adresa, 'navrh')
    const navrh = navrhId ? await navrhNaUpravu(navrhId) : null
    if (navrh && !navrh.ok) return navrh.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov="Upraviť a prijať návrh" sprava={navrh.sprava} />
    const podklady = await podkladyEditoraSkriptov(navrh?.ok ? [navrh.navrh.kroky] : [])
    if (!podklady.ok) return podklady.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={podklady.sprava} />
    return <EditorSkriptu key={navrhId ?? 'novy'} rezim="novy" navrh={navrh?.ok ? navrh.navrh : null} podklady={podklady.podklady} hlaska={hlaska} />
  }
  if (!UUID.test(id)) notFound()
  const v = await detailSkriptu(id)
  if (!v.ok) {
    if (v.dovod === 'neexistuje') notFound()
    return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  }
  const podklady = await podkladyEditoraSkriptov(v.skript.kroky ? [v.skript.kroky] : [])
  if (!podklady.ok) return <ChybaNacitania nazov={v.skript.nazov} sprava={podklady.sprava} />
  return <EditorSkriptu key={v.skript.id} rezim="skript" skript={v.skript} podklady={podklady.podklady} hlaska={hlaska} />
}
