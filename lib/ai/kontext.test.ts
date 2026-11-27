import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { polozka, upravPolozku } from '@/lib/testy/data'
import { POVODNA, zakazkaSVolbami } from '@/lib/testy/integracie'
import { vzorovaZakazka } from '@/lib/testy/operacie'

import { VYCHODZI_VYPOCET_MIESTNOSTI } from '@/lib/kalkulacia/konfigurator/miestnosti'
import { prepniDlazdicu, rychlyStart, zapniDlazdicu } from '@/lib/konfigurator/dynamicky/akcie'
import { DEFINICIA_01_ID, definicia01, idVyskytov, miestnostiVzoru, prazdnyKonfig, rozpocet01 } from '@/lib/testy/konfigurator'
import { DEFINICIA_03_ID, definicia03, konfig03, rozpocet03, vec } from '@/lib/testy/zdravotechnika'
import { DEFINICIA_04_ID, definicia04, konfig04, rozpocet04, vec04 } from '@/lib/testy/elektroinstalacia'
import { DEFINICIA_05_ID, definicia05, konfig05, podlaha05, rozpocet05 } from '@/lib/testy/podlaha'
import { NASTROJE_AGENTA, NASTROJE_AGENTA_PRACE } from './agent'
import { NASTROJE } from './nastroje'
import { NASTROJE_DYNAMICKEHO } from './poradca'
import { POKYNY } from './prompty'
import { definicieNastrojov } from './slucka'

import {
  citliveRetazce,
  kodyPrac,
  kontextModulu,
  maskujPoziadavku,
  maskujText,
  textKonfiguratorovPrac,
  textKontextu,
  textPracZakazky,
  udajePreModel,
  VETA_NEPLATITELA_PRE_MODEL,
  ZASTUPNY_TEXT,
} from './kontext'

describe('kontext pre model a súkromie', () => {
  it('kontext je iba z rozpočtu: bez poznámok položiek, s výsledkami enginu', () => {
    let r = vzorovaZakazka()
    r = upravPolozku(r, 'stavba-praca', 9, { internaPoznamka: 'tajná poznámka', poznamka: 'pre klienta p. Nováka' })
    const text = textKontextu(r, 'stavba-praca')
    expect(text).toContain('<zakazka>')
    expect(text).toContain('<otvoreny_modul>')
    expect(text).not.toContain('tajná poznámka')
    expect(text).not.toContain('Nováka')
    const k = kontextModulu(r, 'stavba-praca')!
    expect(k.sucty).toEqual({ naklad: '7411.32', predaj: '8893.58', zisk: '1482.26' })
    const p25 = k.polozky.find((p) => p.id === polozka(r, 'stavba-praca', 25).id)!
    expect(p25).toMatchObject({ vazba: 'steny', mnozstvo: '72.8', nakupMj: '0.8', rezim: 'inherit', stav: [] })
    expect(k.polozky.filter((p) => p.stav.includes('bez ceny'))).toHaveLength(4)
    expect(kontextModulu(r, 'neexistuje')).toBeNull()
  })

  it('firma, ktorá nie je platiteľ DPH (kolo k10): kontext povie, že sumy sú konečné, bez sadzby a sumy s DPH', () => {
    const r = { ...vzorovaZakazka(), prenesenieDanovejPovinnosti: true }
    const platitel = JSON.parse(textKontextu(r, null).replace(/^<zakazka>|<\/zakazka>$/g, ''))
    expect(platitel).toMatchObject({ platitelDph: true, sadzbaDph: '0', prenesenieDanovejPovinnosti: true, sucty: { predaj: '66131.21', sDph: '66131.21' } })
    const z = JSON.parse(textKontextu(r, null, false).replace(/^<zakazka>|<\/zakazka>$/g, ''))
    expect(z).toMatchObject({ platitelDph: false, dph: VETA_NEPLATITELA_PRE_MODEL, sucty: { predaj: '66131.21' } })
    expect(Object.keys(z)).not.toContain('sadzbaDph')
    expect(Object.keys(z.sucty)).not.toContain('sDph')
    expect(VETA_NEPLATITELA_PRE_MODEL).toContain('nepíš „s DPH“ ani „bez DPH“')
  })

  it('citlivé reťazce: celé meno aj jeho slová, adresa po častiach, e-mail, telefón aj bez medzier, názov zákazky', () => {
    const c = citliveRetazce({
      nazovZakazky: 'Byt Mrkvička',
      meno: 'Ing. Jozef Mrkvička',
      adresa: 'Hlavná 12, Bratislava',
      email: 'jozef@example.sk',
      telefon: '+421 900 123 456',
    })
    expect(c).toEqual(
      expect.arrayContaining(['Ing. Jozef Mrkvička', 'Jozef', 'Mrkvička', 'Hlavná 12, Bratislava', 'Hlavná 12', 'Bratislava', 'jozef@example.sk', '+421 900 123 456', '+421900123456', 'Byt Mrkvička']),
    )
    expect(c).not.toContain('Ing.')
    expect(citliveRetazce({})).toEqual([])
    // firemný odberateľ (kolo k9): IČO, DIČ, IČ DPH (aj bez predpony) a čo vrátil VIES
    const f = citliveRetazce({ ico: '31415926', dic: '2021415926', icDph: 'SK2021415926', viesNazov: 'MRKVIČKA STAVBY s. r. o.', viesAdresa: 'Poľná 7\n821 04 Bratislava' })
    expect(f).toEqual(expect.arrayContaining(['31415926', '2021415926', 'SK2021415926', 'MRKVIČKA STAVBY s. r. o.', 'Poľná 7', '821 04 Bratislava']))
  })

  it('maskovanie požiadavky: texty aj vnorené výsledky nástrojov; base64 dáta dokumentu ostávajú', () => {
    const c = citliveRetazce({ meno: 'Jozef Mrkvička', email: 'jozef@example.sk' })
    expect(maskujText('Polica pre p. MRKVIČKA (jozef@example.sk)', c)).toBe(`Polica pre p. ${ZASTUPNY_TEXT} (${ZASTUPNY_TEXT})`)
    const poziadavka = {
      role: 'user',
      content: [
        { type: 'text', text: 'Jozef Mrkvička chce obklad' },
        { type: 'tool_result', tool_use_id: 't', content: '{"predmet":"Kúpeľňa Mrkvička"}' },
        { type: 'document', source: { type: 'base64', data: 'Mrkvička' } },
      ],
    }
    const m = maskujPoziadavku(poziadavka, c)
    expect(JSON.stringify(m.content.slice(0, 2))).not.toContain('Mrkvička')
    expect(m.content[2]).toEqual(poziadavka.content[2])
    expect(maskujPoziadavku(poziadavka, [])).toBe(poziadavka)
  })

  it('moduly 2 – 18: technické údaje (výrobca, kód produktu, rozmer, blok, výkres) a cenník − rabat; bez dodávateľa a poznámok', () => {
    const r = vzorovaZakazka()
    const sanita = kontextModulu(r, 'baterie-sanita-obklad-dlazba-radiatory')!
    const umyvadlo = sanita.polozky.find((p) => p.id === polozka(r, 'baterie-sanita-obklad-dlazba-radiatory', 19).id)!
    expect(umyvadlo).toMatchObject({
      predmet: 'Umývadlo na dosku',
      rezim: 'fixed',
      pevnaCena: expect.any(String),
      udaje: { miestnost: '1.02', vyrobca: 'SAPHO', rozmer: '600x405x140', kodProduktu: 'CA590', popis: expect.stringContaining('bez otvoru') },
    })
    expect(umyvadlo).not.toHaveProperty('rabat')
    // mimo súčtu (ANALYZA E1) je v stave položky
    expect(sanita.polozky.filter((p) => p.stav.includes('mimo súčtu'))).toHaveLength(6)

    const dvere = kontextModulu(r, 'dvere')!
    expect(dvere.polozky.find((p) => p.rezim === 'list')).toMatchObject({ cennikovaCena: '1045', rabat: '0.15', nakupMj: '888.25', predajMj: '1045' })
    // blok, ktorý nie je začiatkom predmetu (zárubňa patrí k posuvným dverám)
    const zarubna = dvere.polozky.find((p) => p.id === polozka(r, 'dvere', 24).id)!
    expect(zarubna.udaje).toMatchObject({ blok: 'Interiérové dvere posuvné do púzdra', kodProduktu: 'CPL 60 biela' })
    // blok = začiatok predmetu sa neopakuje
    expect(dvere.polozky.find((p) => p.id === polozka(r, 'dvere', 15).id)!.udaje).not.toHaveProperty('blok')

    const nabytok = kontextModulu(r, 'vstavany-nabytok')!
    expect(nabytok.polozky.find((p) => p.id === polozka(r, 'vstavany-nabytok', 12).id)!.udaje).toMatchObject({ blok: '02_ KUCHYNSKÁ LINKA VYBAVENIE', kodProduktu: '523118' })
    expect(nabytok.polozky.find((p) => p.id === polozka(r, 'vstavany-nabytok', 52).id)!.udaje).toMatchObject({ vykres: '10_13' })

    // dlhý viacriadkový popis (Okná) je jeden riadok s najviac 240 znakmi
    const okno = kontextModulu(r, 'okna')!.polozky[0]!
    expect(okno.udaje!.popis!.length).toBeLessThanOrEqual(240)
    expect(okno.udaje!.popis).not.toContain('\n')

    // dodávateľ a poznámky do kontextu nejdú
    const text = textKontextu(upravPolozku(r, 'mobiliar', 8, { internaPoznamka: 'volať pánovi Novákovi' }), 'mobiliar')
    expect(text).not.toContain('Novák')
    expect(text).not.toContain('dodavatel')
    expect(udajePreModel({ predmet: 'X', vykres: '', udaje: { cislo: '5', dodavatel: 'Majer' } })).toBeUndefined()
  })
})

describe('dynamický konfigurátor v kontexte (§5.4)', () => {
  it('generovaný riadok má zKonfiguratora: true, ručný nie; kľúč voľby, poznámky ani výskyty do kontextu nejdú', () => {
    const z = zakazkaSVolbami()
    const dlazba = z.riadok('dlazba')
    const r = {
      ...z.rozpocet,
      moduly: z.rozpocet.moduly.map((m) => ({
        ...m,
        polozky: m.polozky.map((p) => (p.id === dlazba.id ? { ...p, poznamka: 'pre p. Nováka', internaPoznamka: 'zavolať Novákovej' } : p)),
      })),
    }
    const k = kontextModulu(r, 'stavba-praca')!
    expect(k.polozky).toHaveLength(32)
    expect(k.polozky.filter((p) => p.zKonfiguratora === true)).toHaveLength(31)
    expect(k.polozky.find((p) => p.id === dlazba.id)).toMatchObject({ predmet: dlazba.predmet, zKonfiguratora: true })
    expect(k.polozky.find((p) => p.id === POVODNA)).not.toHaveProperty('zKonfiguratora')
    const text = textKontextu(r, 'stavba-praca')
    expect(text).not.toContain('Novák')
    expect(text).not.toContain('konfigKluc')
    expect(text).not.toContain(dlazba.konfigKluc!)
    // klasický modul bez zmeny
    expect(kontextModulu(r, 'podlaha')!.polozky[0]).not.toHaveProperty('zKonfiguratora')
  })

  it('práce (kolo k11): definícia čitateľne a bajtovo rovnako, stav prác a miestností zvlášť, id → názvy pre poistku', () => {
    const def = definicia01()
    const k = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: def }]
    const text = textKonfiguratorovPrac(k)
    expect(text).toBe(textKonfiguratorovPrac([{ ...k[0]!, definicia: definicia01() }]))
    const json = JSON.parse(text.replace(/^<konfiguratory_prac>|<\/konfiguratory_prac>$/g, ''))
    expect(json[0]).toMatchObject({ modul: 'stavba-praca', nazov: 'Stavba – práca' })
    const malba = json[0].kroky.find((x: { krok: string }) => x.krok === 'Maľovanie').dlazdice[0]
    expect(malba).toMatchObject({ id: 'malba', nazov: 'Maľba', mnozstvo: 'z miestností', predvoleneMiestnosti: 'všetky miestnosti', viacVyskytov: true })
    expect(malba.parametre[0]).toEqual({ id: 'farba', nazov: 'Farba', volby: [['biela', 'Biela'], ['far', 'Farebná']], predvolena: 'biela' })
    expect(malba.parametre.find((p: { id: string }) => p.id === 'rozsah')).toMatchObject({ kedy: 'Farba = Farebná' })
    expect(malba.parametre.some((p: { id: string }) => p.id === 'vzorka')).toBe(false)
    const obklady = json[0].kroky.find((x: { krok: string }) => x.krok === 'Obklady').dlazdice
    expect(obklady.find((d: { id: string }) => d.id === 'jolly')).toMatchObject({ ibaPri: 'Detaily k obkladu', mnozstvo: 'zadané množstvo' })
    const podlahy = json[0].kroky.find((x: { krok: string }) => x.krok === 'Podlahy').dlazdice
    expect(podlahy.find((d: { id: string }) => d.id === 'dlazba')).toMatchObject({ predvoleneMiestnosti: 'miestnosti so značkou mokra', miestnostNajviacVJednej: 'podlaha' })
    expect(podlahy.find((d: { id: string }) => d.id === 'plavajuca')).toMatchObject({ predvoleneMiestnosti: 'miestnosti bez značiek mokra, kuchyna, vonkajsia' })
    const dvere = json[0].kroky.find((x: { krok: string }) => x.krok === 'Dvere').dlazdice
    expect(dvere.find((d: { id: string }) => d.id === 'intDvere')).toMatchObject({ mnozstvo: 'kusy', predvoleneKusy: '1', sucasti: [['kov', 'Montáž kovania', 'zapnutá'], ['skr', 'Skrátenie / úprava dverí', 'vypnutá']] })
    expect(json[0].kroky[0].dlazdice.find((d: { id: string }) => d.id === 'omietka').parametre).toEqual([{ id: 'stropy', nazov: 'Stropy', typ: 'prepínač (true / false)' }])
    // skrytá dlaždica sa neponúka
    const skryta = { ...def, kroky: def.kroky.map((x) => ({ ...x, dlazdice: x.dlazdice.map((d) => (d.id === 'garniza' ? { ...d, skryta: true } : d)) })) }
    expect(textKonfiguratorovPrac([{ ...k[0]!, definicia: skryta }])).not.toContain('"garniza"')

    // stav zákazky: miestnosti s kódmi a značkami, zapnuté práce slovami, vypnutá s pamäťou zvlášť
    const ka = { definicia: def, miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: () => crypto.randomUUID() }
    let konfig = zapniDlazdicu(ka, prazdnyKonfig(), 'malba').konfig
    konfig = prepniDlazdicu(ka, zapniDlazdicu(ka, konfig, 'zakryvanie').konfig, 'zakryvanie').konfig
    const stav = textPracZakazky(rozpocet01(konfig), [{ ...k[0]!, definiciaId: DEFINICIA_01_ID }])
    expect(stav).toContain('<miestnosti_zakazky>[{"kod":"m1","nazov":"Obývačka","dlzka":"5.2","sirka":"4.2","dvere":2,"okna":1,"znacky":["izba","obyvacka"]}')
    expect(stav).toContain('<prace_zakazky>[{"modul":"stavba-praca","zapnutyKonfigurator":true,"prace":["Maľba – celý byt · biela"],"vypnuteSPamatou":["Zakrývanie"]}]</prace_zakazky>')
    expect(textPracZakazky(rozpocet01(null), [{ ...k[0]!, definiciaId: DEFINICIA_01_ID }])).toContain('"prace":[]')
    // id → názov (dlaždica, parameter, voľba, súčasť)
    const kody = kodyPrac(k)
    expect([kody.get('intDvere'), kody.get('f60x60'), kody.get('farba'), kody.get('penSt')]).toEqual(['Interiérové dvere', '60 × 60', 'Farba', 'Penetrácia stien'])
  })
})

describe('text pre AI s vecami 03 (kolo k14) – 01 a nástroje bajtovo rovnaké (cache)', () => {
  const odtlacok = (x: unknown) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex')
  const k01 = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }]
  const k03 = [{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }]

  it('zlatý reťazec: blok 01, stav prác 01, kódy, nástroje poradcu a agenta a pokyny ako pred kolom k14', () => {
    // odtlačky vyrobené nad k14 @ 48ee2a1 pred zmenami B3 (lib/ai je tam zhodný s main e853cc2) – zmena = zmenená
    // cachovaná predpona 01 alebo nástrojov; je to chyba v kóde, nie dôvod odtlačok prepísať
    const blok01 = textKonfiguratorovPrac(k01)
    expect(blok01.length).toBe(6708)
    expect(odtlacok(blok01)).toBe('5e71dfc3d117cad93fad43a639b4f3eea1c0e20eb84f80efd13226798ea0b8ad')
    const ka = { definicia: definicia01(), miestnosti: miestnostiVzoru(), vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov() }
    const stav = definicia01().rychleStarty.map((x) => textPracZakazky(rozpocet01(rychlyStart(ka, prazdnyKonfig(), x.id)), [{ ...k01[0]!, definiciaId: DEFINICIA_01_ID }]))
    expect(odtlacok(stav)).toBe('8605c05cacacd6d2e5e16cf1b4f6bd8f41e07311faef37d630b5bacb2e2bad14')
    expect(odtlacok([...kodyPrac(k01)])).toBe('ad51f53d234004bd442130f8c712399f9dc78cfe27992d5462e68d3a23528b4e')
    expect(odtlacok(definicieNastrojov(NASTROJE))).toBe('9ada9e0b524adbb334f9bbfe3fb07a2f00198bd21237f2dd92b390b5e94661d4')
    expect(odtlacok(definicieNastrojov(NASTROJE_DYNAMICKEHO))).toBe('1f5feeef62e956c2f3673d7034a3fc036835173b3137c057168fdd47f0fa37ee')
    expect(odtlacok(definicieNastrojov(NASTROJE_AGENTA))).toBe('a7e388a139113f271d8d823473e88cfe6aeeab020bde34e379b4b093ce6ec9ed')
    expect(odtlacok(definicieNastrojov(NASTROJE_AGENTA_PRACE))).toBe('24884e902597b948edf5767b6af383b6414fc87243518e2f5e45738ab3b0ea50')
    expect(odtlacok([POKYNY.prace, POKYNY.poradca('stavba-praca'), POKYNY.agent('vymery')])).toBe('7fec938b5c55ede205c00bd46d8077e4de2899ad83666b63ddeb7d5629875061')
    // 01 aj 03 v jednej zákazke: blok 01 je jeho začiatkom bez zmeny
    expect(textKonfiguratorovPrac([...k01, ...k03]).startsWith(blok01.slice(0, -'}]</konfiguratory_prac>'.length))).toBe(true)
  })

  it('blok 03 – skrátený tvar: vec s „kde“ a návrhom, doplnky (čip ako jeden), veta o veciach; ≈ 1 000 tokenov', () => {
    const text = textKonfiguratorovPrac(k03)
    // skrátený variant (§10.1): 2 356 znakov ≈ 700 – 850 tokenov (2,8 – 3,3 znaku na token pri slovenskom JSON)
    expect(text.length).toBe(2356)
    expect(text.length).toBeLessThan(3300)
    const json = JSON.parse(text.replace(/^<konfiguratory_prac>|<\/konfiguratory_prac>$/g, ''))
    expect(json[0].veci).toMatch(/^Dlaždica s „kde“ je vec: kusy po miestnostiach\. V navrhni_prace: miestnosti = kódy miestností, kusy = počet v každej/)
    const dl = (krok: string, id: string) => json[0].kroky.find((x: { krok: string }) => x.krok === krok).dlazdice.find((d: { id: string }) => d.id === id)
    expect(dl('Kúpeľňa a WC', 'wc')).toEqual({ id: 'wc', nazov: 'WC závesné', kde: 'wc>kupelna>inde' })
    expect(dl('Kúpeľňa a WC', 'pracka')).toEqual({ id: 'pracka', nazov: 'Práčka', kde: 'kupelna>inde', doplnky: [['rvMont', 'Rohový ventil s montážou']] })
    expect(dl('Kúrenie', 'radiator')).toMatchObject({ kde: 'okno>kazda>inde', navrh: 'Do každej miestnosti s oknom', viacVyskytov: true, doplnky: [['pripojka', 'Prerobenie prípojky']] })
    expect(dl('Kúrenie', 'radiator').parametre[1]).toEqual({ id: 'typ', nazov: 'Radiátor', volby: [['d21', 'Doskový typ 21, 600 × 1600'], ['klient', 'Dodá klient']], predvolena: 'd21', kedy: 'nie (Čo sa s ním robí = Zložiť a vrátiť späť)' })
    // dlaždica bez hlavného riadku, ktorá nie je vec (Rozvody): riadky vyplývajú z voľby – bez súčastí
    expect(dl('Rozvody', 'rozvody')).toEqual({ id: 'rozvody', nazov: 'Nové rozvody vody a kanalizácie', mj: 'set', mnozstvo: 'raz (zapnúť)', parametre: [{ id: 'ako', nazov: 'Ako počítať', volby: [['pausal', 'Paušálom za byt'], ['pripojenia', 'Podľa počtu pripojení']], predvolena: 'pausal' }] })
    // dlaždica s hlavným riadkom ako pri 01
    expect(dl('Rozvody', 'merace')).toEqual({ id: 'merace', nazov: 'Presun meračov', mj: 'ks', mnozstvo: 'kusy', predvoleneKusy: '1' })
    // 01 vetu o veciach nemá
    expect(textKonfiguratorovPrac(k01)).not.toContain('"veci"')
  })

  it('stav prác: výskyty vecí slovami (kde, kusy, voľby) – ako karta návrhu', () => {
    const c = konfig03({ radiator: [vec('r1', { m1: 1, m2: 1, m3: 1, m4: 1 })], wc: [vec('w1', { m6: 1 }, 1)] })
    const stav = textPracZakazky(rozpocet03(c), [{ ...k03[0]!, definiciaId: DEFINICIA_03_ID }])
    expect(stav.replace(/[\u00a0\u202f]/g, ' ')).toContain('"prace":["WC závesné – WC, Inde · 2 ks","Radiátor – Obývačka, Kuchyňa a 2 ďalšie · 4 ks · výmena za nový"]')
  })
})

describe('text pre AI s mriežkou 04 (kolo k15) – 01, 03 a nástroje bajtovo rovnaké (cache)', () => {
  const odtlacok = (x: string) => createHash('sha256').update(x).digest('hex')
  const k01 = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }]
  const k03 = [{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }]
  const k04 = [{ kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', definicia: definicia04() }]

  it('zlatý reťazec bloku 03 ako pred kolom k15 (blok 01 a nástroje stráži test kola k14 vyššie)', () => {
    // odtlačok vyrobený nad k15 @ 8ef3724 pred zmenami B3 – zmena = zmenená cachovaná predpona 03
    const blok03 = textKonfiguratorovPrac(k03)
    expect(blok03.length).toBe(2356)
    expect(odtlacok(blok03)).toBe('a396279667d600831b0cf96dd703cc9835715337666d932b3d5226d7018af2eb')
    expect(odtlacok(textKonfiguratorovPrac(k01))).toBe('5e71dfc3d117cad93fad43a639b4f3eea1c0e20eb84f80efd13226798ea0b8ad')
    // 01, 03 a 04 v jednej zákazke: bloky 01 a 03 sú jej začiatkom bez zmeny
    expect(textKonfiguratorovPrac([...k01, ...k03, ...k04]).startsWith(textKonfiguratorovPrac([...k01, ...k03]).slice(0, -'}]</konfiguratory_prac>'.length))).toBe(true)
  })

  it('blok 04: krok mriežky s príznakom a vetou o cieľovom počte, veci mriežky bez „kde“ so „zvycajne“; ≈ 1 000 tokenov', () => {
    const text = textKonfiguratorovPrac(k04)
    // 3 484 znakov ≈ 1 050 – 1 250 tokenov (2,8 – 3,3 znaku na token pri slovenskom JSON); 03 má 2 356, 01 6 708
    expect(text.length).toBe(3484)
    const json = JSON.parse(text.replace(/^<konfiguratory_prac>|<\/konfiguratory_prac>$/g, ''))
    expect(json[0].mriezka).toBe('V kroku s „mriezka“ je kusy cieľový počet v každej zadanej miestnosti (nie navyše, 0 = žiadne), miestnosti treba zadať, iné voľby = ďalší stĺpec; ["zvycajne"] = podľa zvyčajných počtov (vec so „zvycajne“) do miestností, kde ešte nie je.')
    // veta o veciach bez častí, ktoré 04 nepoužíva (návrh, okno, každá, doplnky)
    expect(json[0].veci).toBe('Dlaždica s „kde“ je vec: kusy po miestnostiach. V navrhni_prace: miestnosti = kódy miestností, kusy = počet v každej (predvolene 1), vynechané = 1 kus podľa „kde“ (značka miestnosti, inde = bez miestnosti). Zapnutá vec s rovnakými voľbami dostane kusy navyše.')
    const krok = (n: string) => json[0].kroky.find((x: { krok: string }) => x.krok === n)
    expect(krok('Miestnosti').mriezka).toBe(true)
    expect(krok('Spotrebiče').mriezka).toBeUndefined()
    expect(krok('Miestnosti').dlazdice.map((d: { id: string }) => d.id)).toEqual(['zasuvky', 'vypinace', 'svetla', 'internet'])
    expect(krok('Miestnosti').dlazdice[0]).toEqual({
      id: 'zasuvky',
      nazov: 'Zásuvky',
      zvycajne: true,
      parametre: [
        { id: 'co', nazov: 'Čo sa robí', volby: [['novy', 'Nový vývod'], ['vymena', 'Iba výmena prístroja']], predvolena: 'novy' },
        { id: 'stena', nazov: 'Do čoho sa osádza', volby: [['bet', 'Betón alebo panel'], ['sdk', 'Sadrokartón']], predvolena: 'bet', kedy: 'Čo sa robí = Nový vývod' },
      ],
    })
    // vec mimo mriežky má „kde“ ako 03
    expect(krok('Spotrebiče').dlazdice[0]).toEqual({ id: 'doska', nazov: 'Indukčná varná doska (400 V)', kde: 'kuchyna>inde' })
  })

  it('stav prác: stĺpec mriežky s počtom v každej miestnosti, prázdny stĺpec sa vynechá', () => {
    const c = konfig04({ zasuvky: [vec04('z1', { m1: 6, m2: 7, m3: 4, m4: 4, m5: 2, m7: 2 }), vec04('z2', {})], svetla: [vec04('s', {})], doska: [vec04('d', { m2: 1 })] })
    const stav = textPracZakazky(rozpocet04(c), [{ ...k04[0]!, definiciaId: DEFINICIA_04_ID }]).replace(/[  ]/g, ' ')
    expect(stav).toContain('"prace":["Zásuvky – Obývačka 6×, Kuchyňa 7×, Spálňa 4×, Detská izba 4×, Kúpeľňa 2×, Chodba 2× · 25 ks","Indukčná varná doska (400 V) – Kuchyňa · 1 ks"]')
  })
})

describe('text pre AI s kartami 05 (kolo k16) – 01, 03, 04 a nástroje bajtovo rovnaké (cache)', () => {
  const odtlacok = (x: string) => createHash('sha256').update(x).digest('hex')
  const k01 = [{ kod: 'stavba-praca', nazov: 'Stavba – práca', definicia: definicia01() }]
  const k03 = [{ kod: 'zdravotechnika', nazov: 'Zdravotechnika', definicia: definicia03() }]
  const k04 = [{ kod: 'elektroinstalacia', nazov: 'Elektroinštalácia', definicia: definicia04() }]
  const k05 = [{ kod: 'podlaha', nazov: 'Podlaha', definicia: definicia05() }]

  it('zlaté reťazce blokov 01, 03 a 04 ako pred kolom k16; 01 + 03 + 04 + 05 v jednej zákazke = ich začiatok bez zmeny', () => {
    // odtlačky 01 a 03 z kola k14 / k15 (vyššie), blok 04 z k15 @ a3413d8 pred zmenami B3 – zmena = zmenená predpona
    expect(odtlacok(textKonfiguratorovPrac(k01))).toBe('5e71dfc3d117cad93fad43a639b4f3eea1c0e20eb84f80efd13226798ea0b8ad')
    expect(odtlacok(textKonfiguratorovPrac(k03))).toBe('a396279667d600831b0cf96dd703cc9835715337666d932b3d5226d7018af2eb')
    const blok04 = textKonfiguratorovPrac(k04)
    expect(blok04.length).toBe(3484)
    expect(odtlacok(blok04)).toBe('809edaf4643e83f2d56fad2e3a02174f890835396edd623b3946a6854b311f93')
    expect(textKonfiguratorovPrac([...k01, ...k03, ...k04, ...k05]).startsWith(textKonfiguratorovPrac([...k01, ...k03, ...k04]).slice(0, -']</konfiguratory_prac>'.length))).toBe(true)
  })

  it('blok 05: veta o kartách, jedenVyskytNaVolbu pri podlahe, rezerva aj číslom; ≈ 0,35 – 0,45 tis. tokenov', () => {
    const text = textKonfiguratorovPrac(k05)
    // 1 197 znakov ≈ 360 – 430 tokenov (2,8 – 3,3 znaku na token pri slovenskom JSON); 04 má 3 484, 03 2 356, 01 6 708
    expect(text.length).toBe(1197)
    const json = JSON.parse(text.replace(/^<konfiguratory_prac>|<\/konfiguratory_prac>$/g, ''))
    expect(json[0].karty).toBe('Dlaždica s „jedenVyskytNaVolbu“: každá voľba toho parametra má najviac jeden výskyt – tá istá voľba pridá miestnosti k nemu (nie nový výskyt); miestnosti treba zadať; miestnosť iného výskytu sa nepresúva.')
    const podlaha = json[0].kroky[0].dlazdice[0]
    expect(podlaha).toMatchObject({ id: 'podlaha', predvoleneMiestnosti: 'žiadne (zvolí rozpočtár)', miestnostNajviacVJednej: 'podlaha', jedenVyskytNaVolbu: 'vyrobok' })
    expect(podlaha.parametre[1]).toEqual({ id: 'rezerva', nazov: 'Rezerva na prerez', volby: [['r5', '5 % · rovné kladenie'], ['r10', '10 % · šikmo alebo členité miestnosti']], predvolena: 'r5', vlastna: 'číslo v %' })
    // doplnky skrátene (bez hlavného riadku – iba zapnúť)
    expect(json[0].kroky[1].dlazdice.map((d: { id: string }) => d.id)).toEqual(['podlozka', 'sokel', 'prechod'])
    expect(json[0].kroky[1].dlazdice[0]).toEqual({ id: 'podlozka', nazov: 'Podložka pod podlahu', mj: 'bal', mnozstvo: 'raz (zapnúť)' })
  })

  it('stav prác: podlahy slovami (karta, miestnosti, rezerva mimo predvolenej, vypnutý riadok)', () => {
    const c = konfig05({ podlaha: [podlaha05('p1', 'laminat', ['m1', 'm3', 'm4']), podlaha05('p2', 'vinyl', ['m2', 'm7'], { parametre: { vyrobok: 'vinyl', rezerva: 'r10' } })] })
    const stav = textPracZakazky(rozpocet05(c), [{ ...k05[0]!, definiciaId: DEFINICIA_05_ID }]).replace(/[\u00a0\u202f]/g, ' ')
    expect(stav).toContain('"prace":["Podlaha – Obývačka, Spálňa, Detská izba · laminát","Podlaha – Kuchyňa, Chodba · vinyl, 10 %"]')
  })
})
