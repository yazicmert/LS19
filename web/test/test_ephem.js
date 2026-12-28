// Canlı efemeris (js/ephem.js LiveEphemeris: Güneş–Dünya–Ay N-cisim + Ay dönmesi, DE440'tan başlatılır) doğrudan DE440 ile karşılaştırılır.
// Sınırlar görev süresine göre: 6 güne kadar Ay konumu 0,1 m, 35 güne kadar 1 m; tümleme geriye doğru da aynı doğruluktadır.
import { SPKKernel, PCKKernel } from '../js/jplkernel.js';
import * as EO from '../js/earth.js';
import { LiveEphemeris, IS, IE, IM, qToMat, paEuler } from '../js/ephem.js';
import { check, enCok, bitir, okuJson, cekirdekler, uzunluk, fark } from './denetim.js';

EO.loadEarthOrientation(okuJson('../data/earth_orient.json'));
const K = cekirdekler(), spk = new SPKKernel(K.spk), pck = new PCKKernel(K.pck), R2AS = 180 / Math.PI * 3600;
const et0 = (2461314.5 - 2451545.0) * 86400 + 12 * 86400;                      // 2026-10-13
const L = new LiveEphemeris(spk, pck, et0);
const bagil = (a, b, et, k) => fark(L.body(a, et)[k], L.body(b, et)[k]), jpl = (a, b, et, k) => fark(spk.ssb(a, et)[k], spk.ssb(b, et)[k]);
const sar = (d) => ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
//            gün   Ay m  Ay mm/s  Güneş/Dünya km  yönelim ″
for (const [gun, ayM, ayV, uzakKm, aci] of [[0.25, 0.01, 1e-4, 0.001, 0.02], [1, 0.01, 1e-4, 0.001, 0.05], [2, 0.02, 2e-4, 0.001, 0.1], [4, 0.05, 3e-4, 0.002, 0.3], [6, 0.1, 5e-4, 0.002, 0.5],
  [10, 0.2, 1e-3, 0.005, 2], [20, 0.5, 2e-3, 0.01, 5], [35, 1, 3e-3, 0.02, 5], [-2, 0.02, 2e-4, 0.001, 0.1], [-10, 0.2, 1e-3, 0.005, 2]]) {
  const et = et0 + gun * 86400, M = qToMat(L.moonAttitude(et).q), [ref] = pck.angles(et);
  const dA = paEuler(M[0].map((_, j) => [M[0][j], M[1][j], M[2][j]])).map((x, i) => Math.abs(sar(x - ref[i])) * R2AS);
  enCok(`${gun} gün: Ay (yer merkezli) konumu`, uzunluk(fark(bagil(IM, IE, et, 0), jpl(301, 399, et, 0))) * 1e3, ayM, 'm');
  enCok(`${gun} gün: Ay hızı`, uzunluk(fark(bagil(IM, IE, et, 1), jpl(301, 399, et, 1))) * 1e6, ayV, 'mm/s');
  enCok(`${gun} gün: Güneş (yer merkezli) ve Dünya (SSB)`, Math.max(uzunluk(fark(bagil(IS, IE, et, 0), jpl(10, 399, et, 0))), uzunluk(fark(L.body(IE, et)[0], spk.ssb(399, et)[0]))), uzakKm, 'km');
  enCok(`${gun} gün: Ay yönelimi`, Math.max(...dA), aci, '″');
}
check(`tümleyici adımı makul (${L.steps})`, L.steps > 50 && L.steps < 3000);
bitir('test_ephem', 41);
