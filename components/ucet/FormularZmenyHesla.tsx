'use client'

import { useRef, useState, type FormEvent } from 'react'
import { chybaNovehoHesla, hlaskaChyby } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { MIN_DLZKA_HESLA } from '@/lib/auth/pravidla'
import { Hlasenie, PoleHesla, TLACIDLO_HLAVNE } from './Pole'

/**
 * Zmena hesla. `vynutena` = prvé prihlásenie alebo reset adminom: po zmene pokračuje do aplikácie
 * a ostatné relácie vždy zanikajú. Na stránke Môj účet si to používateľ zvolí sám.
 */
export function FormularZmenyHesla({ vynutena, pokracovat = '/' }: { vynutena: boolean; pokracovat?: string }) {
  const [chyba, setChyba] = useState<string | null>(null)
  const [uspech, setUspech] = useState(false)
  const [odosiela, setOdosiela] = useState(false)
  const [odhlasitOstatne, setOdhlasitOstatne] = useState(true)
  const odpoved = useRef<Response | undefined>(undefined)

  async function odosli(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const formularovyPrvok = udalost.currentTarget
    const formular = new FormData(formularovyPrvok)
    const sucasne = String(formular.get('sucasne') ?? '')
    const nove = String(formular.get('nove') ?? '')
    const znova = String(formular.get('znova') ?? '')
    setUspech(false)
    if (!sucasne) return setChyba(vynutena ? 'Zadajte dočasné heslo.' : 'Zadajte súčasné heslo.')
    const chybaHesla = chybaNovehoHesla(nove, znova, sucasne)
    if (chybaHesla) return setChyba(chybaHesla)
    setChyba(null)
    setOdosiela(true)
    try {
      const { error } = await authKlient.changePassword(
        { currentPassword: sucasne, newPassword: nove, revokeOtherSessions: vynutena || odhlasitOstatne },
        { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) },
      )
      if (error) return setChyba(hlaskaChyby(error, cakatSekund(odpoved.current)))
      if (vynutena) {
        window.location.assign(pokracovat)
        return
      }
      formularovyPrvok.reset()
      setUspech(true)
    } catch {
      setChyba(hlaskaChyby({ status: 0 }))
    } finally {
      setOdosiela(false)
    }
  }

  return (
    <form onSubmit={odosli} className="flex flex-col gap-4" noValidate>
      <PoleHesla
        popis={vynutena ? 'Dočasné heslo' : 'Súčasné heslo'}
        name="sucasne"
        autoComplete="current-password"
        required
        autoFocus={vynutena}
      />
      <PoleHesla
        popis="Nové heslo"
        name="nove"
        autoComplete="new-password"
        minLength={MIN_DLZKA_HESLA}
        required
        napoveda={`Aspoň ${MIN_DLZKA_HESLA} znakov. Dobré je niekoľko slov alebo krátka veta.`}
      />
      <PoleHesla popis="Nové heslo znova" name="znova" autoComplete="new-password" required />
      {vynutena ? null : (
        <label className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2">
          <input
            type="checkbox"
            checked={odhlasitOstatne}
            onChange={(e) => setOdhlasitOstatne(e.target.checked)}
            className="size-5 shrink-0 accent-ink"
          />
          <span>Odhlásiť ostatné zariadenia</span>
        </label>
      )}
      {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
      {uspech ? <Hlasenie druh="uspech">Heslo je zmenené.</Hlasenie> : null}
      <button type="submit" className={TLACIDLO_HLAVNE} disabled={odosiela}>
        {odosiela ? 'Ukladám…' : vynutena ? 'Nastaviť heslo a pokračovať' : 'Zmeniť heslo'}
      </button>
    </form>
  )
}
