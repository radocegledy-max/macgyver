import { describe, expect, it } from 'vitest'
import { NB } from '@/lib/kalkulacia/format'
import {
  datum,
  hlaskaPrijatia,
  hodnotyTextov,
  nadpisNavrhu,
  riadkyTextov,
  STITOK_POVODU,
  textMnozstva,
  textNakladuAi,
  textPoctuSkriptov,
  textPouzitia,
  textPrepoctu,
  textSplatok,
  textStatistiky,
  textTerminu,
  textZakaziekDokazu,
  vetaPolozky,
  vetaPrijatia,
} from './texty'

/** pevná medzera → obyčajná (čitateľné očakávania) */
const t = (x: string) => x.replaceAll(NB, ' ')
const nazov = (kod: string) => ({ 'stavba-praca': 'Stavba – práca', okna: 'Okná' })[kod] ?? kod
const vymera = (kod: string) => ({ steny: 'Plocha stien' })[kod] ?? kod

describe('texty Správy → Agent', () => {
  it('použitie skriptu a dátum v Europe/Bratislava', () => {
    expect(textPouzitia(0, null)).toBe('zatiaľ nepoužitý')
    // 23:30 UTC = nasledujúci deň v Bratislave (zimný čas +1 h)
    expect(datum('2026-11-24T23:30:00.000Z')).toBe('25. 11. 2026')
    expect(textPouzitia(3, '2026-11-24T10:00:00.000Z')).toBe('3-krát · naposledy 24. 11. 2026')
    expect(STITOK_POVODU.rucne).toBeNull()
    expect(STITOK_POVODU.zvyklost).toBe('zo zvyklostí')
    expect(t(textPoctuSkriptov([{ aktivny: true }]))).toBe('1 skript')
    expect(t(textPoctuSkriptov([{ aktivny: true }, { aktivny: false }, { aktivny: true }]))).toBe('3 skripty · 1 vypnutý')
  })

  it('položka kroku a množstvo slovami', () => {
    const p = { katalogPolozkaId: 'a', nazov: 'Penetrácia', pravidlo: { druh: 'vymera' as const, kod: 'steny', koeficient: '1' } }
    expect(vetaPolozky(p, 'm2', vymera)).toBe('Penetrácia – z výmery Plocha stien')
    expect(t(textMnozstva({ druh: 'pevne', mnozstvo: '2' }, 'ks', vymera))).toBe('vždy 2 ks')
    expect(textMnozstva({ druh: 'cennik' }, 'ks', vymera)).toBe('ako v cenníku')
    expect(textMnozstva({ druh: 'vymera', kod: 'steny', koeficient: '1.1' }, 'm2', vymera)).toBe('z výmery Plocha stien × 1,1')
    expect(vetaPolozky({ ...p, nazov: '' }, 'm2', vymera)).toBe('Položka bez názvu – z výmery Plocha stien')
  })

  it('texty kroku: poznámky, termín, splátky', () => {
    expect(t(textSplatok([{ podiel: '0.3', udalost: 'po podpise' }, { podiel: '0.7', udalost: '' }]))).toBe('30 % po podpise, 70 %')
    expect(textSplatok([])).toBe('bez splátok')
    expect(textTerminu({ rezim: 'dohoda', od: null, do: null, text: '' })).toBe('dohodou')
    expect(textTerminu({ rezim: 'dohoda', od: null, do: null, text: 'cca 5 týždňov' })).toBe('cca 5 týždňov')
    expect(textTerminu({ rezim: 'datumy', od: '2026-03-01', do: '2026-03-15', text: '' })).toBe('1. 3. 2026 – 15. 3. 2026')
    expect(riadkyTextov({ druh: 'texty', modul: 'okna', poznamky: ['A', 'B'], platby: [] })).toEqual(['Poznámky: A · B', 'Splátky: bez splátok'])
  })

  it('štatistika mesiaca a čas prepočtu', () => {
    expect(t(textStatistiky({ bezAi: 41, sAi: 6 }))).toBe('Tento mesiac: 41 úloh bez AI (skripty a pravidlá), 6 s AI.')
    expect(t(textStatistiky({ bezAi: 1, sAi: 0 }))).toBe('Tento mesiac: 1 úloha bez AI (skripty a pravidlá), 0 s AI.')
    expect(textStatistiky({ bezAi: 0, sAi: 0 })).toBe('Tento mesiac agent zatiaľ nič nerobil.')
    // náklad AI tento mesiac – suma ako v tabuľke Spotreba (usd: 2 – 4 desatinné miesta)
    expect(t(textNakladuAi('0.21'))).toBe('AI tento mesiac stála 0,21 USD (všetky použitia vrátane sprievodcu a textov).')
    expect(t(textNakladuAi('0.012345'))).toBe('AI tento mesiac stála 0,0123 USD (všetky použitia vrátane sprievodcu a textov).')
    expect(textNakladuAi('0')).toBe('AI tento mesiac nestála nič.')
    expect(textNakladuAi('0.000000')).toBe('AI tento mesiac nestála nič.')
    expect(textPrepoctu('2026-11-24T09:05:00.000Z')).toBe('Naposledy prepočítané 24. 11. 2026 o 10:05.')
    expect(textPrepoctu(null)).toMatch(/po každom odoslaní ponuky/)
  })

  it('návrhy zo zvyklostí slovami', () => {
    const skript = { druh: 'skript' as const, nazov: 'Zvyčajné položky – Okná', frazy: [], kroky: [{ druh: 'konfiguratory' as const, kody: ['okna'] }] }
    expect(nadpisNavrhu(skript, nazov)).toBe('Nový skript: Zvyčajné položky – Okná')
    expect(vetaPrijatia(skript, nazov)).toMatch(/v Skriptoch/)
    expect(hlaskaPrijatia(skript, nazov, 'Zvyčajné položky – Okná')).toBe('Skript „Zvyčajné položky – Okná“ je v Skriptoch.')
    const zvycajne = { druh: 'zvycajne' as const, modul: 'stavba-praca', ak: { id: 'a', nazov: 'Obklad' }, pridat: { id: 'b', nazov: 'Silikón' }, pravidlo: { druh: 'cennik' as const } }
    expect(nadpisNavrhu(zvycajne, nazov)).toBe('K „Obklad“ zvyčajne aj „Silikón“')
    expect(vetaPrijatia(zvycajne, nazov)).toBe('V Skladaní Stavba – práca vám agent pripomenie „Silikón“, keď v ponuke bude „Obklad“ – bez AI.')
    const prirazka = { druh: 'prirazka' as const, modul: 'okna', prirazka: '0.25', predvolena: '0.2' }
    expect(t(nadpisNavrhu(prirazka, nazov))).toBe('Predvolená prirážka Okná: 25 %')
    expect(t(vetaPrijatia(prirazka, nazov))).toBe('Nové zákazky dostanú v Okná prirážku 25 % namiesto 20 %. Existujúce sa nezmenia.')
    const texty = { druh: 'texty' as const, modul: 'okna', pole: 'termin' as const, hodnota: { rezim: 'dohoda' as const, od: null, do: null, text: '4 týždne' }, predvolena: { rezim: 'dohoda' as const, od: null, do: null, text: '' } }
    expect(nadpisNavrhu(texty, nazov)).toBe('Predvolený termín – Okná')
    expect(hodnotyTextov(texty)).toEqual({ nova: '4 týždne', doterajsia: 'dohodou' })
    expect(nadpisNavrhu({ druh: 'prikaz', text: 'pridaj obklad', kluc: 'pridaj obklad', kroky: [] }, nazov)).toBe('Nový skript z príkazu „pridaj obklad“')
    // rozbalenie dôkazu: ponuky (rovnaké číslo ako „v N“), pri opakovanom príkaze zákazky
    const zakazky = [{ id: 'a', cislo: '2026-001', nazov: 'A' }, { id: 'b', cislo: '2026-002', nazov: 'B' }]
    expect(textZakaziekDokazu({ zakazky }, 'skript')).toBe('Z ktorých ponúk (2)')
    expect(textZakaziekDokazu({ zakazky }, 'zvycajne')).toBe('Z ktorých ponúk (2)')
    expect(textZakaziekDokazu({ zakazky: zakazky.slice(0, 1) }, 'prikaz')).toBe('V ktorých zákazkách (1)')
  })
})
