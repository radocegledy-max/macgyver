'use client'

import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { usePolozkyPalety } from '@/components/shell/PaletaProvider'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { useNabehStranky } from '@/lib/anim/useNabehStranky'
import { aktivujZakazku, archivujZakazku, obnovZakazku } from '@/lib/data/zakazky'
import type { PrehladZakazky as Zakazka } from '@/lib/data/typy'
import { TRASY } from '@/lib/moduly'
import type { PolozkaPalety } from '@/lib/paleta'
import { kartaZakazky, textPoctuZakaziek } from '@/lib/pohlady/zakazky'
import { KartaZakazky, type PanelKarty } from './KartaZakazky'
import { RiadokStavu, type Hlasenie } from './spolocne'
import { ZalozenieZakazky, type ZdrojZakazky } from './ZalozenieZakazky'

export type PrehladZakaziekProps = {
  zakazky: Zakazka[]
  archivovane: Zakazka[]
  /** aktívna zákazka a otvorená verzia (cookie) */
  aktivnaId: string | null
  aktivnaVerziaId: string | null
  /** rola smie zakladať a meniť (Admin, Rozpočtár) */
  upravy: boolean
  /** Admin – v úprave zákazky aj vypínač AI pre zákazku */
  admin?: boolean
}

/**
 * Prehľad zákaziek (Main:256–285, R34): nadpis, počet so skloňovaním, „Nový rozpočet“ (→ /novy) a karty zákaziek.
 * Klik na kartu aktivuje zákazku (cookie) a otvorí rozcestník.
 *
 * Nad rámec dizajnu (R20, R42): „Založiť zákazku“ (zo vzoru, prázdna, z Excelu s náhľadom), úprava zákazky
 * a klienta, archivácia s „Vrátiť“, archivované zákazky na obnovenie, verzie rozpočtu a ich porovnanie, tiché
 * riadky stavu. Rola Len na čítanie vidí iba zoznam, verzie a porovnanie.
 */
export function PrehladZakaziek({ zakazky, archivovane, aktivnaId, aktivnaVerziaId, upravy, admin = false }: PrehladZakaziekProps) {
  const router = useRouter()
  const karty = useMemo(() => zakazky.map((z) => kartaZakazky(z, aktivnaId)), [zakazky, aktivnaId])
  const archiv = useMemo(() => archivovane.map((z) => kartaZakazky(z, null)), [archivovane])
  const [panely, setPanely] = useState<Record<string, PanelKarty>>({})
  const [zalozenie, setZalozenie] = useState<ZdrojZakazky | null>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [ukazArchiv, setUkazArchiv] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const { ref } = useNabehStranky<HTMLDivElement>()

  const otvor = async (id: string, aktivna: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Otvára sa zákazka…' })
    if (!aktivna) {
      const v = await aktivujZakazku(id)
      if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    router.push(TRASY.rozcestnik)
  }

  const obnov = async (id: string, nazov: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa obnovuje…' })
    const v = await obnovZakazku(id)
    setHlasenie(v.ok ? { druh: 'ok', text: `Zákazka „${nazov}“ je späť v prehľade.` } : { druh: 'chyba', text: v.sprava })
  }

  const archivuj = async (id: string, nazov: string) => {
    setHlasenie({ druh: 'pracuje', text: 'Zákazka sa archivuje…' })
    const v = await archivujZakazku(id)
    setHlasenie(
      v.ok
        ? { druh: 'ok', text: `Zákazka „${nazov}“ je archivovaná.`, akcia: { text: 'Vrátiť', onClick: () => void obnov(id, nazov) } }
        : { druh: 'chyba', text: v.sprava },
    )
  }

  // paleta Ctrl K: zákazky (otvoriť) a akcie tejto obrazovky
  const polozkyPalety = useMemo<PolozkaPalety[]>(() => {
    const out: PolozkaPalety[] = karty.map((k) => ({
      id: `zakazka-${k.id}`,
      tag: '≡',
      nazov: k.nazov,
      druh: k.aktivna ? 'Zákazka · otvorená' : 'Zákazka',
      skupina: 'rezia',
      ciel: { akcia: () => void otvor(k.id, k.aktivna) },
    }))
    if (upravy) {
      for (const [zdroj, nazov] of [
        ['vzor', 'Založiť zákazku zo vzoru'],
        ['prazdna', 'Založiť prázdnu zákazku'],
        ['excel', 'Import zákazky z Excelu'],
      ] as const) {
        out.push({ id: `zalozit-${zdroj}`, tag: '+', nazov, druh: 'Akcia · Zákazky', skupina: 'rezia', ciel: { akcia: () => setZalozenie(zdroj) } })
      }
    }
    return out
    // otvor je stabilný vzhľadom na router; zmena kariet = nová registrácia
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [karty, upravy])
  usePolozkyPalety(polozkyPalety)

  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-tight md:text-[44px]">Prehľad zákaziek</h1>
          <p className="mt-2 text-sm text-ink-2">{textPoctuZakaziek(karty.length)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {upravy && zalozenie === null && (
            <Button variant="raised" size="lg" onClick={() => setZalozenie('vzor')}>
              Založiť zákazku
            </Button>
          )}
          <ButtonLink href={TRASY.novy} variant="primary" size="lg">
            <Icon name="plus" />
            Nový rozpočet
          </ButtonLink>
        </div>
      </div>

      {upravy && zalozenie !== null && <ZalozenieZakazky key={zalozenie} zdrojNaZaciatku={zalozenie} onZrus={() => setZalozenie(null)} />}

      <RiadokStavu hlasenie={hlasenie} className="max-w-2xl" />

      {karty.length === 0 ? (
        <p role="status" className="mt-8 max-w-2xl text-sm text-ink-2">
          {upravy
            ? 'Zatiaľ tu nie je žiadna zákazka. Založte ju zo vzoru, prázdnu alebo z Excelu, prípadne začnite sprievodcom „Nový rozpočet“.'
            : 'Zatiaľ tu nie je žiadna zákazka.'}
        </p>
      ) : (
        <ul className="mt-8 flex flex-col gap-4" aria-label="Zákazky">
          {karty.map((k) => (
            <KartaZakazky
              key={k.id}
              karta={k}
              upravy={upravy}
              admin={admin}
              otvorenaVerziaId={k.aktivna ? aktivnaVerziaId : null}
              panel={panely[k.id] ?? null}
              onPanel={(p) => setPanely((x) => ({ ...x, [k.id]: p }))}
              onOtvor={() => void otvor(k.id, k.aktivna)}
              onArchivuj={() => void archivuj(k.id, k.nazov)}
              onUpravene={(sprava) => {
                if (sprava) setHlasenie({ druh: 'ok', text: sprava })
              }}
              zaneprazdnena={pracuje}
            />
          ))}
        </ul>
      )}

      {archiv.length > 0 && (
        <section className="mt-10" aria-labelledby="archiv-nadpis">
          <h2 id="archiv-nadpis">
            <Button variant="ghost" size="tight" aria-expanded={ukazArchiv} onClick={() => setUkazArchiv((u) => !u)}>
              <Icon name="chevron" size={16} className={ukazArchiv ? 'rotate-90' : undefined} />
              Archivované zákazky <span className="num">({archiv.length})</span>
            </Button>
          </h2>
          {ukazArchiv && (
            <ul className="mt-2 flex flex-col gap-2">
              {archiv.map((k) => (
                <li key={k.id} data-archivovana={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-card px-4 py-2 opacity-80 elev-card">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{k.nazov}</span>
                    <span className="block text-xs text-ink-2">{k.popis}</span>
                  </span>
                  {upravy && (
                    <Button variant="link" size="tight" disabled={pracuje} aria-label={`Obnoviť – ${k.nazov}`} onClick={() => void obnov(k.id, k.nazov)}>
                      Obnoviť
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
