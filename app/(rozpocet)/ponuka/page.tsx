import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ObrazovkaPonuky } from '@/components/ponuka/ObrazovkaPonuky'
import { StrankaNahladu } from '@/components/ponuka/StrankaNahladu'
import { Stranka } from '@/components/ram/Stranka'
import { smieUpravovat, vyzadujPouzivatela } from '@/lib/auth/straz'
import { detailZakazky } from '@/lib/data/evidencia'
import { firmyNaVyber } from '@/lib/data/firmy'
import { firmaAOdberatelZakazky, firmaPonuky, nacitajPodkladyPonuky } from '@/lib/klient/server'
import { ZASTUPNE } from '@/lib/klient/zobrazenie'
import { PLATNOST_PONUKY_DNI } from '@/lib/klient/zostav'
import { TRASY } from '@/lib/moduly'
import { chybajuceUdajeFirmy } from '@/lib/firmy/vstupy'
import { vydanePonuky } from '@/lib/pohlady/evidencia'
import { jeSlovenskeIcDph, kartaZakazky, stavIcDphKlienta } from '@/lib/pohlady/zakazky'
import { cenyCennikaZakazky } from '@/lib/data/konfigurator'
import { nacitajVypocitanuZakazku } from '@/lib/pohlady/zakazka'

export const metadata: Metadata = { title: 'Ponuka pre klienta' }

/**
 * Krok 4 – Ponuka (Koncept 3 §4.5) aktívnej zákazky a verzie; s `?nahlad=1` náhľad pre klienta (jediný náhľad
 * v aplikácii). Obsah ponuky, súčty a kontrolu počíta klient z obchodu rozpočtu (layout) – zmeny sú operácie. Server
 * dodá hlavičku ponuky a texty (úvod, záver) z objektu pre klienta – rozpracovaná verzia z aktuálnej firmy zákazky
 * a klienta zákazky, odoslaná zo snímky z času odoslania –, chýbajúce údaje hlavičky, zákazku na úpravu klienta a vydané
 * ponuky. Bez aktívnej zákazky presmeruje na /zakazky.
 *
 * Kolo k9: firmy na výber a firma zákazky pre riadok „Ponuku vystavuje“ (aj v náhľade), pri odoslanej verzii názov
 * firmy zo snímky a pre kontrolu stav IČ DPH klienta (prenesenie daňovej povinnosti bez platného overenia vo VIES).
 */
export default async function PonukaStranka({ searchParams }: PageProps<'/ponuka'>) {
  const pouzivatel = await vyzadujPouzivatela()
  const { aktivny } = await nacitajVypocitanuZakazku()
  if ((await searchParams).nahlad !== undefined) {
    const [upravyNahladu, firmyNahladu, firmaNahladu] = await Promise.all([smieUpravovat(pouzivatel), firmyNaVyber(), firmaAOdberatelZakazky(aktivny.zakazka.id)])
    if (!firmaNahladu) redirect(TRASY.zakazky)
    return (
      <Stranka>
        <StrankaNahladu
          firma={{
            firmy: firmyNahladu.ok ? firmyNahladu.firmy : [],
            firmaId: firmaNahladu.firmaId,
            zakazkaId: aktivny.zakazka.id,
            verziaRiadku: aktivny.zakazka.verziaRiadku,
            cisloVerzie: aktivny.verzia.cislo,
            menit: upravyNahladu,
            uzamknuta: aktivny.verzia.uzamknuta,
          }}
        />
      </Stranka>
    )
  }
  const [podklady, detail, upravy, zakazkaFirmy, firmy, cenyCennika] = await Promise.all([
    nacitajPodkladyPonuky(),
    detailZakazky(aktivny.zakazka.id, { zmien: 1 }),
    smieUpravovat(pouzivatel),
    firmaAOdberatelZakazky(aktivny.zakazka.id),
    firmyNaVyber(),
    // dnešné ceny cenníka pre bod Kontroly „N položiek má v cenníku inú cenu“ (kolo k23 R7; odoslaná verzia null)
    cenyCennikaZakazky(),
  ])
  // aktívna zákazka existuje (inak by nacitajVypocitanuZakazku presmerovala); súbežne zmazaná → zoznam zákaziek
  if (!detail || !zakazkaFirmy) redirect(TRASY.zakazky)
  const { firma, platitelDph } = await firmaPonuky(zakazkaFirmy.firmaId)
  const h = podklady?.hlavicka
  // odoslaná verzia: firma, ktorá ponuku vystavila (snímka z času odoslania; bez názvu = ako vo výbere)
  const vystavila = aktivny.verzia.uzamknuta ? (h && h.firma.nazov !== ZASTUPNE.nazovFirmy ? h.firma.nazov : 'Firma bez názvu') : null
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
          // neplatiteľ DPH (kolo k10) IČ DPH mať nemusí
          firma: chybajuceUdajeFirmy({
            udaje: { nazov: firma.nazov ?? '', adresa: firma.adresa ?? '', ico: firma.ico ?? '', dic: firma.dic ?? '', icDph: firma.icDph ?? '' },
            logo: firma.logo,
            platitelDph,
          }),
          icDphKlienta: stavIcDphKlienta(detail.zakazka.klient),
          icDphKlientaSk: jeSlovenskeIcDph(detail.zakazka.klient.icDph),
        }}
        firma={{ firmy: firmy.ok ? firmy.firmy : [], firmaId: zakazkaFirmy.firmaId, vystavila }}
        verzia={{
          id: aktivny.verzia.id,
          cislo: aktivny.verzia.cislo,
          uzamknuta: aktivny.verzia.uzamknuta,
          uzamknutaKedy: aktivny.verzia.uzamknutaKedy,
          posledna: aktivny.verzia.posledna,
        }}
        karta={kartaZakazky(detail.zakazka, aktivny.zakazka.id)}
        porovnanieVerzii={porovnanieVerzii(detail.verzie)}
        vydane={vydanePonuky(detail.verzie)}
        upravy={upravy}
        admin={pouzivatel.rola === 'admin'}
        cenyCennika={cenyCennika}
      />
    </Stranka>
  )
}

/** Dve posledné verzie zákazky na zhrnutie zmien v paneli Agent (verzie sú najnovšia prvá); pri jednej verzii null. */
function porovnanieVerzii(verzie: readonly { id: string; cislo: number }[]) {
  const [nova, stara] = verzie
  return nova && stara ? { stara: { id: stara.id, nazov: `verzia ${stara.cislo}` }, nova: { id: nova.id, nazov: `Verzia ${nova.cislo}` } } : null
}
