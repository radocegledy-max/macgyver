'use client'

import { useZvyraznenie } from '@/components/ui/useZvyraznenie'
import { eur } from '@/lib/kalkulacia'
import { d } from '@/lib/kalkulacia/desatinne'
import type { Dlazdica, Vyskyt, VysledokVyskytu } from '@/lib/kalkulacia/konfigurator/typy'
import { nastavCisloSucasti, nastavNakupPrepisu, nastavPrepisCeny, type PoleCislaSucasti } from '@/lib/konfigurator/dynamicky/akcie'
import {
  cenaPohladu,
  hlavnaSucast,
  rozpisVyskytu,
  rozpisZDlazdic,
  textMnozstvaRiadku,
  udajePolozky,
  vetaDelitela,
  vetaHlavneho,
  type PoleVety,
  type VetaHlavneho as VetaHlavnehoPohlad,
} from '@/lib/konfigurator/dynamicky/pohlad'
import { CipyVynechania } from './CipyVynechania'
import { useDynamicky } from './KontextDynamicky'
import { PoleCeny } from './PoleCeny'
import { PoleNaKus, StavPravidla, VetaDelitela } from './PoleNaKus'

/** Hodnota do poľa čísla pravidla („2,4“, „15“). */
const doPola = (x: string) => x.replace('.', ',')

/**
 * Telo dlaždice s hlavnou súčasťou bez opakovania (docs/KONFIGURATOR-PODLAHA.md §5 – podložka, soklové lišty) – hneď pod
 * hlavičkou, bez riadku výskytu: veta deliteľa plochy („**4 bal** – jedno vystačí na [15] m² · podlaha 48,55 m²“) s
 * rozpisom („Laminát HOME Classic 48,55 m² · Vinyl SPC, klik má podložku v sebe“) alebo veta z hlavného množstva
 * s dvoma poľami („**20 ks** – obvod miestností bez dverí 43,60 m + [5] % · lišta má [2,4] m“), pri každom upravenom
 * čísle „upravené · pôvodne … · pôvodné · Uložiť do Správy“; čipy „Kde“ (vynechanie miestností); riadok položky
 * („Soklová lišta · EGGER · Dub white · 60 × 17 × 2400 mm“) a päta „20 ks × [cena] štítok … 161,29 €“ (bez riadku
 * nie). Čísla z jadra.
 */
export function TeloDoplnku({ dl, vyskyt, vysledok }: { dl: Dlazdica; vyskyt: Vyskyt; vysledok: VysledokVyskytu }) {
  const { z, konfig, zmen, akcia, upravy, interne, modul, suhrny, ulozitDoSpravy, kod, data, definicia } = useDynamicky()
  const s = hlavnaSucast(dl)
  const sv = s ? vysledok.sucasti.find((x) => x.id === s.id) : undefined
  const pravidlo = s?.mnozstvo
  // vety sú lacné (žiadny odhad) – rátajú sa pri každom prekreslení
  const delitel = sv && pravidlo ? vetaDelitela(sv, pravidlo) : null
  const rozpis = sv && pravidlo ? rozpisZDlazdic(z, sv, pravidlo) : null
  const hlavne = sv && pravidlo ? vetaHlavneho(dl, sv, pravidlo) : null
  const suma = suhrny.vyskyty[vyskyt.id]
  const sumaRef = useZvyraznenie<HTMLSpanElement>(`td:${vyskyt.id}`, suma?.zaokruhlene ?? '')
  if (!s || !sv || !pravidlo) return null
  const nastav = (q: string | null, pole?: PoleCislaSucasti) => zmen(nastavCisloSucasti(akcia, konfig, dl.id, vyskyt.id, s.id, q, pole))
  const ulozenie = (pole: 'rezerva' | 'delitel', hodnota: string) =>
    ulozitDoSpravy?.({ druh: 'pravidlo', modul: kod, verziaId: data.verziaId, dlazdica: dl.id, sucast: s.id, krat: null, delitel: pole === 'delitel' ? hodnota : null, rezerva: pole === 'rezerva' ? hodnota : null }) ?? null
  const cena = cenaPohladu(z, { kluc: sv.klucCeny, zdroj: sv.zdrojCeny, popis: '', katalog: sv.katalog, prepis: konfig.prepisyCien[sv.klucCeny] ?? null, priplatky: [], koeficient: '1' }, sv.mj)
  const prepis = konfig.prepisyCien[cena.kluc]
  const polozka = sv.katalog === null ? undefined : data.konfigurator.polozkyDefinicie[sv.katalog]
  const nazovPolozky = (sv.katalog === null ? undefined : (cena.snimka?.nazov ?? polozka?.nazov)) ?? sv.nazov
  const udaje = udajePolozky(polozka)
  const odvodene = dl.mnozstvo.druh === 'odvodene'
  const prazdne = odvodene && vysledok.miestnosti.length === 0 && (vysledok.vynechane ?? []).length === 0 ? rozpisVyskytu(definicia, dl, vysledok).prazdne : null
  return (
    <div className="flex flex-col gap-3" data-rz="telo-doplnku">
      {delitel && (
        <div className="flex flex-col items-start gap-1.5">
          <VetaDelitela dl={dl} vyskyt={vyskyt} sucast={s.id} nazovRiadku={dl.nazov} v={delitel} />
          {delitel.upravene && <StavPravidla povodne={delitel.povodne} nazov={dl.nazov} onPovodne={() => nastav(null, 'delitel')} ulozenie={ulozenie('delitel', delitel.delitel)} />}
        </div>
      )}
      {rozpis && (
        <p className="text-[12.5px] leading-normal text-ink-2 num" data-rz="rozpis-doplnku">
          {rozpis}
        </p>
      )}
      {prazdne ? (
        <p className="text-[13px] text-ink-2" data-rz="veta-doplnku-prazdna">
          {prazdne}
        </p>
      ) : (
        hlavne && <VetaHlavneho dl={dl} vyskyt={vyskyt} sucast={s.id} hlavne={hlavne} kluc={`tv:${vyskyt.id}`} />
      )}
      {odvodene && <CipyVynechania dl={dl} vyskyt={vyskyt} vysledok={vysledok} />}
      <p className="text-[13px] text-ink-2" data-rz="polozka-doplnku">
        <b className="font-bold text-ink">{nazovPolozky}</b>
        {udaje && <> · {udaje}</>}
      </p>
      {d(sv.mnozstvo).gt(0) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5" data-rz="pata-dlazdice">
          <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-[12.5px] text-ink-2 num">
            {textMnozstvaRiadku(sv.mnozstvo, sv.mj)} <span aria-hidden="true">×</span>
            <PoleCeny
              cena={cena}
              nazov={`Cena za ${cena.mj} – ${dl.nazov}`}
              kluc={`cena:${vyskyt.id}:${s.id}`}
              upravy={upravy}
              interne={interne}
              onCena={(c) => zmen(nastavPrepisCeny(konfig, cena.kluc, c, { snimka: cena.snimka, prirazka: modul.prirazka }))}
              onNakup={(c) => {
                if (cena.predajMj !== null) zmen(nastavNakupPrepisu(konfig, cena.kluc, c, cena.predajMj, { snimka: cena.snimka, prirazka: modul.prirazka }))
              }}
              ulozenie={ulozitDoSpravy && prepis ? ulozitDoSpravy({ druh: 'cena', modul: kod, verziaId: data.verziaId, kluc: cena.kluc, predajMj: prepis.predajMj, nakupMj: prepis.nakupMj }) : null}
            />
          </span>
          <span ref={sumaRef} className="-mr-1 ml-auto whitespace-nowrap rounded-md px-1 text-[19px] font-extrabold tracking-[-0.01em] num" data-rz="suma-dlazdice">
            {eur(suma?.zaokruhlene ?? '0')}
          </span>
        </div>
      )}
    </div>
  )
}

/**
 * Veta dopočítaného počtu z hlavného množstva (§5) s poľami čísel pravidla: „**20 ks** – obvod miestností bez dverí
 * 43,60 m + [5] % · lišta má [2,4] m“, pri každom upravenom čísle „upravené · pôvodne … · pôvodné · Uložiť do Správy“.
 * Telo doplnku (05) aj riadok veci (kolo k17 – žľab „5 ks – dĺžka trasy spolu 10 m · žľab má [2] m“, tapety „4 rol –
 * steny 17,68 m² + [10] % · rolka vystačí na [5,3] m²“).
 */
export function VetaHlavneho({ dl, vyskyt, sucast, hlavne, kluc, nazov = dl.nazov }: { dl: Dlazdica; vyskyt: Vyskyt; sucast: string; hlavne: VetaHlavnehoPohlad; kluc: string; nazov?: string }) {
  const { konfig, zmen, akcia, ulozitDoSpravy, kod, data } = useDynamicky()
  const vetaRef = useZvyraznenie<HTMLParagraphElement>(kluc, `${hlavne.pocet}|${hlavne.zaklad}`)
  const nastav = (q: string | null, pole?: PoleCislaSucasti) => zmen(nastavCisloSucasti(akcia, konfig, dl.id, vyskyt.id, sucast, q, pole))
  const ulozenie = (pole: 'rezerva' | 'delitel', hodnota: string) =>
    ulozitDoSpravy?.({ druh: 'pravidlo', modul: kod, verziaId: data.verziaId, dlazdica: dl.id, sucast, krat: null, delitel: pole === 'delitel' ? hodnota : null, rezerva: pole === 'rezerva' ? hodnota : null }) ?? null
  const pole = (p: PoleVety) => (
    <PoleNaKus hodnota={doPola(p.hodnota)} upravene={p.upravene} nazov={`${p.nazovPola} – ${nazov}`} desatinne onCislo={(q) => nastav(q, p.pole)} rz={`pole-${p.pole}`} />
  )
  return (
    <div className="flex flex-col items-start gap-1.5">
      <p ref={vetaRef} className="-mx-1 inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md px-1 text-[13px] text-ink-2 num" data-rz="veta-hlavneho">
        {/* medzery medzi časťami flexu sa nekreslia, ale text vety ich má (čítačka, kopírovanie) */}
        <b className="font-extrabold text-ink">{hlavne.pocet}</b> <span>– {hlavne.zaklad}</span>{' '}
        {hlavne.rezerva && (
          <>
            <span>{hlavne.rezerva.pred}</span> {pole(hlavne.rezerva)} <span>{hlavne.rezerva.jednotka}</span>
          </>
        )}
        {hlavne.rezerva && hlavne.delitel && <span aria-hidden="true"> ·</span>}{' '}
        {hlavne.delitel && (
          <>
            <span>{hlavne.delitel.pred}</span> {pole(hlavne.delitel)} <span>{hlavne.delitel.jednotka}</span>
          </>
        )}
      </p>
      {[hlavne.rezerva, hlavne.delitel].map((p) =>
        p?.upravene ? <StavPravidla key={p.pole} povodne={p.povodneText} nazov={`${nazov} – ${p.nazovPola}`} onPovodne={() => nastav(null, p.pole)} ulozenie={ulozenie(p.pole, p.hodnota)} /> : null,
      )}
    </div>
  )
}
