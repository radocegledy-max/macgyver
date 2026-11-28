/**
 * Testovacie dáta konfigurátora 12 Drez, batéria a vybavenie kuchyne (iba pre testy): cenník firmy (hárok „Drez
 * a bateria“, overené v testovacej DB – prirážka modulu 20 %, všetky tri položky `inherit`), 3 nové položky
 * s cenou „príklad“, definícia 12 s pevnými id a prázdne voľby so snímkou cien.
 */
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaDrez, NOVE_POLOZKY_12, POLOZKY_12, SEKCIA_12 } from '@/lib/data/jadro/definicie/drez'
import { cennikModulu } from './cennik-modulu'

export const DEFINICIA_12_ID = '12121212-1212-4212-8212-121212121212'

/** Predvolená prirážka konfigurátora 12 (vzor). */
export const PRIRAZKA_12 = '0.2'

export const CENNIK_12 = cennikModulu({
  skupina: '8012',
  prirazka: PRIRAZKA_12,
  sekcia: SEKCIA_12,
  cennik: {
    [POLOZKY_12.okno]: { nakup: '158.166', predaj: '189.7992', mj: 'ks', udaje: { typ: 'CORESSA-F', popis: 'chróm', rozmer: 'v 356', vyrobca: 'Blanco', kodProduktu: 'CORESSA-F' } },
    [POLOZKY_12.granit]: { nakup: '295.04', predaj: '354.048', mj: 'ks', udaje: { typ: 'BLANCO ZENAR XL 6 S', popis: 'silgranit/biela', rozmer: '1000 x 510', vyrobca: 'Blanco', kodProduktu: 'BLANCO ZENAR XL 6 S' } },
    [POLOZKY_12.kos]: { nakup: '91.25', predaj: '109.5', mj: 'ks', udaje: { typ: 'Flexon II 60/3', popis: 'čierna', rozmer: '600', vyrobca: 'Blanco', kodProduktu: 'Flexon II 60/3' } },
  },
  nove: NOVE_POLOZKY_12,
})

/** Definícia 12 s pevnými id (všetky položky existujú). */
export const definicia12 = () => definiciaDrez(CENNIK_12.odkazy())

/** Prázdne voľby modulu 12 (so snímkou cien). */
export function prazdnyKonfig12(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_12_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: CENNIK_12.snimka(), ...zmena }
}
