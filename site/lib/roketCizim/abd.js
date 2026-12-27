// ABD roketleri: Falcon, Atlas, Vulcan, Delta, SLS, Electron. Yükseklikler NASA fotoğraflarından, aracın yazılı boyuyla ölçeklenerek okundu
import { silindir, kaporta, koniBurun, bant, halka, kiris, dama, yazi, bayrak, benek, wiki, nasaFoto, YZ, BEYAZ, SIYAH } from './sekil.js';

const CIZGI = '#c3c7ca', dikis = (l, k = 90) => ({ t: 'bant', c: CIZGI, y: [0, l], a: [k - 0.5, k + 0.5], tekrar: [0, 180] });

// ——— Falcon ———
const KARA = '#17181a', TITAN = '#4b4a49', MERLIN = { r: 0.46, len: 0.9, R: [0, 1.28] };
const ayaklar = { t: 'kabuk', a: [45, 135, 225, 315], r: 1.83, y: [0.3, 10.6], w: [56, 14], k: 0.14, c: KARA, parca: 'legs' };
const izgaralar = (y) => ({ t: 'izgara', a: [45, 135, 225, 315], r: 1.83, y, w: 1.25, h: 1.55, kat: 1, n: 7, c: TITAN, yz: YZ.metal, parca: 'gridfins' });
const falconKaporta = { no: 'F', l: 13.5, p: kaporta({ r: 2.6, r0: 1.86, h0: 1.4, l: 13.5, burun: 5.2, uc: 1 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.05, 1.4, 7.6), dikis(13)] };
const falconGovde = (araKademe) => ({
  no: '1', l: 46.7, p: silindir(1.83, 46.7), zemin: BEYAZ, yz: YZ.boya, ic: [0, 46.7, 3.66], can: MERLIN,
  boya: [bant(KARA, 0, 1.6), halka(CIZGI, 0.05, 14.8, 16.6, 38.6), bant(KARA, 1.6, 40, [-3, 3]), ...araKademe], ek: [ayaklar, izgaralar(39.4)],
});
const falconUst = (l, boya) => ({ no: '2', l, p: silindir(1.83, l), zemin: BEYAZ, yz: YZ.boya, can: { r: 1.45, len: 2.6 }, boya: [halka(CIZGI, 0.05, 0.1, 3, l - 0.1), ...boya] });
const falcon9 = {
  slugs: ['falcon9'], kaynak: [wiki('Falcon 9 Block 5', 'Falcon_9_Block_5'), wiki('Falcon 9', 'Falcon_9'), ['Photograph, SWFO-L1 launch', 'https://commons.wikimedia.org/wiki/File:SWFO-L1_Launch_(54822534800).jpg'], ['Photograph, Bangabandhu-1 launch', 'https://commons.wikimedia.org/wiki/File:Bangabandhu_Satellite-1_Mission_(42025498972).jpg']],
  alt: 0.9, govde: [falconGovde([bant(KARA, 40.2, 46.7)]), falconUst(8.9, []), falconKaporta],
};
const falconHeavy = {
  slugs: ['falconheavy'], kaynak: [nasaFoto('STP-2 rocket on the pad', 'KSC-20190624-PH_KLS01_0056'), wiki('Falcon Heavy', 'Falcon_Heavy'), wiki('Falcon 9', 'Falcon_9')], alt: 0.9,
  yan: { aci: [90, 270], r: 3.78, y: 0.9, l: 44.6, p: kaporta({ r: 1.83, l: 44.6, burun: 4.4, uc: 0.45 }), zemin: BEYAZ, yz: YZ.boya, ic: [0, 39.5, 3.66], can: MERLIN,
    boya: [bant(KARA, 0, 1.6), halka(CIZGI, 0.05, 14.8, 16.6, 38.6), bant(KARA, 1.6, 40.2, [-3, 3]), halka('#3a3c40', 0.12, 40.2)], ek: [ayaklar, izgaralar(39.4)] },
  govde: [falconGovde([halka('#3a3c40', 0.12, 40.2), bayrak('US', 41.5, 0, 1.5), yazi('FH', '#23315c', 43.6, 0, 0.75)]), falconUst(8.9, []), falconKaporta],
};

// ——— Atlas V: bronz renkli çekirdek, turuncu kıç, beyaz ara kademe ———
const BRONZ = '#a58a72', KIC = '#a8592c', GEM_BEYAZ = '#ececea';
const atlasCekirdek = {
  no: '1', l: 31, p: silindir(1.905, 31), zemin: BRONZ, yz: [0.45, 0.35], ic: [0, 30.6, 3.8], can: { r: 0.72, len: 1.4, R: [0.85], faz: 90 },
  boya: [bant(KIC, 0, 2.6), halka('#7f6955', 0.05, 2.7, 7, 11.3, 15.6, 19.9, 24.2, 28.5)],
  ek: [{ t: 'kutu', a: 40, r: 1.9, y: [2.4, 29.5], w: 0.5, k: 0.22, c: BRONZ, yz: [0.45, 0.35] }, { t: 'boru', yol: [[215, 1.95, 1.2], [215, 2.08, 2.2], [215, 2.08, 17], [215, 1.8, 17.6]], cap: 0.42, c: KIC }],
};
const atlasYan = (aci) => aci && ({ aci, r: 2.76, y: 0.9, l: 18.9, p: [[0.62, 0], [0.79, 0.5], [0.79, 16.2], [0.3, 18.6], [0.12, 18.9], [0, 18.9]], zemin: GEM_BEYAZ, yz: YZ.boya, can: { r: 0.5, len: 0.9 }, boya: [halka(CIZGI, 0.04, 0.5, 16.2)] });
const ATLAS_KAYNAK = [wiki('Atlas V', 'Atlas_V'), wiki('Common Core Booster', 'Common_Core_Booster')], LUCY = nasaFoto('Atlas V 401 with Lucy', 'NHQ202110160002'), MARS = nasaFoto('Atlas V 541 with Perseverance', 'NHQ202007300012'), CFT = nasaFoto('Atlas V N22 with Starliner', 'NHQ202406050040');
const atlas400 = (slugs, aci) => ({
  slugs, kaynak: [LUCY, ...ATLAS_KAYNAK], alt: 1.4, yan: atlasYan(aci),
  govde: [atlasCekirdek,
    { no: '2', l: 13.9, p: [[1.905, 0], [1.905, 0.3], [1.53, 1.8], [1.53, 13.9]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.55, len: 1.2, y: 1.6 }, ic: [1.6, 13.6, 3.05], boya: [halka(CIZGI, 0.06, 0.3, 1.8, 4.9), bayrak('US', 3.6, [0, 180], 1.4), halka('#8b9094', 0.12, 4.95)] },
    { no: 'F', l: 12, p: koniBurun({ r: 2.1, r0: 1.53, h0: 0.95, l: 12, koni: 6.8, r1: 0.5 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.05, 0.95, 5.2), dikis(11)] }],
});
const atlas500 = (slugs, aci, boy) => ({
  slugs, kaynak: [MARS, ...ATLAS_KAYNAK], alt: 1.4, yan: atlasYan(aci),
  govde: [atlasCekirdek,
    { no: '2', l: 13.4, p: [[1.905, 0], [1.905, 6], [1.53, 6.1], [1.53, 13.4]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.55, len: 1.2, y: 1.6 }, ic: [1.8, 13.2, 3.05], boya: [halka('#7b7f83', 0.16, 0.1), halka(CIZGI, 0.06, 3, 5.9)] },
    { no: 'F', sar: 7.4, l: boy - 38.4, p: kaporta({ r: 2.7, r0: 1.91, h0: 2.2, l: boy - 38.4, burun: 9.4, uc: 0.75 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.05, 2.2, 8), bayrak('US', 6.2, [0, 180], 2), dikis(boy - 40)] }],
});
// Starliner düzeni: kaporta yok; çift motorlu Centaur'un üstünde etekli kapsül
const atlasN22 = {
  slugs: ['atlasvn22'], kaynak: [CFT, ...ATLAS_KAYNAK], alt: 1.4, yan: atlasYan([90, 270]),
  govde: [atlasCekirdek,
    { no: '2', l: 13.4, p: [[1.905, 0], [1.905, 0.3], [1.53, 1.8], [1.53, 13.4]], zemin: BEYAZ, yz: YZ.boya, can: { r: 0.5, len: 1.1, R: [0.65], y: 1.6 }, ic: [1.6, 13.2, 3.05], boya: [halka(CIZGI, 0.06, 0.3, 1.8, 4.9), halka('#8b9094', 0.12, 4.95)] },
    { no: 'F', sar: 1.7, l: 8.2, p: [[2.15, 0], [2.28, 0.05], [2.28, 5.6], [2.1, 5.9], [1.05, 7.4], [0.95, 7.8], [0.5, 8.1], [0, 8.2]], zemin: BEYAZ, yz: YZ.boya, boya: [halka('#54575b', 0.12, 1.9, 4.3), halka(CIZGI, 0.05, 5.6)] }],
};

// ——— Vulcan: metal gövdeye çizilmiş kırmızı alev ———
const ALEV = '#c21f3a', METAL = '#a9acaf';
// iki kez yazılan köşe sivri kalır (kavis)
const alev = [
  { t: 'cokgen', c: '#7d8084', p: [[-72, 28.7], [-24, 28.7], [-18, 24.8], [-30, 24.4]], tekrar: [0, 180] },
  { t: 'cokgen', c: ALEV, kavis: 1, p: [[46, 33.1], [46, 33.1], [22, 32.6], [-8, 31.4], [-26, 29.4], [-24, 27.8], [-15, 26.4], [-26, 24.6], [-66, 22.8], [-66, 22.8], [-66, 22.2], [-66, 22.2], [-10, 22.9], [30, 24], [76, 25.8], [76, 25.8], [74, 27.6], [50, 29.8], [40, 31.4]], tekrar: [0, 180] },
  { t: 'cokgen', c: ALEV, kavis: 1, p: [[-68, 21.6], [-68, 21.6], [-10, 22.3], [30, 23.4], [80, 25.2], [80, 25.2], [84, 17.2], [84, 17.2], [50, 15.8], [6, 14.6], [-30, 13.2], [-54, 12.2], [-72, 11], [-72, 11], [-76, 16]], tekrar: [0, 180] },
];
const vulcan = (slugs, aci, boy) => {
  const l = boy - 46.9;
  return {
    slugs, kaynak: [nasaFoto('Vulcan VC2S rollout', 'KSC-20240105-PH-JBS01_0067'), wiki('Vulcan Centaur', 'Vulcan_Centaur')], alt: 1.9,
    yan: { aci, r: 3.55, y: 1, l: 21, p: [[0.62, 0], [0.8, 0.5], [0.8, 17.8], [0.18, 20.8], [0, 21]], zemin: GEM_BEYAZ, yz: YZ.boya, can: { r: 0.55, len: 1 }, boya: [halka(CIZGI, 0.04, 0.5, 17.8)] },
    govde: [
      { no: '1', l: 31.4, p: silindir(2.7, 31.4), zemin: METAL, yz: [0.4, 0.5], can: { r: 0.95, len: 1.9, R: [1.25], faz: 90 },
        boya: [kiris('#8f9396', 0, 31.4, 110, 0.25), ...alev.map((k) => ({ ...k, yz: [0.45, 0.05], p: k.p.map(([a, y]) => [a, y - 1.9]) })), halka('#7d8185', 0.08, 0.2, 14.2, 17)] },
      { no: '2', l: 13.6, p: silindir(2.7, 13.6), zemin: BEYAZ, yz: YZ.boya, can: { r: 0.62, len: 1.5, R: [1], y: 2.6, faz: 90 }, ic: [0, 13.2, 5.4],
        boya: [bant('#8d9194', 0, 1.1, undefined, { yz: [0.4, 0.5] }), bayrak('US', 4.4, [0, 180], 4.3), halka('#a3a7aa', 0.09, 1.1, 6.9, 7.5, 13.4), kiris('#dcdcd8', 7.6, 13.3, 120, 0.3)] },
      { no: 'F', l, p: kaporta({ r: 2.7, l, burun: 9.6, uc: 0.6 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.05, 0.1, 4.6), halka('#5d6165', 0.05, 0.75), dikis(l - 1)] }],
  };
};

// ——— Delta IV Heavy: turuncu köpüklü üç eş gövde, beyaz ara bölmeler ———
const DELTA = '#b8763a', DELTA_KOYU = '#a5561f', RS68 = { r: 1.2, len: 1.8 };
const cbcBoya = (l) => [benek('#8f5a28', 0, l, 500, 0.45, 0.08), bant('#e9e7e0', 0, 4.3), halka('#8f9396', 0.08, 0.1, 4.3), bant(DELTA_KOYU, 4.35, 5.5), bant(DELTA_KOYU, 26.2, 26.9), bant('#e9e7e0', 26.9, 30.2), bant(DELTA_KOYU, 30.2, 31), bant(DELTA_KOYU, 34.2, 34.9), bant('#ecebe6', 34.9, l)];
const cbcBoru = (a) => ({ t: 'boru', yol: [[a, 2.5, 28.6], [a, 2.85, 28], [a, 2.85, 3.6], [a, 2.4, 3]], cap: 0.4, c: '#cfc9bd' });
const delta = {
  slugs: ['delta4h'], kaynak: [nasaFoto('Delta IV Heavy with Orion EFT-1', 'KSC-2014-4686'), ['U.S. Air Force photograph, Delta IV Heavy on the pad', 'https://commons.wikimedia.org/wiki/File:Delta_IV_Heavy_rocket_on_launch_pad.jpg'], wiki('Delta IV Heavy', 'Delta_IV_Heavy')], alt: 1.8,
  yan: { aci: [90, 270], r: 5.25, y: 1.8, l: 39, p: kaporta({ r: 2.55, l: 39, burun: 4.1, uc: 1 }), zemin: DELTA, yz: YZ.kopuk, ic: [0, 34.6, 5.1], can: RS68, boya: cbcBoya(39), ek: [cbcBoru(40)] },
  govde: [
    { no: '1', l: 39, p: silindir(2.55, 39), zemin: DELTA, yz: YZ.kopuk, ic: [0, 34.6, 5.1], can: RS68, boya: cbcBoya(39), ek: [cbcBoru(40)] },
    { no: '2', l: 10.8, p: silindir(2.55, 10.8), zemin: '#ecebe6', yz: YZ.boya, can: { r: 1.07, len: 2.4, y: 1 }, ic: [1, 10.6, 5.1], boya: [bayrak('US', 4.6, [0, 180], 2.3), bant(DELTA, 8.4, 10), bant(DELTA_KOYU, 8.4, 8.6), bant(DELTA_KOYU, 9.8, 10), halka('#a9adb0', 0.08, 0.1, 8.3)] },
    { no: 'F', l: 19.1, p: kaporta({ r: 2.565, l: 19.1, burun: 6.6, uc: 0.8 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka('#2d2f33', 0.35, 0.3), halka(CIZGI, 0.05, 6.4, 12.5), dikis(17.5)] }],
};

// ——— SLS Block 1: püskürtme köpüklü turuncu çekirdek, siyah-beyaz ölçü kareli iticiler, Orion ve kurtarma kulesi ———
const KOPUK = '#a95e24', KOPUK_ACIK = '#c98a35', IZ = '#1b1c1f';
const slsYan = {
  aci: [90, 270], r: 6.25, y: 0.6, l: 53.4, p: [[2.6, 0], [2.6, 0.2], [2.15, 2.6], [1.86, 3.2], [1.86, 47.4], [0.45, 52.2], [0.25, 53.2], [0, 53.4]], zemin: BEYAZ, yz: YZ.boya, ic: [2, 47.4, 3.7], can: { r: 1.85, len: 0.6, y: 0.6 },
  boya: [halka(IZ, 0.07, 3.2, 5.6, 12.6, 20, 28.2, 36.4, 44.4), halka(CIZGI, 0.05, 9, 16.4, 24, 32.4, 40.4, 47.4), dama(IZ, 45.6, 46.6, 24, 2), yazi('NASA', '#d0312d', 23, [0, 180], 2.1, { yan: 1 }), dama(IZ, 14, 14.9, 16, 2)],
};
const LAS = [{ t: 'donel', a: 0, r: 0, y: 10.2, p: [[1.5, 0], [0.62, 2.2], [0.5, 2.6], [0.5, 4.6], [0.46, 8.5], [0.2, 9.3], [0, 9.6]], c: BEYAZ }, { t: 'donel', a: [45, 135, 225, 315], r: 0.72, y: 13.4, egim: -25, p: [[0.36, 0], [0.16, 0.7], [0.16, 1.1]], c: '#6e7276' }];
const sls = {
  slugs: ['slsblock1'], kaynak: [nasaFoto('Artemis I on pad 39B', 'KSC-20220614-PH-CSH01_0068'), nasaFoto('Artemis II, view up the rocket', 'NHQ202603300013'), nasaFoto('Artemis II, Orion and escape tower', 'KSC-20260120-PH-FMX01_0013'), wiki('Space Launch System', 'Space_Launch_System')], alt: 1.9, yan: slsYan,
  govde: [
    { no: '1', l: 62.7, p: silindir(4.2, 62.7), zemin: KOPUK, yz: YZ.kopuk, ic: [0, 62, 8.4], can: { r: 1.15, len: 1.9, R: [1.9], faz: 45 },
      boya: [benek('#8f4a12', 0, 62.7, 900, 0.45, 0.1), benek('#d98a3c', 0, 62.7, 700, 0.4, 0.08), bant('#e6dcc4', 0, 6.4), halka('#b9ad92', 0.06, 2.2, 4.4), bant(KOPUK_ACIK, 6.4, 7.3), bant(KOPUK_ACIK, 43.4, 44.3), kiris('#9c5317', 44.3, 50.6, 90, 0.4), bant(KOPUK_ACIK, 50.6, 51.6), bant(KOPUK_ACIK, 60.2, 60.7), kiris('#9c5317', 60.7, 62.7, 90, 0.4)],
      ek: [{ t: 'boru', yol: [[35, 4.1, 47.6], [35, 4.45, 46.8], [35, 4.45, 5.4], [35, 3.9, 4.6]], cap: 0.5, c: KOPUK_ACIK, yz: YZ.kopuk }, { t: 'kutu', a: 50, r: 4.18, y: [5, 60], w: 0.55, k: 0.25, c: KOPUK_ACIK, yz: YZ.kopuk }] },
    { no: '2', l: 13.7, p: [[4.2, 0], [4.2, 0.5], [2.6, 8.4], [2.6, 13.7]], zemin: KOPUK, yz: YZ.kopuk, ic: [1.6, 13.4, 5.1], can: { r: 1.07, len: 1.9, y: 1.9 }, boya: [kiris('#9c5317', 0.5, 8, 100, 0.35), bant(KOPUK_ACIK, 0, 0.5), bant(BEYAZ, 8.4, 13.7, undefined, { yz: YZ.boya }), halka('#a9adb0', 0.08, 8.5, 11.6), bayrak('US', 10, [0, 180], 2.2), dama(IZ, 12.3, 12.9, 12)] },
    { no: 'F', l: 19.8, p: [[2.6, 0], [2.6, 7.1], ...[[2.5, 7.8], [2.24, 8.8], [1.9, 9.6], [1.5, 10.25]]], zemin: BEYAZ, yz: YZ.boya, boya: [halka('#a9adb0', 0.06, 2.3, 7.1), bayrak('US', 7.7, 0, 1.2), yazi('NASA', '#1d3f94', 5, [0, 180], 0.8)], ek: LAS }],
};

// ——— Electron: bütünüyle siyah karbon fiber ———
const electron = {
  slugs: ['electron'], kaynak: [nasaFoto('Electron with PREFIRE', 'KSC-20240605-PH-RKL01_0005'), wiki('Rocket Lab Electron', 'Rocket_Lab_Electron')], alt: 0.35,
  govde: [
    { no: '1', l: 12.75, p: silindir(0.6, 12.75), zemin: SIYAH, yz: YZ.karbon, ic: [0, 11.6, 1.2], can: { r: 0.13, len: 0.35, R: [0, 0.4] }, boya: [halka('#6c6f73', 0.03, 1.55, 5.7), bant('#8f9396', 12.3, 12.75), bant('#2b2d30', 0, 1.5), bant('#3a3c40', 1.6, 12.2, [28, 36])] },
    { no: '2', l: 2.45, p: silindir(0.6, 2.45), zemin: SIYAH, yz: YZ.karbon, can: { r: 0.36, len: 0.8 }, boya: [halka('#6c6f73', 0.03, 0.05, 0.8, 2.4)] },
    { no: '3', l: 0.5, p: silindir(0.5, 0.5), zemin: '#8f9396', yz: YZ.boya, can: { r: 0.08, len: 0.15 } },
    { no: 'F', sar: 0.5, l: 2.45, p: kaporta({ r: 0.6, l: 2.45, burun: 1.6, uc: 0.07 }), zemin: SIYAH, yz: YZ.karbon, boya: [halka('#54575b', 0.02, 0.05), { t: 'bant', c: '#3a3c40', y: [0, 1.9], a: [89, 91], tekrar: [0, 180] }] }],
};
// ——— Antares 230+: beyaz gövde, dikey ad ———
const antares = {
  slugs: ['antares230plus'], kaynak: [nasaFoto('Antares on the pad at Wallops', 'NHQ201904160003'), wiki('Antares', 'Antares_(rocket)')], alt: 1.5,
  govde: [
    { no: '1', l: 27, p: silindir(1.95, 27), zemin: BEYAZ, yz: YZ.boya, ic: [0.8, 26.4, 3.9], can: { r: 0.72, len: 1.5, R: [0.95], faz: 90 },
      boya: [halka(CIZGI, 0.05, 1.2, 9, 17, 26), yazi('ANTARES', '#26272b', 17.4, [-8, 172], 1.05, { dik: 1, kalin: 400, aralik: 1.8 }), { t: 'bant', c: '#dcddda', y: [1.2, 26], a: [58, 64] }] },
    { no: '2', l: 4.6, p: silindir(1.95, 4.6), zemin: BEYAZ, yz: YZ.boya, ic: [0.4, 4.4, 2.5], can: { r: 0.8, len: 1.2, y: 0.9 }, boya: [halka('#4a4d52', 0.12, 0.15), halka('#4a4d52', 0.08, 2.1, 2.7, 4.5)] },
    { no: 'F', l: 9.9, p: kaporta({ r: 1.95, l: 9.9, burun: 4.1, uc: 0.65 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.04, 6), bayrak('US', 3.9, [-8, 172], 2.7), dikis(9)] }],
};
export default [antares, falcon9, falconHeavy, atlas400(['atlasv401']), atlas400(['atlasv411'], [130]), atlas400(['atlasv421'], [90, 270]), atlas500(['atlasv501'], null, 58.3), atlas500(['atlasv511'], [130], 59.7), atlas500(['atlasv531'], [90, 210, 300], 60), atlas500(['atlasv541'], [60, 130, 240, 300], 60), atlas500(['atlasv551'], [60, 100, 150, 240, 300], 59.7), atlasN22,
  vulcan(['vulcancentaurvc2s'], [90, 270], 61.6), vulcan(['vulcancentaurvc4s'], [60, 120, 240, 300], 61.6), vulcan(['vulcancentaurvc6l'], [50, 90, 130, 230, 270, 310], 65.5), delta, sls, electron];
