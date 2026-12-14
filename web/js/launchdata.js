// Fırlatma kataloğu (saf; tarayıcı, bulut vekili api/launches.js ve Node testleri): yaklaşan ve son fırlatmaları tek, küçük biçime çevirir.
// Yerel sunucudaki karşılığı firlatma.py compact_ll2 / compact_rll (aynı çıktı: test/test_api.js).
// Kaynaklar (ikisi de ücretsiz, anahtarsız):
//   • The Space Devs — Launch Library 2 (ll.thespacedevs.com): tüm veritabanı ücretsiz; anahtarsız IP başına saatte 15 istek. CORS açık,
//     bu yüzden vekil yoksa ya da sınıra takıldıysa tarayıcı doğrudan sorabilir. Yaklaşan ve geçmiş fırlatmalar, COSPAR kodu (uydu kataloğu bağı).
//   • RocketLaunch.Live ücretsiz akışı (fdo.rocketlaunch.live): yalnız sonraki 5 fırlatma, CORS yok (yalnız vekilden). LL2 alınamazsa yedek.
//     Koşulu: verinin yanında "Data by RocketLaunch.Live" yazılır.

export const LL2_BASE = 'https://ll.thespacedevs.com/2.3.0/';
// ayrıntılı kip: görev açıklaması, müşteri, roket ve itici istatistikleri, iniş, canlı yayın (istek sayısı aynı; yanıt büyük, vekil küçültür)
export const LL2_UPCOMING = LL2_BASE + 'launches/upcoming/?limit=30&mode=detailed&hide_recent_previous=true';
export const LL2_PREVIOUS = LL2_BASE + 'launches/previous/?limit=20&mode=detailed';
export const RLL_NEXT = 'https://fdo.rocketlaunch.live/json/launches/next/5';
// yenileme aralığı: LL2'nin saatte 15 isteği içinde (her yenileme 2 istek) ve yaklaşan fırlatmaların durumu (erteleme, bekleme) için yeterince sık
export const LAUNCH_PERIOD_S = 1800;
export const CREDITS = {
  ll2: { t: 'The Space Devs — Launch Library 2 (ücretsiz, anahtarsız)', u: 'https://thespacedevs.com/llapi' },
  rll: { t: 'Data by RocketLaunch.Live', u: 'https://www.rocketlaunch.live' },
};

// LL2 fırlatma durumu (status.id) -> kod
const STATUS = { 1: 'go', 2: 'tbd', 3: 'basarili', 4: 'basarisiz', 5: 'bekleme', 6: 'ucusta', 7: 'kismi', 8: 'tbc' };
export const DONE = new Set(['basarili', 'basarisiz', 'kismi']);
// T-0 kesinliği, kabadan inceye sıralı ölçek (sayı küçüldükçe kesin): LL2 net_precision.id ->
//   0 saniye, 1 dakika, 2 saat, 3 sabah / 4 öğleden sonra / 5 gün, 6 hafta, 7 ay, 8–11 çeyrek, 12–13 yarıyıl, 14+ yıl
// (kısaltmaya güvenilmez: "M" ay demektir, dakika "MIN")
export const PREC = ['sn', 'dk', 'sa', 'gun', 'hafta', 'ay', 'ceyrek', 'yariyil', 'yil'];
function precLL2(np) {
  const id = num(np?.id);
  if (!Number.isInteger(id) || id < 0) return null;
  return id <= 0 ? 'sn' : id === 1 ? 'dk' : id === 2 ? 'sa' : id <= 5 ? 'gun' : id === 6 ? 'hafta' : id === 7 ? 'ay' : id <= 11 ? 'ceyrek' : id <= 13 ? 'yariyil' : 'yil';
}
export const precRank = (p) => { const i = PREC.indexOf(p); return i < 0 ? PREC.indexOf('gun') : i; };

const str = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null);
function num(x) {
  if (typeof x !== 'number' && !str(x)) return null;
  const v = Math.round(Number(x) * 1e5);
  return Number.isFinite(v) ? v / 1e5 : null;
}

function coordinate(value, limit) {
  const n = num(value);
  return n !== null && Math.abs(n) <= limit ? n : null;
}

// Saat dilimi belirtilmeyen katalog tarihleri yerel saate göre kaymamalı.
// Date.parse, 30 Şubat gibi geçersiz bir günü sessizce mart ayına taşır.
function ms(value) {
  const s = str(value);
  if (!s || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.test(s)) return null;
  const day = s.slice(0, 10), date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || +s.slice(11, 13) > 23) return null;
  const time = Date.parse(/Z|[+-]/.test(s.slice(11)) ? s : s + 'Z');
  return Number.isFinite(time) ? time : null;
}
const timeWindow = (a, b) => a !== null && b !== null && a <= b ? [a, b] : null;

// boş alanları at (null, boş dizi, boş nesne): çıktı küçük kalsın; firlatma.py prune ile aynı kural
export function prune(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) continue;
    out[k] = v;
  }
  return out;
}
const int = (x) => { const v = num(x); return v === null ? null : Math.round(v); };
// kırpma kod noktası sayısıyla (emoji vb. firlatma.py ile aynı kesilsin)
const cut = (x, n) => { const v = str(x); if (!v) return v; const a = Array.from(v); return a.length > n ? a.slice(0, n - 1).join('').trimEnd() + '…' : v; };
const https = (url) => str(url)?.startsWith('https://') ? url.trim() : null;
function links(items, label) {
  if (!Array.isArray(items)) return [];
  const official = (v) => v.type?.id === 1;
  return items.filter((v) => https(v?.url))
    .sort((a, b) => official(b) - official(a) || (num(b.priority) ?? 0) - (num(a.priority) ?? 0))
    .slice(0, 2).map((v) => prune({ u: https(v.url), ...label(v), resmi: official(v) || null }));
}

function payloads(rk) {
  return [
    ...(Array.isArray(rk.payloads) ? rk.payloads : []).slice(0, 8).map((pf) => {
      const p = (pf && pf.payload) || {}, op = p.operator || {}, mf = p.manufacturer || {}, n = int(pf && pf.amount);
      return prune({ ad: str(p.name), tur: str(p.type && p.type.name), op: str(op.abbrev) || str(op.name), uretici: str(mf.abbrev) || str(mf.name), hedef: str(pf && pf.destination),
        adet: n > 1 ? n : null, kg: num(p.mass), aciklama: cut(p.description, 400), url: https(p.info_link), wiki: https(p.wiki_link) });
    }),
    ...[].concat(rk.spacecraft_stage || []).slice(0, 2).map((st) => {
      const sc = (st && st.spacecraft) || {}, cf = sc.spacecraft_config || {};
      return prune({ ad: str(sc.name), tur: str(cf.name), hedef: str(st && st.destination), arac: true });
    }),
  ].filter((x) => x.ad);
}

// ayrıntılı kipteki zengin alanlar -> d (yoksa boş nesne)
export function detailLL2(r) {
  const mi = r.mission || {}, cfg = (r.rocket && r.rocket.configuration) || {}, lsp = r.launch_service_provider || {};
  const names = (arr, n) => (Array.isArray(arr) ? arr.map((a) => a && str(a.name)).filter(Boolean).slice(0, n) : []);
  const stages = (r.rocket?.launcher_stage || []).slice(0, 3).filter(Boolean).map((st) => {
    const L = st.landing || {}, loc = L.landing_location || {}, lt = L.type || {}, ln = st.launcher || {};
    return prune({ seri: str(ln.serial_number), ucus: int(st.launcher_flight_number), tekrar: st.reused === true ? true : st.reused === false ? false : null,
      inis: L.attempt === true ? prune({ basari: L.success === true ? true : L.success === false ? false : null, yer: str(loc.abbrev) || str(loc.name), yerAd: str(loc.name),
        tip: str(lt.abbrev), mesafe: int(L.downrange_distance) }) : null });
  }).filter((x) => Object.keys(x).length);
  const up = r.updates?.[0];
  return prune({
    aciklama: cut(mi.description, 700),
    gorevTur: str(mi.type),
    yuk: payloads(r.rocket || {}),
    site: links(r.info_urls, (v) => ({ k: cut(v.source, 40) || cut(v.title, 40) })),
    musteri: names(mi.agencies, 3),
    program: names(r.program, 2),
    tur: str(lsp.type && lsp.type.name),
    roket: prune({ toplam: int(cfg.total_launch_count), basarili: int(cfg.successful_launches), basarisiz: int(cfg.failed_launches),
      inis: int(cfg.successful_landings), inisDeneme: int(cfg.attempted_landings), ilk: str(cfg.maiden_flight), leo: int(cfg.leo_capacity), gto: int(cfg.gto_capacity),
      tekrar: cfg.reusable === true ? true : null }),
    itici: stages,
    yayin: links(r.vid_urls, (v) => ({ b: cut(v.title, 90) })),
    olasilik: int(r.probability),
    hava: cut(r.weather_concerns, 200),
    hata: cut(r.failreason, 300),
    sayac: prune({ yil: int(r.orbital_launch_attempt_count_year), rampaYil: int(r.pad_launch_attempt_count_year), rampa: int(r.pad_launch_attempt_count), ajansYil: int(r.agency_launch_attempt_count_year) }),
    son: up && str(up.comment) ? prune({ m: cut(up.comment, 160), t: ms(up.created_on) }) : null,
  });
}

// LL2 kaydı (mode=normal ya da detailed) -> küçük kayıt
export function fromLL2(r) {
  if (!r || !r.id) return null;
  const net = ms(r.net);
  if (net === null) return null;
  const mi = r.mission || {}, pad = r.pad || {}, loc = pad.location || {}, cfg = (r.rocket && r.rocket.configuration) || {}, lsp = r.launch_service_provider || {};
  const parts = String(r.name || '').split('|').map((x) => x.trim());
  const durum = STATUS[r.status && r.status.id] || 'tbd';
  const orbit = str(mi.orbit?.abbrev), padId = num(pad.id);
  return {
    id: String(r.id),
    gorev: str(mi.name) || parts[1] || str(r.name) || '?',
    roket: str(cfg.full_name) || str(cfg.name) || parts[0] || '?',
    saglayici: str(lsp.name),
    durum,
    net,
    kesinlik: precLL2(r.net_precision) || (DONE.has(durum) ? 'dk' : 'gun'),
    pencere: timeWindow(ms(r.window_start), ms(r.window_end)),
    rampa: str(pad.name),
    rampaId: Number.isInteger(padId) && padId > 0 ? padId : null,
    yer: str(loc.name),
    ulke: (pad.country && str(pad.country.alpha_2_code)) || null,
    enlem: coordinate(pad.latitude, 90),
    boylam: coordinate(pad.longitude, 180),
    yorunge: orbit && orbit !== 'N/A' ? orbit : null,
    cospar: str(r.launch_designator),
    canli: r.webcast_live === true,
    d: detailLL2(r),
  };
}

// RocketLaunch.Live ücretsiz akış kaydı -> küçük kayıt (durum ve kesinlik daha kaba: akış onay durumu vermez)
export function fromRLL(r) {
  if (!r || r.id === undefined || r.id === null) return null;
  const t0 = ms(r.t0), wo = ms(r.win_open), wc = ms(r.win_close), sd = Number(r.sort_date);
  const net = t0 ?? wo ?? (Number.isFinite(sd) && sd > 0 ? sd * 1000 : null);
  if (net === null) return null;
  const e = r.est_date || {};
  const kesinlik = t0 !== null || wo !== null ? 'dk' : e.day ? 'gun' : e.month ? 'ay' : e.quarter ? 'ceyrek' : 'yil';
  const pad = r.pad || {}, loc = pad.location || {}, mi = (r.missions && r.missions[0]) || {};
  const res = num(r.result);  // Eksik sonuç başarısızlık sayılmaz.
  const durum = res === 1 ? 'basarili' : res === 0 ? 'basarisiz' : res === 2 ? 'kismi' : 'tbd';
  const mission = str(r.name) && str(r.name) !== 'TBD' ? str(r.name) : str(mi.name);
  return {
    id: 'rll-' + r.id,
    gorev: mission || '?',
    roket: (r.vehicle && str(r.vehicle.name)) || '?',
    saglayici: (r.provider && str(r.provider.name)) || null,
    durum,
    net,
    kesinlik,
    pencere: timeWindow(wo, wc),
    rampa: str(pad.name),
    rampaId: null,
    yer: [str(loc.name), str(loc.statename) || str(loc.state), str(loc.country)].filter(Boolean).join(', ') || null,
    ulke: null,
    enlem: null,
    boylam: null,
    yorunge: null,
    cospar: str(r.cospar_id),
    canli: false,
  };
}

// kaynak yanıtlarından katalog: { kod, kaynak, t, yaklasan: [...] (artan), gecmis: [...] (azalan) }
export function buildCatalog(kod, upcoming, previous, t = Date.now()) {
  const conv = kod === 'rll' ? fromRLL : fromLL2;
  const up = (upcoming || []).map(conv).filter(Boolean).sort((a, b) => a.net - b.net);
  const prev = (previous || []).map(conv).filter(Boolean).sort((a, b) => b.net - a.net);
  return { kod, kaynak: CREDITS[kod].t, t, yaklasan: up, gecmis: prev };
}

// ana ekrandaki takvim: henüz kalkmamış ya da az önce (≤ 1 sa) kalkmış görünenler, zaman sırasıyla
export function nextLaunches(cat, now = Date.now(), n = 3) {
  if (!cat) return [];
  return cat.yaklasan.filter((l) => !DONE.has(l.durum) && (l.net >= now - 3600e3 || l.durum === 'ucusta')).slice(0, n);
}

// geri sayım metni için: T− / T+ ve kalan süre; kesinlik günden kabaysa geri sayım yok (yalnız tarih)
export function countdown(l, now = Date.now()) {
  if (l.durum === 'bekleme' || precRank(l.kesinlik) > precRank('sa')) return null;
  const d = l.net - now;
  return { isaret: d >= 0 ? '−' : '+', s: Math.floor(Math.abs(d) / 1000), yaklasik: l.kesinlik === 'sa' };
}

// COSPAR fırlatma kodu (ör. "2026-246") -> uydu kataloğunda o fırlatmanın nesneleri (OBJECT_ID "2026-246A", "2026-246B", …)
export function catalogObjects(cospar, omm) {
  if (!cospar || !omm) return [];
  const c = cospar.trim(), out = [];
  if (!/^\d{4}-\d{3}$/.test(c)) return [];
  for (const o of omm) {
    const id = o?.OBJECT_ID, norad = Number(o?.NORAD_CAT_ID);
    if (!Number.isInteger(norad) || norad <= 0 || typeof id !== 'string') continue;
    if (id.startsWith(c) && /^[A-Z]+$/.test(id.slice(c.length))) out.push({ id: norad, ad: o.OBJECT_NAME, parca: id });
  }
  return out.sort((a, b) => (a.parca.length - b.parca.length) || (a.parca < b.parca ? -1 : a.parca > b.parca ? 1 : 0));
}
