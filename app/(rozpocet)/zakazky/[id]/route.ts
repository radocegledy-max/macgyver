import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { aktivujZakazku } from '@/lib/data/zakazky'
import { TRASY } from '@/lib/moduly'

/**
 * `/zakazky/[id]` (R12): aktivuje zákazku – zapíše cookie aktívnej zákazky – a presmeruje na rozcestník.
 * Voliteľne `?verzia=<id verzie>` aktivuje konkrétnu verziu (inak vždy posledná).
 * Neexistujúca alebo archivovaná zákazka → Prehľad zákaziek. Neprihláseného presmeruje stráž na prihlásenie.
 */
export async function GET(poziadavka: NextRequest, ctx: RouteContext<'/zakazky/[id]'>) {
  const { id } = await ctx.params
  const verzia = poziadavka.nextUrl.searchParams.get('verzia')
  const vysledok = await aktivujZakazku(id, verzia)
  redirect(vysledok.ok ? TRASY.rozcestnik : TRASY.zakazky)
}
