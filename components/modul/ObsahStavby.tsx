import { ZastupnyObsahModulu } from './ZastupnyObsahModulu'

/**
 * MIESTO PRE KONFIGURÁTOR „1 · Stavba – práca“ (Main:408–661): lišta s prirážkou, výmery bytu, sekcie
 * a riadky, spodné karty, náhľad pre klienta. Vykresľuje sa v ráme konfigurátora pod hlavičkou
 * (app/(rozpocet)/(hub)/modul/[kod]/page.tsx); bloky, ktoré majú nabehnúť po otvorení, označ `data-rise`.
 * Asistenta (Main:743–832) pošli do rámu cez `plavajuce`.
 *
 * Zatiaľ zástupný blok v štýle dizajnu.
 */
export function ObsahStavby() {
  return <ZastupnyObsahModulu text="[KONFIGURÁTOR 01 · STAVBA – PRÁCA – obsah konfigurátora sa pripravuje]" />
}
