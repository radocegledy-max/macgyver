'use client'

import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import type { Dlazdica, Id, Parameter, PodmienkaPrace } from '@/lib/kalkulacia/konfigurator/typy'
import { doCnfPrace, zCnfPrace, type AtomPrace, type CnfPrace, type LiteralPrace } from '@/lib/sprava/definicia/podmienky'
import { textPodmienkyPrace } from '@/lib/sprava/definicia/texty'
import { znackaZTextu } from '@/lib/sprava/definicia/upravy'

/** Parametre práce, na ktoré sa dá pýtať (s voľbami alebo zaškrtnutie). */
const doPodmienky = (p: Parameter) => 'volby' in p || p.typ === 'prepinac'

type Operator = 'je' | 'nieJe' | 'ma' | 'nema' | 'zapnuty' | 'vypnuty' | 'zapnuta' | 'vypnuta'

function operator(l: LiteralPrace): Operator {
  const a = l.atom
  if ('sucast' in a) return a.zapnuta ? 'zapnuta' : 'vypnuta'
  if ('zapnuty' in a) return a.zapnuty ? 'zapnuty' : 'vypnuty'
  if ('znacka' in a) return l.nie ? 'nema' : 'ma'
  return l.nie ? 'nieJe' : 'je'
}

function literalPreParameter(p: Parameter, op?: Operator): LiteralPrace {
  if (p.typ === 'prepinac') return { atom: { parameter: p.id, zapnuty: op !== 'vypnuty' }, nie: false }
  const prva = 'volby' in p ? (p.volby[0]?.id ?? '') : ''
  if (op === 'ma' || op === 'nema') {
    const znacka = 'volby' in p ? (p.volby.flatMap((v) => v.znacky)[0] ?? 'znacka') : 'znacka'
    return { atom: { parameter: p.id, znacka }, nie: op === 'nema' }
  }
  return { atom: { parameter: p.id, je: [prva] }, nie: op === 'nieJe' }
}

/** Hodnota výberu „Čo“: parameter `p:<id>` alebo súčasť práce `s:<id>`. */
const kluc = (a: AtomPrace) => ('sucast' in a ? `s:${a.sucast}` : `p:${a.parameter}`)

export type PodmienkaPraceProps = {
  /** „Iba pri“, „Iba keď“ */
  popis: string
  hodnota: PodmienkaPrace | null
  onZmen: (p: PodmienkaPrace | null) => void
  /** dlaždica práce zdroja (jej parametre a súčasti); null = práca už nie je */
  praca: Pick<Dlazdica, 'nazov' | 'parametre' | 'sucasti'> | null
  /** text možnosti bez podmienky */
  vzdy?: string
  /** napoveda pod prepínačom (príklad) */
  napoveda?: string
  /** podmienka musí byť (odporúčanie variantu) – bez „Pri každej práci“, posledný riadok sa neodoberie */
  povinna?: boolean
  rz?: string
}

/**
 * Podmienka nad prácou zdroja (materiál k práci, docs/KONFIGURATOR-MATERIAL.md §7): „Pri každej práci“ alebo riadky
 * „a zároveň“ z „alebo“ jednoduchých podmienok nad voľbami práce (Materiál je Murovaná) a jej súčasťami (práca má
 * zapnuté Sieťka) – ako podmienka výskytu, iba nad prácou iného konfigurátora. Pod tým veta, čo podmienka znamená.
 */
export function PodmienkaPraceEditor({ popis, hodnota, onZmen, praca, vzdy = 'Pri každej práci', napoveda, povinna = false, rz }: PodmienkaPraceProps) {
  const parametre = (praca?.parametre ?? []).filter(doPodmienky)
  const sucasti = praca?.sucasti ?? []
  const c = doCnfPrace(hodnota)
  const nastav = (n: CnfPrace) => {
    const p = zCnfPrace(n)
    if (p !== null || !povinna) onZmen(p)
  }
  const novy = (): LiteralPrace | null => (parametre[0] ? literalPreParameter(parametre[0]) : sucasti[0] ? { atom: { sucast: sucasti[0].id, zapnuta: true }, nie: false } : null)
  const moze = parametre.length > 0 || sucasti.length > 0
  return (
    <fieldset className="min-w-0" data-rz={rz ?? 'podmienka-prace'}>
      <legend className={TRIEDA_STITKU}>{popis}</legend>
      {povinna ? null : !moze && hodnota === null ? (
        <p className="mt-1 text-[13px] font-medium text-ink-2">{vzdy} – práca nemá voľby ani súčasti, na ktoré by sa dalo pýtať.</p>
      ) : (
        <Segmented
          label={popis}
          value={hodnota === null ? 'vzdy' : 'ked'}
          onChange={(x) => {
            const l = novy()
            if (x === 'vzdy') onZmen(null)
            else if (l) nastav([[l]])
          }}
          options={[
            { value: 'vzdy', label: vzdy },
            { value: 'ked', label: 'Iba keď…' },
          ]}
          className="mt-1.5 max-w-sm"
        />
      )}
      {napoveda && hodnota === null && moze && <p className="mt-1 text-[13px] font-medium text-ink-2">{napoveda}</p>}
      {c.length > 0 && (
        <div className="mt-2 grid gap-2">
          {c.map((k, ki) => (
            <div key={ki} className="grid gap-1.5">
              {ki > 0 && <p className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-2">a zároveň</p>}
              <div className="grid gap-1.5 rounded-xl bg-card-2 p-2">
                {k.map((l, li) => (
                  <div key={li}>
                    {li > 0 && <p className="px-1 pb-1 text-[11px] font-extrabold uppercase tracking-[0.06em] text-ink-2">alebo</p>}
                    <RiadokLiteralu
                      l={l}
                      parametre={parametre}
                      sucasti={sucasti}
                      onZmen={(nl) => nastav(c.map((kk, i) => (i === ki ? kk.map((ll, j) => (j === li ? nl : ll)) : kk)))}
                      onOdober={() => nastav(c.map((kk, i) => (i === ki ? kk.filter((_, j) => j !== li) : kk)))}
                    />
                  </div>
                ))}
                <Button
                  variant="quiet"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => {
                    const l = novy()
                    if (l) nastav(c.map((kk, i) => (i === ki ? [...kk, l] : kk)))
                  }}
                >
                  + alebo
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="pridat"
            size="sm"
            className="justify-self-start"
            onClick={() => {
              const l = novy()
              if (l) nastav([...c, [l]])
            }}
          >
            + a zároveň
          </Button>
          {!povinna && (
            <p className="text-[13px] font-medium text-ink-2" data-rz="veta-podmienky-prace">
              Iba keď {textPodmienkyPrace(praca, hodnota)}.
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}

function RiadokLiteralu({
  l,
  parametre,
  sucasti,
  onZmen,
  onOdober,
}: {
  l: LiteralPrace
  parametre: Parameter[]
  sucasti: Pick<Dlazdica, 'sucasti'>['sucasti']
  onZmen: (l: LiteralPrace) => void
  onOdober: () => void
}) {
  const a = l.atom
  const p = 'parameter' in a ? parametre.find((x) => x.id === a.parameter) : undefined
  const s = 'sucast' in a ? sucasti.find((x) => x.id === a.sucast) : undefined
  const op = operator(l)
  const volby = p && 'volby' in p ? p.volby : []
  const zname = p !== undefined || s !== undefined
  return (
    <div className="flex flex-wrap items-end gap-2" data-rz="riadok-podmienky-prace">
      <VyberPola
        popis="Čo"
        value={kluc(a)}
        onChange={(e) => {
          const [druh, id] = [e.currentTarget.value.slice(0, 1), e.currentTarget.value.slice(2)]
          if (druh === 's') return onZmen({ atom: { sucast: id, zapnuta: true }, nie: false })
          const novy = parametre.find((x) => x.id === id)
          if (novy) onZmen(literalPreParameter(novy))
        }}
        className="min-w-0 flex-1 basis-36"
      >
        {!zname && <option value={kluc(a)}>{'sucast' in a ? 'súčasť, ktorá už nie je' : 'voľba, ktorá už nie je'}</option>}
        {parametre.length > 0 && (
          <optgroup label="Voľba práce">
            {parametre.map((x) => (
              <option key={x.id} value={`p:${x.id}`}>
                {x.nazov}
              </option>
            ))}
          </optgroup>
        )}
        {sucasti.length > 0 && (
          <optgroup label="Súčasť práce">
            {sucasti.map((x) => (
              <option key={x.id} value={`s:${x.id}`}>
                {x.nazov}
              </option>
            ))}
          </optgroup>
        )}
      </VyberPola>
      <VyberPola
        popis="Ako"
        value={op}
        onChange={(e) => {
          const o = e.currentTarget.value as Operator
          if ('sucast' in a) return onZmen({ atom: { sucast: a.sucast, zapnuta: o === 'zapnuta' }, nie: false })
          if (!p) return
          if (o === 'je' || o === 'nieJe') onZmen({ atom: 'je' in a ? a : literalPreParameter(p, o).atom, nie: o === 'nieJe' })
          else onZmen(literalPreParameter(p, o))
        }}
        className="min-w-0 basis-36"
      >
        {'sucast' in a ? (
          <>
            <option value="zapnuta">je zapnutá</option>
            <option value="vypnuta">nie je zapnutá</option>
          </>
        ) : p?.typ === 'prepinac' ? (
          <>
            <option value="zapnuty">je zaškrtnuté</option>
            <option value="vypnuty">nie je zaškrtnuté</option>
          </>
        ) : (
          <>
            <option value="je">je</option>
            <option value="nieJe">nie je</option>
            <option value="ma">má značku</option>
            <option value="nema">nemá značku</option>
          </>
        )}
      </VyberPola>
      <button type="button" onClick={onOdober} aria-label="Odobrať podmienku" className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-card hover:text-ink">
        <Icon name="zavriet" size={16} />
      </button>
      {'je' in a && (
        <fieldset className="w-full">
          <legend className="sr-only">Voľby {p?.nazov ?? ''}</legend>
          <div className="flex flex-wrap gap-1.5">
            {volby.map((v) => {
              const zaskrtnuta = a.je.includes(v.id)
              return (
                <label key={v.id} className={cx('inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola', zaskrtnuta && 'text-accent-ink')}>
                  <input
                    type="checkbox"
                    checked={zaskrtnuta}
                    onChange={(e) => {
                      const nove: Id[] = e.currentTarget.checked ? [...a.je, v.id] : a.je.filter((x) => x !== v.id)
                      onZmen({ atom: { parameter: a.parameter, je: nove.length ? nove : [v.id] }, nie: l.nie })
                    }}
                  />
                  {v.nazov}
                </label>
              )
            })}
          </div>
        </fieldset>
      )}
      {'znacka' in a && (
        <Pole
          popis="Značka voľby"
          value={a.znacka}
          onChange={(e) => onZmen({ atom: { parameter: a.parameter, znacka: znackaZTextu(e.currentTarget.value) ?? '' }, nie: l.nie })}
          napoveda="Voľby práce so značkou (aj vlastné voľby, ktoré ju dostanú)."
          className="w-full"
        />
      )}
    </div>
  )
}
