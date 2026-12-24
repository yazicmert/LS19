// Fırlatma veritabanı (saf; tarayıcı ve Node: test/test_launchdb.js): 1957'den bugüne yörüngesel ve derin uzay fırlatmaları.
// Veri: data/launchdb.json (tools/firlatma_db.mjs; GCAT — J. C. McDowell, planet4589.org/space/gcat, CC-BY-4.0). Sütunlu: c.tag (COSPAR),
// c.t (UTC saniye), c.lv (roket dizini), c.v (sürüm), c.mis (görev/uçuş adı), c.pl (öteki ad: yük ya da görev), c.flt (uçuş/itici kimliği), c.site (yer dizini), c.pad, c.ag (kuruluş
// dizini), c.r ("S" başarılı / "F" başarısız), c.fr (McDowell başarı oranı, %), c.orb (yörünge sınıfı), c.kg (yük, kg), c.pe/c.ap (km), c.inc (°),
// c.am (ana yükün amacı, GCAT Category: COM, SCI, SS…), c.ny (yük sayısı), c.yn (aramada yük adları ve programlar). Yüklerin ayrıntısı payloads.js.
// Yalnız Fırlatmalar sekmesinin Geçmiş ya da İstatistik görünümü açılınca indirilir (~190 KB sıkıştırılmış).

import { groupOf } from './payloads.js';
import { fold, hepsiVar } from './arama.js';

// GCAT ülke kodu -> ad (arayüz çevirir)
export const COUNTRY = {
  US: 'ABD', SU: 'SSCB', RU: 'Rusya', CN: 'Çin', F: 'Fransa', J: 'Japonya', IN: 'Hindistan', NZ: 'Yeni Zelanda', IR: 'İran', 'I-ESA': 'ESA',
  IL: 'İsrail', I: 'İtalya', KR: 'Güney Kore', KP: 'Kuzey Kore', 'I-ELDO': 'ELDO', CYM: 'Deniz fırlatma (Sea Launch)', UK: 'Birleşik Krallık',
  BR: 'Brezilya', D: 'Almanya', AU: 'Avustralya', GUF: 'Fransız Guyanası', KI: 'Kiribati', KE: 'Kenya', DZ: 'Cezayir',
};
// yörünge sınıfı (GCAT) -> açıklama
export const ORBIT = {
  LEO: 'Alçak yörünge', SSO: 'Güneş eşzamanlı', GTO: 'Yer eşzamanlı aktarma', GEO: 'Yer eşzamanlı', MEO: 'Orta yörünge', ISS: 'Uzay istasyonu',
  MOL: 'Molniya', EEO: 'Eliptik', HEO: 'Yüksek eliptik', LSS: 'Alçak, istasyon', STO: 'Alt GTO', MTO: 'MEO aktarma', DSO: 'Derin uzay',
};

let cache = null;
export function loadLaunchDb(url = 'data/launchdb.json') {
  if (!cache) cache = fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch((e) => { cache = null; throw e; });
  return cache;
}

export const size = (db) => (db ? db.c.t.length : 0);
export const yearOf = (db, i) => new Date(db.c.t[i] * 1000).getUTCFullYear();
// fırlatmanın ülkesi: işletmeci kuruluşun ülkesi (yoksa fırlatma yerinin)
export const countryOf = (db, i) => db.ag[db.c.ag[i]][1] || db.site[db.c.site[i]][1] || '';
export const countryName = (code) => COUNTRY[code] || code || '?';
export function row(db, i) {
  const c = db.c, s = db.site[c.site[i]], a = db.ag[c.ag[i]];
  return { i, tag: c.tag[i], t: c.t[i] * 1000, roket: db.lv[c.lv[i]], surum: c.v[i], gorev: c.mis[i], yuk: c.pl[i], ucus: c.flt[i], yer: s[0], yerUlke: s[1], enlem: s[2], boylam: s[3],
    rampa: c.pad[i], kurulus: a[0], ulke: countryOf(db, i), sonuc: c.r[i], oran: c.fr[i], yorunge: c.orb[i], kg: c.kg[i], perije: c.pe[i], apoje: c.ap[i], egim: c.inc[i],
    amac: c.am ? c.am[i] : '', nYuk: c.ny ? c.ny[i] : null };
}
// başarı: McDowell'in kuralı (S başarılı; oran verilmişse ≥ 75)
export const success = (db, i) => db.c.r[i] === 'S' && (db.c.fr[i] === null || db.c.fr[i] >= 75);
export const partial = (db, i) => db.c.fr[i] !== null && db.c.fr[i] < 100;

// veritabanından yeni canlı kayıt (LL2) aynı süzgeçten geçer mi. Ülke, amaç ve GCAT'in roket/yer adı canlı kayıtta yoktur: seçiliyse gösterilmez;
// sonucu belli olmayan yalnız süzgeçsiz
const SONUC = { basarili: 'S', birakildi: 'S', basarisiz: 'F', kismi: 'F' };
export function canliUyar(l, { q = '', yil = null, ulke = null, sonuc = null, amac = null, roket = null, yer = null } = {}) {
  if (ulke || amac || roket || yer || (sonuc && SONUC[l.durum] !== sonuc) || (yil !== null && new Date(l.net).getUTCFullYear() !== yil)) return false;
  return hepsiVar([l.roket, l.gorev, l.yer, l.saglayici, l.cospar].filter(Boolean).join(' '), q);
}

// canlı kataloğun son fırlatmalarından veritabanında olmayanlar. COSPAR kodu olan kodla eşlenir (LL2 ve GCAT'in saati dakikalarca ayrılabiliyor);
// kodu olmayan (çok yeni, başarısız ya da yörünge altı) yalnız veritabanının son kaydından sonraysa
export function yeniler(db, gecmis) {
  if (!db || !size(db)) return gecmis || [];
  const T = tagIndex(db), son = db.c.t[size(db) - 1] * 1000;
  return (gecmis || []).filter((l) => (l.cospar ? !T.has(l.cospar) : l.net > son + 300e3));
}
// Veritabanının son fırlatması ile canlı listenin (LL2: son 20 fırlatma) en eskisi arasında kayıt eksik mi → { from, to } (ms) ya da null.
// Aynı yılın COSPAR numaraları varsa kesin sayılır; yoksa 3 günü aşan aralık eksik sayılır (yılda 300'den çok fırlatma var)
export function veriBoslugu(db, gecmis) {
  const n = size(db), L = (gecmis || []).filter((l) => l.net > 0).sort((a, b) => a.net - b.net); if (!n || !L.length) return null;
  const from = db.c.t[n - 1] * 1000, to = L[0].net; if (!(to > from + 60e3)) return null;
  const no = (s) => { const m = /^(\d{4})-(\d{3})/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };
  let son = null; for (let i = n - 1; i >= 0 && !son; i--) son = no(db.c.tag[i]);
  const ilk = no((L.find((l) => l.cospar) || {}).cospar);
  return (son && ilk && son[0] === ilk[0] ? ilk[1] > son[1] + 1 : to - from > 3 * 86400e3) ? { from, to } : null;
}

// aramada bakılan metinler, bir kez katlanıp saklanır (ilk aramada; her tuşta 7.400 kaydı yeniden katlamak telefonda yazmayı takıyordu)
function katlanmis(db) {
  if (db._ara) return db._ara;
  const n = size(db), c = db.c, lv = db.lv.map(fold), yer = db.site.map((s) => fold(s[0])), ag = db.ag.map((a) => fold(a[0])), ulke = new Map();
  const A = { hay: new Array(n), mis: new Array(n), pl: new Array(n), yn: new Array(n) };
  for (let i = 0; i < n; i++) {
    const u = countryOf(db, i); if (!ulke.has(u)) ulke.set(u, fold(countryName(u)));
    const mis = A.mis[i] = fold(c.mis[i]), p = fold(c.pl[i]), yn = A.yn[i] = c.yn ? fold(c.yn[i]) : '';
    A.pl[i] = `${lv[c.lv[i]]} ${p}`;
    A.hay[i] = [fold(c.tag[i]), lv[c.lv[i]], fold(c.v[i]), mis, p, fold(c.flt[i]), yer[c.site[i]], ag[c.ag[i]], ulke.get(u), yn].join(' ');
  }
  return (db._ara = A);
}

// arama ve süzme: q (roket, görev, COSPAR, yer, kuruluş, yük adı ve programı; boşlukla ayrılan her sözcük geçmeli), yil, ulke, sonuc ('S'|'F'),
// amac (payloads.js GROUPS: ins, gez, bil, yer, com, nav, ask, tek), roket ve yer (tam ad: İstatistik satırından; "Thor Agena D" araması
// "Long Tank Thor Agena D"yi de bulurdu) -> dizinler (yeniden eskiye)
export function filterIdx(db, { q = '', yil = null, ulke = null, sonuc = null, amac = null, roket = null, yer = null } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean), out = [], A = words.length ? katlanmis(db) : null;
  for (let i = size(db) - 1; i >= 0; i--) {
    if (yil !== null && yearOf(db, i) !== yil) continue;
    if (ulke && countryOf(db, i) !== ulke) continue;
    if (roket && db.lv[db.c.lv[i]] !== roket) continue;
    if (yer && db.site[db.c.site[i]][0] !== yer) continue;
    if (sonuc === 'S' && !success(db, i)) continue;
    if (sonuc === 'F' && success(db, i)) continue;
    if (amac && (!db.c.am || groupOf(db.c.am[i]) !== amac)) continue;
    if (A && !words.every((w) => A.hay[i].includes(w))) continue;
    out.push(i);
  }
  // aramada ifadenin bütün olarak geçtiği kayıtlar öne ("apollo 11": önce Apollo 11, sonra yük adında "CM-111" geçenler); yalnız yük adında
  // geçiyorsa az yüklü fırlatma (görevin kendisi: "hubble" -> STS-31) kalabalık paylaşımlı uçuştan önce; eşitlikte yeniden eskiye
  if (words.length) {
    // sözcük başında geçen ("iss" -> ISS) içinde geçenden ("mission") önce
    const phrase = words.join(' '), re = new RegExp('(^|[^\\p{L}\\p{N}])' + phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u');
    const at = (f) => (!f.includes(phrase) ? 0 : re.test(f) ? 2 : 1);
    const score = (i) => { let k = at(A.mis[i]); if (k) return 4 + k; k = at(A.pl[i]); if (k) return 2 + k; return db.c.ny && db.c.ny[i] > 12 ? 0 : at(A.yn[i]); };
    const sc = new Map(out.map((i) => [i, score(i)]));
    out.sort((a, b) => sc.get(b) - sc.get(a) || b - a);
  }
  return out;
}
// yıllara göre: { yillar: [y0..y1], toplam: [], basarisiz: [] }
export function perYear(db) {
  if (!size(db)) return { yillar: [], toplam: [], basarisiz: [] };
  const y0 = yearOf(db, 0), y1 = yearOf(db, size(db) - 1), n = y1 - y0 + 1, toplam = new Array(n).fill(0), basarisiz = new Array(n).fill(0);
  for (let i = 0; i < size(db); i++) { const k = yearOf(db, i) - y0; toplam[k]++; if (!success(db, i)) basarisiz[k]++; }
  return { yillar: Array.from({ length: n }, (_, k) => y0 + k), toplam, basarisiz };
}
// bir yılın özeti: sayı, başarı, en çok fırlatan roketler/ülkeler/yerler (azalan; eşitlikte ada göre)
export function yearSummary(db, yil) {
  const lv = new Map(), ul = new Map(), yer = new Map(), orb = new Map(), am = new Map(); let n = 0, ok = 0;
  const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (let i = 0; i < size(db); i++) {
    if (yearOf(db, i) !== yil) continue;
    n++; if (success(db, i)) ok++;
    inc(lv, db.lv[db.c.lv[i]]); inc(ul, countryOf(db, i)); inc(yer, db.site[db.c.site[i]][0]); inc(orb, db.c.orb[i] || '?');
    if (db.c.am) { const g = groupOf(db.c.am[i]); if (g) inc(am, g); }
  }
  const top = (m, k = 6) => [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k);
  return { yil, n, basarili: ok, basarisiz: n - ok, oran: n ? ok / n : null, roket: top(lv), ulke: top(ul), yer: top(yer), yorunge: top(orb), amac: top(am, 8) };
}
// verinin alındığı gün (GCAT "Updated" satırı, "2026 Nov  6") -> o günün UTC başı (ms) ya da null
const AYLAR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function veriGunu(db) {
  const m = /^(\d{4})\s+([A-Z][a-z]{2})\s+(\d{1,2})$/.exec((db && db.meta && db.meta.veri) || ''), k = m ? AYLAR.indexOf(m[2]) : -1;
  return k < 0 ? null : Date.UTC(+m[1], k, +m[3]);
}
// COSPAR -> dizin (canlı LL2 kayıtlarını veritabanıyla eşlemek için)
export function tagIndex(db) {
  if (!db._tags) db._tags = new Map(db.c.tag.map((t, i) => [t, i]));
  return db._tags;
}
