import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ObrazovkaPonuky } from '@/components/ponuka/ObrazovkaPonuky'
import { StrankaNahladu } from '@/components/ponuka/StrankaNahladu'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { firmaAOdberatelZakazky, firmaPonuky, nacitajPodkladyPonuky } from '@/lib/klient/server'
import { PLATNOST_PONUKY_DNI } from '@/lib/klient/zostav'
import { TRASY } from '@/lib/moduly'
import { chybajuceUdajeFirmy } from '@/lib/firmy/vstupy'
import { vydanePonuky } from '@/lib/pohlady/evidencia'
import { kartaZakazky } from '@/lib/pohlady/zakazky'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Ponuka pre klienta' }

/**
 * Krok 4 – Ponuka (Koncept 3 §4.5) aktívnej zákazky a verzie; s `?nahlad=1` náhľad pre klienta (jediný náhľad
 * v aplikácii). Obsah ponuky, súčty a kontrolu počíta klient z obchodu rozpočtu (layout) – zmeny sú operácie. Server
 * dodá hlavičku ponuky a texty (úvod, záver) z objektu pre klienta – rozpracovaná verzia z aktuálnej firmy zákazky
 * a klienta zákazky, odoslaná zo snímky z času odoslania –, chýbajúce údaje hlavičky, zákazku na úpravu klienta a vydané
 * ponuky. Bez aktívnej zákazky presmeruje na /zakazky.
 */
export default async function PonukaStranka({ searchParams }: PageProps<'/ponuka'>) {
  const pouzivatel = await vyzadujPouzivatela()
  const { aktivny } = await nacitajVypocitanuZakazku()
  if ((await searchParams).nahlad !== undefined) {
    return (
      <Stranka>
        <StrankaNahladu />
      </Stranka>
    )
  }
  const [podklady, detail, upravy, zakazkaFirmy] = await Promise.all([
    nacitajPodkladyPonuky(),
    detailZakazky(aktivny.zakazka.id, { zmien: 1 }),
    smieUpravovat(pouzivatel),
    firmaAOdberatelZakazky(aktivny.zakazka.id),
  ])
  // aktívna zákazka existuje (inak by nacitajVypocitanuZakazku presmerovala); súbežne zmazaná → zoznam zákaziek
  if (!detail || !zakazkaFirmy) redirect(TRASY.zakazky)
  const { firma } = await firmaPonuky(zakazkaFirmy.firmaId)
  const h = podklady?.hlavicka
  return (
    <Stranka>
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
          firma: chybajuceUdajeFirmy({ udaje: { nazov: firma.nazov ?? '', adresa: firma.adresa ?? '', ico: firma.ico ?? '', dic: firma.dic ?? '', icDph: firma.icDph ?? '' }, logo: firma.logo }),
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
    </Stranka>
  )
}
