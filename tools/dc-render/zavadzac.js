/* dc-render · zavádzač (pripája ho server.mjs za runtime podávaný ako ./support.js).
 * Jediná úloha: props koreňového artboardu z URL parametrov, napr.
 *   /Main.dc.html?screen=stavba&theme=dark
 * Bez parametrov nerobí nič. Runtime sa nemení – používa jeho verejnú funkciu
 * window.__dcSetProps(meno, props), ktorú inak volá editor dizajnový nástroj.
 * Poslucháč DOMContentLoaded sa zaregistruje skôr ako zavádzanie runtime, takže props
 * platia už pri prvom vykreslení (konštruktor komponentu ich číta iba raz). */
(function () {
  'use strict';
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  var props = {}, n = 0;
  q.forEach(function (v, k) {
    if (!k || k.charAt(0) === '_') return;
    props[k] = v === 'true' ? true : v === 'false' ? false : v;
    n++;
  });
  if (!n) return;
  var meno = location.pathname || '';
  try { meno = decodeURIComponent(meno); } catch (e) {}
  meno = (meno.split('/').pop() || 'Root').replace(/\.dc\.html$|\.html?$/, '') || 'Root';
  function nastav() {
    if (typeof window.__dcSetProps === 'function') window.__dcSetProps(meno, props);
    else console.warn('[dc-render] runtime nemá __dcSetProps – props z URL sa nepoužijú');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', nastav);
  else nastav();
})();
