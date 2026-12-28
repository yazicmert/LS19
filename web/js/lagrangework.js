// Laboratuvar › Lagrange noktaları: halo yörüngesi ve uzun deney iş parçacığı. Hesap lagrange.js › haloOf ve runFrom'dadır (saf, test_lagrange.js sınar); burada yalnız
// ana iş parçacığının dışında koşturulur: bir üye 0,1–0,75 sn sürebilir (masaüstü; telefonda birkaç katı), kaydırıcı ve çizim donmasın.
// İleti: { id, spec } → { id, h } ya da { id, err }; { id, kos: { sys, mu, point, opts } } → { id, kos: deney sonucu ya da null }. Eski isteklerin yanıtlarını çağıran (lagrangeui.js) sıra numarasıyla atar.
import { haloOf, deneyKos, systemOf } from './lagrange.js';

onmessage = (e) => {
  const { id, spec, kos: k } = e.data;
  if (k) { let kos = null; try { kos = deneyKos(systemOf(k.sys, k.mu), k.point, k.opts); } catch (err) { console.error(err); } postMessage({ id, kos }); return; }
  try { postMessage({ id, h: haloOf(spec) }); } catch (err) { postMessage({ id, err: String((err && err.message) || err) }); }
};
