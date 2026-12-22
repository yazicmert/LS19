// CelesTrak GP ve Supplemental GP verisinin tazelik ve birleştirme kuralları (saf; tarayıcı ve Node: test/test_gpdata.js).
//   • Sunucu vekilinden (CelesTrak ya da özel depodaki kopyası) gelen veri 2 saatten eskiyse eldeki veri hemen gösterilir ve tarayıcı CelesTrak'ı arka
//     planda doğrudan dener (GP'de CORS açık; CelesTrak kuralı gereği tarayıcıda da 2 sa önbellek); tazesi gelirse onunla değiştirilir
//     (satlayer.js load).
//   • Yaş, kaynağın bildirdiği değer ile verideki en yeni çağdan çıkan alt sınırın büyüğüdür: kopyanın üst bilgisi alınamadığında ya da
//     yanlış olduğunda bayat veri taze sanılmasın.
//   • Operatör verisi (SupGP) yalnız aynı uydunun normal GP kaydından yeni çağlıysa kullanılır: bayat bir SupGP kopyası taze GP'yi bozmasın.

//   • Vekil listeyi sütunlu da verebilir (api/gp?group=…&fmt=col, { n, cols }: alan adları bir kez; ~%30 küçük); ommFromColumns açar.

export const MAX_COPY_AGE_S = 2 * 3600;
// En yeni çağ ile indirme anı arasındaki olağan gecikme payı. Etkin uydu listesinde en yeni çağ indirme anından birkaç saatten fazla
// geride kalmaz (Starlink kayıtları günde birkaç kez yenilenir); 1 günlük pay, taze veriyi yanlışlıkla bayat saymayı önler.
export const EPOCH_SLACK_S = 86400;

// OMM EPOCH (ör. "2026-09-28T10:44:54.252096", saat dilimi yazılmaz; UTC) -> ms
export function epochMs(o) {
  const s = o && o.EPOCH;
  if (!s) return NaN;
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : s + 'Z');
}

// Tek GP kaydı: yörüngesi hesaplanabilir mi (NORAD numarası, çağ, sonlu ve anlamlı öğeler). Uygunsa kayıt döner (adı yoksa "NORAD n"), değilse null:
// bozuk bir kayıt aramayı, seçimi ya da geçiş hesabını düşürmesin.
export function gpKayit(o) {
  if (!o || !(Number.isInteger(+o.NORAD_CAT_ID) && +o.NORAD_CAT_ID > 0) || !Number.isFinite(epochMs(o))) return null;
  const e = +o.ECCENTRICITY; if (!(+o.MEAN_MOTION > 0) || !(e >= 0 && e < 1)) return null;
  for (const k of ['INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY']) if (o[k] == null || !Number.isFinite(+o[k])) return null;
  return typeof o.OBJECT_NAME === 'string' && o.OBJECT_NAME.trim() ? o : { ...o, OBJECT_NAME: 'NORAD ' + o.NORAD_CAT_ID };
}
// liste → geçerli kayıtlar; dizi değilse ya da hiç geçerli kayıt yoksa hata (çağıran öteki kaynağa geçer)
export function gpListe(L) {
  const out = Array.isArray(L) ? L.map(gpKayit).filter(Boolean) : [];
  if (!out.length) throw new Error('boş yanıt');
  return out;
}

export function newestEpochMs(omm) {
  let m = -Infinity;
  for (const o of omm || []) { const e = epochMs(o); if (e > m) m = e; }
  return m;
}

// verinin yaşı (s): bildirilen yaş ile en yeni çağdan çıkan alt sınırın büyüğü
export function dataAgeS(reportedS, omm, now = Date.now()) {
  const rep = Number.isFinite(+reportedS) && +reportedS > 0 ? +reportedS : 0;
  const ne = newestEpochMs(omm);
  const fromEpoch = Number.isFinite(ne) ? Math.max(0, (now - ne) / 1000 - EPOCH_SLACK_S) : 0;
  return Math.max(rep, fromEpoch);
}

export const isStale = (ageS, max = MAX_COPY_AGE_S) => !(ageS <= max);

// SupGP'yi GP'ye kat: her NORAD için şimdiye en yakın (tercihen geçmişteki) çağlı SupGP kaydı, yalnız GP kaydından yeniyse onun yerine geçer.
//   supByFile: { iss: [...], starlink: [...], … } -> { merged, n: kullanılan, older: GP'den eski olduğu için kullanılmayan }
export function mergeSupGP(gp, supByFile, now = Date.now()) {
  const best = new Map();
  for (const [f, arr] of Object.entries(supByFile || {})) for (const o of arr || []) {
    const id = +o.NORAD_CAT_ID, ep = epochMs(o);
    if (!id || !Number.isFinite(ep)) continue;
    const score = ep <= now + 3600e3 ? now - ep : 1e15 + ep - now, cur = best.get(id);
    if (!cur || score < cur.score) best.set(id, { o, f, ep, score });
  }
  let n = 0, older = 0;
  const merged = (gp || []).map((o) => {
    const b = best.get(+o.NORAD_CAT_ID);
    if (!b) return o;
    const eg = epochMs(o);
    if (Number.isFinite(eg) && !(b.ep > eg)) { older++; return o; }
    n++;
    return { ...b.o, OBJECT_NAME: o.OBJECT_NAME, OBJECT_ID: o.OBJECT_ID || b.o.OBJECT_ID, _sup: { file: b.f, src: b.o.DATA_SOURCE || '', rms: b.o.RMS != null ? +b.o.RMS : null } };
  });
  return { merged, n, older };
}

// sütunlu liste ({ n, cols: { ALAN: [değerler] } }; api/_lib.js ommColumns, sunucu.py omm_columns) -> OMM nesneleri (null alan atlanır).
// Zaten dizi gelirse olduğu gibi döner; biçim tutmazsa hata (çağıran öteki kaynağa geçer).
export function ommFromColumns(d) {
  if (Array.isArray(d)) return d;
  const cols = d && d.cols, n = d && d.n;
  if (!cols || typeof cols !== 'object' || !Number.isInteger(n) || n < 0) throw new Error('beklenmeyen biçim');
  const keys = Object.keys(cols);
  if (!keys.every((k) => Array.isArray(cols[k]) && cols[k].length === n)) throw new Error('sütun uzunlukları tutmuyor');
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const o = {};
    for (const k of keys) { const v = cols[k][i]; if (v !== null) o[k] = v; }
    out[i] = o;
  }
  return out;
}

// iş parçacığına aktarım (impactui.js → decaywork.js): yalnız istenen alanlar, sütun başına bir dizi. Hepsi sayı olan sütun Float64Array'dir
// ve kopyalanmadan aktarılır (transfer); öteki sütunlar düz dizi. Değerler olduğu gibi korunur (null null kalır; alanı olmayan kayıtta undefined).
//   packOmm(omm, keys) -> { n, cols, transfer: [ArrayBuffer…] }   ·   unpackOmm({ n, cols }) -> yalnız bu alanları taşıyan OMM nesneleri
export function packOmm(omm, keys) {
  const n = omm.length, cols = {}, transfer = [];
  for (const k of keys) {
    let num = true; const a = new Array(n);
    for (let i = 0; i < n; i++) { const v = omm[i][k]; a[i] = v; if (num && typeof v !== 'number') num = false; }
    if (num) { const f = Float64Array.from(a); cols[k] = f; transfer.push(f.buffer); } else cols[k] = a;
  }
  return { n, cols, transfer };
}
export function unpackOmm(d) {
  const keys = Object.keys(d.cols), C = keys.map((k) => d.cols[k]), out = new Array(d.n);
  for (let i = 0; i < d.n; i++) {
    const o = {};
    for (let j = 0; j < keys.length; j++) { const v = C[j][i]; if (v !== undefined) o[keys[j]] = v; }
    out[i] = o;
  }
  return out;
}
