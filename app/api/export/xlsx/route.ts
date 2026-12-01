import { ROLY_S_UPRAVOU } from '@/lib/auth/role'
import { nacitajAktivnyRozpocetAkJe } from '@/lib/data/rozpocet'
import { chybaJson, kodModulu, overPouzivatela, suborOdpoved } from '@/lib/export/odpovede'
import { nazovSuboruXlsx, vytvorXlsx } from '@/lib/export/xlsx'
import { vypocitajZakazku } from '@/lib/kalkulacia'

const TYP_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Interný XLSX aktívnej zákazky v štruktúre pôvodných hárkov (s nákupom a prirážkami):
 * GET /api/export/xlsx – celý zošit, GET /api/export/xlsx?modul=<kód> – hárok jedného modulu a Zhrnutie.
 * Iba roly Admin a Rozpočtár; Len na čítanie dostane 403, neprihlásený 401.
 */
export async function GET(poziadavka: Request): Promise<Response> {
  const pouzivatel = await overPouzivatela()
  if (pouzivatel instanceof Response) return pouzivatel
  if (!ROLY_S_UPRAVOU.includes(pouzivatel.rola)) {
    return chybaJson(403, 'Interný export s nákupnými cenami a prirážkami môže stiahnuť iba správca alebo rozpočtár.')
  }
  const modul = kodModulu(new URL(poziadavka.url))
  if (modul === undefined) return chybaJson(400, 'Neplatný kód modulu.')
  const aktivny = await nacitajAktivnyRozpocetAkJe()
  if (!aktivny) return chybaJson(404, 'Nie je vybraná žiadna zákazka.')
  if (modul && !aktivny.rozpocet.moduly.some((m) => m.kod === modul)) return chybaJson(404, 'Modul v aktívnej zákazke neexistuje.')
  try {
    const data = await vytvorXlsx(aktivny.rozpocet, {
      vysledok: vypocitajZakazku(aktivny.rozpocet, { platitelDph: aktivny.platitelDph }),
      moduly: modul ? [modul] : undefined,
      autor: pouzivatel.meno,
    })
    const nazov = nazovSuboruXlsx({ cisloPonuky: null, zakazka: aktivny.zakazka.nazov, verzia: aktivny.verzia.cislo, modul: modul ?? undefined })
    return suborOdpoved(data, TYP_XLSX, nazov)
  } catch (e) {
    console.error(`XLSX export: neočakávaná chyba${e instanceof Error ? ` ${e.name}` : ''}.`)
    return chybaJson(500, 'Excel sa nepodarilo vytvoriť. Skúste to znova.')
  }
}
