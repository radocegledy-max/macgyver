'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useUdajeShellu } from '@/components/shell/ShellProvider'
import { Button } from '@/components/ui/Button'
import type { Hlasenie } from '@/components/ui/RiadokStavu'
import { vytvorNovuVerziu } from '@/lib/data/verzie'
import { useRozpocet } from '@/lib/store/react'

export type NovaVerzia = {
  /** posledná verzia aktívnej zákazky je odoslaná a používateľ smie vytvoriť novú (`ZakazkaShellu.novaVerzia`) */
  ponuknut: boolean
  pracuje: boolean
  /** priebeh a výsledok (do `RiadokStavu`): „Vytvorená verzia 2 (kópia poslednej) – je otvorená na úpravy.“ */
  hlasenie: Hlasenie | null
  vytvor: () => Promise<void>
}

/**
 * „Vytvoriť novú verziu“ mimo Ponuky – pás odoslanej verzie v Skladaní a vo Výmerách (kolo k20 B4): ten istý čin
 * ako Ponuka a Údaje a verzie (`vytvorNovuVerziu` – kópia poslednej verzie, aktivuje ju), potom sa obrazovka obnoví
 * na novú verziu (pás zmizne). Veta o výsledku ostane, kým rozpočtár niečo nezmení; focus, ktorý s tlačidlom spadol na
 * stránku, dostane nadpis obrazovky. Stav drží obrazovka (komponent ostane pripojený aj po obnovení).
 */
export function useNovaVerzia(): NovaVerzia {
  const { zakazka } = useUdajeShellu()
  const router = useRouter()
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const zmenene = useRozpocet((s) => s.historia.spat + s.historia.znova > 0)
  const zakazkaId = zakazka?.novaVerzia?.zakazkaId ?? null
  const fokus = useRef(false)

  useEffect(() => {
    if (zakazkaId !== null || !fokus.current) return
    fokus.current = false
    if (document.activeElement === document.body || document.activeElement === null) {
      const nadpis = document.querySelector<HTMLElement>('main h1')
      if (nadpis) {
        if (!nadpis.hasAttribute('tabindex')) nadpis.setAttribute('tabindex', '-1')
        nadpis.focus({ preventScroll: true })
      }
    }
  }, [zakazkaId])

  const vytvor = async () => {
    if (zakazkaId === null) return
    setHlasenie({ druh: 'pracuje', text: 'Vytvára sa nová verzia…' })
    const o = await vytvorNovuVerziu(zakazkaId)
    if (!o.ok) return setHlasenie({ druh: 'chyba', text: o.sprava })
    setHlasenie({ druh: 'ok', text: `Vytvorená verzia ${o.cislo} (kópia poslednej) – je otvorená na úpravy.` })
    fokus.current = true
    router.refresh()
  }

  return {
    ponuknut: zakazkaId !== null,
    pracuje: hlasenie?.druh === 'pracuje',
    // veta o novej verzii zmizne pri prvej zmene v nej
    hlasenie: hlasenie?.druh === 'ok' && zmenene ? null : hlasenie,
    vytvor,
  }
}

/** Tlačidlo „Vytvoriť novú verziu“ (vedľajšie, ako v Ponuke); bez práva alebo pri staršej verzii nič. */
export function TlacidloNovejVerzie({ nova, className }: { nova: NovaVerzia; className?: string }) {
  if (!nova.ponuknut) return null
  return (
    <Button variant="secondary" data-rz="vytvorit-novu-verziu" disabled={nova.pracuje} onClick={() => void nova.vytvor()} className={className}>
      Vytvoriť novú verziu
    </Button>
  )
}
