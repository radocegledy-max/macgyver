'use client'

import Link from 'next/link'
import { useId, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { Icon } from '@/components/ui/Icon'
import type { Cislo, Polozka, VyhodnoteneVymery, VysledokPolozky } from '@/lib/kalkulacia'
import { jednotkaNovejVymery } from '@/lib/cennik/polozka'
import { moznostiVazby, sekcieNaPresun, upozornenieMj } from '@/lib/konfigurator/detail'
import { infoVazby, jeGenerovany, ukazovateleDetailu } from '@/lib/konfigurator/riadok'
import { cisloKonfiguratora } from '@/lib/konfigurator/skladanie'
import { popisPola, upravitelnePolia, type PoleUdaja } from '@/lib/konfigurator/udaje'
import { TRASY } from '@/lib/moduly'
import { nastavVazbuPolozky, odstranPolozku, presunPolozku, upravPolozku, upravUdajPolozky } from '@/lib/operacie'
import { useObchod, useRozpocet } from '@/lib/store/react'
import { oznamCitacke } from './oznamenie'
import { Pole, PoleTextu } from './Pole'
import { PriceModeEditor } from './PriceModeEditor'
import { ATRIBUT_TLACIDLA_DETAILU, useKonfigurator } from './KonfiguratorKontext'
import { useSkokNaCiel } from './useSkokNaCiel'
import { useDataVyberu } from './vyber/DataVyberu'

const TEXTOVE_POLE = 'mt-1 h-11 w-full rounded-xl bg-card px-3 text-[14px] ramik-pola read-only:bg-card-2 read-only:shadow-none'
/** popis (pri Oknách a Svietidlách desiatky riadkov): výška podľa textu, Enter = nový riadok ako v Poznámkach */
const VIACRIADKOVE_POLE =
  'mt-1 block max-h-72 min-h-11 w-full resize-none rounded-xl bg-card px-3 py-2.5 text-[14px] leading-5 ramik-pola field-sizing-content read-only:bg-card-2 read-only:shadow-none'
/** natívny výber v tvare polí detailu */
/** natívny výber vo vzhľade `VyberPola` (components/ui/Pole): rámik poľa, vlastná šípka – obal `ObalVyberu` */
const VYBER = 'h-11 w-full min-w-0 appearance-none rounded-xl bg-card pl-3 pr-10 text-[14px] ramik-pola'

/** Obal výberu so šípkou ako `VyberPola` (jedna šípka výberu v celej aplikácii). */
function ObalVyberu({ children }: { children: ReactNode }) {
  return (
    <span className="relative mt-1 flex items-center">
      {children}
      <Icon name="dole" className="pointer-events-none absolute right-3 text-ink-2" />
    </span>
  )
}
const POPIS = 'block text-[13px] font-bold text-ink'
/** najdlhšia poznámka (ako v schéme položky) */
const MAX_POZNAMKY = 4000
/** rýchle prepínanie väzby (šípky v zatvorenom výbere) = jeden krok Späť */
const ZNACKA_VAZBY = 'vazba:'

export type ItemDetailProps = {
  polozka: Polozka
  vysledok: VysledokPolozky
  prirazkaModulu: Cislo
  /** vyhodnotené výmery zákazky (engine) – hodnoty vo výbere väzby */
  vymery: VyhodnoteneVymery
  nazovVymery: (kod: string) => string
  /**
   * Kam dať focus po „Odstrániť položku“ (skladanie: zaškrtnutie riadku položky cenníka). Bez neho ďalší riadok sekcie, za
   * poslednou „Pridať položku“ (Tabuľka).
   */
  poOdstraneni?: () => void
  /**
   * `dialog` = Podrobnosti položky v dialógu skladania (editor ceny nad poľami, bez vlastnej plochy, „Odobrať
   * z ponuky“). Predvolene detail riadku Tabuľky (vedľa seba od 1 024 px, Main:538–569).
   */
  rozlozenie?: 'riadok' | 'dialog'
}

/**
 * Detail riadku (Main:538–569): vľavo editor režimu ceny, vpravo Výkres, Dodávateľ, Poznámka (interná) a veta o väzbe.
 * `@lap` 2 stĺpce 6fr / 5fr. Nová položka (R23) má navyše pole Položka a MJ – dizajn ich nemá, názov sa inak
 * nedá zadať.
 *
 * Nad rámec dizajnu (poskladané z jeho polí a tlačidiel):
 * - ďalšie údaje položky podľa hárku modulu (R54, `upravitelnePolia`) za Výkresom a Dodávateľom, popis ako viacriadkové
 *   pole; uloženie = `polozka.uprav` s celým `udaje` (jedno Späť);
 * - „Väzba na výmeru“ (R53): natívny výber „Bez väzby“ + výmery zákazky s hodnotou; bez výmer veta s odkazom na
 *   Výmery zákazky; pri nesúlade MJ tiché upozornenie (R28); veta o väzbe ostáva;
 * - riadok akcií (R58, iba s právom meniť): „Presunúť do sekcie“ (výber + tlačidlo – výber sám nič nepresúva, šípky
 *   v zatvorenom výbere by inak presúvali položku pri každom stlačení) a „Odstrániť položku“ (tvar „Odstrániť výmeru“).
 *
 * Generovaný riadok dynamického konfigurátora má vlastný detail (`DetailGenerovaneho`).
 */
export function ItemDetail(props: ItemDetailProps) {
  return jeGenerovany(props.polozka) ? <DetailGenerovaneho polozka={props.polozka} vysledok={props.vysledok} /> : <DetailPolozky {...props} />
}

/**
 * Detail generovaného riadku (docs/KONFIGURATOR-DYNAMICKY.md §6.5, rozhodnutie 8): názov, množstvo a cenu určuje voľba
 * v konfigurátore – vľavo veta o pôvode a „Upraviť v konfigurátore“ (skok na výskyt; so zapnutými internými údajmi aj
 * prirážka, marža a zisk z enginu), vpravo iba polia, ktoré sa ku generovanému riadku smú písať: Výkres, Poznámka pre
 * klienta (ide do ponuky pod riadok) a Interná poznámka. Režim ceny, dodávateľ, údaje, väzba, presun a odstránenie
 * nie sú – riadok vzniká a zaniká s voľbou. Poznámky a výkres zosúladenie nemení, prežijú zmenu voľby.
 */
function DetailGenerovaneho({ polozka: p, vysledok }: Pick<ItemDetailProps, 'polozka' | 'vysledok'>) {
  const obchod = useObchod()
  const { kod, katalog, upravy, zapis, vykonaj, interne } = useKonfigurator()
  const skocNaCiel = useSkokNaCiel()
  const ukazovatele = ukazovateleDetailu(vysledok)
  const poznamka = (popis: string, kluc: string, hodnota: string, uloz: (t: string) => void) => (
    <label className="block md:col-span-2">
      <span className={POPIS}>{popis}</span>
      <PoleTextu kluc={`${kluc}:${p.id}`} hodnota={hodnota} readOnly={!upravy} placeholder="—" maxLength={MAX_POZNAMKY} rows={2} onPotvrd={uloz} className={VIACRIADKOVE_POLE} />
    </label>
  )
  return (
    <div data-detail data-generovany="" className="mt-2 mb-1 rounded-card border border-line bg-card p-4">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <p className={POPIS}>Z konfigurátora</p>
          <p className="mt-1 text-[13px] text-ink-2">
            Riadok vzniká z voľby konfigurátora {cisloKonfiguratora(katalog.cislo)} {katalog.nazov}.
            {upravy && ' Názov, množstvo a cenu zmeníte voľbou v konfigurátore, tu dopíšete výkres a poznámky.'}
          </p>
          <Button variant="secondary" size="md" className="mt-3" data-rz="detail-v-konfiguratore" onClick={() => skocNaCiel(p.id, vysledok.bezCeny ? { pole: 'cena' } : {})}>
            {upravy ? 'Upraviť v konfigurátore' : 'Zobraziť v konfigurátore'}
          </Button>
          {interne && (
            <p className="mt-3 text-[13px] text-ink-2 num">
              prirážka <span className="font-bold text-ink">{ukazovatele.prirazka}</span> · marža <span className="font-bold text-ink">{ukazovatele.marza}</span> · zisk{' '}
              <span className="font-bold text-ink">{ukazovatele.zisk}</span>
            </p>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-3 md:grid-cols-2">
          <label className="block">
            <span className={POPIS}>Výkres</span>
            <Pole kluc={`vy:${p.id}`} hodnota={p.vykres} inputMode="text" readOnly={!upravy} placeholder="—" onPotvrd={(t) => zapis(`vy:${p.id}`, t)} className={TEXTOVE_POLE} />
          </label>
          <span aria-hidden="true" className="hidden md:block" />
          {poznamka('Poznámka pre klienta', 'pk', p.poznamka, (t) =>
            vykonaj(upravPolozku(obchod.stav().rozpocet, kod, p.id, { poznamka: t.trim().slice(0, MAX_POZNAMKY) })),
          )}
          {poznamka('Interná poznámka', 'nt', p.internaPoznamka, (t) => zapis(`nt:${p.id}`, t))}
        </div>
      </div>
    </div>
  )
}

function DetailPolozky({ polozka: p, vysledok, prirazkaModulu, vymery, nazovVymery, poOdstraneni, rozlozenie = 'riadok' }: ItemDetailProps) {
  const obchod = useObchod()
  const { kod, upravy, zapis, vykonaj, nove, prepniDetail, skocNaPolozku, korenRef, interne } = useKonfigurator()
  const data = useDataVyberu()
  const zoznamVymer = useRozpocet((s) => s.rozpocet.vymery)
  const maMiestnosti = useRozpocet((s) => s.rozpocet.miestnosti.length > 0)
  const sekcie = useRozpocet((s) => s.rozpocet.moduly.find((m) => m.kod === kod)?.sekcie)
  const [ciel, setCiel] = useState('')
  const id = useId()
  const nazov = p.predmet || 'Nová položka'

  const textove = (popis: string, kluc: string, hodnota: string, trieda?: string) => (
    <label className={trieda ?? 'block'}>
      <span className={POPIS}>{popis}</span>
      <Pole
        kluc={`${kluc}:${p.id}`}
        hodnota={hodnota}
        inputMode="text"
        readOnly={!upravy}
        placeholder="—"
        onPotvrd={(t) => zapis(`${kluc}:${p.id}`, t)}
        className={TEXTOVE_POLE}
        // MJ novej položky: návrhy z číselníka merných jednotiek
        {...(kluc === 'mj' && upravy && data.merneJednotky.length > 0 ? { list: `${id}-navrhy-mj` } : {})}
      />
    </label>
  )

  const udaj = (pole: PoleUdaja) => {
    const kluc = `ud-${pole}:${p.id}`
    const hodnota = p.udaje[pole] ?? ''
    const uloz = (t: string) => vykonaj(upravUdajPolozky(obchod.stav().rozpocet, kod, p.id, pole, t))
    // miestnosť: návrhy z číselníka (Správa → Číselníky), pole ostáva voľné
    const navrhy = pole === 'miestnost' && upravy && data.miestnosti && data.miestnosti.length > 0 ? { list: `${id}-navrhy-miestnosti` } : {}
    const spolocne = { kluc, hodnota, readOnly: !upravy, placeholder: '—', maxLength: 4000, onPotvrd: uloz, ...navrhy }
    return (
      <label key={pole} className={pole === 'popis' ? 'block md:col-span-2' : 'block'}>
        <span className={POPIS}>{popisPola(kod, pole)}</span>
        {pole === 'popis' ? (
          <PoleTextu {...spolocne} rows={3} className={VIACRIADKOVE_POLE} />
        ) : (
          <Pole {...spolocne} inputMode="text" className={TEXTOVE_POLE} />
        )}
      </label>
    )
  }

  const moznosti = moznostiVazby(zoznamVymer, vymery, p.vazba)
  const nesuladMj = upozornenieMj(p, zoznamVymer)
  const naviaz = (kodVymery: string | null) =>
    vykonaj(nastavVazbuPolozky(obchod.stav().rozpocet, kod, p.id, kodVymery), { znacka: ZNACKA_VAZBY + p.id })

  const ciele = sekcie ? sekcieNaPresun(sekcie, p.sekciaId) : []
  // vybraná sekcia, ktorá medzičasom zmizla (odstránená sekcia, Späť), sa neponúka – výber aj tlačidlo sa vrátia
  const vybrana = ciele.some((s) => s.id === ciel) ? ciel : ''

  /** Odstránenie: detail sa zavrie, focus na ďalší riadok sekcie, inak na „Pridať položku“; čítačka dostane oznámenie. */
  const odstran = () => {
    const ops = odstranPolozku(obchod.stav().rozpocet, kod, p.id)
    if (ops.length === 0) return
    const poradie = obchod.stav().vysledok.moduly[kod]?.sekcie.find((s) => s.sekciaId === p.sekciaId)?.polozky ?? []
    const dalsia = poradie[poradie.indexOf(p.id) + 1] ?? null
    const koren = korenRef.current
    flushSync(() => {
      prepniDetail(p.id)
      vykonaj(ops)
    })
    if (poOdstraneni) {
      poOdstraneni()
    } else {
      const sekcia = koren?.querySelector(`[data-sec="${CSS.escape(p.sekciaId)}"]`)
      const fokus = dalsia
        ? koren?.querySelector<HTMLElement>(`[data-row="${CSS.escape(dalsia)}"] [${ATRIBUT_TLACIDLA_DETAILU}]`)
        : [...(sekcia?.querySelectorAll<HTMLElement>('button') ?? [])].find((b) => b.textContent?.trim() === 'Pridať položku')
      fokus?.focus()
    }
    oznamCitacke(koren ?? null, `Položka „${nazov}“ je odstránená.`)
  }

  /** Presun na koniec cieľovej sekcie: tá sa otvorí, detail ostane otvorený na položke a focus na výbere sekcie. */
  const presun = () => {
    const sekciaCiela = ciele.find((s) => s.id === vybrana)
    if (!sekciaCiela) return
    const ops = presunPolozku(obchod.stav().rozpocet, kod, p.id, sekciaCiela.id)
    if (ops.length === 0) return
    const koren = korenRef.current
    flushSync(() => vykonaj(ops))
    skocNaPolozku(p.id)
    koren?.querySelector<HTMLElement>('[data-detail] [data-rz="presun"]')?.focus({ preventScroll: true })
    oznamCitacke(koren ?? null, `Položka „${nazov}“ je presunutá do sekcie „${sekciaCiela.text}“.`)
  }

  return (
    <div data-detail className={rozlozenie === 'dialog' ? '' : 'mt-2 mb-1 rounded-card border border-line bg-card p-4'}>
      {upravy && data.miestnosti && data.miestnosti.length > 0 && (
        <datalist id={`${id}-navrhy-miestnosti`}>
          {data.miestnosti.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      )}
      {upravy && data.merneJednotky.length > 0 && (
        <datalist id={`${id}-navrhy-mj`}>
          {data.merneJednotky.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      )}
      <div className={rozlozenie === 'dialog' ? 'grid gap-6' : 'grid gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]'}>
        <PriceModeEditor polozka={p} vysledok={vysledok} prirazkaModulu={prirazkaModulu} ukazovatele={interne} />
        <div className="grid min-w-0 content-start gap-3 md:grid-cols-2">
          {(nove.has(p.id) || p.predmet === '') && (
            <>
              {textove('Položka', 'pr', p.predmet, 'block md:col-span-2')}
              {textove('MJ', 'mj', p.mj)}
              <span aria-hidden="true" className="hidden md:block" />
            </>
          )}
          {textove('Výkres', 'vy', p.vykres)}
          {textove('Dodávateľ', 'do', p.dodavatel)}
          {upravitelnePolia(kod, p.udaje).map(udaj)}
          {textove('Poznámka', 'nt', p.internaPoznamka, 'block md:col-span-2')}
          {upravy &&
            (moznosti.length > 0 ? (
              <label className="block min-w-0 md:col-span-2">
                <span className={POPIS}>Väzba na výmeru</span>
                <ObalVyberu>
                  <select
                    data-rz="vazba"
                    value={p.vazba ?? ''}
                    onChange={(e) => naviaz(e.target.value || null)}
                    aria-describedby={`${id}-mj ${id}-vazba`}
                    className={VYBER}
                  >
                    <option value="">Bez väzby</option>
                    {moznosti.map((m) => (
                      <option key={m.kod} value={m.kod}>
                        {m.text}
                      </option>
                    ))}
                  </select>
                </ObalVyberu>
              </label>
            ) : (
              <p className="text-[13px] text-ink-2 md:col-span-2">
                {/* zákazka s miestnosťami: tie isté slová ako Výmery (kolo k19 B5) – miestnosti nie sú výmerou na väzbu */}
                {maMiestnosti ? 'Ďalšie výmery (mimo miestností) zatiaľ nie sú.' : 'Zákazka zatiaľ nemá žiadne výmery.'} Pridáte ich na stránke{' '}
                <Link
                  href={TRASY.vymeryZKonfiguratora(kod, { polozka: p.id, mj: jednotkaNovejVymery(p.mj) })}
                  className="font-bold text-accent-ink underline-offset-2 hover:underline"
                >
                  Výmery zákazky
                </Link>
                .
              </p>
            ))}
          <div className="md:col-span-2">
            <div id={`${id}-mj`} role="status">
              {nesuladMj && <p className="mb-3 rounded-xl bg-warn-soft px-3 py-2 text-[13px] font-semibold text-warn-ink">{nesuladMj}</p>}
            </div>
            <p id={`${id}-vazba`} className="text-[13px] text-ink-2">
              {infoVazby(p, vysledok, nazovVymery)}
            </p>
          </div>
        </div>
      </div>
      {upravy && (
        // pod 768 px výber cez celú šírku a odstránenie pod ním
        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-line-2 pt-4">
          {ciele.length > 0 && (
            <div className="flex min-w-0 flex-1 basis-64 items-end gap-2 md:flex-none md:basis-auto">
              <label className="block min-w-0 flex-1">
                <span className={POPIS}>Presunúť do sekcie</span>
                <ObalVyberu>
                  <select data-rz="presun" value={vybrana} onChange={(e) => setCiel(e.target.value)} className={VYBER}>
                    <option value="">Vyberte sekciu</option>
                    {ciele.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.text}
                      </option>
                    ))}
                  </select>
                </ObalVyberu>
              </label>
              <Button variant="secondary" size="md" className="shrink-0" disabled={vybrana === ''} onClick={presun}>
                Presunúť
              </Button>
            </div>
          )}
          <Button variant="quiet" size="md" onClick={odstran} data-rz="odobrat">
            <Icon name="zavriet" size={14} />
            {rozlozenie === 'dialog' ? 'Odobrať z ponuky' : 'Odstrániť položku'}
          </Button>
        </div>
      )}
    </div>
  )
}
