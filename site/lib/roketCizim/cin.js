// Çin'in roketleri: ölçüler Commons'taki ölçekli çizimlerden ve fotoğraflardan, aracın yazılı boyuyla ölçeklenerek okundu
import { silindir, kaporta, bant, halka, kiris, kafes, damaSerit, yazi, bayrak, wiki, YZ, BEYAZ } from './sekil.js';

const LACIVERT = '#1c2444', CIZGI = '#c0c4c6', CIN = '中国航天';
const commons = (ne, dosya) => [`Wikimedia Commons, ${ne}`, `https://commons.wikimedia.org/wiki/File:${dosya}`];

// ——— CZ-3B: 3 m'lik üçüncü kademe, ondan geniş kaporta, yan iticilerde birer kanat ———
const cz3Yan = (aci) => ({
  aci, r: 3.03, y: 1.3, l: 15.4, p: [[1.125, 0], [1.125, 12.5], [0.5, 14.8], [0.36, 15.2], [0, 15.4]], zemin: BEYAZ, yz: YZ.boya, ic: [1.6, 12.2, 2.25], can: { r: 0.45, len: 1 },
  boya: [bant(LACIVERT, 1.05, 1.35), bant(LACIVERT, 12.15, 12.5), halka(CIZGI, 0.05, 2.7, 6.8, 8.3)], ek: [{ t: 'kanat', a: 90, p: [[1.1, 0], [2.5, 0], [2.5, 0.9], [1.1, 2.2]], k: 0.12, c: BEYAZ }],
});
const cz3b = {
  slugs: ['changzheng3b'], kaynak: [commons('CZ-3B rendering', 'CZ-3B_rendering.jpg'), wiki('Long March 3B', 'Long_March_3B')], alt: 1, yan: cz3Yan([0, 90, 180, 270]),
  govde: [
    { no: '1', l: 23.8, p: silindir(1.675, 23.8), zemin: BEYAZ, yz: YZ.boya, ic: [0.6, 22.2, 3.35], can: { r: 0.5, len: 1, R: [0.85], faz: 45 },
      boya: [halka(CIZGI, 0.05, 2.6, 12.9), yazi(CIN, LACIVERT, 19.3, [0, 180], 0.9, { dik: 1, aralik: 1.6 }), bant(LACIVERT, 22.35, 22.7), bant('#3a3c42', 22.7, 23.8), kafes(BEYAZ, 22.7, 23.8, 14, 0.13, 0.08)] },
    { no: '2', l: 9.5, p: silindir(1.675, 9.5), zemin: BEYAZ, yz: YZ.boya, ic: [1, 9.1, 3.35], can: { r: 0.6, len: 1.2, y: 0.3 }, boya: [halka(CIZGI, 0.05, 0.1, 3.7, 5.7, 7.4), yazi('CZ-3B', LACIVERT, 4.8, [0, 180], 0.85, { kalin: 500 }), bant(LACIVERT, 9.2, 9.5)] },
    { no: '3', l: 12.5, p: [[1.675, 0], [1.5, 3.8], [1.5, 12.5]], zemin: BEYAZ, yz: YZ.boya, ic: [4, 12.2, 3], can: { r: 0.5, len: 1.4, R: [0.6], y: 1.6, faz: 90 }, boya: [kiris('#d3d5d4', 0.1, 3.7, 60, 0.05), halka(CIZGI, 0.12, 3.9), bant(LACIVERT, 12.2, 12.5)] },
    { no: 'F', l: 9.8, p: [[1.5, 0], [2.1, 1.5], [2.1, 6], [1.63, 7.65], [0.98, 9.15], [0.72, 9.5], [0.35, 9.73], [0, 9.8]], zemin: BEYAZ, yz: YZ.boya, boya: [kiris('#d0d2d1', 0.1, 1.4, 60, 0.05), halka(CIZGI, 0.07, 1.5, 6, 7.65), bayrak('CN', 3.65, [0, 180], 2.9)] }],
};

// ——— CZ-2F: insanlı uçuş; kurtarma kulesi ve kaportanın dört ızgaralı dengeleyicisi ———
const KIRMIZI = '#b3262c', KESTANE = '#5b1f22', KOSELER = [45, 135, 225, 315], ALTIN = '#b8952f';
const kose = (y) => ({ t: 'bant', c: LACIVERT, y: [y - 0.2, y + 0.2], a: [-4, 4], tekrar: [38, 142, 218, 322] });
const kule = [
  { t: 'donel', a: 0, r: 0, y: 12.2, p: [[0.4, 0], [0.4, 3.9], [0.22, 5], [0.22, 5.9], [0.2, 6], [0.2, 6.6], [0.05, 7.05], [0, 7.05]], c: BEYAZ },
  { t: 'donel', a: KOSELER, r: 0.62, y: 15.15, egim: -28, p: [[0.27, 0], [0.12, 0.6], [0.12, 1.1]], c: KESTANE },
  { t: 'donel', a: KOSELER, r: 0.32, y: 17.15, egim: -20, p: [[0.12, 0], [0.06, 0.3]], c: KESTANE },
  { t: 'kutu', a: [0, 90, 180, 270], r: 1.76, y: [4.7, 6.5], w: 1.6, k: 0.3, c: BEYAZ },
  { t: 'kutu', a: [0, 90, 180, 270], r: 2.02, y: [4.8, 6.4], w: 1.35, k: 0.08, c: '#9da1a4' },
];
const cz2f = {
  slugs: ['changzheng2f'], kaynak: [commons('CZ-2F rendering', 'CZ-2F_rendering.jpg'), wiki('Long March 2F', 'Long_March_2F')], alt: 1,
  yan: { aci: KOSELER, r: 3.03, y: 1.4, l: 15.2, p: [[1.125, 0], [1.125, 12.4], [0.55, 14.6], [0.36, 15], [0, 15.2]], zemin: BEYAZ, yz: YZ.boya, ic: [1.4, 12.2, 2.25], can: { r: 0.45, len: 1 },
    boya: [bant(LACIVERT, 0, 0.95), bant(LACIVERT, 12.1, 12.4), halka(CIZGI, 0.05, 2.7, 6.8, 8.3), damaSerit(KIRMIZI, 1.4, 12, [50, 130], 14, 34)], ek: [{ t: 'kanat', a: 90, p: [[1.1, 0], [1.75, 0], [1.75, 1.2], [1.1, 2]], k: 0.12, c: BEYAZ }] },
  govde: [
    { no: '1', l: 21.9, p: silindir(1.675, 21.9), zemin: BEYAZ, yz: YZ.boya, ic: [0.6, 21, 3.35], can: { r: 0.5, len: 1, R: [0.85], faz: 45 }, boya: [bant('#c98a2c', 0, 0.35), halka(CIZGI, 0.05, 2.6, 13), yazi('CZ-2F', LACIVERT, 16.7, [0, 180], 0.85, { dik: 1, kalin: 400 }), kose(21.7)] },
    { no: '2', l: 16.2, p: silindir(1.675, 16.2), zemin: BEYAZ, yz: YZ.boya, ic: [1.4, 11.2, 3.35], can: { r: 0.6, len: 1.2, y: 0.6 },
      boya: [{ t: 'serit', c: '#4d4f55', y: [0.15, 0.5], n: 48, g: 3, k: 0 }, { t: 'serit', c: '#6c6f74', y: [0.7, 1.1], n: 28, g: 2.5, k: 0 }, halka(CIZGI, 0.05, 5.6, 9.8), yazi(CIN, LACIVERT, 5.6, [0, 180], 1.3, { dik: 1, aralik: 1.5 }), kose(11.6), damaSerit(KIRMIZI, 11.8, 15.9, [38, 142, 218, 322], 10, 14), kose(16), yazi('神箭', ALTIN, 13.4, [0, 180], 1, { dik: 1, aralik: 1.7 })] },
    { no: 'F', l: 19.25, p: [[1.675, 0], [1.9, 1.5], [1.9, 4.1], [1.76, 4.4], [1.76, 9.2], [1.13, 11.3], [0.4, 12.2]], zemin: BEYAZ, yz: YZ.boya, boya: [kiris('#d0d2d1', 0.1, 1.4, 60, 0.05), halka(CIZGI, 0.06, 1.5, 4.4, 7.5), bayrak('CN', 2.9, [0, 180], 1.9), bant(LACIVERT, 8.7, 9.2), halka(CIZGI, 0.05, 11.3)], ek: kule }],
};

// ——— CZ-5: 5 m'lik çekirdek, burnu çekirdeğe yatık dört yan itici ———
const cz5 = {
  slugs: ['changzheng5'], kaynak: [commons('photograph, Long March 5 rolling out', 'Long_March_5_rolling_out_at_WSLS.jpg'), wiki('Long March 5', 'Long_March_5')], alt: 0.9,
  yan: { aci: KOSELER, r: 4.3, y: 0.9, l: 27.6, yatik: [23.1, 1.1], p: [[1.675, 0], [1.675, 23.1], [0.6, 27.2], [0.4, 27.5], [0, 27.6]], zemin: '#e4ebe7', yz: YZ.boya, ic: [1.4, 22.8, 3.35], can: { r: 0.5, len: 0.9, R: [0.72] },
    boya: [halka(CIZGI, 0.06, 0.1, 4.9, 23.1), bant('#9aa1a6', 5.9, 7.1), damaSerit(KIRMIZI, 7.3, 12.6, [50, 130], 12, 14), damaSerit(KIRMIZI, 15.4, 22.6, [50, 130], 12, 18), yazi('CZ-5', LACIVERT, 14, [50, 130], 0.7, { yan: 1, kalin: 500 })],
    ek: [{ t: 'kanat', a: 90, p: [[1.6, 0], [4.1, 0], [4.1, 0.8], [1.6, 3.8]], k: 0.16, c: '#e4ebe7' }] },
  govde: [
    { no: '1', l: 33.2, p: silindir(2.5, 33.2), zemin: '#f0f1ee', yz: YZ.boya, ic: [0.6, 30, 5], can: { r: 0.72, len: 0.9, R: [1.1], faz: 90 }, boya: [halka(CIZGI, 0.07, 1.4, 29.6), kiris('#dcdedb', 30, 33, 60, 0.06), halka('#8d9196', 0.1, 33.1)] },
    { no: '2', l: 11, p: silindir(2.5, 11), zemin: '#f0f1ee', yz: YZ.boya, ic: [1, 10.6, 5], can: { r: 0.6, len: 1.8, R: [0.8], y: 1.6, faz: 90 }, boya: [halka(CIZGI, 0.07, 5.3), halka('#b28a86', 0.09, 10.9), yazi(CIN, LACIVERT, 5.4, [0, 180], 1.15, { dik: 1, aralik: 1.55 })] },
    { no: 'F', l: 12.3, p: kaporta({ r: 2.6, r0: 2.5, h0: 0.1, l: 12.3, burun: 6, uc: 0.6 }), zemin: '#f3f4f2', yz: YZ.boya, boya: [halka('#b28a86', 0.09, 2.6), bayrak('CN', 5.4, [0, 180], 2.3)] }],
};

// ——— CZ-7 ———
const cz7 = {
  slugs: ['changzheng7'], kaynak: [commons('photograph, Long March 7 Y6 on its way to the pad', 'Long_March_7_Y6.jpg'), wiki('Long March 7', 'Long_March_7')], alt: 0.9,
  yan: { aci: KOSELER, r: 2.95, y: 0.9, l: 26.8, p: [[1.125, 0], [1.125, 23.4], [0.5, 26.1], [0.33, 26.6], [0, 26.8]], zemin: '#e6ebf2', yz: YZ.boya, ic: [1.2, 23, 2.25], can: { r: 0.5, len: 0.9 },
    boya: [bant(LACIVERT, 0, 0.7), bant(LACIVERT, 23.15, 23.4), halka(CIZGI, 0.05, 3.8, 11.6), damaSerit(KIRMIZI, 2.4, 23, [50, 130], 14, 60)], ek: [{ t: 'kanat', a: 90, p: [[1.1, 0], [2, 0], [2, 0.6], [1.1, 2.2]], k: 0.12, c: '#e6ebf2' }] },
  govde: [
    { no: '1', l: 28, p: silindir(1.675, 28), zemin: '#e6ebf2', yz: YZ.boya, ic: [0.6, 25, 3.35], can: { r: 0.5, len: 0.9, R: [0.75], faz: 90 }, boya: [halka(CIZGI, 0.06, 11, 27.9), bant(LACIVERT, 23.3, 23.7), kiris('#cfd6de', 25.4, 27.6, 40, 0.06), yazi('CZ-7', LACIVERT, 17, [0, 180], 1.15, { dik: 1, kalin: 500, aralik: 1.5 })] },
    { no: '2', l: 11.5, p: silindir(1.675, 11.5), zemin: '#eef0f3', yz: YZ.boya, ic: [1, 11.2, 3.35], can: { r: 0.32, len: 0.9, R: [0.8], y: 1.4, faz: 45 }, boya: [halka(CIZGI, 0.06, 0.1, 2.6, 4.4), yazi(CIN, LACIVERT, 7.1, [0, 180], 0.95, { dik: 1, aralik: 1.35 }), kose(11.3)] },
    { no: 'F', l: 12.7, p: kaporta({ r: 2.1, r0: 1.675, h0: 1.5, l: 12.7, burun: 4.3, uc: 0.7 }), zemin: BEYAZ, yz: YZ.boya, boya: [halka(CIZGI, 0.06, 1.5), bant(LACIVERT, 8.7, 9.1), bayrak('CN', 6.4, [0, 180], 2.5)] }],
};
export default [cz3b, cz2f, cz5, cz7];
