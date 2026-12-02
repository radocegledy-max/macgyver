import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { ZoznamFiriem } from '@/components/sprava/firmy/ZoznamFiriem'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { cislovanieFiriem, zoznamFiriem } from '@/lib/data/firmy'
import { obrazovkaSpravy, smieVidietSpravu } from '@/lib/pohlady/sprava'

const OBRAZOVKA = obrazovkaSpravy('firma')
export const metadata: Metadata = { title: OBRAZOVKA.nazov }

/** Jeden textový parameter adresy (prvý, ak je ich viac); prázdny = null. */
function parameter(adresa: Record<string, string | string[] | undefined>, kluc: string): string | null {
  const x = adresa[kluc]
  const v = Array.isArray(x) ? x[0] : x
  return v ? v.slice(0, 200) : null
}

/**
 * Správa · Firmy a ponuka (Číselník dodávateľov ponuky, iba Admin): vždy zobrazuje číselník všetkých firiem,
 * ktoré môžu vystavovať cenové ponuky (aj pri jedinej firme), s tlačidlom „Pridať firmu“. Klik na firmu otvorí
 * jej detail `/sprava/firma/<id>`. `?odstranena=<názov>` = tichá hláška po odstránení firmy.
 */
export default async function FirmyStranka({ searchParams }: PageProps<'/sprava/firma'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('firma', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const [v, c] = await Promise.all([zoznamFiriem(), cislovanieFiriem()])
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  if (!c.ok) return c.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={c.sprava} />
  const odstranena = parameter(await searchParams, 'odstranena')
  return <ZoznamFiriem firmy={v.firmy} odstranena={odstranena} cislovanie={c.cislovanie} />
}
