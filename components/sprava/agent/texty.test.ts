import { describe, expect, it } from 'vitest'
import type { KonfiguratorEditora } from '@/lib/data/agent/zvyklosti'
import type { VyskytStartu } from '@/lib/kalkulacia/konfigurator'
import { NB } from '@/lib/kalkulacia/format'
import {
  datum,
  vetaPoloziekDlazdic,
  hlaskaPrijatia,
  hodnotyTextov,
  nadpisNavrhu,
  nadpisPracKroku,
  praceKroku,
  riadkyTextov,
  STITOK_POVODU,
  textMiestnostiStartu,
  textMnozstva,
  textNakladuAi,
  textPoctuSkriptov,
  textPouzitia,
  textPrepoctu,
  textSplatok,
  textStatistiky,
  textTerminu,
  textZakaziekDokazu,
  veciEditora,
  vetaKrokuSpravy,
  vetaPolozky,
  vetaPrijatia,
} from './texty'

/** pevná medzera → obyčajná (čitateľné očakávania) */
const t = (x: string) => x.replaceAll(NB, ' ')
const nazov = (kod: string) => ({ 'stavba-praca': 'Stavba – práca', okna: 'Okná' })[kod] ?? kod
const vymera = (kod: string) => ({ steny: 'Plocha stien' })[kod] ?? kod

describe('texty Správy → Agent', () => {
  it('veta kroku s vecami ako panel Agent (fáza C k20): veci z aktívnych definícií, bez nich práce', () => {
    const krok = { druh: 'rychlyStart', modul: 'zdravotechnika', nazov: 'Z', start: { druh: 'vyskyty', vyskyty: ['merace', 'wc', 'umyvadlo', 'pomocny'].map((dlazdica) => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null })) } } as const
    const veci = veciEditora([{ kod: 'zdravotechnika', veci: ['wc', 'umyvadlo', 'sprcha'] }, { kod: 'stavba-praca', veci: [] }])
    expect(veci).toEqual({ zdravotechnika: ['wc', 'umyvadlo', 'sprcha'], 'stavba-praca': [] })
    expect(t(vetaKrokuSpravy(krok, () => 'Zdravotechnika', veci))).toBe('Zvoliť 2 práce a 2 veci v konfigurátore Zdravotechnika')
    expect(t(vetaKrokuSpravy(krok, () => 'Zdravotechnika'))).toBe('Zvoliť 4 práce v konfigurátore Zdravotechnika')
    // nadpis zoznamu ladí s vetou; neznámu dlaždicu (štart ju preskočí) nerátá
    const konf = { dlazdice: { merace: 'Presun meračov', wc: 'WC závesné', umyvadlo: 'Umývadlo', pomocny: 'Pomocný materiál' }, veci: ['wc', 'umyvadlo', 'sprcha'] }
    expect(nadpisPracKroku(krok.start.vyskyty, konf)).toBe('Práce a veci (4)')
    expect(nadpisPracKroku([{ dlazdica: 'wc' }, { dlazdica: 'umyvadlo' }, { dlazdica: 'zmazana' }], konf)).toBe('Veci (2)')
    expect(nadpisPracKroku([{ dlazdica: 'merace' }], konf)).toBe('Práce (1)')
    expect(nadpisPracKroku([{ dlazdica: 'merace' }], undefined)).toBe('Práce (0)')
  })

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
    // kolo k21 C11: bez „0 s AI“ vedľa nákladu za AI
    expect(t(textStatistiky({ bezAi: 41, sAi: 6 }))).toBe('Tento mesiac agent spravil 41 úloh bez AI (skripty a pravidlá) a 6 voľných príkazov s AI.')
    expect(t(textStatistiky({ bezAi: 1, sAi: 0 }))).toBe('Tento mesiac agent spravil 1 úlohu bez AI (skripty a pravidlá) a žiadny voľný príkaz s AI.')
    expect(t(textStatistiky({ bezAi: 0, sAi: 2 }))).toBe('Tento mesiac agent spravil 0 úloh bez AI (skripty a pravidlá) a 2 voľné príkazy s AI.')
    expect(textStatistiky({ bezAi: 0, sAi: 0 })).toBe('Tento mesiac agent zatiaľ nič nerobil.')
    // fáza C k22: rozpis má voľné príkazy agenta, úlohy s AI nie sú – nadpis netvrdí opak rozpisu
    const sPrikazmi = { spolu: '0.1883', casti: [{ nazov: 'sprievodca novej zákazky', nakladUsd: '0.1666' }, { nazov: 'voľné príkazy agenta', nakladUsd: '0.0217' }] }
    const bezPrikazov = { spolu: '0.1666', casti: [{ nazov: 'sprievodca novej zákazky', nakladUsd: '0.1666' }] }
    expect(textStatistiky({ bezAi: 0, sAi: 0 }, sPrikazmi)).toBe('Tento mesiac agent nespravil žiadnu úlohu bez AI (skripty a pravidlá).')
    expect(t(textStatistiky({ bezAi: 3, sAi: 0 }, sPrikazmi))).toBe('Tento mesiac agent spravil 3 úlohy bez AI (skripty a pravidlá).')
    expect(t(textStatistiky({ bezAi: 3, sAi: 2 }, sPrikazmi))).toBe('Tento mesiac agent spravil 3 úlohy bez AI (skripty a pravidlá) a 2 voľné príkazy s AI.')
    expect(textStatistiky({ bezAi: 0, sAi: 0 }, bezPrikazov)).toBe('Tento mesiac agent zatiaľ nič nerobil.')
    expect(textStatistiky({ bezAi: 0, sAi: 0 }, { spolu: '0', casti: [] })).toBe('Tento mesiac agent zatiaľ nič nerobil.')
    // náklad AI tento mesiac – suma ako v tabuľke Spotreba (usd: 2 – 4 desatinné miesta)
    expect(t(textNakladuAi('0.21'))).toBe('AI tento mesiac stála 0,21 USD – platí sa pri sprievodcovi novej zákazky, textoch ponuky, návrhoch cien a voľných príkazoch agenta.')
    expect(t(textNakladuAi('0.012345'))).toBe('AI tento mesiac stála 0,0123 USD – platí sa pri sprievodcovi novej zákazky, textoch ponuky, návrhoch cien a voľných príkazoch agenta.')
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
    // konfigurátor skloňovaný (k23 b-C9)
    expect(vetaPrijatia(zvycajne, nazov)).toBe('V Stavbe – práca vám agent v Skladaní pripomenie „Silikón“, keď v ponuke bude „Obklad“ – bez AI.')
    expect(vetaPrijatia({ ...zvycajne, modul: 'okna' }, nazov)).toBe('V konfigurátore Okná vám agent v Skladaní pripomenie „Silikón“, keď v ponuke bude „Obklad“ – bez AI.')
    expect(hlaskaPrijatia(zvycajne, nazov)).toBe('Pravidlo je prijaté – v Stavbe – práca ho agent v Skladaní ukáže v Súvislostiach.')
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

describe('práce kroku „Zvoliť N prác“ (kolo k20 C3)', () => {
  const volba = (id: string, nazov: string, x: { kratko?: string; neutralna?: boolean; znacky?: string[] } = {}) => ({
    id,
    nazov,
    kratko: x.kratko ?? null,
    nazovVRiadku: null,
    neutralna: x.neutralna ?? false,
    znacky: x.znacky ?? [],
  })
  const farebna = { parameter: 'farba', znacka: 'farebna' }
  const konf: KonfiguratorEditora = {
    kod: 'stavba-praca',
    cislo: 1,
    nazov: 'Stavba – práca',
    dynamicky: true,
    rychleStarty: [],
    // silikón je dlaždica z detailov kroku Obklady
    dlazdice: { malba: 'Maľba', obklad: 'Obklad stien', silikon: 'Silikónovanie', dlazba: 'Dlažba', omietka: 'Stará omietka' },
    parametreDlazdic: {
      malba: [
        { id: 'farba', typ: 'volby', podmienka: null, predvolena: 'biela', volby: [volba('biela', 'Biela'), volba('far', 'Farebná', { znacky: ['farebna'] })] },
        { id: 'rozsah', typ: 'volby', podmienka: farebna, predvolena: 'cela', volby: [volba('cela', 'Celá miestnosť', { neutralna: true }), volba('stena', 'Jedna stena', { kratko: '1 stena' })] },
        { id: 'co', typ: 'volby', podmienka: { nie: farebna }, predvolena: 'oboje', volby: [volba('oboje', 'Steny aj stropy', { neutralna: true }), volba('steny', 'Len steny')] },
      ],
      dlazba: [{ id: 'demontaz', typ: 'prepinac', podmienka: null, kratko: 's demontážou' }],
    },
    textyMiestnosti: { vsetky: 'celý byt', ziadne: 'bez miestnosti' },
    veci: [],
  }
  const sablona = [
    { nazov: 'Obývačka', znacky: ['izba', 'obyvacka'] },
    { nazov: 'Kuchyňa', znacky: ['kuchyna', 'izba'] },
    { nazov: 'Spálňa', znacky: ['izba'] },
    { nazov: 'Detská izba', znacky: ['izba'] },
    { nazov: 'Kúpeľňa', znacky: ['mokra', 'kupelna', 'izba'] },
    { nazov: 'WC', znacky: ['mokra', 'izba', 'wc'] },
    { nazov: 'Balkón', znacky: ['vonkajsia'] },
  ]
  const vs = (dlazdica: string, x: Partial<VyskytStartu> = {}): VyskytStartu => ({ dlazdica, miestnosti: null, parametre: {}, mnozstvo: null, ...x })

  it('dlaždica z detailov kroku má svoj názov; jeden výskyt bez odlíšenia; žiadny riadok „práca“', () => {
    const v = praceKroku([vs('omietka', { miestnosti: { druh: 'vsetky' } }), vs('obklad', { miestnosti: { druh: 'soZnackou', znacky: ['kupelna'] } }), vs('silikon')], konf, sablona)
    expect(v).toEqual({ prace: ['Stará omietka', 'Obklad stien', 'Silikónovanie'], preskocene: 0 })
  })

  it('dve maľby: voľby a miestnosti, ktoré nemajú obe (biela celý byt × farebná stena v obývačke)', () => {
    const v = praceKroku(
      [
        vs('malba', { miestnosti: { druh: 'vsetky' } }),
        vs('malba', { miestnosti: { druh: 'prvaSoZnackou', znacka: 'obyvacka' }, parametre: { farba: 'far', rozsah: 'stena', stena: { z: 'dlhsiaStranaMiestnosti' }, odtien: 'DULUX' } }),
      ],
      konf,
      sablona,
    )
    expect(v.prace).toEqual(['Maľba – Biela · celý byt', 'Maľba – Farebná · 1 stena · Obývačka'])
  })

  it('rovnaká časť všetkých výskytov sa vynechá; úplne rovnaké výskyty dostanú poradie', () => {
    const dlazby = praceKroku(
      [vs('dlazba', { miestnosti: { druh: 'soZnackou', znacky: ['mokra'] }, parametre: { demontaz: true } }), vs('dlazba', { miestnosti: { druh: 'soZnackou', znacky: ['kuchyna'] }, parametre: { demontaz: true } })],
      konf,
      sablona,
    )
    expect(dlazby.prace).toEqual(['Dlažba – Kúpeľňa, WC', 'Dlažba – Kuchyňa'])
    expect(praceKroku([vs('malba'), vs('malba'), vs('obklad')], konf, sablona).prace).toEqual(['Maľba (1)', 'Maľba (2)', 'Obklad stien'])
    // zapnutý prepínač odlíši
    expect(praceKroku([vs('dlazba', { parametre: { demontaz: true } }), vs('dlazba')], konf, sablona).prace).toEqual(['Dlažba – s demontážou', 'Dlažba'])
  })

  it('dlaždica, ktorú konfigurátor už neponúka, sa preskočí; konfigurátor bez definície nemá práce', () => {
    expect(praceKroku([vs('malba'), vs('zmazana'), vs('ina')], konf, sablona)).toEqual({ prace: ['Maľba'], preskocene: 2 })
    expect(praceKroku([vs('malba')], undefined, sablona)).toEqual({ prace: [], preskocene: 1 })
  })

  it('miestnosti výskytu slovami: celý byt, bez miestnosti, mená šablóny, inak značky ľudsky', () => {
    const texty = konf.textyMiestnosti
    expect(textMiestnostiStartu(null, texty, sablona)).toBeNull()
    expect(textMiestnostiStartu({ druh: 'vsetky' }, texty, sablona)).toBe('celý byt')
    expect(textMiestnostiStartu({ druh: 'vsetky' }, null, sablona)).toBe('všetky miestnosti')
    expect(textMiestnostiStartu({ druh: 'ziadne' }, texty, sablona)).toBe('bez miestnosti')
    expect(textMiestnostiStartu({ druh: 'ziadne' }, null, sablona)).toBe('bez miestnosti')
    expect(textMiestnostiStartu({ druh: 'soZnackou', znacky: ['izba'], okrem: ['mokra', 'kuchyna'] }, texty, sablona)).toBe('Obývačka, Spálňa, Detská izba')
    expect(textMiestnostiStartu({ druh: 'bezZnaciek', znacky: ['mokra', 'kuchyna'] }, texty, sablona)).toBe('Obývačka, Spálňa a 2 ďalšie')
    expect(textMiestnostiStartu({ druh: 'soZnackou', znacky: ['izba', 'vonkajsia'] }, texty, sablona)).toBe('celý byt')
    // šablóna bez takej miestnosti
    expect(textMiestnostiStartu({ druh: 'prvaSoZnackou', znacka: 'chodba' }, texty, sablona)).toBe('chodba')
    expect(textMiestnostiStartu({ druh: 'soZnackou', znacky: ['satnik', 'pod-strechou'] }, texty, sablona)).toBe('satnik, pod strechou')
    expect(textMiestnostiStartu({ druh: 'soZnackou', znacky: ['mokra'], okrem: ['mokra'] }, texty, sablona)).toBe('mokrá miestnosť okrem: mokrá miestnosť')
    expect(textMiestnostiStartu({ druh: 'bezZnaciek', znacky: ['izba', 'vonkajsia'] }, texty, sablona)).toBe('okrem: izba, vonkajšia')
  })
})

describe('kolo k24 b-A5 – položky skriptu zo zvyklosti, ktoré dávajú dlaždice', () => {
  const p = (id: string, nazov: string) => ({ katalogPolozkaId: id, nazov })
  const kroky = [p('a', 'HÁČIKY'), p('b', 'Zrkadlo'), p('c', 'RÁM')]
  it('všetky, časť menom, jedna, žiadna', () => {
    expect(vetaPoloziekDlazdic(kroky, ['a', 'b', 'c', 'x'])).toBe('Tieto položky dávajú dlaždice – v nových zákazkách ich skript nepridá.')
    expect(vetaPoloziekDlazdic([p('a', 'HÁČIKY')], ['a'])).toBe('Túto položku dáva dlaždica – v nových zákazkách ju skript nepridá.')
    expect(vetaPoloziekDlazdic(kroky, ['a', 'b'])).toBe('Položky „HÁČIKY“ a „Zrkadlo“ dávajú dlaždice – v nových zákazkách ich skript nepridá.')
    expect(vetaPoloziekDlazdic(kroky, ['c'])).toBe('Položku „RÁM“ dáva dlaždica – v nových zákazkách ju skript nepridá.')
    expect(vetaPoloziekDlazdic(kroky, ['x'])).toBeNull()
    expect(vetaPoloziekDlazdic(kroky, undefined)).toBeNull()
    expect(vetaPoloziekDlazdic([p('a', ''), p('b', 'B')], ['a'])).toBe('Položku „Položka bez názvu“ dáva dlaždica – v nových zákazkách ju skript nepridá.')
  })
})

