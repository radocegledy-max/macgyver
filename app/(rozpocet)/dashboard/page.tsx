import { redirect } from 'next/navigation'
import { TRASY } from '@/lib/moduly'

/** Alias `/dashboard` → `/` (hlavný Dashboard). */
export default function DashboardPresmerovanie() {
  redirect(TRASY.dashboard)
}
