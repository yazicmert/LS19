// Fırlatma kataloğu (saf; tarayıcı, bulut vekili, veri yayımlayıcısı ve Node testleri): yaklaşan ve son fırlatmaları tek, küçük biçime çevirir.
// Yerel sunucudaki karşılığı sunucu.py compact_ll2 / compact_rll (aynı çıktı: test/test_api.js).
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

// kataloğun kaynakları (atıf ve bağ): sunucu LL2'si bayatken karma takvim sunar (kod 'rll'; ilk 5 kayıt RocketLaunch.Live, sonrakiler ve geçmiş LL2;
// deploy/cloudflare/src/firlatma.js) ve `kaynak` ikisini de adıyla yazar. gecmis: yalnız geçmiş kayıtların kaynağı (RocketLaunch.Live geçmiş vermez)
export function kaynaklari(cat, gecmis = false) {
  const L = Object.values(CREDITS).filter((x) => String((cat && cat.kaynak) || '').includes(x.t)).sort((a, b) => cat.kaynak.indexOf(a.t) - cat.kaynak.indexOf(b.t));
  if (gecmis && L.length > 1 && cat.gecmis.length) return [CREDITS.ll2];
  return L.length ? L : [CREDITS[cat && cat.kod] || CREDITS.ll2];
}

// Katalogun bölümleri ayrı anlarda alınmış olabilir: t (katalog), ll2T (karma takvimin LL2 bölümü), gecmisT (önceki katalogdan kalan geçmiş listesi)
export const gecmisAl = (cat, eski) => Object.assign(cat, { gecmis: eski.gecmis, gecmisT: eski.gecmisT || eski.ll2T || eski.t });
export const kaynakT = (cat, src, gecmis = false) => (gecmis && cat.gecmisT) || (src === CREDITS.ll2 && cat.ll2T) || cat.t;
export const enEskiT = (cat) => Math.min(...[cat.t, cat.ll2T, cat.gecmisT].filter((x) => x > 0));

// LL2 fırlatma durumu (status.id) -> kod. 9 (Payload Deployed): yük bırakıldı, kaynak sonucu henüz "başarılı" diye kapatmadı
const STATUS = { 1: 'go', 2: 'tbd', 3: 'basarili', 4: 'basarisiz', 5: 'bekleme', 6: 'ucusta', 7: 'kismi', 8: 'tbc', 9: 'birakildi' };
export const DONE = new Set(['basarili', 'basarisiz', 'kismi', 'birakildi']);
// T-0 kesinliği, kabadan inceye sıralı ölçek (sayı küçüldükçe kesin): LL2 net_precision.id ->
//   0 saniye, 1 dakika, 2 saat, 3 sabah / 4 öğleden sonra / 5 gün, 6 hafta, 7 ay, 8–11 çeyrek, 12–13 yarıyıl, 14+ yıl
// (kısaltmaya güvenilmez: "M" ay demektir, dakika "MIN")
export const PREC = ['sn', 'dk', 'sa', 'gun', 'hafta', 'ay', 'ceyrek', 'yariyil', 'yil'];
function precLL2(np) {
  const id = np && Number.isFinite(+np.id) ? +np.id : null;
  if (id === null) return null;
  return id <= 0 ? 'sn' : id === 1 ? 'dk' : id === 2 ? 'sa' : id <= 5 ? 'gun' : id === 6 ? 'hafta' : id === 7 ? 'ay' : id <= 11 ? 'ceyrek' : id <= 13 ? 'yariyil' : 'yil';
}
export const precRank = (p) => { const i = PREC.indexOf(p); return i < 0 ? PREC.indexOf('gun') : i; };

const ms = (s) => { if (!s) return null; const v = Date.parse(s); return Number.isFinite(v) ? v : null; };
const str = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const num = (x) => { if (x === null || x === undefined || x === '') return null; const v = Number(x); return Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : null; };

// boş alanları at (null, boş dizi, boş nesne): çıktı küçük kalsın; sunucu.py prune ile aynı kural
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
// kırpma kod noktası sayısıyla (emoji vb. sunucu.py ile aynı kesilsin)
const cut = (x, n) => { const v = str(x); if (!v) return v; const a = Array.from(v); return a.length > n ? a.slice(0, n - 1).join('').trimEnd() + '…' : v; };
// ayrıntılı kipteki zengin alanlar -> d (yoksa boş nesne)
export function detailLL2(r) {
  const mi = r.mission || {}, cfg = (r.rocket && r.rocket.configuration) || {}, lsp = r.launch_service_provider || {};
  const names = (arr, n) => (Array.isArray(arr) ? arr.map((a) => a && str(a.name)).filter(Boolean).slice(0, n) : []);
  const stages = ((r.rocket && r.rocket.launcher_stage) || []).slice(0, 3).map((st) => {
    const L = st.landing || {}, loc = L.landing_location || {}, lt = L.type || {}, ln = st.launcher || {};
    return prune({ seri: str(ln.serial_number), ucus: int(st.launcher_flight_number), tekrar: st.reused === true ? true : st.reused === false ? false : null,
      inis: L.attempt === true ? prune({ basari: L.success === true ? true : L.success === false ? false : null, yer: str(loc.abbrev) || str(loc.name), yerAd: str(loc.name),
        tip: str(lt.abbrev), mesafe: int(L.downrange_distance) }) : null });
  }).filter((x) => Object.keys(x).length);
  const vids = (Array.isArray(r.vid_urls) ? r.vid_urls : []).filter((v) => v && str(v.url) && /^https:\/\//.test(v.url))
    .map((v, i) => ({ v, i, off: v.type && v.type.id === 1 ? 1 : 0, pr: num(v.priority) ?? 0 }))
    .sort((a, b) => b.off - a.off || b.pr - a.pr || a.i - b.i).slice(0, 2)
    .map(({ v, off }) => prune({ u: str(v.url), b: cut(v.title, 90), resmi: off === 1 ? true : null }));
  const up = Array.isArray(r.updates) && r.updates[0];
  // görev yükü: LL2 yük uçuşları (ad, tür, işletmeci, üretici, hedef, adet, kütle, açıklama, kendi sitesi, Vikipedi) ve araç (Dragon, Progress…)
  const rk = r.rocket || {}, https = (u) => { const v = str(u); return v && /^https:\/\//.test(v) ? v : null; };
  const yuk = [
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
  // görevin kendi sayfaları (LL2 info_urls; resmî sayfa önde)
  const site = (Array.isArray(r.info_urls) ? r.info_urls : []).filter((u) => u && https(u.url))
    .map((u, i) => ({ u, i, off: u.type && u.type.id === 1 ? 1 : 0, pr: num(u.priority) ?? 0 }))
    .sort((a, b) => b.off - a.off || b.pr - a.pr || a.i - b.i).slice(0, 2)
    .map(({ u, off }) => prune({ u: https(u.url), k: cut(u.source, 40) || cut(u.title, 40), resmi: off === 1 ? true : null }));
  return prune({
    aciklama: cut(mi.description, 700),
    gorevTur: str(mi.type),
    yuk,
    site,
    musteri: names(mi.agencies, 3),
    program: names(r.program, 2),
    tur: str(lsp.type && lsp.type.name),
    roket: prune({ toplam: int(cfg.total_launch_count), basarili: int(cfg.successful_launches), basarisiz: int(cfg.failed_launches),
      inis: int(cfg.successful_landings), inisDeneme: int(cfg.attempted_landings), ilk: str(cfg.maiden_flight), leo: int(cfg.leo_capacity), gto: int(cfg.gto_capacity),
      tekrar: cfg.reusable === true ? true : null }),
    itici: stages,
    yayin: vids,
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
  const orbit = mi.orbit && str(mi.orbit.abbrev);
  return {
    id: String(r.id),
    gorev: str(mi.name) || parts[1] || str(r.name) || '?',
    roket: str(cfg.full_name) || str(cfg.name) || parts[0] || '?',
    saglayici: str(lsp.name),
    durum,
    net,
    kesinlik: precLL2(r.net_precision) || (DONE.has(durum) ? 'dk' : 'gun'),
    pencere: ms(r.window_start) !== null && ms(r.window_end) !== null ? [ms(r.window_start), ms(r.window_end)] : null,
    rampa: str(pad.name),
    rampaId: Number.isFinite(+pad.id) && pad.id !== null ? +pad.id : null,
    yer: str(loc.name),
    ulke: (pad.country && str(pad.country.alpha_2_code)) || null,
    enlem: num(pad.latitude),
    boylam: num(pad.longitude),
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
  const res = r.result === null || r.result === undefined || r.result === '' ? NaN : Number(r.result);     // Number(null) = 0 olurdu (başarısız)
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
    pencere: wo !== null && wc !== null ? [wo, wc] : null,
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

// Kaynak yanıtlarından sunulacak katalog (Cloudflare yayımlayıcısı; sunucu.py launch_catalog_of aynı kural): → { cat, tam }
//   up/prev: LL2 yanıtları (alınamadıysa undefined) · son: elde tutulan son LL2 kataloğu · rll(): RocketLaunch.Live yanıtını getiren işlev
// Kısa süreli bir LL2 arızası 50 kayıtlık kataloğu 5 kayıtlık yedekle değiştirmesin: 2 saatten yeni LL2 kataloğu yedeğe yeğlenir.
// Yalnız geçmiş listesi alınamadıysa o bölüm son katalogdan gelir. tam: false → çağıran kısa süre sonra yeniden dener.
export const LL2_ESKI_MS = 2 * 3600e3;
export async function launchCatalogOf({ up, prev, son = null, rll, now = Date.now(), build = buildCatalog }) {
  const eski = son && son.kod === 'll2' && Array.isArray(son.yaklasan) && son.yaklasan.length ? son : null;
  if (up && Array.isArray(up.results)) {
    const tamGecmis = !!prev && Array.isArray(prev.results), cat = build('ll2', up.results, tamGecmis ? prev.results : [], now);
    if (!tamGecmis && eski) gecmisAl(cat, eski);
    if (cat.yaklasan.length) return { cat, tam: tamGecmis };
  }
  if (eski && now - eski.t < LL2_ESKI_MS) return { cat: eski, tam: false };
  try {
    const r = await rll(), cat = r && Array.isArray(r.result) && r.result.length ? build('rll', r.result, [], now) : null;
    if (cat && cat.yaklasan.length) return { cat, tam: false };
    throw new Error('boş yanıt');
  } catch (e) { throw new Error('LL2 ve RocketLaunch.Live yanıt vermedi (' + String((e && e.message) || e).slice(0, 80) + ')'); }
}

// tarihin söylediği dönemin sonu (ms). Kaba kesinlikte net, dönemin başıdır (LL2: 00:00:00Z): "25 Aralık" günün, "Aralık" ayın sonuna dek sürer
export function donemSonu(l) {
  const d = new Date(l.net), y = d.getUTCFullYear(), m = d.getUTCMonth(), g = Date.UTC(y, m, d.getUTCDate());
  switch (PREC.includes(l.kesinlik) ? l.kesinlik : 'gun') {
    case 'gun': return g + 86400e3;
    case 'hafta': return g + 7 * 86400e3;
    case 'ay': return Date.UTC(y, m + 1, 1);
    case 'ceyrek': return Date.UTC(y, 3 * Math.floor(m / 3) + 3, 1);
    case 'yariyil': return Date.UTC(y, m < 6 ? 6 : 12, 1);
    case 'yil': return Date.UTC(y + 1, 0, 1);
    default: return l.net + 3600e3;                                       // saat bellidir: T-0'dan sonra bir saat daha (T+)
  }
}
// henüz kalkmamış, uçuşu süren ya da az önce kalkmış mı (ana ekran ve Fırlatmalar › Yaklaşan aynı ölçüt)
export const bekliyor = (l, now = Date.now()) => !DONE.has(l.durum) && (l.durum === 'ucusta' || now <= donemSonu(l));
// ana ekrandaki takvim: bekleyenler, zaman sırasıyla
export function nextLaunches(cat, now = Date.now(), n = 3) { return cat ? cat.yaklasan.filter((l) => bekliyor(l, now)).slice(0, n) : []; }

// Tarayıcıdaki aday kataloglardan (vekil, doğrudan LL2, önbellek, eldeki) gösterilecek olan: birkaç saatlik LL2 yeğlenir (50 kayıt, ayrıntılı);
// yoksa en taze olan. Haftalar önceki bir LL2 kopyası taze yedek takvimin yerine geçmez.
export const LL2_TAZE_MS = 6 * 3600e3;
export function katalogSec(adaylar, now = Date.now()) {
  const L = adaylar.filter(Boolean).sort((a, b) => (b.t || 0) - (a.t || 0));
  return L.find((c) => c.kod === 'll2' && now - (c.t || 0) < LL2_TAZE_MS) || L[0] || null;
}

// geri sayım metni için: T− / T+ ve kalan süre; kesinlik günden kabaysa geri sayım yok (yalnız tarih)
export function countdown(l, now = Date.now()) {
  if (l.durum === 'bekleme' || precRank(l.kesinlik) > precRank('sa')) return null;          // bekletiliyor: geri sayım durdu
  const d = l.net - now;
  return { isaret: d >= 0 ? '−' : '+', s: Math.floor(Math.abs(d) / 1000), yaklasik: l.kesinlik === 'sa' };
}

// COSPAR fırlatma kodu (ör. "2026-246") -> uydu kataloğunda o fırlatmanın nesneleri (OBJECT_ID "2026-246A", "2026-246B", …)
export function catalogObjects(cospar, omm) {
  if (!cospar || !omm) return [];
  const c = cospar.trim(), n = c.length, out = [];
  for (let i = 0; i < omm.length; i++) {                                     // omm: dizi ya da OmmTablo (gpdata.js): yalnız bulunan kayıt kurulur
    const id = (omm.deger ? omm.deger(i, 'OBJECT_ID') : omm[i].OBJECT_ID) || '';
    if (id.length > n && id.startsWith(c) && /[A-Z]/.test(id[n])) { const o = omm.at(i); out.push({ id: +o.NORAD_CAT_ID, ad: o.OBJECT_NAME, parca: id }); }
  }
  return out.sort((a, b) => (a.parca.length - b.parca.length) || (a.parca < b.parca ? -1 : a.parca > b.parca ? 1 : 0));
}
