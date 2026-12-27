// Hindistan roketleri: biçim ve boya ISRO'nun yayımladığı araç çizimlerinden ölçüldü (piksel → metre, aracın yazılı boyuyla)
import { silindir, kaporta, koniBurun, bant, halka, kiris, kafes, yazi, dik, bayrak, YZ, BEYAZ } from './sekil.js';

const KIRMIZI = '#b8342c', KOYU_KIRMIZI = '#8f2a24', KAHVE = '#6f3a2a', CIZGI = '#c3c7c9', YAZI = '#1d1d20', G = '#8b9095';
const ISRO = (ad, u) => [`ISRO, ${ad}`, `https://www.isro.gov.in/${u}`];

// PSLV: beyaz gövde, kırmızı ara kademeler ve kıç; yan iticilerin burnu kırmızı
const pslvYan = (aci, boy) => ({
  aci, r: 1.95, y: 1.3, l: boy, p: [[0.5, 0], [0.5, boy - 1.5], [0.12, boy - 0.12], [0, boy]], zemin: BEYAZ, yz: YZ.boya,
  boya: [bant(KIRMIZI, boy - 1.5, boy), bant(KOYU_KIRMIZI, 0, 0.35), halka(CIZGI, 0.04, 3.6, 6.8, 9.6), dik('PSOM', KIRMIZI, boy * 0.45, 90, 0.42)], can: { r: 0.42, len: 1.2 },
});
const pslv = (slugs, aci, boy) => ({
  slugs, kaynak: [ISRO('PSLV', 'PSLV_CON.html'), ['Wikipedia, Polar Satellite Launch Vehicle', 'https://en.wikipedia.org/wiki/Polar_Satellite_Launch_Vehicle']],
  alt: 1.3, yan: aci && pslvYan(aci, boy),
  govde: [
    { no: '1', l: 21.65, p: silindir(1.4, 21.65), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.85, len: 1.3 }, ic: [0, 17.6, 2.8],
      boya: [bant(KOYU_KIRMIZI, 0, 2.6), halka(CIZGI, 0.05, 2.7, 8.4, 11.6, 14.85), bant(KIRMIZI, 17.6, 21.65), kiris(KOYU_KIRMIZI, 17.6, 21.65, 48, 0.2), dik('INDIA', YAZI, 12.4, [0, 180], 0.85)],
      ek: [{ t: 'donel', a: [30, 60, 120, 150, 210, 240, 300, 330], r: 1.5, y: 17.7, ogiv: [0.13, 2, 0.4], c: KIRMIZI }, { t: 'kutu', a: [90, 270], r: 1.4, y: [2.8, 17.4], w: 0.16, k: 0.1, c: BEYAZ }] },
    { no: '2', l: 8.2, p: [[1.48, 0], [1.48, 1.6], [1.4, 1.65], [1.4, 6.7], [1.48, 6.75], [1.48, 8.2]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.5, len: 1.1 }, ic: [0, 8, 2.8],
      boya: [bant(KIRMIZI, 0, 1.62), bant(KOYU_KIRMIZI, 6.72, 8.2), dik('PSLV', YAZI, 4.6, [0, 180], 0.55)] },
    { no: '3', l: 3.85, p: [[1.45, 0], [1.45, 3.6], [1.42, 3.85]], zemin: KIRMIZI, yz: YZ.boya, can: { r: 0.45, len: 1.1 }, ic: [0.1, 3.7, 2], boya: [kiris(KOYU_KIRMIZI, 0, 3.6, 60, 0.2), halka('#efe9e4', 0.08, 0.05, 3.75)] },
    { no: '4', l: 2.9, p: [[1.45, 0], [1.45, 0.55], [1.05, 0.75], [1.05, 2.9]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.22, len: 0.6, R: [0.5] }, ic: [0.3, 2.8, 1.9], boya: [halka('#9aa0a4', 0.06, 0.1, 0.5)] },
    { no: 'F', sar: 2.3, l: 8.8, p: koniBurun({ r: 1.6, r0: 1.3, h0: 0.6, l: 8.8, koni: 3.3, r1: 0.55 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.04, 0.65, 5.5), bayrak('IN', 2.3, [0, 180], 1.45), { t: 'bant', c: CIZGI, y: [0, 8], a: [89.4, 90.6], tekrar: [0, 180] }] },
  ],
});

// GSLV Mk II: dört L40 yan iticisi sıvı yakıtlıdır, dışa bakan kıç kanatları var; üstte 3,4 m'lik kaporta
const L40 = {
  aci: [45, 135, 225, 315], r: 2.5, y: 1.4, l: 18.7, p: [[1.05, 0], [1.05, 9.2], [0.95, 9.6], [0.95, 15.2], [0.3, 18.5], [0, 18.7]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.42, len: 1.2 },
  boya: [halka(CIZGI, 0.04, 2, 9.4, 15.2), dik('ISRO', YAZI, 12, 90, 0.6)], ek: [{ t: 'kanat', a: 90, k: 0.12, c: BEYAZ, parca: 'aerofins', p: [[1.03, 0.5], [2.4, 0.5], [2.4, 2], [1.03, 2.4]] }],
};
const gslv = {
  slugs: ['gslvmkii'], kaynak: [ISRO('GSLV', 'GSLV_CON.html'), ['Wikipedia, Geosynchronous Satellite Launch Vehicle', 'https://en.wikipedia.org/wiki/Geosynchronous_Satellite_Launch_Vehicle']],
  alt: 1.3, yan: L40,
  govde: [
    { no: '1', l: 20.4, p: silindir(1.4, 20.4), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.85, len: 1.3 }, ic: [0, 18.6, 2.8], boya: [bant(KOYU_KIRMIZI, 0, 2.6), halka(CIZGI, 0.05, 6, 9.4, 12.8, 16.2), bant('#d9dbdc', 18.8, 20.4), kafes('#54585d', 18.9, 20.3, 20, '#d9dbdc')] },
    { no: '2', l: 14.95, p: silindir(1.4, 14.95), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.5, len: 1.1 }, ic: [0, 11.6, 2.8], boya: [halka(CIZGI, 0.05, 4.8, 10), yazi('GSLV', YAZI, 5.9, [0, 180], 0.8), bant('#54585c', 11.5, 12.5), bant(G, 12.5, 13.8), kafes('#54585d', 13.85, 14.95, 20, '#d9dbdc')] },
    { no: '3', l: 6, p: silindir(1.4, 6), zemin: '#9a9ea2', yz: YZ.boya, can: { r: 0.4, len: 0.9 }, boya: [halka('#6d7276', 0.05, 0.1, 5.9), kiris('#878c91', 0, 6, 40, 0.15)] },
    { no: 'F', l: 7.45, p: kaporta({ r: 1.7, r0: 1.42, h0: 0.45, l: 7.45, burun: 3.4, uc: 0.35 }), zemin: BEYAZ, yz: YZ.boya, boya: [bayrak('IN', 3.2, [0, 180], 1.45), { t: 'bant', c: CIZGI, y: [0, 7], a: [89.4, 90.6], tekrar: [0, 180] }] },
  ],
};

// LVM3: iki S200 katı yakıtlı itici; çekirdek (L110) motorları tepesi hizasında başlar; gri C25 ve 5 m'lik kaporta
const S200 = {
  aci: [90, 270], r: 3.7, y: 1.1, l: 25.2, p: [[1.95, 0], [1.95, 0.5], [1.6, 2.1], [1.6, 21.8], [1, 24.5], [0.6, 25.05], [0, 25.2]], zemin: BEYAZ, yz: YZ.boya, can: { r: 1.5, len: 1.1 },
  boya: [kiris('#b9bdbf', 0.4, 2.1, 80, 0.4), halka(CIZGI, 0.06, 2.1, 6.3, 10, 14, 18, 21.8), dik('INDIA', YAZI, 16.6, [270, 0], 0.85), dik('ISRO', YAZI, 16.6, [180], 0.85), { t: 'bant', c: CIZGI, y: [2, 21.8], a: [25, 28], tekrar: [0, 180] }],
  ek: [{ t: 'donel', a: 90, r: 2, y: 1.3, ogiv: [0.33, 5.6, 0.7], c: BEYAZ }],
};
const lvm3 = {
  slugs: ['lvm3'], kaynak: [ISRO('LVM3', 'GSLVmk3_CON.html'), ['Wikipedia, LVM3', 'https://en.wikipedia.org/wiki/LVM3']],
  alt: 3.7, yan: S200,
  govde: [
    { no: '1', l: 20.4, p: [[1.35, 0], [2, 3.6], [2, 20.4]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.75, len: 2, R: [0.85], faz: 90 }, ic: [0.6, 20, 2.7],
      boya: [halka(CIZGI, 0.05, 3.6, 7.2), ...[[7.4, 9.2], [13.2, 15.2], [15.4, 20.1]].flatMap(([a, b]) => [bant('#b5b9bb', a, b), kiris('#8f9497', a, b, 90, 0.35)]), yazi('LVM3', YAZI, 17.6, [0, 180], 0.75)],
      ek: [{ t: 'kutu', a: [15, 195], r: 2, y: [3.8, 16], w: 0.14, k: 0.12, c: BEYAZ }] },
    { no: '2', l: 9.2, p: silindir(2, 9.2), zemin: '#868d93', yz: YZ.boya, can: { r: 0.5, len: 1.6, y: 2.6 }, ic: [0, 8.6, 4],
      boya: [bant('#6a7076', 0, 2.8), kiris('#555b61', 0, 2.8, 48, 0.3), halka('#5b6167', 0.09, 0.4, 2.8), bant('#777e84', 8.2, 9.2), { t: 'dama', c: '#c9cdd0', y: [8.35, 8.7], n: 60, sira: 1 }],
      ek: [{ t: 'kutu', a: [15, 195], r: 2, y: [0.2, 8], w: 0.14, k: 0.12, c: '#aab0b5' }] },
    { no: 'F', l: 9.1, p: kaporta({ r: 2.5, r0: 2.05, h0: 1.5, l: 9.1, burun: 5.2, uc: 1 }), zemin: BEYAZ, yz: YZ.boya, boya: [bayrak('IN', 3.6, [0, 120, 240], 2), { t: 'bant', c: CIZGI, y: [0, 8.6], a: [89.5, 90.5], tekrar: [0, 180] }] },
  ],
};
export default [pslv(['pslvxl'], [0, 60, 120, 180, 240, 300], 12.2), pslv(['pslvdl'], [90, 270], 12.2), pslv(['pslv']), gslv, lvm3];
