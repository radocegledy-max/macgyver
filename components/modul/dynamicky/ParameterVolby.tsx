'use client'

import { useId, useRef, type ReactNode } from 'react'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { CIP, CIP_PRIDAT, CIP_VOLNY, CIP_VYBRANY, Volba } from '@/components/ui/Volba'
import { fcislo, parseNum } from '@/lib/kalkulacia'
import { cislaMimoRozsahu, volbyParametra, type HodnotyVyskytu } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, Parameter, ParameterSVolbami, VolbaPriplatku, Vyskyt } from '@/lib/kalkulacia/konfigurator/typy'
import { zvolParameter } from '@/lib/konfigurator/dynamicky/akcie'
import { cenyVolieb, doPolaMnozstva, textPriplatku, vzorTextu } from '@/lib/konfigurator/dynamicky/pohlad'
import { textRozsahu, vetaMimoRozsahu } from '@/lib/konfigurator/dynamicky/rozsah'
import { vRozsahu } from '@/lib/operacie/cisla'
import { useDynamicky } from './KontextDynamicky'
import { PoleCisla } from './PoleCisla'
import { VlastnaVolba } from './VlastnaVolba'

/** Popis riadku editora (predloha `.par-n`): 12,5 px / 700 tichý; od 768 px stĺpec 96 px vľavo, na mobile nad obsahom. */
const POPIS = 'block text-[12.5px] font-bold text-ink-2 md:pt-3'
/** Obsah riadku: od 768 px odsadený o stĺpec popisu. */
const OBSAH = 'min-w-0 md:ml-[108px]'

/**
 * Riadok editora výskytu (predloha `.par`): popis a obsah. `skupina` = `fieldset` s `legend` (rádiá, čipy miestností) –
 * legenda pláva vľavo (od 768 px), obsah je odsadený o jej šírku; inak `div` s popisom (`id` pre `aria-labelledby`).
 */
export function RiadokEditora({ popis, skupina = false, children, rz, popisId }: { popis: ReactNode; skupina?: boolean; children: ReactNode; rz?: string; popisId?: string }) {
  if (skupina)
    return (
      <fieldset className="m-0 min-w-0 border-0 p-0" data-rz={rz}>
        <legend className={cx(POPIS, 'mb-1.5 p-0 md:float-left md:mb-0 md:w-24')}>{popis}</legend>
        <div className={cx(OBSAH, 'flex flex-wrap items-center gap-1.5')}>{children}</div>
      </fieldset>
    )
  return (
    <div className="min-w-0" data-rz={rz}>
      <span id={popisId} className={cx(POPIS, 'mb-1.5 md:float-left md:mb-0 md:w-24')}>
        {popis}
      </span>
      <div className={OBSAH}>{children}</div>
    </div>
  )
}

/** Prepínací čip (`aria-pressed`): miestnosť v „Kde“, „Všetky“, „Vlastné množstvo“, „aj stropy“, návrh množstva. */
export function CipPrepinaca({
  zapnuty,
  onClick,
  children,
  ticho = false,
  inde = false,
  disabled,
  rz,
  title,
  className,
  kod,
}: {
  /** `data-kod` (miestnosť – focus po Vrátiť) */
  kod?: string
  zapnuty: boolean
  onClick: () => void
  children: ReactNode
  /** tichý text (Všetky, Vlastné množstvo) */
  ticho?: boolean
  /** miestnosť v inej podlahe – čiarkovaný rámik */
  inde?: boolean
  disabled?: boolean
  rz?: string
  title?: string
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={zapnuty}
      onClick={onClick}
      disabled={disabled}
      data-rz={rz}
      data-kod={kod}
      title={title}
      className={cx(
        CIP,
        zapnuty ? CIP_VYBRANY : CIP_VOLNY,
        !zapnuty && ticho && 'text-ink-2',
        !zapnuty && inde && 'border-dashed font-semibold text-ink-2',
        'disabled:cursor-default disabled:opacity-60',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Čip „+ vlastný …“ (čiarkovaný, `aria-expanded` – otvorí mini formulár). */
export function CipPridat({ children, otvoreny, onClick, rz }: { children: ReactNode; otvoreny: boolean; onClick: () => void; rz?: string }) {
  return (
    <button type="button" aria-expanded={otvoreny} onClick={onClick} data-rz={rz} className={cx(CIP, CIP_PRIDAT)}>
      + {children}
    </button>
  )
}

const pocetDesatin = (x: string) => doPolaMnozstva(x)

/** Kam ide text výskytu v ponuke (`ParameterText.udaj.pole`, kolo k17 U13). */
const TEXT_UDAJA: Readonly<Record<string, string>> = {
  popis: 'ukáže sa v ponuke ako popis',
  vyrobca: 'ukáže sa v ponuke ako výrobca',
  typ: 'ukáže sa v ponuke ako typ',
  rozmer: 'ukáže sa v ponuke ako rozmer',
  kodProduktu: 'ukáže sa v ponuke ako kód',
  orientacia: 'ukáže sa v ponuke ako orientácia',
  profesia: 'ukáže sa v ponuke ako profesia',
}

/**
 * Parameter výskytu v editore (docs/KONFIGURATOR-DYNAMICKY.md §6.2, §6.6): voľby ako rádiá `Volba` vo `fieldset`
 * (doplnok príplatku „+15 %“ alebo ceny „3,64 €“), „+ vlastný …“ s mini formulárom, prepínač („aj stropy“), číslo
 * s jednotkou (dĺžka steny) a text (odtieň) – farba (vzorka) hneď za textom je v tom istom riadku pred ním, ako
 * v ukážke („Odtieň [■] [DULUX K 5.07.77]“).
 */
export function ParameterVolby({
  dl,
  vyskyt,
  hodnoty,
  parameter,
  farba,
  poznamka,
  poznamkaPod,
}: {
  dl: Dlazdica
  vyskyt: Vyskyt
  hodnoty: HodnotyVyskytu
  parameter: Parameter
  farba: Parameter | null
  /** tichá poznámka za voľbami (rezerva: „iba pre materiál z plochy a dĺžky“) */
  poznamka?: ReactNode
  /** veta pod voľbami cez celú šírku (Rozvody: „4 pripojenia – podľa toho, čo ste vybrali …“) */
  poznamkaPod?: ReactNode
}) {
  const { z, konfig, zmen, upravy, vlastnaForma, nastavVlastnuFormu, data } = useDynamicky()
  const id = useId()
  const nazovSkupiny = `${vyskyt.id}-${parameter.id}`
  const zvol = (h: string | boolean, znacka?: string) => zmen(zvolParameter(konfig, dl.id, vyskyt.id, parameter.id, h), znacka ? { znacka } : undefined)

  if (parameter.typ === 'prepinac') {
    const h = hodnoty[parameter.id]
    const zapnuty = h?.typ === 'prepinac' && h.hodnota
    return (
      <RiadokEditora popis={parameter.nazov} popisId={`${id}-p`} rz={`parameter-${parameter.id}`}>
        <CipPrepinaca zapnuty={zapnuty} disabled={!upravy} onClick={() => zvol(!zapnuty)} rz="prepinac-parametra">
          <Icon name={zapnuty ? 'fajka' : 'plus'} size={14} />
          {parameter.kratko}
        </CipPrepinaca>
      </RiadokEditora>
    )
  }

  if (parameter.typ === 'cislo') {
    const h = hodnoty[parameter.id]
    // rozsah pri poli a veta mimo neho (kolo k25 R5) – ráta sa so zadaným číslom, nič sa neblokuje
    const rozsah = textRozsahu(parameter, parameter.jednotka)
    const mimo = cislaMimoRozsahu({ parametre: [parameter] }, hodnoty)[0]
    return (
      <RiadokEditora popis={parameter.nazov} rz={`parameter-${parameter.id}`}>
        <div className="flex flex-wrap items-center gap-2">
          <PoleCisla
            // číslo s rozsahom (kolo k25) bez zbytočných núl – „Hrúbka [5] cm“; ostatné ako doteraz („4,00“)
            hodnota={h?.typ === 'cislo' ? (rozsah ? fcislo(h.hodnota, 0, 3) : pocetDesatin(h.hodnota)) : ''}
            onPotvrd={(t) => {
              const c = parseNum(t)
              if (c !== null && vRozsahu(c, 'mnozstvo')) zvol(c)
            }}
            jednotka={parameter.jednotka}
            nazov={`${parameter.nazov} (${parameter.jednotka})${rozsah ? `, ${rozsah}` : ''}`}
            sirka="w-[64px]"
            disabled={!upravy}
            upozornenie={mimo !== undefined}
          />
          {rozsah && (
            <span className="text-[13px] text-ink-2 num" data-rz="rozsah-cisla">
              {rozsah}
            </span>
          )}
          {parameter.popis && <span className="text-[13px] text-ink-2">{parameter.popis}</span>}
          {/* čipy návrhov (nič predoznačené): klik vloží číslo – jeden krok Vrátiť */}
          {upravy &&
            parameter.navrhy?.map((n) => (
              <button key={n.hodnota} type="button" onClick={() => zvol(n.hodnota)} className={cx(CIP, CIP_VOLNY)} data-rz="navrh-cisla">
                {n.popis} {fcislo(n.hodnota, 0, 3)}
              </button>
            ))}
        </div>
        <p aria-live="polite" className="empty:hidden mt-1.5 flex items-start gap-1.5 text-[13px] text-warn-ink" data-rz="mimo-rozsahu">
          {mimo && (
            <>
              <Icon name="upozornenie" size={16} className="mt-px shrink-0" />
              <span>{vetaMimoRozsahu(mimo)}</span>
            </>
          )}
        </p>
      </RiadokEditora>
    )
  }

  if (parameter.typ === 'text' || parameter.typ === 'farba') {
    const h = hodnoty[parameter.id]
    const text = parameter.typ === 'text' && h?.typ === 'text' ? h.hodnota : ''
    const hf = farba ? hodnoty[farba.id] : parameter.typ === 'farba' ? h : undefined
    return (
      <RiadokEditora popis={parameter.nazov} rz={`parameter-${parameter.id}`}>
        <div className="flex flex-wrap items-center gap-2">
          {hf?.typ === 'farba' && (
            <input
              type="color"
              aria-label={(farba ?? parameter).nazov}
              value={hf.hodnota}
              disabled={!upravy}
              onChange={(e) => zmen(zvolParameter(konfig, dl.id, vyskyt.id, (farba ?? parameter).id, e.currentTarget.value), { znacka: `farba-${vyskyt.id}` })}
              className="h-11 w-12 shrink-0 cursor-pointer rounded-xl bg-card p-1 ramik-pola disabled:cursor-default"
              data-rz="vzorka-farby"
            />
          )}
          {parameter.typ === 'text' && (
            <TextParametra
              key={`${vyskyt.id}-${text}`}
              hodnota={text}
              nazov={parameter.nazov}
              // text do údajov riadku (kolo k17 U13): vzor = údaj zvoleného výrobku z cenníka („Kronospan 5981 Cashmere“)
              placeholder={vzorTextu(z, dl, vyskyt, parameter, data.konfigurator.polozkyDefinicie)}
              disabled={!upravy}
              onPotvrd={(t) => {
                if (t.trim() !== text) zvol(t.trim().slice(0, 500))
              }}
            />
          )}
          {/* text do údajov riadku (kolo k17 U13): rozpočtár vie, kam text pôjde */}
          {parameter.typ === 'text' && parameter.udaj && (
            <span className="text-[13px] text-ink-2" data-rz="text-do-ponuky">
              {TEXT_UDAJA[parameter.udaj.pole] ?? 'ukáže sa v ponuke'}
            </span>
          )}
        </div>
      </RiadokEditora>
    )
  }

  const p = parameter as ParameterSVolbami
  const volby = volbyParametra(konfig, dl.id, p)
  const h = hodnoty[p.id]
  const zvolena = h?.typ === 'volba' ? h.volba?.id : undefined
  // cena celého výrobku pri čipe (kolo k17 U16 – `cenaPriCipe`) potrebuje voľby a čísla výskytu
  const ceny = p.typ === 'cena' && p.ukazCenu ? cenyVolieb(z, dl, p, vyskyt) : {}
  // vlastné percento rezervy (05, `ParameterRezervy.vlastna`) kreslí blok podlahy – tu iba „+ vlastná …“ s formulárom
  const vlastna = 'vlastna' in p && p.typ !== 'rezerva' ? p.vlastna : null
  const formaOtvorena = vlastnaForma?.vyskyt === vyskyt.id && vlastnaForma.parameter === p.id
  return (
    <RiadokEditora popis={p.nazov} skupina rz={`parameter-${p.id}`}>
      {volby.map((v) => (
        <Volba
          key={v.id}
          name={nazovSkupiny}
          value={v.id}
          checked={v.id === zvolena}
          disabled={!upravy}
          onVyber={() => zvol(v.id)}
          doplnok={p.typ === 'priplatok' ? textPriplatku((v as VolbaPriplatku).percento) : ceny[v.id]}
          rz={`volba-${v.id}`}
          // dlhý názov výrobku firmy (kolo k17 – „Sedačka dvojboký modul + otoman – Sira“) sa na mobile zalomí v čipe
          className="max-w-full max-md:whitespace-normal"
        >
          {v.nazov}
        </Volba>
      ))}
      {upravy && vlastna && (
        <CipPridat otvoreny={formaOtvorena} onClick={() => nastavVlastnuFormu(formaOtvorena ? null : { vyskyt: vyskyt.id, parameter: p.id })} rz="pridat-vlastnu-volbu">
          {vlastna.text}
        </CipPridat>
      )}
      {formaOtvorena && vlastna && <VlastnaVolba dl={dl} vyskyt={vyskyt} parameter={p as ParameterSVolbami & { vlastna: NonNullable<typeof vlastna> }} />}
      {poznamka && <span className="text-[13px] text-ink-2">{poznamka}</span>}
      {poznamkaPod && <div className="mt-0.5 basis-full">{poznamkaPod}</div>}
    </RiadokEditora>
  )
}

/** Textové pole parametra (odtieň): potvrdí Enter alebo opustenie poľa, Esc vráti. */
function TextParametra({ hodnota, nazov, placeholder, disabled, onPotvrd }: { hodnota: string; nazov: string; placeholder: string; disabled: boolean; onPotvrd: (t: string) => void }) {
  const zrusit = useRef(false)
  return (
    <input
      type="text"
      defaultValue={hodnota}
      aria-label={nazov}
      placeholder={placeholder}
      disabled={disabled}
      autoComplete="off"
      maxLength={500}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') {
          e.preventDefault()
          zrusit.current = true
          e.currentTarget.value = hodnota
          e.currentTarget.blur()
        }
      }}
      onBlur={(e) => {
        if (zrusit.current) {
          zrusit.current = false
          return
        }
        onPotvrd(e.currentTarget.value)
      }}
      className="h-11 w-full max-w-[260px] min-w-0 rounded-xl bg-card px-3 text-[16px] font-medium text-ink ramik-pola focus:shadow-[inset_0_0_0_1px_var(--color-accent)] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 md:text-[15px]"
      data-rz="text-parametra"
    />
  )
}
