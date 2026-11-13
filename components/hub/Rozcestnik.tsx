'use client'

/**
 * Rozcestník = výber konfigurátora (DOČASNE – krok 1 zákazky; obrazovku podľa Konceptu 3 §4.2 postaví ďalšia fáza):
 * hlavička s nadpisom a hľadaním, štyri skupiny dlaždíc a na konci dlaždice-akcie Zhrnutie a Ponuka pre klienta.
 * Žiadne peniaze. Bez 3D makety, nábehu, naklápania a zdieľaného prechodu (Koncept 3 §5) – dlaždica je obyčajný
 * odkaz do konfigurátora.
 *
 * Všetky hodnoty prídu hotové v `pohlad` (lib/pohlady/rozcestnik – z enginu); tu je iba stav UI (dopyt hľadania)
 * a klávesnica (číslo 1 – 18 otvorí konfigurátor, šípky medzi dlaždicami).
 */
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { usePaleta } from '@/components/shell/PaletaProvider'
import { CAKANIE_NA_CISLICU, dalsiaDlazdica, dokonciCislice, jeSipka, spracujCislicu } from '@/lib/klavesnica/dlazdice'
import { ZHRNUTIE } from '@/lib/moduly'
import { prejdeHladanim, zobrazitAkciu, type PohladDlazdice, type PohladRozcestnika } from '@/lib/pohlady/rozcestnik'
import { GroupSection } from './GroupSection'
import { Hero } from './Hero'
import { ModuleTile } from './ModuleTile'
import { PonukaTile } from './PonukaTile'
import { SummaryTile } from './SummaryTile'
import { UkladanieRozcestnika } from './UkladanieRozcestnika'

export type RozcestnikProps = {
  pohlad: PohladRozcestnika
  /** zapnutie vypnutého modulu (R31) – operácia z obchodu; chýba = iba na čítanie (tlačidlo neaktívne) */
  onZapnut?: ((kod: string) => void) | undefined
}

/** Prvý riadok dlaždíc je nad ohybom aj pri 1 440 × 900 – tie sa nenačítavajú lenivo. */
const BEZ_LENIVOSTI = 0

export function Rozcestnik({ pohlad, onZapnut }: RozcestnikProps) {
  const router = useRouter()
  const [dopyt, setDopyt] = useState('')
  const { otvorena: paletaOtvorena } = usePaleta()

  const otvorModul = useCallback((d: Pick<PohladDlazdice, 'href'>) => router.push(d.href), [router])

  // ------------------------------------------------------------------ klávesnica (§5.9)

  const cislice = useRef<{ zasobnik: string; casovac: number }>({ zasobnik: '', casovac: 0 })
  const otvorCislo = useCallback(
    (cislo: number | null) => {
      if (cislo === null) return
      const d = pohlad.dlazdice.find((x) => x.cislo === cislo)
      if (d) otvorModul(d)
    },
    [otvorModul, pohlad.dlazdice],
  )

  useEffect(() => {
    if (paletaOtvorena) return
    const stav = cislice.current
    const naKlaves = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !/^[0-9]$/.test(e.key)) return
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || t.isContentEditable)) return
      window.clearTimeout(stav.casovac)
      const v = spracujCislicu(stav.zasobnik, e.key)
      stav.zasobnik = v.zasobnik
      if (v.cakaj) {
        stav.casovac = window.setTimeout(() => {
          const z = stav.zasobnik
          stav.zasobnik = ''
          otvorCislo(dokonciCislice(z))
        }, CAKANIE_NA_CISLICU)
      } else otvorCislo(v.otvor)
    }
    document.addEventListener('keydown', naKlaves)
    return () => {
      document.removeEventListener('keydown', naKlaves)
      window.clearTimeout(stav.casovac)
      stav.zasobnik = ''
    }
  }, [paletaOtvorena, otvorCislo])

  const sipky = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!jeSipka(e.key)) return
    const aktualna = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]')
    if (!aktualna) return
    const vsetky = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-tile]')]
    const i = dalsiaDlazdica(
      e.key,
      vsetky.indexOf(aktualna),
      vsetky.map((el) => el.getBoundingClientRect()),
    )
    const dalsia = i === null ? undefined : vsetky[i]
    if (dalsia) {
      e.preventDefault()
      dalsia.focus()
    }
  }

  // ------------------------------------------------------------------ dáta pre vykreslenie

  const skupiny = useMemo(() => {
    const podlaCisla = new Map(pohlad.dlazdice.map((d) => [d.cislo, d]))
    const akcie = { zhrnutie: zobrazitAkciu('zhrnutie', dopyt), ponuka: zobrazitAkciu('ponuka', dopyt) }
    return pohlad.skupiny
      .map((s) => {
        // dlaždice-akcie sú na konci poslednej skupiny (Réžia a súhrn, Main:182)
        const naKonci = s.kluc === ZHRNUTIE.skupina
        return {
          skupina: s,
          dlazdice: s.moduly.map((c) => podlaCisla.get(c)).filter((d): d is PohladDlazdice => !!d && prejdeHladanim(d, dopyt)),
          zhrnutie: naKonci && akcie.zhrnutie,
          ponuka: naKonci && akcie.ponuka,
        }
      })
      .filter((s) => s.dlazdice.length > 0 || s.zhrnutie || s.ponuka)
  }, [pohlad.dlazdice, pohlad.skupiny, dopyt])

  // odkazy skupín v hlavičke: iba skupiny, ktoré majú na rozcestníku dlaždicu (bez ohľadu na hľadanie)
  const skupinyVHlavicke = useMemo(() => pohlad.skupiny.filter((s) => s.moduly.length > 0 || s.kluc === ZHRNUTIE.skupina), [pohlad.skupiny])

  return (
    <main data-rz="hub" className="mx-auto w-full max-w-obsah px-4 md:px-6">
      <Hero zakazka={pohlad.zakazka} skupiny={skupinyVHlavicke} dopyt={dopyt} onDopyt={setDopyt} />
      <UkladanieRozcestnika />
      <div data-rz="groups" onKeyDown={sipky} className="pb-16">
        {skupiny.map(({ skupina, dlazdice, zhrnutie, ponuka }, iSkupiny) => (
          <GroupSection key={skupina.kluc} skupina={skupina}>
            {dlazdice.map((d) => (
              <ModuleTile key={d.cislo} dlazdica={d} onZapnut={onZapnut} lenivo={iSkupiny > BEZ_LENIVOSTI} />
            ))}
            {zhrnutie && <SummaryTile href={pohlad.zhrnutie.href} ikona={pohlad.zhrnutie.ikona} />}
            {ponuka && <PonukaTile href={pohlad.ponuka.href} stav={pohlad.ponuka.stav} prazdna={pohlad.ponuka.prazdna} />}
          </GroupSection>
        ))}
        {skupiny.length === 0 && (
          <p role="status" className="mt-10 text-ink-2">
            Hľadaniu nezodpovedá žiadny konfigurátor.
          </p>
        )}
      </div>
    </main>
  )
}
