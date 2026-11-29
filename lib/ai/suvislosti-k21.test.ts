/**
 * Kolo k21 (B13, docs/KOLO-K21.md §4): kontrola „Obklad má montáž“ v 09 sa po zmene obkladu na mozaiku (iný výrobok tej
 * istej karty z plôch práce) nevypne potichu – spúšťa ju aj tvar voľby (výskyt z plôch obkladu v 01), nie iba slovo
 * „obklad“ v názve riadku.
 */
import { describe, expect, it } from 'vitest'

import type { Rozpocet } from '@/lib/kalkulacia'
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { operacieKonfiguratora } from '@/lib/konfigurator/dynamicky/zosuladenie'
import { aplikujDavku } from '@/lib/operacie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, rozpocet01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_09_ID, definicia09, konfig01Kupelna, miestnosti09, prazdnyKonfig09, rozpocet09 } from '@/lib/testy/sanita'
import { stavPoziadaviek, vyhodnotSuvislosti, PRAVIDLA } from './suvislosti'

const KOD_09 = 'baterie-sanita-obklad-dlazba-radiatory'
const DEFINICIE = { [DEFINICIA_01_ID]: definicia01(), [DEFINICIA_09_ID]: definicia09() }

/** Zákazka s 01 (štart „Kúpeľňa“) a 09 s kartou obkladu `volba` na plochách obkladu 01; riadky zosúladené ako v aplikácii. */
function zakazka(volba: string | null): Rozpocet {
  const k01 = konfig01Kupelna(miestnosti09())
  const obklad = k01.dlazdice.obklad?.vyskyty[0]
  const k09: KonfigModulu =
    volba === null || !obklad
      ? prazdnyKonfig09()
      : prazdnyKonfig09({ dlazdice: { obklad: { zapnuta: true, vyskyty: [{ id: 'o9', parametre: { vyrobok: volba }, miestnosti: [], vlastne: null, kusy: null, rozmer: null, sucasti: {}, plochy: [obklad.id] }] } } })
  let r: Rozpocet = { ...rozpocet09(null), moduly: [rozpocet01(null).moduly[0]!, rozpocet09(null).moduly[0]!] }
  let n = 0
  for (const [modul, konfig] of [['stavba-praca', k01], [KOD_09, k09]] as const) {
    const a = aplikujDavku(r, operacieKonfiguratora(r, DEFINICIE, { modul, konfig }, () => `r-${++n}`))
    if (!a.ok) throw new Error(a.chyba.dovod)
    r = a.rozpocet
  }
  return r
}

const obkladMontaz = (r: Rozpocet) => vyhodnotSuvislosti(r, KOD_09, { noveId: idVyskytov('s') }).find((s) => s.pravidlo === 'obklad-montaz')

describe('B13 – obklad a montáž podľa tvaru voľby', () => {
  const d09 = definicia09()
  const dl = d09.kroky.flatMap((k) => k.dlazdice).find((x) => x.id === 'obklad')
  const par = dl?.parametre.find((p) => 'volby' in p)
  const volby = par && 'volby' in par ? par.volby : []
  const obklad = volby.find((v) => !/mozaik/i.test(v.nazov))
  const mozaika = volby.find((v) => /mozaik/i.test(v.nazov))

  it('karta „Obklad …“ aj „Mozaika …“: „Obklad má montáž“ ostáva splnené (montáž je práca, z ktorej plôch sa ráta)', () => {
    expect(obklad && mozaika).toBeTruthy()
    const s1 = obkladMontaz(zakazka(obklad!.id))
    expect(s1).toMatchObject({ stav: 'splnene', text: 'Obklad má montáž' })
    const r = zakazka(mozaika!.id)
    const riadok = r.moduly.find((m) => m.kod === KOD_09)?.polozky.find((p) => p.konfigKluc === 'o9:hl')
    // názov riadku obklad nemenuje – predtým súvislosť potichu zmizla
    expect(riadok?.predmet).not.toMatch(/obklad/i)
    const s2 = obkladMontaz(r)
    expect(s2).toMatchObject({ stav: 'splnene', text: 'Obklad má montáž' })
    expect(s2?.spustace.map((x) => x.predmet)).toEqual([riadok?.predmet])
    // nasucho („Pridať prácu“) to isté porovnanie
    expect(stavPoziadaviek(r, KOD_09, PRAVIDLA.find((p) => p.kod === 'obklad-montaz')!)?.map((x) => x.stav)).toEqual(['splnena'])
  })

  it('karta bez plôch práce ani zákazka bez 09 nič nové nespustia; pokládka dlažby obklad nespustí', () => {
    expect(obkladMontaz(zakazka(null))).toBeUndefined()
    const s = vyhodnotSuvislosti(zakazka(mozaika!.id), KOD_09, { noveId: idVyskytov('s') }).map((x) => x.pravidlo)
    expect(s.filter((x) => x === 'obklad-montaz')).toHaveLength(1)
    expect(s).not.toContain('dlazba-pokladka')
  })
})
