'use client'

import { useId, useState } from 'react'
import { Pole } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, type Hlasenie } from '@/components/zakazky/spolocne'
import { NAZVY_ROL, ROLY, type Rola } from '@/lib/auth/role'
import { zalozNovehoPouzivatela, type PouzivatelVSprave } from '@/lib/data/pouzivatelia'

/** Čo rola smie (nápoveda pod výberom roly). */
export const POPIS_ROLY: Record<Rola, string> = {
  admin: 'Všetko vrátane Nastavení a správy používateľov.',
  rozpoctar: 'Číta a upravuje rozpočty, zakladá zákazky, používa AI asistenta.',
  citatel: 'Iba prezerá rozpočty a sťahuje PDF ponuky; nič nemení.',
}

export const MOZNOSTI_ROLY = ROLY.map((r) => ({ value: r, label: NAZVY_ROL[r] }))

/**
 * Založenie používateľa (meno, e-mail, rola) – formulár v štýle „Založiť zákazku“. Po založení server vráti dočasné
 * heslo, ktoré nadradená obrazovka ukáže raz (`DocasneHeslo`).
 */
export function NovyPouzivatel({
  onZalozeny,
  onZrus,
}: {
  onZalozeny: (v: { pouzivatelia: PouzivatelVSprave[]; meno: string; email: string; heslo: string }) => void
  onZrus: () => void
}) {
  const id = useId()
  const [meno, setMeno] = useState('')
  const [email, setEmail] = useState('')
  const [rola, setRola] = useState<Rola>('rozpoctar')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)

  return (
    <form
      noValidate
      aria-labelledby={`${id}-nadpis`}
      data-rz="novy-pouzivatel"
      className="mt-6 max-w-2xl rounded-3xl bg-card p-5 elev-card md:p-6"
      onSubmit={async (e) => {
        e.preventDefault()
        setHlasenie({ druh: 'pracuje', text: 'Používateľ sa zakladá…' })
        const v = await zalozNovehoPouzivatela({ meno, email, rola })
        if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
        onZalozeny({ pouzivatelia: v.pouzivatelia, meno: v.novy.meno, email: v.novy.email, heslo: v.docasneHeslo })
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onZrus()
        }
      }}
    >
      <h2 id={`${id}-nadpis`} className="font-display text-lg font-bold tracking-tight">
        Nový používateľ
      </h2>
      <p className="mt-1 text-sm text-ink-2">Dostane dočasné heslo, ktoré si pri prvom prihlásení zmení.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Pole popis="Meno a priezvisko" value={meno} onChange={(e) => setMeno(e.currentTarget.value)} autoFocus required maxLength={200} />
        <Pole
          popis="E-mail"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.currentTarget.value)}
          required
          maxLength={254}
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <p aria-hidden="true" className="mt-3 text-xs text-ink-2">
        Rola
      </p>
      <Segmented label="Rola" value={rola} onChange={setRola} options={MOZNOSTI_ROLY} className="mt-1" />
      <p className="mt-1 text-xs text-ink-2">{POPIS_ROLY[rola]}</p>
      <RiadokStavu hlasenie={hlasenie} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" size="md" disabled={hlasenie?.druh === 'pracuje'}>
          Založiť používateľa
        </Button>
        <Button variant="secondary" size="md" onClick={onZrus}>
          Zrušiť
        </Button>
      </div>
    </form>
  )
}
