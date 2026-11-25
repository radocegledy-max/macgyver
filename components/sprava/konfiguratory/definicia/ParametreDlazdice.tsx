'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { cx } from '@/components/ui/cx'
import { pasmoPravidla } from '@/lib/kalkulacia/konfigurator'
import type { Dlazdica, Parameter, ParameterSVolbami, PravidloRozsahu, VlastnaVolbaDef, VolbaCeny, VolbaPriplatku, VolbaVysky } from '@/lib/kalkulacia/konfigurator/typy'
import { textParametra, TYPY_PARAMETROV } from '@/lib/sprava/definicia/texty'
import { nahradParameter, novaVolba, novyParameter, posunVZozname, pridajVolbu, zmenTypParametra, type TypParametra } from '@/lib/sprava/definicia/upravy'
import { PravidloEditor } from './CenaEditor'
import { useEditor } from './kontext'
import { PodmienkaVyskytuEditor } from './Podmienka'
import { Blok, PoleCisla, PoleZnaciek, RozbalovaciRiadok, TlacidlaRiadku, Zaskrtni } from './prvky'
import { textCenyPolozky, VyberPolozky } from './VyberPolozky'
import { nazovPolozkyVolby } from '@/lib/sprava/definicia/sablona'
import { zname } from './ZakladDlazdice'

type Volba = ParameterSVolbami['volby'][number]

const DRUHY_VLASTNEJ: Record<'cena' | 'priplatok' | 'vyska', { druh: VlastnaVolbaDef['druh']; text: string }[]> = {
  cena: [
    { druh: 'nazovCena', text: 'Názov a cena' },
    { druh: 'rozmer', text: 'Rozmer (a × b cm)' },
  ],
  priplatok: [{ druh: 'percento', text: 'Percento' }],
  vyska: [{ druh: 'vyska', text: 'Výška v m' }],
}

export type ParametreDlazdiceProps = {
  dl: Dlazdica
  zmen: (dl: Dlazdica) => void
  /** sekcia novej položky cenníka */
  sekcia: string
}

/** Panel dlaždice → Parametre: zoznam s poradím, typ (8 druhov), podmienka zobrazenia, voľby ↔ cenník, „+ vlastná“, pásma. */
export function ParametreDlazdice({ dl, zmen, sekcia }: ParametreDlazdiceProps) {
  const [otvoreny, setOtvoreny] = useState<string | null>(dl.parametre[0]?.id ?? null)
  const [typ, setTyp] = useState<TypParametra>('cena')
  const [nazov, setNazov] = useState('')
  const [oznam, setOznam] = useState<{ text: string; vratit: () => void } | null>(null)

  const pridaj = () => {
    const p = novyParameter(dl, typ, nazov.trim() || TYPY_PARAMETROV.find((t) => t.typ === typ)?.nazov || 'Parameter')
    zmen({ ...dl, parametre: [...dl.parametre, p] })
    setOtvoreny(p.id)
    setNazov('')
  }

  return (
    <div data-rz="parametre-dlazdice">
      <Blok nadpis={`Parametre (${dl.parametre.length})`} popis="Voľby, ktoré rozpočtár pri dlaždici vyberá – formát, kladenie, výška. Poradie je poradie v zákazke.">
        {dl.parametre.length === 0 && <p className="text-sm font-medium text-ink-2">Dlaždica nemá parametre – v zákazke sa iba zapne a vyberú miestnosti alebo množstvo.</p>}
        <ol className="grid gap-2" aria-label="Parametre">
          {dl.parametre.map((p, i) => (
            <li key={p.id} data-parameter={p.nazov}>
              <RozbalovaciRiadok
                nazov={p.nazov}
                popis={textParametra(p)}
                otvoreny={otvoreny === p.id}
                onPrepni={(o) => setOtvoreny(o ? p.id : null)}
                cinnosti={
                  <TlacidlaRiadku
                    nazov={`parameter ${p.nazov}`}
                    prvy={i === 0}
                    posledny={i === dl.parametre.length - 1}
                    onPosun={(smer) => {
                      const parametre = posunVZozname(dl.parametre, i, smer)
                      if (parametre) zmen({ ...dl, parametre })
                    }}
                    onOdober={() => {
                      const predtym = dl
                      zmen({ ...dl, parametre: dl.parametre.filter((x) => x.id !== p.id) })
                      setOznam({ text: `Parameter „${p.nazov}“ je odstránený – uloží sa s dlaždicou.`, vratit: () => zmen(predtym) })
                    }}
                  />
                }
              >
                <ParameterEditor p={p} dl={dl} sekcia={sekcia} zmen={(np) => zmen(nahradParameter(dl, np))} onOdstranenaVolba={(text, vratit) => setOznam({ text, vratit })} />
              </RozbalovaciRiadok>
            </li>
          ))}
        </ol>
        <RiadokStavu
          hlasenie={
            oznam
              ? {
                  druh: 'ok',
                  text: oznam.text,
                  akcia: {
                    text: 'Vrátiť',
                    onClick: () => {
                      oznam.vratit()
                      setOznam(null)
                    },
                  },
                }
              : null
          }
        />
        <div className="mt-3 grid gap-2 rounded-xl border border-dashed border-ramik-2 p-3" data-rz="novy-parameter">
          <p className="text-sm font-bold text-ink">Nový parameter</p>
          <div className="flex flex-wrap items-end gap-2">
            <VyberPola popis="Druh" value={typ} onChange={(e) => setTyp(e.currentTarget.value as TypParametra)} className="min-w-0 flex-1 basis-40">
              {TYPY_PARAMETROV.map((t) => (
                <option key={t.typ} value={t.typ}>
                  {t.nazov}
                </option>
              ))}
            </VyberPola>
            <Pole popis="Názov" value={nazov} onChange={(e) => setNazov(e.currentTarget.value)} placeholder="napr. Formát" className="min-w-0 flex-1 basis-40" />
            <Button variant="pridat" size="md" onClick={pridaj}>
              + Pridať parameter
            </Button>
          </div>
          <p className="text-[13px] font-medium text-ink-2">{TYPY_PARAMETROV.find((t) => t.typ === typ)?.popis}</p>
        </div>
      </Blok>

      {dl.opakovanie && dl.parametre.some((p) => 'volby' in p) && (
        <Blok nadpis="Ďalší výskyt" popis={`Čím začne „+ Pridať ${dl.opakovanie.pridatText}“ – napríklad pri maľbe farebná stena.`} rz="dalsi-vyskyt">
          <div className="grid gap-2">
            {dl.parametre
              .filter((p): p is ParameterSVolbami => 'volby' in p)
              .map((p) => (
                <VyberPola
                  key={p.id}
                  popis={p.nazov}
                  value={typeof dl.novyVyskyt[p.id] === 'string' ? (dl.novyVyskyt[p.id] as string) : ''}
                  onChange={(e) => {
                    const novyVyskyt = { ...dl.novyVyskyt }
                    if (e.currentTarget.value) novyVyskyt[p.id] = e.currentTarget.value
                    else delete novyVyskyt[p.id]
                    zmen({ ...dl, novyVyskyt })
                  }}
                >
                  <option value="">ako prvý výskyt</option>
                  {p.volby.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nazov}
                    </option>
                  ))}
                </VyberPola>
              ))}
          </div>
        </Blok>
      )}
    </div>
  )
}

function ParameterEditor({ p, dl, sekcia, zmen, onOdstranenaVolba }: { p: Parameter; dl: Dlazdica; sekcia: string; zmen: (p: Parameter) => void; onOdstranenaVolba: (text: string, vratit: () => void) => void }) {
  return (
    <div className="grid gap-3 pr-1" data-rz="parameter-editor">
      <div className="grid gap-3 sm:grid-cols-2">
        <Pole popis="Názov parametra" value={p.nazov} maxLength={120} onChange={(e) => zmen({ ...p, nazov: e.currentTarget.value })} />
        <VyberPola popis="Druh" value={p.typ} onChange={(e) => zmen(zmenTypParametra(p, e.currentTarget.value as TypParametra, dl))} napoveda={TYPY_PARAMETROV.find((t) => t.typ === p.typ)?.popis}>
          {TYPY_PARAMETROV.map((t) => (
            <option key={t.typ} value={t.typ}>
              {t.nazov}
            </option>
          ))}
        </VyberPola>
      </div>
      <PodmienkaVyskytuEditor popis="Zobraziť" vzdy="Vždy" hodnota={p.podmienka} onZmen={(podmienka) => zmen({ ...p, podmienka })} dlazdica={dl} bezParametra={p.id} />
      {'volby' in p && <VolbyParametra p={p} dl={dl} sekcia={sekcia} zmen={zmen} onOdstranena={onOdstranenaVolba} />}
      {p.typ === 'prepinac' && <Pole popis="Text v popise výskytu" value={p.kratko} maxLength={60} onChange={(e) => zmen({ ...p, kratko: e.currentTarget.value })} napoveda="Napríklad „aj stropy“." />}
      {p.typ === 'cislo' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <PoleCisla popis="Predvolená hodnota" hodnota={p.predvolene} onZmen={(x) => x !== null && zmen({ ...p, predvolene: x })} />
          <Pole popis="Jednotka" value={p.jednotka} maxLength={20} onChange={(e) => zmen({ ...p, jednotka: e.currentTarget.value })} />
          <Pole popis="Popis pri poli" value={p.popis} maxLength={200} onChange={(e) => zmen({ ...p, popis: e.currentTarget.value })} />
        </div>
      )}
      {p.typ === 'text' && <Pole popis="Vzor v prázdnom poli" value={p.placeholder} maxLength={200} onChange={(e) => zmen({ ...p, placeholder: e.currentTarget.value })} />}
      {p.typ === 'farba' && (
        <label className={cx('grid gap-1.5', TRIEDA_STITKU)}>
          Predvolená farba
          <input type="color" value={p.predvolena} onChange={(e) => zmen({ ...p, predvolena: e.currentTarget.value.toUpperCase() })} className={cx(TRIEDA_POLA, 'w-24 p-1')} />
        </label>
      )}
    </div>
  )
}

function VolbyParametra({ p, dl, sekcia, zmen, onOdstranena }: { p: ParameterSVolbami; dl: Dlazdica; sekcia: string; zmen: (p: Parameter) => void; onOdstranena: (text: string, vratit: () => void) => void }) {
  const { data, definicia } = useEditor()
  const [nova, setNova] = useState('')
  const navrhy = zname(definicia, data.sablonaMiestnosti)
  const zmenVolbu = (i: number, v: Volba) => zmen({ ...p, volby: p.volby.map((x, j) => (j === i ? v : x)) } as Parameter)
  const pridaj = () => {
    const text = nova.trim()
    if (!text) return
    zmen(pridajVolbu(p, novaVolba(p, text) as never))
    setNova('')
  }
  return (
    <fieldset className="min-w-0" data-rz="volby-parametra">
      <legend className="text-sm font-bold text-ink">Voľby ({p.volby.length})</legend>
      <ol className="mt-1.5 grid gap-2" aria-label={`Voľby parametra ${p.nazov}`}>
        {p.volby.map((v, i) => (
          <li key={v.id} className="rounded-xl bg-card-2 p-2.5" data-volba={v.nazov}>
            <div className="flex items-end gap-1">
              <Pole popis={`${i + 1}. voľba`} value={v.nazov} maxLength={120} onChange={(e) => zmenVolbu(i, { ...v, nazov: e.currentTarget.value })} className="min-w-0 flex-1" />
              <TlacidlaRiadku
                nazov={`voľbu ${v.nazov}`}
                prvy={i === 0}
                posledny={i === p.volby.length - 1}
                onPosun={(smer) => {
                  const volby = posunVZozname(p.volby as Volba[], i, smer)
                  if (volby) zmen({ ...p, volby } as Parameter)
                }}
                onOdober={() => {
                  const predtym = p
                  zmen({ ...p, volby: (p.volby as Volba[]).filter((x) => x.id !== v.id), predvolena: p.predvolena === v.id ? null : p.predvolena } as Parameter)
                  onOdstranena(`Voľba „${v.nazov}“ je odstránená – uloží sa s dlaždicou.`, () => zmen(predtym))
                }}
              />
            </div>
            {p.typ === 'cena' && <VolbaCenyPolia v={v as VolbaCeny} pravidlo={p.pravidlo} onZmen={(x) => zmenVolbu(i, x)} nova={{ nazov: nazovPolozkyVolby(dl, definicia.texty, p.id, v.id), mj: dl.mj, sekcia }} />}
            {p.typ === 'priplatok' && (
              <PoleCisla
                popis="Príplatok"
                hodnota={(v as VolbaPriplatku).percento}
                onZmen={(x) => x !== null && zmenVolbu(i, { ...(v as VolbaPriplatku), percento: x })}
                jednotka="%"
                napoveda="Zvýši cenu hlavného riadku, napr. 15 = +15 %. 0 = bez príplatku."
                className="mt-2 max-w-48"
                rz="percento-volby"
              />
            )}
            {p.typ === 'vyska' && (
              <div className="mt-1 flex flex-wrap items-end gap-3">
                <Zaskrtni popis="Po strop" checked={(v as VolbaVysky).vyska === null} onZmen={(x) => zmenVolbu(i, { ...(v as VolbaVysky), vyska: x ? null : '2.1' })} />
                {(v as VolbaVysky).vyska !== null && <PoleCisla popis="Výška" hodnota={(v as VolbaVysky).vyska} onZmen={(x) => x !== null && zmenVolbu(i, { ...(v as VolbaVysky), vyska: x })} jednotka="m" className="max-w-40" />}
              </div>
            )}
            <Rozbalenie nazov="Texty a značky voľby" className="mt-1" triedaObsahu="grid gap-2 px-1 pb-1 pt-1">
              <div className="grid gap-2 sm:grid-cols-2">
                <Pole popis="Krátky text (popis výskytu)" value={v.kratko ?? ''} maxLength={60} placeholder={v.nazov} onChange={(e) => zmenVolbu(i, { ...v, kratko: e.currentTarget.value || null })} />
                <Pole popis="Text v názve riadku" value={v.nazovVRiadku ?? ''} maxLength={200} placeholder={v.nazov} onChange={(e) => zmenVolbu(i, { ...v, nazovVRiadku: e.currentTarget.value || null })} />
              </div>
              <Zaskrtni popis="Neutrálna voľba" napoveda="V popise výskytu sa neukáže (napr. „Rovno“, „Celá miestnosť“)." checked={v.neutralna} onZmen={(x) => zmenVolbu(i, { ...v, neutralna: x })} />
              <PoleZnaciek popis="Značky voľby" znacky={v.znacky} navrhy={navrhy} onZmen={(znacky) => zmenVolbu(i, { ...v, znacky })} napoveda="Podmienky sa na ne môžu pýtať (napr. farebna)." />
            </Rozbalenie>
          </li>
        ))}
      </ol>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Pole
          popis="Nová voľba"
          value={nova}
          maxLength={120}
          placeholder={p.typ === 'cena' ? 'napr. 90 × 90' : 'Názov voľby'}
          onChange={(e) => setNova(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              pridaj()
            }
          }}
          className="min-w-0 flex-1 basis-40"
          data-rz="nova-volba"
        />
        <Button variant="pridat" size="md" onClick={pridaj}>
          + Pridať voľbu
        </Button>
      </div>
      <div className="mt-3 grid gap-3">
        <VyberPola popis="Predvolená voľba" value={p.predvolena ?? ''} onChange={(e) => zmen({ ...p, predvolena: e.currentTarget.value || null } as Parameter)} napoveda="Vybraná pri novom výskyte.">
          <option value="">žiadna – vyberie rozpočtár</option>
          {p.volby.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nazov}
            </option>
          ))}
        </VyberPola>
        {p.typ === 'cena' && (
          <>
            <Zaskrtni popis="Pri voľbách ukázať cenu" napoveda="Napríklad „Biela 3,60 €“ pri farbe." checked={p.ukazCenu} onZmen={(ukazCenu) => zmen({ ...p, ukazCenu })} />
            <PravidloEditor pravidlo={p.pravidlo} onZmen={(pravidlo) => zmen({ ...p, pravidlo })} nova={{ nazov: dl.nazov, mj: dl.mj, sekcia }} />
          </>
        )}
        {p.typ !== 'info' && p.typ !== 'rezerva' && (
          <div>
            <Zaskrtni
              popis="Rozpočtár môže pridať vlastnú voľbu"
              napoveda="Tlačidlo „+ vlastný …“ pri voľbách; Admin ju potom vie uložiť do Správy."
              checked={p.vlastna !== null}
              onZmen={(x) => zmen({ ...p, vlastna: x ? { druh: DRUHY_VLASTNEJ[p.typ][0]!.druh, text: 'vlastný', znacky: [] } : null } as Parameter)}
            />
            {p.vlastna && (
              <div className="grid gap-2 sm:grid-cols-2">
                <VyberPola popis="Čo zadá" value={p.vlastna.druh} onChange={(e) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, druh: e.currentTarget.value as VlastnaVolbaDef['druh'] } } as Parameter)}>
                  {DRUHY_VLASTNEJ[p.typ].map((x) => (
                    <option key={x.druh} value={x.druh}>
                      {x.text}
                    </option>
                  ))}
                </VyberPola>
                <Pole popis="Text tlačidla za „+“" value={p.vlastna.text} maxLength={60} onChange={(e) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, text: e.currentTarget.value } } as Parameter)} />
                <div className="sm:col-span-2">
                  <PoleZnaciek popis="Značky vlastnej voľby" znacky={p.vlastna.znacky} navrhy={navrhy} onZmen={(znacky) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, znacky } } as Parameter)} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </fieldset>
  )
}

function VolbaCenyPolia({ v, pravidlo, onZmen, nova }: { v: VolbaCeny; pravidlo: PravidloRozsahu | null; onZmen: (v: VolbaCeny) => void; nova: { nazov: string; mj: string; sekcia: string } }) {
  const { polozky } = useEditor()
  const pasmo = pravidlo && v.rozmer ? pasmoPravidla(pravidlo, v.rozmer) : null
  const pPasma = pasmo?.katalog ? polozky[pasmo.katalog] : undefined
  const textPasma = pasmo ? (pPasma ? `cena z pásma „${pasmo.popis}“: ${pPasma.nazov} · ${textCenyPolozky(pPasma)}` : `pásmo „${pasmo.popis}“ nemá položku cenníka – bez ceny`) : undefined
  return (
    <div className="mt-2 grid gap-2">
      <VyberPolozky popis="Položka cenníka" hodnota={v.katalog} onZmen={(katalog) => onZmen({ ...v, katalog })} nova={nova} bezPolozkyText={textPasma} />
      <Zaskrtni popis="Rozmer (formát)" napoveda="Bez položky cenníka sa cena vezme z pásma podľa rozmeru." checked={v.rozmer !== null} onZmen={(x) => onZmen({ ...v, rozmer: x ? { a: '60', b: '60' } : null })} />
      {v.rozmer && (
        <div className="flex flex-wrap items-end gap-2" data-rz="rozmer-volby">
          <PoleCisla popis="Strana a" hodnota={v.rozmer.a} onZmen={(a) => a !== null && v.rozmer && onZmen({ ...v, rozmer: { ...v.rozmer, a } })} jednotka="cm" className="w-32" />
          <span className="pb-3 text-ink-2" aria-hidden="true">
            ×
          </span>
          <PoleCisla popis="Strana b" hodnota={v.rozmer.b} onZmen={(b) => b !== null && v.rozmer && onZmen({ ...v, rozmer: { ...v.rozmer, b } })} jednotka="cm" className="w-32" />
        </div>
      )}
    </div>
  )
}
