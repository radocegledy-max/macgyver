import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { CenaPohladu, RiadokRozpoctu } from '@/lib/konfigurator/dynamicky/pohlad'
import { cenaZPola, PoleCeny } from './PoleCeny'
import { odobratVsetky, PovodnePolozky } from './PovodnePolozky'

const nic = () => {}
const NB = ' '

const cena = (x: Partial<CenaPohladu> = {}): CenaPohladu => ({
  kluc: 'dlazba.format.f60x60',
  zdroj: 'cennik',
  stitok: { text: 'z cenníka', ton: 'accent' },
  popis: 'formát do 60 cm',
  povodne: null,
  predajMj: '42',
  predajKatalogu: '42',
  nakupMj: '35',
  snimka: undefined,
  priplatky: [],
  poPriplatku: null,
  mj: 'm²',
  ...x,
})

describe('PoleCeny – pole Cena = predaj / MJ so štítkom pôvodu (rozhodnutie 1)', () => {
  it('z cenníka: pole „42,00 € / m²“, popis pásma, akcentový štítok; bez „pôvodná“', () => {
    const h = renderToStaticMarkup(<PoleCeny cena={cena()} nazov="Cena za m² – 60 × 60" kluc="cena:v1" upravy interne={false} onCena={nic} onNakup={nic} />)
    expect(h).toContain('value="42,00"')
    expect(h).toContain('data-k="cena:v1"')
    expect(h).toContain('aria-label="Cena za m² – 60 × 60"')
    expect(h).toContain('€ / m²')
    expect(h).toContain('formát do 60 cm')
    expect(h).toMatch(/bg-accent-soft text-accent-ink[^>]*data-rz="stitok-ceny">z cenníka</)
    expect(h).not.toContain('pôvodná')
    expect(h).not.toContain('nákup')
  })

  it('upravené: „pôvodne 42,00 €“, sivý štítok, „pôvodná“; príplatok a cena po príplatku; interné údaje pole nákupu', () => {
    const h = renderToStaticMarkup(
      <PoleCeny
        cena={cena({ zdroj: 'upravene', stitok: { text: 'upravené', ton: 'neutral' }, povodne: `pôvodne 42,00${NB}€`, predajMj: '50', priplatky: [`+ 15${NB}% diagonálne`], poPriplatku: `57,50${NB}€ / m²` })}
        nazov="Cena"
        kluc="cena:v1"
        upravy
        interne
        onCena={nic}
        onNakup={nic}
      />,
    )
    expect(h).toContain('value="50,00"')
    expect(h).toContain(`formát do 60 cm · pôvodne 42,00${NB}€`)
    expect(h).toMatch(/bg-card-2 text-ink-2[^>]*data-rz="stitok-ceny">upravené</)
    expect(h).toContain('pôvodná<span class="sr-only"> cena</span>')
    expect(h).toContain(`+ 15${NB}% diagonálne`)
    expect(h).toContain(`= <b class="font-bold text-ink">57,50${NB}€ / m²</b>`)
    expect(h).toContain('nákup')
    expect(h).toContain('value="35,00"')
  })

  it('bez ceny: prázdne pole „doplňte“ s plochou upozornenia; kompaktné skryje „z cenníka“; Čitateľ iba text', () => {
    const bez = renderToStaticMarkup(<PoleCeny cena={cena({ zdroj: 'chyba', stitok: { text: 'bez ceny', ton: 'upozornenie' }, predajMj: null, predajKatalogu: null, popis: '' })} nazov="Cena" kluc="k" upravy interne={false} onCena={nic} onNakup={nic} />)
    expect(bez).toContain('placeholder="doplňte"')
    expect(bez).toContain('bg-warn-soft')
    expect(bez).toContain('>bez ceny<')
    const komp = renderToStaticMarkup(<PoleCeny cena={cena()} nazov="Cena" kluc="k" upravy interne={false} kompaktne onCena={nic} onNakup={nic} />)
    expect(komp).not.toContain('z cenníka')
    expect(komp).not.toContain('formát do 60 cm')
    const cit = renderToStaticMarkup(<PoleCeny cena={cena()} nazov="Cena" kluc="k" upravy={false} interne onCena={nic} onNakup={nic} />)
    expect(cit).not.toContain('<input')
    expect(cit).toContain(`42,00${NB}€ / m²`)
  })

  it('text z poľa: prázdne = pôvodná, slovenské číslo, zlé alebo záporné = nič', () => {
    expect(cenaZPola('')).toEqual({ ok: true, cena: null })
    expect(cenaZPola('57,5')).toEqual({ ok: true, cena: '57.5' })
    expect(cenaZPola('abc')).toEqual({ ok: false })
    expect(cenaZPola('-3')).toEqual({ ok: false })
  })
})

const riadok = (id: string, x: Partial<RiadokRozpoctu> = {}): RiadokRozpoctu => ({
  id,
  konfigKluc: null,
  predmet: `Položka ${id}`,
  mnozstvo: `1${NB}ks`,
  cena: `10,00${NB}€`,
  suma: `10,00${NB}€`,
  bezCeny: false,
  vzorka: null,
  sucast: false,
  ...x,
})

describe('PovodnePolozky – „Pôvodné položky (N) · suma“ (rozhodnutie 3)', () => {
  it('zbalená skupina: názov s počtom, suma, aria-expanded=false, obsah skrytý', () => {
    const h = renderToStaticMarkup(
      <PovodnePolozky nazov="Pôvodné položky (51)" suma={`8 893,58${NB}€`} riadky={[riadok('a'), riadok('b', { bezCeny: true, cena: null, suma: '—' })]} upravy onOdober={nic} onOdoberVsetky={nic} onTabulka={nic} onBezCeny={nic} />,
    )
    expect(h).toContain('data-rz="povodne-polozky"')
    expect(h).toContain('aria-expanded="false"')
    expect(h).toContain('Pôvodné položky (51)')
    expect(h).toContain(`8 893,58${NB}€`)
    expect(h).toMatch(/<div id="[^"]+" hidden=""/)
    expect(h).not.toContain('Odobrať všetky')
  })

  it('rozbalená: riadky so ✕ („Odobrať pôvodnú položku: …“), „bez ceny“ skáče do tabuľky, Odobrať všetky, Upraviť v tabuľke', () => {
    const r = [riadok('a'), riadok('b', { bezCeny: true, cena: null, suma: '—' })]
    const h = renderToStaticMarkup(<PovodnePolozky nazov="Pôvodné položky (2)" suma={`10,00${NB}€`} riadky={r} upravy predvoleneOtvorene onOdober={nic} onOdoberVsetky={nic} onTabulka={nic} onBezCeny={nic} />)
    expect(h).toContain('aria-expanded="true"')
    expect(h.match(/data-rz="riadok-povodny"/g)).toHaveLength(2)
    expect(h).toContain('aria-label="Odobrať pôvodnú položku: Položka a"')
    expect(h).toContain('data-rz="povodna-bez-ceny"')
    expect(h).toContain('Odobrať všetky')
    expect(h).toContain('Upraviť v tabuľke')
    const cit = renderToStaticMarkup(<PovodnePolozky nazov="Pôvodné položky (2)" suma="x" riadky={r} upravy={false} predvoleneOtvorene onOdober={nic} onOdoberVsetky={nic} onTabulka={nic} onBezCeny={nic} />)
    expect(cit).not.toContain('Odobrať')
    expect(cit).toContain('Upraviť v tabuľke')
  })

  it('„Odobrať všetky“ = jedna dávka polozka.odstran pre každú pôvodnú položku', () => {
    expect(odobratVsetky('stavba-praca', [riadok('a'), riadok('b')])).toEqual([
      { typ: 'polozka.odstran', modul: 'stavba-praca', id: 'a' },
      { typ: 'polozka.odstran', modul: 'stavba-praca', id: 'b' },
    ])
  })
})

describe('VypocetSlovami – výpočet slovami z častí pohľadu (materiál 02)', () => {
  it('časti v poradí, výsledok tučne, nič nepočíta', async () => {
    const { VypocetSlovami } = await import('./VypocetSlovami')
    const h = renderToStaticMarkup(
      <VypocetSlovami
        casti={[
          { text: `38,2${NB}m² × 5,5${NB}kg = 210,1${NB}kg + 10${NB}% rezerva → `, tucne: false },
          { text: `10${NB}vriec`, tucne: true },
          { text: ` po 25${NB}kg`, tucne: false },
        ]}
        className="text-ink-2"
      />,
    )
    expect(h).toMatch(/^<span class="num text-ink-2" data-rz="vypocet">/)
    expect(h).toContain(`<b class="font-extrabold text-ink">10${NB}vriec</b>`)
    expect(h.replace(/<[^>]+>/g, '')).toBe(`38,2${NB}m² × 5,5${NB}kg = 210,1${NB}kg + 10${NB}% rezerva → 10${NB}vriec po 25${NB}kg`)
  })
})

describe('KdeAKolko – čip miestnosti ako počítadlo (03 Zdravotechnika)', () => {
  it('čip s kusmi: „Kúpeľňa · 1“, aria-pressed, samostatné „−“ s názvom miestnosti; bez kusov bez „−“; „Inde“ čiarkovaný', async () => {
    const { CipKusu } = await import('./KdeAKolko')
    const s = renderToStaticMarkup(<CipKusu vyskyt="v1" c={{ kod: 'm5', nazov: 'Kúpeľňa', pocet: 1, inde: false }} upravy onPridaj={nic} onUber={nic} />)
    expect(s).toContain('aria-pressed="true"')
    expect(s).toContain('aria-label="Kúpeľňa: ubrať kus"')
    // prístupný názov tlačidla obsahuje viditeľný text (WCAG 2.5.3): „Kúpeľňa · 1 – pridať kus“
    expect(s.replace(/<[^>]+>/g, '')).toBe(`Kúpeľňa ·${NB}1 – pridať kus`)
    expect(s).toContain('data-pocet="1"')
    const bez = renderToStaticMarkup(<CipKusu vyskyt="v1" c={{ kod: 'm1', nazov: 'Obývačka', pocet: 0, inde: false }} upravy onPridaj={nic} onUber={nic} />)
    expect(bez).toContain('aria-pressed="false"')
    expect(bez.replace(/<[^>]+>/g, '')).toBe('Obývačka – pridať kus')
    expect(bez).not.toContain('kus-ubrat')
    const inde = renderToStaticMarkup(<CipKusu vyskyt="v1" c={{ kod: null, nazov: 'Inde', pocet: 0, inde: true }} upravy onPridaj={nic} onUber={nic} />)
    expect(inde).toContain('border-dashed')
    expect(inde).toContain('data-kod=""')
  })

  it('Čitateľ: čip bez ovládania (disabled), bez „−“', async () => {
    const { CipKusu } = await import('./KdeAKolko')
    const h = renderToStaticMarkup(<CipKusu vyskyt="v1" c={{ kod: 'm6', nazov: 'WC', pocet: 2, inde: false }} upravy={false} onPridaj={nic} onUber={nic} />)
    expect(h).toContain('disabled=""')
    expect(h).not.toContain('kus-ubrat')
    expect(h.replace(/<[^>]+>/g, '')).toBe(`WC ·${NB}2 – pridať kus`)
  })
})

describe('EditorVeci – veta odvodeného počtu (Rozvody)', () => {
  it('počet tučne, „– podľa toho …“ a rozpis menším písmom', async () => {
    const { VetaPoctu } = await import('./EditorVeci')
    const h = renderToStaticMarkup(
      <VetaPoctu veta={{ casti: [{ text: `4${NB}pripojenia`, tucne: true }, { text: ' – podľa toho, čo ste vybrali v ďalších krokoch.', tucne: false }], rozpis: 'WC závesné 1 · Umývadlo 2 · Drez 1', pocet: `4${NB}pripojenia` }} kluc="r" />,
    )
    expect(h).toContain(`<b class="font-extrabold text-ink">4${NB}pripojenia</b>`)
    expect(h).toContain('data-rz="rozpis-poctu">WC závesné 1 · Umývadlo 2 · Drez 1</span>')
    const nula = renderToStaticMarkup(<VetaPoctu veta={{ casti: [{ text: 'Zatiaľ 0 pripojení – rátajú sa: WC závesné.', tucne: false }], rozpis: null, pocet: '0' }} kluc="r" />)
    expect(nula).not.toContain('rozpis-poctu')
  })
})

describe('Icon – 11 ikon vecí 03 (čiarové, z ukážky)', () => {
  it('wc, umývadlo, sprcha, vaňa, práčka, drez, umývačka, radiátor, rebrík, merač, balík', async () => {
    const { Icon, ikonaDlazdice, NAZVY_IKON } = await import('@/components/ui/Icon')
    const veci = ['wc', 'umyvadlo', 'sprcha', 'vana', 'pracka', 'drez', 'umyvacka', 'radiator', 'rebrik', 'merac', 'balik'] as const
    for (const n of veci) {
      expect(NAZVY_IKON).toContain(n)
      expect(ikonaDlazdice(n)).toBe(n)
      const svg = renderToStaticMarkup(<Icon name={n} />)
      expect(svg).toContain('stroke="currentColor"')
      expect(svg).toContain('aria-hidden="true"')
    }
  })
})

describe('Icon – ikony vecí 04 (čiarové, tvary z ukážky)', () => {
  it('zásuvka, vypínač, svetlo, internet, doska, ventilátor, LED pás, TV, rozvádzač, prívod, skrinka, pospojovanie, kábel, prieraz, suť', async () => {
    const { Icon, ikonaDlazdice, NAZVY_IKON } = await import('@/components/ui/Icon')
    const veci = ['zasuvka', 'vypinac', 'svetlo', 'internet', 'doska', 'ventilator', 'ledpas', 'tv', 'rozvadzac', 'privod', 'skrinka', 'pospojovanie', 'kabel', 'prieraz', 'sut'] as const
    for (const n of veci) {
      expect(NAZVY_IKON).toContain(n)
      expect(ikonaDlazdice(n)).toBe(n)
      const svg = renderToStaticMarkup(<Icon name={n} />)
      expect(svg).toContain('stroke="currentColor"')
      expect(svg).toContain('stroke-width="1.6"')
    }
    // demontáž kreslí ukážka kľúčom – definícia 04 má názov „demontaz“, ktorý ikonu nemá
    expect(ikonaDlazdice('demontaz')).toBe('nastroj')
  })
})

describe('MriezkaVeci – tabuľka a karty (04, §5)', () => {
  const nacitaj = async () => {
    const { mriezka, zakladSum, idPodlaKluca } = await import('@/lib/konfigurator/dynamicky/pohlad')
    const { vyplnZvycajne, pridajVyskyt } = await import('@/lib/konfigurator/dynamicky/akcie')
    const { generujModul } = await import('@/lib/kalkulacia/konfigurator')
    const { vypocitajModul } = await import('@/lib/kalkulacia')
    const t04 = await import('@/lib/testy/elektroinstalacia')
    const { idVyskytov } = await import('@/lib/testy/konfigurator')
    const { VYCHODZI_VYPOCET_MIESTNOSTI } = await import('@/lib/kalkulacia/konfigurator/miestnosti')
    const def = t04.definicia04()
    const M = t04.miestnostiSablony04()
    const k = { definicia: def, miestnosti: M, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, noveId: idVyskytov('m') }
    const krok = def.kroky[0]!
    const model = (konfig: ReturnType<typeof t04.prazdnyKonfig04>, upravy = true) => {
      const gen = generujModul({ definicia: def, konfig, miestnosti: M, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, zdroje: {} })
      const vm = vypocitajModul(t04.rozpocet04().moduly[0]!, { vymery: null, sadzbaDph: '0' })
      const z = { definicia: def, konfig, miestnosti: M, vypocet: { ...VYCHODZI_VYPOCET_MIESTNOSTI }, prirazka: t04.PRIRAZKA_04, cenyDefinicie: t04.snimka04() }
      const virtualne = new Map(['zasuvky', 'vypinace', 'svetla', 'internet'].map((id) => [id, `v-${id}`]))
      return mriezka(z, krok, gen, zakladSum(gen, idPodlaKluca([]), vm, '0.1'), { upravy, virtualne })
    }
    const vyplnene = vyplnZvycajne(k, t04.prazdnyKonfig04(), 'miestnosti').konfig
    const sDruhym = pridajVyskyt(k, vyplnene, 'zasuvky').konfig
    return { model, prazdny: t04.prazdnyKonfig04(), vyplnene, sDruhym }
  }
  const akcie = { nastavBunku: nic, prostredie: () => null, prepni: nic, odober: nic, navrhni: nic }

  it('tabuľka: th scope col / row, počítadlo „Zásuvky – Kuchyňa“ (Tab preskočí − / +), „−“ pri 0 vypnuté, Navrhnúť v prázdnom riadku, pätka', async () => {
    const { TabulkaMriezky } = await import('./MriezkaVeci')
    const { model, prazdny } = await nacitaj()
    const h = renderToStaticMarkup(<TabulkaMriezky m={model(prazdny)} otvoreny={null} upravy otazka="Čo bude v ktorej miestnosti?" inde="Inde" akcie={akcie} />)
    expect(h).toContain('<caption class="sr-only">Čo bude v ktorej miestnosti?</caption>')
    expect(h.match(/<th scope="col"/g)).toHaveLength(5)
    // 7 miestností + Inde + Spolu
    expect(h.match(/<th scope="row"/g)).toHaveLength(9)
    expect(h).toContain('aria-label="Zásuvky – Kuchyňa"')
    expect(h).toContain('aria-label="Internet – Inde"')
    expect(h).toContain('inputMode="numeric"')
    expect(h).toContain('aria-label="Zásuvky – Kuchyňa: o kus menej"')
    expect(h).toMatch(/tabindex="-1" aria-label="Zásuvky – Kuchyňa: o kus menej" disabled=""/)
    expect(h.match(/data-rz="navrhnut"/g)).toHaveLength(7)
    expect(h).toContain('aria-expanded="false"')
    expect(h.replace(/<[^>]+>/g, '|')).toContain(`|od 29,74${NB}€ za kus|`)
    // prvý stĺpec veci nemá ✕
    expect(h).not.toContain('data-rz="odobrat-stlpec"')
  })

  it('vyplnená s druhým stĺpcom: otvorený stĺpec aria-expanded a zvýraznený, ✕ iba pri ďalšom stĺpci, pätka 25 / 0 / 12 …; Čitateľ čísla ako text', async () => {
    const { TabulkaMriezky } = await import('./MriezkaVeci')
    const { model, sDruhym } = await nacitaj()
    const m = model(sDruhym)
    const druhy = m.stlpce[1]!
    const h = renderToStaticMarkup(<TabulkaMriezky m={m} otvoreny={druhy.vyskyt.id} upravy otazka="Q" inde="Inde" akcie={akcie} />)
    expect(h.match(/data-rz="odobrat-stlpec"/g)).toHaveLength(1)
    expect(h).toContain('aria-label="Odobrať stĺpec Zásuvky (2)"')
    expect(h).toContain(`aria-expanded="true" aria-controls="editor-stlpca"`)
    expect([...h.matchAll(/data-rz="spolu-stlpca">(\d+)</g)].map((x) => x[1])).toEqual(['25', '0', '12', '16', '3'])
    expect(h).not.toContain('data-rz="navrhnut"')
    const cit = renderToStaticMarkup(<TabulkaMriezky m={model(sDruhym, false)} otvoreny={null} upravy={false} otazka="Q" inde="Inde" akcie={akcie} />)
    expect(cit).not.toContain('<input')
    expect(cit).not.toContain('<button')
    expect(cit).toContain('data-pocet="7"')
  })

  it('karty: rad vecí „Zásuvky · 25“ (aria-expanded), karta so súhrnom, rozbalená jedna s počítadlami; prázdna „zatiaľ nič“ + Navrhnúť', async () => {
    const { KartyMriezky } = await import('./MriezkaVeci')
    const { model, vyplnene, prazdny } = await nacitaj()
    const h = renderToStaticMarkup(<KartyMriezky m={model(vyplnene)} otvoreny={null} upravy karta="m2" setKarta={nic} akcie={akcie} />)
    expect(h.replace(/<[^>]+>/g, '|')).toContain('|Zásuvky · 25|')
    expect(h.match(/data-rz="vec-karty"/g)).toHaveLength(4)
    expect(h.match(/data-rz="karta-miestnosti"/g)).toHaveLength(8)
    expect(h).toContain(`7${NB}zásuviek · 2${NB}vypínače · 3${NB}svetlá`)
    // rozbalená je jedna (Kuchyňa) – 4 počítadlá
    expect(h.match(/data-rz="bunka-pole"/g)).toHaveLength(4)
    expect(h).toContain('aria-label="Zásuvky – Kuchyňa"')
    const p = renderToStaticMarkup(<KartyMriezky m={model(prazdny)} otvoreny={null} upravy karta={null} setKarta={nic} akcie={akcie} />)
    expect(p).toContain('zatiaľ nič')
    expect(p.match(/data-rz="navrhnut"/g)).toHaveLength(7)
    expect(p).not.toContain('data-rz="bunka-pole"')
  })

  it('hlavička stĺpca: button aria-expanded, ikona, názov a popis; Čitateľ bez tlačidla', async () => {
    const { HlavickaStlpca } = await import('./HlavickaStlpca')
    const h = renderToStaticMarkup(
      <HlavickaStlpca kluc="zasuvky:1" ikona="zasuvka" nazov="Zásuvky · sadrokartón" popis={`6 ks · 138,86${NB}€`} vyskyt="v2" dlazdica="zasuvky" otvoreny odobratelny upravy onPrepni={nic} onOdober={nic} />,
    )
    expect(h).toContain('aria-expanded="true"')
    expect(h).toContain('data-stlpec="zasuvky:1"')
    expect(h).toContain('Zásuvky · sadrokartón')
    expect(h).toContain('aria-label="Odobrať stĺpec Zásuvky · sadrokartón"')
    const cit = renderToStaticMarkup(<HlavickaStlpca kluc="zasuvky:0" ikona="zasuvka" nazov="Zásuvky" popis="x" vyskyt="v1" dlazdica="zasuvky" otvoreny={false} odobratelny={false} upravy={false} onPrepni={nic} onOdober={nic} />)
    expect(cit).not.toContain('<button')
  })
})
