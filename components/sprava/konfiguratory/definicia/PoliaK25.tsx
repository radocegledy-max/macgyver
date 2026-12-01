'use client'

import { useState, type FormEvent } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { PataFormulara } from '@/components/ui/PataFormulara'
import { Pole, TRIEDA_STITKU } from '@/components/ui/Pole'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import type { Cislo } from '@/lib/kalkulacia'
import { fcislo } from '@/lib/kalkulacia/format'
import type { DefiniciaKonfiguratora, NavrhCisla, ParameterCislo, VykonNaM3 } from '@/lib/kalkulacia/konfigurator/typy'
import {
  chybyRozsahu,
  MAX_NAVRHOV,
  nastavCenuZCennika,
  nastavRozsahCisla,
  nastavVykonNaM3,
  odoberNavrh,
  pridajNavrh,
  textVykonuNaM3,
  veciSPasmamiVykonu,
  vetaRozsahu,
  VETA_BEZ_VOLBY_CENY,
  VOLBY_CENY_Z_CENNIKA,
  zmenVykonNaM3,
  type CenaZCennika,
} from '@/lib/sprava/definicia/k25'
import type { VysledokUlozenia } from './kontext'
import { PoleCisla } from './prvky'

/**
 * Prvky editora pre polia kola k25 (docs/KOLO-K25.md R3, R5, R7): čipy návrhov pri čísle („novostavba 25“), číselný
 * parameter s rozsahom („Najmenej · Najviac · Predvolená“) a nastavenia konfigurátora – cena z cenníka dodávateľa
 * a potrebný výkon na m³. Nič nie je predoznačené; nezvolené pole sa do definície nezapíše.
 */

// ---------------------------------------------------------------------------------------------------------------
// Návrhy pri poli (čipy)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Zoznam čipov „Návrhy pri poli“: hodnota + popis s „×“ a riadok „Hodnota · Popis · + Pridať návrh“. Rozpočtár ich
 * v zákazke uvidí pri poli, klik vloží číslo – žiadny nie je zvolený. `chyby` = veta pri čipe (mimo rozsahu, dvakrát).
 */
export function NavrhyCisla({
  navrhy,
  jednotka,
  chyby = {},
  onZmen,
  priklad = 'novostavba',
  rz = 'navrhy-cisla',
}: {
  navrhy: readonly NavrhCisla[]
  jednotka: string
  chyby?: Readonly<Record<number, string>>
  onZmen: (z: { pridaj: NavrhCisla } | { odober: number }) => void
  priklad?: string
  rz?: string
}) {
  const [hodnota, setHodnota] = useState<Cislo | null>(null)
  const [popis, setPopis] = useState('')
  const [chyba, setChyba] = useState<string | null>(null)
  const pridaj = () => {
    if (hodnota === null) return setChyba('Doplňte číslo návrhu.')
    if (popis.trim() === '') return setChyba(`Napíšte, kedy sa hodí – napríklad ${priklad}.`)
    onZmen({ pridaj: { hodnota, popis } })
    setHodnota(null)
    setPopis('')
    setChyba(null)
  }
  const j = jednotka ? ` ${jednotka}` : ''
  return (
    <fieldset className="min-w-0" data-rz={rz}>
      <legend className={TRIEDA_STITKU}>Návrhy pri poli ({navrhy.length})</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">Rozpočtár ich uvidí ako čipy pri poli – klik vloží číslo. Žiadny nie je vopred zvolený.</p>
      {navrhy.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Návrhy pri poli">
          {navrhy.map((n, i) => (
            <li key={`${n.hodnota}-${i}`} className="grid gap-0.5" data-rz="navrh-cisla">
              <span className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card-2 pl-2.5 text-[13px] font-bold text-ink ramik">
                {n.popis} {fcislo(n.hodnota, 0, 3)}
                {j}
                <button type="button" aria-label={`Odobrať návrh ${n.popis} ${fcislo(n.hodnota, 0, 3)}`} onClick={() => onZmen({ odober: i })} className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink">
                  <Icon name="zavriet" size={14} />
                </button>
              </span>
              {chyby[i] && <span className="text-[13px] font-semibold text-error">{chyby[i]}</span>}
            </li>
          ))}
        </ul>
      )}
      {navrhy.length < MAX_NAVRHOV && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <PoleCisla popis="Hodnota" hodnota={hodnota} prazdne onZmen={setHodnota} jednotka={jednotka || undefined} className="w-36" rz="hodnota-navrhu" />
          <Pole popis="Kedy sa hodí" value={popis} maxLength={40} placeholder={`napr. ${priklad}`} onChange={(e) => setPopis(e.currentTarget.value)} className="min-w-0 flex-1 basis-40" data-rz="popis-navrhu" />
          <Button variant="pridat" size="md" onClick={pridaj} data-rz="pridat-navrh">
            + Pridať návrh
          </Button>
        </div>
      )}
      {chyba && <p className="mt-1 text-[13px] font-semibold text-error">{chyba}</p>}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Číselný parameter s rozsahom (R5)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Číselný parameter dlaždice: „Najmenej · Najviac · Predvolená“ (rozsah pri poli v zákazke – prázdne = bez rozsahu),
 * jednotka a popis pri poli, návrhy pri poli; overenie ľudskou rečou pri poli („Predvolená 10 cm je mimo 3 – 8 cm.“).
 */
export function CisloSRozsahom({ p, zmen }: { p: ParameterCislo; zmen: (p: ParameterCislo) => void }) {
  const chyby = chybyRozsahu(p)
  const j = p.jednotka || undefined
  return (
    <div className="grid gap-3" data-rz="cislo-s-rozsahom">
      <div className="grid gap-3 sm:grid-cols-3">
        <PoleCisla popis="Najmenej" kladne prazdne hodnota={p.min ?? null} placeholder="bez rozsahu" onZmen={(x) => zmen(nastavRozsahCisla(p, { min: x }))} jednotka={j} rz="najmenej" />
        <PoleCisla popis="Najviac" kladne prazdne hodnota={p.max ?? null} placeholder="bez rozsahu" onZmen={(x) => zmen(nastavRozsahCisla(p, { max: x }))} jednotka={j} rz="najviac" />
        <PoleCisla popis="Predvolená" hodnota={p.predvolene} onZmen={(x) => x !== null && zmen({ ...p, predvolene: x })} jednotka={j} rz="predvolena-cisla" />
      </div>
      {(chyby.max || chyby.predvolene) && (
        <p className="text-sm font-semibold text-error" data-rz="chyba-rozsahu">
          {chyby.max ?? chyby.predvolene}
        </p>
      )}
      <p className="text-[13px] font-medium text-ink-2" data-rz="veta-rozsahu">
        {vetaRozsahu(p)}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Pole popis="Jednotka" value={p.jednotka} maxLength={20} onChange={(e) => zmen({ ...p, jednotka: e.currentTarget.value })} napoveda="cm, mm, m …" />
        <Pole popis="Popis pri poli" value={p.popis} maxLength={200} onChange={(e) => zmen({ ...p, popis: e.currentTarget.value })} />
      </div>
      <NavrhyCisla
        navrhy={p.navrhy ?? []}
        jednotka={p.jednotka}
        chyby={chyby.navrhy}
        priklad="bežná hrúbka"
        onZmen={(z) => zmen('pridaj' in z ? pridajNavrh(p, z.pridaj) : odoberNavrh(p, z.odober))}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Nastavenia konfigurátora: cena z cenníka dodávateľa (R3)
// ---------------------------------------------------------------------------------------------------------------

/** Voľba v riadku (natívne rádio s popisom a príkladom, cieľ 44 px). */
function RadioRiadok({ name, checked, onVyber, popis, napoveda, rz }: { name: string; checked: boolean; onVyber: () => void; popis: string; napoveda: string; rz?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2" data-rz={rz}>
      <input type="radio" name={name} checked={checked} onChange={onVyber} className="mt-0.5 shrink-0" />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{popis}</span>
        <span className="mt-0.5 block text-[13px] font-medium text-ink-2">{napoveda}</span>
      </span>
    </label>
  )
}

/**
 * „Keď má položka cenníkovú cenu dodávateľa“ – predávam za cenníkovú (zarábam rabat) / cenník − rabat je nákup a pridám
 * prirážku (`cennikAkoNakup`). Nič nie je vopred zvolené; kým správca nevyberie, platí dnešné správanie (veta to povie).
 */
export function CenaZCennikaDodavatela({ def, uloz }: { def: DefiniciaKonfiguratora; uloz: (d: DefiniciaKonfiguratora) => Promise<VysledokUlozenia> }) {
  const povodna: CenaZCennika | null = def.cennikAkoNakup ? 'nakup' : null
  const [volba, setVolba] = useState<CenaZCennika | null>(povodna)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  // definícia zvonka (Vrátiť na stránke, iná zmena) prepíše voľbu; po vlastnom uložení ostane aj hlásenie „Uložené.“
  const [posledna, setPosledna] = useState(povodna)
  if (posledna !== povodna) {
    setPosledna(povodna)
    if ((volba === 'nakup') !== (povodna === 'nakup')) setVolba(povodna)
  }
  const nova = volba === null ? def : nastavCenuZCennika(def, volba)
  const zmenene = nova.cennikAkoNakup !== def.cennikAkoNakup
  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(nova)
    setHlasenie(v.ok ? { druh: 'ok', text: ['Uložené.', v.podoba].filter(Boolean).join(' ') } : { druh: 'chyba', text: v.sprava })
  }
  return (
    <BoxCasti nadpis="Cena z cenníka dodávateľa" popis="Keď má položka cenníkovú cenu dodávateľa a rabat – ako z nej vznikne predaj v zákazke." className="mt-10" data-rz="cena-z-cennika">
      <form noValidate onSubmit={odosli} aria-label="Cena z cenníka dodávateľa">
        <TeloBoxu>
          <fieldset className="min-w-0">
            <legend className="sr-only">Keď má položka cenníkovú cenu dodávateľa</legend>
            {VOLBY_CENY_Z_CENNIKA.map((x) => (
              <RadioRiadok key={x.kod} name="cena-z-cennika" checked={volba === x.kod} onVyber={() => setVolba(x.kod)} popis={x.nazov} napoveda={x.priklad} rz={`cena-z-cennika-${x.kod}`} />
            ))}
          </fieldset>
          {volba === null && (
            <p className="mt-1 text-[13px] font-medium text-ink-2" data-rz="cena-z-cennika-bez-volby">
              {VETA_BEZ_VOLBY_CENY}
            </p>
          )}
          <p className="mt-1 text-[13px] font-medium text-ink-2">Zmena platí pre nové zákazky – rozpracované ostávajú na svojej podobe.</p>
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}

// ---------------------------------------------------------------------------------------------------------------
// Nastavenia konfigurátora: potrebný výkon na m³ (R7)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Polia potrebného výkonu: predvolený výkon vo W na m³ a návrhy pri poli („novostavba 25 · zateplený 35 · nezateplený
 * 45“). V zákazke ho rozpočtár zmení pre celý konfigurátor; hodnota zo Správy je v poli predvolená.
 */
function PoliaVykonu({ v, zmen }: { v: VykonNaM3; zmen: (v: VykonNaM3) => void }) {
  const chyby = chybyRozsahu({ predvolene: v.predvolene, jednotka: 'W', navrhy: v.navrhy })
  return (
    <div className="grid gap-3" data-rz="polia-vykonu">
      <PoleCisla
        popis="Predvolený potrebný výkon"
        kladne
        miest={0}
        hodnota={v.predvolene}
        onZmen={(x) => x !== null && zmen({ ...v, predvolene: x })}
        jednotka="W na m³"
        napoveda="Potrebný výkon miestnosti = objem (podlaha × výška) × W na m³. Napríklad 40 W na m³ pri rekonštrukcii staršieho bytu."
        className="[&>.relative]:max-w-48"
        rz="vykon-na-m3"
      />
      <NavrhyCisla
        navrhy={v.navrhy ?? []}
        jednotka="W"
        chyby={chyby.navrhy}
        onZmen={(z) => zmen('pridaj' in z ? pridajNavrh(v, z.pridaj) : odoberNavrh(v, z.odober))}
        rz="navrhy-vykonu"
      />
    </div>
  )
}

/**
 * „Potrebný výkon na m³“ konfigurátora (R7): box, keď ho niektorá vec používa v pásmach výkonu alebo ho definícia už
 * má; inak pod „Ďalšie možnosti“ (zbalené) so zaškrtnutím, ktoré ho zapne s predvolenými hodnotami zadávateľa. Vypnúť
 * sa dá, iba keď ho žiadne pásma nepoužívajú.
 */
export function PotrebnyVykon({ def, uloz }: { def: DefiniciaKonfiguratora; uloz: (d: DefiniciaKonfiguratora) => Promise<VysledokUlozenia> }) {
  const [x, setX] = useState<DefiniciaKonfiguratora>(def)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  // výkon zvonka (Vrátiť, uloženie dlaždice s prvými pásmami) prepíše formulár; po vlastnom uložení ostane hlásenie
  const zvonka = JSON.stringify(def.vykonNaM3 ?? null)
  const [posledny, setPosledny] = useState(zvonka)
  if (posledny !== zvonka) {
    setPosledny(zvonka)
    if (JSON.stringify(x.vykonNaM3 ?? null) !== zvonka) setX(def)
  }
  const veci = veciSPasmamiVykonu(def)
  const zmenene = JSON.stringify(x.vykonNaM3 ?? null) !== JSON.stringify(def.vykonNaM3 ?? null)
  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(x.vykonNaM3 ? { ...def, vykonNaM3: x.vykonNaM3 } : nastavVykonNaM3(def, false))
    setHlasenie(v.ok ? { druh: 'ok', text: ['Uložené.', v.podoba].filter(Boolean).join(' ') } : { druh: 'chyba', text: v.sprava })
  }
  const formular = (
    <form noValidate onSubmit={odosli} aria-label="Potrebný výkon na m³">
      <TeloBoxu>
        {veci.length === 0 && (
          <label className="flex min-h-11 items-start gap-3 py-2" data-rz="zapnut-vykon">
            <input type="checkbox" checked={x.vykonNaM3 !== undefined} onChange={(e) => setX(nastavVykonNaM3(x, e.currentTarget.checked))} className="mt-0.5 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">Rátať potrebný výkon miestností</span>
              <span className="mt-0.5 block text-[13px] font-medium text-ink-2">Pre veci, ktorých typ sa navrhuje podľa výkonu – napríklad radiátor. Pásma výkonu nastavíte pri veci v Parametroch.</span>
            </span>
          </label>
        )}
        {veci.length > 0 && (
          <p className="mb-3 text-[13px] font-medium text-ink-2" data-rz="vykon-pouzivaju">
            Používajú ho pásma výkonu pri: <strong className="font-bold text-ink">{veci.join(', ')}</strong>.
          </p>
        )}
        {x.vykonNaM3 && <PoliaVykonu v={x.vykonNaM3} zmen={(v) => setX(zmenVykonNaM3(x, v))} />}
      </TeloBoxu>
      <PataFormulara tlacidlo="Uložiť" hlasenie={hlasenie} zmenene={zmenene} />
    </form>
  )
  if (veci.length > 0 || def.vykonNaM3 !== undefined) {
    return (
      <BoxCasti nadpis="Potrebný výkon na m³" popis={def.vykonNaM3 ? `Predvolené v zákazke: ${textVykonuNaM3(def.vykonNaM3)}. Rozpočtár ho zmení pre celý konfigurátor.` : 'Predvolená hodnota v zákazke – rozpočtár ju zmení pre celý konfigurátor.'} className="mt-10" data-rz="potrebny-vykon">
        {formular}
      </BoxCasti>
    )
  }
  return (
    <BoxCasti nadpis="Ďalšie možnosti" popis="Nastavenia, ktoré tento konfigurátor zatiaľ nepoužíva." className="mt-10" data-rz="dalsie-moznosti-konfiguratora">
      <TeloBoxu dole={false}>
        <Rozbalenie nazov="Potrebný výkon na m³" popis="radiátory podľa objemu miestnosti" rz="rozbalit-vykon">
          <div className="-mx-5">{formular}</div>
        </Rozbalenie>
      </TeloBoxu>
      <div className="pb-3" />
    </BoxCasti>
  )
}
