'use client'

import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { klucSekcie } from '@/lib/cennik'
import { fd, mjL, plural } from '@/lib/kalkulacia/format'
import { archivujPolozkyCennika, presunDoSekcie, zmenCenyOPercento } from '@/lib/sprava/akcie'
import type { PolozkaCennika, VysledokHromadnejAkcie } from '@/lib/sprava/typy'
import { nahladZmenyCien } from './formular'
import type { KontextCennika } from './kontext'
import { PoleCennika, PoleDatumuCennika, VyberCennika } from './polia'
import { cenaMj, nazovModulu, sablonaModulu, type ZobrazenieCennika } from './stav'

const VLASTNA = '\u0000vlastna'

export type HromadneAkcieProps = {
  /** vybrané položky (aj z iných strán – snímka z času výberu) */
  vybrane: readonly PolozkaCennika[]
  zobrazenie: ZobrazenieCennika
  kontext: KontextCennika
  onZrusVyber: () => void
  /** akcia prebehla – obrazovka zruší výber a ukáže hlásenie */
  onHotovo: (h: Hlasenie) => void
}

type Akcia = 'cena' | 'presun' | null

/** Rozbalený čin (otvorený formulár pod ním): akcentová plocha s textom `accent-ink` – variant `aria-expanded` prebije plochu tlačidla. */
const ROZBALENA = 'aria-expanded:bg-accent-soft aria-expanded:text-accent-ink'

const polozkach = (n: number) => (n === 1 ? '1 položke' : `${n} položkách`)

/** Preskočené položky (bez ceny, už archivovaná …) jednou vetou. */
function textPreskocenych(v: VysledokHromadnejAkcie): string {
  if (v.preskocene.length === 0) return ''
  const dovody = [...new Set(v.preskocene.map((p) => p.dovod))].join(', ')
  return ` Preskočené: ${plural(v.preskocene.length, 'položka', 'položky', 'položiek')} (${dovody}).`
}

/**
 * Hromadné činy nad označenými položkami (Admin): zmena ceny o % (pred potvrdením koľkých položiek sa týka a príklad
 * stará → nová cena), presun do sekcie a archivácia / obnova. Lepkavý pás dole (box s mäkkým tieňom – pláva nad
 * tabuľkou ako spodná lišta): vľavo „Vybrané: N položiek“ a Zrušiť výber, vpravo činy; formulár činu sa rozbalí pod
 * nimi za linkou.
 */
export function HromadneAkcie({ vybrane, zobrazenie, kontext, onZrusVyber, onHotovo }: HromadneAkcieProps) {
  const id = useId()
  const [akcia, setAkcia] = useState<Akcia>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const pracuje = hlasenie?.druh === 'pracuje'
  const ids = vybrane.map((p) => p.id)
  const archivovat = zobrazenie !== 'archivovane'

  const archivuj = async () => {
    setHlasenie({ druh: 'pracuje', text: archivovat ? 'Archivuje sa…' : 'Obnovuje sa…' })
    const v = await archivujPolozkyCennika(ids, archivovat)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    setAkcia(null)
    const text = archivovat
      ? `Archivované: ${plural(v.zmenene, 'položka', 'položky', 'položiek')} – konfigurátor ich už neponúkne.`
      : `Obnovené: ${plural(v.zmenene, 'položka', 'položky', 'položiek')}.`
    onHotovo({
      druh: 'ok',
      text: text + textPreskocenych(v),
      akcia: v.zmenene > 0 ? { text: 'Vrátiť', onClick: () => void archivujPolozkyCennika(ids, !archivovat).then((x) => onHotovo(x.ok ? { druh: 'ok', text: 'Vrátené.' } : { druh: 'chyba', text: x.sprava })) } : undefined,
    })
  }

  return (
    <section
      aria-labelledby={`${id}-n`}
      data-rz="hromadne-akcie"
      className="sticky bottom-4 z-20 mt-4 rounded-card bg-card px-4 py-2.5 tien md:px-5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={`${id}-n`} className="flex items-center gap-2.5 font-extrabold text-ink" aria-live="polite">
          <span aria-hidden="true" className="grid size-[22px] place-items-center rounded-[7px] bg-accent text-na-akcente">
            <Icon name="fajka" size={13} />
          </span>
          Vybrané: {plural(vybrane.length, 'položka', 'položky', 'položiek')}
        </h2>
        <Button variant="quiet" onClick={onZrusVyber}>
          Zrušiť výber
        </Button>
        <div className="flex w-full flex-wrap gap-2 md:ml-auto md:w-auto">
          <Button variant="secondary" aria-expanded={akcia === 'cena'} className={ROZBALENA} onClick={() => setAkcia(akcia === 'cena' ? null : 'cena')}>
            Zmeniť cenu o %
          </Button>
          <Button variant="secondary" aria-expanded={akcia === 'presun'} className={ROZBALENA} onClick={() => setAkcia(akcia === 'presun' ? null : 'presun')}>
            Presunúť do sekcie
          </Button>
          <Button variant="secondary" disabled={pracuje} onClick={() => void archivuj()}>
            {archivovat ? 'Archivovať' : 'Obnoviť'}
          </Button>
        </div>
      </div>
      {akcia === 'cena' && <ZmenaCien vybrane={vybrane} dnes={kontext.dnes} onZrus={() => setAkcia(null)} onHotovo={onHotovo} />}
      {akcia === 'presun' && <Presun vybrane={vybrane} kontext={kontext} onZrus={() => setAkcia(null)} onHotovo={onHotovo} />}
      <RiadokStavu hlasenie={hlasenie} />
    </section>
  )
}

function ZmenaCien({ vybrane, dnes, onZrus, onHotovo }: { vybrane: readonly PolozkaCennika[]; dnes: string; onZrus: () => void; onHotovo: (h: Hlasenie) => void }) {
  const id = useId()
  const [percento, setPercento] = useState('')
  const [platnostOd, setPlatnostOd] = useState(dnes)
  const [zdroj, setZdroj] = useState('')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [overit, setOverit] = useState(false)
  const nahlad = nahladZmenyCien(vybrane, percento)
  const pracuje = hlasenie?.druh === 'pracuje'

  const potvrd = async (e: FormEvent) => {
    e.preventDefault()
    setOverit(true)
    if (!nahlad.ok || nahlad.sCenou === 0) return
    setHlasenie({ druh: 'pracuje', text: 'Menia sa ceny…' })
    const v = await zmenCenyOPercento({ ids: vybrane.map((p) => p.id), percento, platnostOd, zdrojPopis: zdroj })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    onHotovo({ druh: 'ok', text: `Nová cena platí od ${fd(platnostOd || dnes)} pri ${polozkach(v.zmenene)}.${textPreskocenych(v)}` })
  }

  return (
    <form noValidate onSubmit={potvrd} aria-label="Zmena ceny o percento" className="-mx-4 mt-2.5 border-t border-line-2 px-4 pb-1.5 pt-4 md:-mx-5 md:px-5" data-rz="zmena-cien">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
        <PoleCennika
          popis="Zmena ceny"
          jednotka="%"
          inputMode="decimal"
          placeholder="napr. 5 alebo -3,5"
          value={percento}
          onChange={(e) => setPercento(e.currentTarget.value)}
          chyba={overit && !nahlad.ok ? nahlad.chyba : undefined}
          autoFocus
        />
        <PoleDatumuCennika popis="Platí od" value={platnostOd} onChange={setPlatnostOd} />
        <PoleCennika popis="Zdroj (nepovinné)" placeholder="napr. zdraženie 2027" value={zdroj} onChange={(e) => setZdroj(e.currentTarget.value)} />
      </div>
      <div id={`${id}-nahlad`} role="status" className="mt-3" data-rz="nahlad-zmeny-cien">
        {nahlad.ok ? (
          <>
            <p className="font-bold">
              {nahlad.sCenou === 0
                ? 'Žiadna z vybraných položiek nemá cenu – niet čo zmeniť.'
                : `Zmení sa cena ${nahlad.sCenou === 1 ? '1 položky' : `${nahlad.sCenou} položiek`}${nahlad.bezCeny > 0 ? `, ${plural(nahlad.bezCeny, 'položka bez ceny sa preskočí', 'položky bez ceny sa preskočia', 'položiek bez ceny sa preskočí')}` : ''}.`}
            </p>
            {nahlad.priklad && (
              <p className="mt-1 text-[13px] font-medium text-ink-2">
                Napríklad {nahlad.priklad.nazov}: {nahlad.priklad.stara.cennikovaCena ? 'cenník' : 'nákup'}{' '}
                <span className="num">{cenaMj(nahlad.priklad.stara.cennikovaCena ?? nahlad.priklad.stara.nakupMj)}</span> →{' '}
                <span className="font-semibold text-ink num">{cenaMj(nahlad.priklad.nova.cennikovaCena ?? nahlad.priklad.nova.nakupMj)}</span>, predaj{' '}
                <span className="num">{cenaMj(nahlad.priklad.predajStary)}</span> →{' '}
                <span className="font-semibold text-ink num">{cenaMj(nahlad.priklad.predajNovy)}</span> / {mjL(nahlad.priklad.mj)}.
              </p>
            )}
          </>
        ) : (
          <p className="text-[13px] font-medium text-ink-2">Zadajte percento: 5 = zdraženie o 5 %, -3,5 = zlacnenie. Staré ceny ostanú v histórii.</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" size="md" disabled={pracuje || (overit && (!nahlad.ok || nahlad.sCenou === 0))} aria-describedby={`${id}-nahlad`}>
          Zmeniť ceny
        </Button>
        <Button variant="quiet" size="md" onClick={onZrus}>
          Zrušiť
        </Button>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}

function Presun({ vybrane, kontext, onZrus, onHotovo }: { vybrane: readonly PolozkaCennika[]; kontext: KontextCennika; onZrus: () => void; onHotovo: (h: Hlasenie) => void }) {
  const moduly = [...new Set(vybrane.map((p) => p.modulKod ?? ''))]
  const nazvy = new Map<string, string>()
  for (const m of moduly) for (const s of sablonaModulu(kontext.sablony, m || null)) if (!nazvy.has(klucSekcie(s.nazov))) nazvy.set(klucSekcie(s.nazov), s.nazov.trim())
  const moznosti = [...nazvy.values()]
  const [vyber, setVyber] = useState(moznosti[0] ?? '')
  const [vlastna, setVlastna] = useState('')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const sekcia = vyber === VLASTNA ? vlastna : vyber

  const presun = async (e: FormEvent) => {
    e.preventDefault()
    if (vyber === VLASTNA && vlastna.trim() === '') return setHlasenie({ druh: 'chyba', text: 'Zadajte názov sekcie.' })
    setHlasenie({ druh: 'pracuje', text: 'Presúva sa…' })
    const v = await presunDoSekcie(vybrane.map((p) => p.id), sekcia)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setHlasenie(null)
    onHotovo({ druh: 'ok', text: `Do sekcie „${sekcia.trim() || 'Nezaradené'}“ sa presunulo: ${plural(v.zmenene, 'položka', 'položky', 'položiek')}.${textPreskocenych(v)}` })
  }

  return (
    <form noValidate onSubmit={presun} aria-label="Presun do sekcie" className="-mx-4 mt-2.5 border-t border-line-2 px-4 pb-1.5 pt-4 md:-mx-5 md:px-5" data-rz="presun-do-sekcie">
      <div className="grid gap-3 sm:grid-cols-2">
        <VyberCennika
          popis="Sekcia"
          value={vyber}
          onChange={(e) => setVyber(e.currentTarget.value)}
          napoveda={
            moduly.length > 1
              ? `Vybrané sú z ${moduly.length} konfigurátorov (${moduly.map((m) => nazovModulu(m || null)).join(', ')}) – každá položka ostane vo svojom, sekcia sa nastaví podľa názvu.`
              : undefined
          }
          autoFocus
        >
          {moznosti.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
          <option value="">Nezaradené</option>
          <option value={VLASTNA}>Vlastná sekcia…</option>
        </VyberCennika>
        {vyber === VLASTNA && <PoleCennika popis="Názov sekcie" value={vlastna} onChange={(e) => setVlastna(e.currentTarget.value)} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" size="md" disabled={hlasenie?.druh === 'pracuje'}>
          Presunúť {plural(vybrane.length, 'položku', 'položky', 'položiek')}
        </Button>
        <Button variant="quiet" size="md" onClick={onZrus}>
          Zrušiť
        </Button>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </form>
  )
}
