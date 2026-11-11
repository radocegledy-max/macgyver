'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { jeObmedzenyPohyb, useObmedzenyPohyb } from '@/lib/anim/pohyb'
import { MIN_SIRKA_3D } from '@/lib/maketa'
import type { Skupina } from '@/lib/moduly'
import { MaketaFallback } from './MaketaFallback'

/** Zvýraznenie skupiny v 3D (R18): natočenie kamery na azimut skupiny a farebný štítok. */
export type OvladacMakety = {
  zvyrazni: (skupina: Skupina) => void
  zrus: () => void
}

/** Stavy z Handoffu: obrázok (mobil, obmedzený pohyb, ešte nezačalo) · načítava sa · beží · chyba. */
export type StavMakety = 'obrazok' | 'nacitava' | '3d' | 'chyba'

// three.js, R3F a model sa načítajú až v prehliadači, v samostatnom balíku (nie v úvodnom balíku stránky)
const Maketa3D = dynamic(() => import('./Maketa3D'), { ssr: false })

function maWebGl2(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return gl !== null
  } catch {
    return false
  }
}

function poNecinnosti(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 1500 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(fn, 400)
  return () => window.clearTimeout(id)
}

export type MaketaSceneProps = {
  /** rozcestník je navrchu (nie pod prekrytím) – inak sa scéna nespúšťa ani nevykresľuje */
  navrchu: boolean
  /** sem scéna po spustení zapíše ovládanie zvýraznenia skupiny */
  ovladac: RefObject<OvladacMakety | null>
}

/**
 * Javisko 3D makety (Main:102–107, rozbor §7). Obrázok je vždy pod plátnom; 3D sa spustí iba ak nie je
 * obmedzený pohyb, rozcestník má aspoň 768 px a prehliadač má WebGL 2 – a to až keď je prehliadač nečinný
 * (model má 2 MB, aby nespomalil prvé vykreslenie). Rozhodnutie podľa šírky sa za behu nemení (Main:1061).
 */
export function MaketaScene({ navrchu, ovladac }: MaketaSceneProps) {
  const javisko = useRef<HTMLDivElement>(null)
  const obrazok = useRef<HTMLImageElement>(null)
  const obmedzeny = useObmedzenyPohyb()
  const [spustit, setSpustit] = useState(false)
  const [stav, setStav] = useState<StavMakety>('obrazok')

  useEffect(() => {
    if (spustit || !navrchu || obmedzeny || jeObmedzenyPohyb()) return
    const koren = javisko.current?.closest('[data-rz="hub"]') ?? javisko.current
    if (!koren || koren.clientWidth < MIN_SIRKA_3D || !maWebGl2()) return
    return poNecinnosti(() => setSpustit(true))
  }, [navrchu, obmedzeny, spustit])

  const zobrazit3d = spustit && !obmedzeny && stav !== 'chyba'
  const stavJaviska: StavMakety = zobrazit3d ? (stav === '3d' ? '3d' : 'nacitava') : stav === 'chyba' ? 'chyba' : 'obrazok'

  return (
    <div ref={javisko} data-rz="stage" data-maketa={stavJaviska} className="relative mx-auto aspect-[1168/880] w-full max-w-[680px] select-none">
      <MaketaFallback ref={obrazok} />
      {zobrazit3d && (
        <Maketa3D
          navrchu={navrchu}
          ovladac={ovladac}
          obrazok={obrazok}
          onPripravene={() => setStav('3d')}
          onChyba={() => setStav('chyba')}
        />
      )}
    </div>
  )
}
