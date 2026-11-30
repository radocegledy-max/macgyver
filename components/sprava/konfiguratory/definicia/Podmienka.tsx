'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import { jeVecVMriezke } from '@/lib/kalkulacia/konfigurator'
import type { DefiniciaKonfiguratora, Dlazdica, Id, Parameter, PodmienkaStavu, PodmienkaVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { doCnf, jednoduchyStav, zCnf, zJednoduchehoStavu, type Atom, type Cnf, type Literal, type PrvokStavu } from '@/lib/sprava/definicia/podmienky'
import { textPodmienky, textPodmienkyStavu } from '@/lib/sprava/definicia/texty'
import { maKarty, znackaZTextu } from '@/lib/sprava/definicia/upravy'
import { useMenoZnacky } from './kontext'

/** Parametre, ktoré sa dajú dať do podmienky (s voľbami alebo zaškrtnutie). */
const doPodmienky = (p: Parameter) => 'volby' in p || p.typ === 'prepinac'

type Operator = 'je' | 'nieJe' | 'ma' | 'nema' | 'zapnuty' | 'vypnuty'

function operator(l: Literal): Operator {
  if ('zapnuty' in l.atom) return l.atom.zapnuty ? 'zapnuty' : 'vypnuty'
  if ('znacka' in l.atom) return l.nie ? 'nema' : 'ma'
  return l.nie ? 'nieJe' : 'je'
}

function literalPreParameter(p: Parameter, op?: Operator): Literal {
  if (p.typ === 'prepinac') return { atom: { parameter: p.id, zapnuty: op !== 'vypnuty' }, nie: false }
  const prva = 'volby' in p ? (p.volby[0]?.id ?? '') : ''
  if (op === 'ma' || op === 'nema') {
    const znacka = 'volby' in p ? (p.volby.flatMap((v) => v.znacky)[0] ?? 'znacka') : 'znacka'
    return { atom: { parameter: p.id, znacka }, nie: op === 'nema' }
  }
  return { atom: { parameter: p.id, je: [prva] }, nie: op === 'nieJe' }
}

export type PodmienkaVyskytuProps = {
  /** „Zobraziť“, „Počíta sa“, „Pridať text“ */
  popis: string
  hodnota: PodmienkaVyskytu | null
  onZmen: (p: PodmienkaVyskytu | null) => void
  dlazdica: Pick<Dlazdica, 'parametre'>
  /** parameter, ktorý podmienku má (sám na seba odkazovať nesmie) */
  bezParametra?: Id
  /** text možnosti bez podmienky (predvolene „Vždy“) */
  vzdy?: string
  /** podmienka je povinná (veta v bloku – „Pri voľbe …“): bez prepínača „Vždy / Keď…“, iba riadky podmienky */
  povinna?: boolean
  rz?: string
}

/**
 * Podmienka nad parametrami výskytu bez vnárania: „Vždy“ alebo riadky „a zároveň“, v každom „alebo“ jednoduchých
 * podmienok (parameter · je / nie je / má značku / nemá značku / zaškrtnuté · voľby).
 */
export function PodmienkaVyskytuEditor({ popis, hodnota, onZmen, dlazdica, bezParametra, vzdy = 'Vždy', povinna = false, rz }: PodmienkaVyskytuProps) {
  const parametre = dlazdica.parametre.filter((p) => p.id !== bezParametra && doPodmienky(p))
  const c = doCnf(hodnota)
  const nastav = (n: Cnf) => onZmen(zCnf(n))
  const novy = (): Literal | null => (parametre[0] ? literalPreParameter(parametre[0]) : null)
  return (
    <fieldset className="min-w-0" data-rz={rz ?? 'podmienka'}>
      <legend className={TRIEDA_STITKU}>{popis}</legend>
      {povinna ? null : parametre.length === 0 && hodnota === null ? (
        <p className="mt-1 text-[13px] font-medium text-ink-2">{vzdy} – podmienka potrebuje parameter s voľbami alebo zaškrtnutie.</p>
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
            { value: 'ked', label: 'Keď…' },
          ]}
          className="mt-1.5 max-w-xs"
        />
      )}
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
                      onZmen={(nl) => nastav(c.map((kk, i) => (i === ki ? kk.map((ll, j) => (j === li ? nl : ll)) : kk)))}
                      onOdober={() => {
                        const n = c.map((kk, i) => (i === ki ? kk.filter((_, j) => j !== li) : kk))
                        // povinná podmienka nesmie ostať prázdna – posledný riadok sa neodoberie
                        if (!povinna || zCnf(n) !== null) nastav(n)
                      }}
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
        </div>
      )}
    </fieldset>
  )
}

function RiadokLiteralu({ l, parametre, onZmen, onOdober }: { l: Literal; parametre: Parameter[]; onZmen: (l: Literal) => void; onOdober: () => void }) {
  const p = parametre.find((x) => x.id === l.atom.parameter)
  const op = operator(l)
  const volby = p && 'volby' in p ? p.volby : []
  const zoznam = p ? parametre : [{ id: l.atom.parameter, nazov: 'neznámy parameter', typ: 'info', volby: [], predvolena: null, podmienka: null } as Parameter, ...parametre]
  return (
    <div className="flex flex-wrap items-end gap-2" data-rz="riadok-podmienky">
      <VyberPola
        popis="Parameter"
        value={l.atom.parameter}
        onChange={(e) => {
          const novy = parametre.find((x) => x.id === e.currentTarget.value)
          if (novy) onZmen(literalPreParameter(novy))
        }}
        className="min-w-0 flex-1 basis-32"
      >
        {zoznam.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nazov}
          </option>
        ))}
      </VyberPola>
      <VyberPola
        popis="Ako"
        value={op}
        onChange={(e) => {
          const o = e.currentTarget.value as Operator
          if (!p) return
          if (o === 'je' || o === 'nieJe') onZmen({ atom: 'je' in l.atom ? l.atom : (literalPreParameter(p, o).atom as Atom), nie: o === 'nieJe' })
          else onZmen(literalPreParameter(p, o))
        }}
        className="min-w-0 basis-36"
      >
        {p?.typ === 'prepinac' ? (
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
      {'je' in l.atom && (
        <fieldset className="w-full">
          <legend className="sr-only">Voľby parametra {p?.nazov}</legend>
          <div className="flex flex-wrap gap-1.5">
            {volby.map((v) => {
              const je = (l.atom as Extract<Atom, { je: Id[] }>).je
              const zaskrtnuta = je.includes(v.id)
              return (
                <label key={v.id} className={cx('inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola', zaskrtnuta && 'text-accent-ink')}>
                  <input
                    type="checkbox"
                    checked={zaskrtnuta}
                    onChange={(e) => {
                      const nove = e.currentTarget.checked ? [...je, v.id] : je.filter((x) => x !== v.id)
                      onZmen({ atom: { parameter: l.atom.parameter, je: nove.length ? nove : [v.id] }, nie: l.nie })
                    }}
                  />
                  {v.nazov}
                </label>
              )
            })}
          </div>
        </fieldset>
      )}
      {'znacka' in l.atom && <ZnackaVolby atom={l.atom} p={p} onZmen={(znacka) => onZmen({ atom: { parameter: l.atom.parameter, znacka }, nie: l.nie })} />}
    </div>
  )
}

/**
 * Značka voľby v podmienke ľudsky (k22 C8, kolo k23 b-C5): výber zo značiek volieb parametra menom značky
 * (`useMenoZnacky` – „Podložka“, nie „podlozka“) a pod ním voľby, ktoré ju majú. Parameter bez značiek volieb (značku
 * dostávajú až vlastné voľby) ostáva pri poli na text.
 */
function ZnackaVolby({ atom, p, onZmen }: { atom: { znacka: string }; p: Parameter | undefined; onZmen: (znacka: string) => void }) {
  const meno = useMenoZnacky()
  const volby = p && 'volby' in p ? p.volby : []
  const zname = [...new Set([...volby.flatMap((v) => v.znacky), ...(p && 'vlastna' in p && p.vlastna && 'znacky' in p.vlastna ? p.vlastna.znacky : [])])]
  const velkym = (t: string) => t.charAt(0).toLocaleUpperCase('sk') + t.slice(1)
  if (zname.length === 0) {
    return (
      <Pole
        popis="Značka voľby"
        value={atom.znacka}
        onChange={(e) => onZmen(znackaZTextu(e.currentTarget.value) ?? '')}
        napoveda="Voľby so značkou (aj vlastné voľby, ktoré ju dostanú)."
        className="w-full"
      />
    )
  }
  const sZnackou = volby.filter((v) => v.znacky.includes(atom.znacka)).map((v) => v.nazov)
  return (
    <VyberPola
      popis="Značka voľby"
      value={atom.znacka}
      onChange={(e) => onZmen(e.currentTarget.value)}
      napoveda={sZnackou.length > 0 ? `Značku majú voľby ${sZnackou.join(', ')} (aj vlastné voľby, ktoré ju dostanú).` : 'Značku dostávajú vlastné voľby.'}
      className="w-full"
      data-rz="znacka-volby"
    >
      {!zname.includes(atom.znacka) && <option value={atom.znacka}>{velkym(meno(atom.znacka))}</option>}
      {zname.map((z) => (
        <option key={z} value={z}>
          {velkym(meno(z))}
        </option>
      ))}
    </VyberPola>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Podmienka stavu (detaily, odporúčania)
// ---------------------------------------------------------------------------------------------------------------

const kluc = (p: PrvokStavu) => `${p.druh}:${p.id}`

/**
 * Dlaždica podmienky smie mať „a jej voľba je …“ (docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 5): vec v kroku
 * s mriežkou s parametrom s voľbami (prázdny stĺpec sa neráta, voľba stĺpca rozhoduje – nový vývod / výmena), alebo
 * podmienka voľbu už má. Inde (01 – 03) sa neponúka.
 */
function dlazdicaSVolbou(def: DefiniciaKonfiguratora, p: PrvokStavu): Dlazdica | null {
  if (p.druh !== 'dlazdica') return null
  const dl = def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === p.id)
  if (!dl) return null
  return p.ak !== undefined || (jeVecVMriezke(def, dl.id) && dl.parametre.some(doPodmienky)) ? dl : null
}

function VyberPrvkov({ popis, prvky, onZmen, def }: { popis: string; prvky: PrvokStavu[]; onZmen: (p: PrvokStavu[]) => void; def: DefiniciaKonfiguratora }) {
  const meno = useMenoZnacky()
  const id = useId()
  const [volba, setVolba] = useState<string | null>(null)
  const dlazdica = (p: PrvokStavu) => def.kroky.flatMap((k) => [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]).find((d) => d.id === p.id)
  const nazov = (p: PrvokStavu) => (p.druh === 'krok' ? `čokoľvek v kroku ${def.kroky.find((k) => k.id === p.id)?.nazov ?? ''}` : (dlazdica(p)?.nazov ?? 'dlaždica, ktorá už nie je'))
  const vybrane = new Set(prvky.map(kluc))
  const otvoreny = prvky.find((p) => kluc(p) === volba)
  // „s miestnosťou“ (05 – odporúčanie podložky a líšt až pri podlahe, ktorá má miestnosť): dlaždica z miestností
  // v definícii s kartami, alebo prvok, ktorý to už má
  const sMiestnostou = (p: PrvokStavu) => p.druh === 'dlazdica' && (p.sMiestnostou === true || (maKarty(def) && dlazdica(p)?.mnozstvo.druh === 'miestnosti'))
  const dlOtvoreneho = otvoreny ? dlazdicaSVolbou(def, otvoreny) : null
  return (
    <div className="min-w-0">
      <p id={`${id}-p`} className={TRIEDA_STITKU}>
        {popis}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {prvky.length === 0 && <span className="text-sm font-medium text-ink-2">nič</span>}
        {prvky.map((p) => {
          const dl = dlazdicaSVolbou(def, p)
          const ak = p.druh === 'dlazdica' && p.ak && dl ? textPodmienky(dl, p.ak, meno) : null
          return (
            <span key={kluc(p)} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card-2 pl-2.5 text-[13px] font-bold text-ink ramik" data-prvok={nazov(p)}>
              {nazov(p)}
              {ak && <span className="font-medium text-ink-2">· {ak}</span>}
              {p.druh === 'dlazdica' && sMiestnostou(p) && (
                <button
                  type="button"
                  aria-pressed={p.sMiestnostou === true}
                  onClick={() => onZmen(prvky.map((x) => (kluc(x) !== kluc(p) || x.druh !== 'dlazdica' ? x : x.sMiestnostou ? { druh: 'dlazdica', id: x.id, ...(x.ak !== undefined ? { ak: x.ak } : {}) } : { ...x, sMiestnostou: true })))}
                  className={cx('min-h-9 rounded-lg px-2 text-[13px] font-semibold underline-offset-2 hover:underline', p.sMiestnostou ? 'text-accent-ink' : 'text-ink-2')}
                  title="Platí, až keď má aspoň jedna jej podlaha miestnosť (alebo zadané množstvo)."
                  data-rz="s-miestnostou"
                >
                  {p.sMiestnostou ? '· s miestnosťou' : '+ s miestnosťou'}
                  <span className="sr-only"> – {nazov(p)}</span>
                </button>
              )}
              {dl && (
                <button
                  type="button"
                  aria-expanded={volba === kluc(p)}
                  onClick={() => setVolba(volba === kluc(p) ? null : kluc(p))}
                  className="min-h-9 rounded-lg px-2 text-[13px] font-semibold text-accent-ink underline-offset-2 hover:underline"
                  data-rz="volba-prvku"
                >
                  voľba<span className="sr-only"> – {nazov(p)}</span>
                </button>
              )}
              <button type="button" aria-label={`Odobrať ${nazov(p)}`} onClick={() => onZmen(prvky.filter((x) => kluc(x) !== kluc(p)))} className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink">
                <Icon name="zavriet" size={14} />
              </button>
            </span>
          )
        })}
      </div>
      {otvoreny?.druh === 'dlazdica' && dlOtvoreneho && (
        <div className="mt-2 rounded-xl border border-line bg-card p-2.5" data-rz="volba-dlazdice">
          <PodmienkaVyskytuEditor
            popis={`${dlOtvoreneho.nazov} – iba s voľbou`}
            vzdy="S akoukoľvek"
            hodnota={otvoreny.ak ?? null}
            onZmen={(ak) => onZmen(prvky.map((x) => (kluc(x) !== kluc(otvoreny) || x.druh !== 'dlazdica' ? x : ak === null ? { druh: 'dlazdica', id: x.id } : { ...x, ak })))}
            dlazdica={dlOtvoreneho}
          />
          <p className="mt-1 text-[13px] font-medium text-ink-2">Napríklad iba nový vývod – pri samej výmene prístroja sa podmienka nesplní.</p>
        </div>
      )}
      <label htmlFor={`${id}-v`} className="sr-only">
        Pridať – {popis}
      </label>
      <select
        id={`${id}-v`}
        value=""
        onChange={(e) => {
          const [druh, x] = e.currentTarget.value.split(':') as ['dlazdica' | 'krok', string]
          if (x) onZmen([...prvky, { druh, id: x }])
        }}
        className={cx(TRIEDA_POLA, 'mt-2 max-w-sm')}
      >
        <option value="">+ Pridať dlaždicu alebo krok…</option>
        {def.kroky.map((k) => (
          <optgroup key={k.id} label={k.nazov}>
            {!vybrane.has(`krok:${k.id}`) && <option value={`krok:${k.id}`}>čokoľvek v kroku {k.nazov}</option>}
            {[...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]
              .filter((d) => !vybrane.has(`dlazdica:${d.id}`))
              .map((d) => (
                <option key={d.id} value={`dlazdica:${d.id}`}>
                  {d.nazov}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

/**
 * Podmienka nad celými voľbami modulu (detaily kroku, odporúčania): „keď je vybraná ktorákoľvek z …“ a „nie je
 * vybraná …“. Zložitejší tvar sa ukáže vetou s „Nahradiť jednoduchou podmienkou“. So `sVsetkymi` (odporúčanie z iného
 * konfigurátora) aj „keď sú vybrané všetky z …“ – prepínač „Stačí jedna / Všetky“.
 */
export function PodmienkaStavuEditor({ hodnota, onZmen, def, predvolene, sVsetkymi = false }: { hodnota: PodmienkaStavu; onZmen: (p: PodmienkaStavu) => void; def: DefiniciaKonfiguratora; predvolene: PrvokStavu; sVsetkymi?: boolean }) {
  const s = jednoduchyStav(hodnota, { vsetky: sVsetkymi })
  if (!s) {
    return (
      <div className="rounded-xl bg-card-2 p-3" data-rz="podmienka-stavu">
        <p className="text-sm font-medium text-ink">Keď {textPodmienkyStavu(def, hodnota)}.</p>
        <Button variant="quiet" size="sm" onClick={() => onZmen(zJednoduchehoStavu({ je: [predvolene], nieJe: [] }) as PodmienkaStavu)}>
          Nahradiť jednoduchou podmienkou
        </Button>
      </div>
    )
  }
  const zmen = (x: Partial<typeof s>) => {
    const novy = { ...s, ...x }
    onZmen(zJednoduchehoStavu(novy.je.length ? novy : { ...novy, je: [predvolene] }) as PodmienkaStavu)
  }
  return (
    <div className="grid gap-3 rounded-xl bg-card-2 p-3" data-rz="podmienka-stavu">
      {sVsetkymi && (
        <Segmented
          label="Koľko z vybraných musí byť v zákazke"
          value={s.vsetky ? 'vsetky' : 'jedna'}
          onChange={(x) => zmen({ vsetky: x === 'vsetky' })}
          options={[
            { value: 'jedna', label: 'Stačí jedna' },
            { value: 'vsetky', label: 'Všetky' },
          ]}
          className="max-w-xs"
        />
      )}
      <VyberPrvkov popis={s.vsetky ? 'Keď sú vybrané všetky z' : 'Keď je vybraná ktorákoľvek z'} prvky={s.je} onZmen={(je) => zmen({ je })} def={def} />
      <VyberPrvkov popis="a nie je vybraná" prvky={s.nieJe} onZmen={(nieJe) => zmen({ nieJe })} def={def} />
    </div>
  )
}
