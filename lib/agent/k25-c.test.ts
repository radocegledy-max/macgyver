/**
 * Fáza C kola k25 – šev doplnenia (B3) s agentom (k18 – odobratie bez AI): po doplnení má 01 dlaždicu „Omietka jadrová“,
 * ktorej prvé slovo vyhrá zhodu slova „omietku“. „odober omietku“ v zákazke so Starou omietkou (a bez jadrovej) odoberie
 * Starú omietku – odoberá sa iba to, čo v rozpočte je; bez nej ostáva „V konfigurátore nie je: Omietka jadrová.“
 */
import { describe, expect, it } from 'vitest'
import { dlazdicePrikazu } from '@/lib/konfigurator/dynamicky/prace'
import { miestnostiVzoru, prazdnyKonfig } from '@/lib/testy/konfigurator'
import { doplnenaK25 } from '@/lib/testy/doplnenie-k25'
import { cielePrechodov } from './obrazovky'
import { rozpoznajPrikaz, type KontextPrikazu } from './prikaz'
import { zmenyPrikazu } from './upravy'

const DEF = doplnenaK25('stavba-praca')
const M = miestnostiVzoru()
const kontext = (konfig: ReturnType<typeof prazdnyKonfig>): KontextPrikazu => ({
  obrazovka: 'skladanie',
  vZakazke: true,
  skripty: [],
  konfiguratory: [{ kod: 'stavba-praca', nazov: 'Stavba – práca', zapnuty: true }],
  miestnosti: M.map((m) => m.nazov),
  ciele: cielePrechodov('rozpoctar', { prvyKonfigurator: 'stavba-praca' }),
  dlazdice: dlazdicePrikazu(DEF, konfig, null, M),
  miestnostiZakazky: M.map((m) => ({ kod: m.kod, nazov: m.nazov })),
  otvoreny: 'stavba-praca',
  zmeny: zmenyPrikazu(DEF, konfig),
})
const vyskyt = { id: 'o', parametre: {}, miestnosti: ['m1'], vlastne: null, kusy: null, rozmer: null, sucasti: {} }

describe('agent × doplnenie k25 – „odober omietku“', () => {
  it('Stará omietka v zákazke, Omietka jadrová nie → odoberie Starú omietku', () => {
    const konfig = prazdnyKonfig({ dlazdice: { omietka: { zapnuta: true, vyskyty: [vyskyt] } } })
    expect(rozpoznajPrikaz('odober omietku', kontext(konfig))).toMatchObject({ druh: 'odobrat', casti: [{ id: 'omietka' }] })
  })
  it('bez omietky v zákazke ostáva najsilnejšia zhoda (Omietka jadrová) – „nie je“', () => {
    expect(rozpoznajPrikaz('odober omietku', kontext(prazdnyKonfig()))).toMatchObject({ druh: 'odobrat', mimo: ['k25-omietka'] })
  })
})
