import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { ChybaNacitania } from '@/components/sprava/ChybaNacitania'
import { UpravaFirmy } from '@/components/sprava/firmy/UpravaFirmy'
import { ZoznamFiriem } from '@/components/sprava/firmy/ZoznamFiriem'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { cislovanieFiriem, zoznamFiriem } from '@/lib/data/firmy'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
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
 * Správa · Firmy a ponuka (Koncept 3 §4.7, kolo k9) – iba Admin. S **jedinou firmou** rovno jej úprava ako do kola k9
 * (Údaje firmy, Texty ponuky, Logo, Ukážka ponuky – nikde otázka na firmu, iba nenápadne „Pridať ďalšiu firmu“
 * a „Vytvoriť kópiu“); s viacerými firmami zoznam firiem, riadok otvorí `/sprava/firma/<id>`. Funguje aj bez aktívnej
 * zákazky (ukážkové PDF potom nie je). `?odstranena=<názov>` = tichá hláška po odstránení firmy.
 */
export default async function FirmyStranka({ searchParams }: PageProps<'/sprava/firma'>) {
  const pouzivatel = await vyzadujPouzivatela()
  if (!smieVidietSpravu('firma', pouzivatel.rola)) return <BezOpravnenia nazov={OBRAZOVKA.nazov} />
  const [v, c] = await Promise.all([zoznamFiriem(), cislovanieFiriem()])
  if (!v.ok) return v.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={v.sprava} />
  if (!c.ok) return c.dovod === 'pristup' ? <BezOpravnenia nazov={OBRAZOVKA.nazov} /> : <ChybaNacitania nazov={OBRAZOVKA.nazov} sprava={c.sprava} />
  const odstranena = parameter(await searchParams, 'odstranena')
  const [jedina] = v.firmy
  if (v.firmy.length === 1 && jedina) {
    const aktivny = await nacitajAktivnyRozpocetAkJe()
    return <UpravaFirmy firma={jedina} pocetFiriem={1} ukazkovePdf={aktivny !== null} odstranena={odstranena} cislovanie={c.cislovanie} />
  }
  return <ZoznamFiriem firmy={v.firmy} odstranena={odstranena} cislovanie={c.cislovanie} />
}
