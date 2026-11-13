import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ObrazovkaPonuky } from '@/components/ponuka/ObrazovkaPonuky'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { nacitajPodkladyPonuky, nastaveniaPonuky } from '@/lib/klient/server'
import { TRASY } from '@/lib/moduly'
import { PLATNOST_PONUKY_DNI } from '@/lib/klient/zostav'
import { chybajuceUdajeFirmy } from '@/lib/nastavenia/vstupy'
import { vydanePonuky } from '@/lib/pohlady/evidencia'
import { kartaZakazky } from '@/lib/pohlady/zakazky'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Ponuka pre klienta' }

/**
 * Ponuka pre klienta aktívnej zákazky a verzie (Koncept 2 §5, stabilná adresa `/ponuka`). Obsah ponuky, súčty
 * a upozornenia počíta klient z obchodu rozpočtu (layout) – prepínač „v ponuke“ je operácia ako na rozcestníku.
 * Server dodá hlavičku ponuky a texty (úvod, záver) z objektu pre klienta – rozpracovaná verzia z aktuálnych Nastavení
 * a klienta zákazky, odoslaná zo snímky z času odoslania –, zákazku na úpravu klienta a vydané ponuky. Bez aktívnej
 * zákazky presmeruje na /zakazky.
 */
export default async function PonukaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const { aktivny } = await nacitajVypocitanuZakazku()
  const [podklady, detail, upravy, { firma }] = await Promise.all([
    nacitajPodkladyPonuky(),
    detailZakazky(aktivny.zakazka.id, { zmien: 1 }),
    smieUpravovat(pouzivatel),
    nastaveniaPonuky(),
  ])
  // aktívna zákazka existuje (inak by nacitajVypocitanuZakazku presmerovala); súbežne zmazaná → prehľad zákaziek
  if (!detail) redirect(TRASY.zakazky)
  const h = podklady?.hlavicka
  return (
    <main data-g="rezia" className="mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6">
      <ObrazovkaPonuky
        hlavicka={{
          zakazka: aktivny.zakazka.nazov,
          klient: h?.klient ?? '[KLIENT]',
          adresa: h?.adresa ?? '[ADRESA]',
          cisloPonuky: h?.cisloPonuky ?? '[ČÍSLO PONUKY]',
          datum: h?.datum ?? '',
          platnostDo: h?.platnostDo ?? '',
          platnostDni: h?.platnostDni ?? PLATNOST_PONUKY_DNI,
        }}
        texty={podklady?.texty ?? null}
        zoSnimky={podklady?.zoSnimky ?? false}
        chybaHlavicky={{
          klient: !aktivny.zakazka.klient,
          adresa: !aktivny.zakazka.adresa,
          firma: chybajuceUdajeFirmy({ firma: { nazov: firma.nazov ?? '', adresa: firma.adresa ?? '', ico: firma.ico ?? '', dic: firma.dic ?? '', icDph: firma.icDph ?? '' }, logo: firma.logo ? { ...firma.logo, bajtov: 0 } : null }),
        }}
        verzia={{
          id: aktivny.verzia.id,
          cislo: aktivny.verzia.cislo,
          uzamknuta: aktivny.verzia.uzamknuta,
          uzamknutaKedy: aktivny.verzia.uzamknutaKedy,
          posledna: aktivny.verzia.posledna,
        }}
        karta={kartaZakazky(detail.zakazka, aktivny.zakazka.id)}
        vydane={vydanePonuky(detail.verzie)}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
      />
    </main>
  )
}
