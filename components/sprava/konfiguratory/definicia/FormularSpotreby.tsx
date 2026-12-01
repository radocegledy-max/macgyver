'use client'

import { useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { Segmented } from '@/components/ui/Segmented'
import { mjL } from '@/lib/kalkulacia/format'
import type { Dlazdica, NasobokSpotreby, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import {
  JEDNOTKY_POTREBY,
  kodZakladu,
  nastavHodnotuNasobku,
  noveOdporucanie,
  novyNasobok,
  odoberNasobok,
  odoberOdporucanie,
  parametrePrace,
  pridajNasobok,
  pridajOdporucanie,
  zmenOdporucanie,
  variantySkupiny,
  zakladyPrePracu,
  zmenBalenie,
  zmenJednotku,
  zmenNasobok,
  zmenPravidlo,
  zmenVariant,
  zmenVyberMiestnosti,
  zmenZaklad,
  type RiadokSpotreby,
} from '@/lib/sprava/definicia/formular'
import { nahladSpotreby } from '@/lib/sprava/definicia/nahlad'
import { jednotkaZakladu, textSpotrebyNaJednotku, ZAKLADY_SPOTREBY } from '@/lib/sprava/definicia/texty'
import { nahradParameter, nastavSpotrebuVolby } from '@/lib/sprava/definicia/upravy'
import { useEditor } from './kontext'
import { PodmienkaPraceEditor } from './PodmienkaPrace'
import { PoleCisla, PoleZnaciek, RadaZnaciek, RIADOK_PANELA, TlacidlaRiadku, Zaskrtni } from './prvky'
import { zname } from './ZakladDlazdice'

export type FormularSpotrebyProps = {
  /** materiál k práci (skupina) – varianty, rezerva, MJ práce */
  dl: Dlazdica
  /** riadok so spotrebou z práce */
  s: RiadokSpotreby
  /** práca zdroja (MJ, voľby násobkov, náhľad); null = práca už nie je */
  praca: Dlazdica | null
  zmen: (s: RiadokSpotreby) => void
  /** zmena celej skupiny (spotreba a balenie pri variantoch) */
  zmenDlazdicu: (dl: Dlazdica) => void
}

/**
 * Formulár spotreby riadku materiálu (docs/KONFIGURATOR-MATERIAL.md §7 bod 2) – ľudskou rečou, bez JSON: na čom sa
 * meria (množstvo, dĺžka alebo miestnosti práce), spotreba na jednotku alebo „vystačí na“, podľa variantu (s tabuľkou
 * spotreby a balenia pri variantoch), násobky (pevné číslo, podľa voľby práce), navyše na prácu, celé kusy za prácu,
 * rezerva a balenie s MJ riadku. Pod tým náhľad vety výpočtu na vzorovom množstve – čísla dáva jadro.
 */
export function FormularSpotreby({ dl, s, praca, zmen, zmenDlazdicu }: FormularSpotrebyProps) {
  const id = useId()
  const { data, definicia } = useEditor()
  const p = s.mnozstvo
  const mjPrace = praca?.mj ?? dl.mj
  const jz = jednotkaZakladu(p.zaklad, mjPrace)
  const z = p.zaklad
  const varianty = variantySkupiny(dl)
  const variant = varianty.find((v) => v.id === p.variant) ?? null
  const parametre = parametrePrace(praca)
  const rezerva = dl.parametre.find((x) => x.typ === 'rezerva')
  const predvolenaRezerva = rezerva && 'volby' in rezerva ? rezerva.volby.find((v) => v.id === rezerva.predvolena)?.nazov : undefined
  const ciselnik = new Set(data.jednotky.map((j) => j.znacka))
  const navrhy = zname(definicia, data.sablonaMiestnosti)
  const nahlad = useMemo(() => nahladSpotreby(dl, s, praca, data.vypocet), [dl, s, praca, data.vypocet])
  const zaklady = zakladyPrePracu(praca, z)

  return (
    <div className="grid gap-4" data-rz="formular-spotreby">
      <div className="grid gap-3 sm:grid-cols-2">
        <VyberPola popis="Počíta sa z" value={kodZakladu(z)} onChange={(e) => zmen(zmenZaklad(s, e.currentTarget.value))} napoveda={ZAKLADY_SPOTREBY.find((x) => x.kod === kodZakladu(z))?.popis} data-rz="zaklad-spotreby">
          {zaklady.map((x) => (
            <option key={x.kod} value={x.kod}>
              {x.nazov}
            </option>
          ))}
        </VyberPola>
        {z.druh === 'miestnosti' && (
          <VyberPola
            popis="Ktoré miestnosti"
            value={z.vyber?.druh ?? 'vsetky'}
            onChange={(e) => zmen(zmenVyberMiestnosti(s, e.currentTarget.value as 'vsetky' | 'soZnackou' | 'bezZnaciek', z.vyber?.znacky ?? []))}
            napoveda="Napríklad iba mokré miestnosti (hydroizolácia pod obklad)."
          >
            <option value="vsetky">Všetky miestnosti práce</option>
            <option value="soZnackou">Iba miestnosti so značkou</option>
            <option value="bezZnaciek">Iba miestnosti bez značky</option>
          </VyberPola>
        )}
      </div>
      {z.druh === 'miestnosti' && z.vyber && (
        <PoleZnaciek
          popis={z.vyber.druh === 'soZnackou' ? 'Aspoň jedna z týchto značiek' : 'Bez týchto značiek'}
          znacky={z.vyber.znacky}
          navrhy={navrhy}
          onZmen={(znacky) => zmen(zmenVyberMiestnosti(s, z.vyber!.druh, znacky.length ? znacky : z.vyber!.znacky))}
          napoveda={<RadaZnaciek navrhy={navrhy} priklady={['mokra']} />}
        />
      )}

      <div className="grid gap-2">
        <p id={`${id}-sposob`} className={TRIEDA_STITKU}>
          Ako sa zadá spotreba
        </p>
        <Segmented
          label="Ako sa zadá spotreba"
          value={p.delit ? 'vystaci' : 'na'}
          onChange={(x) => zmen(zmenPravidlo(s, { delit: x === 'vystaci' }))}
          options={[
            { value: 'na', label: `Spotreba na 1 ${jz}` },
            { value: 'vystaci', label: 'Jednotka vystačí na' },
          ]}
          className="max-w-md"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {p.delit ? (
            <>
              <PoleJednotky id={`${id}-jednotky`} hodnota={p.jednotka} onZmen={(j) => zmen(zmenJednotku(s, j))} />
              <PoleCisla
                popis={`1 ${mjL(p.jednotka)} vystačí na`}
                kladne
                hodnota={p.spotreba}
                onZmen={(x) => x !== null && zmen(zmenPravidlo(s, { spotreba: x }))}
                jednotka={jz}
                napoveda="Napríklad 1 l farby na 10 m², stojka každých 0,6 m."
                rz="spotreba"
              />
            </>
          ) : (
            <>
              <PoleCisla
                popis={`Spotreba na 1 ${jz}`}
                kladne
                hodnota={p.spotreba}
                onZmen={(x) => x !== null && zmen(zmenPravidlo(s, { spotreba: x }))}
                jednotka={mjL(p.jednotka)}
                napoveda="Napríklad 5,5 kg lepidla na 1 m² obkladu."
                rz="spotreba"
              />
              <PoleJednotky id={`${id}-jednotky`} hodnota={p.jednotka} onZmen={(j) => zmen(zmenJednotku(s, j))} />
            </>
          )}
        </div>
      </div>

      {varianty.length > 0 && (
        <div className="grid gap-2">
          <VyberPola
            popis="Spotreba podľa variantu"
            value={p.variant ?? ''}
            onChange={(e) => zmen(zmenVariant(s, e.currentTarget.value || null))}
            napoveda="S variantom môže mať každý výrobok vlastnú spotrebu a balenie (flexibilné lepidlo 5,5 kg, štandardné 4 kg)."
            className="sm:max-w-sm"
            data-rz="variant-spotreby"
          >
            <option value="">Rovnaká pre všetky varianty</option>
            {varianty.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nazov}
              </option>
            ))}
          </VyberPola>
          {variant && (
            <fieldset className="min-w-0 rounded-xl bg-card-2 p-3" data-rz="spotreba-variantov">
              <legend className="sr-only">Spotreba a balenie pri variantoch {variant.nazov}</legend>
              <p className="text-sm font-bold text-ink">Pri variantoch</p>
              <p className="text-[13px] font-medium text-ink-2">
                Prázdne pole = ako riadok ({textSpotrebyNaJednotku(p, mjPrace)}
                {p.balenie !== null ? `, balenie ${p.balenie.replace('.', ',')} ${mjL(p.jednotka)}` : ''}).
              </p>
              <ul className="mt-2 grid gap-2">
                {variant.volby.map((v) => (
                  <li key={v.id} className="grid grid-cols-2 items-start gap-x-2 gap-y-1" data-variant={v.nazov}>
                    <span className="col-span-2 text-sm font-bold text-ink [overflow-wrap:anywhere]">{v.nazov}</span>
                    <PoleCisla
                      popis={
                        <>
                          {p.delit ? 'Vystačí na' : 'Spotreba'}
                          <span className="sr-only"> – {v.nazov}</span>
                        </>
                      }
                      hodnota={v.spotreba ?? null}
                      prazdne
                      placeholder={p.spotreba.replace('.', ',')}
                      onZmen={(x) => zmenDlazdicu(nahradParameter(dl, nastavSpotrebuVolby(variant, v.id, { spotreba: x })))}
                      jednotka={p.delit ? jz : mjL(p.jednotka)}
                      rz="spotreba-variantu"
                    />
                    {p.balenie !== null ? (
                      <PoleCisla
                        popis={
                          <>
                            Balenie<span className="sr-only"> – {v.nazov}</span>
                          </>
                        }
                        hodnota={v.balenie ?? null}
                        prazdne
                        placeholder={p.balenie.replace('.', ',')}
                        onZmen={(x) => zmenDlazdicu(nahradParameter(dl, nastavSpotrebuVolby(variant, v.id, { balenie: x })))}
                        jednotka={mjL(p.jednotka)}
                        rz="balenie-variantu"
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] font-medium text-ink-2">Položku cenníka každého variantu vyberte vyššie v Cene (podľa variantu).</p>
            </fieldset>
          )}
          {variant && <Odporucania s={s} variant={variant} praca={praca} zmen={zmen} />}
        </div>
      )}

      <fieldset className="min-w-0" data-rz="nasobky">
        <legend className={TRIEDA_STITKU}>Násobky</legend>
        <p className="mt-0.5 text-[13px] font-medium text-ink-2">Napríklad 2 strany pri sadrokartóne, 2 vrstvy farby alebo hrúbka nivelizácie podľa voľby práce.</p>
        {p.nasobky.length > 0 && (
          <ol className="mt-2 grid gap-2" aria-label="Násobky">
            {p.nasobky.map((n, i) => (
              <li key={i} className={RIADOK_PANELA} data-rz="nasobok">
                <div className="flex items-end gap-1">
                  <VyberPola
                    popis={`${i + 1}. násobok`}
                    value={n.druh}
                    onChange={(e) => {
                      const novy = novyNasobok(e.currentTarget.value as NasobokSpotreby['druh'], praca)
                      if (novy) zmen(zmenNasobok(s, i, novy))
                    }}
                    className="min-w-0 flex-1"
                  >
                    <option value="cislo">Pevné číslo</option>
                    {(parametre.length > 0 || n.druh === 'volbaPrace') && <option value="volbaPrace">Podľa voľby práce</option>}
                  </VyberPola>
                  <TlacidlaRiadku nazov={`${i + 1}. násobok`} prvy posledny onOdober={() => zmen(odoberNasobok(s, i))} />
                </div>
                {n.druh === 'cislo' ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <PoleCisla popis="Číslo" hodnota={n.hodnota} onZmen={(x) => x !== null && zmen(zmenNasobok(s, i, { ...n, hodnota: x }))} />
                    <Pole popis="Čo to je" value={n.popis} maxLength={60} placeholder="strany, vrstvy" onChange={(e) => zmen(zmenNasobok(s, i, { ...n, popis: e.currentTarget.value }))} napoveda="Ukáže sa vo výpočte: „× 2 strany“." />
                  </div>
                ) : n.druh === 'volbaPrace' ? (
                  <NasobokVolby n={n} praca={praca} zmen={(x) => zmen(zmenNasobok(s, i, x))} />
                ) : null}
              </li>
            ))}
          </ol>
        )}
        {p.nasobky.length < 5 && (
          <Button variant="pridat" size="sm" className="mt-2" onClick={() => zmen(pridajNasobok(s, novyNasobok('cislo', praca)!))} data-rz="pridat-nasobok">
            + Násobok
          </Button>
        )}
      </fieldset>

      <div className="grid gap-1">
        <PoleCisla
          popis="Navyše na každú prácu"
          hodnota={p.navyse}
          prazdne
          onZmen={(x) => zmen(zmenPravidlo(s, { navyse: x }))}
          jednotka={mjL(p.jednotka)}
          placeholder="nič"
          napoveda="Napríklad + 1 stojka na koniec každej priečky. Prázdne = nič navyše."
          className="sm:max-w-xs"
        />
        <Zaskrtni
          popis="Celé kusy za každú prácu zvlášť"
          napoveda="Zaokrúhli sa nahor pri každej práci (stojky každej priečky), nie až zo súčtu."
          checked={p.zaVyskyt}
          onZmen={(zaVyskyt) => zmen(zmenPravidlo(s, { zaVyskyt }))}
        />
        <Zaskrtni
          popis="Počíta sa s rezervou"
          napoveda={rezerva ? `Pripočíta rezervu materiálu (predvolene ${predvolenaRezerva ?? '0 %'}; v zákazke ju rozpočtár zmení).` : 'Materiál k práci zatiaľ nemá rezervu – pridajte ju v záložke Varianty a rezerva.'}
          checked={p.rezerva}
          onZmen={(x) => zmen(zmenPravidlo(s, { rezerva: x }))}
        />
      </div>

      <fieldset className="min-w-0" data-rz="balenie">
        <legend className={TRIEDA_STITKU}>Balenie</legend>
        <Zaskrtni
          popis="Predáva sa v baleniach"
          napoveda="Počet sa zaokrúhli nahor na celé balenia – napríklad vrece 25 kg, kanister 5 l."
          checked={p.balenie !== null}
          onZmen={(x) => zmen(zmenBalenie(s, x ? '1' : null))}
        />
        {p.balenie !== null ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <PoleCisla popis="Veľkosť balenia" kladne hodnota={p.balenie} onZmen={(x) => x !== null && zmen(zmenBalenie(s, x, s.mj ?? undefined))} jednotka={mjL(p.jednotka)} rz="velkost-balenia" />
            <VyberPola popis="Jednotka riadku" value={s.mj ?? ''} onChange={(e) => zmen(zmenBalenie(s, p.balenie, e.currentTarget.value))} napoveda="V rozpočte: „10 vriec × 13,90 €“." data-rz="mj-riadku">
              {s.mj !== null && !ciselnik.has(s.mj) && <option value={s.mj}>{s.mj} (nie je v číselníku)</option>}
              {data.jednotky
                .filter((j) => j.aktivna || j.znacka === s.mj)
                .map((j) => (
                  <option key={j.znacka} value={j.znacka}>
                    {mjL(j.znacka)}
                  </option>
                ))}
            </VyberPola>
          </div>
        ) : (
          <p className="text-[13px] font-medium text-ink-2">
            Riadok bude v {mjL(p.jednotka)} na 2 desatinné miesta.
            {!ciselnik.has(p.jednotka) && (
              <strong className="mt-1 block font-semibold text-warn-ink" data-rz="jednotka-mimo-ciselnika">
                Jednotka „{p.jednotka}“ nie je v Správe › Jednotky a miestnosti – riadok bez balenia ju potrebuje. Pridajte ju tam alebo zapnite balenie.
              </strong>
            )}
          </p>
        )}
      </fieldset>

      <section className="rounded-xl bg-card-2 px-3 py-2.5" aria-label="Náhľad výpočtu" data-rz="nahlad-vety">
        <p className="text-[13px] font-bold text-ink">Náhľad výpočtu</p>
        <ul className="mt-1 grid gap-1">
          {nahlad.map((r, i) => (
            <li key={i} className="text-sm font-medium text-ink-2 num [overflow-wrap:anywhere]" data-rz="veta-vypoctu">
              {r.variant && <span className="font-bold text-ink">{r.variant}: </span>}
              {r.casti.map((c, j) =>
                c.tucne ? (
                  <strong key={j} className="font-bold text-ink">
                    {c.text}
                  </strong>
                ) : (
                  <span key={j}>{c.text}</span>
                ),
              )}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[13px] font-medium text-ink-2">
          {praca ? `V zákazke sa to isté ráta z množstva práce „${praca.nazov}“, ktoré tam je.` : 'Práca, z ktorej sa riadok ráta, už nie je – vyberte ju v Základe.'}
        </p>
      </section>
    </div>
  )
}

/**
 * Odporúčania variantu („odporúčané pre veľký formát“): voľba, kedy (podmienka nad prácou) a text pri čipe. Pri
 * pridaní materiálu do zákazky sa zvolí prvý odporúčaný variant, potom sa variant sám nemení – iba text.
 */
function Odporucania({ s, variant, praca, zmen }: { s: RiadokSpotreby; variant: ParameterCeny; praca: Dlazdica | null; zmen: (s: RiadokSpotreby) => void }) {
  const nove = noveOdporucanie(s, variant, praca)
  return (
    <fieldset className="min-w-0" data-rz="odporucania-variantu">
      <legend className={TRIEDA_STITKU}>Odporúčané varianty ({s.mnozstvo.odporucane.length})</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">
        Napríklad flexibilné lepidlo pri veľkom formáte – v zákazke sa pri pridaní materiálu zvolí, potom je to už iba text pri variante.
      </p>
      {s.mnozstvo.odporucane.length > 0 && (
        <ol className="mt-2 grid gap-2" aria-label="Odporúčané varianty">
          {s.mnozstvo.odporucane.map((o, i) => (
            <li key={i} className={RIADOK_PANELA} data-rz="odporucanie-variantu">
              <div className="flex items-end gap-1">
                <VyberPola popis={`${i + 1}. odporúčaný variant`} value={o.volba} onChange={(e) => zmen(zmenOdporucanie(s, i, { ...o, volba: e.currentTarget.value }))} className="min-w-0 flex-1">
                  {!variant.volby.some((v) => v.id === o.volba) && <option value={o.volba}>variant, ktorý už nie je</option>}
                  {variant.volby.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nazov}
                    </option>
                  ))}
                </VyberPola>
                <TlacidlaRiadku nazov={`${i + 1}. odporúčanie`} prvy posledny onOdober={() => zmen(odoberOdporucanie(s, i))} />
              </div>
              <Pole popis="Text pri variante" value={o.text} maxLength={120} onChange={(e) => zmen(zmenOdporucanie(s, i, { ...o, text: e.currentTarget.value }))} napoveda="Napríklad „odporúčané pre veľký formát“." className="mt-2" />
              <div className="mt-2">
                <PodmienkaPraceEditor popis="Keď" hodnota={o.ak} onZmen={(ak) => ak && zmen(zmenOdporucanie(s, i, { ...o, ak }))} praca={praca} povinna rz="ked-odporucane" />
              </div>
            </li>
          ))}
        </ol>
      )}
      {nove && s.mnozstvo.odporucane.length < 10 && (
        <Button variant="pridat" size="sm" className="mt-2" onClick={() => zmen(pridajOdporucanie(s, nove))} data-rz="pridat-odporucanie">
          + Odporúčanie
        </Button>
      )}
    </fieldset>
  )
}

/** Jednotka potreby (kg, l, m …) – text s návrhmi (bežné jednotky a číselník); prázdny text sa neuloží. */
function PoleJednotky({ id, hodnota, onZmen }: { id: string; hodnota: string; onZmen: (j: string) => void }) {
  const { data } = useEditor()
  const [text, setText] = useState(hodnota)
  const [posledna, setPosledna] = useState(hodnota)
  // nová hodnota zvonka (Vrátiť, iný riadok) prepíše text
  if (posledna !== hodnota) {
    setPosledna(hodnota)
    if (text.trim() !== hodnota) setText(hodnota)
  }
  const navrhy = [...new Set([...JEDNOTKY_POTREBY, ...data.jednotky.filter((j) => j.aktivna).map((j) => j.znacka)])]
  return (
    <>
      <Pole
        popis="Jednotka spotreby"
        value={text}
        maxLength={20}
        list={id}
        onChange={(e) => {
          const t = e.currentTarget.value
          setText(t)
          if (t.trim()) {
            setPosledna(t.trim())
            onZmen(t.trim())
          }
        }}
        chyba={text.trim() ? undefined : 'Doplňte jednotku, napríklad kg.'}
        napoveda="kg, l, m, m², ks …"
        data-rz="jednotka-spotreby"
      />
      <datalist id={id}>
        {navrhy.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  )
}

/** Násobok podľa voľby práce: parameter práce, jednotka čísla, číslo pri každej voľbe a pri inej voľbe. */
function NasobokVolby({ n, praca, zmen }: { n: Extract<NasobokSpotreby, { druh: 'volbaPrace' }>; praca: Dlazdica | null; zmen: (n: NasobokSpotreby) => void }) {
  const parametre = parametrePrace(praca)
  const par = parametre.find((x) => x.id === n.parameter)
  return (
    <div className="mt-2 grid gap-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <VyberPola popis="Voľba práce" value={n.parameter} onChange={(e) => zmen({ ...n, parameter: e.currentTarget.value, hodnoty: {}, inak: null })}>
          {!par && <option value={n.parameter}>voľba, ktorá už nie je</option>}
          {parametre.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nazov}
            </option>
          ))}
        </VyberPola>
        <Pole popis="Jednotka čísla" value={n.jednotka} maxLength={20} placeholder="mm, cm" onChange={(e) => zmen({ ...n, jednotka: e.currentTarget.value })} napoveda="Ukáže sa vo výpočte: „× 3 mm“." />
      </div>
      {par && (
        <div className="grid gap-2 sm:grid-cols-3" data-rz="hodnoty-nasobku">
          {par.volby.map((v) => (
            <PoleCisla key={v.id} popis={v.nazov} hodnota={n.hodnoty[v.id] ?? null} prazdne placeholder="bez čísla" onZmen={(x) => zmen(nastavHodnotuNasobku(n, v.id, x))} jednotka={n.jednotka || undefined} />
          ))}
        </div>
      )}
      <PoleCisla
        popis="Pri inej voľbe"
        hodnota={n.inak}
        prazdne
        placeholder="nepočíta sa"
        onZmen={(x) => zmen({ ...n, inak: x })}
        jednotka={n.jednotka || undefined}
        napoveda="Napríklad vlastná hrúbka zo zákazky. Prázdne = materiál sa pri nej nepočíta a výpočet to povie."
        className="sm:max-w-xs"
      />
    </div>
  )
}
