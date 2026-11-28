'use client'

import { useState, type FormEvent } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { PataFormulara } from '@/components/ui/PataFormulara'
import { Pole, VyberPola } from '@/components/ui/Pole'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import type { DefiniciaKonfiguratora, ZhodaPoctov } from '@/lib/kalkulacia/konfigurator/typy'
import { MODULY } from '@/lib/moduly'
import { chybyDefinicie, textChyby, zdrojeOverenia } from '@/lib/sprava/definicia/chyby'
import { dlazdiceNaKusy, nastavDlazdicuTam, nastavZhody, novaZhoda, textZhody, zmenModulZhody } from '@/lib/sprava/definicia/k17'
import { vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { useEditor } from './kontext'
import { RIADOK_PANELA, TlacidlaRiadku } from './prvky'
import { VyberPolozky } from './VyberPolozky'

/**
 * Definícia → box **„Porovnať počet s iným konfigurátorom“** (kolo k17 U19, docs/KONFIGURATOR-OKNA-DVERE.md §2.6): zhody
 * počtov – kusy vybraných dlaždíc tu (dvere, okná) proti súčtu riadkov položiek cenníka v inom konfigurátore (Osadenie
 * dverí v Stavbe – práca). Keď sa líšia, agent a Kontrola pred odoslaním to povedia; riadky sa nemenia. Formulár
 * v boxe s pätkou – uloží sa celá definícia (overenie ako pri ostatných zmenách).
 */
export function ZhodyPoctovEditor({ def }: { def: DefiniciaKonfiguratora }) {
  const { data, polozky, uloz } = useEditor()
  const [zhody, setZhody] = useState<ZhodaPoctov[]>(def.zhodyPoctov ?? [])
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  // položka sa pridáva prázdnym výberom – po výbere sa výber vráti na začiatok (nový kľúč)
  const [kluc, setKluc] = useState(0)
  const moduly = MODULY.filter((m) => m.kod !== def.modulKod)
  const naKusy = dlazdiceNaKusy(def)
  const povodne = def.zhodyPoctov ?? []
  const zmenene = JSON.stringify(zhody) !== JSON.stringify(povodne)
  const zmen = (i: number, z: ZhodaPoctov) => setZhody(zhody.map((x, j) => (j === i ? z : x)))
  const ina = (kod: string) => data.ine.find((x) => x.kod === kod)

  const odosli = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!zmenene) return setHlasenie({ druh: 'ok', text: 'Nič sa nezmenilo.' })
    const nova = nastavZhody(def, zhody)
    const chyby = chybyDefinicie(nova, def, zdrojeOverenia(data))
    const prazdna = zhody.find((z) => z.dlazdice.length === 0 || z.polozky.length === 0)
    if (prazdna) return setHlasenie({ druh: 'chyba', text: `Porovnanie „${prazdna.nazov}“ potrebuje aspoň jednu dlaždicu tu a jednu položku v inom konfigurátore.` })
    if (chyby.length > 0) return setHlasenie({ druh: 'chyba', text: textChyby(chyby[0]!) })
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(nova)
    setHlasenie(v.ok ? { druh: 'ok', text: 'Porovnania sú uložené.' } : { druh: 'chyba', text: v.sprava })
  }

  return (
    <BoxCasti
      nadpis="Porovnať počet s iným konfigurátorom"
      popis="Keď sa počet vecí tu a riadkov v inom konfigurátore líši (6 dverí, 3 osadenia v Stavbe – práca), agent a Kontrola pred odoslaním to povedia. Riadky sa nemenia."
      className="mt-10"
      data-rz="zhody-poctov"
    >
      <form noValidate onSubmit={odosli} aria-label="Porovnať počet s iným konfigurátorom">
        <TeloBoxu className="grid gap-3">
          {zhody.length === 0 && <p className="text-sm font-medium text-ink-2">Konfigurátor zatiaľ nič neporovnáva.</p>}
          <ol className="grid gap-3" aria-label="Porovnania počtov">
            {zhody.map((z, i) => {
              const tam = ina(z.modul)
              const dlazdiceTam = tam ? vsetkyDlazdice(tam.definicia).map((m) => m.dlazdica) : []
              return (
                <li key={z.id} className={RIADOK_PANELA} data-rz="zhoda-poctov" data-zhoda={z.nazov}>
                  <div className="flex items-end gap-1">
                    <Pole popis="Názov porovnania" value={z.nazov} maxLength={120} onChange={(e) => zmen(i, { ...z, nazov: e.currentTarget.value })} className="min-w-0 flex-1" napoveda="Ľudsky – napríklad Osadenie dverí." />
                    <TlacidlaRiadku nazov={`porovnanie ${z.nazov}`} prvy={i === 0} posledny={i === zhody.length - 1} onOdober={() => setZhody(zhody.filter((_, j) => j !== i))} />
                  </div>
                  <fieldset className="mt-2 min-w-0">
                    <legend className="text-sm font-bold text-ink">Kusy tu</legend>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {naKusy.map((dl) => (
                        <label key={dl.id} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-card px-3 text-[13px] font-bold ramik-pola">
                          <input type="checkbox" checked={z.dlazdice.includes(dl.id)} onChange={(e) => zmen(i, { ...z, dlazdice: e.currentTarget.checked ? [...z.dlazdice, dl.id] : z.dlazdice.filter((x) => x !== dl.id) })} />
                          {dl.nazov}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <VyberPola popis="Iný konfigurátor" value={z.modul} onChange={(e) => zmen(i, zmenModulZhody(z, e.currentTarget.value))} data-rz="modul-zhody">
                      {!moduly.some((m) => m.kod === z.modul) && <option value={z.modul}>konfigurátor, ktorý už nie je</option>}
                      {moduly.map((m) => (
                        <option key={m.kod} value={m.kod}>
                          {m.nazov}
                        </option>
                      ))}
                    </VyberPola>
                    <VyberPola popis="Odkaz „Otvoriť“ vedie na" value={z.dlazdicaTam ?? ''} onChange={(e) => zmen(i, nastavDlazdicuTam(z, e.currentTarget.value || null))} napoveda="Kam rozpočtára pošle odkaz pri nezhode.">
                      <option value="">konfigurátor</option>
                      {z.dlazdicaTam !== undefined && !dlazdiceTam.some((d) => d.id === z.dlazdicaTam) && <option value={z.dlazdicaTam}>dlaždica, ktorá už nie je</option>}
                      {dlazdiceTam.map((d) => (
                        <option key={d.id} value={d.id}>
                          dlaždicu {d.nazov}
                        </option>
                      ))}
                    </VyberPola>
                  </div>
                  <fieldset className="mt-2 min-w-0" data-rz="polozky-zhody">
                    <legend className="text-sm font-bold text-ink">Riadky v inom konfigurátore</legend>
                    <p className="mt-0.5 text-[13px] font-medium text-ink-2">Položky cenníka, ktorých množstvá sa sčítajú – napríklad Osadenie dverí.</p>
                    {z.polozky.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {z.polozky.map((id) => (
                          <li key={id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card-2 pl-2.5 text-[13px] font-bold text-ink ramik">
                            {polozky[id]?.nazov ?? 'položka cenníka'}
                            <button
                              type="button"
                              aria-label={`Odobrať položku ${polozky[id]?.nazov ?? ''}`}
                              onClick={() => zmen(i, { ...z, polozky: z.polozky.filter((x) => x !== id) })}
                              className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink"
                            >
                              <Icon name="zavriet" size={14} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {z.polozky.length < 20 && (
                      <div className="mt-2">
                        <VyberPolozky
                          key={`${z.id}:${kluc}`}
                          popis="Pridať položku"
                          hodnota={null}
                          onZmen={(id) => {
                            if (!id) return
                            if (!z.polozky.includes(id)) zmen(i, { ...z, polozky: [...z.polozky, id] })
                            setKluc((k) => k + 1)
                          }}
                          bezPolozkyText="Vyhľadajte položku cenníka v tom konfigurátore."
                          rz="pridat-polozku-zhody"
                        />
                      </div>
                    )}
                  </fieldset>
                  <p className="mt-2 rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="veta-zhody">
                    {textZhody(z, def, polozky)}
                  </p>
                </li>
              )
            })}
          </ol>
          {zhody.length < 10 && naKusy.length > 0 && moduly[0] && (
            <Button
              variant="pridat"
              size="sm"
              className="justify-self-start"
              onClick={() => {
                // prvý iný konfigurátor s dlaždicami (tie majú položky a dlaždice na odkaz), inak prvý
                const z = novaZhoda({ ...def, zhodyPoctov: zhody }, data.ine.find((x) => x.kod !== def.modulKod)?.kod ?? moduly[0]!.kod)
                setZhody([...zhody, z])
              }}
              data-rz="pridat-zhodu"
            >
              + Porovnanie
            </Button>
          )}
        </TeloBoxu>
        <PataFormulara tlacidlo="Uložiť porovnania" hlasenie={hlasenie} zmenene={zmenene} />
      </form>
    </BoxCasti>
  )
}
