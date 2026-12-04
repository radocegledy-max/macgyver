'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Icon } from '@/components/ui/Icon'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { eur } from '@/lib/kalkulacia/format'
import type { RozsiahlyProjekt } from '@/lib/projekty'
import { vykonajPrikazAgentaProjektu, zosuladProjektSCennikomMacGyver } from '@/lib/projekty/akcie'

export type PanelAgentaMilanaProps = {
  projekt: RozsiahlyProjekt
  upravy: boolean
  onAktualizacia: (novy: RozsiahlyProjekt) => void
}

const RYCHLE_PRIKAZY: readonly { stitok: string; prikaz: string }[] = [
  { stitok: 'Audit podkladov a rizík', prikaz: 'audit podkladov a rizík' },
  { stitok: 'Klinický štandard', prikaz: 'klinický štandard' },
  { stitok: 'Nadštandard (+22 %)', prikaz: 'prepočítaj na nadštandard' },
  { stitok: 'Základný štandard', prikaz: 'základný štandard' },
  { stitok: 'Len interiér (fit-out)', prikaz: 'len interiér' },
  { stitok: 'Kompletná rekonštrukcia', prikaz: 'kompletná rekonštrukcia' },
  { stitok: 'Rezerva 10 %', prikaz: 'rezerva 10 %' },
  { stitok: 'Rezerva 5 %', prikaz: 'rezerva 5 %' },
]

export function PanelAgentaMilana({ projekt, upravy, onAktualizacia }: PanelAgentaMilanaProps) {
  const [prikaz, setPrikaz] = useState('')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [poslednaOdpoved, setPoslednaOdpoved] = useState<string | null>(null)

  const pracuje = hlasenie?.druh === 'pracuje'

  const spustiPrikaz = async (textPrikazu: string) => {
    const cisty = textPrikazu.trim()
    if (!cisty) return
    setHlasenie({ druh: 'pracuje', text: 'Milan spracúva zadanie a prepočítava rozpočet…' })
    const v = await vykonajPrikazAgentaProjektu(projekt.id, cisty)
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    onAktualizacia(v.projekt)
    setPoslednaOdpoved(v.odpoved)
    setHlasenie({
      druh: 'ok',
      text: v.rezim === 'ai' ? 'Milan (AI) dokončil rozbor a uložil zmenu.' : 'Milan prepočítal rozpočet bez AI.',
    })
  }

  const spustiZosuladenie = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Párujem položky so živým cenníkom MacGyvera…' })
    const v = await zosuladProjektSCennikomMacGyver(projekt.id)
    if (!v.ok) {
      setHlasenie({ druh: 'chyba', text: v.sprava })
      return
    }
    onAktualizacia(v.projekt)
    setPoslednaOdpoved(
      `Zosúladenie so živým cenníkom MacGyvera dokončené: ${v.sparovane} položiek napojených na cenník, ${v.zmeneneCeny} zmenených jednotkových cien.`,
    )
    setHlasenie({ druh: 'ok', text: 'Ceny z MacGyvera sú aktualizované.' })
  }

  const odosliFormular = (e: FormEvent) => {
    e.preventDefault()
    if (!prikaz.trim()) return
    const p = prikaz
    setPrikaz('')
    void spustiPrikaz(p)
  }

  return (
    <div className="flex flex-col gap-4" data-rz="panel-agenta-milana">
      <div className="rounded-card border border-accent-2 bg-accent-soft p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-[8px] bg-accent text-na-akcente">
                <Icon name="iskry" size={15} />
              </span>
              <h3 className="text-[16px] font-bold text-ink">Rozpočtársky agent Milan</h3>
              <Chip tone="accent">Výkaz výmer & Cenník MacGyver</Chip>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">
              Milan počíta výkaz výmer priamo z podlaží, miestností a 3D modelu projektu, páruje ceny s cenníkom MacGyver
              a stráži neoverené miesta podkladov.
            </p>
          </div>
          {upravy && (
            <Button variant="secondary" disabled={pracuje} onClick={() => void spustiZosuladenie()}>
              Zosúladiť s cenníkom MacGyver
            </Button>
          )}
        </div>

        {upravy && (
          <>
            <div className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Rýchle akcie agenta Milana">
              {RYCHLE_PRIKAZY.map((r) => (
                <button
                  key={r.stitok}
                  type="button"
                  disabled={pracuje}
                  onClick={() => void spustiPrikaz(r.prikaz)}
                  className="inline-flex min-h-8 items-center rounded-[9px] border border-line bg-card px-2.5 py-1 text-[12.5px] font-semibold text-ink transition-colors duration-150 hover:border-accent/50 hover:bg-pas disabled:opacity-50"
                >
                  {r.stitok}
                </button>
              ))}
            </div>

            <form onSubmit={odosliFormular} className="mt-3.5 flex flex-col gap-2">
              <label htmlFor="milan-prikaz-pole" className="sr-only">
                Zadanie pre rozpočtárskeho agenta Milana
              </label>
              <textarea
                id="milan-prikaz-pole"
                rows={3}
                disabled={pracuje}
                value={prikaz}
                onChange={(e) => setPrikaz(e.target.value)}
                placeholder={
                  'Napíš pokyn alebo vlož text ponuky subdodávateľa — napr.:\n• „prirážka elektro 18 %“ alebo „vypni výťahy“\n• „pridaj položku: Statický posudok stropu | 1 kpl | 2800 €“'
                }
                className="w-full rounded-[10px] border border-line bg-card px-3 py-2.5 text-[14px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                <Button type="submit" disabled={pracuje || !prikaz.trim()}>
                  <Icon name="iskry" size={15} />
                  Vykonať pokyn
                </Button>
              </div>
            </form>
          </>
        )}
      </div>

      <RiadokStavu hlasenie={hlasenie} />

      {poslednaOdpoved && (
        <section
          aria-label="Odpoveď agenta Milana"
          className="rounded-card border border-line bg-card p-4 text-[13.5px] leading-relaxed whitespace-pre-line text-ink"
        >
          <div className="mb-1 text-[11.5px] font-bold uppercase tracking-[0.05em] text-accent-ink">
            Výsledok posledného kroku
          </div>
          {poslednaOdpoved}
        </section>
      )}

      {/* História zásahov agenta Milana */}
      <section aria-labelledby="milan-historia-nadpis" className="flex flex-col gap-2">
        <h4 id="milan-historia-nadpis" className="px-1 text-[12px] font-bold uppercase tracking-[0.05em] text-ink-2">
          História výpočtov a zásahov Milana ({projekt.historiaAgenta.length})
        </h4>
        <div className="overflow-hidden rounded-card border border-line bg-card">
          {projekt.historiaAgenta.length === 0 ? (
            <p className="p-5 text-sm text-ink-2">Zatiaľ žiadne záznamy.</p>
          ) : (
            <ul className="divide-y divide-line-2">
              {projekt.historiaAgenta.map((z) => (
                <li key={z.id} className="px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip tone={z.rezim === 'ai' ? 'accent' : 'neutral'}>
                        {z.rezim === 'ai' ? 'AI' : 'bez AI'}
                      </Chip>
                      <span className="text-[13.5px] font-bold text-ink">{z.prikaz}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-ink-2 num">
                      {z.zmenaPredajaBezDph !== null && z.zmenaPredajaBezDph !== '0.00' && (
                        <Chip tone={z.zmenaPredajaBezDph.startsWith('-') ? 'uspech' : 'upozornenie'}>
                          {z.zmenaPredajaBezDph.startsWith('-') ? '' : '+'}
                          {eur(z.zmenaPredajaBezDph)}
                        </Chip>
                      )}
                      <span>
                        {new Intl.DateTimeFormat('sk-SK', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                          timeZone: 'Europe/Bratislava',
                        }).format(new Date(z.kedy))}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed whitespace-pre-line text-ink-2">{z.odpoved}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
