/**
 * Akcie konfigurátora 02 Stavba – materiál (docs/KONFIGURATOR-MATERIAL.md §6): pridanie skupiny s odporúčaným
 * variantom (zdroje v kontexte), rýchly štart ku všetkým prácam, „Ako sa to ráta“ (`nastavAko`), vlastný variant
 * materiálu a vlastný materiál v skupine.
 */
import { describe, expect, it } from 'vitest'
import { generujModul } from '@/lib/kalkulacia/konfigurator'
import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import type { KonfigModulu, ParameterSVolbami, VlastnaVolbaDef } from '@/lib/kalkulacia/konfigurator/typy'
import { idVyskytov, miestnostiVzoru } from '@/lib/testy/konfigurator'
import { definicia02, konfig01, konfig02, PRIRAZKA_02, vstup02, vyskyt, zdroj01 } from '@/lib/testy/material'
import {
  dlazdicaKonfigu,
  nastavAko,
  nastavMnozstvoSucasti,
  praceDlazdice,
  prepniDlazdicu,
  prepniSucast,
  pridajVlastnuPracu,
  pridajVlastnuVolbu,
  rychlyStart,
  vlastnaVolba,
  zapniDlazdicu,
  zdrojVlastnehoMaterialu,
  type KontextAkcie,
  type VstupVlastnejVolby,
} from './akcie'

const D2 = definicia02()
const OBKLAD_120 = konfig01({ obklad: [vyskyt('o1', { miestnosti: ['m5'], parametre: { format: 'f120x60' } })], nivelizacia: [vyskyt('n1', { miestnosti: ['m1'] })] })
const kontext = (k01: KonfigModulu | null = OBKLAD_120, zdroje = true): KontextAkcie => ({
  definicia: D2,
  miestnosti: miestnostiVzoru(),
  vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI },
  noveId: idVyskytov('g'),
  ...(zdroje ? { zdroje: zdroj01(k01) } : {}),
})
const gen = (k02: KonfigModulu, k01: KonfigModulu | null = OBKLAD_120) => generujModul(vstup02(k02, k01))
const parameter = (dl: string, p: string) => dlazdicaKonfigu(D2, konfig02({}), dl)?.dlazdica.parametre.find((x) => x.id === p) as ParameterSVolbami & { vlastna: VlastnaVolbaDef | null }
const prazdnyVstup: VstupVlastnejVolby = { nazov: '', a: null, b: null, cena: null, percento: null, vyska: null }

describe('pridanie skupiny a rýchly štart so zdrojmi', () => {
  it('obklad 120 × 60: skupina začne na odporúčanom Flexibilnom; 30 × 60 na Štandardnom; bez zdrojov predvolený', () => {
    const z = zapniDlazdicu(kontext(), konfig02({}), 'matObklad')
    expect(z.konfig.dlazdice.matObklad?.vyskyty[0]?.parametre).toMatchObject({ lepidlo: 'flex', rezerva: 'r10' })
    const k30 = konfig01({ obklad: [vyskyt('o1', { miestnosti: ['m5'], parametre: { format: 'f30x60' } })] })
    expect(zapniDlazdicu(kontext(k30), konfig02({}), 'matObklad').konfig.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo).toBe('stan')
    expect(zapniDlazdicu(kontext(OBKLAD_120, false), konfig02({}), 'matObklad').konfig.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo).toBe('stan')
    // potom sa variant sám nemení: vypnutie a zapnutie vráti pamätaný výskyt
    const vyp = prepniDlazdicu(kontext(k30), z.konfig, 'matObklad')
    expect(prepniDlazdicu(kontext(k30), vyp.konfig, 'matObklad').konfig.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo).toBe('flex')
    // práce dlaždice: skupina áno, dlaždica bez väzby nie
    expect(praceDlazdice(kontext(), dlazdicaKonfigu(D2, konfig02({}), 'matObklad')!.dlazdica)?.map((v) => v.vyskyt)).toEqual(['o1'])
    expect(praceDlazdice(kontext(), dlazdicaKonfigu(D2, konfig02({}), 'vodoinst')!.dlazdica)).toBeUndefined()
    expect(praceDlazdice(kontext(OBKLAD_120, false), dlazdicaKonfigu(D2, konfig02({}), 'matObklad')!.dlazdica)).toBeUndefined()
  })

  it('„Materiál ku všetkým prácam“ pridá skupiny k prácam zákazky s odporúčaným variantom; bez zdrojov nepridá nič', () => {
    const k = rychlyStart(kontext(), konfig02({}), 'vsetko')
    expect(Object.keys(k.dlazdice).sort()).toEqual(['matNivelizacia', 'matObklad'])
    expect(k.dlazdice.matObklad?.vyskyty[0]?.parametre.lepidlo).toBe('flex')
    expect(gen(k).riadky.length).toBeGreaterThan(0)
    const h = rychlyStart(kontext(), konfig02({}), 'hmoty')
    expect(h.dlazdice.matObklad?.vyskyty[0]?.sucasti).toEqual({ paska: { zapnuta: false } })
    expect(Object.keys(rychlyStart(kontext(OBKLAD_120, false), konfig02({}), 'vsetko').dlazdice)).toEqual([])
    expect(rychlyStart(kontext(), konfig02({}), 'nieje')).toEqual(konfig02({}))
  })
})

describe('Ako sa to ráta', () => {
  it('prepis spotreby a balenia pre zvolený variant prepočíta riadok; iný variant ho nemá; null vráti predvolené', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g', { parametre: { lepidlo: 'flex' } })] })
    const lepidlo = (k: KonfigModulu) => gen(k).riadky.find((r) => r.konfigKluc === 'g:lepidlo')?.mnozstvo
    expect(lepidlo(k02)).toBe('5')
    const viac = nastavAko(k02, 'matObklad', 'g', 'lepidlo', 'flex', { spotreba: '11', balenie: '25' })
    expect(viac.dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { flex: { spotreba: '11', balenie: '25' } } })
    expect(lepidlo(viac)).toBe('10')
    expect(gen(viac).vyskyty.g?.sucasti.find((s) => s.id === 'lepidlo')?.vypocet?.upravene).toBe(true)
    // prepnutie na Štandardné: prepis flex sa neuplatní
    const stan = { ...viac, dlazdice: { matObklad: { zapnuta: true, vyskyty: [{ ...viac.dlazdice.matObklad!.vyskyty[0]!, parametre: { lepidlo: 'stan' } }] } } }
    expect(gen(stan).vyskyty.g?.sucasti.find((s) => s.id === 'lepidlo')?.vypocet).toMatchObject({ spotreba: '4', upravene: false })
    // vypnutie súčasti a „prepočítať“ prepis nezmažú; „vrátiť predvolené“ zmaže iba prepis variantu
    const vyp = prepniSucast(viac, 'matObklad', 'g', 'lepidlo', false)
    expect(vyp.dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { flex: { spotreba: '11', balenie: '25' } }, zapnuta: false })
    expect(nastavMnozstvoSucasti(viac, 'matObklad', 'g', 'lepidlo', null).dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { flex: { spotreba: '11', balenie: '25' } } })
    const dva = nastavAko(viac, 'matObklad', 'g', 'lepidlo', 'stan', { spotreba: '4.5' })
    expect(nastavAko(dva, 'matObklad', 'g', 'lepidlo', 'flex', null).dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { stan: { spotreba: '4.5' } } })
    expect(nastavAko(viac, 'matObklad', 'g', 'lepidlo', 'flex', null).dlazdice.matObklad?.vyskyty[0]?.sucasti).toEqual({})
    expect(nastavAko(viac, 'matObklad', 'g', 'lepidlo', 'flex', {}).dlazdice.matObklad?.vyskyty[0]?.sucasti).toEqual({})
    // ručné množstvo s prepisom „Ako“ ostane spolu
    expect(nastavMnozstvoSucasti(viac, 'matObklad', 'g', 'lepidlo', '3').dlazdice.matObklad?.vyskyty[0]?.sucasti.lepidlo).toEqual({ ako: { flex: { spotreba: '11', balenie: '25' } }, mnozstvo: '3' })
  })
})

describe('vlastný variant a vlastný materiál', () => {
  it('„+ vlastné“ lepidlo: názov, balenie, cena za balenie – cena na kľúči výrobku, riadok s názvom variantu', () => {
    const p = parameter('matObklad', 'lepidlo')
    const v = vlastnaVolba(p, { ...prazdnyVstup, nazov: ' Lepidlo Mapei ', balenie: '20', cena: '15.5' }, 'u1')
    expect(v).toEqual({ ok: true, volba: { id: 'x-u1', nazov: 'Lepidlo Mapei', kratko: null, nazovVRiadku: null, neutralna: false, znacky: [], katalog: null, rozmer: null, balenie: '20' }, cena: '15.5' })
    expect(vlastnaVolba(p, { ...prazdnyVstup, nazov: 'X', cena: '1' }, 'u2')).toMatchObject({ ok: true, volba: { id: 'x-u2' } })
    expect((vlastnaVolba(p, { ...prazdnyVstup, nazov: 'X', cena: '1' }, 'u2') as { volba: object }).volba).not.toHaveProperty('balenie')
    expect(vlastnaVolba(p, { ...prazdnyVstup, cena: '1' }, 'u')).toEqual({ ok: false, pole: 'nazov', chyba: 'Doplňte názov.' })
    expect(vlastnaVolba(p, { ...prazdnyVstup, nazov: 'X', balenie: '0', cena: '1' }, 'u')).toEqual({ ok: false, pole: 'balenie', chyba: 'Balenie musí byť kladné číslo.' })
    expect(vlastnaVolba(p, { ...prazdnyVstup, nazov: 'X' }, 'u')).toEqual({ ok: false, pole: 'cena', chyba: 'Doplňte cenu.' })
    if (!v.ok) throw new Error('voľba')
    const k02 = konfig02({ matObklad: [vyskyt('g', { parametre: { lepidlo: 'flex' } })] })
    const s = pridajVlastnuVolbu(k02, 'matObklad', 'lepidlo', 'g', v.volba, v.cena, { snimka: undefined, prirazka: PRIRAZKA_02 })
    expect(s.prepisyCien['matObklad.lepidlo.x-u1']).toEqual({ predajMj: '15.5', nakupMj: expect.any(String) })
    const r = gen(s).riadky.find((x) => x.konfigKluc === 'g:lepidlo')
    // 20,24 m² × 4 kg (spotreba pravidla) × 1,1 ÷ 20 kg → 5 vriec Lepidlo Mapei
    expect([r?.predmet, r?.mnozstvo]).toEqual(['Lepidlo Mapei – obklad stien', '5'])
    expect(gen(s).vyskyty.g?.sucasti.find((x) => x.id === 'lepidlo')?.zdrojCeny).toBe('vlastna')
  })

  it('„+ Vlastný materiál“ v skupine: kusy aj zadané množstvo, riadok za skupinou; zlé množstvo; MJ → zdroj', () => {
    const k02 = konfig02({ matObklad: [vyskyt('g')] })
    const vstup = { krok: 'obklady', nazov: 'Kotvy', mj: 'ks', cena: '2', zdroj: 'kusy' as const, katalog: null, skupina: 'matObklad', mnozstvo: '6' }
    const v = pridajVlastnuPracu(kontext(), k02, vstup, { prirazka: PRIRAZKA_02, predajKatalogu: null })
    if (!v.ok) throw new Error(v.chyba)
    expect(v.konfig.vlastneDlazdice.at(-1)).toMatchObject({ nazov: 'Kotvy', skupina: 'matObklad', mnozstvo: 'kusy' })
    expect(v.konfig.dlazdice[v.dlazdica]?.vyskyty[0]?.kusy).toBe('6')
    const g = gen(v.konfig)
    const i = g.riadky.findIndex((r) => r.dlazdica === v.dlazdica)
    expect(g.riadky[i]).toMatchObject({ predmet: 'Kotvy', mnozstvo: '6' })
    expect(g.riadky.slice(0, i).every((r) => r.dlazdica === 'matObklad')).toBe(true)
    const m = pridajVlastnuPracu(kontext(), k02, { ...vstup, mj: 'm²', zdroj: 'rucne', mnozstvo: '2.555' }, { prirazka: PRIRAZKA_02, predajKatalogu: null })
    if (!m.ok) throw new Error(m.chyba)
    expect(m.konfig.dlazdice[m.dlazdica]?.vyskyty[0]?.vlastne).toBe('2.555')
    expect(pridajVlastnuPracu(kontext(), k02, { ...vstup, mnozstvo: '0' }, { prirazka: PRIRAZKA_02, predajKatalogu: null })).toEqual({ ok: false, pole: 'mnozstvo', chyba: 'Množstvo musí byť kladné číslo.' })
    // bez množstva predvolené (1)
    const b = pridajVlastnuPracu(kontext(), k02, { ...vstup, mnozstvo: null }, { prirazka: PRIRAZKA_02, predajKatalogu: null })
    expect(b.ok && b.konfig.dlazdice[b.dlazdica]?.vyskyty[0]?.kusy).toBeNull()
    expect([zdrojVlastnehoMaterialu('ks'), zdrojVlastnehoMaterialu(' vrece '), zdrojVlastnehoMaterialu('m²'), zdrojVlastnehoMaterialu('kg')]).toEqual(['kusy', 'kusy', 'rucne', 'rucne'])
  })
})
