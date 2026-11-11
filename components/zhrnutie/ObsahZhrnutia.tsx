import { ZastupnyObsahModulu } from '@/components/modul/ZastupnyObsahModulu'

/**
 * MIESTO PRE OBSAH ZHRNUTIA (Main:670–739): SummaryStats, GroupDonut, ModuleTable, ShareBar. Vykresľuje sa
 * v tom istom ráme ako konfigurátor (modul 19, app/(rozpocet)/(hub)/zhrnutie/page.tsx); bloky, ktoré majú
 * nabehnúť po otvorení, označ `data-rise`.
 *
 * Zatiaľ zástupný blok v štýle dizajnu.
 */
export function ObsahZhrnutia() {
  return <ZastupnyObsahModulu text="[ZHRNUTIE – štatistiky, podiely skupín a tabuľka modulov sa pripravujú]" />
}
