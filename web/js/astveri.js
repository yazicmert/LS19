// Asteroit kataloğunun iş parçacığı tarafı (astwork.js kullanır; saf, Node'da sınanır: test/test_astveri.js): indir, çöz, birleştir.
// NEO kümesi ~7 MB, ana kuşak ~2 MB, taşınmış öğeler 1,4 MB JSON: ana iş parçacığında çözülüp birleştirilince telefonda yarım saniyeyi aşan takılmalar oluyordu.
const KEYS = ['des', 'name', 'cls', 'pha', 'H', 'D', 'alb', 'ep', 'a', 'e', 'i', 'om', 'w', 'ma', 'moid', 'rot', 'spec', 'cc', 'arc', 'gm'], ORDER = ['neo', 'mb'];
// çap (km): ölçülmüşse o, değilse mutlak parlaklıktan (özyansıma bilinmiyorsa 0,14). İkisi de yoksa null: JPL'de birkaç NEO'nun H'si boştur ve
// boş H sıfır sayılınca çapları 3552 km (Plüton'dan büyük) çıkıyordu
export const capKm = (C, i) => (C.D[i] > 0 ? C.D[i] : C.H[i] == null || !Number.isFinite(+C.H[i]) ? null : 1329 / Math.sqrt(C.alb[i] > 0 ? C.alb[i] : 0.14) * Math.pow(10, -C.H[i] / 5));
// grup (Sentry dışı): 1 potansiyel tehlikeli · 2 Dünya'ya yakın · 3 Jüpiter Truvalısı · 4 ana kuşak ve ötesi. Sentry'deki cisim 0'dır (asteroids.js regroup)
export const grupTaban = (C, i) => (C.pha[i] ? 1 : ['APO', 'AMO', 'ATE', 'IEO'].includes(C.cls[i]) ? 2 : C.cls[i] === 'TJN' ? 3 : 4);

export class AstVeri {
  constructor() { this.sets = {}; this.epok = null; }
  async oku({ set, url }) {
    const r = await fetch(url), d = await r.json().catch(() => ({}));
    if (!r.ok || !d.cols) throw new Error(d.hata || ('HTTP ' + r.status));
    this.sets[set] = d; return { n: d.n, t: d.t, kaynak: d.kaynak || 'JPL SBDB' };
  }
  async epokOku({ url }) { const r = await fetch(url), j = r.ok ? await r.json() : null; if (!j || !j.o) throw new Error('epok'); this.epok = j; return {}; }
  // kümeler tek listede (önce NEO), taşınmış öğeler uygulanmış → { C, n, sz: nokta boyu, grp: taban grup, buyuk: çapı ≥ 400 km olanların sırası }
  birlestir() {
    const order = ORDER.filter((k) => this.sets[k]), C = {};
    for (const k of KEYS) C[k] = [].concat(...order.map((s) => { const c = this.sets[s].cols; return c[k] || new Array(c.a.length).fill(null); }));          // concat: push(...) yığına açıp ~5 kat yavaştı
    applyEpok(C, this.epok, KEYS);
    const n = C.a.length, sz = new Float32Array(n), grp = new Uint8Array(n), buyuk = [];
    for (let i = 0; i < n; i++) { const D = capKm(C, i); sz[i] = D >= 300 ? 2.2 : D >= 100 ? 1.6 : D >= 10 ? 1.15 : 1.0; if (D >= 400) buyuk.push(i); grp[i] = grupTaban(C, i); }
    return { C, n, sz, grp, buyuk };
  }
}
// Sütunların aktarımı: hepsi sayı olan sütun Float64Array (kopyalanmaz), metin sütunu tek metin (alıcıda ilk okunuşta bölünür), ötekiler düz dizi
export function sutunYaz(C, transfer = []) {
  const o = {};
  for (const k in C) {
    const a = C[k]; let num = a.length > 0, str = a.length > 0;
    for (let i = 0; i < a.length && (num || str); i++) { const t = typeof a[i]; if (t !== 'number') num = false; if (t !== 'string' || a[i].includes('\n')) str = false; }
    if (num) { o[k] = Float64Array.from(a); transfer.push(o[k].buffer); } else o[k] = str ? a.join('\n') : a;
  }
  return o;
}
export function sutunOku(o) {
  const C = {};
  for (const k in o) if (typeof o[k] === 'string') { let a = null; Object.defineProperty(C, k, { enumerable: true, get: () => a || (a = o[k].split('\n')) }); } else C[k] = o[k];
  return C;
}
// tools/neo_epok.mjs çıktısını birleştir: Dünya'ya çarpmış cisimleri çıkar; eski dönemlilerin öğelerini N-cisim ile taşınmış olanlarla değiştir.
// Değişim yalnız JPL çözümü dosya üretildiğindekiyle aynıysa (aynı dönem ve a) yapılır; JPL yeni gözlemle güncellediyse onun öğeleri kalır.
// C.ep0: değiştirilen cisimlerde JPL'in özgün dönemi (kartta gösterilir), diğerlerinde null.
export function applyEpok(C, ep, keys = Object.keys(C)) {
  // döngüler doğrudan dizilerde (dilim/yapı bozma ve sütun başına süzme yok): 38 bin NEO'da masaüstünde ~35 → birkaç ms (telefonda ×4)
  const n = C.a.length, ep0 = new Array(n).fill(null); C.ep0 = ep0;
  if (!ep || !ep.o) return { degisen: 0, cikan: 0 };
  const gone = new Set((ep.carpan || []).map((c) => c.des)), { des, a, e, om, w, ma } = C, EP = C.ep, I = C.i, O = ep.o, ek = ep.epok;
  let degisen = 0;
  for (let k = 0; k < n; k++) {
    const o = O[des[k]];
    if (!o || Math.abs(o[0] - EP[k]) > 1e-4 || Math.abs(o[1] - a[k]) > 1e-9 * a[k] || !(ek > EP[k])) continue;
    ep0[k] = EP[k]; EP[k] = ek; a[k] = o[2]; e[k] = o[3]; I[k] = o[4]; om[k] = o[5]; w[k] = o[6]; ma[k] = o[7]; degisen++;
  }
  if (!gone.size) return { degisen, cikan: 0 };
  const keep = []; for (let k = 0; k < n; k++) if (!gone.has(des[k])) keep.push(k);
  const cikan = n - keep.length;
  if (cikan) for (const key of [...keys, 'ep0']) { const src = C[key], dst = new Array(keep.length); for (let j = 0; j < keep.length; j++) dst[j] = src[keep[j]]; C[key] = dst; }
  return { degisen, cikan };
}
