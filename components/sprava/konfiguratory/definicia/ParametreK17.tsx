'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { VyberPola } from '@/components/ui/Pole'
import { popisPola } from '@/lib/konfigurator/udaje'
import type { Dlazdica, Parameter, ParameterCeny, ParameterInfo, ParameterText, PoleUdajaRiadku } from '@/lib/kalkulacia/konfigurator/typy'
import { nahladPasiem, nastavPasmo, nastavUdaj, nazovVyrobkuZPolozky, odoberPasmo, pridajPasmo, pridajVyrobokZCennika, POLIA_UDAJA, sucastiCenyPodlaVolby, zapniPodlaPlochy } from '@/lib/sprava/definicia/k17'
import { useEditor } from './kontext'
import { PoleCisla, Zaskrtni } from './prvky'
import { VyberPolozky } from './VyberPolozky'

/**
 * Parameter veci → **„Navrhnúť podľa plochy miestnosti“** (kolo k17 U7, docs/KONFIGURATOR-KLIMATIZACIE.md §2.6 bod 2):
 * zaškrtnutie a pásma „do [25] m² → [do 2,5 kW]“, „+ pásmo“, posledné „väčšia → […]“; náhľad nad šablónami miestností
 * firmy („Obývačka 20,00 m² → do 2,5 kW“). Pri kladení kusov dostane vec voľbu podľa podlahy miestnosti.
 */
export function PasmaPlochy({ p, zmen }: { p: ParameterCeny | ParameterInfo; zmen: (p: Parameter) => void }) {
  const { data } = useEditor()
  const pasma = p.podlaPlochy?.pasma ?? []
  const nahlad = nahladPasiem(p, data.sablonaMiestnosti, data.vypocet)
  return (
    <div className="grid gap-2 rounded-xl bg-card-2 p-3" data-rz="podla-plochy">
      <Zaskrtni
        popis="Navrhnúť podľa plochy miestnosti"
        napoveda="Keď rozpočtár vec pridá do miestnosti, voľba sa vyberie podľa jej plochy – napríklad výkon klimatizácie. Rozpočtár ju potom zmení jedným klikom."
        checked={p.podlaPlochy !== undefined}
        onZmen={(x) => zmen(zapniPodlaPlochy(p, x))}
        rz="podla-plochy-zaskrtnutie"
      />
      {p.podlaPlochy && (
        <>
          <ol className="grid gap-2" aria-label="Pásma podľa plochy">
            {pasma.map((x, i) => {
              const posledne = i === pasma.length - 1
              return (
                <li key={i} className="flex flex-wrap items-end gap-2" data-rz="pasmo-plochy">
                  {posledne ? (
                    <p className="min-h-11 min-w-0 basis-40 pb-3 text-sm font-bold text-ink">{pasma.length > 1 ? 'Väčšia miestnosť' : 'Každá miestnosť'}</p>
                  ) : (
                    <PoleCisla popis={`${i + 1}. do`} hodnota={x.do} onZmen={(c) => c !== null && zmen(nastavPasmo(p, i, { do: c }))} jednotka="m²" className="w-36" miest={2} />
                  )}
                  <VyberPola popis="navrhnúť" value={x.volba} onChange={(e) => zmen(nastavPasmo(p, i, { volba: e.currentTarget.value }))} className="min-w-0 flex-1 basis-40">
                    {!p.volby.some((v) => v.id === x.volba) && <option value={x.volba}>voľba, ktorá už nie je</option>}
                    {p.volby.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nazov}
                      </option>
                    ))}
                  </VyberPola>
                  {!posledne && (
                    <Button variant="quiet" size="md" onClick={() => zmen(odoberPasmo(p, i))} aria-label={`Odobrať pásmo ${i + 1}`}>
                      Odobrať
                    </Button>
                  )}
                </li>
              )
            })}
          </ol>
          {pasma.length < 10 && (
            <Button variant="pridat" size="sm" className="justify-self-start" onClick={() => zmen(pridajPasmo(p))} data-rz="pridat-pasmo">
              + Pásmo
            </Button>
          )}
          <p className="text-[13px] font-medium text-ink-2" data-rz="nahlad-pasiem">
            {nahlad.length > 0 ? (
              <>
                Na šablónach miestností: <strong className="font-bold text-ink">{nahlad.map((x) => `${x.nazov} ${x.plocha} → ${x.volba}`).join(' · ')}</strong>
              </>
            ) : (
              'Šablóny miestností nemajú rozmery – náhľad sa ukáže, keď ich doplníte v Správe › Jednotky a miestnosti.'
            )}
          </p>
        </>
      )}
    </div>
  )
}

/**
 * Text parametra → **„Kam pôjde text“** (kolo k17 U13 = N5 S-1): do názvu riadku (ako doteraz) alebo do údajov riadku
 * v ponuke („Materiál / popis“, výrobca, typ …), voliteľne iba pri niektorých riadkoch veci.
 */
export function UdajTextu({ p, dl, zmen }: { p: ParameterText; dl: Dlazdica; zmen: (p: Parameter) => void }) {
  const { kod } = useEditor()
  const sucasti = p.udaj?.sucasti ?? []
  return (
    <div className="grid gap-2" data-rz="udaj-textu">
      <VyberPola
        popis="Kam pôjde text"
        value={p.udaj?.pole ?? ''}
        onChange={(e) => zmen(nastavUdaj(p, (e.currentTarget.value as PoleUdajaRiadku) || null))}
        napoveda={p.udaj ? 'Klient ho uvidí v ponuke v tomto stĺpci – napríklad dekor v „Materiál / popis“. Do názvu riadku nejde.' : 'Text ide do krátkeho popisu výskytu a do názvu riadku, ak ho šablóna názvu má.'}
      >
        <option value="">do názvu riadku</option>
        {POLIA_UDAJA.map((pole) => (
          <option key={pole} value={pole}>
            do „{popisPola(kod, pole)}“ v ponuke
          </option>
        ))}
      </VyberPola>
      {p.udaj && dl.sucasti.length > 1 && (
        <fieldset className="min-w-0">
          <legend className="text-sm font-bold text-ink">Pri riadkoch</legend>
          <p className="mt-0.5 text-[13px] font-medium text-ink-2">Bez zaškrtnutia pri všetkých riadkoch výskytu.</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {dl.sucasti.map((s) => (
              <label key={s.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola">
                <input
                  type="checkbox"
                  checked={sucasti.includes(s.id)}
                  onChange={(e) => p.udaj && zmen(nastavUdaj(p, p.udaj.pole, e.currentTarget.checked ? [...sucasti, s.id] : sucasti.filter((x) => x !== s.id)))}
                />
                {s.nazov}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

/**
 * Cenový parameter veci s cenou podľa voľby → **„+ Výrobok z cenníka“** (N5 S-7, zovšeobecnený „+ Podlaha z cenníka“):
 * výber položky cenníka a riadky, ktoré výrobok ocenia („Linka podľa výkresu alebo cenníka“) – vznikne nová voľba
 * s názvom položky a mapa v tých riadkoch (dnes dve miesta: voľba a cena súčasti). Uloží sa s dlaždicou.
 */
export function VyrobokZCennika({ p, dl, zmen, sekcia }: { p: ParameterCeny; dl: Dlazdica; zmen: (dl: Dlazdica) => void; sekcia: string }) {
  const { polozky } = useEditor()
  const riadky = sucastiCenyPodlaVolby(dl, p.id)
  const [otvorene, setOtvorene] = useState(false)
  const [katalog, setKatalog] = useState<string | null>(null)
  const [vybrane, setVybrane] = useState<string[]>(riadky.map((s) => s.id))
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  if (riadky.length === 0) return null
  const pridaj = () => {
    if (!katalog) return setHlasenie({ druh: 'chyba', text: 'Vyberte položku cenníka alebo založte novú.' })
    const nazov = nazovVyrobkuZPolozky(polozky[katalog]?.nazov ?? '')
    const v = pridajVyrobokZCennika(dl, p.id, { katalog, nazov, sucasti: vybrane })
    if ('chyba' in v) return setHlasenie({ druh: 'chyba', text: v.chyba })
    zmen(v.dlazdica)
    setKatalog(null)
    setOtvorene(false)
    setHlasenie({ druh: 'ok', text: `Voľba „${nazov}“ pribudla – uloží sa s dlaždicou.` })
  }
  return (
    <div className="mt-2 grid gap-2" data-rz="vyrobok-z-cenniku">
      {!otvorene ? (
        <Button variant="pridat" size="sm" className="justify-self-start" onClick={() => (setOtvorene(true), setHlasenie(null))} data-rz="pridat-vyrobok-z-cenniku">
          + Výrobok z cenníka
        </Button>
      ) : (
        <div className="grid gap-2 rounded-xl border border-dashed border-ramik-2 p-3">
          <p className="text-sm font-bold text-ink">Výrobok z cenníka</p>
          <VyberPolozky popis="Položka cenníka" hodnota={katalog} onZmen={setKatalog} bezPolozky={false} otvorene nova={{ nazov: '', mj: riadky[0]?.mj ?? dl.mj, sekcia }} rz="polozka-vyrobku" />
          {riadky.length > 1 && (
            <fieldset className="min-w-0">
              <legend className="text-sm font-bold text-ink">Ocení riadky</legend>
              <div className="mt-1 grid gap-0.5">
                {riadky.map((s) => (
                  <Zaskrtni key={s.id} popis={s.nazov} checked={vybrane.includes(s.id)} onZmen={(x) => setVybrane(x ? [...vybrane, s.id] : vybrane.filter((y) => y !== s.id))} />
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={pridaj} data-rz="potvrdit-vyrobok">
              Pridať výrobok
            </Button>
            <Button variant="quiet" size="sm" onClick={() => setOtvorene(false)}>
              Zrušiť
            </Button>
          </div>
        </div>
      )}
      <RiadokStavu hlasenie={hlasenie} />
    </div>
  )
}
