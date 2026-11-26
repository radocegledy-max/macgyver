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
