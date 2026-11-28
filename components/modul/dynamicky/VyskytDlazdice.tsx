'use client'

import { useId, useMemo } from 'react'
import { flushSync } from 'react-dom'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { eur, parseNum } from '@/lib/kalkulacia'
import { hodnotyVyskytu, jeViditelny } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, Parameter, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import {
  nastavNakupPrepisu,
  nastavPrepisCeny,
  nastavRozmer,
  nastavVlastneMnozstvo,
  odoberVyskyt,
  prepniMiestnost,
  prepniVlastneMnozstvo,
  vsetkyMiestnosti,
} from '@/lib/konfigurator/dynamicky/akcie'
import { cenaPohladu, cipyMiestnosti, doPolaMnozstva, kratkoVyskytu, noveMiestnosti, riadokVeci, rozpisVyskytu, skladaSaZRiadkov, sucastiPohladu, textMnozstva, textSpolu, vecBezVyberu } from '@/lib/konfigurator/dynamicky/pohlad'
import { vRozsahu } from '@/lib/operacie/cisla'
import { EditorVeci, useBezCenyVyskytuVeci, useSumaVyskytuVeci } from './EditorVeci'
import { useDynamicky } from './KontextDynamicky'
import { CipPrepinaca, ParameterVolby, RiadokEditora } from './ParameterVolby'
import { PoleCeny } from './PoleCeny'
import { PoleCisla } from './PoleCisla'
import { SucastiVyskytu } from './SucastiVyskytu'
import { useZvyraznenie } from '@/components/ui/useZvyraznenie'

/** Selektor riadku výskytu (focus po Vrátiť, skoky). */
export const selVyskytu = (id: string) => `[data-rz="vyskyt"][data-vyskyt="${CSS.escape(id)}"] [data-rz="riadok-vyskytu"]`

/**
 * Výskyt dlaždice (predloha `.vy`): riadok – vzorka farby, krátky popis („60 × 60 · Kuchyňa“), množstvo, suma
 * a zobáčik – je tlačidlo `aria-expanded` (rozbalí editor; rozbalený je najviac jeden výskyt), vedľa ✕ „Odobrať: …“
 * pri opakovanej dlaždici. Editor: parametre, Kde, Množstvo, Rozmer, Cena, Súčasti a „Spolu so súčasťami“. Vec
 * a dlaždica bez hlavného riadku (03): riadok „Kúpeľňa · podomietková batéria · 1 ks“ so sumou aj vlastných položiek
 * výskytu, telo `EditorVeci`.
 */
export function VyskytDlazdice({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, otvoreny, otvor, upravy, suhrny, konfig, zmen, nastavVlastnuFormu } = useDynamicky()
  const id = useId()
  const otvoreny_ = upravy && otvoreny === vyskyt.id
  const veci = skladaSaZRiadkov(dl)
  const sumaVeci = useSumaVyskytuVeci(vyskyt.id)
  // vec bez vybraného výrobku (všetky riadky bez ceny – 16) – „bez ceny“, nie „0,00 €“
  const bezCenyVeci = useBezCenyVyskytuVeci(vyskyt.id) && veci && vecBezVyberu(dl)
  const suma = veci ? sumaVeci.zaokruhlene : (suhrny.vyskyty[vyskyt.id]?.zaokruhlene ?? '0')
  // miestnosť pridaná neskôr: výskyt s celým bytom okrem nej – „celý byt okrem: Šatník“ (kolo k19 A5)
  const nove = useMemo(() => (veci ? null : noveMiestnosti(z)), [veci, z])
  const riadok = veci ? riadokVeci(z, dl, vyskyt, vysledok) : { kratko: kratkoVyskytu(z, nove, vyskyt, vysledok), mnozstvo: textMnozstva(vysledok.mnozstvo, vysledok.mj) }
  const riadokRef = useZvyraznenie<HTMLDivElement>(`vy:${vyskyt.id}`, `${riadok.mnozstvo}|${suma}`)
  const mnozstvo = riadok.mnozstvo
  const obsahRiadku = (
    <>
      {vysledok.vzorka && <span aria-hidden="true" className="size-3.5 shrink-0 rounded ramik-pola" style={{ backgroundColor: vysledok.vzorka }} />}
      <span className="min-w-0 flex-1 truncate font-bold max-md:basis-full max-md:whitespace-normal" data-rz="kratko">
        {riadok.kratko}
      </span>
      <span className={cx('whitespace-nowrap text-[13px] text-ink-2 num max-md:mr-auto', veci && 'font-bold')} data-rz="mnozstvo-vyskytu">
        {mnozstvo}
      </span>
      <span className="min-w-[88px] whitespace-nowrap text-right font-extrabold num" data-rz="suma-vyskytu">
        {bezCenyVeci ? <Chip tone="upozornenie">bez ceny</Chip> : eur(suma)}
      </span>
    </>
  )
  return (
    <div data-rz="vyskyt" data-vyskyt={vyskyt.id} className={cx('min-w-0 rounded-xl bg-card ramik', otvoreny_ && 'shadow-[inset_0_0_0_1px_var(--color-ramik)]')}>
      <div ref={riadokRef} className="flex items-center rounded-xl">
        {upravy ? (
          <button
            type="button"
            aria-expanded={otvoreny_}
            aria-controls={otvoreny_ ? `${id}-editor` : undefined}
            onClick={() => {
              flushSync(() => {
                otvor(otvoreny_ ? null : vyskyt.id)
                nastavVlastnuFormu(null)
              })
            }}
            data-rz="riadok-vyskytu"
            className="flex min-h-[50px] min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-xl px-3 py-1.5 text-left transition-colors duration-150 hover:bg-pas md:flex-nowrap"
          >
            {obsahRiadku}
            <Icon name="dole" size={16} className={cx('shrink-0 text-ink-2 transition-transform duration-200', otvoreny_ && 'rotate-180')} />
          </button>
        ) : (
          <div className="flex min-h-[50px] min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5 px-3 py-1.5 md:flex-nowrap" data-rz="riadok-vyskytu">
            {obsahRiadku}
          </div>
        )}
        {upravy && dl.opakovanie && (
          <button
            type="button"
            aria-label={`Odobrať: ${riadok.kratko}`}
            title="Odobrať"
            onClick={() => {
              const posledny = (konfig.dlazdice[dl.id]?.vyskyty.length ?? 0) <= 1
              zmen(odoberVyskyt(konfig, dl.id, vyskyt.id), {
                oznam: `Odobraté: ${dl.nazov} – ${riadok.kratko}`,
                fokus: posledny ? `[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(dl.id)}"]` : selVyskytu(vyskyt.id),
              })
              if (otvoreny_) otvor(null)
              // focus na dlaždicu (výskyt zmizol)
              requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-rz="hlavicka-dlazdice"][data-dlazdica="${CSS.escape(dl.id)}"]`)?.focus({ preventScroll: true }))
            }}
            data-rz="odobrat-vyskyt"
            className="mr-1.5 grid size-11 shrink-0 place-items-center rounded-xl text-ink-2 transition-colors duration-150 hover:bg-card-2 hover:text-ink"
          >
            <span className="grid size-9 place-items-center rounded-[9px] bg-card ramik-pola">
              <Icon name="zavriet" size={14} />
            </span>
          </button>
        )}
      </div>
      {otvoreny_ && (
        <div id={`${id}-editor`} className="flex flex-col gap-3 border-t border-line px-3.5 pb-3.5 pt-3 max-md:px-3" data-rz="editor-vyskytu">
          {veci ? <EditorVeci dl={dl} vyskyt={vyskyt} vysledok={vysledok} /> : <EditorVyskytu dl={dl} vyskyt={vyskyt} vysledok={vysledok} />}
        </div>
      )}
    </div>
  )
}

/** Telo editora výskytu (predloha `htmlEditor`). */
function EditorVyskytu({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, zmen, upravy, interne, modul, suhrny, ulozitDoSpravy, data, kod, gen } = useDynamicky()
  const hodnoty = hodnotyVyskytu(konfig, dl, vyskyt)
  const viditelne = dl.parametre.filter((p) => jeViditelny(p, hodnoty))
  // farba hneď za textom ide do jeho riadku (Odtieň [■] [DULUX …])
  const riadky: { p: Parameter; farba: Parameter | null }[] = []
  for (let i = 0; i < viditelne.length; i++) {
    const p = viditelne[i] as Parameter
    const dalsi = viditelne[i + 1]
    if (p.typ === 'text' && dalsi?.typ === 'farba') {
      riadky.push({ p, farba: dalsi })
      i++
    } else riadky.push({ p, farba: null })
  }
  const zMiestnosti = dl.mnozstvo.druh === 'miestnosti'
  const cena = cenaPohladu(z, vysledok.cena, vysledok.mj)
  const sucasti = sucastiPohladu(z, vysledok.sucasti)
  const suma = suhrny.vyskyty[vyskyt.id]?.zaokruhlene ?? '0'
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`vs:${vyskyt.id}`, suma)
  const nazovVyskytu = `${dl.nazov} – ${vysledok.kratko}`
  const prepis = konfig.prepisyCien[cena.kluc]
  const zvolenaVlastna = Object.values(hodnoty).find((h) => h.typ === 'volba' && h.vlastna)
  return (
    <>
      {riadky.map(({ p, farba }) => (
        <ParameterVolby key={p.id} dl={dl} vyskyt={vyskyt} hodnoty={hodnoty} parameter={p} farba={farba} />
      ))}
      {zMiestnosti && <Kde dl={dl} vyskyt={vyskyt} vysledok={vysledok} />}
      {zMiestnosti && (
        <RiadokEditora popis="Množstvo" rz="mnozstvo-vyskytu">
          {vyskyt.vlastne !== null ? (
            <PoleCisla
              hodnota={doPolaMnozstva(vyskyt.vlastne)}
              onPotvrd={(t) => {
                const q = parseNum(t)
                if (q !== null && vRozsahu(q, 'mnozstvo')) zmen(nastavVlastneMnozstvo(konfig, dl.id, vyskyt.id, q))
              }}
              jednotka={vysledok.mj}
              nazov="Vlastné množstvo"
              sirka="w-[110px]"
              kluc={`mnozstvo:${vyskyt.id}`}
              rz="vlastne-mnozstvo"
            />
          ) : (
            <Rozpis dl={dl} vysledok={vysledok} />
          )}
        </RiadokEditora>
      )}
      {dl.mnozstvo.druh === 'rozmer' && vysledok.rozmer && (
        <RiadokEditora popis="Rozmer" rz="rozmer-vyskytu">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2 num">
            <PoleCisla
              hodnota={doPolaMnozstva(vysledok.rozmer.dlzka)}
              onPotvrd={(t) => {
                const x = parseNum(t)
                if (x !== null && vRozsahu(x, 'mnozstvo') && vysledok.rozmer) zmen(nastavRozmer(konfig, dl.id, vyskyt.id, { dlzka: x, vyska: vysledok.rozmer.vyska }))
              }}
              jednotka="m"
              nazov="Dĺžka"
              sirka="w-[56px]"
            />
            <span aria-hidden="true">×</span>
            <PoleCisla
              hodnota={doPolaMnozstva(vysledok.rozmer.vyska)}
              onPotvrd={(t) => {
                const x = parseNum(t)
                if (x !== null && vRozsahu(x, 'mnozstvo') && vysledok.rozmer) zmen(nastavRozmer(konfig, dl.id, vyskyt.id, { dlzka: vysledok.rozmer.dlzka, vyska: x }))
              }}
              jednotka="m"
              nazov="Výška"
              sirka="w-[56px]"
            />
            <span>
              = <b className="font-bold text-ink">{textMnozstva(vysledok.mnozstvo, 'm²')}</b>
            </span>
          </div>
        </RiadokEditora>
      )}
      <RiadokEditora popis="Cena" rz="cena">
        <PoleCeny
          cena={cena}
          nazov={`Cena za ${cena.mj} – ${nazovVyskytu}`}
          kluc={`cena:${vyskyt.id}`}
          upravy={upravy}
          interne={interne}
          onCena={(c) => zmen(nastavPrepisCeny(konfig, cena.kluc, c, { snimka: cena.snimka, prirazka: modul.prirazka }))}
          onNakup={(c) => {
            if (cena.predajMj !== null) zmen(nastavNakupPrepisu(konfig, cena.kluc, c, cena.predajMj, { snimka: cena.snimka, prirazka: modul.prirazka }))
          }}
          ulozenie={
            ulozitDoSpravy &&
            (zvolenaVlastna?.typ === 'volba' && zvolenaVlastna.volba
              ? ulozitDoSpravy(vstupVolby(kod, data.verziaId, dl, hodnoty, prepis ?? null))
              : prepis
                ? ulozitDoSpravy({ druh: 'cena', modul: kod, verziaId: data.verziaId, kluc: cena.kluc, predajMj: prepis.predajMj, nakupMj: prepis.nakupMj })
                : null)
          }
        />
      </RiadokEditora>
      {sucasti.length > 0 && (
        <RiadokEditora popis="Súčasti" rz="sucasti-vyskytu">
          <SucastiVyskytu dl={dl} vyskyt={vyskyt} sucasti={sucasti} />
        </RiadokEditora>
      )}
      <div className="flex items-baseline justify-between gap-2.5 border-t border-dashed border-line pt-2.5">
        <span className="text-[13px] text-ink-2">{textSpolu(gen.vyskyty[vyskyt.id] ?? vysledok)}</span>
        <span ref={sumaRef} className="-mr-1 rounded-md px-1 text-[19px] font-extrabold tracking-[-0.01em] num" data-rz="spolu-vyskytu">
          {eur(suma)}
        </span>
      </div>
    </>
  )
}

/** Vstup „Uložiť do Správy“ pre zvolenú vlastnú voľbu výskytu. */
function vstupVolby(kod: string, verziaId: string, dl: Dlazdica, hodnoty: ReturnType<typeof hodnotyVyskytu>, prepis: { predajMj: string; nakupMj: string | null } | null) {
  const [parameter, h] = Object.entries(hodnoty).find(([, x]) => x.typ === 'volba' && x.vlastna) as [string, Extract<(typeof hodnoty)[string], { typ: 'volba' }>]
  const v = h.volba as NonNullable<typeof h.volba>
  return {
    druh: 'volba' as const,
    modul: kod,
    verziaId,
    dlazdica: dl.id,
    parameter,
    volba: v.id,
    nazov: v.nazov,
    rozmer: 'rozmer' in v ? v.rozmer : null,
    percento: 'percento' in v ? v.percento : null,
    vyska: 'vyska' in v ? v.vyska : null,
    predajMj: prepis?.predajMj ?? null,
    nakupMj: prepis?.nakupMj ?? null,
  }
}

/** Rozpis množstva: „Kúpeľňa **4,32** + WC **1,35** = **5,67 m²**“ (odpočty v zátvorke). */
export function Rozpis({ dl, vysledok }: { dl: Dlazdica; vysledok: VysledokVyskytu }) {
  const { definicia } = useDynamicky()
  const r = rozpisVyskytu(definicia, dl, vysledok)
  const ref = useZvyraznenie<HTMLParagraphElement>(`rz:${vysledok.vyskyt}`, vysledok.mnozstvo)
  return (
    <p ref={ref} className="rounded-md text-[13px] leading-normal text-ink-2 num md:pt-2.5" data-rz="rozpis">
      {r.prazdne ?? (
        <>
          {r.uvod && <>{r.uvod} </>}
          {r.casti.map((c, i) => (
            <span key={c.kod}>
              {i > 0 && ' + '}
              {c.nazov} <b className="font-bold text-ink">{c.hodnota}</b>
              {c.odpocty && <> ({c.odpocty})</>}
              {c.chybaRozmer && <> (chýba rozmer)</>}
            </span>
          ))}
          {r.spolu ? (
            <>
              {' = '}
              <b className="font-bold text-ink">{r.spolu}</b>
            </>
          ) : (
            <> {r.jednotka}</>
          )}
        </>
      )}
    </p>
  )
}

/** Kde: Všetky, miestnosti (presun v podlahovej skupine), Vlastné množstvo. */
function Kde({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { definicia, konfig, zmen, upravy, z, gen } = useDynamicky()
  const { cipy, vsetky } = cipyMiestnosti(definicia, konfig, dl, vyskyt, z.miestnosti)
  const vlastne = vyskyt.vlastne !== null
  const textInde = dl.skupinaMiestnosti ? 'teraz v inej podlahe – kliknutím ju presuniete sem' : ''
  return (
    <RiadokEditora popis="Kde" skupina rz="kde">
      <CipPrepinaca
        zapnuty={vsetky && !vlastne}
        ticho
        disabled={!upravy}
        onClick={() => {
          const v = vsetkyMiestnosti(definicia, konfig, dl.id, vyskyt.id, cipy.map((c) => c.kod))
          zmen(v.konfig, v.presunute > 0 ? { oznam: `Presunuté z inej podlahy: ${v.presunute} ${v.presunute === 1 ? 'miestnosť' : v.presunute <= 4 ? 'miestnosti' : 'miestností'}` } : undefined)
        }}
        rz="kde-vsetky"
      >
        Všetky
      </CipPrepinaca>
      {cipy.map((c) => (
        <CipPrepinaca
          key={c.kod}
          zapnuty={c.vybrana}
          inde={c.inde}
          kod={c.kod}
          disabled={!upravy}
          title={c.inde ? 'Teraz v inej podlahe – kliknutím ju presuniete sem' : undefined}
          onClick={() => {
            const p = prepniMiestnost(definicia, konfig, dl.id, vyskyt.id, c.kod)
            const odkial = p.presun ? gen.vyskyty[p.presun.vyskyt] : undefined
            const nazovOdkial = p.presun ? `${dlazdicaNazov(definicia, p.presun.dlazdica)}${odkial ? ` – ${odkial.kratko.split(' · ')[0]}` : ''}` : ''
            zmen(p.konfig, p.presun ? { oznam: `${c.nazov} presunutá z „${nazovOdkial}“`, fokus: `[data-vyskyt="${CSS.escape(vyskyt.id)}"] [data-rz="kde"] [data-kod="${CSS.escape(c.kod)}"]` } : undefined)
          }}
          rz="kde-miestnost"
        >
          {c.nazov}
          {c.inde && <span className="sr-only"> – {textInde}</span>}
        </CipPrepinaca>
      ))}
      <CipPrepinaca
        zapnuty={vlastne}
        ticho
        disabled={!upravy}
        onClick={() => {
          flushSync(() => zmen(prepniVlastneMnozstvo(konfig, dl.id, vyskyt.id, vysledok.mnozstvo)))
          if (!vlastne) document.querySelector<HTMLInputElement>(`[data-k="mnozstvo:${CSS.escape(vyskyt.id)}"]`)?.focus()
        }}
        rz="kde-vlastne"
      >
        Vlastné množstvo
      </CipPrepinaca>
    </RiadokEditora>
  )
}

function dlazdicaNazov(definicia: ReturnType<typeof useDynamicky>['definicia'], id: string): string {
  for (const k of definicia.kroky) for (const d of [...k.dlazdice, ...(k.detaily?.dlazdice ?? [])]) if (d.id === id) return d.nazov
  return id
}
