// Avrupa roketleri: Ariane 5 (NASA'nın Webb fotoğraflarından, itici boyu 31,6 m ölçek alınarak) ve Ariane 6
import { silindir, kaporta, bant, halka, kiris, bayrak, wiki, nasaFoto, YZ } from './sekil.js';

const AK = '#f0f0ec', KREM = '#e9e6da', TANK = '#cfd8d9', CIZGI = '#b4b8b9', KOYU = '#5b5a55';

// iticide ülke bayrakları ikişer sütun dizilir; yalnız fotoğrafta okunup çizimi olanlar konur
const ariane5 = {
  slugs: ['ariane5ecaplus'],
  kaynak: [nasaFoto('Ariane 5 with Webb rolling to the pad', 'NHQ202112230006'), nasaFoto('Ariane 5 from the side', 'NHQ202112230005'), wiki('Ariane 5', 'Ariane_5')],
  alt: 6.4,
  yan: { aci: [90, 270], r: 4.35, y: 0.6, l: 31.4, p: [[1.72, 0], [1.6, 0.8], [1.53, 5.4], [1.53, 26.6], [0.62, 30.6], [0.42, 31.2], [0, 31.4]], zemin: AK, yz: YZ.boya, ic: [2, 26.4, 3.06], can: { r: 1.3, len: 0.6, y: 0.6 },
    boya: [halka(KOYU, 0.12, 12.3, 23.2), halka(CIZGI, 0.06, 0.8, 5.4, 26, 26.6), bayrak('FR', 24.7, [0, 180], 0.7), bayrak('IT', 19, [0, 180], 0.7), { t: 'bant', c: '#dcdcd6', y: [0.8, 26.4], a: [86, 94] }],
    ek: [{ t: 'kutu', a: 270, r: 1.45, y: [27, 29.6], w: 0.5, k: 0.75, c: AK }] },
  govde: [
    { no: '1', l: 26.4, p: [[1.9, 0], [2.73, 1.2], [2.73, 26.4]], zemin: KREM, yz: YZ.boya, ic: [1.3, 23, 5.46], can: { r: 1.05, len: 3.4 },
      boya: [bant(TANK, 1.3, 22.8, undefined, { yz: YZ.mat }), kiris('#c3cdce', 1.3, 22.8, 36, 0.03), halka('#c0c9ca', 0.04, 3.9, 6.6, 9.3, 12, 14.7, 17.4, 20.1), halka(CIZGI, 0.07, 1.2, 22.8), bant('#d9d6c8', 1.3, 26, [86, 94])] },
    { no: '2', l: 6.2, p: silindir(2.73, 6.2), zemin: KREM, yz: YZ.boya, can: { r: 0.5, len: 1.5, y: 1.5 }, ic: [0.6, 6, 5.4], boya: [halka(CIZGI, 0.08, 0.05, 2.9), bant(TANK, 3.1, 5.2), halka('#8d9091', 0.09, 6.05)], ek: [{ t: 'kutu', a: 90, r: 2.65, y: [2.9, 4.3], w: 0.9, k: 0.35, c: AK }, { t: 'kutu', a: 270, r: 2.65, y: [2.9, 4.3], w: 0.9, k: 0.35, c: AK }] },
    { no: 'F', l: 18, p: kaporta({ r: 2.7, l: 18, burun: 9.4, uc: 0.8 }), zemin: '#f3f4f3', yz: YZ.boya, boya: [halka(CIZGI, 0.05, 4.6), { t: 'bant', c: CIZGI, y: [0, 17], a: [89.4, 90.6], tekrar: [0, 180] }] }],
};

// Ariane 6: sayfanın yazdığı 60 m, ESA'nın yazdığı 20 m'lik uzun kaportanın boyu
const ariane6 = (slugs, aci) => ({
  slugs, alt: 2.4,
  kaynak: [['ESA, Ariane 6', 'https://www.esa.int/Enabling_Support/Space_Transportation/Launch_vehicles/Ariane_6_overview'], ['Photograph, Ariane 6 on the pad', 'https://commons.wikimedia.org/wiki/File:Ariane_6_on_pad.jpg'], wiki('Ariane 6', 'Ariane_6')],
  yan: { aci, r: 4.45, y: 0.6, l: 21.5, p: [[1.75, 0], [1.7, 0.9], [1.7, 14.4], [0.5, 20.8], [0.3, 21.4], [0, 21.5]], zemin: KREM, yz: YZ.boya, ic: [1, 13.8, 3.4], can: { r: 1.15, len: 0.6 }, boya: [halka(CIZGI, 0.07, 0.9, 13.8, 14.4)], ek: [{ t: 'kutu', a: 270, r: 1.62, y: [12.2, 12.6], w: 0.35, k: 0.3, c: KOYU }] },
  govde: [
    { no: '1', l: 27, p: silindir(2.7, 27), zemin: '#dfe1dc', yz: YZ.boya, ic: [0.4, 25, 5.4], can: { r: 1.05, len: 2.4 },
      boya: [bant('#cdd2d0', 0.8, 20.4, undefined, { yz: YZ.mat }), halka(CIZGI, 0.08, 0.8, 20.4, 22.2, 26.4), bant('#e8e6dc', 1, 25.5, [-7, 7])], ek: [{ t: 'kutu', a: 0, r: 2.66, y: [1, 25.4], w: 0.45, k: 0.14, c: KREM }] },
    { no: '2', l: 11, p: silindir(2.7, 11), zemin: '#dcdfdb', yz: YZ.boya, can: { r: 0.9, len: 2.4, y: 2.4 }, ic: [2.4, 10.6, 5.4], boya: [halka(CIZGI, 0.09, 0.05, 6.8, 9.6, 10.9), bant('#c9cdca', 6.9, 10.8, undefined, { yz: YZ.mat })], ek: [{ t: 'kutu', a: 335, r: 2.66, y: [3.6, 6.7], w: 0.3, k: 0.12, c: KREM }] },
    { no: 'F', l: 20, p: kaporta({ r: 2.7, l: 20, burun: 7.8, uc: 0.6 }), zemin: '#f1f1ed', yz: YZ.boya, boya: [halka(CIZGI, 0.05, 0.1), { t: 'bant', c: CIZGI, y: [0, 19], a: [89.4, 90.6], tekrar: [0, 180] }] }],
});
// Vega: soldan sağa bakınca bir yanında boydan boya mavi şerit (Sentinel-2A'yı taşıyan aracın fotoğrafı; tepeye doğru kısalma düzeltildi)
const MAVI = '#1f3d98', maviSerit = (y0, y1) => bant(MAVI, y0, y1, [-72, -54]), vegaHalka = (...y) => halka('#a9aa9f', 0.1, ...y);
const vega = {
  slugs: ['vega'], alt: 0.6, kaynak: [['Photograph, Vega with Sentinel-2 on the pad', 'https://commons.wikimedia.org/wiki/File:Vega_and_Sentinel-2_ready_and_waiting_on_the_launch_pad.jpg'], wiki('Vega', 'Vega_(rocket)')],
  govde: [
    { no: '1', l: 12.3, p: [[1.5, 0], [1.5, 10.4], [1.42, 10.5], [0.95, 12.3]], zemin: AK, yz: YZ.boya, ic: [0.8, 10, 3], can: { r: 0.95, len: 0.6 }, boya: [maviSerit(0, 12.3), vegaHalka(1, 10.4, 12.25)] },
    { no: '2', l: 5.5, p: silindir(0.95, 5.5), zemin: AK, yz: YZ.boya, ic: [0.2, 5.2, 1.9], can: { r: 0.55, len: 1.2, y: 0.4 }, boya: [maviSerit(0.1, 5.4), vegaHalka(5.45)] },
    { no: '3', l: 3.1, p: silindir(0.95, 3.1), zemin: AK, yz: YZ.boya, ic: [1.2, 3, 1.9], can: { r: 0.5, len: 1.1, y: 1.3 }, boya: [vegaHalka(1.4, 3.05)] },
    { no: '4', l: 1.2, p: silindir(0.98, 1.2), zemin: AK, yz: YZ.boya, can: { r: 0.18, len: 0.4, y: 0.2 }, boya: [vegaHalka(0.6)] },
    { no: 'F', l: 7.8, p: kaporta({ r: 1.3, r0: 0.98, h0: 1, l: 7.8, burun: 4.6, uc: 0.25 }), zemin: '#f3f4f3', yz: YZ.boya, boya: [vegaHalka(0.05), halka(CIZGI, 0.03, 3.2)] }],
};
// Vega-C (Musée de l'Air'deki model; boylar ESA ve Wikipedia'dan). Modeldeki kurum amblemleri çizilmedi
const vegac = {
  slugs: ['vegac'], alt: 0.8, kaynak: [['Photograph of a Vega-C model', 'https://commons.wikimedia.org/wiki/File:Maquette_Vega_C_DSC_0020.JPG'], ['ESA, Vega-C', 'https://www.esa.int/Enabling_Support/Space_Transportation/Launch_vehicles/Vega-C'], wiki('Vega C', 'Vega_C')],
  govde: [
    { no: '1', l: 15.4, p: [[1.7, 0], [1.7, 12.9], [1.55, 13.1], [1.55, 13.7], [1.15, 15.4]], zemin: KREM, yz: YZ.boya, ic: [1.6, 12.4, 3.4], can: { r: 1, len: 0.8 }, boya: [halka(CIZGI, 0.05, 0.2, 1.5, 1.7, 1.9, 12.8, 13.8, 15.3)], ek: [{ t: 'kutu', a: 315, r: 1.68, y: [0.2, 12.8], w: 0.3, k: 0.12, c: KREM }, { t: 'kutu', a: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], r: 1.55, y: [13.2, 13.6], w: 0.4, k: 0.2, c: AK }] },
    { no: '2', l: 7.5, p: [[1.15, 0], [1.15, 5.5], [0.95, 7.5]], zemin: KREM, yz: YZ.boya, ic: [0.4, 5.3, 2.3], can: { r: 0.65, len: 1.2, y: 0.4 }, boya: [halka(CIZGI, 0.05, 0.1, 1.1, 4.6, 5.5, 7.4)], ek: [{ t: 'kutu', a: 315, r: 1.12, y: [0, 5.6], w: 0.25, k: 0.12, c: KREM }] },
    { no: '3', l: 2.2, p: silindir(0.95, 2.2), zemin: KREM, yz: YZ.boya, ic: [0.1, 2.1, 1.9], can: { r: 0.5, len: 1 }, boya: [halka(CIZGI, 0.05, 2.1)], ek: [{ t: 'kutu', a: 315, r: 0.93, y: [0, 2.1], w: 0.22, k: 0.12, c: KREM }] },
    { no: '4', l: 1.2, p: silindir(0.95, 1.2), zemin: KREM, yz: YZ.boya, can: { r: 0.18, len: 0.4 }, boya: [halka(CIZGI, 0.05, 1.1)] },
    { no: 'F', l: 8.9, p: kaporta({ r: 1.65, r0: 0.95, h0: 1.7, l: 8.9, burun: 4.3, uc: 0.4 }), zemin: '#f1f1ed', yz: YZ.boya, boya: [halka(CIZGI, 0.04, 1.7)] }],
};
export default [vega, vegac, ariane5, ariane6(['ariane62'], [90, 270]), ariane6(['ariane64'], [55, 125, 235, 305])];
