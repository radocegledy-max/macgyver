'use client'

import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { HlavickaObrazovky } from '@/components/ui/HlavickaObrazovky'
import { Pole } from '@/components/ui/Pole'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { adresaZmenyHesla } from '@/lib/auth/cesty'
import { hlaskaChyby, KONIEC_PRIHLASENIA, type ChybaAuth } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { TRASY } from '@/lib/moduly'
import { PoleHesla } from './PoleHesla'
import { PrihlasenyVNovejKarte } from './PrihlasenyVNovejKarte'

type Krok = 'heslo' | 'kod' | 'zalozny'
type ChybyPoli = Partial<Record<'email' | 'heslo' | 'kod', string>>

const NADPIS: Record<Krok, { nadpis: string; popis: string }> = {
  heslo: { nadpis: 'Prihlásenie', popis: 'Prihláste sa svojím e-mailom a heslom.' },
  kod: { nadpis: 'Dvojstupňové overenie', popis: 'Zadajte 6-miestny kód z aplikácie na overovanie.' },
  zalozny: { nadpis: 'Dvojstupňové overenie', popis: 'Zadajte jeden zo záložných kódov. Každý platí iba raz.' },
}

const ID_POPISU = 'prihlasenie-popis'

/**
 * Prihlásenie (Koncept 3 §4.8): nadpis, jedna veta, e-mail a heslo, jedno hlavné tlačidlo cez celú šírku. Pri
 * zapnutom 2FA druhý krok v tom istom vzhľade (kód z aplikácie alebo záložný kód) – mení sa nadpis a veta.
 * Prázdne pole = hláška pri poli a focus naň; chyba servera (zlé heslo, veľa pokusov, sieť) = riadok stavu pod
 * tlačidlom a focus späť do poľa hesla / kódu (označené, dá sa hneď prepísať).
 *
 * Volá /api/auth (obmedzenie pokusov a kontrola pôvodu platia), po úspechu načíta cieľ nanovo, aby server
 * vyrenderoval stránku už s reláciou.
 *
 * Kolo k24 a-A3: `koniec` = veta „Prihlásenie skončilo – prihláste sa znova.“ namiesto bežnej; `email` predvyplní pole
 * (focus potom ide do hesla); `novaKarta` = prihlásenie otvorila pôvodná karta s neuloženými zmenami – po prihlásení sa
 * nenačíta cieľ, ale povie „Ste prihlásený – vráťte sa do pôvodnej karty, zmeny sa uložia.“ a karta sa skúsi zavrieť.
 * Deaktivovaný účet dostane vetu „Účet je deaktivovaný. Obráťte sa na správcu.“ (nie „ste prihlásený“).
 */
export function FormularPrihlasenia({
  spat,
  koniec = false,
  novaKarta = false,
  email: predvyplneny = null,
}: {
  spat: string
  koniec?: boolean
  novaKarta?: boolean
  email?: string | null
}) {
  const [krok, setKrok] = useState<Krok>('heslo')
  const [email, setEmail] = useState(predvyplneny ?? '')
  const [prihlaseny, setPrihlaseny] = useState(false)
  const [chybyPoli, setChybyPoli] = useState<ChybyPoli>({})
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const [doverovat, setDoverovat] = useState(false)
  const odpoved = useRef<Response | undefined>(undefined)
  const poleEmailu = useRef<HTMLInputElement>(null)
  const poleHesla = useRef<HTMLInputElement>(null)
  const poleKodu = useRef<HTMLInputElement>(null)

  const zaznamenaj = { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) }

  /** Chyba servera: neplatný e-mail pri poli, ostatné v riadku stavu; focus späť do poľa, ktoré treba opraviť. */
  function chybaZ(e: ChybaAuth, pole: HTMLInputElement | null) {
    const text = hlaskaChyby(e, cakatSekund(odpoved.current))
    if (e?.code === 'INVALID_EMAIL') {
      flushSync(() => setChybyPoli({ email: text }))
      poleEmailu.current?.focus()
      return
    }
    setHlasenie({ druh: 'chyba', text })
    pole?.focus()
    pole?.select()
  }

  function opravPole(k: keyof ChybyPoli) {
    if (chybyPoli[k]) setChybyPoli((c) => ({ ...c, [k]: undefined }))
  }

  function zmenKrok(novy: Krok) {
    setChybyPoli({})
    setHlasenie(null)
    setKrok(novy)
  }

  /**
   * Po prihlásení: s dočasným heslom rovno na jeho zmenu, v novej karte veta „vráťte sa do pôvodnej karty“, inak na
   * pôvodnú stránku (bez nej na Zákazky – domov).
   */
  function dokonci(odpovedServera: unknown) {
    const pouzivatel = (odpovedServera as { user?: { musiZmenitHeslo?: boolean } } | null)?.user
    if (pouzivatel?.musiZmenitHeslo) {
      window.location.assign(adresaZmenyHesla(spat, { novaKarta }))
      return
    }
    if (novaKarta) {
      setPrihlaseny(true)
      return
    }
    window.location.assign(spat === '/' ? TRASY.dashboard : spat)
  }

  async function odosliHeslo(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const formular = new FormData(udalost.currentTarget)
    const zadany = String(formular.get('email') ?? '').trim()
    const heslo = String(formular.get('heslo') ?? '')
    setEmail(zadany)
    setHlasenie(null)
    if (!zadany || !heslo) {
      // hláška pri poli sa vykreslí pred focusom – čítačka ju prečíta s poľom
      flushSync(() => setChybyPoli({ email: zadany ? undefined : 'Zadajte e-mail.', heslo: heslo ? undefined : 'Zadajte heslo.' }))
      ;(zadany ? poleHesla : poleEmailu).current?.focus()
      return
    }
    setChybyPoli({})
    setOdosiela(true)
    try {
      const { data, error } = await authKlient.signIn.email({ email: zadany, password: heslo, rememberMe: true }, zaznamenaj)
      if (error) return chybaZ(error, poleHesla.current)
      if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
        zmenKrok('kod')
        return
      }
      dokonci(data)
    } catch {
      chybaZ({ status: 0 }, poleHesla.current)
    } finally {
      setOdosiela(false)
    }
  }

  async function odosliKod(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const kod = String(new FormData(udalost.currentTarget).get('kod') ?? '').replace(/\s+/g, '')
    setHlasenie(null)
    if (!kod) {
      flushSync(() => setChybyPoli({ kod: 'Zadajte kód.' }))
      poleKodu.current?.focus()
      return
    }
    setChybyPoli({})
    setOdosiela(true)
    try {
      const { data, error } =
        krok === 'kod'
          ? await authKlient.twoFactor.verifyTotp({ code: kod, trustDevice: doverovat }, zaznamenaj)
          : await authKlient.twoFactor.verifyBackupCode({ code: kod, trustDevice: doverovat }, zaznamenaj)
      if (error) {
        if (error.code === 'INVALID_TWO_FACTOR_COOKIE' || error.code === 'TWO_FACTOR_NOT_ENABLED') {
          // overenie vypršalo – späť na heslo s hláškou (e-mail ostane vyplnený a dostane focus)
          setKrok('heslo')
          setHlasenie({ druh: 'chyba', text: hlaskaChyby(error) })
          return
        }
        return chybaZ(error, poleKodu.current)
      }
      dokonci(data)
    } catch {
      chybaZ({ status: 0 }, poleKodu.current)
    } finally {
      setOdosiela(false)
    }
  }

  if (prihlaseny) return <PrihlasenyVNovejKarte zavriet />

  const { nadpis, popis: popisKroku } = NADPIS[krok]
  const popis = krok === 'heslo' && koniec ? KONIEC_PRIHLASENIA : popisKroku
  const hlavicka = <HlavickaObrazovky nadpis={nadpis} popis={<span id={ID_POPISU}>{popis}</span>} />

  if (krok === 'heslo') {
    return (
      <>
        {hlavicka}
        <form onSubmit={odosliHeslo} className="mt-8 flex flex-col gap-5" aria-busy={odosiela} noValidate>
          <Pole
            ref={poleEmailu}
            popis="E-mail"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            defaultValue={email}
            required
            autoFocus={!predvyplneny}
            chyba={chybyPoli.email}
            onChange={() => opravPole('email')}
          />
          <PoleHesla
            ref={poleHesla}
            popis="Heslo"
            name="heslo"
            autoComplete="current-password"
            required
            autoFocus={Boolean(predvyplneny)}
            chyba={chybyPoli.heslo}
            onChange={() => opravPole('heslo')}
          />
          <div>
            <Button type="submit" size="xl" disabled={odosiela} className="mt-1">
              {odosiela ? 'Prihlasujem…' : 'Prihlásiť sa'}
            </Button>
            <RiadokStavu hlasenie={hlasenie} className="mt-1" />
          </div>
          <p className="text-sm text-ink-2">Zabudnuté heslo vám obnoví správca.</p>
        </form>
      </>
    )
  }

  const zalozny = krok === 'zalozny'
  return (
    <>
      {hlavicka}
      <form onSubmit={odosliKod} className="mt-8 flex flex-col gap-5" key={krok} aria-busy={odosiela} noValidate>
        <Pole
          ref={poleKodu}
          popis={zalozny ? 'Záložný kód' : 'Kód z aplikácie'}
          name="kod"
          autoComplete="one-time-code"
          inputMode={zalozny ? 'text' : 'numeric'}
          maxLength={zalozny ? 32 : 7}
          spellCheck={false}
          required
          autoFocus
          aria-describedby={ID_POPISU}
          chyba={chybyPoli.kod}
          onChange={() => opravPole('kod')}
        />
        <label className="-my-1 flex min-h-11 cursor-pointer items-center gap-3 text-base">
          <input type="checkbox" checked={doverovat} onChange={(e) => setDoverovat(e.target.checked)} className="shrink-0" />
          Dôverovať tomuto zariadeniu 30 dní
        </label>
        <div>
          <Button type="submit" size="xl" disabled={odosiela}>
            {odosiela ? 'Overujem…' : 'Overiť'}
          </Button>
          <RiadokStavu hlasenie={hlasenie} className="mt-1" />
        </div>
        <div className="-mx-2 flex flex-wrap items-center justify-between gap-2">
          <Button variant="link" size="tight" onClick={() => zmenKrok(zalozny ? 'kod' : 'zalozny')}>
            {zalozny ? 'Použiť kód z aplikácie' : 'Použiť záložný kód'}
          </Button>
          <Button variant="quiet" size="tight" onClick={() => zmenKrok('heslo')}>
            Späť na prihlásenie
          </Button>
        </div>
      </form>
    </>
  )
}
