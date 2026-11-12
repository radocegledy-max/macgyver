import type { Metadata } from 'next'
import { BezOpravnenia } from '@/components/nastavenia/BezOpravnenia'
import { SpravaPouzivatelov } from '@/components/pouzivatelia/SpravaPouzivatelov'
import { vyzadujPouzivatela } from '@/lib/auth/straz'
import { zoznamPouzivatelov } from '@/lib/data/pouzivatelia'

export const metadata: Metadata = { title: 'Používatelia' }

/**
 * Používatelia (R20) – iba Admin: zoznam, založenie s dočasným heslom, zmena roly, reset hesla, deaktivácia
 * a aktivácia. Ostatné roly dostanú „Nemáte oprávnenie“.
 */
export default async function PouzivateliaStranka() {
  const pouzivatel = await vyzadujPouzivatela()
  const obal = 'mx-auto max-w-[1400px] px-4 pb-20 pt-4 md:px-6 xl:px-10 xl:pt-6'
  if (pouzivatel.rola !== 'admin') {
    return (
      <main data-g="rezia" className={obal}>
        <BezOpravnenia nazov="Používatelia" />
      </main>
    )
  }
  const zoznam = await zoznamPouzivatelov()
  return (
    <main data-g="rezia" className={obal}>
      {zoznam.ok ? (
        <SpravaPouzivatelov pouzivatelia={zoznam.pouzivatelia} />
      ) : zoznam.dovod === 'pristup' ? (
        <BezOpravnenia nazov="Používatelia" />
      ) : (
        <p role="status" className="max-w-2xl rounded-xl bg-error-soft px-3 py-2 text-sm font-medium text-error">
          {zoznam.sprava}
        </p>
      )}
    </main>
  )
}
