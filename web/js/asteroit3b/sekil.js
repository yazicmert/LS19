// Asteroid şekilleri: ışık eğrisinden çıkarılan modeller (DAMIT; Ďurech, Sidorin, Kaasalainen 2010, CC BY 4.0) ve köşe normalleri. Yalnız dizilerle çalışır, çizicisi yoktur.
// Bu dosya web/js/asteroit3b/ ile site/lib/asteroit3b/ klasörlerinde bayt bayt aynıdır (sınama: test_asteroit3b.js).

// tampondaki şekil: ofsetten başlayarak int16[3·kose] (1/bolen yarıçap), uint16[3·ucgen] → { pos (yarıçap 1; dönme ekseni +Z), index }
export function sekilOku(tampon, ofset, kose, ucgen, bolen) {
  const son = ofset + 6 * kose, v = new Int16Array(tampon.slice(ofset, son)), index = new Uint16Array(tampon.slice(son, son + 6 * ucgen));
  return { pos: Float32Array.from(v, (x) => x / bolen), index };
}
// köşe normalleri: komşu üçgenlerin alanla ağırlıklı toplamı (boyu 1 değildir; gölgelendiriciler birim boya getirir)
export function normaller(pos, index) {
  const N = new Float32Array(pos.length);
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [3 * index[t], 3 * index[t + 1], 3 * index[t + 2]], u = [0, 1, 2].map((q) => pos[k + q] - pos[j + q]), v = [0, 1, 2].map((q) => pos[i + q] - pos[j + q]);
    [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].forEach((n, q) => { N[i + q] += n; N[j + q] += n; N[k + q] += n; });
  }
  return N;
}
