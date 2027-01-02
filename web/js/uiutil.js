// Arayüz modüllerinin ortak küçük yardımcıları ($ seçici, mk öğe oluşturucu, değişmeyen değeri yeniden yazmayan setText/setWidth, kısa UTC). Tek kaynak:
// $ on, mk beş dosyada aynen yeniden tanımlıydı.
import * as E from './engine.js';

export const $ = (s) => document.querySelector(s);
export const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };   // öğe oluştur: etiket, sınıf, metin
// aynı değeri yeniden yazma: textContent / style atamak, değer aynı olsa da düğümü yeniler ve stil/düzen geçersiz kılar (HUD saniyede 10 kez güncellenir)
export const setText = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
export const setWidth = (el, w) => { if (el._w !== w) { el._w = w; el.style.width = w; } };
export const utcShort = (t) => E.utcString(t).slice(0, 16) + ' UTC';

// ---------------------------------------------------------------- seçilebilir listeler (arama sonuçları, çarpma riski): fare ve klavye
// satirlar: [{ li, sec, on }] — sec: seçilince çağrılır (yoksa satır yalnız bilgi verir). Listede sekme durağı tektir (seçili satır, yoksa ilki);
// ↑ ↓ Home End gezer, Enter ve Boşluk seçer. Seçim listeyi yeniden kurduğunda odak seçilen satırda kalır.
const SECILIR = 'li[aria-selected]';
export function listeKur(ul, satirlar) {
  const odakta = ul.contains(document.activeElement), sec = satirlar.filter((s) => s.sec), ilk = sec.find((s) => s.on) || sec[0];
  ul.setAttribute('role', 'listbox');
  for (const s of satirlar) {
    s.li.setAttribute('role', 'option');
    if (!s.sec) { s.li.setAttribute('aria-disabled', 'true'); continue; }
    s.li.tabIndex = s === ilk ? 0 : -1; s.li.setAttribute('aria-selected', s.on ? 'true' : 'false');
    s.li.addEventListener('click', () => s.sec());
  }
  ul.replaceChildren(...satirlar.map((s) => s.li));
  if (!ul.listeTus) { ul.listeTus = (e) => listeTusu(ul, e); ul.addEventListener('keydown', ul.listeTus); }
  if (odakta && ilk) ilk.li.focus({ preventScroll: true });
}
// düğmeli satırları baştan yazan liste: odak aynı satırın (dataset.id) aynı düğmesinde kalır; satır ya da düğme gittiyse aynı sıradakinde
export function odakKoru(ul, yaz) {
  const o = document.activeElement, sira = [...ul.children].findIndex((li) => li.contains(o)); if (sira < 0) { yaz(); return; }
  const dugme = (li) => (li ? [...li.querySelectorAll('button')] : []), eski = ul.children[sira], no = dugme(eski).indexOf(o);
  yaz();
  const L = [...ul.children], D = dugme(L.find((li) => li.dataset.id && li.dataset.id === eski.dataset.id) || L[Math.min(sira, L.length - 1)]), b = D[no] || D[0] || dugme(ul)[0];
  if (b) b.focus({ preventScroll: true });
}
function listeTusu(ul, e) {
  const L = [...ul.querySelectorAll(SECILIR)], k = L.indexOf(e.target); if (k < 0) return;
  const git = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: L.length - 1 }[e.key];
  if (git != null) { const h = L[Math.max(0, Math.min(L.length - 1, git))]; e.target.tabIndex = -1; h.tabIndex = 0; h.focus(); }
  else if (e.key === 'Enter' || e.key === ' ') e.target.click();
  else return;
  e.preventDefault(); e.stopPropagation();                                 // Boşluk benzetimi duraklatmasın, sayfa kaymasın
}
// Arama kutusu ve sonuç listesi: yazdıkça ara (gecikmeli); Enter yazılanın İLK sonucunu seçer (bekleyen arama önce bitirilir), ↓ listeye geçer, Esc temizler
export function aramaKutusu(inp, ul, ara, gecikme = 150) {
  let tm = 0, son = null;
  const simdi = () => { clearTimeout(tm); tm = 0; if (son !== inp.value) { son = inp.value; ara(son); } };
  inp.addEventListener('input', () => { son = null; clearTimeout(tm); tm = setTimeout(simdi, gecikme); });
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      if (!inp.value) return;
      if (tm || !ul.children.length) { son = null; simdi(); }
      const li = ul.querySelector(SECILIR); if (li) { e.preventDefault(); if (e.key === 'Enter') li.click(); else li.focus(); }
    } else if (e.key === 'Escape') { inp.value = ''; son = null; simdi(); ul.replaceChildren(); }
  });
  // seçimden sonra (kutunun değerini çağıran yazar): bekleyen arama listeyi yeniden açmasın, odak kutuya dönsün
  return { bitti(deger = '') { clearTimeout(tm); tm = 0; inp.value = deger; son = deger; const o = ul.contains(document.activeElement); ul.replaceChildren(); if (o) inp.focus(); } };
}
