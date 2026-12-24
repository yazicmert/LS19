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

// Sayı alanı (sayialan.js): sayiOku'nun belirsiz bıraktığı "bir ayraç ve üç hane" ("20.000", "1,735") alanın aralığına ve adımına göre okunur → { v, belirsiz } ya da null
//   1. okumalardan yalnız biri [min, max] içindeyse odur: ay ötesi apojede "40.000" kırk bin, enlemde "41.015" kırk bir derecedir
//   2. alan tam sayı adımlıysa (kg, gün, m, km) binliktir: kimse bin gram duyarlığında kütle yazmaz
//   3. küsuratlı alanda ayraç dilin ondalığıysa ondalıktır; dilin binlik ayracıysa son hane 0 iken binliktir ("20.000 N"), değilse ondalıktır ("1.735")
// Belirsiz okunan değer alanda düz rakamla ve yanında notla gösterilir
export function alanSayi(ham, { ond = ',', min = -Infinity, max = Infinity, tam = false } = {}) {
  const o = sayiOku(ham, ond); if (!o || !o.belirsiz) return o;
  const s = String(ham), a = s.includes(',') ? ',' : '.', kus = sayiOku(s, a).v, bin = sayiOku(s, a === ',' ? '.' : ',').v, ic = (v) => v >= min && v <= max;
  const binlik = ic(kus) !== ic(bin) ? ic(bin) : tam || (a !== ond && /0\s*$/.test(s));
  return { v: binlik ? bin : kus, belirsiz: true };
}

// Kullanıcının iniş aracı (design.js validLander) iki kademeli uçurulurken twoStageDesign'a (mission.js) verilecek değerler: iniş kademesi kullanıcının itkisini ve Isp'sini kullanır;
// yörünge kademesinin kuru kütlesi ve ayırma cezası varsayılan araçtaki orandadır (1300 kg kuruda 380 ve 60 kg). Yoksa ağır araç 12 kN ile iner, hafif aracın kuru kütlesi eksiye düşerdi
export function ikiKademe(lander) {
  if (!lander) return {};
  const k = lander.dry / 1300;
  return { T2: lander.T, ISP2: lander.isp, D1: Math.round(380 * k), DPEN: Math.round(60 * k) };
}
