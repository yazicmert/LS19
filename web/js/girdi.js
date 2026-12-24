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

// Kullanıcının iniş aracı (design.js validLander) iki kademeli uçurulurken twoStageDesign'a (mission.js) verilecek değerler: iniş kademesi kullanıcının itkisini ve Isp'sini kullanır;
// yörünge kademesinin kuru kütlesi ve ayırma cezası varsayılan araçtaki orandadır (1300 kg kuruda 380 ve 60 kg). Yoksa ağır araç 12 kN ile iner, hafif aracın kuru kütlesi eksiye düşerdi
export function ikiKademe(lander) {
  if (!lander) return {};
  const k = lander.dry / 1300;
  return { T2: lander.T, ISP2: lander.isp, D1: Math.round(380 * k), DPEN: Math.round(60 * k) };
}
