// Kendi uydum: STL ve OBJ → üçgen ağ (dizinsiz: köşe, normal, STL'de yüz rengi, OBJ'de köşe rengi). Saf hesap: DOM ve three.js yok; iş parçacığında (arac3b/agwork.js) koşar ki 40 MB'lık bir
// dosya sayfayı dondurmasın. three.js'in STLLoader/OBJLoader'ıyla aynı ağı verir (test_uydum.js karşılaştırır), onlardan farkı:
//   · üçgen sınırı ve dosya boyu bellek ayrılmadan önce denetlenir (STL üstbilgisi 4 milyar üçgen diyebilir) → 'ucgen' / 'bozuk'
//   · sonlu olmayan ya da var olmayan köşeye dayanan ve alansız üçgenler atılır; OBJ'nin çizgi ve noktaları alınmaz (sınır kutusunu, yani ölçeği bozarlardı)
//   · OBJ köşeleri çift duyarlıkta merkeze taşınır (başlangıçtan uzaktaki CAD koordinatlarında pürüz olmaz)
// Çıkış: { konum, normal, renk | null, kutu: [en küçük, en büyük] } (Float32Array; renk doğrusal)
import { SINIR } from '../usersart.js';

const GECERLI = (x) => x > -1e15 && x < 1e15;                                       // NaN ve sonsuz da elenir
const dogrusal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);  // sRGB → doğrusal
// üçgen biriktirici: konum, normal (verilmezse yüz normali) ve sınır kutusu
class Ag {
  constructor(n, renkli) { this.p = new Float32Array(n * 9); this.nr = new Float32Array(n * 9); this.c = renkli ? new Float32Array(n * 9) : null; this.k = 0; this.a = [Infinity, Infinity, Infinity]; this.b = [-Infinity, -Infinity, -Infinity]; }
  // v: 9 koordinat; nv: 9 normal bileşeni | null; r, g, b: doğrusal renk; kr: köşe başına renk (9) | null
  ekle(v, nv = null, r = 1, g = 1, b = 1, kr = null) {
    for (let i = 0; i < 9; i++) if (!GECERLI(v[i])) return;
    const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) return;                                                             // alansız üçgen: çizilecek bir şeyi yok
    nx /= l; ny /= l; nz /= l;
    const o = this.k * 9, P = this.p, N = this.nr;
    for (let i = 0; i < 9; i++) { const x = P[o + i] = v[i], e = i % 3; if (x < this.a[e]) this.a[e] = x; if (x > this.b[e]) this.b[e] = x; }
    for (let i = 0; i < 9; i += 3) {
      const l2 = nv ? Math.hypot(nv[i], nv[i + 1], nv[i + 2]) : 0;
      if (l2 > 1e-12 && l2 < 1e15) { N[o + i] = nv[i] / l2; N[o + i + 1] = nv[i + 1] / l2; N[o + i + 2] = nv[i + 2] / l2; } else { N[o + i] = nx; N[o + i + 1] = ny; N[o + i + 2] = nz; }
      if (this.c) { this.c[o + i] = kr ? kr[i] : r; this.c[o + i + 1] = kr ? kr[i + 1] : g; this.c[o + i + 2] = kr ? kr[i + 2] : b; }
    }
    this.k++;
  }
  bitir() {
    if (!this.k) throw new Error('bos');
    const n = this.k * 9, kes = (d) => (d && d.length !== n ? d.slice(0, n) : d);
    return { konum: kes(this.p), normal: kes(this.nr), renk: kes(this.c), kutu: [this.a, this.b] };
  }
}
export function agCoz(buf, bicim) { return bicim === 'stl' ? stlCoz(buf) : objCoz(buf); }

// ---------------------------------------------------------------- STL
export function stlCoz(buf) {
  const v = new DataView(buf), boy = buf.byteLength, n = boy >= 84 ? v.getUint32(80, true) : 0;
  const metinMi = () => { const t = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(boy, 4096))); return /^.{0,5}solid/s.test(t) && (/facet|endsolid/i.test(t) || boy < 84); };
  if (!(boy >= 84 && 84 + 50 * n === boy) && metinMi()) return stlMetin(buf);
  if (n > SINIR.ucgen) throw new Error(84 + 50 * n > boy ? 'bozuk' : 'ucgen');
  if (boy < 84 || 84 + 50 * n > boy) throw new Error('bozuk');                       // yarım inmiş ya da STL olmayan dosya
  // Materialise Magics: üstbilgide "COLOR=" + rgba varsa yüzlerin 16 bitlik alanı renktir (15. bit: varsayılan renk)
  let renkli = false, d = [1, 1, 1];
  for (let i = 0; i < 70; i++) if (v.getUint32(i) === 0x434f4c4f && v.getUint8(i + 4) === 0x52 && v.getUint8(i + 5) === 0x3d) { renkli = true; d = [6, 7, 8].map((k) => dogrusal(v.getUint8(i + k) / 255)); }
  const ag = new Ag(n, renkli), q = new Float64Array(9), ton = Array.from({ length: 32 }, (_, i) => dogrusal(i / 31));
  for (let f = 0, o = 84; f < n; f++, o += 50) {
    for (let i = 0; i < 9; i++) q[i] = v.getFloat32(o + 12 + 4 * i, true);
    const c = renkli ? v.getUint16(o + 48, true) : 0x8000;
    if (c & 0x8000) ag.ekle(q, null, d[0], d[1], d[2]); else ag.ekle(q, null, ton[c & 31], ton[(c >> 5) & 31], ton[(c >> 10) & 31]);
  }
  return ag.bitir();                                                                 // dosyadaki yüz normalleri çoğu CAD çıktısında sıfır ya da yanlış: geometriden
}
function stlMetin(buf) {
  const t = new TextDecoder('latin1').decode(new Uint8Array(buf)), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi, x = []; let m;
  while ((m = re.exec(t))) { x.push(Number(m[1]), Number(m[2]), Number(m[3])); if (x.length > SINIR.ucgen * 9) throw new Error('ucgen'); }
  const n = Math.floor(x.length / 9), ag = new Ag(n, false); for (let i = 0; i < n; i++) ag.ekle(x.slice(9 * i, 9 * i + 9));
  return ag.bitir();
}

// ---------------------------------------------------------------- OBJ: v, vn, f (çokgen yelpaze ile üçgenlenir, eksi dizin sondan sayar); öbür satırlar atlanır
// Köşe rengi ("v x y z r g b"; tarama ve ağ düzenleme çıktıları, sRGB 0–1, bazı yazılımlarda 0–255) korunur; renksiz köşe beyaz. Malzeme ve doku (MTL) ayrı dosyadadır, tek dosyayla gelmez
export function objCoz(buf) {
  const t = new TextDecoder().decode(buf), V = [], N = [], F = [], C = []; let tavan = 0;                  // F: üçgen başına 6 dizin (3 köşe, 3 normal; -1 yok)
  const dizin = (s, say) => { const i = parseInt(s, 10); return i > 0 ? i - 1 : i < 0 ? say + i : -1; };
  for (let i = 0; i < t.length;) {
    let s = t.indexOf('\n', i); if (s < 0) s = t.length;
    let satir = t.slice(i, s); i = s + 1;
    while (/\\\s*$/.test(satir) && i < t.length) { s = t.indexOf('\n', i); if (s < 0) s = t.length; satir = satir.replace(/\\\s*$/, ' ') + t.slice(i, s); i = s + 1; }   // satır sonu "\": devamı sonraki satırda
    satir = satir.trim(); const c = satir.charCodeAt(0);
    if (c !== 118 && c !== 102) continue;                                            // v…, f
    const p = satir.split(/\s+/);
    if (p[0] === 'v') { if (p.length >= 7) for (let e = 0; e < 3; e++) { const x = +p[4 + e]; if (GECERLI(x)) { C[V.length + e] = x; if (x > tavan) tavan = x; } } V.push(+p[1], +p[2], +p[3]); }
    else if (p[0] === 'vn') N.push(+p[1], +p[2], +p[3]);
    else if (p[0] === 'f' && p.length > 3) {
      const nv = V.length / 3, nn = N.length / 3, k = p.slice(1).map((q) => { const a = q.split('/'); return [dizin(a[0], nv), a[2] ? dizin(a[2], nn) : -1]; });
      for (let j = 1; j + 1 < k.length; j++) F.push(k[0][0], k[j][0], k[j + 1][0], k[0][1], k[j][1], k[j + 1][1]);
      if (F.length > SINIR.ucgen * 6) throw new Error('ucgen');
    }
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], n = F.length / 6, son = V.length / 3;
  for (let f = 0; f < F.length; f += 6) for (let j = 0; j < 3; j++) { const q = F[f + j]; if (q < 0 || q >= son) continue; for (let e = 0; e < 3; e++) { const x = V[3 * q + e]; if (GECERLI(x)) { if (x < lo[e]) lo[e] = x; if (x > hi[e]) hi[e] = x; } } }
  const m = lo.map((x, e) => (hi[e] >= x ? (x + hi[e]) / 2 : 0)), ag = new Ag(n, C.length > 0), q = new Float64Array(9), w = new Float64Array(9), kr = C.length ? new Float32Array(9) : null, bol = tavan > 1.5 ? 255 : 1;
  for (let f = 0; f < F.length; f += 6) {
    let duz = false;
    for (let j = 0; j < 3; j++) {
      const a = F[f + j], b = F[f + 3 + j];
      for (let e = 0; e < 3; e++) { q[3 * j + e] = a < 0 || a >= son ? NaN : V[3 * a + e] - m[e]; w[3 * j + e] = b < 0 || 3 * b >= N.length ? 0 : N[3 * b + e]; }
      if (kr) for (let e = 0; e < 3; e++) { const x = C[3 * a + e]; kr[3 * j + e] = x === undefined ? 1 : dogrusal(Math.min(1, Math.max(0, x / bol))); }
      if (b < 0) duz = true;                                                         // köşelerin hepsinde normal yoksa yüz normali
    }
    ag.ekle(q, duz ? null : w, 1, 1, 1, kr);
  }
  return ag.bitir();
}
