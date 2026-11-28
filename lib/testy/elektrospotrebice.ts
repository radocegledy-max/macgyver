/**
 * Testovacie dáta konfigurátora 14 Elektrospotrebiče (iba pre testy): cenník firmy (hárok „Elektrospotrebiče“ – prirážka
 * modulu 25 %, 4 položky s vlastnou prirážkou po naplnení: umývačka 45 0,24, odsávač 0,18, indukčný panel 0,2, vynáška
 * 0,1), 3 nové položky s cenou „príklad“, definícia 14 s pevnými id a prázdne voľby so snímkou cien.
 */
import type { KonfigModulu } from '@/lib/kalkulacia/konfigurator/typy'
import { definiciaElektrospotrebice, NOVE_POLOZKY_14, POLOZKY_14, SEKCIA_14 } from '@/lib/data/jadro/definicie/elektrospotrebice'
import { cennikModulu } from './cennik-modulu'

export const DEFINICIA_14_ID = '14141414-1414-4414-8414-141414141414'

/** Predvolená prirážka konfigurátora 14 (vzor). */
export const PRIRAZKA_14 = '0.25'

const P = POLOZKY_14
export const CENNIK_14 = cennikModulu({
  skupina: '8014',
  prirazka: PRIRAZKA_14,
  sekcia: SEKCIA_14,
  cennik: {
    [P.umyvacka45]: { nakup: '359.27', predaj: '445.4948', mj: 'ks' },
    [P.pracka]: { nakup: '560.93', predaj: '701.1625', mj: 'ks' },
    [P.odsavac]: { nakup: '271.48', predaj: '320.3464', mj: 'ks' },
    [P.rura]: { nakup: '208.91', predaj: '261.1375', mj: 'ks' },
    [P.doska]: { nakup: '213.55', predaj: '256.26', mj: 'ks' },
    [P.chladnicka]: { nakup: '563.34', predaj: '704.175', mj: 'ks' },
    [P.vynaska]: { nakup: '100', predaj: '110', mj: 'set' },
  },
  nove: NOVE_POLOZKY_14,
})

/** Definícia 14 s pevnými id (všetky položky existujú). */
export const definicia14 = () => definiciaElektrospotrebice(CENNIK_14.odkazy())

/** Prázdne voľby modulu 14 (so snímkou cien). */
export function prazdnyKonfig14(zmena: Partial<KonfigModulu> = {}): KonfigModulu {
  return { definiciaId: DEFINICIA_14_ID, dlazdice: {}, vlastneVolby: {}, vlastneDlazdice: [], prepisyCien: {}, ceny: CENNIK_14.snimka(), ...zmena }
}
