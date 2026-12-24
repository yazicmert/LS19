// Kullanıcı girdisinin denetimi: klavye kısayolları ve adres (URL) parametreleri. Saf (DOM'a dokunmaz): test/test_girdi.js.

// Tuş olayı → kısayol tuşu (küçük harf) ya da null (bu olay kısayol değildir, tarayıcıya ve odaktaki öğeye bırakılır):
//   · Ctrl/⌘/Alt ile basılan tuş tarayıcınındır (Ctrl+C kopyalar, Ctrl+P yazdırır); Ctrl tuşunun kendisi elle uçuşta itkiyi kısar
//   · yazı alanında ve açılır listede harfler alana gider; Esc listede ve çok satırlı alanda da çalışır (panel kapatma)
//   · klavyeyle odaklanmış düğmede Boşluk düğmeye basar. Fareyle tıklanmış düğme odakta kalır ama :focus-visible değildir: orada Boşluk eskisi gibi duraklatır
export function kisayolTusu(e) {
  const t = e.target || {}, k = typeof e.key === 'string' ? e.key.toLowerCase() : '';          // otomatik doldurma, key alanı olmayan keydown yollar
  if (!k) return null;
  if (t.tagName === 'INPUT' && t.type !== 'range') return null;
  if (k !== 'escape' && (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return null;
  if ((e.ctrlKey || e.metaKey || e.altKey) && k !== 'control') return null;
  if (k === ' ' && (t.tagName === 'BUTTON' || t.tagName === 'SUMMARY') && klavyeOdagi(t)) return null;
  return k;
}
function klavyeOdagi(t) { try { return t.matches(':focus-visible'); } catch (e) { return true; } }           // seçiciyi bilmeyen tarayıcı: düğme çalışsın

// ?ad=sayı → sonlu sayı (ve en az min) ya da null (yok, boş ya da geçersiz: parametre yok sayılır)
export function sayiParam(q, ad, min = -Infinity) {
  const s = q.get(ad); if (s == null || s.trim() === '') return null;
  const v = Number(s); return Number.isFinite(v) && v >= min ? v : null;
}
// ?ad=seçenek → izinli büyük harfli seçenek ya da null
export function secenekParam(q, ad, izinli) {
  const s = (q.get(ad) || '').trim().toUpperCase(); return izinli.includes(s) ? s : null;
}

// Sayı alanında ondalık virgül. <input type="number"> ondalık ayracını tarayıcının dilinden alır: Türkçe tarayıcı virgülü de noktayı da kabul eder, İngilizce
// tarayıcı virgülü sessizce yutar ("0,5" → 5, "6,1" → 61: değer 10 kat yanlış). Tarayıcının dili virgül kullanmıyorsa yazılan ya da yapıştırılan virgül noktaya
// çevrilir; kullanıyorsa dokunulmaz. Yalnız Türkçe arayüzde bağlanır (app.js): İngilizcede "1,250" bin iki yüz ellidir. Sonradan eklenen alanlar da kapsanır (belge düzeyinde dinlenir).
export const virgulYutulur = (nf = new Intl.NumberFormat()) => !nf.format(1.5).includes(',');
export function virgulMetni(data) {              // çevrilecek metin ya da null (virgül yok; "1,250.5" ve "1,250,000" gibi binlik ayraçlı metne dokunulmaz)
  const s = String(data ?? '').trim(); return /^[-+]?\d*,\d*$/.test(s) ? s.replace(',', '.') : null;
}
export function ondalikVirgul(doc) {
  if (!virgulYutulur()) return;
  doc.addEventListener('beforeinput', (e) => {
    const t = e.target; if (!t || t.tagName !== 'INPUT' || t.type !== 'number' || e.isComposing) return;
    const y = virgulMetni(e.data ?? (e.dataTransfer && e.dataTransfer.getData('text/plain'))); if (y === null) return;
    e.preventDefault(); doc.execCommand('insertText', false, y);
  }, true);
}

// Metin alanına yazılan sayı → { v, belirsiz } ya da null (sayı değil). ond: arayüz dilinin ondalık ayracı (',' ya da '.'); öteki ayraç o dilin binlik ayracıdır.
//   · iki ayraç birden: sondaki ondalıktır ("1.234,5", "1,234.5"); yinelenen ayraç ve boşluk yalnız üçlü gruplarda binliktir ("1.000.000", "10 000")
//   · tek ayraç ondalıktır ("0,5", "1.5"); ama dilin binlik ayracıysa ve ardından tam üç hane geliyorsa binliktir: Türkçede "1.000" bin, İngilizcede "1,000" bin.
//     Bir ayraç ve üç hane ("1.125", "1,125") öteki dilde başka sayıdır: belirsiz = true, arayüz okuduğu değeri yazar. "0.125" binlik olamaz
export function sayiOku(ham, ond = ',') {
  let s = String(ham ?? '').trim().replace('\u2212', '-'), belirsiz = false;
  if (/^[-+]?\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d*)?$/.test(s)) s = s.replace(/[ \u00a0\u202f]/g, '');
  const v = s.lastIndexOf(','), n = s.lastIndexOf('.'), grup = (q, a) => (new RegExp(`^[-+]?\\d{1,3}(\\${a}\\d{3})+$`).test(q) ? q.replaceAll(a, '') : null);
  if (v >= 0 && n >= 0) { const o = v > n ? ',' : '.', b = o === ',' ? '.' : ',', k = s.lastIndexOf(o), t = grup(s.slice(0, k), b); if (t == null) return null; s = t + '.' + s.slice(k + 1); }
  else if (v >= 0 || n >= 0) {
    const a = v >= 0 ? ',' : '.', tek = s.indexOf(a) === s.lastIndexOf(a), t = grup(s, a);
    if (!tek) { if (t == null) return null; s = t; }
    else { belirsiz = t != null && !/^[-+]?0/.test(s); s = belirsiz && a !== ond ? t : s.replace(a, '.'); }
  }
  return s !== '' && Number.isFinite(+s) ? { v: +s, belirsiz } : null;
}

// Kullanıcının iniş aracı (design.js validLander) iki kademeli uçurulurken twoStageDesign'a (mission.js) verilecek değerler: iniş kademesi kullanıcının itkisini ve Isp'sini kullanır;
// yörünge kademesinin kuru kütlesi ve ayırma cezası varsayılan araçtaki orandadır (1300 kg kuruda 380 ve 60 kg). Yoksa ağır araç 12 kN ile iner, hafif aracın kuru kütlesi eksiye düşerdi
export function ikiKademe(lander) {
  if (!lander) return {};
  const k = lander.dry / 1300;
  return { T2: lander.T, ISP2: lander.isp, D1: Math.round(380 * k), DPEN: Math.round(60 * k) };
}
