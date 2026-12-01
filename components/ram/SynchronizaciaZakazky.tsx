'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useRef } from 'react'
import { nacitajStavZakazky } from '@/lib/data/pritomnost'
import { aktivujZakazku } from '@/lib/data/zakazky'
import type { Obchod } from '@/lib/store'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { nastavStavZoServera } from './stavZoServera'

/**
 * Rám a server pri práci mimo stola (kolo k23 – R3, R4). Nič nekreslí; je v ráme raz, kým je obchod rozpočtu.
 *
 * - **Bez signálu (a-A2):** po udalosti `online` a po návrate do karty sa neuložené zmeny uložia samy (`zopakujUlozenie`);
 *   kým niečo čaká na uloženie, zatvorenie alebo obnovenie stránky sa opýta prehliadačom (`beforeunload`). Fronta,
 *   ktorá by prežila obnovenie, sa nerobí.
 * - **Prihlásenie skončilo (kolo k24 a-A3):** zmeny čakajú v obchode (stav `neprihlaseny`) – po návrate do karty (aj
 *   `focus` okna, keď prihlásenie bolo v inom okne) ich obchod pošle znova; po prihlásení v novej karte sa tak uložia.
 * - **Dvaja naraz (a-A3):** pri prechode na inú obrazovku zákazky a pri návrate do karty načíta stav zákazky zo servera
 *   (`nacitajStavZakazky`) – čerstvý rozpočet obchod prevezme, iba keď nič nečaká a od žiadosti sa nič nezmenilo
 *   (`prevezmiStav` – žiadne bliknutie ani strata pozície); riadok „upravoval aj“ v hlavičke zákazky. Pri prvom
 *   načítaní stránky iba ľudia (rozpočet je čerstvý). Žiadne stále dopytovanie.
 * - **Iná verzia alebo režim (a-B6):** ak by stránka teraz otvorila inú verziu tejto zákazky (niekto vytvoril novú) alebo
 *   je otvorená verzia medzitým odoslaná, rám sa načíta znova (`router.refresh`) – obrazovka nikdy neukazuje inú verziu,
 *   než hovorí hlavička. Po odpovedi „uzamknutá“ zistí, kto verziu odoslal a či je novšia: rozpočtár ostane v tejto
 *   verzii (iba na čítanie – voľba v prehliadači sa pripne na ňu) a oznam pri lište ponúkne „Otvoriť verziu N“.
 */
export function SynchronizaciaZakazky({ vZakazke }: { vZakazke: boolean }) {
  const obchod = useObchod()
  const router = useRouter()
  const cesta = usePathname()
  const caka = useRozpocet((s) => s.ukladanie.cakajuce > 0)
  // verzia, ktorú server odmietol ako uzamknutú (hláška „zamietnute“ s dôvodom zamknute)
  const zamknuta = useRozpocet((s) => (s.hlaska?.dovod === 'zamknute' ? s.verziaRozpoctuId : null))

  // a-A2: samo-uloženie po návrate siete a do karty; k24 a-A3: aj po prihlásení v inej karte (návrat, focus okna)
  useEffect(() => {
    const zopakuj = () => {
      const stav = obchod.stav().ukladanie.stav
      if (stav === 'chyba' || stav === 'neprihlaseny') obchod.zopakujUlozenie()
    }
    const viditelna = () => {
      if (document.visibilityState === 'visible') zopakuj()
    }
    window.addEventListener('online', zopakuj)
    window.addEventListener('focus', zopakuj)
    document.addEventListener('visibilitychange', viditelna)
    return () => {
      window.removeEventListener('online', zopakuj)
      window.removeEventListener('focus', zopakuj)
      document.removeEventListener('visibilitychange', viditelna)
    }
  }, [obchod])

  // a-A2: kým niečo čaká na uloženie, odchod zo stránky sa opýta prehliadačom
  useEffect(() => {
    if (!caka) return
    const opytaj = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      // staršie prehliadače potrebujú aj returnValue
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', opytaj)
    return () => window.removeEventListener('beforeunload', opytaj)
  }, [caka])

  // a-A3, a-B6: čerstvý stav zo servera
  const nacitaj = useEffectEvent(async (o: Obchod, sObsahom: boolean) => {
    const pred = o.stav()
    const znacka = o.znacka()
    let odpoved: Awaited<ReturnType<typeof nacitajStavZakazky>>
    try {
      odpoved = await nacitajStavZakazky(pred.verziaRozpoctuId, { sObsahom })
    } catch {
      // bez siete – skúsi sa pri ďalšom prechode alebo návrate do karty
      return
    }
    if (!odpoved) return
    nastavStavZoServera({ zakazkaId: odpoved.zakazkaId, upravovali: odpoved.upravovali })
    const teraz = o.stav()
    if (teraz.verziaRozpoctuId !== pred.verziaRozpoctuId) return
    const inaVerzia = odpoved.aktivnaVerziaId !== null && odpoved.aktivnaVerziaId !== teraz.verziaRozpoctuId
    if (inaVerzia || odpoved.rezim !== teraz.rezim) {
      // neuložené zmeny by nový obchod zahodil – obnoví sa pri ďalšom prechode (uloženie ich odmietne a povie prečo)
      if (teraz.ukladanie.cakajuce === 0) router.refresh()
      return
    }
    if (odpoved.stav) o.prevezmiStav(odpoved.stav, znacka, odpoved.upravovali[0]?.meno ?? null)
  })

  // prvé načítanie iba ľudia a verzie, každý ďalší prechod aj čerstvý rozpočet
  const prvy = useRef(true)
  useEffect(() => {
    // prvé spustenie po načítaní stránky (aj mimo obrazovky zákazky – údaje rámu sú z toho istého načítania)
    const sObsahom = !prvy.current
    prvy.current = false
    if (vZakazke) void nacitaj(obchod, sObsahom)
  }, [cesta, vZakazke, obchod])

  // návrat do karty
  useEffect(() => {
    if (!vZakazke) return
    const viditelna = () => {
      if (document.visibilityState === 'visible') void nacitaj(obchod, true)
    }
    document.addEventListener('visibilitychange', viditelna)
    return () => document.removeEventListener('visibilitychange', viditelna)
  }, [vZakazke, obchod])

  // a-B6: odpoveď „uzamknutá“ – kto verziu odoslal, ktorá je novšia; ostať v nej a obnoviť rám
  const zamkni = useEffectEvent(async (verziaId: string) => {
    let odpoved: Awaited<ReturnType<typeof nacitajStavZakazky>>
    try {
      odpoved = await nacitajStavZakazky(verziaId)
    } catch {
      return
    }
    if (!odpoved) return
    const n = odpoved.novsia
    nastavStavZoServera({
      zakazkaId: odpoved.zakazkaId,
      upravovali: odpoved.upravovali,
      zamknutie: { verziaId, zakazkaId: odpoved.zakazkaId, cislo: odpoved.cislo, odoslal: odpoved.odoslal, novsia: n && { cislo: n.cislo, vytvoril: n.vytvoril } },
    })
    // s novšou verziou ostane rozpočtár v tejto (iba na čítanie) – inak by ho obnovenie potichu prepol do novšej
    if (n) await aktivujZakazku(odpoved.zakazkaId, verziaId)
    router.refresh()
  })
  useEffect(() => {
    if (zamknuta) void zamkni(zamknuta)
  }, [zamknuta])

  return null
}
