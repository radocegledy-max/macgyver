'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { Volba } from '@/components/ui/Volba'
import { eur, mjL, parseNum, type Cislo } from '@/lib/kalkulacia'
import type { SnimkaCeny, ZdrojVlastnejPrace } from '@/lib/kalkulacia/konfigurator/typy'
import { pridajVlastnuPracu, zdrojVlastnehoMaterialu } from '@/lib/konfigurator/dynamicky/akcie'
import { doPolaCeny, maVeci, pasMiestnosti } from '@/lib/konfigurator/dynamicky/pohlad'
import { hladajVCenniku } from '@/lib/sprava/akcie'
import type { PolozkaKonfiguratora } from '@/lib/sprava/typy'
import { useDataVyberu } from '../vyber/DataVyberu'
import { BOX_DLAZDICE, BOX_ZAPNUTEJ, HLAVICKA, ObsahHlavicky, selDlazdice } from './DlazdicaPrace'
import { useDynamicky } from './KontextDynamicky'

/** Zdroje množstva vlastnej práce (ukážka `ZDROJE`). */
const ZDROJE: { id: string; nazov: string; zdroj: ZdrojVlastnejPrace; zMiestnosti: boolean }[] = [
  { id: 'kusy', nazov: 'Kusy', zdroj: 'kusy', zMiestnosti: false },
  { id: 'rucne', nazov: 'Ručne', zdroj: 'rucne', zMiestnosti: false },
  { id: 'podlaha', nazov: 'Podlaha', zdroj: { velicina: 'podlaha' }, zMiestnosti: true },
  { id: 'steny', nazov: 'Steny', zdroj: { velicina: 'steny' }, zMiestnosti: true },
  { id: 'strop', nazov: 'Strop', zdroj: { velicina: 'strop' }, zMiestnosti: true },
  { id: 'obvod', nazov: 'Obvod', zdroj: { velicina: 'obvod' }, zMiestnosti: true },
]

const JEDNOTKY = ['ks', 'm²', 'bm', 'm', 'hod', 'kpl']
const OD_ZNAKOV = 2

type Formular = { nazov: string; mj: string; cena: string; mnozstvo: string; zdroj: string; katalog: { id: string; snimka: SnimkaCeny; predaj: Cislo | null } | null }

/** Žiadosť zvonka (kolo k23 a-B8 – „Pridať položku“ zo súvislosti): otvoriť formulár s názvom; `n` = poradie žiadosti. */
export type ZiadostVlastnej = { krok: string; nazov: string; n: number }

/**
 * „Vlastná práca“ na konci kroku (predloha `formaDl` / `htmlNova`): dlaždica, ktorá rozbalí formulár – názov práce
 * s našepkávaním z cenníka firmy (výber doplní názov, jednotku, cenu a položku cenníka), jednotka, cena za jednotku
 * a odkiaľ sa vezme množstvo (rádiá: kusy, ručne, z miestností – podlaha, steny, strop, obvod). „Pridať do kroku“
 * založí vlastnú dlaždicu kroku (oznam s Vrátiť). Otvorenie formulára rozpočet nemení.
 *
 * Materiál z prác (02, ukážka `htmlNovaOst`): „Vlastný materiál“ (názov z `texty.vlastnaPraca`) – namiesto „odkiaľ
 * množstvo“ pole Množstvo; kusové MJ majú počítadlo, ostatné zadané množstvo. Rovnako definícia bez plôch (03 –
 * „Vlastná položka“, ukážka `htmlNova`): z miestností sa tam nič neráta.
 */
export function VlastnaPraca({ krok, otvorit = null, onOtvorena }: { krok: string; otvorit?: ZiadostVlastnej | null; onOtvorena?: () => void }) {
  const { konfig, zmen, akcia, modul, kod, definicia, material: zPrac } = useDynamicky()
  // materiál z prác (02) a definícia bez plôch (03 – veci): pole Množstvo namiesto „odkiaľ množstvo“ (z miestností nie)
  // definícia s vecami a plochami (kolo k17 – 16 tapety, 17 výkon podľa plochy) ostáva pri vecnej položke ako 03
  const material = zPrac || !pasMiestnosti(definicia).plochy || maVeci(definicia)
  const veci = !zPrac && maVeci(definicia)
  const nazovDlazdice = definicia.texty.vlastnaPraca ?? 'Vlastná práca'
  const data = useDataVyberu()
  const id = useId()
  const [otvorena, setOtvorena] = useState(false)
  const jednotky = data.merneJednotky.length > 0 ? data.merneJednotky : JEDNOTKY
  // predvolená MJ formulára z definície (kolo k17 U21 – réžia „hod“), inak „ks“
  const mjVlastnej = definicia.texty.mjVlastnej
  const [f, setF] = useState<Formular>({ nazov: '', mj: mjVlastnej ?? jednotky.find((j) => j === 'ks') ?? jednotky[0] ?? 'ks', cena: '', mnozstvo: '', zdroj: 'kusy', katalog: null })
  const [chyba, setChyba] = useState<{ pole: 'nazov' | 'cena' | 'mnozstvo'; text: string } | null>(null)
  const [navrhy, setNavrhy] = useState<{ dotaz: string; polozky: PolozkaKonfiguratora[] } | null>(null)
  const poradie = useRef(0)
  const dotaz = f.katalog ? '' : f.nazov.trim()

  // „Pridať položku“ zo súvislosti (kolo k23 a-B8): formulár sa otvorí s predvyplneným názvom (stav sa upraví pri
  // vykreslení, focus do názvu po ňom) – rozpočet sa nemení, kým rozpočtár nepridá
  const [vybavena, setVybavena] = useState<number | null>(null)
  if (otvorit && otvorit.n !== vybavena) {
    setVybavena(otvorit.n)
    setOtvorena(true)
    setF((x) => ({ ...x, nazov: otvorit.nazov, katalog: null }))
    setChyba(null)
  }
  useEffect(() => {
    if (vybavena === null) return
    const el = document.getElementById(`${id}-n`)
    el?.scrollIntoView({ block: 'center' })
    el?.focus({ preventScroll: true })
    // vybavená – po návrate na krok sa formulár znova sám neotvorí
    onOtvorena?.()
    // iba pri novej žiadosti
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vybavena, id])

  useEffect(() => {
    if (!otvorena || dotaz.length < OD_ZNAKOV) return
    const cislo = ++poradie.current
    const t = setTimeout(() => {
      void hladajVCenniku(dotaz, { modulKod: kod, limit: 6, prirazka: modul.prirazka }).then((v) => {
        if (cislo === poradie.current) setNavrhy({ dotaz, polozky: v.ok ? v.polozky : [] })
      })
    }, 220)
    return () => clearTimeout(t)
  }, [dotaz, otvorena, kod, modul.prirazka])
  const aktualne = navrhy !== null && navrhy.dotaz === dotaz && dotaz.length >= OD_ZNAKOV ? navrhy.polozky : null

  const zmenPole = (zmena: Partial<Formular>) => {
    setF((x) => ({ ...x, ...zmena }))
    if (chyba) setChyba(null)
  }
  const vyber = (p: PolozkaKonfiguratora) => {
    const snimka: SnimkaCeny = { nakupMj: p.cena?.nakupMj ?? null, cennikovaCena: p.cena?.cennikovaCena ?? null, rabat: p.cena?.rabat ?? null, platnostOd: p.cenaPlatiOd, priklad: false }
    setF((x) => ({ ...x, nazov: p.nazov, mj: mjL(p.mj), cena: doPolaCeny(p.predajMj), katalog: { id: p.id, snimka, predaj: p.predajMj } }))
    setNavrhy(null)
    setChyba(null)
    requestAnimationFrame(() => document.getElementById(`${id}-c`)?.focus())
  }
  const pridaj = () => {
    const zdroj = material ? zdrojVlastnehoMaterialu(f.mj) : (ZDROJE.find((z) => z.id === f.zdroj) ?? (ZDROJE[0] as (typeof ZDROJE)[number])).zdroj
    const cena = f.cena.trim() === '' ? null : parseNum(f.cena)
    const mnozstvo = material && f.mnozstvo.trim() !== '' ? parseNum(f.mnozstvo) : null
    const v =
      material && f.mnozstvo.trim() !== '' && mnozstvo === null
        ? ({ ok: false, pole: 'mnozstvo', chyba: 'Množstvo musí byť číslo, napr. 2.' } as const)
        : f.cena.trim() !== '' && cena === null
          ? ({ ok: false, pole: 'cena', chyba: 'Cena musí byť číslo, napr. 12,50.' } as const)
          : pridajVlastnuPracu(
              akcia,
              konfig,
              { krok, nazov: f.nazov, mj: f.mj, cena, zdroj, katalog: f.katalog ? { id: f.katalog.id, snimka: f.katalog.snimka } : null, mnozstvo },
              { prirazka: modul.prirazka, predajKatalogu: f.katalog?.predaj ?? null },
            )
    if (!v.ok) {
      flushSync(() => setChyba({ pole: v.pole, text: v.chyba }))
      document.getElementById(v.pole === 'nazov' ? `${id}-n` : v.pole === 'mnozstvo' ? `${id}-q` : `${id}-c`)?.focus()
      return
    }
    if (!zmen(v.konfig, { oznam: `${veci ? 'Pridaná položka' : material ? 'Pridaný materiál' : 'Pridaná práca'}: ${f.nazov.trim()}`, fokus: selDlazdice(`nova-${krok}`) })) return
    flushSync(() => {
      setOtvorena(false)
      setF((x) => ({ nazov: '', mj: x.mj, cena: '', mnozstvo: '', zdroj: x.zdroj, katalog: null }))
    })
    const el = document.querySelector<HTMLElement>(selDlazdice(v.dlazdica))
    el?.scrollIntoView({ block: 'nearest' })
    el?.focus({ preventScroll: true })
  }

  return (
    <div data-rz="vlastna-praca" className={cx(BOX_DLAZDICE, otvorena && cx(BOX_ZAPNUTEJ, 'col-span-full'))}>
      <button
        type="button"
        aria-expanded={otvorena}
        aria-controls={otvorena ? `${id}-f` : undefined}
        onClick={() => {
          flushSync(() => setOtvorena((o) => !o))
          if (!otvorena) document.getElementById(`${id}-n`)?.focus()
        }}
        data-rz="hlavicka-dlazdice"
        data-dlazdica={`nova-${krok}`}
        className={HLAVICKA}
      >
        <ObsahHlavicky ikona="plus" nazov={nazovDlazdice} popis={material ? 'Názov, jednotka, množstvo a cena' : 'Názov, jednotka, cena a odkiaľ množstvo'} zapnuta={otvorena} />
      </button>
      {otvorena && (
        <form
          id={`${id}-f`}
          noValidate
          aria-label={nazovDlazdice}
          className="mx-3.5 flex flex-col gap-2.5 border-t border-line pb-3.5 pt-3 max-md:mx-3"
          onSubmit={(e) => {
            e.preventDefault()
            pridaj()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              flushSync(() => setOtvorena(false))
              document.querySelector<HTMLElement>(selDlazdice(`nova-${krok}`))?.focus()
            }
          }}
        >
          <Pole
            id={`${id}-n`}
            popis={veci ? 'Názov' : material ? 'Názov materiálu' : 'Názov práce'}
            value={f.nazov}
            onChange={(e) => zmenPole({ nazov: e.currentTarget.value, katalog: null })}
            placeholder={material ? 'napr. Revízne dvierka 30 × 30' : 'napr. Montáž dekoračnej lišty'}
            chyba={chyba?.pole === 'nazov' ? chyba.text : undefined}
            maxLength={500}
            autoComplete="off"
            data-rz="nazov-vlastnej-prace"
          />
          <p role="status" className="sr-only">
            {aktualne === null ? '' : aktualne.length > 0 ? `${aktualne.length} návrhov z cenníka` : ''}
          </p>
          {aktualne !== null && aktualne.length > 0 && (
            <div>
              <p className="stitok-stlpca text-ink-2">V cenníku firmy</p>
              <ul aria-label="Návrhy z cenníka" className="mt-1.5 overflow-hidden rounded-xl border border-line bg-card">
                {aktualne.map((p) => (
                  <li key={p.id} className="border-t border-line-2 first:border-t-0">
                    <button type="button" onClick={() => vyber(p)} className="flex min-h-11 w-full flex-wrap items-center gap-x-3 px-3 py-1.5 text-left transition-colors duration-150 hover:bg-vybrany">
                      <span className="min-w-0 flex-1 basis-40 text-[14px] font-bold">{p.nazov}</span>
                      <span className="whitespace-nowrap text-[13px] text-ink-2 num">{p.predajMj === null ? 'bez ceny' : `${eur(p.predajMj)} / ${mjL(p.mj)}`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className={cx('grid gap-2', material ? 'grid-cols-3 max-md:grid-cols-2' : 'grid-cols-2')}>
            <VyberPola popis="Jednotka" value={f.mj} onChange={(e) => zmenPole({ mj: e.currentTarget.value })}>
              {(jednotky.includes(f.mj) ? jednotky : [f.mj, ...jednotky]).map((j) => (
                <option key={j} value={j}>
                  {mjL(j)}
                </option>
              ))}
            </VyberPola>
            {material && (
              <Pole
                id={`${id}-q`}
                popis="Množstvo"
                inputMode="decimal"
                value={f.mnozstvo}
                onChange={(e) => zmenPole({ mnozstvo: e.currentTarget.value })}
                placeholder="1"
                chyba={chyba?.pole === 'mnozstvo' ? chyba.text : undefined}
                autoComplete="off"
                data-rz="mnozstvo-vlastnej-prace"
              />
            )}
            <Pole
              id={`${id}-c`}
              popis="Cena za jednotku"
              jednotka="€"
              inputMode="decimal"
              value={f.cena}
              onChange={(e) => zmenPole({ cena: e.currentTarget.value })}
              placeholder="0,00"
              chyba={chyba?.pole === 'cena' ? chyba.text : undefined}
              autoComplete="off"
              data-rz="cena-vlastnej-prace"
            />
          </div>
          {!material && (
          <fieldset className="m-0 min-w-0 border-0 p-0" data-rz="zdroj-vlastnej-prace">
            <legend className="mb-1.5 p-0 text-sm font-bold text-ink">Odkiaľ sa vezme množstvo</legend>
            <div className="flex flex-wrap gap-1.5">
              {ZDROJE.map((z) => (
                <Volba key={z.id} name={`${id}-zdroj`} value={z.id} checked={f.zdroj === z.id} onVyber={() => zmenPole({ zdroj: z.id })} doplnok={z.zMiestnosti ? 'z miestností' : undefined}>
                  {z.nazov}
                </Volba>
              ))}
            </div>
          </fieldset>
          )}
          <div>
            <Button type="submit" variant="secondary" data-rz="pridat-vlastnu-pracu">
              <Icon name="plus" size={16} />
              Pridať do kroku
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
