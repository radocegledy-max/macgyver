'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { RiadokStavu } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { cx } from '@/components/ui/cx'
import { hodnotyVyskytu, pasmoPravidla, platiPodmienkaVyskytu, predvolenaHodnota } from '@/lib/kalkulacia/konfigurator'
import type { Cislo } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import { mjL, plural } from '@/lib/kalkulacia/format'
import type { Dlazdica, HodnotaParametra, Parameter, ParameterCeny, ParameterRezervy, ParameterSVolbami, PravidloRozsahu, VlastnaVolbaDef, VolbaCeny, VolbaPriplatku, VolbaVysky } from '@/lib/kalkulacia/konfigurator/typy'
import { jednotkaZakladu, textParametra, TYPY_PARAMETROV, TYPY_PARAMETROV_SKUPINY } from '@/lib/sprava/definicia/texty'
import {
  bezPoli,
  maKarty,
  miestoDlazdice,
  nahradDlazdicu,
  nahradParameter,
  nastavVlastnuRezervu,
  nastavZnacku,
  novaRezervaNaPrerez,
  novaVolba,
  novyParameter,
  posunVZozname,
  pridajVolbu,
  volbaRezervy,
  zmenTypParametra,
  znackyPravidiel,
  type TypParametra,
  type ZnackaPravidla,
} from '@/lib/sprava/definicia/upravy'
import { pracaSkupiny } from '@/lib/sprava/definicia/zdroje'
import { dopadZmenyNaStarty, vetaDopaduNaStarty } from '@/lib/sprava/definicia/starty'
import { dlazdicaK17 as dlazdicaK17Tvar, hodnotaPredvolenejK17, maBalenieVolieb, maPoliaK17, nastavBalenieVolby, nastavCenuPriCipe, nastavPlaceholder, nastavPredvolenuK17, nastavUkazCenu, nastavVPrikaze } from '@/lib/sprava/definicia/k17'
import { PravidloEditor } from './CenaEditor'
import { PasmaPlochy, UdajTextu, VyrobokZCennika } from './ParametreK17'
import { CisloSRozsahom } from './PoliaK25'
import { useEditor, useMenoZnacky } from './kontext'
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

/** Vlastný variant materiálu k práci: názov, balenie a cena. */
const VLASTNY_VARIANT: { druh: VlastnaVolbaDef['druh']; text: string }[] = [{ druh: 'material', text: 'Názov, balenie a cena' }]

/** Rezerva na prerez pri dlaždici z miestností (05) – popis druhu v zozname. */
const REZERVA_NA_PREREZ = { typ: 'rezerva' as const, nazov: 'Rezerva na prerez v %', popis: 'Rezerva na prerez – pripočíta sa k ploche miestností (46,24 m² + 5 % = 48,55 m²). Rozpočtár ju zmení pri každej podlahe.' }

/**
 * Druhy parametrov na výber: materiál k práci variant a rezervu (rezervu najviac raz), inde všetko okrem rezervy; pri
 * dlaždici z miestností v definícii s kartami (05) aj rezervu na prerez (najviac raz) – 01 – 04 ju nevidia.
 */
function typyNaVyber(dl: Dlazdica, aktualny: TypParametra | null, rezervaVyskytu = false): readonly { typ: TypParametra; nazov: string; popis: string }[] {
  if (dl.mnozstvo.druh !== 'zPrace') {
    const ma = dl.parametre.some((p) => p.typ === 'rezerva')
    const bez = TYPY_PARAMETROV.filter((t) => t.typ !== 'rezerva')
    return (rezervaVyskytu && dl.mnozstvo.druh === 'miestnosti' && (!ma || aktualny === 'rezerva')) || aktualny === 'rezerva' ? [...bez, REZERVA_NA_PREREZ] : bez
  }
  const ma = dl.parametre.some((p) => p.typ === 'rezerva')
  const zoznam = TYPY_PARAMETROV_SKUPINY.filter((t) => t.typ !== 'rezerva' || !ma || t.typ === aktualny)
  const iny = aktualny !== null && !zoznam.some((t) => t.typ === aktualny) ? TYPY_PARAMETROV.filter((t) => t.typ === aktualny) : []
  return [...zoznam, ...iny]
}

export type ParametreDlazdiceProps = {
  dl: Dlazdica
  zmen: (dl: Dlazdica) => void
  /** sekcia novej položky cenníka */
  sekcia: string
}

/**
 * Panel dlaždice → Parametre: zoznam s poradím, typ (8 druhov), podmienka zobrazenia, voľby ↔ cenník, „+ vlastná“, pásma.
 * Pri materiáli k práci „Varianty a rezerva“: variant výrobku (spotreba a balenie pri voľbe, vlastný variant) a rezerva v %.
 */
export function ParametreDlazdice({ dl, zmen, sekcia }: ParametreDlazdiceProps) {
  const { definicia } = useEditor()
  const skupina = dl.mnozstvo.druh === 'zPrace'
  const rezervaVyskytu = maKarty(definicia) || dl.kartyVolieb !== undefined
  const typy = typyNaVyber(dl, null, rezervaVyskytu)
  const [otvoreny, setOtvoreny] = useState<string | null>(dl.parametre[0]?.id ?? null)
  const [vybranyTyp, setTyp] = useState<TypParametra>('cena')
  const typ = typy.some((t) => t.typ === vybranyTyp) ? vybranyTyp : (typy[0]?.typ ?? 'cena')
  const [nazov, setNazov] = useState('')
  const [oznam, setOznam] = useState<{ text: string; vratit: () => void } | null>(null)

  const pridaj = () => {
    // rezerva na prerez (dlaždica z miestností, 05): 5 % · 10 % · vlastná ako zo seedu
    const p = typ === 'rezerva' && !skupina ? { ...novaRezervaNaPrerez(dl), ...(nazov.trim() ? { nazov: nazov.trim() } : {}) } : novyParameter(dl, typ, nazov.trim() || typy.find((t) => t.typ === typ)?.nazov || 'Parameter')
    zmen({ ...dl, parametre: [...dl.parametre, p] })
    setOtvoreny(p.id)
    setNazov('')
  }

  return (
    <div data-rz="parametre-dlazdice">
      <Blok
        nadpis={skupina ? `Varianty a rezerva (${dl.parametre.length})` : `Parametre (${dl.parametre.length})`}
        popis={
          skupina
            ? 'Variant = výrobok, ktorý rozpočtár vyberie (Štandardné / Flexibilné lepidlo); rezerva = koľko materiálu navyše. Položky cenníka variantov sa vyberajú pri riadku materiálu.'
            : 'Voľby, ktoré rozpočtár pri dlaždici vyberá – formát, kladenie, výška. Poradie je poradie v zákazke.'
        }
      >
        {dl.parametre.length === 0 && (
          <p className="text-sm font-medium text-ink-2">{skupina ? 'Materiál nemá varianty ani rezervu – riadky sa rátajú vždy rovnako.' : 'Dlaždica nemá parametre – v zákazke sa iba zapne a vyberú miestnosti alebo množstvo.'}</p>
        )}
        <ol className="grid gap-2" aria-label="Parametre">
          {dl.parametre.map((p, i) => (
            <li key={p.id} data-parameter={p.nazov}>
              <RozbalovaciRiadok
                nazov={p.nazov}
                popis={skupina ? textParametraSkupiny(p) : textParametra(p)}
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
                <ParameterEditor p={p} dl={dl} sekcia={sekcia} zmen={(np) => zmen(nahradParameter(dl, np))} zmenDlazdicu={zmen} onOdstranenaVolba={(text, vratit) => setOznam({ text, vratit })} rezervaVyskytu={rezervaVyskytu} />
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
          <p className="text-sm font-bold text-ink">{skupina ? 'Nový variant alebo rezerva' : 'Nový parameter'}</p>
          <div className="flex flex-wrap items-end gap-2">
            <VyberPola popis="Druh" value={typ} onChange={(e) => setTyp(e.currentTarget.value as TypParametra)} className="min-w-0 flex-1 basis-40">
              {typy.map((t) => (
                <option key={t.typ} value={t.typ}>
                  {t.nazov}
                </option>
              ))}
            </VyberPola>
            <Pole popis="Názov" value={nazov} onChange={(e) => setNazov(e.currentTarget.value)} placeholder={skupina ? 'napr. Lepidlo' : 'napr. Formát'} className="min-w-0 flex-1 basis-40" />
            <Button variant="pridat" size="md" onClick={pridaj}>
              {skupina ? '+ Pridať' : '+ Pridať parameter'}
            </Button>
          </div>
          <p className="text-[13px] font-medium text-ink-2">{typy.find((t) => t.typ === typ)?.popis}</p>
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

function ParameterEditor({
  p,
  dl,
  sekcia,
  zmen,
  zmenDlazdicu,
  onOdstranenaVolba,
  rezervaVyskytu,
}: {
  p: Parameter
  dl: Dlazdica
  sekcia: string
  zmen: (p: Parameter) => void
  /** zmena celej dlaždice („+ Výrobok z cenníka“ – voľba aj cena riadkov naraz) */
  zmenDlazdicu: (dl: Dlazdica) => void
  onOdstranenaVolba: (text: string, vratit: () => void) => void
  rezervaVyskytu: boolean
}) {
  const { definicia } = useEditor()
  const skupina = dl.mnozstvo.druh === 'zPrace'
  const typy = typyNaVyber(dl, p.typ, rezervaVyskytu)
  // k17 (U7, U13): voľba podľa plochy iba pri veci, text do údajov riadku – podľa tvaru definície
  const k17 = maPoliaK17(definicia) || dlazdicaK17Tvar(dl)
  const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
  // pásma rovno (ako doteraz) podľa uloženej podoby – po výbere veličiny pod „Ďalšie možnosti“ sa pole nepresunie (k25)
  const ulozena = miestoDlazdice(definicia, dl.id)?.dlazdica
  const ulozenyP = ulozena?.parametre.find((x) => x.id === p.id)
  const pasmaRovno = vec
    ? maPoliaK17(definicia) || (ulozena !== undefined && dlazdicaK17Tvar(ulozena)) || (ulozenyP !== undefined && (ulozenyP.typ === 'cena' || ulozenyP.typ === 'info') && ulozenyP.podlaPlochy !== undefined)
    : (p.typ === 'cena' || p.typ === 'info') && p.podlaPlochy !== undefined
  return (
    <div className="grid gap-3 pr-1" data-rz="parameter-editor">
      <div className="grid gap-3 sm:grid-cols-2">
        <Pole popis={skupina ? 'Názov' : 'Názov parametra'} value={p.nazov} maxLength={120} onChange={(e) => zmen({ ...p, nazov: e.currentTarget.value })} />
        <VyberPola popis="Druh" value={p.typ} onChange={(e) => zmen(zmenTypParametra(p, e.currentTarget.value as TypParametra, dl))} napoveda={typy.find((t) => t.typ === p.typ)?.popis}>
          {typy.map((t) => (
            <option key={t.typ} value={t.typ}>
              {t.nazov}
            </option>
          ))}
        </VyberPola>
      </div>
      {(!skupina || p.podmienka !== null) && <PodmienkaVyskytuEditor popis="Zobraziť" vzdy="Vždy" hodnota={p.podmienka} onZmen={(podmienka) => zmen({ ...p, podmienka })} dlazdica={dl} bezParametra={p.id} />}
      {p.typ === 'rezerva' && <RezervaEditor p={p} zmen={zmen} vyskytu={!skupina} />}
      {'volby' in p && p.typ !== 'rezerva' && <VolbyParametra p={p} dl={dl} sekcia={sekcia} zmen={zmen} zmenDlazdicu={zmenDlazdicu} onOdstranena={onOdstranenaVolba} k17={k17} />}
      {(p.typ === 'cena' || p.typ === 'info') && p.volby.length > 0 && pasmaRovno && <PasmaPlochy p={p} zmen={zmen} />}
      {/* kolo k25 (R7, R8): pásma plochy, objemu alebo výkonu pri každej veci – kde ich editor doteraz skrýval, pod „Ďalšie možnosti“ */}
      {(p.typ === 'cena' || p.typ === 'info') && p.volby.length > 0 && vec && !pasmaRovno && (
        <Rozbalenie
          nazov="Ďalšie možnosti"
          popis="navrhnúť typ podľa plochy, objemu alebo výkonu miestnosti"
          predvolene={p.podlaPlochy !== undefined}
          className="-mx-2"
          triedaObsahu="px-2 pt-1"
          rz="dalsie-moznosti-parametra"
        >
          <PasmaPlochy p={p} zmen={zmen} />
        </Rozbalenie>
      )}
      {p.typ === 'prepinac' && <Pole popis="Text v popise výskytu" value={p.kratko} maxLength={60} onChange={(e) => zmen({ ...p, kratko: e.currentTarget.value })} napoveda="Napríklad „aj stropy“." />}
      {/* kolo k25 (R5): rozsah a návrhy pri poli */}
      {p.typ === 'cislo' && <CisloSRozsahom p={p} zmen={zmen} />}
      {p.typ === 'text' && <Pole popis="Vzor v prázdnom poli" value={p.placeholder} maxLength={200} onChange={(e) => zmen({ ...p, placeholder: e.currentTarget.value })} />}
      {p.typ === 'text' && (k17 || p.udaj !== undefined) && <UdajTextu p={p} dl={dl} zmen={zmen} />}
      {p.typ === 'farba' && (
        <label className={cx('grid gap-1.5', TRIEDA_STITKU)}>
          Predvolená farba
          <input type="color" value={p.predvolena} onChange={(e) => zmen({ ...p, predvolena: e.currentTarget.value.toUpperCase() })} className={cx(TRIEDA_POLA, 'w-24 p-1')} />
        </label>
      )}
    </div>
  )
}

function VolbyParametra({
  p,
  dl,
  sekcia,
  zmen,
  zmenDlazdicu,
  onOdstranena,
  k17,
}: {
  p: ParameterSVolbami
  dl: Dlazdica
  sekcia: string
  zmen: (p: Parameter) => void
  zmenDlazdicu: (dl: Dlazdica) => void
  onOdstranena: (text: string, vratit: () => void) => void
  /** polia kola k17 (nič predoznačené, cena celého výrobku, voľby v príkaze, vzor vlastnej voľby, + Výrobok z cenníka) */
  k17: boolean
}) {
  const { data, definicia, polozky } = useEditor()
  const meno = useMenoZnacky()
  const variant = dl.mnozstvo.druh === 'zPrace' && p.typ === 'cena'
  // vec bez hlavného riadku: cenu voľby nesie súčasť s cenou podľa voľby (teleso radiátora) – položka pri voľbe nie je
  const cenuNesieSucast = p.typ === 'cena' && dl.bezHlavnehoRiadku === true
  const vec = dl.mnozstvo.druh === 'kusyVMiestnostiach'
  // karty z miestností alebo z plôch práce (k17 U2): vlastná voľba aj s balením (názov, balenie, cena)
  const sBalenim = p.typ === 'cena' && !variant && maBalenieVolieb(dl) && dl.kartyVolieb?.parameter === p.id
  const druhyVlastnej = variant ? VLASTNY_VARIANT : p.typ === 'cena' || p.typ === 'priplatok' || p.typ === 'vyska' ? [...DRUHY_VLASTNEJ[p.typ], ...(sBalenim && (k17 || p.vlastna?.druh === 'material') ? VLASTNY_VARIANT : [])] : []
  const [nova, setNova] = useState('')
  const navrhy = zname(definicia, data.sablonaMiestnosti)
  const zmenVolbu = (i: number, v: Volba) => zmen({ ...p, volby: p.volby.map((x, j) => (j === i ? v : x)) } as Parameter)
  // značky, na ktoré sa pýtajú pravidlá (05 – podložka iba pod podlahy so značkou): zaškrtnutie s ľudským menom
  const pravidla = p.typ === 'cena' ? znackyPravidiel(definicia, dl, p.id) : []
  const pridaj = () => {
    const text = nova.trim()
    if (!text) return
    zmen(pridajVolbu(p, novaVolba(p, text) as never))
    setNova('')
  }
  return (
    <fieldset className="min-w-0" data-rz="volby-parametra">
      <legend className="text-sm font-bold text-ink">
        {variant ? 'Varianty' : 'Voľby'} ({p.volby.length})
      </legend>
      <ol className="mt-1.5 grid gap-2" aria-label={`Voľby parametra ${p.nazov}`}>
        {p.volby.map((v, i) => (
          <li key={v.id} className="rounded-xl bg-card-2 p-2.5" data-volba={v.nazov}>
            <div className="flex items-end gap-1">
              <Pole popis={`${i + 1}. ${variant ? 'variant' : 'voľba'}`} value={v.nazov} maxLength={120} onChange={(e) => zmenVolbu(i, { ...v, nazov: e.currentTarget.value })} className="min-w-0 flex-1" />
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
                  const bez = { ...p, volby: (p.volby as Volba[]).filter((x) => x.id !== v.id), predvolena: p.predvolena === v.id ? null : p.predvolena } as Parameter
                  zmen(bez)
                  // k21 A2: voľbu, ktorú štart berie ako predvolenú, nahradí iná – veta povie, ktoré štarty a čo dajú
                  const dopad = vetaDopaduNaStarty(dopadZmenyNaStarty(nahradDlazdicu(definicia, dl), nahradDlazdicu(definicia, nahradParameter(dl, bez)), dl.id, data, p.id))
                  onOdstranena(`Voľba „${v.nazov}“ je odstránená – uloží sa s dlaždicou.${dopad ? ` ${dopad}` : ''}`, () => zmen(predtym))
                }}
              />
            </div>
            {p.typ === 'cena' && !variant && (!cenuNesieSucast || (v as VolbaCeny).katalog !== null) && (
              <VolbaCenyPolia v={v as VolbaCeny} pravidlo={p.pravidlo} onZmen={(x) => zmenVolbu(i, x)} nova={{ nazov: nazovPolozkyVolby(dl, definicia.texty, p.id, v.id), mj: dl.mj, sekcia }} balenie={sBalenim ? dl.mj : null} />
            )}
            {cenuNesieSucast && <p className="mt-1.5 text-[13px] font-medium text-ink-2" data-rz="cenu-nesie-sucast">{textCenyVolbyVeci(dl, p.id, v.id, polozky)}</p>}
            {variant && <VolbaVariantuPolia v={v as VolbaCeny} parameter={p.id} dl={dl} onZmen={(x) => zmenVolbu(i, x)} />}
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
            {pravidla.length > 0 && <ZnackyPravidiel pravidla={pravidla} znacky={v.znacky} onZmen={(znacky) => zmenVolbu(i, { ...v, znacky })} />}
            <Rozbalenie nazov="Texty a značky voľby" className="mt-1" triedaObsahu="grid gap-2 px-1 pb-1 pt-1">
              <div className="grid gap-2 sm:grid-cols-2">
                <Pole popis="Krátky text (popis výskytu)" value={v.kratko ?? ''} maxLength={60} placeholder={v.nazov} onChange={(e) => zmenVolbu(i, { ...v, kratko: e.currentTarget.value || null })} />
                <Pole popis="Text v názve riadku" value={v.nazovVRiadku ?? ''} maxLength={200} placeholder={v.nazov} onChange={(e) => zmenVolbu(i, { ...v, nazovVRiadku: e.currentTarget.value || null })} />
              </div>
              <Zaskrtni popis="Neutrálna voľba" napoveda="V popise výskytu sa neukáže (napr. „Rovno“, „Celá miestnosť“)." checked={v.neutralna} onZmen={(x) => zmenVolbu(i, { ...v, neutralna: x })} />
              <PoleZnaciek
                popis={pravidla.length > 0 ? 'Ďalšie značky voľby' : 'Značky voľby'}
                znacky={v.znacky.filter((z) => !pravidla.some((x) => x.znacka === z))}
                navrhy={navrhy}
                onZmen={(znacky) => zmenVolbu(i, { ...v, znacky: [...v.znacky.filter((z) => pravidla.some((x) => x.znacka === z)), ...znacky] })}
                napoveda={(() => {
                  // príklad z volieb parametra (ľudsky – k21 C7), inak bez príkladu
                  const z = p.volby.flatMap((x) => x.znacky).find((x) => !pravidla.some((r) => r.znacka === x))
                  return z ? `Podmienky sa na ne môžu pýtať (napr. ${meno(z)}).` : 'Podmienky sa na ne môžu pýtať.'
                })()}
              />
            </Rozbalenie>
          </li>
        ))}
      </ol>
      {k17 && cenuNesieSucast && p.typ === 'cena' && <VyrobokZCennika p={p} dl={dl} zmen={zmenDlazdicu} sekcia={sekcia} />}
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <Pole
          popis={variant ? 'Nový variant' : 'Nová voľba'}
          value={nova}
          maxLength={120}
          placeholder={variant ? 'napr. Flexibilné' : p.typ === 'cena' ? 'napr. 90 × 90' : 'Názov voľby'}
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
          {variant ? '+ Pridať variant' : '+ Pridať voľbu'}
        </Button>
      </div>
      <div className="mt-3 grid gap-3">
        {k17 && p.typ === 'cena' && !variant ? (
          // k17 (N5 §2.4, O-5): nič predoznačené – rozpočtár vyberie sám; „prvá voľba“ = správanie bez predvolenej
          <VyberPola
            popis="Predvolená voľba"
            value={hodnotaPredvolenejK17(p)}
            onChange={(e) => zmen(nastavPredvolenuK17(p, e.currentTarget.value))}
            napoveda={p.bezPredvolenej ? 'Nič nie je vybrané – kým rozpočtár nevyberie, riadok s cenou podľa tejto voľby je bez ceny.' : 'Vybraná pri novom výskyte.'}
            data-rz="predvolena-k17"
          >
            <option value="">nič – vyberie rozpočtár</option>
            {p.bezPredvolenej !== true && p.predvolena === null && <option value="-">prvá voľba v zozname</option>}
            {p.volby.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nazov}
              </option>
            ))}
          </VyberPola>
        ) : p.typ === 'cena' && !variant ? (
          // k22 C5: „žiadna – vyberie rozpočtár“ = naozaj nič (bez predvolenej voľby); staré „bez predvolenej“ bez nej
          // dáva v zákazke prvú voľbu – tak sa aj volá
          <VyberPola
            popis="Predvolená voľba"
            value={hodnotaPredvolenejK17(p)}
            onChange={(e) => zmen(nastavPredvolenuK17(p, e.currentTarget.value))}
            napoveda={p.bezPredvolenej ? 'Nič nie je vybrané – kým rozpočtár nevyberie, riadok s cenou podľa tejto voľby je bez ceny.' : 'Vybraná pri novom výskyte.'}
            data-rz="predvolena-volba"
          >
            <option value="">žiadna – vyberie rozpočtár</option>
            {p.bezPredvolenej !== true && p.predvolena === null && <option value="-">prvá voľba v zozname</option>}
            {p.volby.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nazov}
              </option>
            ))}
          </VyberPola>
        ) : (
          <VyberPola
            popis={variant ? 'Predvolený variant' : 'Predvolená voľba'}
            value={p.predvolena ?? ''}
            onChange={(e) => zmen({ ...p, predvolena: e.currentTarget.value || null } as Parameter)}
            napoveda={variant ? 'Vybraný, keď rozpočtár materiál pridá – ak práca neodporučí iný.' : 'Vybraná pri novom výskyte.'}
          >
            <option value="">{variant ? 'žiadny – vyberie rozpočtár' : 'žiadna – vyberie rozpočtár'}</option>
            {p.volby.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nazov}
              </option>
            ))}
          </VyberPola>
        )}
        {p.typ === 'cena' && !variant && (
          <>
            <Zaskrtni
              popis="Pri voľbách ukázať cenu"
              napoveda={cenuNesieSucast ? 'Napríklad „Doskový typ 21 175,89 €“ – cena riadku, ktorý sa voľbou riadi.' : 'Napríklad „Biela 3,60 €“ pri farbe.'}
              checked={p.ukazCenu}
              onZmen={(ukazCenu) => zmen(nastavUkazCenu(p, ukazCenu))}
            />
            {(k17 || p.cenaPriCipe !== undefined) && p.ukazCenu && (
              <Zaskrtni
                popis="Pri čipe ukázať cenu celého výrobku"
                napoveda="Čip ukáže cenu celého kusu s touto voľbou (všetky jeho riadky) – „Odhad podľa dĺžky“ sa dá porovnať s hotovými výrobkami."
                checked={p.cenaPriCipe === 'kus'}
                onZmen={(x) => zmen(nastavCenuPriCipe(p, x))}
                rz="cena-pri-cipe"
              />
            )}
            {((k17 && vec) || p.vPrikaze !== undefined) && (
              <Zaskrtni
                popis="Voľby sa dajú povedať agentovi"
                napoveda={`Rozpočtár napíše „pridaj ${(p.volby[0]?.kratko ?? p.volby[0]?.nazov ?? 'voľbu').toLowerCase()} ${dl.nazov.toLowerCase()} do kuchyne“ – agent vyberie túto voľbu.`}
                checked={p.vPrikaze === true}
                onZmen={(x) => zmen(nastavVPrikaze(p, x))}
                rz="v-prikaze"
              />
            )}
            {(!cenuNesieSucast || p.pravidlo !== null) && <PravidloEditor pravidlo={p.pravidlo} onZmen={(pravidlo) => zmen({ ...p, pravidlo })} nova={{ nazov: dl.nazov, mj: dl.mj, sekcia }} />}
          </>
        )}
        {p.typ !== 'info' && p.typ !== 'rezerva' && (
          <div>
            <Zaskrtni
              popis={variant ? 'Rozpočtár môže pridať vlastný variant' : 'Rozpočtár môže pridať vlastnú voľbu'}
              napoveda={variant ? 'Tlačidlo „+ vlastné“ pri variantoch – názov, balenie a cena; správca ho potom vie uložiť do Správy.' : 'Tlačidlo „+ vlastný …“ pri voľbách; správca ju potom vie uložiť do Správy.'}
              checked={p.vlastna !== null}
              onZmen={(x) => zmen({ ...p, vlastna: x ? { druh: druhyVlastnej[0]!.druh, text: variant ? 'vlastné' : 'vlastný', znacky: [] } : null } as Parameter)}
            />
            {p.vlastna && (
              <div className="grid gap-2 sm:grid-cols-2">
                <VyberPola popis="Čo zadá" value={p.vlastna.druh} onChange={(e) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, druh: e.currentTarget.value as VlastnaVolbaDef['druh'] } } as Parameter)}>
                  {[...druhyVlastnej, ...(druhyVlastnej.some((x) => x.druh === p.vlastna?.druh) ? [] : [{ druh: p.vlastna.druh, text: p.vlastna.druh === 'material' ? 'Názov, balenie a cena' : p.vlastna.druh }])].map((x) => (
                    <option key={x.druh} value={x.druh}>
                      {x.text}
                    </option>
                  ))}
                </VyberPola>
                <Pole popis="Text tlačidla za „+“" value={p.vlastna.text} maxLength={60} onChange={(e) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, text: e.currentTarget.value } } as Parameter)} />
                {(k17 || p.vlastna.placeholder !== undefined) && (
                  <Pole
                    popis="Vzor v poli názvu (nepovinné)"
                    value={p.vlastna.placeholder ?? ''}
                    maxLength={80}
                    placeholder="napr. Šatník podľa výkresu"
                    onChange={(e) => zmen(nastavPlaceholder(p as ParameterCeny, e.currentTarget.value) as Parameter)}
                    napoveda="Šedý text v prázdnom poli názvu, keď rozpočtár pridáva vlastnú voľbu."
                    className="sm:col-span-2"
                    data-rz="vzor-vlastnej"
                  />
                )}
                {pravidla.length > 0 && (
                  <div className="sm:col-span-2">
                    <ZnackyPravidiel pravidla={pravidla} znacky={p.vlastna.znacky} onZmen={(znacky) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, znacky } } as Parameter)} vlastna />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <PoleZnaciek
                    popis={pravidla.length > 0 ? 'Ďalšie značky vlastnej voľby' : 'Značky vlastnej voľby'}
                    znacky={p.vlastna.znacky.filter((z) => !pravidla.some((x) => x.znacka === z))}
                    navrhy={navrhy}
                    onZmen={(znacky) => p.vlastna && zmen({ ...p, vlastna: { ...p.vlastna, znacky: [...p.vlastna.znacky.filter((z) => pravidla.some((x) => x.znacka === z)), ...znacky] } } as Parameter)}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </fieldset>
  )
}

function VolbaCenyPolia({
  v,
  pravidlo,
  onZmen,
  nova,
  balenie = null,
}: {
  v: VolbaCeny
  pravidlo: PravidloRozsahu | null
  onZmen: (v: VolbaCeny) => void
  nova: { nazov: string; mj: string; sekcia: string }
  /** MJ balenia výskytu (karty z miestností / z plôch práce – k17 U2); null = pole sa neukáže */
  balenie?: string | null
}) {
  const { polozky } = useEditor()
  const pasmo = pravidlo && v.rozmer ? pasmoPravidla(pravidlo, v.rozmer) : null
  const pPasma = pasmo?.katalog ? polozky[pasmo.katalog] : undefined
  const textPasma = pasmo ? (pPasma ? `cena z pásma „${pasmo.popis}“: ${pPasma.nazov} · ${textCenyPolozky(pPasma)}` : `pásmo „${pasmo.popis}“ nemá položku cenníka – bez ceny`) : undefined
  return (
    <div className="mt-2 grid gap-2">
      <VyberPolozky popis="Položka cenníka" hodnota={v.katalog} onZmen={(katalog) => onZmen({ ...v, katalog })} nova={nova} bezPolozkyText={textPasma} />
      {(balenie !== null || v.balenie !== undefined) && (
        <PoleCisla
          popis="V balení (nepovinné)"
          kladne
          hodnota={v.balenie ?? null}
          prazdne
          placeholder="bez balenia"
          jednotka={mjL(balenie ?? 'm²')}
          onZmen={(x) => onZmen(nastavBalenieVolby(v, x))}
          napoveda="Množstvo sa zaokrúhli nahor na celé balenia – 6,24 m² pri 1,08 m² v balení = 6 balení (6,48 m²)."
          className="[&>.relative]:max-w-40"
          rz="balenie-volby"
        />
      )}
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

/**
 * Variant materiálu: spotreba a balenie pri tejto voľbe (prázdne = ako riadok materiálu, ktorý sa variantom riadi).
 * Položku cenníka variantu určuje cena riadku (podľa voľby) – tu sa nevyberá.
 */
function VolbaVariantuPolia({ v, parameter, dl, onZmen }: { v: VolbaCeny; parameter: string; dl: Dlazdica; onZmen: (v: VolbaCeny) => void }) {
  const { data } = useEditor()
  const riadok = dl.sucasti.find((s) => s.mnozstvo.druh === 'spotreba' && s.mnozstvo.variant === parameter)
  if (!riadok || riadok.mnozstvo.druh !== 'spotreba') {
    return <p className="mt-2 text-[13px] font-medium text-ink-2">Variant zatiaľ nepoužíva žiadny riadok – pri riadku materiálu nastavte „Spotreba podľa variantu“.</p>
  }
  const p = riadok.mnozstvo
  const praca = dl.mnozstvo.druh === 'zPrace' ? pracaSkupiny(data.zdroje, dl.mnozstvo)?.dlazdica : undefined
  const jz = jednotkaZakladu(p.zaklad, praca?.mj ?? dl.mj)
  const nastav = (pole: 'spotreba' | 'balenie', x: Cislo | null) => {
    onZmen(x === null ? bezPoli(v, pole) : { ...v, [pole]: x })
  }
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2" data-rz="spotreba-volby">
      <PoleCisla
        popis={p.delit ? `Vystačí na (${riadok.nazov})` : `Spotreba na 1 ${jz} (${riadok.nazov})`}
        kladne
        hodnota={v.spotreba ?? null}
        prazdne
        placeholder={p.spotreba.replace('.', ',')}
        onZmen={(x) => nastav('spotreba', x)}
        jednotka={p.delit ? jz : mjL(p.jednotka)}
        napoveda="Prázdne = ako riadok materiálu."
      />
      {p.balenie !== null && (
        <PoleCisla
          popis="Balenie"
          kladne
          hodnota={v.balenie ?? null}
          prazdne
          placeholder={p.balenie.replace('.', ',')}
          onZmen={(x) => nastav('balenie', x)}
          jednotka={mjL(p.jednotka)}
          napoveda="Prázdne = ako riadok materiálu."
        />
      )}
    </div>
  )
}

/**
 * Rezerva materiálu: voľby v % (názov z percenta), pridanie a odobratie, predvolená rezerva. `vyskytu` = rezerva na
 * prerez pri dlaždici z miestností (05): pripočíta sa k ploche, „Dá sa zadať vlastná (%)“ (čip s poľom %).
 */
function RezervaEditor({ p, zmen, vyskytu = false }: { p: ParameterRezervy; zmen: (p: Parameter) => void; vyskytu?: boolean }) {
  const [nova, setNova] = useState<Cislo | null>(null)
  const [hlasenie, setHlasenie] = useState<string | null>(null)
  const pridaj = () => {
    if (nova === null) return
    if (p.volby.some((v) => d(v.percento).eq(d(nova)))) return setHlasenie(`Rezerva ${nova.replace('.', ',')} % už v zozname je.`)
    if (d(nova).gt(100)) return setHlasenie('Rezerva smie byť najviac 100 %.')
    const volby = [...p.volby, volbaRezervy(p, nova)].sort((a, b) => d(a.percento).comparedTo(d(b.percento)))
    zmen({ ...p, volby })
    setNova(null)
    setHlasenie(null)
  }
  return (
    <fieldset className="min-w-0" data-rz="rezerva-editor">
      <legend className="text-sm font-bold text-ink">Rezerva na výber ({p.volby.length})</legend>
      <p className="mt-0.5 text-[13px] font-medium text-ink-2">
        {vyskytu
          ? 'Rezerva na prerez – pripočíta sa k ploche miestností (46,24 m² + 5 % = 48,55 m²); v zákazke ju rozpočtár zmení pri každej podlahe jedným klikom.'
          : 'Pripočíta sa k riadkom „s rezervou“; v zákazke ju rozpočtár zmení jedným klikom.'}
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Voľby rezervy">
        {p.volby.map((v) => (
          <li key={v.id} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-card-2 pl-2.5 text-[13px] font-bold text-ink ramik" data-volba={v.nazov}>
            {v.nazov}
            {p.volby.length > 1 && (
              <button
                type="button"
                aria-label={`Odobrať rezervu ${v.nazov}`}
                onClick={() => zmen({ ...p, volby: p.volby.filter((x) => x.id !== v.id), predvolena: p.predvolena === v.id ? null : p.predvolena })}
                className="grid size-9 place-items-center rounded-lg text-ink-2 hover:text-ink"
              >
                <Icon name="zavriet" size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <PoleCisla popis="Nová rezerva" hodnota={nova} prazdne onZmen={setNova} jednotka="%" placeholder="napr. 20" className="w-40" rz="nova-rezerva" />
        <Button variant="pridat" size="md" onClick={pridaj}>
          + Pridať rezervu
        </Button>
      </div>
      {hlasenie && <p className="mt-1 text-sm font-semibold text-error">{hlasenie}</p>}
      <VyberPola
        popis="Predvolená rezerva"
        value={p.predvolena ?? ''}
        onChange={(e) => zmen({ ...p, predvolena: e.currentTarget.value || null })}
        napoveda="Vybraná, keď rozpočtár materiál pridá."
        className="mt-3 sm:max-w-xs"
        data-rz="predvolena-rezerva"
      >
        <option value="">žiadna (0 %)</option>
        {p.volby.map((v) => (
          <option key={v.id} value={v.id}>
            {v.nazov}
          </option>
        ))}
      </VyberPola>
      {(vyskytu || p.vlastna !== undefined) && (
        <div className="mt-2 grid gap-2" data-rz="vlastna-rezerva">
          <Zaskrtni
            popis="Dá sa zadať vlastná (%)"
            napoveda="Rozpočtár pri podlahe napíše vlastné percento – napríklad 8 % pri členitej chodbe. Platí iba pre tú podlahu."
            checked={p.vlastna !== undefined}
            onZmen={(x) => zmen(nastavVlastnuRezervu(p, x ? (p.vlastna?.text ?? 'vlastná') : null))}
            rz="vlastna-rezerva-zaskrtnutie"
          />
          {p.vlastna && <Pole popis="Text čipu" value={p.vlastna.text} maxLength={40} onChange={(e) => zmen(nastavVlastnuRezervu(p, e.currentTarget.value))} napoveda="V zákazke čip vedľa percent – napríklad „vlastná“." className="sm:max-w-xs" />}
        </div>
      )}
    </fieldset>
  )
}

/**
 * Značky voľby, na ktoré sa pýtajú pravidlá (05 – podložka iba pod podlahy, ktoré ju potrebujú), ako zaškrtnutia
 * s ľudským menom („Ráta sa do Podložka pod podlahu“); ostatné značky ostávajú v „Texty a značky voľby“.
 */
function ZnackyPravidiel({ pravidla, znacky, onZmen, vlastna = false }: { pravidla: readonly ZnackaPravidla[]; znacky: readonly string[]; onZmen: (z: string[]) => void; vlastna?: boolean }) {
  return (
    <div className="mt-1" data-rz="znacky-pravidiel">
      {pravidla.map((r) => (
        <Zaskrtni
          key={r.znacka}
          popis={`Ráta sa do ${r.dlazdica}`}
          napoveda={vlastna ? 'Vlastná voľba, ktorú rozpočtár zadá v zákazke, sa tam ráta tiež.' : undefined}
          checked={znacky.includes(r.znacka)}
          onZmen={(x) => onZmen(nastavZnacku(znacky, r.znacka, x))}
          rz="rata-sa-do"
        />
      ))}
    </div>
  )
}

/**
 * Cena voľby veci bez hlavného riadku: položky cenníka pri tejto voľbe v súčastiach s cenou podľa voľby („Cenu
 * určuje riadok Radiátor: Teleso vykurovacie doskové typ 21 600x1600“), inak veta, kde ju nastaviť.
 */
function textCenyVolbyVeci(dl: Dlazdica, parameter: string, volba: string, polozky: Record<string, { nazov: string }>): string {
  const riadky = dl.sucasti.filter((s) => s.cena.druh === 'podlaParametra' && s.cena.parameter === parameter)
  if (riadky.length === 0) return 'Voľba cenu nemá – riadok s cenou podľa tejto voľby nastavte v záložke Z čoho sa skladá (Cena › Podľa voľby parametra).'
  // hodnoty výskytu s touto voľbou (ostatné parametre predvolené) – riadok, ktorý sa pri nej nepridá, sa tak povie
  const parametre: Record<string, HodnotaParametra> = {}
  for (const p of dl.parametre) {
    const h = predvolenaHodnota(p)
    if (h !== null) parametre[p.id] = h
  }
  const hodnoty = hodnotyVyskytu({ vlastneVolby: {} }, dl, { parametre: { ...parametre, [parameter]: volba } })
  const casti = riadky.map((s) => {
    if (s.podmienka && !platiPodmienkaVyskytu(s.podmienka, hodnoty)) return `${s.nazov}: pri tejto voľbe sa nepridá (Iba pri voľbe)`
    const kat = s.cena.druh === 'podlaParametra' ? (s.cena.volby[volba] ?? s.cena.inak) : null
    return `${s.nazov}: ${kat ? (polozky[kat]?.nazov ?? 'položka cenníka') : 'zatiaľ bez položky – v zákazke bude bez ceny'}`
  })
  return `Cenu určuje riadok ${casti.join(' · ')} (Z čoho sa skladá › Cena).`
}

/** Popis parametra materiálu k práci v zozname: „Variant materiálu · 2 varianty“, „0 % · 5 % · 10 % · 15 % · predvolene 10 %“. */
function textParametraSkupiny(p: Parameter): string {
  if (p.typ === 'rezerva') {
    const predvolena = p.volby.find((v) => v.id === p.predvolena)?.nazov
    return `${p.volby.map((v) => v.nazov).join(' · ')}${predvolena ? ` · predvolene ${predvolena}` : ''}`
  }
  if (p.typ === 'cena') return `Variant materiálu · ${plural(p.volby.length, 'variant', 'varianty', 'variantov')}`
  return textParametra(p)
}
