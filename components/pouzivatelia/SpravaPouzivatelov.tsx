'use client'

import Link from 'next/link'
import { useId, useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Segmented } from '@/components/ui/Segmented'
import { RiadokStavu, Stitok, type Hlasenie } from '@/components/zakazky/spolocne'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { NAZVY_ROL, type Rola } from '@/lib/auth/role'
import {
  aktivujPouzivatelaVSprave,
  deaktivujPouzivatelaVSprave,
  resetujHesloPouzivatela,
  zmenRoluPouzivatela,
  type PouzivatelVSprave,
} from '@/lib/data/pouzivatelia'
import { plural } from '@/lib/kalkulacia/format'
import { TRASY } from '@/lib/moduly'
import { formatujCas } from '@/lib/store/texty'
import { DocasneHeslo, type ZobrazeneHeslo } from './DocasneHeslo'
import { MOZNOSTI_ROLY, NovyPouzivatel, POPIS_ROLY } from './NovyPouzivatel'

/** Stĺpce zoznamu ako tabuľka modulov Zhrnutia (Main:1453): 1 stĺpec → lg 6. */
const STLPCE = 'lg:grid-cols-[minmax(0,1.5fr)_120px_minmax(0,1fr)_48px_190px_auto]'
const HLAVICKA = `hidden items-center gap-x-3 px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3 lg:grid ${STLPCE}`

type Potvrdenie =
  | { druh: 'rola'; p: PouzivatelVSprave; rola: Rola }
  | { druh: 'reset'; p: PouzivatelVSprave }
  | { druh: 'deaktivovat'; p: PouzivatelVSprave }
  | { druh: 'aktivovat'; p: PouzivatelVSprave }

function textPoctu(pouzivatelia: PouzivatelVSprave[]): string {
  const deaktivovani = pouzivatelia.filter((p) => !p.aktivny).length
  const pocet = plural(pouzivatelia.length, 'používateľ', 'používatelia', 'používateľov')
  return deaktivovani > 0 ? `${pocet} · ${plural(deaktivovani, 'deaktivovaný', 'deaktivovaní', 'deaktivovaných')}` : pocet
}

/** Otázka a vysvetlenie potvrdenia (tiché `alertdialog` ako „Odoslať verziu“ v Prehľade zákaziek). */
function textPotvrdenia(x: Potvrdenie): { otazka: string; popis: string; tlacidlo: string } {
  switch (x.druh) {
    case 'rola':
      return {
        otazka: x.p.ja ? `Zmeniť vlastnú rolu na ${NAZVY_ROL[x.rola]}?` : `Zmeniť rolu ${x.p.meno} na ${NAZVY_ROL[x.rola]}?`,
        popis: x.p.ja
          ? 'Prídete o prístup k Nastaveniam a správe používateľov. Vrátiť ho môže iba iný admin.'
          : `${POPIS_ROLY[x.rola]} Zmena platí hneď, aj v otvorených oknách po ich obnovení.`,
        tlacidlo: 'Zmeniť rolu',
      }
    case 'reset':
      return {
        otazka: `Resetovať heslo pre ${x.p.meno}?`,
        popis: 'Vytvorí sa nové dočasné heslo, staré prestane platiť a všetky jeho prihlásenia zaniknú. Pri prihlásení si heslo musí zmeniť.',
        tlacidlo: 'Resetovať heslo',
      }
    case 'deaktivovat':
      return {
        otazka: `Deaktivovať ${x.p.meno}?`,
        popis: 'Neprihlási sa a jeho prihlásenia zaniknú hneď. Údaje a história zmien ostanú; účet môžete neskôr znova aktivovať.',
        tlacidlo: 'Deaktivovať',
      }
    case 'aktivovat':
      return {
        otazka: `Znova aktivovať ${x.p.meno}?`,
        popis: 'Bude sa môcť prihlásiť svojím doterajším heslom.',
        tlacidlo: 'Aktivovať',
      }
  }
}

/**
 * Používatelia (R20, iba Admin) – poskladané z prvkov dizajnu: nadpis ako Prehľad zákaziek, „Pridať používateľa“
 * (formulár ako „Založiť zákazku“), zoznam v štýle tabuľky modulov Zhrnutia (pri 390 px karty), štítky stavu
 * a úprava v rozbalenom paneli riadku (zmena roly, reset hesla, deaktivácia / aktivácia) – všetko s potvrdením.
 * Dočasné heslo sa ukáže raz s kopírovaním a upozornením. Poistky (vlastný účet, posledný admin) stráži server;
 * obrazovka ich vysvetlí vopred.
 */
export function SpravaPouzivatelov({ pouzivatelia: pociatocni }: { pouzivatelia: PouzivatelVSprave[] }) {
  const id = useId()
  const [pouzivatelia, setPouzivatelia] = useState(pociatocni)
  const [novy, setNovy] = useState(false)
  const [heslo, setHeslo] = useState<ZobrazeneHeslo | null>(null)
  const [otvoreny, setOtvoreny] = useState<string | null>(null)
  const [potvrdenie, setPotvrdenie] = useState<Potvrdenie | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const { ref } = useNabehStranky<HTMLDivElement>()
  const aktivniAdmini = pouzivatelia.filter((p) => p.rola === 'admin' && p.aktivny).length

  const vykonaj = async (x: Potvrdenie) => {
    setPotvrdenie(null)
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    if (x.druh === 'reset') {
      const v = await resetujHesloPouzivatela(x.p.id)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
      setPouzivatelia(v.pouzivatelia)
      setHlasenie(null)
      setOtvoreny(null)
      setHeslo({ meno: x.p.meno, email: x.p.email, heslo: v.docasneHeslo, druh: 'reset' })
      return
    }
    const v =
      x.druh === 'rola'
        ? await zmenRoluPouzivatela(x.p.id, x.rola)
        : x.druh === 'deaktivovat'
          ? await deaktivujPouzivatelaVSprave(x.p.id)
          : await aktivujPouzivatelaVSprave(x.p.id)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setPouzivatelia(v.pouzivatelia)
    setOtvoreny(null)
    const sprava =
      x.druh === 'rola'
        ? `${x.p.meno} má rolu ${NAZVY_ROL[x.rola]}.`
        : x.druh === 'deaktivovat'
          ? `${x.p.meno} je deaktivovaný – neprihlási sa.`
          : `${x.p.meno} je znova aktívny.`
    setHlasenie({ druh: 'ok', text: sprava })
    // vlastná rola admina zmenená: obrazovka správy už pre neho neplatí
    if (x.druh === 'rola' && x.p.ja) window.location.assign(TRASY.ucet)
  }

  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink-2">
            <Link href={TRASY.nastavenia} className="rounded-md underline-offset-2 hover:text-ink hover:underline">
              Nastavenia
            </Link>{' '}
            · iba administrátor
          </p>
          <h1 className="mt-2 font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Používatelia</h1>
          <p className="mt-2 text-sm text-ink-2" data-rz="pocet-pouzivatelov">
            {textPoctu(pouzivatelia)}
          </p>
        </div>
        {!novy && (
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              setHeslo(null)
              setNovy(true)
            }}
          >
            <Icon name="plus" />
            Pridať používateľa
          </Button>
        )}
      </div>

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
      {heslo && <DocasneHeslo udaje={heslo} onHotovo={() => setHeslo(null)} />}

      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      <section aria-labelledby={`${id}-zoznam`} className="mt-8 rounded-3xl bg-card p-3 elev-card md:p-5" data-pcard>
        <h2 id={`${id}-zoznam`} className="sr-only">
          Zoznam používateľov
        </h2>
        <div aria-hidden="true" className={HLAVICKA}>
          <span>Používateľ</span>
          <span>Rola</span>
          <span>Stav</span>
          <span>2FA</span>
          <span>Posledné prihlásenie</span>
          <span className="w-[86px]" />
        </div>
        <ul aria-label="Používatelia">
          {pouzivatelia.map((p) => (
            <RiadokPouzivatela
              key={p.id}
              p={p}
              otvoreny={otvoreny === p.id}
              onPrepni={() => {
                setPotvrdenie(null)
                setOtvoreny(otvoreny === p.id ? null : p.id)
              }}
              poslednyAdmin={p.rola === 'admin' && p.aktivny && aktivniAdmini <= 1}
              pracuje={pracuje}
              potvrdenie={potvrdenie?.p.id === p.id ? potvrdenie : null}
              onPotvrdenie={setPotvrdenie}
              onVykonaj={(x) => void vykonaj(x)}
            />
          ))}
        </ul>
      </section>
    </div>
  )
}

function RiadokPouzivatela({
  p,
  otvoreny,
  onPrepni,
  poslednyAdmin,
  pracuje,
  potvrdenie,
  onPotvrdenie,
  onVykonaj,
}: {
  p: PouzivatelVSprave
  otvoreny: boolean
  onPrepni: () => void
  poslednyAdmin: boolean
  pracuje: boolean
  potvrdenie: Potvrdenie | null
  onPotvrdenie: (x: Potvrdenie | null) => void
  onVykonaj: (x: Potvrdenie) => void
}) {
  const id = useId()
  const [rola, setRola] = useState<Rola>(p.rola)
  const prihlasenie = p.poslednePrihlasenie ? formatujCas(p.poslednePrihlasenie) : '—'
  const t = potvrdenie && textPotvrdenia(potvrdenie)

  return (
    <li data-pouzivatel={p.email} className={cx('border-b border-line last:border-b-0', !p.aktivny && 'opacity-80')}>
      <div className={cx('grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl px-2 py-2', STLPCE)}>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {p.meno}
            {p.ja && <Stitok ton="skupina">vy</Stitok>}
          </span>
          <span className="block truncate text-xs text-ink-2">{p.email}</span>
        </span>
        <span className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-2 lg:contents">
          <span className="lg:text-sm lg:text-ink">
            <span className="lg:hidden">Rola: </span>
            {NAZVY_ROL[p.rola]}
          </span>
          <span className="flex flex-wrap gap-1">
            {p.aktivny ? <Badge tone="profit">aktívny</Badge> : <Stitok>deaktivovaný</Stitok>}
            {p.aktivny && p.musiZmenitHeslo && <Stitok>čaká na zmenu hesla</Stitok>}
          </span>
          <span className="lg:text-sm lg:text-ink">
            <span className="lg:hidden">2FA: </span>
            {p.dvojfaktor ? 'áno' : 'nie'}
          </span>
          <span className="num lg:text-sm lg:text-ink">
            <span className="lg:hidden">Posledné prihlásenie: </span>
            {prihlasenie}
          </span>
        </span>
        <span className="col-start-2 row-start-1 self-start lg:col-start-auto lg:row-start-auto lg:self-center">
          <Button
            variant="ghost"
            size="tight"
            aria-expanded={otvoreny}
            aria-controls={otvoreny ? `${id}-panel` : undefined}
            aria-label={`Upraviť – ${p.meno}`}
            onClick={onPrepni}
          >
            Upraviť
            <Icon name="chevron" size={16} className={otvoreny ? '-rotate-90' : 'rotate-90'} />
          </Button>
        </span>
      </div>

      {otvoreny && (
        <div id={`${id}-panel`} data-rz="panel-pouzivatela" className="mx-2 mb-3 rounded-2xl bg-card-2 p-3 md:p-4">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
            <div className="min-w-0">
              <p aria-hidden="true" className="text-xs text-ink-2">
                Rola
              </p>
              <Segmented
                label={`Rola – ${p.meno}`}
                value={rola}
                onChange={setRola}
                options={MOZNOSTI_ROLY.map((o) => ({ ...o, disabled: poslednyAdmin && o.value !== 'admin' }))}
                className="mt-1 flex-wrap"
              />
            </div>
            <Button size="md" disabled={pracuje || rola === p.rola} onClick={() => onPotvrdenie({ druh: 'rola', p, rola })}>
              Zmeniť rolu
            </Button>
          </div>
          <p className="mt-1 text-xs text-ink-2">
            {poslednyAdmin
              ? 'Jediný aktívny admin si rolu nemôže odobrať – najprv urobte adminom niekoho iného.'
              : POPIS_ROLY[rola]}
          </p>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
            <Button variant="plain" size="md" disabled={pracuje || p.ja} onClick={() => onPotvrdenie({ druh: 'reset', p })}>
              Resetovať heslo
            </Button>
            {p.aktivny ? (
              <Button variant="plain" size="md" disabled={pracuje || p.ja} onClick={() => onPotvrdenie({ druh: 'deaktivovat', p })}>
                Deaktivovať
              </Button>
            ) : (
              <Button variant="plain" size="md" disabled={pracuje} onClick={() => onPotvrdenie({ druh: 'aktivovat', p })}>
                Aktivovať
              </Button>
            )}
          </div>
          {p.ja && (
            <p className="mt-1 text-xs text-ink-2">
              Vlastný účet nemôžete deaktivovať. Heslo si zmeňte v časti{' '}
              <Link href={TRASY.ucet} className="font-semibold text-ink underline underline-offset-2">
                Môj účet
              </Link>
              .
            </p>
          )}

          {potvrdenie && t && (
            <div role="alertdialog" aria-labelledby={`${id}-otazka`} aria-describedby={`${id}-popis`} className="mt-3 rounded-2xl bg-warn-soft p-4 text-warn-ink">
              <p id={`${id}-otazka`} className="text-sm font-semibold">
                {t.otazka}
              </p>
              <p id={`${id}-popis`} className="mt-1 text-sm">
                {t.popis}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="md" autoFocus onClick={() => onVykonaj(potvrdenie)}>
                  {t.tlacidlo}
                </Button>
                <Button variant="plain" size="md" onClick={() => onPotvrdenie(null)}>
                  Zrušiť
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
