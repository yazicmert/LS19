// Rusya roketleri: Soyuz-2, Proton-M, Angara. Boya düzeni RussianSpaceWeb'in çizimleri ile NASA ve ESA fotoğraflarından
import { silindir, koniBurun, bant, halka, kiris, kafes, dik, bayrak, wiki, YZ, BEYAZ, SIYAH } from './sekil.js';

const RSW = (ad, u) => [`RussianSpaceWeb, ${ad}`, `https://www.russianspaceweb.com/${u}`];
const SOYUZ_GRI = '#7f8794', TURUNCU = '#b5632f', KIR = '#a9adb2', AK = '#e8e8e3';

// R-7 yan iticisi: sivri koni, tabanda turuncu kuşak ve tek kanat; dört ana, iki dümen odası
const R7_YAN = {
  aci: [45, 135, 225, 315], r: 2.5, y: 0.9, l: 18.7, egim: 4.2, p: [[1.34, 0], [1.34, 2.6], [1.18, 4.8], [0.1, 18.5], [0, 18.7]], zemin: SOYUZ_GRI, yz: YZ.boya, ic: [0, 11, 1.5], can: { r: 0.36, len: 1, R: [0.52], faz: 45 },
  boya: [bant(TURUNCU, 0, 2.5), halka('#5e6570', 0.05, 2.6, 6.6, 7.6, 12.4), kiris('#6b7380', 6.6, 7.6, 40, 0.3)],
  ek: [{ t: 'kanat', a: 90, k: 0.08, c: TURUNCU, parca: 'aerofins', p: [[1.25, 0.1], [2, 0.1], [1.32, 1.5], [1.25, 1.5]] }, { t: 'donel', a: [60, 120], r: 1.05, y: -0.55, p: [[0.17, 0], [0.08, 0.35], [0.08, 0.6]], c: '#3a3d42', yz: YZ.metal, parca: 'verniers' }],
};
const R7_CEKIRDEK = {
  no: '1', l: 24.6, p: [[1.03, 0], [1.03, 14.8], [1.475, 18.6], [1.475, 21.2], [1.3, 23.4], [1.3, 24.6]], zemin: SOYUZ_GRI, yz: YZ.boya, ic: [0, 21.2, 2.05], can: { r: 0.36, len: 1, R: [0.5], faz: 45 },
  boya: [bant(TURUNCU, 0, 1.8), halka('#5e6570', 0.05, 10, 14.8, 18.6, 21.2), bant('#d9dadb', 23.5, 24.6), kafes('#3a3d43', 23.6, 24.5, 16, '#cfd1d2', 0.09)],
};
const blokI = (bantlar) => ({ no: '2', l: 6.9, p: silindir(1.33, 6.9), zemin: SOYUZ_GRI, yz: YZ.boya, can: { r: 0.32, len: 0.7, R: [0.55], faz: 45 }, boya: bantlar });
const kargoBlokI = blokI([bant(TURUNCU, 0, 1.9), halka('#e6e3dc', 0.12, 0.1, 1.95), halka('#5e6570', 0.05, 4.4, 6.8)]);
const FREGAT = { no: '3', l: 1.5, p: [[1.33, 0], [1.6, 0.35], [1.6, 1.5]], zemin: '#c9a45c', yz: [0.5, 0.4], ic: [0, 1.5, 2.6], can: { r: 0.3, len: 0.5 }, boya: [halka('#8f7440', 0.04, 0.4, 1)] };
const soyuzKaynak = [RSW('Soyuz-2', 'soyuz2_lv.html'), RSW('Russian launchers (comparison drawing)', 'rockets_launchers.html'), wiki('Soyuz-2', 'Soyuz-2')];
const soyuzKaporta = (slugs, r, l, fregat, kaynak = []) => ({
  slugs, kaynak: [...soyuzKaynak, ...kaynak], alt: 0.9, yan: R7_YAN,
  govde: [R7_CEKIRDEK, kargoBlokI, ...(fregat ? [FREGAT] : []),
    { no: 'F', sar: fregat ? 1.5 : 0, l, p: koniBurun({ r, r0: 1.36, h0: 0.9, l, koni: 3, r1: 0.95 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka('#c4c7c9', 0.05, 0.9, 5, l - 3), { t: 'bant', c: '#c4c7c9', y: [0.9, l - 1], a: [89.5, 90.5], tekrar: [0, 180] }] }],
});
// insanlı düzen: gemiyi saran kaporta, dört ızgara fren kanadı ve kurtarma kulesi (NASA'nın Baykonur fotoğrafları)
const KULE = [{ t: 'kafes', y: [9.6, 11.6], r: [0.5, 0.32], n: 4, cap: 0.09, kat: 2, c: AK }, { t: 'donel', a: 0, r: 0, y: 11.5, p: [[0.2, 0], [0.42, 0.25], [0.42, 0.9], [0.36, 1], [0.36, 3.1], [0.3, 3.3], [0.3, 4.3], [0.18, 4.6], [0.18, 5.6], [0, 6]], c: AK },
  { t: 'donel', a: [0, 90, 180, 270], r: 0.52, y: 11.55, egim: -28, p: [[0.17, 0], [0.09, 0.4], [0.09, 0.6]], c: '#55585c' }];
const soyuzMS = {
  slugs: ['soyuz21a'], kaynak: [['NASA photograph, Soyuz MS-26 rollout (NHQ202409080028)', 'https://commons.wikimedia.org/wiki/File:Expedition_72_Soyuz_Rollout_(NHQ202409080028).jpg'], ...soyuzKaynak], alt: 0.9, yan: R7_YAN,
  govde: [R7_CEKIRDEK, blokI([bant(BEYAZ, 0, 0.7), bant(TURUNCU, 1.5, 2.6), bant(BEYAZ, 2.6, 4), bayrak('RU', 3.3, [0, 180], 1.1), bant(TURUNCU, 4, 4.5), halka('#5e6570', 0.05, 6.8)]),
    { no: 'F', l: 18.3, p: [[1.35, 0], [1.35, 2.1], [1.5, 2.8], [1.5, 7.2], [1.1, 8.6], [0.62, 9.3], [0.5, 9.7], [0, 9.75]], zemin: BEYAZ, yz: YZ.boya, boya: [bant('#6f7781', 0.3, 1.9), halka('#b9bdc0', 0.05, 2.1, 2.8, 5, 7.2), { t: 'dama', c: '#8b9198', y: [5.2, 5.6], n: 8 }],
      ek: [...KULE, { t: 'izgara', a: [45, 135, 225, 315], r: 1.5, y: 4, w: 1, h: 1.7, kat: 1, n: 5, c: '#d5d6d3' }] }],
};

// Proton-M: ortadaki oksitleyici tankının çevresinde altı yakıt tankı; motorlar yan tankların altında
const TANK = { t: 'donel', a: [0, 60, 120, 180, 240, 300], r: 2.9, y: 0, p: [[0.8, 0], [0.8, 16.2], [0.12, 20.2], [0, 20.3]], c: BEYAZ };
const protonAlt = {
  no: '1', l: 21.2, p: [[2.05, 0], [2.05, 21.2]], zemin: '#8f979e', yz: YZ.boya, ic: [0.6, 18.6, 4.1], can: { r: 0.72, len: 1.6, R: [2.9] },
  boya: [bant('#c9ccce', 18.9, 21.2), kafes('#3a3d43', 19.1, 21, 24, '#cfd2d4', 0.14)],
  ek: [TANK, { ...TANK, r: 2.9, y: 1.1, p: [[0.81, 0], [0.81, 1.5]], c: SIYAH }, { t: 'kutu', a: [30, 90, 150, 210, 270, 330], r: 2.05, y: [0.3, 18.6], w: 0.3, k: 0.12, c: '#b4b9bd' }],
};
const PROTON_YAZI = '#c23230';
const proton = (slugs, dordu) => ({
  slugs, kaynak: [RSW('Proton', 'proton.html'), RSW('Proton family (photograph of models)', 'images/rockets/proton/proton_family_1.jpg'), wiki('Proton-M', 'Proton-M')], alt: 1.6,
  govde: [protonAlt,
    { no: '2', l: 14.4, p: silindir(2.05, 14.4), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.6, len: 1.4, R: [1.15], faz: 45 }, boya: [halka('#c3c7ca', 0.06, 0.2, 3.6, 11.6, 14.2), dik('ПРОТОН', PROTON_YAZI, 6.3, [0, 180], 1), bayrak('RU', 12.6, [0, 180], 1.4)], ek: [{ t: 'kutu', a: [90, 270], r: 2.05, y: [1, 13.4], w: 0.35, k: 0.15, c: BEYAZ }] },
    { no: '3', l: 4.2, p: silindir(2.05, 4.2), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.6, len: 1.2 }, boya: [halka('#c3c7ca', 0.06, 0.1, 2.2, 4.1)] },
    ...(dordu ? [{ no: '4', l: dordu, p: [[1.95, 0], [1.95, dordu]], zemin: '#c8a75f', yz: [0.5, 0.4], can: { r: 0.4, len: 0.6 }, boya: [halka('#8f7440', 0.05, 0.3, dordu - 0.2)] }] : []),
    { no: 'F', sar: dordu, l: 16.8, p: koniBurun({ r: 2.175, r0: 2.07, h0: 1.5, l: 16.8, koni: 5, r1: 0.42 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka('#c3c7ca', 0.06, 1.5, 6.4, 11.8), bant('#4a4d52', 15.2, 16.8), { t: 'bant', c: '#c9ccce', y: [1.5, 14.8], a: [89.5, 90.5], tekrar: [0, 180] }] }],
});

// Angara A5: eş beş URM-1 modülü; dördü yanda
const URM = { p: [[1.45, 0], [1.45, 24.2], [0.75, 26.6], [0.55, 26.9], [0, 27]], zemin: AK, yz: YZ.boya, can: { r: 0.72, len: 1.5 } };
const urmBoya = [halka('#bfc3c5', 0.06, 2.4, 9.4, 16.2, 24.2), kiris('#d2d4d4', 9.4, 12, 40, 0.3)];
const angara = {
  slugs: ['angaraa5', 'angaraa5orion', 'angaraa5persei'], kaynak: [RSW('Russian launchers (comparison drawing)', 'rockets_launchers.html')], alt: 1.5,
  yan: { ...URM, aci: [45, 135, 225, 315], r: 3, y: 1.5, l: 27, boya: [...urmBoya, dik('АНГАРА-А5', PROTON_YAZI, 18, 90, 0.62)] },
  govde: [{ no: '1', ...URM, l: 28.3, p: silindir(1.45, 28.3), boya: [...urmBoya, halka('#8f9497', 0.1, 28)] },
    { no: '2', l: 7.2, p: [[1.45, 0], [1.45, 1.5], [1.8, 2.4], [1.8, 7.2]], zemin: AK, yz: YZ.boya, can: { r: 0.36, len: 0.8, R: [0.6], faz: 45 }, ic: [0, 7, 2.9], boya: [bayrak('RU', 4.6, [0, 180], 1.4), halka('#bfc3c5', 0.06, 2.4, 7)] },
    { no: '3', l: 2.7, p: [[1.75, 0], [1.75, 2.7]], zemin: '#c8a75f', yz: [0.5, 0.4], can: { r: 0.4, len: 0.6 }, boya: [halka('#8f7440', 0.05, 0.3, 2.4)] },
    { no: 'F', sar: 2.7, l: 18.4, p: koniBurun({ r: 2.175, r0: 1.85, h0: 2.2, l: 18.4, koni: 5, r1: 0.4 }), zemin: AK, yz: YZ.boya, boya: [halka('#bfc3c5', 0.06, 2.2, 8, 13.4)] }],
};
export default [
  soyuzMS, soyuzKaporta(['soyuz21b'], 1.85, 13.9, true),
  soyuzKaporta(['soyuzsta', 'soyuzstb'], 2.055, 13.9, true),
  proton(['protonmbrizm'], 2.6), proton(['protonmdm3'], 4.6), proton(['protonm']), angara,
];
