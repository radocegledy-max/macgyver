'use client'

import { useId, useRef, useState } from 'react'
import { HlavickaSpravy } from '@/components/sprava/HlavickaSpravy'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Dialog } from '@/components/ui/Dialog'
import { VyberPola } from '@/components/ui/Pole'
import { PonukaAkcii, type PolozkaPonuky } from '@/components/ui/PonukaAkcii'
import { Potvrdenie } from '@/components/ui/Potvrdenie'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { cx } from '@/components/ui/cx'
import { NAZVY_ROL, ROLY, type Rola } from '@/lib/auth/role'
import { aktivujPouzivatelaVSprave, deaktivujPouzivatelaVSprave, resetujHesloPouzivatela, zmenRoluPouzivatela, type PouzivatelVSprave } from '@/lib/data/pouzivatelia'
import { TRASY } from '@/lib/moduly'
import { obrazovkaSpravy, textPoctuPouzivatelov } from '@/lib/pohlady/sprava'
import { formatujCas } from '@/lib/store/texty'
import { TABULKA_S_PONUKOU as T } from '@/components/nastavenia/spolocne'
import { DocasneHeslo, type ZobrazeneHeslo } from './DocasneHeslo'
import { NovyPouzivatel } from './NovyPouzivatel'
import { napovedaRoly, popisPouzivatela, spravaPoAkcii, stitkyPouzivatela, textPotvrdenia, textPrihlasenia, type AkciaPouzivatela } from './texty'

type Potvrdzovana = { druh: AkciaPouzivatela; p: PouzivatelVSprave }

/**
 * Správa · Používatelia (R20, iba Admin; Vzhľad B §4.7): „Nový používateľ“ (jediný hlavný čin → krátky dialóg) a
 * tabuľka v boxe – Používateľ (meno so štítkami stavu, pod ním e-mail), Rola (a dvojstupňové overenie), Posledné
 * prihlásenie, ⋯. Akcie riadku sú v ponuke ⋯: Zmeniť rolu (dialóg s výberom a dôsledkami), Resetovať heslo,
 * Deaktivovať / Aktivovať (s potvrdením v riadku pod používateľom). Dočasné heslo sa ukáže raz nad tabuľkou
 * s kopírovaním a upozornením. Poistky (vlastný účet, posledný admin) stráži server; obrazovka ich vysvetlí vopred –
 * vlastný účet nemá v ponuke reset ani deaktiváciu, ale odkaz na Môj účet. Pod 768 px sú rola a prihlásenie pod menom.
 */
export function SpravaPouzivatelov({ pouzivatelia: pociatocni }: { pouzivatelia: PouzivatelVSprave[] }) {
  const [pouzivatelia, setPouzivatelia] = useState(pociatocni)
  const [novy, setNovy] = useState(false)
  const [heslo, setHeslo] = useState<ZobrazeneHeslo | null>(null)
  const [zmenaRoly, setZmenaRoly] = useState<PouzivatelVSprave | null>(null)
  const [potvrdenie, setPotvrdenie] = useState<Potvrdzovana | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const nove = useRef<HTMLButtonElement>(null)
  const aktivniAdmini = pouzivatelia.filter((p) => p.rola === 'admin' && p.aktivny).length
  const poslednyAdmin = (p: PouzivatelVSprave) => p.rola === 'admin' && p.aktivny && aktivniAdmini <= 1

  const vykonaj = async ({ druh, p }: Potvrdzovana) => {
    setPotvrdenie(null)
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    if (druh === 'reset') {
      const v = await resetujHesloPouzivatela(p.id)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      setPouzivatelia(v.pouzivatelia)
      setHlasenie(null)
      setHeslo({ meno: p.meno, email: p.email, heslo: v.docasneHeslo, druh: 'reset' })
      return
    }
    const v = druh === 'deaktivovat' ? await deaktivujPouzivatelaVSprave(p.id) : await aktivujPouzivatelaVSprave(p.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setPouzivatelia(v.pouzivatelia)
    setHlasenie({ druh: 'ok', text: spravaPoAkcii(druh, p.meno) })
  }

  return (
    <>
      <HlavickaSpravy
        obrazovka={obrazovkaSpravy('pouzivatelia')}
        pod={
          <p className="mt-2 text-sm font-medium text-ink-2 num" data-rz="pocet-pouzivatelov">
            {textPoctuPouzivatelov(pouzivatelia)}
          </p>
        }
        akcie={
          <Button
            ref={nove}
            onClick={() => {
              setHeslo(null)
              setNovy(true)
            }}
            aria-haspopup="dialog"
          >
            Nový používateľ
          </Button>
        }
      />

      {novy && (
        <NovyPouzivatel
          onZrus={() => setNovy(false)}
          onZalozeny={(v) => {
            setPouzivatelia(v.pouzivatelia)
            setNovy(false)
            setHlasenie(null)
            setHeslo({ meno: v.meno, email: v.email, heslo: v.heslo, druh: 'nove' })
          }}
        />
      )}
      {heslo && (
        <DocasneHeslo
          udaje={heslo}
          onHotovo={() => {
            setHeslo(null)
            // blok s heslom zmizol aj s focusom – späť na hlavný čin obrazovky
            requestAnimationFrame(() => nove.current?.focus())
          }}
        />
      )}

      <RiadokStavu hlasenie={hlasenie} className="mt-4 max-w-2xl" />

      <div className={cx(T.box, 'mt-4')} data-rz="tabulka-pouzivatelov">
        <table aria-label="Používatelia" className={T.tabulka}>
          <thead>
            <tr>
              <th scope="col" className={T.stlpec}>
                Používateľ
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden md:table-cell')}>
                Rola
              </th>
              <th scope="col" className={cx(T.stlpec, 'hidden lg:table-cell')}>
                Posledné prihlásenie
              </th>
              <th scope="col" className={cx(T.stlpec, 'w-14')}>
                <span className="sr-only">Akcie</span>
              </th>
            </tr>
          </thead>
          {pouzivatelia.map((p) => (
            <RiadokPouzivatela
              key={p.id}
              p={p}
              pracuje={pracuje}
              potvrdenie={potvrdenie?.p.id === p.id ? potvrdenie.druh : null}
              onZmenaRoly={() => {
                setPotvrdenie(null)
                setZmenaRoly(p)
              }}
              onPotvrdenie={(druh) => setPotvrdenie(druh ? { druh, p } : null)}
              onVykonaj={(druh) => void vykonaj({ druh, p })}
            />
          ))}
        </table>
      </div>

      {zmenaRoly && (
        <ZmenaRoly
          p={zmenaRoly}
          poslednyAdmin={poslednyAdmin(zmenaRoly)}
          onZavri={() => setZmenaRoly(null)}
          onZmenena={(zoznam, rola) => {
            setPouzivatelia(zoznam)
            setZmenaRoly(null)
            setHlasenie({ druh: 'ok', text: spravaPoAkcii('rola', zmenaRoly.meno, rola) })
            // vlastná rola admina zmenená: Správa pre neho už neplatí
            if (zmenaRoly.ja) window.location.assign(TRASY.ucet)
          }}
        />
      )}
    </>
  )
}

function RiadokPouzivatela({
  p,
  pracuje,
  potvrdenie,
  onZmenaRoly,
  onPotvrdenie,
  onVykonaj,
}: {
  p: PouzivatelVSprave
  pracuje: boolean
  /** akcia, ktorej potvrdenie je pod týmto riadkom otvorené */
  potvrdenie: AkciaPouzivatela | null
  onZmenaRoly: () => void
  onPotvrdenie: (druh: AkciaPouzivatela | null) => void
  onVykonaj: (druh: AkciaPouzivatela) => void
}) {
  const prihlasenie = textPrihlasenia(p)
  const t = potvrdenie && textPotvrdenia(potvrdenie, p.meno)
  const polozky: PolozkaPonuky[] = p.ja
    ? [
        { text: 'Zmeniť rolu', onClick: onZmenaRoly, disabled: pracuje, rz: 'zmenit-rolu' },
        { druh: 'odkaz', text: 'Moje heslo a účet', href: TRASY.ucet, rz: 'moj-ucet' },
      ]
    : [
        { text: 'Zmeniť rolu', onClick: onZmenaRoly, disabled: pracuje, rz: 'zmenit-rolu' },
        { text: 'Resetovať heslo', onClick: () => onPotvrdenie('reset'), disabled: pracuje, rz: 'resetovat-heslo' },
        p.aktivny
          ? { text: 'Deaktivovať', onClick: () => onPotvrdenie('deaktivovat'), disabled: pracuje, rz: 'deaktivovat' }
          : { text: 'Aktivovať', onClick: () => onPotvrdenie('aktivovat'), disabled: pracuje, rz: 'aktivovat' },
      ]

  return (
    // každý používateľ je vlastná skupina riadkov: riadok s údajmi a pod ním (cez celú šírku) potvrdenie akcie
    <tbody data-pouzivatel={p.email} data-aktivny={p.aktivny ? 'ano' : 'nie'}>
      <tr className={cx(!p.aktivny && '[&>td]:bg-pas')}>
        <td className={cx(T.bunka, !potvrdenie && T.posledny)}>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cx('text-[15px] font-bold', p.aktivny ? 'text-ink' : 'text-ink-2')}>{p.meno}</span>
            {p.ja && <Chip tone="accent">vy</Chip>}
            {stitkyPouzivatela(p).map((s) => (
              <Chip key={s} tone={s === 'deaktivovaný' ? 'neutral' : 'upozornenie'}>
                {s}
              </Chip>
            ))}
          </p>
          <p className="text-sm font-medium text-ink-2 [overflow-wrap:anywhere]">
            <span className="md:hidden">{popisPouzivatela(p)}</span>
            <span className="hidden md:inline">{p.email}</span>
          </p>
          {prihlasenie && <p className="text-sm font-medium text-ink-2 lg:hidden">{prihlasenie}</p>}
        </td>
        <td className={cx(T.bunka, 'hidden md:table-cell')}>
          <span className="block font-semibold text-ink">{NAZVY_ROL[p.rola]}</span>
          {p.dvojfaktor && <span className="block text-sm font-medium text-ink-2">dvojstupňové overenie</span>}
        </td>
        <td className={cx(T.bunka, 'hidden text-sm font-medium text-ink lg:table-cell')}>
          {p.poslednePrihlasenie ? <span className="whitespace-nowrap num">{formatujCas(p.poslednePrihlasenie)}</span> : <span className="text-ink-2">ešte sa neprihlásil</span>}
        </td>
        <td className={cx(T.bunka, !potvrdenie && T.posledny, 'w-14 py-2 pl-0 last:pr-2.5')}>
          <PonukaAkcii nazov={`Ďalšie akcie – ${p.meno}`} polozky={polozky} rz="akcie-pouzivatela" />
        </td>
      </tr>
      {potvrdenie && t && (
        <tr>
          <td colSpan={4} className={cx('px-5 pb-4 pt-1', !p.aktivny && 'bg-pas', T.posledny)}>
            {/* Zrušiť aj Esc vrátia focus na ⋯ (ponuka ho tam vrátila pred otvorením potvrdenia) */}
            <Potvrdenie otazka={t.otazka} popis={t.popis} onZrus={() => onPotvrdenie(null)} rz="potvrdenie-pouzivatela">
              <Button size="md" autoFocus onClick={() => onVykonaj(potvrdenie)}>
                {t.tlacidlo}
              </Button>
              <Button variant="secondary" size="md" onClick={() => onPotvrdenie(null)}>
                Zrušiť
              </Button>
            </Potvrdenie>
          </td>
        </tr>
      )}
    </tbody>
  )
}

/**
 * Zmeniť rolu – dialóg s výberom roly a jej dôsledkami (čo rola smie, pri vlastnom účte strata prístupu k Správe).
 * Dialóg je zároveň potvrdením: zmena sa uloží až tlačidlom „Zmeniť rolu“. Jediný aktívny admin má ostatné roly
 * vypnuté.
 */
function ZmenaRoly({
  p,
  poslednyAdmin,
  onZavri,
  onZmenena,
}: {
  p: PouzivatelVSprave
  poslednyAdmin: boolean
  onZavri: () => void
  onZmenena: (pouzivatelia: PouzivatelVSprave[], rola: Rola) => void
}) {
  const id = useId()
  const [rola, setRola] = useState<Rola>(p.rola)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'

  const uloz = async () => {
    if (pracuje || rola === p.rola) return
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await zmenRoluPouzivatela(p.id, rola)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    onZmenena(v.pouzivatelia, rola)
  }

  return (
    <Dialog
      otvoreny
      onZavri={onZavri}
      nadpis="Zmeniť rolu"
      popis={`${p.meno} · ${p.email}`}
      rz="zmena-roly"
      paticka={
        <>
          <Button type="submit" form={`${id}-formular`} disabled={rola === p.rola} aria-disabled={pracuje || undefined} className="aria-disabled:cursor-default aria-disabled:opacity-50">
            Zmeniť rolu
          </Button>
          <Button variant="quiet" onClick={onZavri}>
            Zrušiť
          </Button>
        </>
      }
    >
      <form
        id={`${id}-formular`}
        noValidate
        aria-label={`Rola – ${p.meno}`}
        onSubmit={(e) => {
          e.preventDefault()
          void uloz()
        }}
      >
        <VyberPola
          popis="Rola"
          value={rola}
          onChange={(e) => setRola(e.currentTarget.value as Rola)}
          napoveda={napovedaRoly({ ja: p.ja, povodna: p.rola, vybrana: rola, poslednyAdmin })}
          data-autofocus=""
        >
          {ROLY.map((r) => (
            <option key={r} value={r} disabled={poslednyAdmin && r !== 'admin'}>
              {NAZVY_ROL[r]}
            </option>
          ))}
        </VyberPola>
        <RiadokStavu hlasenie={hlasenie} />
      </form>
    </Dialog>
  )
}
