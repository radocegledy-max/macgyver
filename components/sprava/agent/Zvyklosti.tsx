'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BoxCasti, TeloBoxu } from '@/components/nastavenia/spolocne'
import { BoxTabulky, CastSpravy, TABULKA } from '@/components/sprava/prvky'
import { useStavZoServera } from '@/components/sprava/useStavZoServera'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { cx } from '@/components/ui/cx'
import { Icon } from '@/components/ui/Icon'
import { Prepinac } from '@/components/ui/Prepinac'
import { RiadokStavu, type Hlasenie } from '@/components/ui/RiadokStavu'
import { Rozbalenie } from '@/components/ui/Rozbalenie'
import { prepocitajZvyklosti, prijmiNavrh, vratRozhodnutie, zamietniNavrh, nastavPravidlo } from '@/lib/agent/akcie-zvyklosti'
import type { KrokSkriptu } from '@/lib/agent/kroky'
import { textDokazu, VETA_ZDROJA_ZVYKLOSTI, type DruhNavrhu } from '@/lib/agent/zvyklosti'
import type { NavrhVSprave, PravidloVSprave, StavZvyklosti } from '@/lib/data/agent/zvyklosti'
import { MODULY, TRASY } from '@/lib/moduly'
import { plural } from '@/lib/kalkulacia/format'
import { trasaSkriptu } from '@/lib/pohlady/sprava'
import { nazovVymery } from '@/lib/zostavy'
import { hlaskaPrijatia, hodnotyTextov, nadpisNavrhu, textMnozstva, textPrepoctu, textZakaziekDokazu, vetaKrokuSpravy, vetaPolozky, vetaPoloziekDlazdic, vetaPrijatia } from './texty'

const STITOK_DRUHU: Readonly<Record<DruhNavrhu, string>> = {
  skript: 'Skript',
  prikaz: 'Opakovaný príkaz',
  zvycajne: 'Zvyčajne aj',
  prirazka: 'Prirážka',
  texty: 'Texty ponuky',
}

const nazovKonf = (kod: string) => MODULY.find((m) => m.kod === kod)?.nazov ?? kod

/**
 * Správa → Agent → Zvyklosti (iba Admin): návrhy, ktoré agent bez AI našiel v odoslaných ponukách – pri každom veta,
 * čo sa stane, dôkaz „v 5 zo 6 ponúk“ s rozbalením zákaziek a pri skripte jeho kroky a položky ako vety; Prijať
 * (platí hneď, „Vrátiť“), Upraviť a prijať (editor skriptu s predvyplnenými krokmi), Zamietnuť (nevráti sa ani po
 * prepočte; „Vrátiť“). Pod návrhmi prijaté pravidlá „zvyčajne aj“ s prepínačom. „Prepočítať“ s tichou vetou o čase
 * posledného prepočtu; pri malom počte odoslaných ponúk pokojná veta, odkedy návrhy pribudnú.
 */
export function ZvyklostiAgenta({ stav: zoServera, hlaska = null }: { stav: StavZvyklosti; hlaska?: string | null }) {
  const [stav, setStav] = useStavZoServera(zoServera)
  const [hlasenie, setHlasenie] = useState<Hlasenie | null>(() => (hlaska ? { druh: 'ok', text: hlaska } : null))
  const [pracuje, setPracuje] = useState<string | null>(null)
  const nazovKodu = (kod: string) => nazovVymery(kod, [], stav.bezneVymery)

  const vrat = async (n: NavrhVSprave) => {
    setPracuje(n.id)
    const v = await vratRozhodnutie(n.id)
    setPracuje(null)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setStav(v.stav)
    setHlasenie({ druh: 'ok', text: 'Vrátené – návrh znova čaká na rozhodnutie.' })
  }

  const prijmi = async (n: NavrhVSprave) => {
    if (pracuje) return
    setPracuje(n.id)
    const v = await prijmiNavrh(n.id)
    setPracuje(null)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setStav(v.stav)
    const nazovSkriptu = v.vysledok.druh === 'skript' ? v.vysledok.nazov : undefined
    setHlasenie({ druh: 'ok', text: hlaskaPrijatia(n.obsah, nazovKonf, nazovSkriptu), akcia: { text: 'Vrátiť', onClick: () => void vrat(n) } })
  }

  const zamietni = async (n: NavrhVSprave) => {
    if (pracuje) return
    setPracuje(n.id)
    const v = await zamietniNavrh(n.id)
    setPracuje(null)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setStav(v.stav)
    setHlasenie({ druh: 'ok', text: 'Návrh je zamietnutý – agent ho už neponúkne.', akcia: { text: 'Vrátiť', onClick: () => void vrat(n) } })
  }

  const prepocitaj = async () => {
    if (pracuje) return
    setPracuje('prepocet')
    setHlasenie({ druh: 'pracuje', text: 'Agent prechádza odoslané ponuky…' })
    const v = await prepocitajZvyklosti()
    setPracuje(null)
    if (!v.ok) return setHlasenie({ druh: 'chyba', text: v.sprava })
    setStav(v.stav)
    const nove = v.prepocet.nove + v.prepocet.obnovene
    setHlasenie({ druh: 'ok', text: nove > 0 ? `Prepočítané – ${plural(nove, 'nový návrh', 'nové návrhy', 'nových návrhov')}.` : 'Prepočítané – nič nové.' })
  }

  const nastav = async (p: PravidloVSprave, aktivne: boolean, vratenie = false) => {
    if (pracuje) return
    setPracuje(p.id)
    setStav((s) => ({ ...s, pravidla: s.pravidla.map((x) => (x.id === p.id ? { ...x, aktivne } : x)) }))
    const v = await nastavPravidlo(p.id, aktivne)
    setPracuje(null)
    if (!v.ok) {
      setStav((s) => ({ ...s, pravidla: s.pravidla.map((x) => (x.id === p.id ? { ...x, aktivne: !aktivne } : x)) }))
      return setHlasenie({ druh: 'chyba', text: v.sprava })
    }
    setStav(v.stav)
    const text = aktivne ? `Pravidlo je zapnuté – agent ho v Skladaní pripomenie.` : `Pravidlo je vypnuté – agent ho v Skladaní nepripomenie.`
    setHlasenie(vratenie ? { druh: 'ok', text } : { druh: 'ok', text, akcia: { text: 'Vrátiť', onClick: () => void nastav({ ...p, aktivne }, !aktivne, true) } })
  }

  return (
    <div data-rz="zvyklosti-agenta">
      <RiadokStavu hlasenie={hlasenie} className="[&:not(:empty)]:mb-3 [&>p:not(.rounded-xl)]:px-0" />
      <BoxCasti
        nadpis="Návrhy zo zvyklostí"
        popis="Agent ich bez AI našiel v odoslaných ponukách. Prijatý návrh pobeží bez AI, zamietnutý sa už nevráti."
        akcie={
          <Button variant="secondary" size="md" onClick={() => void prepocitaj()} aria-disabled={pracuje !== null || undefined} data-rz="prepocitat">
            <Icon name="vratit" size={16} className="-scale-x-100" />
            Prepočítať
          </Button>
        }
        data-rz="navrhy-zvyklosti"
      >
        <TeloBoxu hore={stav.navrhy.length > 0 ? 0 : 5} dole={stav.navrhy.length === 0}>
          {stav.navrhy.length === 0 ? (
            <div role="status">
              <p className="font-extrabold text-ink">{stav.vetaMalaPonuk ? 'Zatiaľ málo odoslaných ponúk' : 'Žiadny nový návrh'}</p>
              <p className="mt-0.5 text-sm font-medium text-ink-2">{stav.vetaMalaPonuk ?? 'Agent zatiaľ nenašiel nič nové, čo by sa v odoslaných ponukách opakovalo.'}</p>
              {/* k22 A5: pravda, z čoho sa učí – nie „návrhy pribudnú samé“ */}
              <p className="mt-1 text-sm font-medium text-ink-2" data-rz="zdroj-zvyklosti">
                {VETA_ZDROJA_ZVYKLOSTI}
              </p>
            </div>
          ) : (
            <>
              <p className="-mx-5 border-b border-line-2 px-5 py-3 text-[13px] font-medium text-ink-2" data-rz="zdroj-zvyklosti">
                {VETA_ZDROJA_ZVYKLOSTI}
              </p>
              <ul className="-mx-5 flex flex-col" aria-label="Návrhy">
                {stav.navrhy.map((n) => (
                  <Navrh
                    key={n.id}
                    n={n}
                    stav={stav}
                    nazovKodu={nazovKodu}
                    pracuje={pracuje === n.id}
                    zablokovane={pracuje !== null}
                    onPrijmi={() => void prijmi(n)}
                    onZamietni={() => void zamietni(n)}
                  />
                ))}
              </ul>
            </>
          )}
        </TeloBoxu>
        <p className="border-t border-line-2 px-5 py-3 text-[13px] font-medium text-ink-2" data-rz="cas-prepoctu">
          {stav.vetaMalaPonuk && stav.navrhy.length > 0 ? `${stav.vetaMalaPonuk} ` : ''}
          {textPrepoctu(stav.prepocitane)}
        </p>
      </BoxCasti>

      <Pravidla pravidla={stav.pravidla} stav={stav} nazovKodu={nazovKodu} pracuje={pracuje} onNastav={(p, a) => void nastav(p, a)} />
    </div>
  )
}

function Navrh({
  n,
  stav,
  nazovKodu,
  pracuje,
  zablokovane,
  onPrijmi,
  onZamietni,
}: {
  n: NavrhVSprave
  stav: StavZvyklosti
  nazovKodu: (kod: string) => string
  pracuje: boolean
  zablokovane: boolean
  onPrijmi: () => void
  onZamietni: () => void
}) {
  const o = n.obsah
  const kroky: KrokSkriptu[] = o.druh === 'skript' || o.druh === 'prikaz' ? o.kroky : []
  const mj = (id: string) => stav.polozky[id]?.mj ?? ''
  return (
    <li className="border-t border-line-2 px-5 py-4 first:border-t-0" data-navrh={n.druh} aria-busy={pracuje || undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="accent">{STITOK_DRUHU[n.druh]}</Chip>
        {n.modul && <span className="text-[13px] font-semibold text-ink-2">{nazovKonf(n.modul)}</span>}
      </div>
      <p className="mt-1.5 text-[15px] font-extrabold text-ink wrap-break-word">{nadpisNavrhu(o, nazovKonf)}</p>
      {n.veta && <p className="mt-0.5 text-sm font-medium text-ink-2 wrap-break-word">{n.veta}</p>}
      <p className="mt-0.5 text-sm font-medium text-ink-2">{vetaPrijatia(o, nazovKonf)}</p>

      {o.druh === 'zvycajne' && (
        <p className="mt-1 text-sm font-medium text-ink-2">
          Množstvo „{o.pridat.nazov}“: <span className="font-semibold text-ink">{textMnozstva(o.pravidlo, mj(o.pridat.id), nazovKodu)}</span>
        </p>
      )}
      {o.druh === 'texty' && (
        <dl className="mt-1 grid gap-0.5 text-sm font-medium text-ink-2">
          <div>
            <dt className="inline">Navrhované: </dt>
            <dd className="inline font-semibold text-ink [overflow-wrap:anywhere]">{hodnotyTextov(o).nova}</dd>
          </div>
          <div>
            <dt className="inline">Doteraz: </dt>
            <dd className="inline [overflow-wrap:anywhere]">{hodnotyTextov(o).doterajsia}</dd>
          </div>
        </dl>
      )}
      {kroky.length > 0 && (
        <Rozbalenie nazov="Čo skript spraví" className="-ml-2 mt-1" rz="kroky-navrhu">
          <ol className="mb-1 ml-2 mt-1 flex flex-col gap-1.5 border-l-2 border-line pl-3">
            {kroky.map((k, i) => (
              <li key={i} className="text-sm font-semibold text-ink">
                {vetaKrokuSpravy(k, nazovKonf, stav.veci, stav.polozkyDlazdic)}
                {k.druh === 'polozky' && (
                  <ul className="mt-0.5 flex flex-col gap-0.5">
                    {k.polozky.map((p) => (
                      <li key={p.katalogPolozkaId} className="font-medium text-ink-2 [overflow-wrap:anywhere]">
                        {vetaPolozky(p, mj(p.katalogPolozkaId), nazovKodu)}
                      </li>
                    ))}
                  </ul>
                )}
                {/* návrh spred k24 s položkami dlaždíc – skript ich nepridá (b-A5); prepočet ho nahradí */}
                {k.druh === 'polozky' && vetaPoloziekDlazdic(k.polozky, stav.katalogyDlazdic?.[k.modul]) && (
                  <p className="mt-0.5 font-medium text-warn-ink" data-rz="polozky-dlazdic">
                    {vetaPoloziekDlazdic(k.polozky, stav.katalogyDlazdic?.[k.modul])}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Rozbalenie>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-x-1 text-sm font-medium text-ink-2">
        <span className="font-bold text-ink" data-rz="dokaz">
          {n.druh === 'prikaz' ? `Prijatý s AI ${n.dokaz.pocet}-krát` : `Dôkaz: ${textDokazu(n.dokaz, n.obsah.druh === 'zvycajne' ? n.obsah.ak.nazov : undefined)}`}
        </span>
      </div>
      {n.dokaz.zakazky.length > 0 && (
        <Rozbalenie nazov={textZakaziekDokazu(n.dokaz, n.druh)} className="-ml-2" rz="zakazky-dokazu">
          <ul className="mb-1 ml-2 mt-1 flex flex-col gap-0.5 border-l-2 border-line pl-3">
            {n.dokaz.zakazky.map((z) => (
              <li key={z.id} className="text-sm font-medium">
                <Link href={TRASY.zakazka(z.id)} className="inline-flex min-h-8 items-center gap-2 text-ink underline-offset-2 hover:underline">
                  <span className="num text-ink-2">{z.cislo}</span>
                  <span className="[overflow-wrap:anywhere]">{z.nazov}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Rozbalenie>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" size="md" onClick={onPrijmi} aria-disabled={zablokovane || undefined} data-rz="prijat-navrh" aria-label={`Prijať: ${nadpisNavrhu(o, nazovKonf)}`}>
          <Icon name="fajka" size={16} />
          Prijať
        </Button>
        {(o.druh === 'skript' || o.druh === 'prikaz') && (
          <ButtonLink variant="quiet" size="md" href={`${trasaSkriptu('novy')}?navrh=${n.id}`} data-rz="upravit-a-prijat">
            Upraviť a prijať
          </ButtonLink>
        )}
        <Button variant="quiet" size="md" onClick={onZamietni} aria-disabled={zablokovane || undefined} data-rz="zamietnut-navrh" aria-label={`Zamietnuť: ${nadpisNavrhu(o, nazovKonf)}`}>
          Zamietnuť
        </Button>
      </div>
    </li>
  )
}

function Pravidla({
  pravidla,
  stav,
  nazovKodu,
  pracuje,
  onNastav,
}: {
  pravidla: readonly PravidloVSprave[]
  stav: StavZvyklosti
  nazovKodu: (kod: string) => string
  pracuje: string | null
  onNastav: (p: PravidloVSprave, aktivne: boolean) => void
}) {
  return (
    <CastSpravy
      nadpis="Pravidlá „zvyčajne aj“"
      popis="Prijaté pravidlá – v Skladaní agent pripomenie chýbajúcu položku a pridá ju jedným klikom. Vypnuté pravidlo nepripomína."
      className="mt-8!"
      data-rz="pravidla-zvycajne"
    >
      {pravidla.length === 0 ? (
        <p role="status" className="rounded-card border border-line bg-card px-5 py-4 text-sm font-medium text-ink-2">
          Zatiaľ ste neprijali žiadne pravidlo. Keď prijmete návrh „Zvyčajne aj“, objaví sa tu.
        </p>
      ) : (
        <BoxTabulky nazov="Tabuľka pravidiel zvyčajne aj">
          <table className={TABULKA.tabulka} aria-label="Pravidlá zvyčajne aj">
            <thead>
              <tr>
                <th scope="col" className={TABULKA.hlavicka}>
                  Pravidlo
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'hidden md:table-cell')}>
                  Dôkaz
                </th>
                <th scope="col" className={cx(TABULKA.hlavicka, 'w-24 text-right md:w-28')}>
                  Aktívne
                </th>
              </tr>
            </thead>
            <tbody>
              {pravidla.map((p) => {
                const text = `K „${p.akNazov}“ zvyčajne aj „${p.pridatNazov}“`
                return (
                  <tr key={p.id} className={TABULKA.riadok} data-pravidlo={text}>
                    <td className={TABULKA.bunka}>
                      <span className={cx('block text-[15px] font-bold wrap-break-word', p.aktivne ? 'text-ink' : 'text-ink-2')}>{text}</span>
                      <span className="block text-[13px] font-medium text-ink-2">
                        {nazovKonf(p.modul)} · {textMnozstva(p.pravidlo, stav.polozky[p.pridatId]?.mj ?? '', nazovKodu)}
                        <span className="md:hidden"> · {textDokazu(p)}</span>
                      </span>
                    </td>
                    <td className={cx(TABULKA.bunka, 'hidden text-sm font-medium text-ink-2 md:table-cell')}>{textDokazu(p)}</td>
                    <td className={cx(TABULKA.bunka, 'text-right')}>
                      <Prepinac zapnuty={p.aktivne} onPrepni={(a) => onNastav(p, a)} nazov={`Aktívne – ${text}`} disabled={pracuje === p.id} rz="aktivne-pravidlo" className="ml-auto" />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </BoxTabulky>
      )}
    </CastSpravy>
  )
}
