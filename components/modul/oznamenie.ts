/**
 * Oznámenie pre čítačky po akcii, ktorej prvok z obrazovky zmizne (odstránenie a presun položky v detaile riadku,
 * R58): vizuálne skrytý tichý riadok `role="status"` (R28) na konci koreňa konfigurátora. Koreň ostáva, aj keď riadok
 * s detailom zanikne, preto oznámenie nemôže byť v riadku. Prvok sa vytvorí pri prvom oznámení a text sa doň vloží až
 * o chvíľu – živý región musí v strome prístupnosti existovať skôr, než sa jeho text zmení.
 */
export function oznamCitacke(koren: HTMLElement | null, text: string): void {
  if (!koren) return
  let region = koren.querySelector<HTMLElement>(':scope > [data-rz="oznamenie"]')
  const novy = region === null
  if (!region) {
    region = document.createElement('p')
    region.dataset.rz = 'oznamenie'
    region.setAttribute('role', 'status')
    region.className = 'sr-only'
    koren.append(region)
  }
  const ciel = region
  ciel.textContent = ''
  setTimeout(() => {
    if (ciel.isConnected) ciel.textContent = text
  }, novy ? 150 : 50)
}
