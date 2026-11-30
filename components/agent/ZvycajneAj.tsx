'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSkokNaCiel } from '@/components/modul/useSkokNaCiel'
import { useDataVyberu } from '@/components/modul/vyber/DataVyberu'
import { useKonfiguratoryZakazky } from '@/components/shell/KonfiguratoryZakazky'
import { Button, ButtonLink } from '@/components/ui/Button'
import { pravidlaZvycajne, zapisUlohu } from '@/lib/agent/akcie'
import { dlazdicaPolozky, miestaRiadkov, polozkyZapnutychDlazdic } from '@/lib/agent/do-miestnosti'
import { pridanieZvycajne, vyhodnotZvycajne, type PravidloZvycajne } from '@/lib/agent/zvycajne'
import { konfigModulu } from '@/lib/konfigurator/dynamicky/akcie'
import { adresaKroku, definiciaModulu } from '@/lib/konfigurator/ciel'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { useAgentAkJe, useModalnyAgent } from './AgentKontext'

/**
 * „Zvyčajne aj“ v Skladaní (docs/AGENT.md §5) – riadky prijatých pravidiel zo zvyklostí v časti Súvislosti panela
 * agenta: „K ‚Obklad stien‘ zvyčajne pridávate ‚Silikónovanie‘ (v 5 zo 6 ponúk).“ + „Pridať“ (bez AI, jedna dávka,
 * jedno Vrátiť zmenu; položka z cenníka s pravidlom množstva ako krok skriptu). Riadok zmizne, keď položka v
 * konfigurátore je. Pravidlá sa načítajú raz pri otvorení konfigurátora. `onPocet` = počet riadkov pre tlačidlo Agent.
 *
 * Kolo k23 (R6, b-A3) – konfigurátor s dlaždicami:
 * - položku rieši dlaždica (`dlazdicaPolozky` – ako k22 R5 pri skriptoch zo zvyklosti): „Pridať“ ju zapne do miestností
 *   výskytu, ktorý pravidlo spustil (riadky položky A), cez panel Agent – veta s Vrátiť, obrazovka ostane v Skladaní;
 * - dlaždica sa zapnúť nedá (už je zapnutá – súčasť vypnutá, alebo pohľad Tabuľka): veta „… je v dlaždici … – pridajte
 *   ju tam“ + „Otvoriť“ na jej krok;
 * - položku nerieši žiadna dlaždica: pôvodná položka ako doteraz, ale obrazovka ostane v Skladaní, veta s Vrátiť v paneli;
 * - ponuka sa neukáže, keď vec v zákazke už je – položka aj zapnutá dlaždica, ktorá ju rieši.
 */
export type ZvycajneAjProps = { kod: string; onPocet?: (pocet: number) => void }

/** Veta pod riadkami: chyba, alebo „… je v dlaždici … – pridajte ju tam“ s odkazom na krok dlaždice. */
type Veta = { text: string; odkaz?: { href: string; text: string } }

export function ZvycajneAj({ kod, onPocet }: ZvycajneAjProps) {
  const obchod = useObchod()
  const data = useDataVyberu()
  const skocNaCiel = useSkokNaCiel()
  const agent = useAgentAkJe()
  const modalny = useModalnyAgent()
  const konfiguratory = useKonfiguratoryZakazky()
  const modul = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod))
  const upravy = useRozpocet((s) => s.rezim === 'uprava')
  const [pravidla, setPravidla] = useState<readonly PravidloZvycajne[]>([])
  const [veta, setVeta] = useState<Veta | null>(null)

  useEffect(() => {
    let zruseny = false
    void pravidlaZvycajne(kod)
      .then((v) => {
        if (!zruseny && v.ok) setPravidla(v.pravidla)
      })
      .catch(() => {})
    return () => {
      zruseny = true
    }
  }, [kod])

  // definícia konfigurátora s dlaždicami (aj v Tabuľke) – položky, ktoré riešia zapnuté dlaždice, sú v zákazke
  const definicia = modul ? definiciaModulu(modul, konfiguratory) : null
  const riadky = useMemo(() => {
    if (!modul) return []
    const vDlazdiciach = definicia && modul.konfig ? polozkyZapnutychDlazdic(definicia, modul.konfig) : undefined
    return vyhodnotZvycajne(modul, pravidla, vDlazdiciach)
  }, [modul, pravidla, definicia])
  useEffect(() => onPocet?.(riadky.length), [onPocet, riadky.length])
  if (riadky.length === 0 && !veta) return null

  const pridaj = (pravidloId: string) => {
    const p = pravidla.find((x) => x.id === pravidloId)
    if (!p || !data.cennik || !modul) return
    // Skladanie konfigurátora s dlaždicami: obrazovka prihlásila svoje dlaždice do panela Agent (v Tabuľke nie)
    const prace = agent?.prace?.kod === kod ? agent.prace : null
    if (definicia) {
      const ciel = dlazdicaPolozky(definicia, konfigModulu(modul, prace?.definiciaId ?? modul.konfig?.definiciaId ?? ''), p.pridatId)
      if (ciel && !ciel.zapnuta && prace && agent) {
        const miesta = miestaRiadkov(modul, modul.polozky.filter((x) => x.katalogPolozkaId === p.akId).map((x) => x.id), obchod.stav().rozpocet.miestnosti)
        if (agent.pridajPracu(ciel.dlazdica.id, miesta)) {
          setVeta(null)
          return
        }
      }
      if (ciel) {
        setVeta({ text: `„${p.pridatNazov}“ je v dlaždici ${ciel.dlazdica.nazov} – pridajte ju tam.`, odkaz: { href: adresaKroku(kod, definicia, ciel.krok.id), text: 'Otvoriť' } })
        return
      }
    }
    const v = pridanieZvycajne(obchod.stav().rozpocet, p, { sekcie: data.cennik.sekcie, podlaId: data.cennikPodlaId }, { bezneVymery: data.bezneVymery, noveId: () => globalThis.crypto.randomUUID() })
    if (v.operacie.length === 0) {
      setVeta({ text: `„${p.pridatNazov}“ sa nedá pridať – položka už nie je v cenníku tohto konfigurátora.` })
      return
    }
    const text = `zvyčajne aj: ${p.pridatNazov}`.slice(0, 2000)
    // konfigurátor s dlaždicami: pôvodná položka, obrazovka ostane v Skladaní, veta s Vrátiť v paneli Agent
    if (prace && agent) {
      if (agent.vykonajZmenu(v.operacie, `Pridaná položka: ${p.pridatNazov} – je medzi pôvodnými položkami.`, text)) setVeta(null)
      return
    }
    const r = obchod.vykonaj(v.operacie)
    if (!r.ok) {
      setVeta({ text: r.chyba })
      return
    }
    setVeta(null)
    void zapisUlohu({ obrazovka: 'skladanie', druh: 'pravidlo', vysledok: 'hotovo', text, vZakazke: true }).catch(() => {})
    const nova = v.operacie.find((o) => o.typ === 'polozka.pridaj')
    if (nova?.typ === 'polozka.pridaj') skocNaCiel(nova.polozka.id, { nova: true })
  }

  return (
    <section className="mt-6" aria-labelledby="rz-zvycajne" data-rz="zvycajne-aj">
      <h3 id="rz-zvycajne" className="stitok-stlpca text-ink-2">
        Zvyčajne pridávate
      </h3>
      {riadky.length > 0 && (
        <ul className="mt-1.5 overflow-hidden rounded-card border border-line">
          {riadky.map((r) => (
            <li key={r.pravidloId} data-pravidlo-zvyklosti={r.pravidloId} className="flex min-h-12 items-center gap-3 border-t border-line-2 px-3.5 py-1.5 text-[14px] first:border-t-0">
              <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-extrabold text-accent-ink">
                +
              </span>
              <span className="min-w-0 flex-1">{r.text}</span>
              {upravy && data.cennik && (
                <Button variant="secondary" size="sm" onClick={() => pridaj(r.pravidloId)} className="shrink-0" aria-label={`Pridať ${r.pridatNazov}`}>
                  Pridať
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div role="status">
        {veta && (
          <div data-rz="zvycajne-veta" className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">
            <span className="min-w-0 flex-1 basis-48">{veta.text}</span>
            {veta.odkaz && (
              // na telefóne panel cez celé okno zakryje krok – zavrie sa
              <ButtonLink href={veta.odkaz.href} variant="secondary" size="sm" className="shrink-0" onClick={() => modalny && agent?.zavri({ fokus: false })}>
                {veta.odkaz.text}
              </ButtonLink>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
