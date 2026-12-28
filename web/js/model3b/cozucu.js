// EXT_meshopt_compression çözücüsü: modellerimizin kullandığı üç biçim (köşe v0, üçgen dizini v1, 8 bitlik sekizyüzlü normal süzgeci). Belirtim: Khronos
// glTF uzantısı EXT_meshopt_compression, Ek A–C. Düz JavaScript: WebAssembly'nin kapalı olduğu tarayıcılarda da çalışır.
// Sınama: test_model3b.js (bütün modeller, meshoptimizer'ın kendi çözücüsüyle bayt bayt).
const GRUP = 16;
// 16 değerlik gruplar: başlıktaki 2 bit değer başına 0, 2, 4 ya da 8 bit; en büyük değer "asıl bayt grubun sonunda" demektir
function baytlar(K, p, out, n) {
  const bas = p; p += Math.ceil(n / GRUP / 4);
  for (let g = 0; g * GRUP < n; g++) {
    const o = g * GRUP, tur = (K[bas + (g >> 2)] >> (2 * (g & 3))) & 3;
    if (tur === 0) { out.fill(0, o, o + GRUP); continue; }
    if (tur === 3) { for (let i = 0; i < GRUP; i++) out[o + i] = K[p + i]; p += GRUP; continue; }
    const bit = 2 * tur, tavan = (1 << bit) - 1, bayt = 8 / bit; let ek = p + GRUP / bayt;
    for (let i = 0; i < GRUP; i++) { const v = (K[p + ((i / bayt) | 0)] >> (8 - bit * (i % bayt + 1))) & tavan; out[o + i] = v === tavan ? K[ek++] : v; }
    p = ek;
  }
  return p;
}
export function koseCoz(K, adet, boy) {
  if (K[0] !== 0xa0) throw new Error('meshopt: bilinmeyen köşe biçimi');
  const out = new Uint8Array(adet * boy), son = K.slice(K.length - boy), blok = Math.min(256, Math.floor(8192 / boy) & ~15), D = new Uint8Array(256);
  for (let b = 0, p = 1; b < adet; b += blok) {
    const n = Math.min(blok, adet - b), tam = (n + GRUP - 1) & -GRUP;
    for (let k = 0; k < boy; k++) {                                          // her bayt sırası ayrı: bir önceki köşeden fark (zikzak)
      p = baytlar(K, p, D, tam); let v = son[k];
      for (let i = 0, o = b * boy + k; i < n; i++, o += boy) { const d = D[i]; v = (v + ((d >> 1) ^ -(d & 1))) & 255; out[o] = v; }
      son[k] = v;
    }
  }
  return out;
}
export function ucgenCoz(K, adet, boy) {
  if (K[0] !== 0xe1) throw new Error('meshopt: bilinmeyen dizin biçimi');
  const out = new (boy === 2 ? Uint16Array : Uint32Array)(adet), tablo = K.length - 16, kenar = new Uint32Array(32), kose = new Uint32Array(16);
  let kod = 1, p = 1 + adet / 3, ke = 0, ko = 0, sira = 0, son = 0;
  const uzak = () => { let v = 0, s = 0, b; do { b = K[p++]; v |= (b & 127) << s; s += 7; } while (b > 127); return (son = (son + ((v >>> 1) ^ -(v & 1))) >>> 0); };
  const koseEkle = (v) => { kose[ko] = v; ko = (ko + 1) & 15; return v; }, kenarEkle = (a, b) => { kenar[2 * ke] = a; kenar[2 * ke + 1] = b; ke = (ke + 1) & 15; };
  for (let i = 0; i < adet; i += 3) {
    const t = K[kod++]; let a, b, c;
    if (t < 0xf0) {                                                          // son 15 kenardan birine komşu üçgen
      const e = 2 * ((ke - 1 - (t >> 4)) & 15), f = t & 15; a = kenar[e]; b = kenar[e + 1];
      c = f === 0 ? koseEkle(sira++) : f < 13 ? kose[(ko - 1 - f) & 15] : koseEkle(f === 15 ? uzak() : (son = f === 13 ? son - 1 : son + 1));
      kenarEkle(c, b); kenarEkle(a, c);
    } else {                                                                 // yeni üçgen: köşeler sıradaki, son 14 köşeden biri ya da farkla yazılmış
      const x = t < 0xfe ? K[tablo + (t & 15)] : K[p++], fb = x >> 4, fc = x & 15; if (t >= 0xfe && x === 0) sira = 0;
      const ka = ko, al = (f) => (f === 0 ? sira++ : kose[(ka - f) & 15]);
      a = t === 0xff ? 0 : sira++; b = al(fb); c = al(fc);
      if (t === 0xff) a = uzak(); if (fb === 15) b = uzak(); if (fc === 15) c = uzak();
      koseEkle(a); if (fb === 0 || fb === 15) koseEkle(b); if (fc === 0 || fc === 15) koseEkle(c);
      kenarEkle(b, a); kenarEkle(c, b); kenarEkle(a, c);
    }
    out[i] = a; out[i + 1] = b; out[i + 2] = c;
  }
  return new Uint8Array(out.buffer);
}
// sekizyüzlü kodlanmış normal (4 bayt: x, y, ölçek, w) → birim normal × 127; yerinde
export function normalSuz(U) {
  const D = new Int8Array(U.buffer, U.byteOffset, U.length), yuvarla = (v) => Math.trunc(v + (v >= 0 ? 0.5 : -0.5));
  for (let i = 0; i < D.length; i += 4) {
    let x = D[i], y = D[i + 1]; const z = D[i + 2] - Math.abs(x) - Math.abs(y), t = Math.min(z, 0);
    x += x >= 0 ? t : -t; y += y >= 0 ? t : -t; const s = 127 / Math.hypot(x, y, z);
    D[i] = yuvarla(x * s); D[i + 1] = yuvarla(y * s); D[i + 2] = yuvarla(z * s);
  }
  return U;
}
// dosyadaki sıkıştırılmış bölüm → açık baytlar (e: uzantının alanları)
export function bolumCoz(K, e) {
  if (e.mode === 'TRIANGLES') return ucgenCoz(K, e.count, e.byteStride);
  if (e.mode !== 'ATTRIBUTES' || (e.filter && e.filter !== 'NONE' && !(e.filter === 'OCTAHEDRAL' && e.byteStride === 4))) throw new Error(`meshopt: ${e.mode} ${e.filter} desteklenmiyor`);
  const U = koseCoz(K, e.count, e.byteStride); return e.filter === 'OCTAHEDRAL' ? normalSuz(U) : U;
}
