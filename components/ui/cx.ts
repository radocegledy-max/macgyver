/**
 * Spojí triedy, vynechá prázdne hodnoty. Triedy sa iba sčítavajú – nič sa nenahrádza,
 * preto do `className` komponentov UI dávaj iba doplnky (okraje, šírku, `ml-auto` …),
 * nie triedy, ktoré komponent už nastavuje (výška, vnútorné odsadenie, farba).
 */
export function cx(...casti: (string | false | null | undefined)[]): string {
  return casti.filter(Boolean).join(' ')
}
