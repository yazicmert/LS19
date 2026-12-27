// Japonya'nın roketleri: H-IIA (NASA'nın GPM fırlatmasındaki 23 numaralı aracın fotoğrafından okundu)
import { silindir, koniBurun, bant, halka, kiris, dik, yazi, bayrak, wiki, YZ, BEYAZ, SIYAH } from './sekil.js';

const KOPUK = '#d99a45', KOPUK_KOYU = '#b86f27', ASTAR = '#cfcf86', CIZGI = '#c0c4c6', YAZI = '#1d1d20', YUZ = [-20, 160];   // YUZ: yazıların baktığı iki yan

// itici kademeye beyaz çubuklarla bağlanır
const cubuk = (a0, a1) => ({ t: 'boru', yol: [[a0, 1.25, 1.6], [a1, 2, 11.6]], cap: 0.28, c: BEYAZ });
const srb = {
  r: 3.45, y: 1, l: 14.2, p: koniBurun({ r: 1.25, l: 14.2, koni: 2.6, r1: 0.45 }), zemin: BEYAZ, yz: YZ.boya, ic: [1.2, 11.4, 2.5], can: { r: 0.8, len: 1 },
  boya: [halka(CIZGI, 0.05, 1.2, 2.2, 11.6), bant('#dfe0dd', 1.2, 11.4, [86, 94])],
  ek: [cubuk(285, 262), cubuk(255, 278)],
};

const kopukBoya = [
  bant(ASTAR, 0, 2.1), halka(KOPUK_KOYU, 0.05, 2.1, 27.5), bant(KOPUK_KOYU, 8.9, 12.4, [15, 60]),
  bant(ASTAR, 19.6, 21.7), kiris('#b9b970', 19.6, 21.7, 60, 0.07),
];
const isaretler = [
  yazi('H-IIA', YAZI, 22.6, YUZ, 0.65), dik('NIPPON', YAZI, 15.2, YUZ, 0.75),
  { t: 'bant', c: '#f4f4f1', y: [18.1, 19.3], a: [-38, -2], tekrar: [0, 180] }, bayrak('JP', 18.7, YUZ, 1.1),
];
const birinci = {
  no: '1', l: 34.4, p: silindir(2, 34.4), zemin: KOPUK, yz: YZ.kopuk, ic: [0.4, 27.4, 4], can: { r: 0.95, len: 2.9 },
  boya: [...kopukBoya, bant(SIYAH, 27.6, 34.4, undefined, { yz: YZ.boya }), ...isaretler],
  ek: [{ t: 'kutu', a: 22, r: 1.95, y: [0.6, 27.6], w: 0.32, k: 0.2, c: '#dcd9b0' }, { t: 'kutu', a: 22, r: 1.95, y: [27.4, 28.6], w: 1.5, k: 0.3, c: BEYAZ }],
};
const ikinci = { no: '2', l: 3.3, p: silindir(2, 3.3), zemin: KOPUK, yz: YZ.kopuk, ic: [0, 3.2, 4], can: { r: 0.8, len: 2.4 }, boya: [halka(KOPUK_KOYU, 0.06, 0.15, 3.15)] };
const kaporta4S = {
  no: 'F', l: 12.1, p: koniBurun({ r: 2.035, l: 12.1, koni: 4.4, r1: 0.6 }), zemin: BEYAZ, yz: YZ.boya,
  boya: [halka(CIZGI, 0.05, 0.1, 7.7), { t: 'bant', c: CIZGI, y: [0, 11], a: [89.4, 90.6], tekrar: [0, 180] }],
};

const GPM = ['NASA photograph (Bill Ingalls), H-IIA F23 with GPM', 'https://commons.wikimedia.org/wiki/File:H_IIA_No._F23_with_GPM_on_its_way_to_the_launchpad.jpg'];
const hiia = (slug, aci) => ({ slugs: [slug], alt: 2.9, kaynak: [GPM, wiki('H-IIA', 'H-IIA')], yan: { aci, ...srb }, govde: [birinci, ikinci, kaporta4S] });
export default [hiia('hiia202', [90, 270]), hiia('hiia204', [60, 120, 240, 300])];
