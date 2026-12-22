// LS19 veri vekilinin platformdan bağımsız parçaları: sabitler, girdi denetimi ve veri dönüştürme. Node'a özgü API (Buffer, node:zlib,
// process.env) KULLANMAZ: Vercel işlevleri (api/_lib.js bunları yeniden dışa aktarır), Cloudflare Pages Functions
// (deploy/cloudflare/src/) ve veri yayımlayıcısı (deploy/cloudflare/veri/yayimla.mjs) aynı kuralları ve aynı çıktıyı kullanır.
// Yerel karşılığı: web/sunucu.py (aynı uç noktalar, aynı biçim).

export const PERIODS = { gp: 7200, neo: 86400, mb: 86400, sentry: 86400, launch: 1800 };      // launch: web/js/launchdata.js LAUNCH_PERIOD_S
export const CHECK_S = 600;
export const SUP_FILES = new Set(['iss', 'starlink', 'oneweb', 'planet', 'gps', 'glonass', 'intelsat', 'ses', 'kuiper', 'ast', 'cpf']);
export const GP_GROUPS = new Set(['active', 'stations', 'starlink', 'gps-ops', 'glo-ops', 'galileo', 'beidou', 'geo', 'weather', 'science', 'oneweb', 'last-30-days']);
export const DATA_RAW_DEFAULT = 'https://raw.githubusercontent.com/yazicmert/LS19-data/data/';
// CelesTrak toplu grupları (ör. active) tanıtıcı ve iletişim adresli bir User-Agent ister; adres olmadan 403 verebiliyor
export const UA = { 'User-Agent': 'LS19/1.1 (Look Star 19 egitim simulasyonu; +https://github.com/yazicmert/LS19)' };
// JPL SSD API'leri (ssd-api / ssd.jpl.nasa.gov) istek yapanın kimliğini ve iletişim adresini ister, eşzamanlı istekleri reddedebilir
export const JPL_UA = { 'User-Agent': 'LS19/1.1 (Look Star 19 egitim simulasyonu; https://lookstar19.org; Muzaffer Mert <info@lookstar19.org>)' };
export const isJpl = (url) => /^https:\/\/[^/]*\.jpl\.nasa\.gov\//.test(url);

// ---------------------------------------------------------------- girdi denetimi (sunucu.py ile aynı kurallar)
export const NORAD_OK = (s) => /^\d{1,6}$/.test(s || '') && +s >= 1;
export const DES_OK = /^[A-Za-z0-9 ()/'\-]{1,40}$/;
// Ay uyduları katmanının istediği araçlar (web/js/satlayer.js MOON_SATS; sunucu.py HZ_TARGETS ile aynı): vekil keyfî Horizons sorgusu taşımaz
export const HZ_TARGETS = new Set(['-85', '-155', '-152', 'THEMIS-B', 'THEMIS-C', '-1176']);
export const HZ_DATE_OK = /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/, HZ_STEP_OK = /^\d{1,3}[mhd]$/;
// Horizons isteğinin anlamı da denetlenir (sunucu.py horizons_girdi ile aynı): geçersiz takvim günü, ters aralık, sıfır adım ve çok uzun tablo
// JPL'e hiç gitmez. Ay uyduları katmanı 8 günü 10 dakikayla ister (1153 satır); 90.000 satırlık bir tablo işlevin CPU sınırını aşıyordu.
export const HZ_SATIR = 5000;
const hzAn = (s) => {
  const m = HZ_DATE_OK.test(s || '') && /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d))?$/.exec(s); if (!m) return NaN;
  const [y, a, g, sa, dk] = [m[1], m[2], m[3], m[4] || 0, m[5] || 0].map(Number), t = Date.UTC(y, a - 1, g, sa, dk), d = new Date(t);
  return y >= 1900 && d.getUTCMonth() === a - 1 && d.getUTCDate() === g && sa < 24 && dk < 60 ? t : NaN;
};
// → null (geçerli) ya da kullanıcıya dönecek hata metni (400)
export function horizonsGirdi(cmd, start, stop, step) {
  if (!HZ_TARGETS.has(cmd)) return 'geçersiz hedef';
  const t0 = hzAn(start), t1 = hzAn(stop), adim = HZ_STEP_OK.test(step || '') ? parseInt(step, 10) * { m: 6e4, h: 36e5, d: 864e5 }[step.slice(-1)] : 0;
  if (!(t1 > t0) || !(adim > 0)) return 'geçersiz tarih/adım';
  return (t1 - t0) / adim + 1 > HZ_SATIR ? 'aralık çok uzun' : null;
}

// ---------------------------------------------------------------- kaynak yanıtlarının denetimi (önbelleğe girmeden önce)
// Kaynak bakımdayken 200 koduyla HTML ya da düz metin döndürebilir; denetlenmeden saklanırsa bir gün boyunca JSON diye sunulur.
const ayristir = (txt) => { try { return JSON.parse(txt); } catch (e) { return undefined; } };
export const gpGecerli = (txt) => { const a = ayristir(txt); return Array.isArray(a) && a.length > 0; };
export const sbdbGecerli = (txt) => { const o = ayristir(txt); return !!o && typeof o === 'object' && !Array.isArray(o); };      // "cisim yok" iletisi de JPL'in geçerli JSON yanıtıdır

export class KaynakHatasi extends Error {
  constructor(msg, status = 0) { super(msg); this.status = status; }
}
// kaynak bizi reddetti (sınır ya da engel): hemen yeniden sormak engeli uzatır
export const reddedildi = (e) => !!e && [403, 429].includes(e.status);
export class MesgulHatasi extends KaynakHatasi { constructor() { super('kaynak sırası dolu, birazdan yeniden deneyin', 503); this.mesgul = true; } }

// Aynı anda tek iş (JPL kuralı), SINIRLI bekleme: sırada en çok `enCok` iş durur, hiçbiri `beklemeMs`den uzun beklemez; dolunca MesgulHatasi.
// Bir işin hatası sırayı durdurmaz. İş `takildiMs` içinde bitmezse (istemcisi kopan Workers isteğinin sözü hiç çözülmeyebilir) sıra yeniden kurulur.
export function sinirliSira({ enCok = 8, beklemeMs = 25000, takildiMs = 90000 } = {}) {
  let son = Promise.resolve(), bekleyen = 0, basladi = 0;
  return (is) => {
    if (basladi && Date.now() - basladi > takildiMs) { son = Promise.resolve(); basladi = 0; }
    if (bekleyen >= enCok) return Promise.reject(new MesgulHatasi());
    bekleyen++;
    return new Promise((coz, red) => {
      let durum = 'bekliyor';
      const z = setTimeout(() => { if (durum === 'bekliyor') { durum = 'birakti'; bekleyen--; red(new MesgulHatasi()); } }, beklemeMs);
      son = son.then(async () => {
        if (durum !== 'bekliyor') return;
        durum = 'calisiyor'; bekleyen--; clearTimeout(z); const t = basladi = Date.now();
        try { coz(await is()); } catch (e) { red(e); } finally { if (basladi === t) basladi = 0; }
      });
    });
  };
}

// ---------------------------------------------------------------- kaynak adresleri (yalnız denetlenmiş girdilerle kurulur: açık vekil yok)
export const celestrakGroupUrl = (group) => `https://celestrak.org/NORAD/elements/gp.php?GROUP=${encodeURIComponent(group)}&FORMAT=json`;
export const celestrakCatnrUrl = (n) => `https://celestrak.org/NORAD/elements/gp.php?CATNR=${Number(n)}&FORMAT=json`;
export const celestrakSupUrl = (f) => `https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=${encodeURIComponent(f)}&FORMAT=json`;
export const sbdbOneUrl = (des) => 'https://ssd-api.jpl.nasa.gov/sbdb.api?' + new URLSearchParams({ sstr: des, 'phys-par': '1', 'ca-data': '1', 'ca-body': 'Earth', discovery: '1', 'vi-data': '1', 'full-prec': '1', cov: 'mat' });   // cov=mat: yörünge kovaryansı (uncert.js)
export const SENTRY_URL = 'https://ssd-api.jpl.nasa.gov/sentry.api';

// OMM listesi (CelesTrak JSON: her uydu için 17 alanlı nesne) -> sütunlu JSON { n, cols: { ALAN: [değerler] } }: alan adları bir kez yazılır.
// Etkin liste (~16.900 uydu) ham 7,1 -> 2,7 MB, gzip 1,07 -> 0,74 MB; tarayıcıda ayrıştırma da kısalır. İstemci: web/js/gpdata.js ommFromColumns.
// Bir nesnede olmayan alan null yazılır (açılırken atlanır). Yerel karşılığı: web/sunucu.py omm_columns (aynı çıktı).
export function ommColumns(arr) {
  const keys = [];
  for (const o of arr) for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
  const cols = {};
  for (const k of keys) cols[k] = arr.map((o) => (o[k] === undefined ? null : o[k]));
  return { n: arr.length, cols };
}

const num = (x, sig = 12) => { if (x === null || x === undefined || x === '') return null; const v = Number(x); return Number.isFinite(v) ? Number(v.toPrecision(sig)) : null; };
export const SB_FIELDS = 'pdes,name,class,pha,H,diameter,albedo,epoch,a,e,i,om,w,ma,moid,rot_per,spec_B,spec_T,condition_code,data_arc,GM';
export const SBQ = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api?';
// asteroit kümelerinin sbdb_query sorguları (JPL: sırayla, aynı anda tek istek)
export const sbdbSetQueries = (set) => {
  const q = (p) => SBQ + new URLSearchParams({ fields: SB_FIELDS, 'sb-kind': 'a', 'full-prec': '1', ...p });
  return set === 'neo' ? [q({ 'sb-group': 'neo' })]
    : [q({ 'sb-class': 'IMB,MBA,OMB,MCA', 'sb-cdata': JSON.stringify({ AND: ['H|LT|13.5'] }) }), q({ 'sb-class': 'TJN', 'sb-cdata': JSON.stringify({ AND: ['H|LT|13'] }) })];
};
export const ASTEROID_SETS = { neo: "Dünya'ya yakın asteroitler (tümü)", mb: 'Ana kuşak (H<13,5) + Jüpiter Truvalıları (H<13)' };
// sbdb_query yanıtlarını sütunlu, küçük JSON'a çevir (sunucu.py compact_sbdb ile aynı)
export function compactSbdb(parts) {
  const K = ['des', 'name', 'cls', 'pha', 'H', 'D', 'alb', 'ep', 'a', 'e', 'i', 'om', 'w', 'ma', 'moid', 'rot', 'spec', 'cc', 'arc', 'gm'], cols = {};
  for (const k of K) cols[k] = [];
  for (const j of parts) {
    const f = Object.fromEntries(j.fields.map((n, k) => [n, k]));
    for (const r of j.data || []) {
      const g = (n) => r[f[n]];
      if (g('a') == null || g('e') == null || Number(g('e')) >= 1) continue;
      cols.des.push(g('pdes')); cols.name.push(g('name') || ''); cols.cls.push(g('class')); cols.pha.push(g('pha') === 'Y' ? 1 : 0);
      cols.H.push(num(g('H'), 5)); cols.D.push(num(g('diameter'), 5)); cols.alb.push(num(g('albedo'), 3));
      cols.ep.push(num(g('epoch'), 10)); cols.a.push(num(g('a'))); cols.e.push(num(g('e'))); cols.i.push(num(g('i')));
      cols.om.push(num(g('om'))); cols.w.push(num(g('w'))); cols.ma.push(num(g('ma'))); cols.moid.push(num(g('moid'), 6));
      cols.rot.push(num(g('rot_per'), 6)); cols.spec.push(g('spec_B') || g('spec_T') || ''); cols.cc.push(g('condition_code') || '');
      cols.arc.push(num(g('data_arc'), 7)); cols.gm.push(num(g('GM'), 6));
    }
  }
  return cols;
}
// /api/asteroids gövdesi (t: verinin alındığı an)
export const asteroidBody = (set, cols, t = Date.now()) => ({ set, aciklama: ASTEROID_SETS[set], kaynak: 'JPL SBDB', t, n: cols.a.length, cols });
export function compactSentry(j) {
  return (j.data || []).map((s) => ({ des: s.des, ip: num(s.ip, 4), ps: num(s.ps_max, 3), ts: s.ts_max, range: s.range, n: s.n_imp,
    D: num(s.diameter, 3), vinf: num(s.v_inf, 4), last_obs: s.last_obs }));
}
export const sentryBody = (data, t = Date.now()) => ({ kaynak: 'JPL Sentry', t, n: data.length, data });

// /api/surum gövdesi: kaynak sürümleri (zaman kovası). Tarayıcı 10 dakikada bir sorar; kova değişince o katmanı yeniden yükler.
export function versionsBody(now = Date.now(), mod = 'bulut') {
  const kaynaklar = {};
  for (const [k, p] of Object.entries(PERIODS)) kaynaklar[k] = { surum: Math.floor(now / (p * 1000)), aralik_s: p, yas_s: Math.floor((now % (p * 1000)) / 1000) };
  return { mod, simdi: now, denetim_s: CHECK_S, kaynaklar };
}

// ---------------------------------------------------------------- JPL Horizons (Ay merkezli ICRF durum vektörleri)
const MON = { JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06', JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12' };
export const horizonsUrl = (cmd, start, stop, step) => 'https://ssd.jpl.nasa.gov/api/horizons.api?' + new URLSearchParams({ format: 'json', COMMAND: `'${cmd}'`, OBJ_DATA: "'NO'",
  MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'VECTORS'", CENTER: "'500@301'", REF_PLANE: "'FRAME'", REF_SYSTEM: "'ICRF'", VEC_TABLE: "'2'", OUT_UNITS: "'KM-S'", CSV_FORMAT: "'YES'",
  START_TIME: `'${start}'`, STOP_TIME: `'${stop}'`, STEP_SIZE: `'${step}'` });
// Horizons metin sonucunu çözer: { out } (satırlar), { retry: { start | stop } } (kapsam dışı: aralığı daralt) ya da { err }
export function horizonsParse(cmd, res) {
  if (res.includes('$$SOE')) {
    const name = /Target body name:\s*(.+?)\s{2,}/.exec(res);
    const rows = res.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map((l) => { const c = l.split(',').map((x) => x.trim()); return [Number(c[0]), ...c.slice(2, 8).map(Number)]; });
    return { out: { cmd, ad: name ? name[1] : cmd, satirlar: rows } };
  }
  const m = /(after|prior to) A\.D\. (\d{4})-([A-Z]{3})-(\d{2}) (\d{2}:\d{2})/.exec(res);
  if (m) { const iso = `${m[2]}-${MON[m[3]]}-${m[4]} ${m[5]}`; return { retry: m[1] === 'after' ? { stop: iso } : { start: iso } }; }
  return { err: res.trim().slice(-300) || 'Horizons yanıtı boş' };
}
// en çok 3 deneme: kapsam dışı yanıtta aralık daraltılır. getJson(url) → Horizons JSON. İki ayrı sonuç:
//   · { cmd, hata: 'kapsam dışı' }: JPL'de bu tarihlerde veri yok (kalıcı, önbelleğe girer) · geçici arıza (meşgul, error, boş yanıt): hata FIRLATILIR;
//     çağıran 502 döner ya da eski kopyayı verir (eskiden 12 saat "veri yok" diye önbellekte kalıyordu)
const dk = (s) => (s + ' 00:00').slice(0, 16);                                     // "2026-10-10" ve "2026-10-10 05:01" aynı biçimde karşılaştırılsın
export async function horizonsQuery(cmd, start, stop, step, getJson) {
  for (let tries = 0; tries < 3; tries++) {
    const j = await getJson(horizonsUrl(cmd, start, stop, step)), r = horizonsParse(cmd, (j && j.result) || '');
    if (r.out) return r.out;
    if (!r.retry) throw new Error('Horizons: ' + String((j && j.error) || r.err).trim().slice(-160));
    if (r.retry.stop) stop = r.retry.stop; else start = r.retry.start;
    if (dk(start) >= dk(stop)) break;                                                     // istenen aralığın tamamı kapsam dışında
  }
  return { cmd, hata: 'kapsam dışı' };
}
