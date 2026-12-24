// Sayı alanlarının tek okuma yolu. <input type="number"> ayracı tarayıcının dilinden alır: "20.000" Türkçe arayüzde yirmi, İngilizce tarayıcıda "0,5" beş oluyordu.
// sayiAlani alanı metin alanına çevirir ve ayracı ARAYÜZ dilinden okur (girdi.js alanSayi). Alanın .value değeri kod için hep düz JS sayısıdır ("20000", "6.1"; okunamayan metin ''),
// yazılan .value da öyle: ön ayar, bağlantı (URL) ve kayıtlı değer dile göre okuyucudan geçmez. Ziyaretçi alanda arayüz dilinin yazımını görür ("6,1").
// Alandan çıkınca (ya da Enter) okunan değer alana yazılır; iki türlü okunabilen, sınıra çekilen ve okunamayan metin satırın altında söylenir.
// data-sinir="uyar": sınırı alanın kendi denetimi söyler, burada kırpılmaz. data-tam: hesap tam sayı kullanır, küsurat yuvarlanır
import { t, isEn } from './i18n.js';
import { alanSayi } from './girdi.js';

const OND = isEn ? '.' : ',', yaz = (v) => String(v).replace('.', OND);
const erisim = (e) => { for (let p = Object.getPrototypeOf(e); p; p = Object.getPrototypeOf(p)) { const d = Object.getOwnPropertyDescriptor(p, 'value'); if (d) return d; } return null; };

// satırın altındaki not (satır başına bir öğe; ilk gerektiğinde kurulur)
function not(e, m) {
  const satir = e.closest('.frow3, .frow, .brief-field'); if (!satir || (!m && !satir._not)) return;
  if (!satir._not) { satir._not = document.createElement('p'); satir._not.className = 'alanot'; satir._not.setAttribute('role', 'status'); if (satir.classList.contains('brief-field')) satir.append(satir._not); else satir.after(satir._not); }
  satir._not.textContent = m; satir._not.hidden = !m;
}

export function sayiAlani(e) {
  if (e._sayi) return e; e._sayi = true;
  const ham = erisim(e), al = () => ham.get.call(e), sinir = (k, d) => (e.getAttribute(k) ? +e.getAttribute(k) : d), adim = () => +e.getAttribute('step') || 0;
  let gosterilen = null, duz = '', kendi = false;                          // alandaki metin koddan geldiyse (gosterilen) değeri bilinir, yeniden okunmaz
  const okunan = () => { const s = al(); return s === gosterilen ? { v: duz } : alanSayi(s, { ond: OND, min: sinir('min', -Infinity), max: sinir('max', Infinity), tam: adim() >= 1 && adim() % 1 === 0 }); };
  const koy = (v) => { duz = v == null ? '' : String(v); gosterilen = yaz(duz); ham.set.call(e, gosterilen); };
  const ilk = al(); e.type = 'text'; e.classList.add('sayi'); e.setAttribute('autocomplete', 'off');
  if (!(sinir('min', 0) < 0)) e.setAttribute('inputmode', 'decimal'); else e.removeAttribute('inputmode');                     // iPhone'un ondalık tuş takımında eksi yok
  Object.defineProperty(e, 'value', { configurable: true, get: () => { const o = okunan(); return o ? String(o.v) : ''; }, set: koy });
  koy(ilk); let gecerli = duz;
  const oturt = () => {                                                     // yazılanı değere çevir: alanda kullanılan sayı görünür
    const s = al(); if (s === gosterilen) { gecerli = duz; return; }
    const o = okunan(), once = o ? String(o.v) : ''; let m = '', v = o && o.v;
    if (o) {
      if (o.belirsiz) m = t('"{0}" şöyle okundu: {1}.', s.trim(), yaz(v));
      if (e.dataset.tam !== undefined && v % 1) { v = Math.round(v); m = t('"{0}" şöyle okundu: {1}.', s.trim(), yaz(v)); }
      const a = sinir('min', -Infinity), b = sinir('max', Infinity);
      if (e.dataset.sinir !== 'uyar') { if (v > b) { v = b; m = t('En çok {0} girilebilir.', yaz(b)); } else if (v < a) { v = a; m = t('En az {0} girilebilir.', yaz(a)); } }
      koy(v); gecerli = duz;
    } else if (e.dataset.sinir !== 'uyar' && gecerli !== '') { if (s.trim()) m = t('"{0}" geçerli bir değer değil; {1} kullanılıyor.', s.trim(), yaz(gecerli)); koy(gecerli); }
    else if (s.trim()) m = t('"{0}" sayı olarak okunamadı.', s.trim());
    not(e, m);
    if (duz !== once && gosterilen === al()) { kendi = true; e.dispatchEvent(new Event('input', { bubbles: true })); kendi = false; }          // yazarken okunandan başka bir değer kondu: dinleyenler duysun
  };
  e.addEventListener('input', () => {
    if (kendi) return; const s = al(), o = s === gosterilen ? null : okunan();
    not(e, o && o.belirsiz ? t('"{0}" şöyle okundu: {1}.', s.trim(), yaz(o.v)) : '');
  });
  e.addEventListener('change', oturt, true);
  e.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') { oturt(); return; }
    if ((ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') || ev.ctrlKey || ev.metaKey || ev.altKey || e.disabled || e.readOnly) return;
    const o = okunan(), d = adim() || 1, h = (String(d).split('.')[1] || '').length, v0 = o && o.v !== '' ? +o.v : 0; ev.preventDefault();
    koy(+Math.min(sinir('max', Infinity), Math.max(sinir('min', -Infinity), v0 + (ev.key === 'ArrowUp' ? d : -d))).toFixed(Math.max(h, (String(v0).split('.')[1] || '').length)));
    gecerli = duz; not(e, ''); kendi = true; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); kendi = false;
  }, true);
  return e;
}
export const sayiAlanlari = (kok) => { for (const e of kok.querySelectorAll('input[type="number"]')) sayiAlani(e); };
