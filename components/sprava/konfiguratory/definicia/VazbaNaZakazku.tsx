'use client'

import { Button } from '@/components/ui/Button'
import { Pole, VyberPola } from '@/components/ui/Pole'
import type { DefiniciaKonfiguratora, Dlazdica, ObsahModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { druhVazby, ktorePolozky, nastavDruhVazby, nastavKtorePolozky, nastavObsahy, nastavOkremObsahu, novyObsah, textVazby, type DruhVazby, type KtorePolozky } from '@/lib/sprava/definicia/k17'
import { posunVZozname } from '@/lib/sprava/definicia/upravy'
import { MODULY } from '@/lib/moduly'
import { Blok, PoleFraz, RIADOK_PANELA, TlacidlaRiadku } from './prvky'

const DRUHY: { druh: DruhVazby; nazov: string }[] = [
  { druh: 'ziadna', nazov: 'Iba keď ju rozpočtár pridá' },
  { druh: 'vzdy', nazov: 'Ku každej zákazke' },
  { druh: 'obsah', nazov: 'Keď je v zákazke niečo z iného konfigurátora' },
]

const KTORE: { druh: KtorePolozky; nazov: string }[] = [
  { druh: 'vsetky', nazov: 'akákoľvek položka' },
  { druh: 'predmet', nazov: 'názov obsahuje slovo začínajúce …' },
  { druh: 'sekcia', nazov: 'sekcia začínajúca …' },
]

/**
 * Dlaždica → Základ → **„Kedy sa hodí k zákazke“** (kolo k17 U11, docs/KONFIGURATOR-REZIA.md §2.6 bod 1): iba keď ju
 * rozpočtár pridá (pole preč) / ku každej zákazke / keď je v zákazke niečo z iného konfigurátora – riadky „konfigurátor
 * · ktoré položky (všetky, slovo v názve, sekcia) · okrem · vo vete“. Štart „Podľa zákazky“, pás doplnenia a agent
 * podľa toho dlaždicu ponúknu; riadky od toho nezávisia. Tichá veta povie, kedy sa hodí.
 */
export function VazbaNaZakazkuEditor({ dl, zmen, def }: { dl: Dlazdica; zmen: (dl: Dlazdica) => void; def: DefiniciaKonfiguratora }) {
  const druh = druhVazby(dl.kZakazke)
  const moduly = MODULY.filter((m) => m.kod !== def.modulKod)
  const obsah = dl.kZakazke && 'obsah' in dl.kZakazke ? dl.kZakazke.obsah : []
  const zmenObsah = (i: number, o: ObsahModulu) => zmen(nastavObsahy(dl, obsah.map((x, j) => (j === i ? o : x))))
  const dalsi = moduly.find((m) => !obsah.some((o) => o.modul === m.kod)) ?? moduly[0]
  return (
    <Blok nadpis="Kedy sa hodí k zákazke" popis="Štart „Podľa zákazky“, pás doplnenia a agent ju podľa toho ponúknu – napríklad dohľad pri osádzaní okien, keď zákazka má okná." rz="vazba-na-zakazku">
      <div className="grid gap-3">
        <VyberPola popis="Hodí sa" value={druh} onChange={(e) => zmen(nastavDruhVazby(dl, e.currentTarget.value as DruhVazby, dalsi?.kod ?? ''))} data-rz="druh-vazby">
          {DRUHY.map((x) => (
            <option key={x.druh} value={x.druh}>
              {x.nazov}
            </option>
          ))}
        </VyberPola>
        {druh === 'obsah' && (
          <ol className="grid gap-2" aria-label="Čo v zákazke stačí">
            {obsah.map((o, i) => {
              const ktore = ktorePolozky(o)
              return (
                <li key={`${o.modul}:${i}`} className={RIADOK_PANELA} data-rz="obsah-vazby">
                  <div className="flex items-end gap-1">
                    <VyberPola
                      popis={i === 0 ? 'Konfigurátor' : `${i + 1}. konfigurátor (alebo)`}
                      value={o.modul}
                      onChange={(e) => zmenObsah(i, { ...novyObsah(e.currentTarget.value), ...(o.predmet ? { predmet: o.predmet } : {}), ...(o.sekcia ? { sekcia: o.sekcia } : {}), ...(o.okrem ? { okrem: o.okrem } : {}) })}
                      className="min-w-0 flex-1"
                    >
                      {!moduly.some((m) => m.kod === o.modul) && <option value={o.modul}>konfigurátor, ktorý už nie je</option>}
                      {moduly.map((m) => (
                        <option key={m.kod} value={m.kod}>
                          {m.nazov}
                        </option>
                      ))}
                    </VyberPola>
                    <TlacidlaRiadku
                      nazov={`podmienku ${i + 1}`}
                      prvy={i === 0}
                      posledny={i === obsah.length - 1}
                      onPosun={(smer) => {
                        const x = posunVZozname(obsah, i, smer)
                        if (x) zmen(nastavObsahy(dl, x))
                      }}
                      onOdober={() => zmen(nastavObsahy(dl, obsah.filter((_, j) => j !== i)))}
                    />
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <VyberPola popis="Ktoré položky" value={ktore} onChange={(e) => zmenObsah(i, nastavKtorePolozky(o, e.currentTarget.value as KtorePolozky))} data-rz="ktore-polozky">
                      {KTORE.map((x) => (
                        <option key={x.druh} value={x.druh}>
                          {x.nazov}
                        </option>
                      ))}
                    </VyberPola>
                    <Pole popis="Vo vete" value={o.co} maxLength={60} onChange={(e) => zmenObsah(i, { ...o, co: e.currentTarget.value })} napoveda="„Hodí sa, keď je v zákazke: okná.“" />
                    {ktore !== 'vsetky' && (
                      <div className="sm:col-span-2">
                        <PoleFraz
                          popis={ktore === 'predmet' ? 'Začiatky slov v názve položky' : 'Začiatky slov v názve sekcie'}
                          hodnota={(ktore === 'predmet' ? o.predmet : o.sekcia) ?? []}
                          onZmen={(f) => zmenObsah(i, f.length > 0 ? { ...o, [ktore]: f } : nastavKtorePolozky(o, 'vsetky'))}
                          max={40}
                          placeholder="napr. dlazb, obklad"
                          napoveda="Stačí začiatok slova bez diakritiky – „dlazb“ nájde Dlažba aj dlažby. Oddeľte čiarkou."
                          rz="slova-vazby"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <PoleFraz
                        popis="Okrem položiek so slovom (nepovinné)"
                        hodnota={o.okrem ?? []}
                        onZmen={(f) => zmenObsah(i, nastavOkremObsahu(o, f))}
                        max={40}
                        placeholder="napr. demont"
                        napoveda="Napríklad demontáž obkladu sa nepočíta."
                        rz="okrem-vazby"
                      />
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
        {druh === 'obsah' && obsah.length < 10 && dalsi && (
          <Button variant="pridat" size="sm" onClick={() => zmen(nastavObsahy(dl, [...obsah, novyObsah(dalsi.kod)]))} data-rz="pridat-obsah-vazby">
            + Ďalší konfigurátor
          </Button>
        )}
        <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="veta-vazby">
          {textVazby(dl.kZakazke)}
        </p>
      </div>
    </Blok>
  )
}
