'use client'

import { useId, useState } from 'react'
import { useFocusNaChybu } from '@/components/nastavenia/useFocusNaChybu'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { NAZVY_ROL, ROLY, type Rola } from '@/lib/auth/role'
import { zalozNovehoPouzivatela, type PouzivatelVSprave } from '@/lib/data/pouzivatelia'
import { chybyNovehoPouzivatela, POPIS_ROLY, poleChybyServera } from './texty'

/**
 * Nový používateľ – krátky dialóg (meno, e-mail, rola) s hláškami pri poliach. Po založení server vráti dočasné heslo,
 * ktoré obrazovka ukáže raz (`DocasneHeslo`); dialóg sa zavrie a focus prejde na heslo.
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
  const [chyby, setChyby] = useState<Partial<Record<'meno' | 'email', string>>>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const { obal, poOdoslani } = useFocusNaChybu<HTMLFormElement>()
  const pracuje = hlasenie?.druh === 'pracuje'
  const zrusChybu = (pole: 'meno' | 'email') => setChyby((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== pole)))

  const zaloz = async () => {
    if (pracuje) return
    const noveChyby = chybyNovehoPouzivatela({ meno, email })
    setChyby(noveChyby)
    if (Object.keys(noveChyby).length > 0) {
      poOdoslani()
      return setHlasenie(null)
    }
    setHlasenie({ druh: 'pracuje', text: 'Používateľ sa zakladá…' })
    const v = await zalozNovehoPouzivatela({ meno, email, rola })
    if (!v.ok) {
      const pole = poleChybyServera(v.sprava)
      if (pole) {
        setHlasenie(null)
        setChyby({ [pole]: v.sprava })
        return poOdoslani()
      }
      return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    onZalozeny({ pouzivatelia: v.pouzivatelia, meno: v.novy.meno, email: v.novy.email, heslo: v.docasneHeslo })
  }

  return (
    <Dialog
      otvoreny
      onZavri={onZrus}
      nadpis="Nový používateľ"
      popis="Dostane dočasné heslo, ktoré si pri prvom prihlásení zmení."
      rz="novy-pouzivatel"
      paticka={
        <>
          <Button type="submit" form={`${id}-formular`} aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            Založiť používateľa
          </Button>
          <Button variant="quiet" onClick={onZrus}>
            Zrušiť
          </Button>
        </>
      }
    >
      <form
        ref={obal}
        id={`${id}-formular`}
        noValidate
        aria-label="Nový používateľ"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          void zaloz()
        }}
      >
        <Pole
          popis="Meno a priezvisko"
          value={meno}
          onChange={(e) => {
            setMeno(e.currentTarget.value)
            if (chyby.meno) zrusChybu('meno')
          }}
          chyba={chyby.meno}
          data-autofocus=""
          required
          aria-required="true"
          maxLength={200}
        />
        <Pole
          popis="E-mail"
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => {
            setEmail(e.currentTarget.value)
            if (chyby.email) zrusChybu('email')
          }}
          chyba={chyby.email}
          required
          aria-required="true"
          maxLength={254}
          autoCapitalize="none"
          spellCheck={false}
        />
        <VyberPola popis="Rola" value={rola} onChange={(e) => setRola(e.currentTarget.value as Rola)} napoveda={POPIS_ROLY[rola]}>
          {ROLY.map((r) => (
            <option key={r} value={r}>
              {NAZVY_ROL[r]}
            </option>
          ))}
        </VyberPola>
        <RiadokStavu hlasenie={hlasenie} className="-mt-3" />
      </form>
    </Dialog>
  )
}
