import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { aktivujZakazku } from '@/lib/data/zakazky'
import { TRASY } from '@/lib/moduly'

/** Kam po aktivovaní (`?ciel=`): rozcestník (predvolene), Ponuka alebo Výmery – iné hodnoty sa ignorujú. */
const CIELE = { ponuka: TRASY.ponuka, vymery: TRASY.vymery, zhrnutie: TRASY.zhrnutie } as const

/**
 * `/zakazky/[id]/otvorit` (R12, od Konceptu 2 namiesto `/zakazky/[id]`, kde je detail zákazky): aktivuje zákazku –
 * zapíše cookie aktívnej zákazky – a presmeruje na rozcestník. Voliteľne `?verzia=<id verzie>` aktivuje konkrétnu
 * verziu (inak vždy posledná) a `?ciel=ponuka|vymery|zhrnutie` otvorí namiesto rozcestníka danú obrazovku.
 * Neexistujúca alebo archivovaná zákazka → Prehľad zákaziek. Neprihláseného presmeruje stráž na prihlásenie.
 */
export async function GET(poziadavka: NextRequest, ctx: RouteContext<'/zakazky/[id]/otvorit'>) {
  const { id } = await ctx.params
  const parametre = poziadavka.nextUrl.searchParams
  const vysledok = await aktivujZakazku(id, parametre.get('verzia'))
  const ciel = parametre.get('ciel')
  redirect(!vysledok.ok ? TRASY.zakazky : ciel && Object.hasOwn(CIELE, ciel) ? CIELE[ciel as keyof typeof CIELE] : TRASY.rozcestnik)
}
