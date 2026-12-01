import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { FormularZmenyHesla } from '@/components/ucet/FormularZmenyHesla'
import { TlacidloOdhlasenia } from '@/components/ucet/TlacidloOdhlasenia'
import { CESTA_UCTU, HESLO_NASTAVENE, parametrePrihlasenia } from '@/lib/auth/cesty'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { TRASY } from '@/lib/moduly'

export const metadata: Metadata = { title: 'Nastavenie hesla' }

/**
 * Vynútená zmena hesla po prvom prihlásení alebo po resete hesla správcom – v tom istom úzkom stĺpci ako prihlásenie:
 * nadpis, jedna veta s e-mailom, tri polia hesla, jedno hlavné tlačidlo a tiché Odhlásiť sa.
 *
 * Kolo k24 a-C5: dočasné heslo ostáva povinné (pri poli veta „Heslo, ktorým ste sa práve prihlásili.“); po zmene idú
 * Zákazky s oznamom „Heslo je nastavené.“ (`?heslo=nastavene`). V novej karte (`karta=nova`, a-A3) povie formulár
 * „vráťte sa do pôvodnej karty“.
 */
export default async function StrankaZmenyHesla({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const pouzivatel = await vyzadujPouzivatela({ povolitZmenuHesla: true })
  if (!pouzivatel.musiZmenitHeslo) redirect(CESTA_UCTU)
  const { spat: ciel, novaKarta } = parametrePrihlasenia(await searchParams)
  // domov po prihlásení sú Zákazky (Koncept 3 §4.1) – s oznamom, že heslo je nastavené (kolo k24 a-C5)
  const pokracovat = ciel === '/' ? `${TRASY.zakazky}?${HESLO_NASTAVENE.kluc}=${HESLO_NASTAVENE.hodnota}` : ciel

  return (
    <>
      <HlavickaObrazovky
        nadpis="Nastavte si heslo"
        popis={
          <>
            Prihlásili ste sa dočasným heslom ako <span className="font-semibold text-ink [overflow-wrap:anywhere]">{pouzivatel.email}</span>. Pred pokračovaním si
            nastavte vlastné.
          </>
        }
      />
      <div className="mt-8">
        <FormularZmenyHesla vynutena pokracovat={pokracovat} novaKarta={novaKarta} />
      </div>
      <div className="-mx-2 mt-4">
        <TlacidloOdhlasenia variant="quiet" size="tight" />
      </div>
    </>
  )
}
