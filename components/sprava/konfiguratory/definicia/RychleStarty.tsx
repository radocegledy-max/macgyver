'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { Button } from '@/components/ui/Button'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Pole, TRIEDA_POLA, TRIEDA_STITKU, VyberPola } from '@/components/ui/Pole'
import { PonukaAkcii } from '@/components/ui/PonukaAkcii'
import { type Hlasenie } from '@/components/ui/RiadokStavu'
import type { Miestnost, VypocetMiestnosti } from '@/lib/kalkulacia'
import { fcislo, plural } from '@/lib/kalkulacia/format'
import type { DefiniciaKonfiguratora, Dlazdica, HodnotaStartu, Id, RychlyStart, VyskytStartu } from '@/lib/kalkulacia/konfigurator/typy'
import { CHYBA_IKONY_STARTU, CHYBA_NAZVU_STARTU, chybyDefinicie, textChyby, upozorneniaDefinicie, zdrojeOverenia } from '@/lib/sprava/definicia/chyby'
import { kdeMiestnostiStartu, kdeStartu, kusyStartu, nastavAkVyskytu, nastavBezMiesta, nastavKusyStartu, zmenKdeMiestnosti, zmenKdeStartu, type KdeMiestnosti, type KdeStartu } from '@/lib/sprava/definicia/formular'
import { ineNahladu, miestnostiNahladu, nahladStartu, nahladVyskytuStartu, textPredpokladu, predpokladyStartu, uvodNahladu, zavisiOdPrac, zavisiOdZakazky, type NahladStartu } from '@/lib/sprava/definicia/nahlad'
import { maPoliaK17 } from '@/lib/sprava/definicia/k17'
import { textInde, textKamIdePrvyKus, textPredvolenej, textVyberu } from '@/lib/sprava/definicia/texty'
import { bezPoli, maKarty, miestoDlazdice, nahradRychlyStart, novyRychlyStart, novyVyskytStartu, odstranRychlyStart, posunRychlyStart, posunVZozname, pridajRychlyStart, vsetkyDlazdice } from '@/lib/sprava/definicia/upravy'
import { maSkupiny } from '@/lib/sprava/definicia/zdroje'
import { useEditor, useMenoZnacky } from './kontext'
import { PanelEditora } from './PanelEditora'
import { Segmented } from '@/components/ui/Segmented'
import { PodmienkaStavuEditor } from './Podmienka'
import { Blok, IkonaDlazdice, ikonyNaVyber, PoleCisla, PoleFraz, RIADOK_PANELA, TlacidlaRiadku, VyberIkony, Zaskrtni } from './prvky'
import { VyberMiestnostiEditor, zname } from './ZakladDlazdice'

/** „30 položiek · 11 479 €“ (ako karta v zákazke). */
export function textNahladu(n: NahladStartu): string {
  return `${plural(n.pocetRiadkov, 'položka', 'položky', 'položiek')} · ${fcislo(n.predaj.zaokruhlene, 0, 0)} €`
}

/** Materiál k práci: počet a suma závisia od prác zákazky – v Správe sa neukážu. */
const ZAVISI = 'Závisí od prác v zákazke'
/** Štart „Podľa zákazky“ (k17): pridá dlaždice podľa toho, čo zákazka má – v Správe sa neráta. */
const ZAVISI_ZAKAZKA = 'Závisí od zákazky – v náhľade sa neráta'

/**
 * Rýchle štarty (Správa → Dlaždice a voľby): karty ako „Začnite jedným klikom“ v zákazke s počtom riadkov a sumou na
 * miestnostiach zo šablóny; ⋯ poradie a odstránenie (oznam s Vrátiť), klik otvorí panel.
 */
export function RychleStartyEditora({ onOtvor }: { onOtvor: (id: Id | null) => void }) {
  const { definicia, data, ceny, uloz } = useEditor()
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, definicia), [data.sablonaMiestnosti, definicia])
  // výskyt „ako v prepojení“ (05): predpokladá prácu iného konfigurátora v jej predvolených miestnostiach
  const ine = useMemo(() => ineNahladu(definicia, data.ine, miestnosti, data.vypocet), [definicia, data.ine, miestnosti, data.vypocet])
  const nahlady = useMemo(
    () => Object.fromEntries(definicia.rychleStarty.map((r) => [r.id, zavisiOdPrac(definicia, r) || zavisiOdZakazky(r) ? null : nahladStartu(definicia, r, { ceny, prirazka: data.prirazka, miestnosti, vypocet: data.vypocet, ine: ine.ine })])),
    [definicia, ceny, data.prirazka, data.vypocet, miestnosti, ine],
  )
  const plocha = miestnosti.length
  const zavisia = definicia.rychleStarty.filter((r) => zavisiOdPrac(definicia, r)).length
  const popis =
    zavisia > 0 && zavisia === definicia.rychleStarty.length
      ? '„Začnite jedným klikom“ v zákazke – materiál k prácam naraz. Počet položiek a suma závisia od prác v zákazke – ukážu sa až tam.'
      : `„Začnite jedným klikom“ v zákazke – výber dlaždíc naraz. Počet položiek a suma sú na ${plural(plocha, 'miestnosti', 'miestnostiach', 'miestnostiach')} zo šablóny (Správa › Jednotky a miestnosti)${zavisia > 0 ? '; materiál k práci závisí od prác v zákazke' : ''}.`
  return (
    <BoxCasti
      nadpis="Rýchle štarty"
      popis={popis}
      data-rz="rychle-starty"
    >
      <TeloBoxu>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Rýchle štarty">
          {definicia.rychleStarty.map((r, i) => {
            const n = nahlady[r.id] as NahladStartu | null
            // k24 b-C4: čo štart podľa iného konfigurátora predpokladá – pod jeho kartou, celé vety
            const predpoklady = predpokladyStartu(definicia, r, ine.predpoklady)
            return (
              <li key={r.id} data-start={r.nazov}>
                <div className="relative">
                  <button type="button" aria-haspopup="dialog" onClick={() => onOtvor(r.id)} className="flex min-h-[76px] w-full items-center gap-3.5 rounded-card border border-line bg-card py-3 pl-3.5 pr-14 text-left transition-colors duration-150 hover:border-accent">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                      <IkonaDlazdice ikona={r.ikona} size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-tight text-ink">
                        <span className="sr-only">Upraviť rýchly štart </span>
                        {r.nazov}
                      </span>
                      <span className="mt-0.5 block text-sm font-medium text-ink-2 num" data-rz="nahlad-startu">
                        {n ? textNahladu(n) : zavisiOdZakazky(r) ? ZAVISI_ZAKAZKA : ZAVISI}
                        {n && n.bezCeny > 0 && ` · ${n.bezCeny} bez ceny`}
                      </span>
                    </span>
                  </button>
                  <span className="absolute inset-y-0 right-2 flex items-center">
                    <PonukaAkcii
                      nazov={`Ďalšie akcie – ${r.nazov}`}
                      polozky={[
                        { text: 'Upraviť', onClick: () => onOtvor(r.id) },
                        { text: 'Posunúť vyššie', disabled: i === 0, onClick: () => void posun(r, -1) },
                        { text: 'Posunúť nižšie', disabled: i === definicia.rychleStarty.length - 1, onClick: () => void posun(r, 1) },
                        { druh: 'oddelovac' },
                        { text: 'Odstrániť', nebezpecna: true, onClick: () => void uloz(odstranRychlyStart(definicia, r.id), { oznam: `Rýchly štart „${r.nazov}“ je odstránený.`, vratit: definicia }) },
                      ]}
                    />
                  </span>
                </div>
                {predpoklady.length > 0 && (
                  <ul className="mt-1.5 grid gap-1 pl-1 text-[13px] font-medium text-ink-2" aria-label={`Čo predpokladá štart ${r.nazov}`} data-rz="predpoklady-startu">
                    {predpoklady.map((p) => (
                      <li key={`${p.modul}:${p.dlazdicaId}`} className="flex gap-1.5">
                        <span aria-hidden="true">·</span>
                        <span className="min-w-0">{textPredpokladu(p)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
          <li>
            <button type="button" aria-haspopup="dialog" onClick={() => onOtvor(null)} className="flex min-h-[76px] w-full items-center gap-3.5 rounded-card border border-dashed border-ramik-2 bg-card px-3.5 py-3 text-left text-accent-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft" data-rz="novy-start">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft">
                <Icon name="plus" size={20} />
              </span>
              <span className="text-[15px] font-extrabold">Nový rýchly štart</span>
            </button>
          </li>
        </ul>
      </TeloBoxu>
    </BoxCasti>
  )

  async function posun(r: RychlyStart, smer: -1 | 1) {
    const novy = posunRychlyStart(definicia, r.id, smer)
    if (novy) await uloz(novy, { oznam: `Rýchly štart „${r.nazov}“ je ${smer < 0 ? 'vyššie' : 'nižšie'}.` })
  }
}

/** Hodnoty parametrov dlaždice vo výskyte štartu (voľba, zaškrtnutie, číslo alebo dlhšia strana miestnosti, text, farba). */
function ParametreVyskytu({ dl, hodnoty, onZmen, bezParametra }: { dl: Dlazdica; hodnoty: Record<Id, HodnotaStartu>; onZmen: (h: Record<Id, HodnotaStartu>) => void; bezParametra?: Id }) {
  const nastav = (pid: Id, h: HodnotaStartu | undefined) => {
    const x = { ...hodnoty }
    if (h === undefined) delete x[pid]
    else x[pid] = h
    onZmen(x)
  }
  if (dl.parametre.length === 0) return null
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {dl.parametre.map((p) => {
        // výrobok „ako v prepojení“ určí iný konfigurátor (05) – voľba sa tu nevyberá
        if (p.id === bezParametra) return null
        const h = hodnoty[p.id]
        if ('volby' in p) {
          return (
            <VyberPola key={p.id} popis={p.nazov} value={typeof h === 'string' ? h : ''} onChange={(e) => nastav(p.id, e.currentTarget.value || undefined)}>
              <option value="">{textPredvolenej(p)}</option>
              {p.volby.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nazov}
                </option>
              ))}
            </VyberPola>
          )
        }
        if (p.typ === 'prepinac') {
          return (
            <VyberPola key={p.id} popis={p.nazov} value={h === true ? 'ano' : h === false ? 'nie' : ''} onChange={(e) => nastav(p.id, e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'ano')}>
              <option value="">{textPredvolenej(p)}</option>
              <option value="ano">áno</option>
              <option value="nie">nie</option>
            </VyberPola>
          )
        }
        if (p.typ === 'cislo') {
          const zMiestnosti = typeof h === 'object'
          return (
            <div key={p.id} className="sm:col-span-2">
              <Zaskrtni popis={`${p.nazov} = dlhšia strana miestnosti`} checked={zMiestnosti} onZmen={(x) => nastav(p.id, x ? { z: 'dlhsiaStranaMiestnosti' } : undefined)} />
              {!zMiestnosti && <PoleCisla popis={p.nazov} hodnota={typeof h === 'string' ? h : null} prazdne onZmen={(x) => nastav(p.id, x ?? undefined)} jednotka={p.jednotka} placeholder={textPredvolenej(p)} className="max-w-48" />}
            </div>
          )
        }
        if (p.typ === 'farba') {
          return (
            <label key={p.id} className={cx('grid gap-1.5', TRIEDA_STITKU)}>
              {p.nazov}
              <input type="color" value={typeof h === 'string' ? h : p.predvolena} onChange={(e) => nastav(p.id, e.currentTarget.value.toUpperCase())} className={cx(TRIEDA_POLA, 'w-24 p-1')} />
            </label>
          )
        }
        return <Pole key={p.id} popis={p.nazov} value={typeof h === 'string' ? h : ''} onChange={(e) => nastav(p.id, e.currentTarget.value || undefined)} />
      })}
    </div>
  )
}

/**
 * Telo výskytu štartu (rýchly štart, odporúčanie „Čo pridá“): miestnosti pri dlaždici z miestností, voľby parametrov,
 * kusy pri kusovej dlaždici; pri veci (kusy po miestnostiach) „Kde“ – ako pri dlaždici, podľa návrhu alebo vybrané
 * miestnosti s počtom kusov v každej – a náhľad, kam a koľko kusov by išlo na miestnostiach zo šablóny.
 */
export function TeloVyskytuStartu({
  v,
  dl,
  def,
  onZmen,
  miestnosti,
  vypocet,
}: {
  v: VyskytStartu
  dl: Dlazdica
  def: DefiniciaKonfiguratora
  onZmen: (v: VyskytStartu) => void
  miestnosti: readonly Miestnost[]
  vypocet: VypocetMiestnosti
}) {
  const { data } = useEditor()
  const meno = useMenoZnacky()
  const navrhy = zname(def, data.sablonaMiestnosti)
  const kusyV = dl.mnozstvo.druh === 'kusyVMiestnostiach' ? dl.mnozstvo : null
  const kde = kdeStartu(v)
  const nahlad = useMemo(() => (kusyV ? nahladVyskytuStartu(def, v, { miestnosti, vypocet }) : null), [kusyV, def, v, miestnosti, vypocet])
  const zvycajne = dl.zvycajne !== undefined || kde === 'zvycajne'
  // 05 (docs/KONFIGURATOR-PODLAHA.md §6.2 bod 9): dlaždica z miestností s prepojením alebo v definícii s kartami –
  // „Kde“ ako pri dlaždici / vybrané (s „okrem“) / ako v inom konfigurátore; 01 ostáva so zaškrtnutím
  const podlahove = dl.mnozstvo.druh === 'miestnosti' && (dl.prepojenie !== undefined || maKarty(def) || v.podlaPrepojenia === true)
  const kdeM = kdeMiestnostiStartu(v)
  const ina = dl.prepojenie ? data.ine.find((x) => x.kod === dl.prepojenie?.modul) : undefined
  // vec „ako v inom konfigurátore“ (k17 U4 – svietidlá podľa elektroinštalácie, umývadlá podľa zdravotechniky): kusy
  // a miestnosti z prepojenia dlaždice
  const vecZPrepojenia = kusyV !== null && v.podlaPrepojenia === true
  const napovedaKde = vecZPrepojenia
    ? `Kusy a miestnosti podľa ${ina ? `konfigurátora ${ina.nazov}` : 'iného konfigurátora'} – kde je tam vec, tam sa pridá aj tu. V zákazke bez nej sa nepridá nič (veta, keď štart nemá kam).`
    : kde === 'predvolene' && kusyV
      ? `Ako pri dlaždici: ${textKamIdePrvyKus(kusyV.predvolene, textInde(def.texty), data.sablonaMiestnosti, meno)}.`
      : kde === 'navrh'
        ? 'Kusy do miestností podľa návrhu dlaždice – v zákazke bez takej miestnosti sa vec nepridá.'
        : kde === 'zvycajne'
          ? 'V každej miestnosti toľko kusov, koľko hovoria zvyčajné počty kroku (kuchyňa 7 zásuviek, izba 4 …); miestnosti s 0 sa vynechajú.'
          : 'V každej vybranej miestnosti zákazky rovnaký počet kusov.'
  return (
    <div className="mt-2 grid gap-2" data-rz="telo-vyskytu">
      {dl.mnozstvo.druh === 'miestnosti' && !podlahove && (
        <>
          <Zaskrtni popis="Miestnosti ako pri dlaždici" napoveda={dl.mnozstvo.predvoleneMiestnosti ? `Teraz: ${textVyberu(dl.mnozstvo.predvoleneMiestnosti, meno)}.` : undefined} checked={v.miestnosti === null} onZmen={(x) => onZmen({ ...v, miestnosti: x ? null : { druh: 'vsetky' } })} />
          {v.miestnosti && <VyberMiestnostiEditor popis="Miestnosti výskytu" hodnota={v.miestnosti} onZmen={(m) => onZmen({ ...v, miestnosti: m })} navrhy={navrhy} sPrvou />}
        </>
      )}
      {dl.mnozstvo.druh === 'miestnosti' && podlahove && (
        <div className="grid gap-2" data-rz="kde-miestnosti">
          <VyberPola
            popis="Kde"
            value={kdeM}
            onChange={(e) => onZmen(zmenKdeMiestnosti(v, e.currentTarget.value as KdeMiestnosti, dl, navrhy))}
            napoveda={
              kdeM === 'prepojenie'
                ? `Miestnosti a výrobok podľa ${ina ? `konfigurátora ${ina.nazov}` : 'iného konfigurátora'} – za každý navrhnutý výrobok jedna podlaha. V zákazke bez takej práce sa nepridá nič (veta, keď štart nemá kam).`
                : kdeM === 'predvolene'
                  ? `Ako pri dlaždici: ${textVyberu(dl.mnozstvo.predvoleneMiestnosti, meno)}.`
                  : 'Miestnosti zákazky podľa značiek zo šablóny – napríklad izby bez kúpeľne a kuchyne.'
            }
            data-rz="kde-vyskytu-miestnosti"
          >
            <option value="predvolene">Ako pri dlaždici</option>
            <option value="vybrane">Vybrané miestnosti</option>
            {(dl.prepojenie || kdeM === 'prepojenie') && <option value="prepojenie">Ako v {ina ? `konfigurátore ${ina.nazov}` : 'inom konfigurátore'}</option>}
          </VyberPola>
          {kdeM === 'vybrane' && v.miestnosti && <VyberMiestnostiEditor popis="Miestnosti výskytu" hodnota={v.miestnosti} onZmen={(m) => onZmen({ ...v, miestnosti: m })} navrhy={navrhy} sPrvou sOkrem />}
        </div>
      )}
      {kusyV && (
        <div className="grid gap-2" data-rz="kde-vyskytu">
          <VyberPola
            popis="Kde"
            value={vecZPrepojenia ? 'prepojenie' : kde}
            onChange={(e) => {
              const x = e.currentTarget.value
              if (x === 'prepojenie') return onZmen({ ...zmenKdeMiestnosti(v, 'prepojenie', dl, navrhy), mnozstvo: null })
              // vybrané miestnosti začnú značkou, kam ide prvý kus (WC → wc), inak prvou známou
              const prve = kusyV.predvolene.flatMap((k) => ('znacka' in k ? [k.znacka] : []))
              onZmen(zmenKdeStartu(bezPoli(v, 'podlaPrepojenia'), x as KdeStartu, [...prve, ...navrhy]))
            }}
            napoveda={napovedaKde}
            data-rz="kde-vyskytu-veci"
          >
            <option value="predvolene">Ako pri dlaždici (kam ide prvý kus)</option>
            {(dl.navrhMnozstva || kde === 'navrh') && <option value="navrh">Podľa návrhu – {dl.navrhMnozstva?.text ?? 'dlaždica návrh nemá'}</option>}
            <option value="vybrane">Vybrané miestnosti</option>
            {zvycajne && <option value="zvycajne">Podľa zvyčajných počtov</option>}
            {(dl.prepojenie || vecZPrepojenia) && <option value="prepojenie">Ako v {ina ? `konfigurátore ${ina.nazov}` : 'inom konfigurátore'}</option>}
          </VyberPola>
          {!vecZPrepojenia && kde === 'vybrane' && v.miestnosti && <VyberMiestnostiEditor popis="Miestnosti" hodnota={v.miestnosti} onZmen={(m) => onZmen({ ...v, miestnosti: m })} navrhy={navrhy} sPrvou />}
          {!vecZPrepojenia && kde === 'zvycajne' && (
            <div className="grid gap-2" data-rz="zvycajne-kde">
              <Segmented
                label="V ktorých miestnostiach"
                value={v.miestnosti === null ? 'vsetky' : 'vybrane'}
                onChange={(x) => onZmen({ ...v, miestnosti: x === 'vsetky' ? null : { druh: 'soZnackou', znacky: [navrhy[0] ?? 'kuchyna'] } })}
                options={[
                  { value: 'vsetky', label: 'Vo všetkých' },
                  { value: 'vybrane', label: 'Iba vo vybraných' },
                ]}
                className="max-w-sm"
              />
              {v.miestnosti && <VyberMiestnostiEditor popis="Miestnosti" hodnota={v.miestnosti} onZmen={(m) => onZmen({ ...v, miestnosti: m })} navrhy={navrhy} sPrvou />}
            </div>
          )}
          {!vecZPrepojenia && kde !== 'navrh' && kde !== 'zvycajne' && (
            <PoleCisla
              popis={kde === 'vybrane' ? 'Kusov v každej' : 'Koľko kusov'}
              hodnota={kusyStartu(v)}
              onZmen={(x) => x !== null && onZmen(nastavKusyStartu(v, x))}
              miest={0}
              className="max-w-40"
              rz="kusy-vyskytu"
            />
          )}
          {nahlad && !vecZPrepojenia && (
            <p className="rounded-xl bg-card-2 px-3 py-2 text-[13px] font-medium text-ink-2" data-rz="nahlad-vyskytu">
              {nahlad.kusy !== null ? (
                <>
                  Na šablóne miestností: <strong className="font-bold text-ink num">{fcislo(nahlad.kusy, 0, 0)} ks</strong> – {nahlad.kde}
                </>
              ) : (
                'Na miestnostiach zo šablóny by sa vec nepridala – žiadna miestnosť nespĺňa výber (v zákazke s inými miestnosťami áno).'
              )}
            </p>
          )}
        </div>
      )}
      <ParametreVyskytu dl={dl} hodnoty={v.parametre} onZmen={(parametre) => onZmen({ ...v, parametre })} bezParametra={(kdeM === 'prepojenie' && dl.mnozstvo.druh === 'miestnosti') || vecZPrepojenia ? dl.prepojenie?.parameter : undefined} />
      {dl.mnozstvo.druh === 'kusy' && (
        <div className="flex flex-wrap items-end gap-2">
          <VyberPola
            popis="Kusy"
            value={v.mnozstvo?.druh ?? ''}
            onChange={(e) => {
              const x = e.currentTarget.value
              onZmen({ ...v, mnozstvo: x === 'pevne' ? { druh: 'pevne', hodnota: '1' } : x === 'navrh' ? { druh: 'navrh' } : null })
            }}
            className="min-w-0 basis-48"
          >
            <option value="">predvolené ({dl.mnozstvo.predvolene})</option>
            <option value="pevne">pevný počet</option>
            {dl.navrhMnozstva && <option value="navrh">{dl.navrhMnozstva.text}</option>}
          </VyberPola>
          {v.mnozstvo?.druh === 'pevne' && <PoleCisla popis="Počet" hodnota={v.mnozstvo.hodnota} onZmen={(x) => x !== null && onZmen({ ...v, mnozstvo: { druh: 'pevne', hodnota: x } })} className="w-32" />}
        </div>
      )}
    </div>
  )
}

/** Panel rýchleho štartu: názov, ikona, výskyty (dlaždica, miestnosti, parametre, kusy) a náhľad počtu a sumy. */
export function PanelRychlehoStartu({ id, onZavri }: { id: Id | null; onZavri: () => void }) {
  const router = useRouter()
  const { definicia, data, ceny, uloz } = useEditor()
  const existujuci = id ? definicia.rychleStarty.find((r) => r.id === id) : undefined
  // nový štart bez predvoleného názvu a ikony – oboje povinné (k22 R7, k23 b-C4)
  const [povodny, setPovodny] = useState<RychlyStart>(() => existujuci ?? { ...novyRychlyStart(definicia, ''), ikona: '' })
  const [start, setStart] = useState<RychlyStart>(povodny)
  const [novy, setNovy] = useState(!existujuci)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(null)
  const novaDef = useMemo(() => (novy ? pridajRychlyStart(definicia, start) : nahradRychlyStart(definicia, start)), [definicia, start, novy])
  const dlazdice = vsetkyDlazdice(definicia)
  const chyby = useMemo(() => chybyDefinicie(novaDef, definicia, zdrojeOverenia(data)).map(textChyby), [novaDef, definicia, data])
  const upozornenia = useMemo(() => upozorneniaDefinicie(novaDef, definicia, zdrojeOverenia(data)).map(textChyby), [novaDef, definicia, data])
  // „Pridať iba keď …“ a „Veta, keď štart nemá kam“ – definícia s mriežkou (04) alebo štart, ktorý ich už má / vkladá
  // do vybraných miestností či podľa zvyčajných počtov; 01 – 03 ich nevidia
  const sMriezkou = definicia.kroky.some((k) => k.zobrazenie === 'mriezka')
  const sVetouBezMiesta = start.bezMiesta !== undefined || start.vyskyty.some((v) => v.miestnosti !== null || v.mnozstvo?.druh === 'zvycajne' || v.podlaPrepojenia === true)
  const miestnosti = useMemo(() => miestnostiNahladu(data.sablonaMiestnosti, definicia), [data.sablonaMiestnosti, definicia])
  const zavisi = zavisiOdPrac(novaDef, start)
  const podlaZakazky = zavisiOdZakazky(start)
  // k17 (U11, U18): frázy štartu a „Podľa zákazky“ – podľa tvaru definície (dlaždica s väzbou na zákazku)
  const k17 = maPoliaK17(novaDef)
  const sVazbou = dlazdice.some((x) => x.dlazdica.kZakazke !== undefined)
  const ine = useMemo(() => ineNahladu(novaDef, data.ine, miestnosti, data.vypocet), [novaDef, data.ine, miestnosti, data.vypocet])
  const podlaPrepojenia = start.vyskyty.some((v) => v.podlaPrepojenia === true)
  const nahlad = useMemo(
    () => (chyby.length || zavisi || podlaZakazky ? null : nahladStartu(novaDef, start, { ceny, prirazka: data.prirazka, miestnosti, vypocet: data.vypocet, ine: ine.ine })),
    [chyby.length, zavisi, podlaZakazky, novaDef, start, ceny, data.prirazka, data.vypocet, miestnosti, ine],
  )
  const kVsetkym = start.vsetkyZPrace !== undefined
  const zmenene = novy || JSON.stringify(start) !== JSON.stringify(povodny)
  const zmenVyskyt = (i: number, v: VyskytStartu) => setStart({ ...start, vyskyty: start.vyskyty.map((x, j) => (j === i ? v : x)) })

  const ulozit = async (zavriet: boolean) => {
    setHlasenie({ druh: 'pracuje', text: 'Ukladá sa…' })
    const v = await uloz(novaDef, { oznam: `Rýchly štart „${start.nazov}“ je uložený.` })
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava, akcia: v.konflikt ? { text: 'Načítať znova', onClick: () => router.refresh() } : undefined })
    if (zavriet) return onZavri()
    setPovodny(start)
    setNovy(false)
    setHlasenie({ druh: 'ok', text: 'Rýchly štart je uložený.' })
  }

  return (
    <PanelEditora
      nadpis={novy ? 'Nový rýchly štart' : povodny.nazov}
      podnadpis={kVsetkym ? 'Rýchly štart pridá v zákazke materiál k prácam, ktoré v nej sú.' : podlaZakazky ? 'Rýchly štart pridá v zákazke dlaždice, ktoré sa hodia k tomu, čo zákazka má.' : 'Rýchly štart pridá v zákazke tieto výskyty – ponúka sa, kým v konfigurátore nič nie je.'}
      tlacidlo={novy ? 'Pridať rýchly štart' : 'Uložiť rýchly štart'}
      zmenene={zmenene}
      chyby={chyby}
      upozornenia={upozornenia}
      hlasenie={hlasenie}
      onUloz={(z) => void ulozit(z)}
      onZavri={onZavri}
      rz="panel-startu"
      dalsie={
        !novy && (
          <Button
            variant="quiet"
            size="md"
            onClick={async () => {
              const v = await uloz(odstranRychlyStart(definicia, start.id), { oznam: `Rýchly štart „${povodny.nazov}“ je odstránený.`, vratit: definicia })
              if (v.ok) onZavri()
              else setHlasenie({ druh: 'chyba', text: v.sprava })
            }}
          >
            Odstrániť<span className="sr-only"> rýchly štart</span>
          </Button>
        )
      }
    >
      <Blok nadpis="Náhľad">
        <p className="rounded-xl bg-card-2 px-3 py-2.5 text-sm font-medium text-ink-2" data-rz="nahlad-startu-panel">
          {nahlad ? (
            <>
              <strong className="font-bold text-ink num">{textNahladu(nahlad)}</strong> bez DPH
              {nahlad.bezCeny > 0 && ` · ${nahlad.bezCeny} bez ceny`} · {uvodNahladu(data.sablonaMiestnosti, miestnosti.length).replace(/^./, (c) => c.toLowerCase())}
              {podlaPrepojenia && ine.predpoklady.length > 0 && <span className="mt-1 block" data-rz="predpoklad-startu">{ine.predpoklady.map(textPredpokladu).join(' ')}</span>}
              {podlaPrepojenia && ine.predpoklady.length === 0 && <span className="mt-1 block">Iný konfigurátor, z ktorého sa navrhuje, v Správe nie je – štart by nepridal nič.</span>}
            </>
          ) : podlaZakazky ? (
            <>
              <strong className="font-bold text-ink">{ZAVISI_ZAKAZKA}</strong> – štart pridá dlaždice, ktoré sa hodia k tomu, čo zákazka má (Kedy sa hodí k zákazke pri dlaždici).
            </>
          ) : zavisi ? (
            <>
              <strong className="font-bold text-ink">{ZAVISI}</strong> – {start.vyskyty.some((v) => miestoDlazdice(definicia, v.dlazdica)?.dlazdica.mnozstvo.druh === 'plochyPrace') ? 'výrobok sa pridá na plochy práce, ktoré v nej sú' : 'materiál sa pridá k prácam, ktoré v nej sú'}, s cenami z cenníka.
            </>
          ) : (
            'Náhľad sa ukáže po oprave chýb.'
          )}
        </p>
      </Blok>
      <Blok nadpis="Rýchly štart">
        <div className="grid gap-3">
          <Pole
            popis="Názov"
            value={start.nazov}
            maxLength={120}
            onChange={(e) => setStart({ ...start, nazov: e.currentTarget.value })}
            chyba={start.nazov.trim() === '' ? CHYBA_NAZVU_STARTU : undefined}
            placeholder="napr. Osvieženie bytu"
            data-autofocus=""
          />
          <VyberIkony
            ikona={start.ikona}
            ikony={ikonyNaVyber([...definicia.rychleStarty.map((r) => r.ikona), ...dlazdice.map((x) => x.dlazdica.ikona)])}
            onZmen={(ikona) => setStart({ ...start, ikona })}
            chyba={start.ikona === '' ? CHYBA_IKONY_STARTU : undefined}
          />
          {sVetouBezMiesta && (
            <Pole
              popis="Veta, keď štart nemá kam"
              value={start.bezMiesta ?? ''}
              maxLength={120}
              placeholder="Najprv pridajte miestnosť …"
              onChange={(e) => setStart(nastavBezMiesta(start, e.currentTarget.value))}
              napoveda="Keď zákazka nemá miestnosť, do ktorej by štart niečo pridal, karta je stíšená s touto vetou – napríklad „Zákazka nemá kuchyňu.“"
              data-rz="veta-bez-miesta"
            />
          )}
          {(k17 || start.frazy !== undefined) && (
            <PoleFraz
              popis="Frázy pre agenta (nepovinné)"
              hodnota={start.frazy ?? []}
              onZmen={(f) => setStart(f.length > 0 ? { ...start, frazy: f } : bezPoli(start, 'frazy'))}
              placeholder="napr. kúpeľňa so sprchou"
              napoveda="Keď rozpočtár agentovi napíše túto frázu, spraví sa to isté ako klik na štart. Oddeľte čiarkou; agent porovnáva bez diakritiky."
              rz="frazy-startu"
            />
          )}
        </div>
      </Blok>
      {(sVazbou || podlaZakazky) && (
        <Blok nadpis="Podľa zákazky" rz="podla-zakazky">
          <Zaskrtni
            popis="Pridať, čo sa hodí k zákazke"
            napoveda="Štart nemá vlastné výskyty – pridá každú dlaždicu, ktorá sa hodí k tomu, čo zákazka má (pri dlaždici „Kedy sa hodí k zákazke“). Napríklad réžia podľa toho, či sú v zákazke okná a obklady."
            checked={podlaZakazky}
            onZmen={(x) => setStart(x ? { ...bezPoli(start, 'vsetkyZPrace'), vyskyty: [], podlaZakazky: true } : bezPoli(start, 'podlaZakazky'))}
            rz="podla-zakazky-zaskrtnutie"
          />
        </Blok>
      )}
      {(maSkupiny(definicia) || kVsetkym) && (
        <Blok nadpis="Materiál ku všetkým prácam" rz="k-vsetkym-pracam">
          <Zaskrtni
            popis="Materiál ku všetkým prácam"
            napoveda="V zákazke pridá materiál ku každej práci, ktorá v nej je – namiesto výberu dlaždíc nižšie."
            checked={kVsetkym}
            onZmen={(x) => {
              if (x) setStart({ ...start, vsetkyZPrace: { znacka: null }, vyskyty: [] })
              else setStart(bezPoli(start, 'vsetkyZPrace'))
            }}
            rz="vsetky-z-prace"
          />
          {kVsetkym && (
            <Zaskrtni
              popis="Iba lepidlá, hmoty a farby"
              napoveda="Pridá iba riadky so značkou „lepidlá, hmoty a farby“; ostatné ostanú vypnuté a materiál bez takého riadku sa nepridá."
              checked={start.vsetkyZPrace?.znacka != null}
              onZmen={(x) => setStart({ ...start, vsetkyZPrace: { znacka: x ? 'hmota' : null } })}
              rz="iba-hmoty"
            />
          )}
        </Blok>
      )}
      {!kVsetkym && !podlaZakazky && (
        <Blok nadpis={`Výskyty (${start.vyskyty.length})`} popis="Každý výskyt zapne dlaždicu s miestnosťami a voľbami – dlaždica môže byť aj viackrát (dve maľby)." rz="vyskyty-startu">
          <ol className="grid gap-2" aria-label="Výskyty rýchleho štartu">
            {start.vyskyty.map((v, i) => {
              const m = miestoDlazdice(definicia, v.dlazdica)
              const dl = m?.dlazdica
              return (
                <li key={i} className={RIADOK_PANELA} data-vyskyt={dl?.nazov ?? ''}>
                  <div className="flex items-end gap-1">
                    <VyberPola popis={`${i + 1}. dlaždica`} value={v.dlazdica} onChange={(e) => zmenVyskyt(i, novyVyskytStartu(e.currentTarget.value))} className="min-w-0 flex-1">
                      {!dl && <option value={v.dlazdica}>dlaždica, ktorá už nie je</option>}
                      {definicia.kroky.map((k) => (
                        <optgroup key={k.id} label={k.nazov}>
                          {[...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.nazov}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </VyberPola>
                    <TlacidlaRiadku
                      nazov={`výskyt ${dl?.nazov ?? i + 1}`}
                      prvy={i === 0}
                      posledny={i === start.vyskyty.length - 1}
                      onPosun={(smer) => {
                        const vyskyty = posunVZozname(start.vyskyty, i, smer)
                        if (vyskyty) setStart({ ...start, vyskyty })
                      }}
                      onOdober={() => setStart({ ...start, vyskyty: start.vyskyty.filter((_, j) => j !== i) })}
                    />
                  </div>
                  {dl && <TeloVyskytuStartu v={v} dl={dl} def={definicia} onZmen={(x) => zmenVyskyt(i, x)} miestnosti={miestnosti} vypocet={data.vypocet} />}
                  {dl && (sMriezkou || v.ak !== undefined) && <PodmienkaVyskytuStartu v={v} def={definicia} start={start} onZmen={(x) => zmenVyskyt(i, x)} />}
                </li>
              )
            })}
          </ol>
          <label className="mt-3 grid max-w-sm gap-1.5">
            <span className={TRIEDA_STITKU}>Pridať výskyt dlaždice</span>
            <select
              value=""
              onChange={(e) => e.currentTarget.value && setStart({ ...start, vyskyty: [...start.vyskyty, novyVyskytStartu(e.currentTarget.value)] })}
              className={TRIEDA_POLA}
              data-rz="pridat-vyskyt"
            >
              <option value="">+ Vyberte dlaždicu…</option>
              {definicia.kroky.map((k) => (
                <optgroup key={k.id} label={k.nazov}>
                  {[...k.dlazdice, ...(k.detaily?.dlazdice ?? [])].map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nazov}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </Blok>
      )}
    </PanelEditora>
  )
}

/**
 * Výskyt štartu → **„Pridať iba keď …“** (`VyskytStartu.ak`, docs/KONFIGURATOR-ELEKTROINSTALACIA.md §6 bod 6): výskyt
 * sa vloží, iba keď podmienka platí nad tým, čo zákazka so štartom má – skrinka pre dátové rozvody iba pri internete,
 * trojfázový prívod iba pri doske.
 */
function PodmienkaVyskytuStartu({ v, def, start, onZmen }: { v: VyskytStartu; def: DefiniciaKonfiguratora; start: RychlyStart; onZmen: (v: VyskytStartu) => void }) {
  const ina = start.vyskyty.find((x) => x.dlazdica !== v.dlazdica)?.dlazdica ?? vsetkyDlazdice(def).find((x) => x.dlazdica.id !== v.dlazdica)?.dlazdica.id ?? v.dlazdica
  return (
    <div className="mt-2 border-t border-line-2 pt-2" data-rz="iba-ked-vyskyt">
      <Zaskrtni
        popis="Pridať iba keď …"
        napoveda="Napríklad skrinku pre dátové rozvody iba pri internete. Platí nad tým, čo štart pridá, aj nad tým, čo už zákazka má."
        checked={v.ak !== undefined}
        onZmen={(x) => onZmen(nastavAkVyskytu(v, x ? { dlazdica: ina } : null))}
        rz="iba-ked-zaskrtnutie"
      />
      {v.ak && <PodmienkaStavuEditor hodnota={v.ak} onZmen={(ak) => onZmen(nastavAkVyskytu(v, ak))} def={def} predvolene={{ druh: 'dlazdica', id: ina }} />}
    </div>
  )
}
