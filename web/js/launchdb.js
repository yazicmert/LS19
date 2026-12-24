// Fırlatma veritabanı (saf; tarayıcı ve Node: test/test_launchdb.js): 1957'den bugüne yörüngesel ve derin uzay fırlatmaları.
// Veri: data/launchdb.json (tools/firlatma_db.mjs; GCAT — J. C. McDowell, planet4589.org/space/gcat, CC-BY-4.0). Sütunlu: c.tag (COSPAR),
// c.t (UTC saniye), c.lv (roket dizini), c.v (sürüm), c.mis (görev/uçuş adı), c.pl (öteki ad: yük ya da görev), c.flt (uçuş/itici kimliği), c.site (yer dizini), c.pad, c.ag (kuruluş
// dizini), c.r ("S" başarılı / "F" başarısız), c.fr (McDowell başarı oranı, %), c.orb (yörünge sınıfı), c.kg (yük, kg), c.pe/c.ap (km), c.inc (°),
// c.tk (zaman kesinliği: 0 kesin, 1 saat belirsiz, 2 yalnız gün), c.am (ana yükün amacı, GCAT Category: COM, SCI, SS…), c.ny (yük sayısı), c.yn (aramada yük adları ve programlar). Yüklerin ayrıntısı payloads.js.
// Yalnız Fırlatmalar sekmesinin Geçmiş ya da İstatistik görünümü açılınca indirilir (~190 KB sıkıştırılmış).

import { groupOf } from './payloads.js';
import { fold } from './arama.js';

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
    zamanK: c.tk ? c.tk[i] : 0, amac: c.am ? c.am[i] : '', nYuk: c.ny ? c.ny[i] : null };
}
// GCAT'in fırlatma satırındaki yörünge, yörüngeye giriş anındaki (park) yörüngesidir; yörünge altı yolda negatif perije, kaçış yolunda negatif apoje
// yazar. Yalnız kapalı ve atmosferin üstünde (perije ≥ 80 km: GCAT'in yörünge sınırı) olan gösterilir, öbürlerinde null
export function ilkYorunge(r) {
  return r.perije != null && r.apoje != null && r.perije >= 80 && r.apoje >= r.perije ? { perije: r.perije, apoje: r.apoje, egim: r.egim } : null;
}
// GCAT yük kütlesine aracın kendisini de sayar mı (mekik yörünge aracı, Starship gemisi)
export const aracDahil = (roket) => /^(Space Shuttle|Starship|Energiya\/Buran)/.test(roket || '');
// uluslararası (COSPAR) fırlatma kodu mu; "2025-F05", "2025-U02" GCAT'in kendi kodlarıdır
export const cosparMi = (tag) => /^\d{4}(-\d{3}| [A-Z])/.test(tag || '');
// başarı: McDowell'in kuralı (S başarılı; oran verilmişse ≥ 75)
export const success = (db, i) => db.c.r[i] === 'S' && (db.c.fr[i] === null || db.c.fr[i] >= 75);
export const partial = (db, i) => db.c.fr[i] !== null && db.c.fr[i] < 100;

// arama metni: arama.js katlaması + tire, eğik çizgi ve boşluk bir ("kosmos 954" ↔ "Kosmos-954"); Çin roketlerinin üç yazımı da bulunur
// (GCAT "Chang Zheng 5", LL2 "Long March 5", kısaltma "CZ-5")
const katla = (s) => fold(s).replace(/[-‐–/_\s]+/g, ' ').trim();
const CZ = [/\bchang zheng (\w+)/, /\blong march (\w+)/, /\bcz (\w+)/];
function aramaMetni(s) {
  const f = katla(s); for (const re of CZ) { const m = re.exec(f); if (m) return `${f} · chang zheng ${m[1]} · long march ${m[1]} · cz ${m[1]}`; } return f;
}
// sorgu sözcüğü metinde geçiyor mu; sayı bütün sayı olarak aranır ("1", "195" içinde değil; "5", "5B"de var)
const sozcukler = (q) => katla(q).split(' ').filter(Boolean).map((w) => { if (!/^\d+$/.test(w)) return (h) => h.includes(w); const re = new RegExp(`(^|\\D)${w}(?!\\d)`); return (h) => re.test(h); });

// veritabanından yeni canlı kayıt (LL2) aynı süzgeçten geçer mi. Ülke, amaç ve GCAT'in roket/yer adı canlı kayıtta yoktur: seçiliyse gösterilmez;
// sonucu belli olmayan yalnız süzgeçsiz
const SONUC = { basarili: 'S', birakildi: 'S', basarisiz: 'F', kismi: 'F' };
export function canliUyar(l, { q = '', yil = null, ulke = null, sonuc = null, amac = null, roket = null, yer = null } = {}) {
  if (ulke || amac || roket || yer || (sonuc && SONUC[l.durum] !== sonuc) || (yil !== null && new Date(l.net).getUTCFullYear() !== yil)) return false;
  const h = [aramaMetni(l.roket), ...[l.gorev, l.yer, l.saglayici, l.cospar].map((x) => katla(x))].join(' · ');
  return sozcukler(q).every((w) => w(h));
}

// canlı kataloğun son fırlatmalarından veritabanında olmayanlar. COSPAR kodu olan kodla eşlenir (LL2 ve GCAT'in saati dakikalarca ayrılabiliyor);
// kodu olmayan (çok yeni, başarısız ya da yörünge altı) yalnız veritabanının son kaydından sonraysa
export function yeniler(db, gecmis) {
  if (!db || !size(db)) return gecmis || [];
  const T = tagIndex(db), son = db.c.t[size(db) - 1] * 1000;
  return (gecmis || []).filter((l) => (l.cospar ? !T.has(l.cospar) : l.net > son + 300e3));
}
// LL2 kaydının veritabanındaki kodu: LL2 numarayı fırlatma günü kendisi verir ve sonra değişebilir. 10 dakika içinde tek kayıt varsa GCAT'in kodu
// (Space-Track numarası), yoksa LL2'ninki
export function kesinKod(db, l) {
  if (!db || !size(db)) return l.cospar || '';
  const t = db.c.t, bul = []; for (let i = t.length - 1; i >= 0 && t[i] * 1000 > l.net - 86400e3; i--) if (Math.abs(t[i] * 1000 - l.net) < 600e3) bul.push(db.c.tag[i]);
  return bul.length === 1 && cosparMi(bul[0]) ? bul[0] : l.cospar || '';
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
  const n = size(db), c = db.c, lv = db.lv.map(aramaMetni), yer = db.site.map((s) => katla(s[0])), ag = db.ag.map((a) => katla(a[0])), ulke = new Map();
  const A = { hay: new Array(n), mis: new Array(n), pl: new Array(n), yn: new Array(n) };
  for (let i = 0; i < n; i++) {
    const u = countryOf(db, i); if (!ulke.has(u)) ulke.set(u, katla(countryName(u)));
    const mis = A.mis[i] = katla(c.mis[i]), p = katla(c.pl[i]), yn = A.yn[i] = c.yn ? katla(c.yn[i]) : '';
    A.pl[i] = `${lv[c.lv[i]]} · ${p}`;
    A.hay[i] = [katla(c.tag[i]), lv[c.lv[i]], katla(c.v[i]), mis, p, katla(c.flt[i]), yer[c.site[i]], ag[c.ag[i]], ulke.get(u), yn].join(' · ');
  }
  return (db._ara = A);
}

// arama ve süzme: q (roket, görev, COSPAR, yer, kuruluş, yük adı ve programı; boşlukla ayrılan her sözcük geçmeli), yil, ulke, sonuc ('S'|'F'),
// amac (payloads.js GROUPS: ins, gez, bil, yer, com, nav, ask, tek), roket ve yer (tam ad: İstatistik satırından; "Thor Agena D" araması
// "Long Tank Thor Agena D"yi de bulurdu) -> dizinler (yeniden eskiye)
export function filterIdx(db, { q = '', yil = null, ulke = null, sonuc = null, amac = null, roket = null, yer = null } = {}) {
  const words = sozcukler(q), out = [], A = words.length ? katlanmis(db) : null;
  for (let i = size(db) - 1; i >= 0; i--) {
    if (yil !== null && yearOf(db, i) !== yil) continue;
    if (ulke && countryOf(db, i) !== ulke) continue;
    if (roket && db.lv[db.c.lv[i]] !== roket) continue;
    if (yer && db.site[db.c.site[i]][0] !== yer) continue;
    if (sonuc === 'S' && !success(db, i)) continue;
    if (sonuc === 'F' && success(db, i)) continue;
    if (amac && (!db.c.am || groupOf(db.c.am[i]) !== amac)) continue;
    if (A && !words.every((w) => w(A.hay[i]))) continue;
    out.push(i);
  }
  // adı aranan ifadenin kendisi olan kayıt en önde ("apollo 11", "vostok 1": görev adı ya da Vikipedi adı), sonra ifadenin sözcük olarak geçtiği
  // görev, roket ve yük adları, sonra sözcük başında ("iss" -> ISS), en son içinde geçenler ("mission"); yalnız yük adında geçiyorsa kalabalık
  // paylaşımlı uçuş görevin kendisinden sonra; eşitlikte yeniden eskiye
  if (words.length) {
    const phrase = katla(q), e = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`(^|[^\\p{L}\\p{N}])${e}`, 'u'), tam = new RegExp(`(^|[^\\p{L}\\p{N}])${e}(?![\\p{L}\\p{N}])`, 'u');
    const at = (f) => (!f.includes(phrase) ? 0 : tam.test(f) ? 3 : re.test(f) ? 2 : 1), ayni = (f) => f === phrase || (f.includes(phrase) && f.split(' · ').includes(phrase));
    // tek sözcükte yük adı eşitliği öne almaz ("iss" adlı eski bir uydu); geniş bir ad ("kosmos") yeniden eskiye kalır
    const cok = words.length > 1, genel = !cok && out.length > 100;
    const score = (i) => {
      const az = !(db.c.ny && db.c.ny[i] > 12);
      if (A.hay[i].startsWith(phrase + ' · ')) return 21;                              // fırlatma kodunun kendisi ("2019-F02")
      if (!genel && A.mis[i] === phrase) return 20; if (cok && (ayni(A.pl[i]) || (az && ayni(A.yn[i])))) return 19;
      let k = at(A.mis[i]); if (k) return 3 * k + 2; k = at(A.pl[i]); if (k) return 3 * k + 1; return az ? 3 * at(A.yn[i]) : 0;
    };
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
