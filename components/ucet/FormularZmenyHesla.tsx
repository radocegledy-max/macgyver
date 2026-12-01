'use client'

import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { chybaNovehoHesla, hlaskaChyby } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { MAX_DLZKA_HESLA, MIN_DLZKA_HESLA } from '@/lib/auth/pravidla'
import { PoleHesla } from './PoleHesla'
import { PrihlasenyVNovejKarte } from './PrihlasenyVNovejKarte'

type PoleFormulara = 'sucasne' | 'nove' | 'znova'
type ChybyPoli = Partial<Record<PoleFormulara, string>>

/** Pri ktorom poli ukázať hlášku `chybaNovehoHesla` (dĺžka a zhoda so súčasným → nové heslo, nezhoda → znova). */
export function poleChybyNovehoHesla(nove: string, znova: string): 'nove' | 'znova' {
  const dlzkaOk = nove.length >= MIN_DLZKA_HESLA && nove.length <= MAX_DLZKA_HESLA
  return dlzkaOk && nove !== znova ? 'znova' : 'nove'
}

export type FormularZmenyHeslaProps = {
  /**
   * `true` = prvé prihlásenie alebo reset adminom (/zmena-hesla): dočasné heslo, po zmene pokračuje do aplikácie
   * a ostatné relácie vždy zanikajú. `false` = Môj účet: súčasné heslo, odhlásenie ostatných si zvolí sám.
   */
  vynutena: boolean
  /** kam pokračovať po vynútenej zmene */
  pokracovat?: string
  /**
   * vynútená zmena v novej karte (prihlásenie z pôvodnej karty s neuloženými zmenami – kolo k24 a-A3): po zmene sa
   * nepokračuje, karta povie „vráťte sa do pôvodnej karty“
   */
  novaKarta?: boolean
  /** Môj účet: heslo je zmenené (rodič formulár zbalí a ohlási to) */
  onHotovo?: () => void
  /** Môj účet: Zrušiť (rodič formulár zbalí) */
  onZrus?: () => void
}

/**
 * Zmena hesla: tri polia hesla s Zobraziť / Skryť, chyby overenia pri poli (focus na prvé chybné), chyba servera
 * v riadku stavu pod tlačidlom (focus späť do poľa súčasného hesla). Vynútená zmena má jedno hlavné tlačidlo cez
 * celú šírku; v Mojom účte je formulár v boxe časti – hlavné tlačidlo (iné na stránke nie je) a tiché Zrušiť.
 *
 * Vynútená zmena (kolo k24 a-C5): dočasné heslo ostáva povinné (bezpečnosť), pri poli veta „Heslo, ktorým ste sa práve
 * prihlásili.“; oznam „Heslo je nastavené.“ dajú Zákazky (`pokracovat` s `?heslo=nastavene`).
 */
export function FormularZmenyHesla({ vynutena, pokracovat = '/', novaKarta = false, onHotovo, onZrus }: FormularZmenyHeslaProps) {
  const [hotovoVKarte, setHotovoVKarte] = useState(false)
  const [chybyPoli, setChybyPoli] = useState<ChybyPoli>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const [odhlasitOstatne, setOdhlasitOstatne] = useState(true)
  const odpoved = useRef<Response | undefined>(undefined)
  const poleSucasne = useRef<HTMLInputElement>(null)
  const poleNove = useRef<HTMLInputElement>(null)
  const poleZnova = useRef<HTMLInputElement>(null)

  function chybaPola(pole: PoleFormulara, text: string) {
    // hláška pri poli sa vykreslí pred focusom – čítačka ju prečíta s poľom
    flushSync(() => setChybyPoli({ [pole]: text }))
    ;({ sucasne: poleSucasne, nove: poleNove, znova: poleZnova })[pole].current?.focus()
  }

  function opravPole(k: PoleFormulara) {
    if (chybyPoli[k]) setChybyPoli((c) => ({ ...c, [k]: undefined }))
  }

  async function odosli(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const formular = new FormData(udalost.currentTarget)
    const sucasne = String(formular.get('sucasne') ?? '')
    const nove = String(formular.get('nove') ?? '')
    const znova = String(formular.get('znova') ?? '')
    setHlasenie(null)
    if (!sucasne) return chybaPola('sucasne', vynutena ? 'Zadajte dočasné heslo.' : 'Zadajte súčasné heslo.')
    const chybaHesla = chybaNovehoHesla(nove, znova, sucasne)
    if (chybaHesla) return chybaPola(poleChybyNovehoHesla(nove, znova), chybaHesla)
    setChybyPoli({})
    setOdosiela(true)
    try {
      const { error } = await authKlient.changePassword(
        { currentPassword: sucasne, newPassword: nove, revokeOtherSessions: vynutena || odhlasitOstatne },
        { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) },
      )
      if (error) {
        setHlasenie({ druh: 'chyba', text: hlaskaChyby(error, cakatSekund(odpoved.current)) })
        poleSucasne.current?.focus()
        poleSucasne.current?.select()
        return
      }
      if (vynutena && novaKarta) {
        setHotovoVKarte(true)
        return
      }
      if (vynutena) {
        window.location.assign(pokracovat)
        return
      }
      onHotovo?.()
    } catch {
      setHlasenie({ druh: 'chyba', text: hlaskaChyby({ status: 0 }) })
    } finally {
      setOdosiela(false)
    }
  }

  if (hotovoVKarte) return <PrihlasenyVNovejKarte zavriet hesloNastavene />

  return (
    <form onSubmit={odosli} className="flex flex-col gap-5" aria-busy={odosiela} noValidate>
      <PoleHesla
        ref={poleSucasne}
        popis={vynutena ? 'Dočasné heslo' : 'Súčasné heslo'}
        name="sucasne"
        autoComplete="current-password"
        required
        napoveda={vynutena ? 'Heslo, ktorým ste sa práve prihlásili.' : undefined}
        autoFocus
        chyba={chybyPoli.sucasne}
        onChange={() => opravPole('sucasne')}
      />
      <PoleHesla
        ref={poleNove}
        popis="Nové heslo"
        name="nove"
        autoComplete="new-password"
        minLength={MIN_DLZKA_HESLA}
        required
        napoveda={`Aspoň ${MIN_DLZKA_HESLA} znakov. Dobré je niekoľko slov alebo krátka veta.`}
        chyba={chybyPoli.nove}
        onChange={() => opravPole('nove')}
      />
      <PoleHesla
        ref={poleZnova}
        popis="Nové heslo znova"
        name="znova"
        autoComplete="new-password"
        required
        chyba={chybyPoli.znova}
        onChange={() => opravPole('znova')}
      />
      {vynutena ? null : (
        <label className="-my-1 flex min-h-11 cursor-pointer items-center gap-3 text-base">
          <input type="checkbox" checked={odhlasitOstatne} onChange={(e) => setOdhlasitOstatne(e.target.checked)} className="shrink-0" />
          Odhlásiť sa aj z ostatných zariadení
        </label>
      )}
      <div>
        {vynutena ? (
          <Button type="submit" size="xl" disabled={odosiela} className="mt-1">
            {odosiela ? 'Ukladám…' : 'Nastaviť heslo a pokračovať'}
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={odosiela}>
              {odosiela ? 'Ukladám…' : 'Uložiť nové heslo'}
            </Button>
            <Button variant="quiet" onClick={onZrus} disabled={odosiela}>
              Zrušiť
            </Button>
          </div>
        )}
        <RiadokStavu hlasenie={hlasenie} className="mt-1" />
      </div>
    </form>
  )
}
