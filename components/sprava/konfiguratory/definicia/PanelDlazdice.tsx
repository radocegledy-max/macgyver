'use client'

import { useId, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import { idPanelaZalozky, idZalozky, Zalozky } from '@/components/ui/Zalozky'
import type { DefiniciaKonfiguratora, Dlazdica, Id, ParameterCeny } from '@/lib/kalkulacia/konfigurator/typy'
import { chybyDefinicie, textChyby, upozorneniaDefinicie, zdrojeOverenia, type CastDlazdice } from '@/lib/sprava/definicia/chyby'
import { cenaDlazdice, miestnostiNahladu } from '@/lib/sprava/definicia/nahlad'
import { nahladNazvu, type UkazkaNazvu } from '@/lib/sprava/definicia/sablona'
import { vetaNazvuRiadku } from '@/lib/sprava/definicia/texty'
import { parametreBezUcinku, vetaParametraBezUcinku } from '@/lib/sprava/definicia/ucinok'
import { maKarty, miestoDlazdice, nahradDlazdicu, novaDlazdica, novaDlazdicaZPrace, odkazyNa, odstranDlazdicu, pridajDlazdicu, presunDlazdicuDoKroku, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { maPoliaK17, odkazyZInych } from '@/lib/sprava/definicia/k17'
import { sVykonomNaM3 } from '@/lib/sprava/definicia/k25'
import { pracaSkupiny, pracePreMaterial, type ZdrojDefinicieSpravy } from '@/lib/sprava/definicia/zdroje'
import { useEditor } from './kontext'
import { NahladKarty } from './KartaDlazdice'
import { NavrhyDlazdice } from './NavrhyDlazdice'
import { PanelEditora } from './PanelEditora'
import { ParametreDlazdice } from './ParametreDlazdice'
import { Blok } from './prvky'
import { SablonaNazvu } from './SablonaNazvu'
import { OdpoctyDlazdice, SucastiDlazdice } from './SucastiDlazdice'
import { ZakladDlazdice } from './ZakladDlazdice'

/**
 * Nová dlaždica v kroku: v kroku s materiálom k práci rovno materiál k práci zdroja, ktorá ho ešte nemá – najprv
 * z rovnomenného kroku zdroja (Podlahy → Plávajúca podlaha); Admin prácu zmení v Základe. Inde dlaždica na kusy.
 */
function novaVKroku(def: DefiniciaKonfiguratora, krokId: Id, zdroje: readonly ZdrojDefinicieSpravy[]): Dlazdica {
  const krok = def.kroky.find((k) => k.id === krokId)
  const sSkupinou = krok?.dlazdice.some((d) => d.mnozstvo.druh === 'zPrace') ?? false
  const vsetky = zdroje.flatMap((z) => pracePreMaterial(z.definicia).map((m) => ({ kod: z.kod, dlazdica: m.dlazdica, rovnaky: m.krok.nazov === krok?.nazov })))
  const prace = [...vsetky.filter((x) => x.rovnaky), ...vsetky.filter((x) => !x.rovnaky)]
  // k24 b-C1: nová dlaždica bez názvu – Admin ho napíše sám (bez neho sa neuloží), názov riadku pôjde zaň
  if (!sSkupinou || prace.length === 0) return novaDlazdica(def, '')
  const maju = new Set(vsetkyDlazdice(def).flatMap((m) => (m.dlazdica.mnozstvo.druh === 'zPrace' ? [`${m.dlazdica.mnozstvo.modul}:${m.dlazdica.mnozstvo.dlazdica}`] : [])))
  const p = prace.find((x) => !maju.has(`${x.kod}:${x.dlazdica.id}`)) ?? prace[0]!
  return novaDlazdicaZPrace(def, p.kod, p.dlazdica)
}

/**
 * Príklad názvu riadku veci pre vetu náhľadu: názov prvého riadku zo šablóny; keď šablóna bez zvolenej voľby dá iba
 * príponu („ – Kúpeľňa“ – výrobok bez predvolenej voľby, k17), predsadí sa názov súčasti.
 */
function prikladRiadku(dl: Dlazdica, texty: DefiniciaKonfiguratora['texty'], ukazka?: UkazkaNazvu): string {
  const s = dl.sucasti[0]!
  const n = nahladNazvu(s.nazovRiadku, dl, texty, {}, undefined, ukazka)
  if (!n.trim()) return s.nazov
  return /^\s*[–-]/.test(n) ? `${s.nazov} ${n.trim()}` : n
}

/** Čo panel upravuje: existujúcu dlaždicu, alebo novú v kroku (dlaždice kroku alebo jeho detaily). */
export type CielDlazdice = { druh: 'existujuca'; id: Id; cast?: CastDlazdice } | { druh: 'nova'; krokId: Id; kde: 'dlazdice' | 'detaily' }

/** Definícia s upravenou dlaždicou (nová sa pridá, pri zmene kroku sa presunie). */
export function definiciaSDlazdicou(def: DefiniciaKonfiguratora, ciel: CielDlazdice, dl: Dlazdica, krokId: Id): DefiniciaKonfiguratora {
  if (ciel.druh === 'nova') return pridajDlazdicu(def, krokId, krokId === ciel.krokId ? ciel.kde : 'dlazdice', dl)
  const d = nahradDlazdicu(def, dl)
  return miestoDlazdice(def, dl.id)?.krok.id === krokId ? d : presunDlazdicuDoKroku(d, dl.id, krokId)
}

/**
 * Panel dlaždice (Správa → Dlaždice a voľby): náhľad karty a názvu riadku ako v zákazke, záložky Základ · Názov riadku ·
 * Parametre · Súčasti · Odpočty, pätka s Uložiť (celá definícia sa overí – chyby ľudsky) a Odstrániť dlaždicu (oznam
 * s Vrátiť na stránke; dlaždicu, na ktorú niečo odkazuje, najprv treba z tých miest odobrať). Materiál k práci
 * (docs/KONFIGURATOR-MATERIAL.md §7) má záložky Základ (práca, „Iba pri“) · Riadky materiálu · Varianty a rezerva.
 */
export function PanelDlazdice({ ciel, onZavri, onUlozena }: { ciel: CielDlazdice; onZavri: () => void; onUlozena: (id: Id) => void }) {
  const id = useId()
  const router = useRouter()
  const { definicia, data, ceny, polozky, uloz } = useEditor()
  const miesto = ciel.druh === 'existujuca' ? miestoDlazdice(definicia, ciel.id) : null
  const [povodna, setPovodna] = useState<Dlazdica>(() => miesto?.dlazdica ?? (ciel.druh === 'nova' ? novaVKroku(definicia, ciel.krokId, data.zdroje) : novaDlazdica(definicia, '')))
  const [dl, setDl] = useState<Dlazdica>(povodna)
  const [povodnyKrok, setPovodnyKrok] = useState<Id>(miesto?.krok.id ?? (ciel.druh === 'nova' ? ciel.krokId : ''))
  const [krokId, setKrokId] = useState<Id>(povodnyKrok)
  const [zalozka, setZalozka] = useState<CastDlazdice>(ciel.druh === 'existujuca' ? (ciel.cast ?? 'zaklad') : 'zaklad')
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const [nova, setNova] = useState(ciel.druh === 'nova')
  // kolo k25 (R7): prvé pásma výkonu doplnia konfigurátoru predvolený potrebný výkon na m³ (inak by sa neuložil)
  const novaDef = useMemo(() => sVykonomNaM3(definiciaSDlazdicou(definicia, nova ? ciel : { druh: 'existujuca', id: dl.id }, dl, krokId)), [definicia, ciel, nova, dl, krokId])
  const zdroje = useMemo(() => zdrojeOverenia(data), [data])
  // chyby tejto dlaždice prvé (zmena značky sadry ukáže najprv sadru, až potom krabice, ktoré už nič neráta)
  const chyby = useMemo(
    () =>
      chybyDefinicie(novaDef, definicia, zdroje)
        .sort((a, b) => Number(b.dlazdica === dl.id) - Number(a.dlazdica === dl.id))
        .map(textChyby),
    [novaDef, definicia, zdroje, dl.id],
  )
  // parameter, ktorý po úprave mení iba názov (k23 b-B3) – upozornenie pri úprave aj veta po uložení, neblokuje
  const bezUcinku = useMemo(() => parametreBezUcinku(nova ? null : povodna, dl).map(vetaParametraBezUcinku), [nova, povodna, dl])
  const upozornenia = useMemo(() => [...upozorneniaDefinicie(novaDef, definicia, zdroje).map(textChyby), ...bezUcinku], [novaDef, definicia, zdroje, bezUcinku])
  const zmenene = nova || JSON.stringify(dl) !== JSON.stringify(povodna) || krokId !== povodnyKrok
  const krok = novaDef.kroky.find((k) => k.id === krokId)
  const sekcia = dl.sekcia ?? krok?.sekcia ?? ''
  const cena = useMemo(
    () => cenaDlazdice(dl, { ceny, prirazka: data.prirazka, texty: definicia.texty, predajZCennika: definicia.predajZCennika === true }),
    [dl, ceny, data.prirazka, definicia.texty, definicia.predajZCennika],
  )

  const ulozit = async (zavriet: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(novaDef, { oznam: `Dlaždica „${dl.nazov}“ je uložená.` })
    if (!v.ok) {
      return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    }
    if (zavriet) return onZavri()
    setPovodna(dl)
    setPovodnyKrok(krokId)
    setNova(false)
    onUlozena(dl.id)
    // k24 b-B3: ktoré zákazky si nechajú starú podobu (`podoba`)
    const zaklad = v.varovania[0] ?? ['Dlaždica je uložená.', v.podoba].filter(Boolean).join(' ')
    setHlasenie({ druh: 'ok', text: [zaklad, ...bezUcinku].join(' ') })
  }

  const odstranit = async () => {
    const odkazy = odkazyNa(definicia, dl.id)
    if (odkazy.length > 0) {
      return setHlasenie({ druh: 'chyba', text: `Dlaždicu „${povodna.nazov}“ ešte používa ${odkazy.join(', ')} – najprv ju odtiaľ odoberte.` })
    }
    // k17: iný konfigurátor z nej ráta plochy, navrhuje alebo porovnáva počty – bez nej by prestal platiť
    const zInych = odkazyZInych(data.ine, definicia.modulKod, dl.id)
    if (zInych.length > 0) return setHlasenie({ druh: 'chyba', text: `Dlaždicu „${povodna.nazov}“ používa iný konfigurátor: ${zInych.join(', ')} – najprv ju odoberte tam.` })
    const po = odstranDlazdicu(definicia, dl.id)
    const ch = chybyDefinicie(po, definicia, zdroje)
    if (ch.length > 0) return setHlasenie({ druh: 'chyba', text: textChyby(ch[0]!) })
    setHlasenie({ druh: 'pracuje', text: 'Odstraňuje sa…' })
    const v = await uloz(po, { oznam: `Dlaždica „${povodna.nazov}“ je odstránená.`, vratit: definicia })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    onZavri()
  }

  // materiál k práci nemá hlavný riadok (názov) ani odpočty – riadky materiálu a varianty s rezervou; vec bez hlavného
  // riadku nemá záložku Názov (názvy majú jej riadky) a súčasti sú „Z čoho sa skladá“
  const skupina = dl.mnozstvo.druh === 'zPrace'
  const bezHlavneho = dl.bezHlavnehoRiadku === true
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 body 6 – 8): návrhy „Naraz:“, prepojenie a vety v bloku – dlaždica z miestností
  // s kartami alebo s niečím z toho (01 – 04 záložku nemajú)
  // k17 (U4, U15, U22): aj veci a plochy práce – prepojenie a vety v bloku; v definícii kola k17 aj dlaždica z miestností
  const k17 = maPoliaK17(novaDef)
  const druh = dl.mnozstvo.druh
  const maNavrhy = dl.kartyVolieb !== undefined || dl.navrhyMiestnosti !== undefined || dl.prepojenie !== undefined || dl.poznamky !== undefined
  const navrhy =
    (druh === 'miestnosti' && (maNavrhy || k17)) || ((druh === 'kusyVMiestnostiach' || druh === 'plochyPrace') && (maNavrhy || k17))
      ? [{ kluc: 'navrhy' as const, nazov: 'Návrhy' }]
      : []
  const zalozky = skupina
    ? [
        { kluc: 'zaklad' as const, nazov: 'Základ' },
        { kluc: 'sucasti' as const, nazov: 'Riadky materiálu' },
        { kluc: 'parametre' as const, nazov: 'Varianty a rezerva' },
      ]
    : bezHlavneho
      ? [
          { kluc: 'zaklad' as const, nazov: 'Základ' },
          { kluc: 'parametre' as const, nazov: 'Parametre' },
          { kluc: 'sucasti' as const, nazov: 'Z čoho sa skladá' },
          ...navrhy,
          ...(dl.mnozstvo.druh === 'miestnosti' ? [{ kluc: 'odpocty' as const, nazov: 'Odpočty' }] : []),
        ]
      : [
          { kluc: 'zaklad' as const, nazov: 'Základ' },
          { kluc: 'nazov' as const, nazov: 'Názov' },
          { kluc: 'parametre' as const, nazov: 'Parametre' },
          { kluc: 'sucasti' as const, nazov: 'Súčasti' },
          ...navrhy,
          ...(dl.mnozstvo.druh === 'miestnosti' ? [{ kluc: 'odpocty' as const, nazov: 'Odpočty' }] : []),
        ]
  const praca = dl.mnozstvo.druh === 'zPrace' ? pracaSkupiny(data.zdroje, dl.mnozstvo) : null
  // názov položky cenníka v názve riadku mimo materiálu (05 – „Podlaha laminátová … – Kúpeľňa, WC“): položka predvolenej
  // voľby parametra kariet (inak prvého cenového), bez nej názov voľby
  const sMaterialom = dl.nazovRiadku.some((c) => typeof c === 'object' && 'material' in c)
  const materialNahladu = useMemo(() => {
    const p = dl.parametre.find((x): x is ParameterCeny => x.typ === 'cena' && x.id === dl.kartyVolieb?.parameter) ?? dl.parametre.find((x): x is ParameterCeny => x.typ === 'cena')
    const v = p ? (p.volby.find((x) => x.id === p.predvolena) ?? p.volby[0]) : undefined
    return (v?.katalog ? polozky[v.katalog]?.nazov : undefined) ?? v?.nazov ?? dl.nazov
  }, [dl, polozky])
  const aktivna = zalozky.some((z) => z.kluc === zalozka) ? zalozka : 'zaklad'
  // ukážka názvu riadku: miestnosti šablóny, kam dlaždica ide (k21 C8)
  const ukazka = useMemo<UkazkaNazvu>(() => ({ miestnosti: miestnostiNahladu(data.sablonaMiestnosti, definicia), def: novaDef }), [data.sablonaMiestnosti, definicia, novaDef])

  return (
    <PanelEditora
      nadpis={nova ? 'Nová dlaždica' : povodna.nazov}
      podnadpis={`Krok ${krok?.nazov ?? ''}${miesto?.kde === 'detaily' ? ' · detaily' : ''}`}
      tlacidlo={nova ? 'Pridať dlaždicu' : 'Uložiť dlaždicu'}
      zmenene={zmenene}
      chyby={chyby}
      upozornenia={upozornenia}
      hlasenie={hlasenie}
      onUloz={(z) => void ulozit(z)}
      onZavri={onZavri}
      rz="panel-dlazdice"
      dalsie={
        !nova && (
          <Button variant="quiet" size="md" onClick={() => void odstranit()} data-rz="odstranit-dlazdicu">
            Odstrániť<span className="sr-only"> dlaždicu</span>
          </Button>
        )
      }
    >
      <Blok nadpis="Takto ju uvidí rozpočtár">
        <NahladKarty dl={dl} cena={cena} />
        {skupina ? (
          <p className="mt-2 text-[13px] font-medium text-ink-2" data-rz="popis-skupiny">
            {praca ? (
              <>
                Ponúkne sa, keď je v zákazke práca <strong className="font-bold text-ink">{praca.dlazdica.nazov}</strong> ({praca.zdroj.nazov}). Riadky v rozpočte sú riadky materiálu.
              </>
            ) : (
              'Práca, z ktorej sa materiál ráta, už nie je – vyberte ju v Základe.'
            )}
          </p>
        ) : bezHlavneho ? (
          <p className="mt-2 text-[13px] font-medium text-ink-2" data-rz="popis-veci">
            {dl.sucasti.length > 0 ? (
              <>
                Riadky v rozpočte: <strong className="font-bold text-ink">{dl.sucasti.filter((x) => x.zapnuta).length}</strong> pri každom kuse
                {dl.sucasti.some((x) => !x.zapnuta) && `, ďalšie ${dl.sucasti.filter((x) => !x.zapnuta).length} v „Ešte sa hodí“`} – napríklad „{prikladRiadku(dl, definicia.texty, ukazka)}“.
              </>
            ) : (
              'Vec zatiaľ nemá riadky – pridajte ich v záložke Z čoho sa skladá.'
            )}
          </p>
        ) : (
          <p className="mt-2 text-[13px] font-medium text-ink-2">
            Riadok v rozpočte: <strong className="font-bold text-ink">{nahladNazvu(dl.nazovRiadku, dl, definicia.texty, {}, sMaterialom ? materialNahladu : undefined, ukazka) || '—'}</strong>
          </p>
        )}
      </Blok>
      <Zalozky nazov="Časti dlaždice" zaklad={id} zalozky={zalozky} aktivna={aktivna} onVyber={setZalozka} className="mt-5" />
      <div role="tabpanel" id={idPanelaZalozky(id, aktivna)} aria-labelledby={idZalozky(id, aktivna)} className="pt-4">
        {aktivna === 'zaklad' && <ZakladDlazdice dl={dl} zmen={setDl} def={novaDef} krokId={krokId} onKrok={setKrokId} />}
        {aktivna === 'nazov' && (
          <Blok nadpis="Názov riadku v rozpočte" popis={vetaNazvuRiadku(dl)} rz="blok-nazvu-riadku">
            <SablonaNazvu
              sablona={dl.nazovRiadku}
              onZmen={(nazovRiadku) => setDl({ ...dl, nazovRiadku })}
              dlazdica={dl}
              texty={definicia.texty}
              nahradny={dl.nazov}
              ajMaterial={sMaterialom || maKarty(definicia)}
              material={materialNahladu}
            />
          </Blok>
        )}
        {aktivna === 'parametre' && <ParametreDlazdice dl={dl} zmen={setDl} sekcia={sekcia} />}
        {aktivna === 'sucasti' && <SucastiDlazdice dl={dl} zmen={setDl} sekcia={sekcia} />}
        {aktivna === 'odpocty' && <OdpoctyDlazdice dl={dl} zmen={setDl} def={novaDef} />}
        {aktivna === 'navrhy' && <NavrhyDlazdice dl={dl} zmen={setDl} def={novaDef} />}
      </div>
    </PanelEditora>
  )
}
