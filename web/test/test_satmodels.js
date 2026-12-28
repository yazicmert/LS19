// 3B uydu modeli kataloğu: eşleşmeler ve dosyalar
import { MODELS, modelFor, showDist, MOON_MODELS, SRC_TITLE, srcOf } from '../js/uydu3b/katalog.js';
import fs from 'fs';
import { satSrc } from './scenesrc.js';
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('HATA', m); } else console.log('tamam', m); };
for (const k of Object.keys(MODELS)) ok(fs.existsSync(new URL(`../models/sats/${k}.glb.gz`, import.meta.url)), `dosya ${k}.glb.gz`);
ok(modelFor(25544, 'ISS (ZARYA)').key === 'iss', 'ISS');
ok(modelFor(49260, 'LANDSAT 9').key === 'landsat9' && modelFor(39084, 'LANDSAT 8').key === 'landsat8', 'Landsat 9 kendi modeliyle (NASA Eyes), Landsat 8 kendi modeliyle');
// NASA Eyes on the Earth modelleri: aktif uydular kendi resmî modelleriyle
const EYES = { 54754: 'swot', 65053: 'nisar', 58928: 'pace', 40376: 'smap', 38358: 'nustar', 49954: 'ixpe', 63182: 'spherex', 57386: 'starling', 57389: 'starling',
  59881: 'prefire', 59965: 'prefire', 59588: 'acs3', 56174: 'tempo', 43013: 'noaa20', 54234: 'noaa21', 43476: 'gracefo', 43477: 'gracefo', 23802: 'polar', 26113: 'image' };
ok(Object.entries(EYES).every(([id, k]) => { const m = modelFor(+id, ''); return m && m.key === k && m.src === 'eyes'; }), `NASA Eyes modelleri NORAD numarasıyla eşleşir (${Object.keys(EYES).length} uydu)`);
ok(modelFor(99990, 'GRACE-FO 2').key === 'gracefo' && modelFor(43013).note == null && /TEMPO/.test(modelFor(56174).note), 'GRACE-FO ad kalıbı kendi modeline; NOAA-20 artık "aynı gövde" notu taşımaz; Intelsat 40e TEMPO notlu');
ok(Object.values(MODELS).every((m) => m.size > 0.1 && m.size < 600 && m.title && (!m.src || SRC_TITLE[m.src])) && srcOf(MODELS.iss) === 'NASA 3D Resources' && srcOf(MODELS.swot) === 'NASA Eyes on the Earth', 'her modelin boyutu, adı ve kaynağı var');
// yönelim: Eyes'ın 'align' tanımındaki Dünya ekseni rot ile sahnenin −Y'sine (başucunun tersi), uçuş ekseni +Z'ye döner
const rotV = (r, v) => { const [a, b, c] = r, R = (x, y, z) => [x, y, z];
  let [x, y, z] = v; [x, y, z] = R(x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c), z);           // Euler XYZ: v' = Rx·Ry·Rz·v
  [x, y, z] = R(x * Math.cos(b) + z * Math.sin(b), y, -x * Math.sin(b) + z * Math.cos(b)); [x, y, z] = R(x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)); return [x, y, z]; };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], n = (v) => v.map((q) => -q);
const ALIGN = { swot: [n(Y), n(Z)], nisar: [n(Y), Z], pace: [n(Y), n(X)], smap: [n(Y), X], starling: [n(Y), X], prefire: [n(Y), X], acs3: [n(Z), n(Y)], tempo: [Y, Z],
  landsat9: [Y, X], noaa20: [Y, n(Z)], noaa21: [Y, n(Z)], gracefo: [n(Y), Z], polar: [n(Y), Z], image: [Z, X],
  // NASA 3D Resources: eksenler modelin parçalarından (ISS: Harmony +Y, Rassvet +X; Aqua/Aura: gövde boyu uçuş yönünde, aletler ±X; GOES, TDRS, Jason: alet yüzü ve çanaklar +Y; CYGNSS: antenler +Z)
  iss: [X, Y], aura: [X, Y], aqua: [n(X), n(Y)], gpm: [n(Y), X], sentinel6: [n(Y), X], jason: [Y, X], goes: [Y, n(Z)], tdrs1: [Y, n(Z)], tdrs3: [Y, X], cygnss: [Z, Y] };
const near = (a, b) => a.every((q, i) => Math.abs(q - b[i]) < 1e-12);
ok(Object.entries(ALIGN).every(([k, [e, v]]) => near(rotV(MODELS[k].rot, e), [0, -1, 0]) && near(rotV(MODELS[k].rot, v), [0, 0, 1])), `model yönelimleri: Dünya'ya bakan eksen başucunun tersine, uçuş ekseni hız yönüne (${Object.keys(ALIGN).length} model)`);
const big = Object.keys(MODELS).filter((k) => fs.statSync(new URL(`../models/sats/${k}.glb.gz`, import.meta.url)).size > 2 * 1024 * 1024);
ok(big.length === 0, 'her model dosyası ≤ 2 MB (yalnız yaklaşınca indirilir)' + (big.length ? ': ' + big.join(',') : ''));
ok(modelFor(99999, 'GOES 19').key === 'goes', 'GOES ad kalıbı');
ok(modelFor(99998, 'TDRS 12').key === 'tdrs3' && modelFor(99997, 'TDRS 5').key === 'tdrs1', 'TDRS kuşakları');
ok(modelFor(12345, 'STARLINK-1007') === null, 'modelsiz uydu');
ok(Object.values(MOON_MODELS).every((k) => MODELS[k]), 'Ay uyduları');
ok(Math.abs(showDist('iss') - 16.35) < 0.01 && showDist('cygnss') === 1.5, 'görünme uzaklığı');
// TEME -> ICRF her yerde aynı (earth.temeToIcrf): model konumu, seçili uydu, kart, takip/kamera odağı ve uydu worker'ı. Eski NPBᵀ yaklaşımı (ekinoks denklemi yok)
// alçak yörüngede ~40 m fark yaratıyordu: yakından bakılan model (ör. SWOT, 37 m'den) kamera odağından kayıyordu
const src = (f) => (f === 'satlayer.js' ? satSrc() : fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8'));
ok(['satlayer.js', 'tracker.js', 'sats.js'].every((f) => !/E\.precession\(/.test(src(f)) && /temeToIcrf/.test(src(f))), 'TEME -> ICRF: satlayer, tracker ve sats worker yalnız earth.temeToIcrf kullanır');
// uydu worker'ı gerçekten çalıştırılır: konumu = temeToIcrf · SGP4 (dönüşüm uygulanmasa alçak yörüngede ~45 km kayar)
{
  const E = await import('../js/engine.js'), EO = await import('../js/earth.js'), PS = await import('../js/passes.js'), SG = await import(new URL(src('sats.js').match(/import \* as S from '([^']+)'/)[1], new URL('../js/', import.meta.url)).href);
  let son; globalThis.self = globalThis; globalThis.onmessage = null; globalThis.postMessage = (m) => { son = m; }; await import('../js/sats.js');
  const omm = [{ OBJECT_NAME: 'DENEME', OBJECT_ID: '1998-067A', NORAD_CAT_ID: 25544, EPOCH: '2026-11-26T00:00:00.000000', MEAN_MOTION: 15.5, ECCENTRICITY: 0.0004, INCLINATION: 51.63, RA_OF_ASC_NODE: 10, ARG_OF_PERICENTER: 20, MEAN_ANOMALY: 30, BSTAR: 1e-4, MEAN_MOTION_DOT: 0, MEAN_MOTION_DDOT: 0, REV_AT_EPOCH: 1, ELEMENT_SET_NO: 999, EPHEMERIS_TYPE: 0, CLASSIFICATION_TYPE: 'U' }];
  const ms = Date.parse('2026-11-26T06:00:00Z'), jdTT = ms / 86400000 + 2440587.5 + 69.2 / 86400;
  globalThis.onmessage({ data: { cmd: 'eo', eo: JSON.parse(fs.readFileSync(new URL('../data/earth_orient.json', import.meta.url), 'utf8')) } }); await globalThis.onmessage({ data: { cmd: 'oku', s: 1, txt: JSON.stringify(omm) } }); globalThis.onmessage({ data: { cmd: 'kur', no: 1, gp: son.no } }); globalThis.onmessage({ data: { cmd: 'prop', an: { utcMs: ms, jdTT, t: 0 }, id: 1 } });
  const teme = PS.propagate(SG.json2satrec(omm[0]), ms).p, q = E.mv(EO.temeToIcrf(jdTT), teme), p = [...son.pos], fark = (a) => Math.hypot(...a.map((x, i) => x - p[i]));
  ok(fark(q) < 0.01 && fark(teme) > 10, `uydu worker'ı: konum temeToIcrf · SGP4 (fark ${fark(q).toFixed(4)} km; dönüşümsüz ${fark(teme).toFixed(0)} km)`);
}
if (fail) process.exit(1);
console.log('TAMAM: test_satmodels');
