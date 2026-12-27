// Çin'in roketleri: ölçüler Commons'taki ölçekli çizimlerden ve fotoğraflardan, aracın yazılı boyuyla ölçeklenerek okundu
import { silindir, bant, halka, kiris, kafes, yazi, bayrak, wiki, YZ, BEYAZ } from './sekil.js';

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
export default [cz3b];
