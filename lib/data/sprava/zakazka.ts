/**
 * Uloženie položky zákazky do cenníka („Uložiť do cenníka“ / „Aktualizovať cenník touto cenou“, docs/KONCEPT-2.md
 * §3.2): nová položka cenníka s cenou, alebo nová cena existujúcej položky; zdroj ceny `zakazka`. Odkaz položky
 * zákazky na cenník (`katalogPolozkaId`) je riadna operácia `polozka.uprav` – buď ju server uloží v tej istej
 * transakcii (`zapisatOdkaz`, dávka s kontrolou verzie riadku a AuditLogom), alebo ju vráti klientovi na vykonanie.
 *
 * Bez kontroly oprávnení (lib/sprava/akcie.ts).
 */
import { and, eq, sql } from 'drizzle-orm'
import { dnesnyDatum, rovnakaCena, udajeCennika } from '@/lib/cennik'
import type { Databaza, DbAleboTransakcia } from '@/lib/db/klient'
import { dodavatel, katalogCena, katalogPolozka, zakazka } from '@/lib/db/schema'
import { vyhodnotVymery, vypocitajPolozku, type Cislo } from '@/lib/kalkulacia'
import { cislo, d, D } from '@/lib/kalkulacia/desatinne'
import type { Operacia } from '@/lib/operacie'
import type { VysledokUlozeniaDoCennika } from '@/lib/sprava/typy'
import { datumZTextu, type VstupUlozeniaDoCennika } from '@/lib/sprava/vstupy'
import { nacitajVerziuVTransakcii } from '../jadro/riadky'
import { ulozDavkuDb } from '../jadro/ukladanie'
import { ChybaDat } from '../jadro/zakazky'
import { predajSVlastnouPrirazkouDb, vlozCenuDb, zalozPolozkuCennikaDb, type KontextZapisu, type ZaznamCeny } from './cennik'
import { kanon } from './spolocne'

/** Neúspešné uloženie odkazu (konflikt, uzamknutá verzia) – vráti celú transakciu (aj položku cenníka) späť. */
export class OdkazNeulozeny extends Error {
  constructor(readonly vysledok: Exclude<VysledokUlozeniaDoCennika['ulozenie'], null>) {
    super('Odkaz na cenník sa nepodarilo uložiť.')
    this.name = 'OdkazNeulozeny'
  }
}

const naCenu = (x: Cislo | null) => (x === null ? null : cislo(d(x).toDecimalPlaces(4, D.ROUND_HALF_UP)))

/**
 * Uloží položku zákazky do cenníka (v transakcii volajúceho). Vstup už prešiel `ulozDoCennikaSchema`.
 * Pri `zapisatOdkaz` a neúspešnom uložení dávky vyhodí {@link OdkazNeulozeny} (transakcia sa vráti).
 */
export async function ulozDoCennikaDb(
  tx: DbAleboTransakcia,
  vstup: VstupUlozeniaDoCennika & { platnostOd?: string },
  ktoId: string,
): Promise<VysledokUlozeniaDoCennika> {
  const stav = await nacitajVerziuVTransakcii(tx, vstup.verziaId)
  if (!stav) throw new ChybaDat('neexistuje', 'Verzia rozpočtu neexistuje.')
  const m = stav.rozpocet.moduly.find((x) => x.kod === vstup.modulKod)
  const p = m?.polozky.find((x) => x.id === vstup.polozkaId)
  if (!m || !p) throw new ChybaDat('neexistuje', 'Položka zákazky neexistuje – načítajte rozpočet znova.')
  const platnostOd = vstup.platnostOd?.trim() ? datumZTextu(vstup.platnostOd) : dnesnyDatum()
  if (!platnostOd) throw new ChybaDat('neplatne', 'Dátum platnosti zadajte v tvare D. M. RRRR, napríklad 1. 12. 2026.', { pole: 'platnostOd' })
  const [z] = await tx.select({ nazov: zakazka.nazov }).from(zakazka).where(eq(zakazka.id, stav.verzia.zakazkaId))
  const k: KontextZapisu = { ktoId, zdroj: 'rucne', operacia: 'cennik.zZakazky' }

  // cena z položky (engine): cenník − rabat, inak nákup; predaj / MJ, za ktorý sa predáva
  const v = vypocitajPolozku(p, { prirazkaModulu: m.prirazka, vymery: vyhodnotVymery(stav.rozpocet.vymery) })
  const cena =
    p.rezim === 'list' && p.cennikovaCena !== null
      ? { nakupMj: naCenu(v.nakupMj), cennikovaCena: p.cennikovaCena, rabat: p.rabat }
      : { nakupMj: p.nakupMj, cennikovaCena: null, rabat: null }
  const maCenu = cena.nakupMj !== null || cena.cennikovaCena !== null
  const [dodavatelPolozky] = p.dodavatel.trim()
    ? await tx.select({ id: dodavatel.id }).from(dodavatel).where(sql`lower(${dodavatel.nazov}) = lower(${p.dodavatel.trim()})`)
    : []
  const zaznam: ZaznamCeny = {
    ...cena,
    predajMj: naCenu(v.predajMj),
    platnostOd,
    zdrojPopis: `zákazka „${z?.nazov ?? ''}“, verzia ${stav.verzia.cislo}`.slice(0, 300),
    dodavatelId: dodavatelPolozky?.id ?? null,
  }

  let katalogPolozkaId: string
  let cenaId: string | null = null
  let novaPolozka = false
  let sprava: string | undefined
  if (vstup.ciel.druh === 'nova') {
    const id = vstup.ciel.katalogPolozkaId ?? crypto.randomUUID()
    const [existuje] = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.id, id))
    katalogPolozkaId = id
    if (!existuje) {
      // opakované odoslanie s tým istým id nevytvorí druhú položku
      if (p.predmet.trim() === '') throw new ChybaDat('neplatne', 'Položka nemá predmet – do cenníka ju nemožno uložiť.')
      const sekcia = vstup.ciel.sekcia ?? m.sekcie.find((s) => s.id === p.sekciaId)?.nazov ?? ''
      await zalozPolozkuCennikaDb(
        tx,
        {
          nazov: p.predmet.trim().slice(0, 500),
          mj: p.mj.trim().slice(0, 20),
          modulKod: m.kod,
          sekcia: sekcia.trim().slice(0, 200),
          kod: null,
          popis: '',
          udaje: udajeCennika(p.udaje),
          poradie: undefined,
          predvoleneMnozstvo: null,
          predvolenaVazba: p.vazba !== null && !p.vazbaPrerusena ? p.vazba : null,
          poznamka: '',
          dodavatelId: zaznam.dodavatelId,
          cena: undefined,
        },
        { ...k },
        id,
      )
      novaPolozka = true
      if (maCenu) cenaId = await vlozCenuDb(tx, id, zaznam, k, 'zakazka', stav.verzia.zakazkaId)
    }
  } else {
    katalogPolozkaId = vstup.ciel.katalogPolozkaId
    const [kp] = await tx.select({ id: katalogPolozka.id }).from(katalogPolozka).where(eq(katalogPolozka.id, katalogPolozkaId)).for('update')
    if (!kp) throw new ChybaDat('neexistuje', 'Položka cenníka neexistuje.')
    if (!maCenu) throw new ChybaDat('neplatne', 'Položka zákazky nemá cenu – do cenníka nie je čo uložiť.')
    const posledna = await tx
      .select({ nakupMj: katalogCena.nakupMj, cennikovaCena: katalogCena.cennikovaCena, rabat: katalogCena.rabat })
      .from(katalogCena)
      .where(and(eq(katalogCena.katalogPolozkaId, katalogPolozkaId), sql`${katalogCena.platnostOd} <= ${platnostOd}`))
      .orderBy(sql`${katalogCena.platnostOd} desc, ${katalogCena.vytvorene} desc`)
      .limit(1)
    const aktualna = posledna[0] ? { nakupMj: kanon(posledna[0].nakupMj), cennikovaCena: kanon(posledna[0].cennikovaCena), rabat: kanon(posledna[0].rabat) } : null
    // položka s vlastnou prirážkou (konfigurátor s predajom z cenníka – docs/KONFIGURATOR-ELEKTROINSTALACIA.md §10.1
    // bod 11): nákup ostane, zmení sa prirážka položky tak, aby predaj bol predaj zo zákazky
    const vlastna =
      cena.cennikovaCena === null && zaznam.predajMj
        ? await predajSVlastnouPrirazkouDb(tx, katalogPolozkaId, { nakupMj: cena.nakupMj, predajMj: zaznam.predajMj }, { platnostOd, zdrojPopis: zaznam.zdrojPopis, zdrojZakazkaId: stav.verzia.zakazkaId }, k)
        : null
    if (vlastna) {
      cenaId = vlastna.cenaId
      // nákup ostal a zmenila sa prirážka položky – dialóg to povie touto vetou (inak by čakal novú nákupnú cenu)
      sprava = vlastna.sprava
    } else if (!rovnakaCena(aktualna, cena)) cenaId = await vlozCenuDb(tx, katalogPolozkaId, zaznam, k, 'zakazka', stav.verzia.zakazkaId)
  }

  const operacie: Operacia[] =
    p.katalogPolozkaId === katalogPolozkaId ? [] : [{ typ: 'polozka.uprav', modul: m.kod, id: p.id, zmeny: { katalogPolozkaId } }]
  let ulozenie: VysledokUlozeniaDoCennika['ulozenie'] = null
  if (vstup.zapisatOdkaz && operacie.length > 0) {
    // vnorená transakcia (savepoint) – zlyhanie vráti aj položku cenníka
    ulozenie = await ulozDavkuDb(
      tx as unknown as Databaza,
      {
        id: vstup.zapisatOdkaz.davkaId,
        verziaRozpoctuId: stav.verzia.id,
        operacie,
        ocakavaneVerzie: { [`polozka:${p.id}`]: vstup.zapisatOdkaz.ocakavanaVerziaPolozky },
        zdroj: 'rucne',
        spatZnova: null,
        navrhId: null,
      },
      ktoId,
    )
    if (!ulozenie.ok) throw new OdkazNeulozeny(ulozenie)
  }
  return { katalogPolozkaId, cenaId, novaPolozka, operacie, ulozenie, ...(sprava ? { sprava } : {}) }
}
