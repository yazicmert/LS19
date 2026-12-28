// Gezegenlerin çizim verisi: yarıçap, IAU kutbu ve dönmesi, halka, yüzeyin görünüşü. Numaralar efemerisinki (0 Güneş, 1 Merkür … 10 Plüton; 3 ve 4, Dünya–Ay, burada yok).
import * as THREE from 'three';
import { YARICAP } from './olcu.js';

const D2R = Math.PI / 180;
// yarıçap (km; ortalama: olcu.js), renk, IAU kutup yönü (J2000'de RA, Dec derece; varsa yüzyıllık değişimleri: planetPole), bant belirginliği, halka (iç, dış km)
export const PLANETS = {
  0: { name: 'Güneş', R: 695700, pole: [286.13, 63.87] },              // çizimi gunes.js; R: IAU 2015 anma yarıçapı
  1: { name: 'Merkür', R: YARICAP.mercury[0], c: 0x9a9591, pole: [281.0103, 61.4155, -0.0328, -0.0049] }, 2: { name: 'Venüs', R: YARICAP.venus[0], c: 0xe8d8a8, pole: [272.76, 67.16] },
  5: { name: 'Mars', R: YARICAP.mars[0], c: 0xc1623f, pole: [317.68143, 52.8865, -0.1061, -0.0609] }, 6: { name: 'Jüpiter', R: YARICAP.jupiter[0], c: 0xd9b98a, pole: [268.056595, 64.495303, -0.006499, 0.002413], bands: 1.0 },
  7: { name: 'Satürn', R: YARICAP.saturn[0], c: 0xe3cf9b, pole: [40.589, 83.537, -0.036, -0.004], bands: 0.55, ring: [74500, 140220] },
  8: { name: 'Uranüs', R: YARICAP.uranus[0], c: 0x9fdbe3, pole: [257.311, -15.175], bands: 0.1 }, 9: { name: 'Neptün', R: YARICAP.neptune[0], c: 0x4a6fe0, pole: [299.36, 43.46], nut: [357.85, 52.316, 0.7, -0.51, -0.48], bands: 0.3 },
  10: { name: 'Plüton', R: YARICAP.pluto[0], c: 0xc8b49a, pole: [132.993, -6.163] } };
export const poleVec = ([ra, de]) => { const a = ra * D2R, d = de * D2R; return new THREE.Vector3(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); };

// W: IAU yön parametreleri (başlangıç meridyeni, derece ve derece/gün, J2000'den); bump: kabartma yüksekliği (km); limb: kenar kararması;
// term: terminatör yumuşaklığı; atm: [renk, güç, üs, kabuk kalınlığı (R oranı)]; gain: parlaklık
export const PLANET_VIS = {
  0: { W: [84.176, 14.1844] },                                         // Carrington dönmesi: 25,38 gün
  1: { tex: 'mercury.jpg', W: [329.5988, 6.1385108], bump: 7, detail: 1, limb: 0.0, term: 0.0, gain: 1.7 },
  2: { tex: 'venus.jpg', W: [160.20, -1.4813688], bump: 0, detail: 0, limb: 0.35, term: 0.45, gain: 1.45, atm: [[1.0, 0.82, 0.45], 0.8, 2.4, 0.02] },
  5: { tex: 'mars.jpg', W: [176.630, 350.89198226], bump: 16, detail: 1, limb: 0.0, term: 0.0, gain: 1.7, atm: [[0.95, 0.62, 0.42], 0.35, 3.2, 0.009] },
  6: { tex: 'jupiter.jpg', W: [284.95, 870.5360000], bump: 0, detail: 0, limb: 0.55, term: 0.05, gain: 1.5, atm: [[0.88, 0.78, 0.62], 0.25, 3.0, 0.006] },
  7: { tex: 'saturn.jpg', W: [38.90, 810.7939024], bump: 0, detail: 0, limb: 0.5, term: 0.05, gain: 1.55, atm: [[0.92, 0.83, 0.62], 0.22, 3.0, 0.006], ringTex: 'saturn_ring.png' },
  8: { tex: 'uranus.jpg', W: [203.81, -501.1600928], bump: 0, detail: 0, limb: 0.4, term: 0.05, gain: 1.45, atm: [[0.55, 0.88, 0.92], 0.55, 2.8, 0.008] },
  9: { tex: 'neptune.jpg', W: [249.978, 541.1397757], bump: 0, detail: 0, limb: 0.45, term: 0.05, gain: 1.5, atm: [[0.3, 0.5, 1.0], 0.6, 2.8, 0.008] },
  // Plüton: bütün küre haritası (tools/model/kup_esdik.py; New Horizons'ın yakın yüzü ayrıntılı, uzak yüzü düşük çözünürlüklü, hiç görüntülenmeyen güney düz gri). 0° boylamı
  // ortada: Sputnik Planitia 175° D'de, Charon'a bakan yüzün arkasında. Eski doku (textures/planets/pluto.jpg) yarı siyahtı ve 180° dönüktü
  10: { tex: 'gok/gezegen/pluto.webp', W: [302.695, 56.3625225], bump: 5, detail: 1, limb: 0.0, term: 0.0, gain: 1.7, atm: [[0.45, 0.62, 1.0], 0.22, 3.4, 0.02] },
};

// gövde -> ICRF dönüşümü (IAU): Rz(α0+90°) · Rx(90°−δ0) · Rz(W), W = W0 + Wdot·gün
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _c = new THREE.Matrix4();
// Kutup yavaşça döner (rate: °/yüzyıl); Neptün'ün kutbu ve meridyeni Triton yüzünden N açısıyla salınır (IAU WGCCRE 2015: 0,70 sin N, −0,51 cos N, −0,48 sin N)
export function planetPole(info, et) {
  const T = et / 86400 / 36525, [ra, de, dra = 0, dde = 0] = info.pole;
  if (!info.nut) return [ra + dra * T, de + dde * T, 0];
  const N = (info.nut[0] + info.nut[1] * T) * D2R;
  return [ra + info.nut[2] * Math.sin(N), de + info.nut[3] * Math.cos(N), info.nut[4] * Math.sin(N)];
}
export function planetQuaternion(info, vis, et, q = new THREE.Quaternion()) {
  const [ra, de, dW] = planetPole(info, et), W = (vis.W[0] + vis.W[1] * (et / 86400) + dW) * D2R;
  _a.makeRotationZ(ra * D2R + Math.PI / 2); _b.makeRotationX(Math.PI / 2 - de * D2R); _c.makeRotationZ(W % (2 * Math.PI));
  return q.setFromRotationMatrix(_a.multiply(_b).multiply(_c));
}
