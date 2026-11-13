'use client'

import { useRef, useState, type FormEvent } from 'react'
import { CESTA_ZMENY_HESLA } from '@/lib/auth/cesty'
import { hlaskaChyby, type ChybaAuth } from '@/lib/auth/hlasky'
import { authKlient, cakatSekund } from '@/lib/auth/klient'
import { TRASY } from '@/lib/moduly'
import { Hlasenie, Pole, PoleHesla, TLACIDLO_HLAVNE } from './Pole'

type Krok = 'heslo' | 'kod' | 'zalozny'

/**
 * Prihlásenie: e-mail a heslo, pri zapnutom 2FA druhý krok (kód z aplikácie alebo záložný kód).
 * Volá /api/auth (obmedzenie pokusov a kontrola pôvodu platia), po úspechu načíta cieľ nanovo,
 * aby server vyrenderoval stránku už s reláciou.
 */
export function FormularPrihlasenia({ spat }: { spat: string }) {
  const [krok, setKrok] = useState<Krok>('heslo')
  const [chyba, setChyba] = useState<string | null>(null)
  const [odosiela, setOdosiela] = useState(false)
  const [doverovat, setDoverovat] = useState(false)
  const odpoved = useRef<Response | undefined>(undefined)

  const zaznamenaj = { onError: (kontext: { response: Response }) => void (odpoved.current = kontext.response) }

  function chybaZ(e: ChybaAuth) {
    setChyba(hlaskaChyby(e, cakatSekund(odpoved.current)))
  }

  /** Po prihlásení: s dočasným heslom rovno na jeho zmenu, inak na pôvodnú stránku (bez nej na Zákazky – domov). */
  function dokonci(odpovedServera: unknown) {
    const pouzivatel = (odpovedServera as { user?: { musiZmenitHeslo?: boolean } } | null)?.user
    if (pouzivatel?.musiZmenitHeslo) {
      window.location.assign(spat === '/' ? CESTA_ZMENY_HESLA : `${CESTA_ZMENY_HESLA}?spat=${encodeURIComponent(spat)}`)
      return
    }
    window.location.assign(spat === '/' ? TRASY.zakazky : spat)
  }

  async function odosliHeslo(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const formular = new FormData(udalost.currentTarget)
    const email = String(formular.get('email') ?? '').trim()
    const heslo = String(formular.get('heslo') ?? '')
    if (!email || !heslo) {
      setChyba(!email ? 'Zadajte e-mail.' : 'Zadajte heslo.')
      return
    }
    setChyba(null)
    setOdosiela(true)
    try {
      const { data, error } = await authKlient.signIn.email(
        { email, password: heslo, rememberMe: true },
        zaznamenaj,
      )
      if (error) return chybaZ(error)
      if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
        setKrok('kod')
        return
      }
      dokonci(data)
    } catch {
      chybaZ({ status: 0 })
    } finally {
      setOdosiela(false)
    }
  }

  async function odosliKod(udalost: FormEvent<HTMLFormElement>) {
    udalost.preventDefault()
    const kod = String(new FormData(udalost.currentTarget).get('kod') ?? '').replace(/\s+/g, '')
    if (!kod) {
      setChyba('Zadajte kód.')
      return
    }
    setChyba(null)
    setOdosiela(true)
    try {
      const { data, error } =
        krok === 'kod'
          ? await authKlient.twoFactor.verifyTotp({ code: kod, trustDevice: doverovat }, zaznamenaj)
          : await authKlient.twoFactor.verifyBackupCode({ code: kod, trustDevice: doverovat }, zaznamenaj)
      if (error) {
        if (error.code === 'INVALID_TWO_FACTOR_COOKIE' || error.code === 'TWO_FACTOR_NOT_ENABLED') setKrok('heslo')
        return chybaZ(error)
      }
      dokonci(data)
    } catch {
      chybaZ({ status: 0 })
    } finally {
      setOdosiela(false)
    }
  }

  if (krok === 'heslo') {
    return (
      <form onSubmit={odosliHeslo} className="mt-6 flex flex-col gap-4" noValidate>
        <Pole popis="E-mail" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus />
        <PoleHesla popis="Heslo" name="heslo" autoComplete="current-password" required />
        {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
        <button type="submit" className={`mt-1 ${TLACIDLO_HLAVNE}`} disabled={odosiela}>
          {odosiela ? 'Prihlasujem…' : 'Prihlásiť sa'}
        </button>
        <p className="text-[13px] text-ink-2">Zabudnuté heslo vám obnoví administrátor.</p>
      </form>
    )
  }

  const zalozny = krok === 'zalozny'
  return (
    <form onSubmit={odosliKod} className="mt-6 flex flex-col gap-4" key={krok} noValidate>
      <div>
        <h2 className="font-display text-lg font-bold tracking-tight">Dvojstupňové overenie</h2>
        <p className="mt-1 text-sm text-ink-2">
          {zalozny
            ? 'Zadajte jeden zo záložných kódov. Každý platí iba raz.'
            : 'Zadajte 6-miestny kód z aplikácie na overovanie.'}
        </p>
      </div>
      <Pole
        popis={zalozny ? 'Záložný kód' : 'Kód z aplikácie'}
        name="kod"
        autoComplete="one-time-code"
        inputMode={zalozny ? 'text' : 'numeric'}
        maxLength={zalozny ? 32 : 7}
        spellCheck={false}
        required
        autoFocus
      />
      <label className="flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm hover:bg-card-2">
        <input
          type="checkbox"
          checked={doverovat}
          onChange={(e) => setDoverovat(e.target.checked)}
          className="size-5 shrink-0 accent-ink"
        />
        <span>Dôverovať tomuto zariadeniu 30 dní</span>
      </label>
      {chyba ? <Hlasenie druh="chyba">{chyba}</Hlasenie> : null}
      <button type="submit" className={TLACIDLO_HLAVNE} disabled={odosiela}>
        {odosiela ? 'Overujem…' : 'Overiť'}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setChyba(null)
            setKrok(zalozny ? 'kod' : 'zalozny')
          }}
          className="h-11 rounded-xl px-2 text-sm font-semibold text-stavba-ink"
        >
          {zalozny ? 'Použiť kód z aplikácie' : 'Použiť záložný kód'}
        </button>
        <button
          type="button"
          onClick={() => {
            setChyba(null)
            setKrok('heslo')
          }}
          className="h-11 rounded-xl px-2 text-sm font-semibold text-ink-2"
        >
          Späť na prihlásenie
        </button>
      </div>
    </form>
  )
}
