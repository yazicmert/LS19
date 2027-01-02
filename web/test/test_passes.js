// Geçiş tahmini doğrulaması: ISS, İstanbul, 29.09.2026'dan 3 gün — Skyfield (bağımsız SGP4 + WGS-84) sonuçlarıyla.
import fs from 'fs';
import * as S from '../lib/satellite.esm.js';
import * as P from '../js/passes.js';
const o = JSON.parse(fs.readFileSync(new URL('./fixtures/iss_omm.json', import.meta.url))), rec = S.json2satrec(o);
const obs = { lat: 41.0082, lon: 28.9784, h: 0.04 };
// Skyfield 1.x: find_events(altitude 0°) ile (doğuş, en yüksek, batış) UTC ve en yüksek açı
const REF = [['2026-09-29T08:57:28', '09:02:35', 23.81, '09:07:43'], ['2026-09-29T10:33:51', '10:39:16', 42.25, '10:44:42'],
  ['2026-09-29T17:03:43', '17:08:49', 23.12, '17:13:52'], ['2026-09-30T09:46:34', '09:52:03', 67.10, '09:57:33'],
  ['2026-09-30T17:55:09', '17:57:46', 2.61, '18:00:22'], ['2026-10-01T08:59:24', '09:04:53', 73.38, '09:10:23'], ['2026-10-01T17:06:58', '17:10:52', 7.29, '17:14:45']];
const ps = P.findPasses(rec, obs, Date.parse('2026-09-29T00:00:00Z'), 3, { minMaxEl: 0 });
let worst = 0, worstEl = 0, found = 0;
for (const [r, m, el, st] of REF) {
  const tr = Date.parse(r + 'Z'), p = ps.find((q) => Math.abs(q.rise.ms - tr) < 60000); if (!p) { console.log('  ✗ bulunamadı', r); continue; }
  found++;
  const d = r.slice(0, 11), dm = Math.abs(p.max.ms - Date.parse(d + m + 'Z')), ds = Math.abs(p.set.ms - Date.parse(d + st + 'Z')), dr = Math.abs(p.rise.ms - tr);
  worst = Math.max(worst, dr, dm, ds); worstEl = Math.max(worstEl, Math.abs(p.max.el - el));
}
console.log(`  ${found}/${REF.length} geçiş eşleşti · en büyük zaman farkı ${(worst / 1000).toFixed(1)} s · en yüksek açı farkı ${worstEl.toFixed(3)}°`);
const vis = ps.filter((p) => p.visible).map((p) => new Date(p.visFrom).toISOString().slice(0, 16));
console.log('  görünür geçişler (UTC):', vis.join(', '));
const ok = found === REF.length && worst < 2500 && worstEl < 0.05 && vis.includes('2026-09-29T17:03');
console.log(ok ? 'TAMAM' : 'HATA');

// Görünürlük kararı: iki yerde 6 günlük bütün geçişler Skyfield'in listesiyle birebir (fixtures/iss_gecis.json, tools/gecis_basvurusu.py): ne eksik
// ne fazla geçiş, her birinin türü (görünür / gölgede / gündüz) ve görünür aralığın iki ucu
const G = JSON.parse(fs.readFileSync(new URL('./fixtures/iss_gecis.json', import.meta.url)));
let okV = true;
for (const y of G.yerler) {
  const liste = P.findPasses(rec, y, G.bas, G.gun, { minMaxEl: 0 }), say = {}; let turHata = 0, enUc = 0, enZaman = 0;
  // başvuru periyodun başında ve sonunda yarım kalan geçişi almaz
  const tam = liste.filter((p) => p.rise.ms > G.bas + 1000 && p.set.ms < G.bas + G.gun * 864e5 - 1000);
  y.gecis.forEach((r, i) => {
    const p = tam[i]; if (!p) return;
    say[r.tur] = (say[r.tur] || 0) + 1;
    enZaman = Math.max(enZaman, Math.abs(p.rise.ms - r.r), Math.abs(p.set.ms - r.s), Math.abs(p.max.el - r.el) * 1000);
    if (p.kind !== r.tur || p.visible !== !!r.v) { turHata++; return; }
    if (r.v) enUc = Math.max(enUc, Math.abs(p.visFrom - r.v[0]), Math.abs(p.visTo - r.v[1]));
  });
  const iyi = tam.length === y.gecis.length && !turHata && enUc < 1500 && enZaman < 3000 && say['görünür'] >= 5;
  okV &&= iyi;
  console.log(`  ${y.ad}: ${tam.length}/${y.gecis.length} geçiş (${Object.entries(say).map(([k, n]) => `${n} ${k}`).join(', ')}); ${turHata} tür farkı, görünür aralığın ucunda en çok ${(enUc / 1000).toFixed(1)} sn, doğuş/batışta ${(enZaman / 1000).toFixed(1)} sn → ${iyi ? 'TAMAM' : 'HATA'}`);
}
// gölgeye giren geçiş: görünür aralık batıştan önce biter
const giren = G.yerler.flatMap((y) => y.gecis).filter((r) => r.v && r.s - r.v[1] > 20000).length;
okV &&= giren >= 1;
// yer izi ve kapsama dairesi: alt nokta Skyfield'in enlem/boylamında, daire uydunun ufkunda (kenardan uydu 0° yükseklikte görünür)
const D2 = Math.PI / 180, aciK = (a, b) => { const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return Math.atan2(Math.hypot(...c), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / D2; };
let enIz = 0, enAlt = 0, enDaire = 0;
for (const [ms, lat, lon, alt] of G.iz) {
  const st = P.stateAt(rec, ms), yon = P.ecfFromGeodetic(lat, lon, 0);          // jeodezik alt noktanın yer merkezinden yönü (3B küre de haritayı bu yöne çizer)
  const iz = P.groundTrack(rec, ms, 0, 1, 4).pts[0];
  enIz = Math.max(enIz, aciK(iz.p, yon)); enAlt = Math.max(enAlt, Math.abs(st.alt - alt));
  // kenar noktasının yönündeki (WGS-84 elipsoidi) gözlemci uyduyu tam ufkunda görür
  for (const q of P.footprint(st.ecf, 16)) enDaire = Math.max(enDaire, Math.abs(P.lookAngles({ lat: Math.atan(q[2] / Math.hypot(q[0], q[1]) / (1 - 1 / 298.257223563) ** 2) / D2, lon: Math.atan2(q[1], q[0]) / D2, h: 0 }, st.ecf).el));
}
const okI = enIz < 0.02 && enAlt < 0.5 && enDaire < 1e-6;
console.log(`  yer izi Skyfield'den en çok ${enIz.toFixed(4)}° (${G.iz.length} an), irtifa ${enAlt.toFixed(2)} km; kapsama dairesinin kenarında yükseklik hatası ${enDaire.toExponential(1)}° → ${okI ? 'TAMAM' : 'HATA'}`);

// zaman dilimli tarama (findPassesIter): aynı sonucu verir, tek uzun görev yerine çok sayıda kısa dilim yapar (Tracker.computePasses dilimler arasında tarayıcıya döner)
const t0 = performance.now(), it = P.findPassesIter(rec, obs, Date.parse('2026-09-29T00:00:00Z'), 3, { minMaxEl: 0 });
let slices = 0, r, maxSlice = 0, tl = performance.now();
while (!(r = it.next()).done) { slices++; const now = performance.now(); maxSlice = Math.max(maxSlice, now - tl); tl = now; }
const same = JSON.stringify(r.value) === JSON.stringify(ps), total = performance.now() - t0;
console.log(`  dilimli tarama: ${slices} dilim, en uzun dilim ${maxSlice.toFixed(1)} ms (toplam ${total.toFixed(0)} ms), sonuç tek seferlikle ${same ? 'aynı' : 'FARKLI'}`);
const ok2 = same && slices >= 30 && maxSlice < 40 && P.PASS_SLICE === 256;           // 3 gün / 30 s = 8640 adım → 33 dilim
// Öteki yörüngeler (öğeler uydurma, sınıfları gerçek): eliptik yörüngenin yer izi yerin içine girmez; yer sabit uydu tek 'sabit' kayıttır, eğik yer
// eşzamanlı uydu ise doğup batar; 20.000 km'deki uydu Güneş'te ve gece olsa da çıplak gözle görünür sayılmaz
const T0 = Date.parse('2026-09-29T00:00:00Z'), yap = (tur, e, i, w, M, W = 40) => S.json2satrec({ OBJECT_NAME: 'DENEME', OBJECT_ID: '2020-001A', NORAD_CAT_ID: 99001, EPOCH: '2026-09-29T00:00:00', MEAN_MOTION: tur,
  ECCENTRICITY: e, INCLINATION: i, RA_OF_ASC_NODE: W, ARG_OF_PERICENTER: w, MEAN_ANOMALY: M, BSTAR: 0, MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U', ELEMENT_SET_NO: 999, REV_AT_EPOCH: 1 });
const heo = yap(2.006, 0.74, 63.4, 270, 10); let enDerin = 1e9, enAdim = 0, enKose = 0;
for (const r of [heo, rec, yap(1.0027, 0.0002, 0.05, 0, 0), yap(2.0057, 0.01, 55, 30, 0), yap(1.0027, 0.07, 41, 270, 0)]) {
  const p = P.groundTrack(r, T0).pts, n = (v) => Math.hypot(...v);
  for (let k = 1; k < p.length; k++) { enDerin = Math.min(enDerin, n(p[k].p.map((x, j) => (x + p[k - 1].p[j]) / 2)) - P.R_E); enAdim = Math.max(enAdim, aciK(p[k].p, p[k - 1].p)); }
  if (p.length > P.IZ_EN_COK) enAdim = 99;
}
{ const q = P.turAnlari(heo, T0).map((ms) => P.propagate(heo, ms).p), d = q.slice(1).map((v, k) => v.map((x, j) => x - q[k][j])); for (let k = 1; k < d.length; k++) enKose = Math.max(enKose, aciK(d[k], d[k - 1])); }
const bol = P.izBol([{ ms: 1, p: 'a' }, { ms: 2, p: 'b' }, { ms: 3, p: 'c' }], 2.5, 'x'), okB = bol.gecmis.join('') === 'abx' && bol.gelecek.join('') === 'xc';
const okIz = enDerin > 9 && enAdim < 3 && enKose < 3 && okB;
console.log(`  yer izi (eliptik, yer sabit, seyrüsefer, eğik eşzamanlı): en alçak kiriş ortası +${enDerin.toFixed(1)} km, en uzun adım ${enAdim.toFixed(2)}°; eliptik yörünge çizgisinde en keskin köşe ${enKose.toFixed(2)}° → ${okIz ? 'TAMAM' : 'HATA'}`);
const dog = { lat: 0, lon: 100, h: 0 }, geo = P.findPasses(yap(1.0027, 0.0002, 0.05, 0, 0), obs, T0, 3), igso = [0, 90, 180, 270].map((W) => P.findPasses(yap(1.0027, 0.005, 55, 0, 0, W), obs, T0, 3));
const gps = [0, 90, 180].flatMap((W) => P.findPasses(yap(2.0057, 0.01, 55, 30, 0, W), dog, T0, 3));
const ok3 = geo.length === 1 && geo[0].kind === 'sabit' && igso.some((L) => L.length >= 2 && L.every((p) => p.rise && p.set.ms > p.rise.ms))
  && gps.length > 5 && gps.every((p) => !p.visible) && gps.some((p) => p.kind === 'uzak');
console.log(`  yer sabit: ${geo[0].kind}; eğik eşzamanlı: ${igso.map((L) => (L[0] && L[0].kind === 'sabit' ? 'sabit' : L.length + ' geçiş')).join(', ')}; seyrüsefer: ${gps.length} geçiş, ${gps.filter((p) => p.kind === 'uzak').length} uzak, ${gps.filter((p) => p.visible).length} görünür → ${ok3 ? 'TAMAM' : 'HATA'}`);
// tarama başlarken gökte olan uydu: gerçek doğuş, tepe ve süre (baştan başlayan taramayla aynı); bir günde doğuşu bulunamayan 'onceden'dir, süresi uydurulmaz
let okS = true;
{
  const r = yap(2.0057, 0.01, 55, 30, 0), tam = P.findPasses(r, dog, T0, 3).find((p) => p.rise.ms > T0 + 864e5), fark = [0.3, 0.6, 0.9].map((f) => {
    const q = P.findPasses(r, dog, tam.rise.ms + f * (tam.set.ms - tam.rise.ms), 1)[0]; return Math.max(Math.abs(q.rise.ms - tam.rise.ms), Math.abs(q.max.ms - tam.max.ms), Math.abs(q.duration - tam.duration) * 1000); });
  // yer sabitten biraz yavaş: günlerce gökte kalıp ufka iner
  const kayan = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].flatMap((W) => P.findPasses(yap(0.95, 0.0002, 0.05, 0, 0, W), dog, T0, 3)).filter((p) => p.onceden);
  okS = Math.max(...fark) < 1500 && kayan.length > 0 && kayan.every((p) => p.set.ms > T0 && p.rise.ms <= T0 - 864e5 + 120000) && !ps.concat(gps).some((p) => p.onceden);
  console.log(`  süren geçiş: doğuş, tepe ve sürede en çok ${(Math.max(...fark) / 1000).toFixed(1)} sn fark; ${kayan.length} uydu önceden beri gökte → ${okS ? 'TAMAM' : 'HATA'}`);
}
// Gözlemci kamerası geometrisi (observerFrame): ISS'in geçiş boyunca kameradan görülen yüksekliği = geçiş tablosunun lookAngles yüksekliği;
// eski yöntem (aynı jeodezik enlemle küre üstüne konan nokta, radyal dikey) 41° enlemde dereceler mertebesinde sapıyordu
let worstFrame = 0, worstOld = 0;
{
  const p = ps.find((q) => q.max.el > 60), fr = P.observerFrame(obs.lat, obs.lon, obs.h), D2R = Math.PI / 180;
  const f = obs.lat * D2R, l = obs.lon * D2R, R = P.R_E, oldEye = [R * Math.cos(f) * Math.cos(l), R * Math.cos(f) * Math.sin(l), R * Math.sin(f)], oldUp = oldEye.map((x) => x / R);
  const elFrom = (eye, up, s) => { const d = s.map((x, k) => x - eye[k]), n = Math.hypot(...d); return Math.asin((d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / n) / D2R; };
  for (let ms = p.rise.ms; ms <= p.set.ms; ms += 10000) {
    const st = P.stateAt(rec, ms, obs);
    worstFrame = Math.max(worstFrame, Math.abs(elFrom(fr.eye, fr.up, st.ecf) - st.el)); worstOld = Math.max(worstOld, Math.abs(elFrom(oldEye, oldUp, st.ecf) - st.el));
  }
  console.log(`  gözlemci kamerası: yükseklik farkı (geçiş tablosuna göre) ${worstFrame.toExponential(1)}° · eski küre yöntemi ${worstOld.toFixed(2)}°`);
}
const ok4 = worstFrame < 1e-9 && worstOld > 0.5;
// Çerçeve zinciri çapraz denetimi: TEME -> ICRF (earth.temeToIcrf) -> ITRF (earth.icrfToItrf, IAU 2006/2000A + ΔT tablosu) ile
// TEME -> PEF (GMST, passes.js) aynı yer noktasını vermeli; fark yalnız UT1−UTC (~0,09 s) ve kutup hareketi ihmallerinden gelir
const EO = await import('../js/earth.js'); EO.loadEarthOrientation(JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url))));
let worstChain = 0;
for (let k = 0; k < 24; k++) {
  const ms = Date.parse('2026-09-29T00:00:00Z') + k * 3 * 3600e3, pv = P.propagate(rec, ms), jdU = ms / 86400000 + 2440587.5, jdTT = jdU + EO.ttMinusUtc(jdU + 69 / 86400) / 86400;
  const Mt = EO.temeToIcrf(jdTT), gc = [0, 1, 2].map((i) => Mt[i][0] * pv.p[0] + Mt[i][1] * pv.p[1] + Mt[i][2] * pv.p[2]);
  const Mi = EO.icrfToItrf(jdTT), itrf = [0, 1, 2].map((i) => Mi[i][0] * gc[0] + Mi[i][1] * gc[1] + Mi[i][2] * gc[2]), pef = P.eciToEcf(pv.p, P.gmst(ms));
  worstChain = Math.max(worstChain, Math.hypot(itrf[0] - pef[0], itrf[1] - pef[1], itrf[2] - pef[2]) * 1000);
}
console.log(`  çerçeve zinciri: TEME→ICRF→ITRF ile TEME→PEF (GMST) arasında en büyük fark ${worstChain.toFixed(1)} m (UT1−UTC ≈ 0,09 s ihmali)`);
const okC = worstChain < 150;
const tem = P.observerFrame(10, 20, 0).east, okE = Math.abs(Math.hypot(...tem) - 1) < 1e-15;
// parlaklık: geçişin kendisi (doğuş, tepe, batış) değişmez; bilinmeyen boyutta 'belirsiz', sönükte 'uzak' olur, görünür denmez
const al = (kadir) => P.findPasses(rec, obs, Date.parse('2026-09-29T00:00:00Z'), 3, { minMaxEl: 0, kadir }), isp = al(-0.5), bel = al(null), son = al(12), an = (L) => L.map((p) => [p.rise.ms, p.max.ms, p.set.ms].join()).join('|');
const okP = [isp, bel, son].every((L) => an(L) === an(ps)) && isp.filter((p) => p.visible).length === vis.length && isp.every((p) => !p.visible || (p.kadir < 3 && p.kadir > -5))
  && bel.every((p) => !p.visible) && bel.filter((p) => p.kind === 'belirsiz' && p.visFrom < p.visTo).length === vis.length && son.every((p) => !p.visible) && son.some((p) => p.kind === 'uzak' && p.kadir > 6);
console.log(`  parlaklık: ISS görünür ${isp.filter((p) => p.visible).map((p) => p.kadir.toFixed(1)).join(', ')} kadir; boyutu bilinmeyen ${bel.filter((p) => p.kind === 'belirsiz').length} belirsiz → ${okP ? 'TAMAM' : 'HATA'}`);
console.log(ok && okS && okP && okV && okI && okIz && ok2 && ok3 && ok4 && okE && okC ? 'TAMAM' : 'HATA'); process.exit(ok && okS && okP && okV && okI && okIz && ok2 && ok3 && ok4 && okE && okC ? 0 : 1);
