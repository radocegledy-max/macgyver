'use client'

import { useEffect, useEffectEvent, useId, useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { NahladObrazka } from '@/components/ui/Obrazok'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { popisObrazka, PRIJIMA_OBRAZKY } from '@/lib/cennik/obrazok'
import { pripravObrazok, suborZPrenosu } from '@/lib/cennik/zmensenie'
import type { ChybaOdpovede } from '@/lib/data/odpovede'
import { nahrajObrazokPolozky, odstranObrazokPolozky } from '@/lib/sprava/akcie'
import type { DetailPolozkyCennika, PolozkaCennika } from '@/lib/sprava/typy'
import { NADPIS_BLOKU } from './polia'

export type ObrazokPolozkyProps = {
  p: PolozkaCennika
  /** Admin nahráva, vymieňa a odstraňuje; Rozpočtár obrázok iba vidí */
  upravy: boolean
  onZmena: (p: DetailPolozkyCennika) => void
  /** načíta aktuálnu položku (po súbežnej zmene); true = podarilo sa */
  onNacitaj: () => Promise<boolean>
}

const PLOCHA = 'size-24 rounded-xl'

/** Prvok, do ktorého sa píše text (vloženie zo schránky tam patrí poľu, nie obrázku). */
function jeTextovePole(ciel: EventTarget | null): boolean {
  if (!(ciel instanceof HTMLElement)) return false
  if (ciel.isContentEditable || ciel instanceof HTMLTextAreaElement) return true
  return ciel instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'].includes(ciel.type)
}

/**
 * Časť **Obrázok** v paneli položky cenníka (Admin): náhľad, „Nahrať obrázok“ / „Vymeniť“ a „Odstrániť obrázok“.
 * Súbor sa vyberie, pretiahne na túto časť alebo vloží zo schránky (Ctrl V kdekoľvek v paneli – v textovom poli iba
 * vtedy, keď schránka nemá text). Prehliadač obrázok pred odoslaním zmenší (lib/cennik/zmensenie.ts), server ho overí
 * znova a uloží s kontrolou verzie položky. Rozpočtár vidí iba náhľad a údaje obrázka; bez obrázka sa časť neukáže.
 */
export function ObrazokPolozky({ p, upravy, onZmena, onNacitaj }: ObrazokPolozkyProps) {
  const id = useId()
  const vstup = useRef<HTMLInputElement>(null)
  const hlavne = useRef<HTMLButtonElement>(null)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [nadPlochou, setNadPlochou] = useState(false)
  const pracuje = hlasenie?.druh === 'pracuje'
  const obrazok = p.obrazok
  // focus, ktorý počas práce zmizol (Odstrániť obrázok po odstránení už nie je), sa vráti na hlavné tlačidlo
  const vratFocus = () =>
    requestAnimationFrame(() => {
      const a = document.activeElement
      if (!a || a === document.body) hlavne.current?.focus()
    })

  const chybaServera = (v: ChybaOdpovede): Hlasenie =>
    v.dovod === 'konflikt' && v.konflikt === 'subezna'
      ? {
          druh: 'chyba',
          text: v.sprava,
          akcia: {
            text: 'Načítať aktuálne údaje',
            onClick: () =>
              void onNacitaj().then((ok) => ok && setHlasenie({ druh: 'ok', text: 'Načítali sa aktuálne údaje – obrázok nahrajte znova.' })),
          },
        }
      : { druh: 'chyba', text: v.sprava }

  const nahraj = async (subor: Blob) => {
    if (pracuje) return
    setHlasenie({ druh: 'pracuje', text: 'Obrázok sa pripravuje…' })
    const pripraveny = await pripravObrazok(subor).catch(() => null)
    if (vstup.current) vstup.current.value = ''
    if (!pripraveny || !pripraveny.ok) vratFocus()
    if (!pripraveny) return setHlasenie({ druh: 'chyba', text: 'Obrázok sa nepodarilo prečítať. Skúste to znova.' })
    if (!pripraveny.ok) return setHlasenie({ druh: 'chyba', text: pripraveny.sprava })
    setHlasenie({ druh: 'pracuje', text: 'Obrázok sa nahráva…' })
    const f = new FormData()
    f.set('id', p.id)
    f.set('verzia', String(p.verziaRiadku))
    f.set('obrazok', pripraveny.subor, 'obrazok')
    const v = await nahrajObrazokPolozky(f)
    vratFocus()
    if (!v.ok) return setHlasenie(chybaServera(v))
    onZmena(v.polozka)
    setHlasenie({ druh: 'ok', text: obrazok ? 'Obrázok je vymenený.' : 'Obrázok je uložený – konfigurátor ho ukáže pri položke.' })
  }

  const odstran = async () => {
    setHlasenie({ druh: 'pracuje', text: 'Obrázok sa odstraňuje…' })
    const v = await odstranObrazokPolozky(p.id, p.verziaRiadku)
    vratFocus()
    if (!v.ok) return setHlasenie(chybaServera(v))
    onZmena(v.polozka)
    setHlasenie({ druh: 'ok', text: 'Obrázok je odstránený.' })
  }

  // Ctrl V v paneli (dialóg je modálny – vloženie mimo neho nepríde)
  const naVlozenie = useEffectEvent((e: ClipboardEvent) => {
    const subor = suborZPrenosu(e.clipboardData)
    if (!subor) return
    if (jeTextovePole(e.target) && e.clipboardData?.types.includes('text/plain')) return
    e.preventDefault()
    void nahraj(subor)
  })
  useEffect(() => {
    if (!upravy) return
    const obsluha = (e: ClipboardEvent) => naVlozenie(e)
    document.addEventListener('paste', obsluha)
    return () => document.removeEventListener('paste', obsluha)
  }, [upravy])

  if (!upravy && !obrazok) return null

  const pretiahnutie = upravy
    ? {
        onDragEnter: (e: DragEvent) => {
          if (e.dataTransfer.types.includes('Files')) setNadPlochou(true)
        },
        onDragOver: (e: DragEvent) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        },
        onDragLeave: (e: DragEvent) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setNadPlochou(false)
        },
        onDrop: (e: DragEvent) => {
          e.preventDefault()
          setNadPlochou(false)
          const subor = suborZPrenosu(e.dataTransfer)
          if (subor) void nahraj(subor)
        },
      }
    : {}

  return (
    <section
      aria-labelledby={`${id}-o`}
      data-rz="obrazok-polozky"
      className={cx('mt-6 border-t border-line-2 pt-5', nadPlochou && 'rounded-card bg-accent-soft outline-2 outline-offset-4 outline-dashed outline-focus')}
      {...pretiahnutie}
    >
      <h3 id={`${id}-o`} className={NADPIS_BLOKU}>
        Obrázok
      </h3>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-3">
        {obrazok ? (
          <NahladObrazka obrazok={obrazok} className={PLOCHA} />
        ) : (
          // plocha na pretiahnutie (myšou); klávesnica a čítačka majú tlačidlo „Nahrať obrázok“ vedľa
          <span aria-hidden="true" className={cx('grid shrink-0 place-items-center border border-dashed border-ramik-2 bg-pas text-ink-2', PLOCHA)}>
            <Icon name="obrazok" size={28} />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-52">
          {obrazok && (
            <p className="text-[13px] font-semibold text-ink-2 num" data-rz="udaje-obrazka">
              {popisObrazka(obrazok)}
            </p>
          )}
          {upravy && (
            <>
              <div className={cx('flex flex-wrap gap-2', obrazok && 'mt-2')}>
                {/* počas práce aria-disabled, nie disabled – tlačidlo s focusom by ho stratilo (klávesnica, čítačka) */}
                <Button
                  ref={hlavne}
                  variant="secondary"
                  aria-disabled={pracuje || undefined}
                  aria-describedby={`${id}-n`}
                  onClick={() => {
                    if (!pracuje) vstup.current?.click()
                  }}
                  className="aria-disabled:cursor-default aria-disabled:opacity-50"
                >
                  {obrazok ? (
                    <>
                      Vymeniť<span className="sr-only"> obrázok</span>
                    </>
                  ) : (
                    'Nahrať obrázok'
                  )}
                </Button>
                {obrazok && (
                  <Button variant="quiet" disabled={pracuje} onClick={() => void odstran()}>
                    Odstrániť obrázok
                  </Button>
                )}
              </div>
              <p id={`${id}-n`} className="mt-1.5 text-[13px] font-medium text-ink-2">
                JPEG, PNG alebo WebP; fotku aplikácia pred nahratím zmenší.
                {/* pretiahnutie a schránka iba tam, kde dávajú zmysel (myš a klávesnica) */}
                <span className="hidden md:inline"> Súbor môžete aj pretiahnuť sem alebo vložiť zo schránky (Ctrl V).</span>
              </p>
              <input
                ref={vstup}
                type="file"
                accept={PRIJIMA_OBRAZKY}
                hidden
                aria-label="Súbor s obrázkom"
                data-rz="subor-obrazka"
                onChange={(e) => {
                  const s = e.currentTarget.files?.[0]
                  if (s) void nahraj(s)
                }}
              />
            </>
          )}
        </div>
      </div>
      <RiadokStavu hlasenie={hlasenie} />
    </section>
  )
}
