// Uydunun gökyüzündeki parlaklığı (kadir), kestirim: çıplak göz sözü yalnız buna göre verilir.
//   Standart kadir: 1000 km uzaklık, yarı aydınlık uydu (evre açısı 90°).
//   · Ailenin yayımlanmış ortalaması varsa o (1000 km'ye indirgenmiş gözlem ortalamaları, Mallama ve ark.). Starlink internet uyduları 7,22 ve telefona doğrudan
//     (DTC) olanların parlaklık azaltıldıktan sonraki ortalaması 6,47: arXiv 2502.03651. OneWeb, Amazon ve Qianfan değerleri (arXiv 2203.05513, 2601.07708,
//     2505.07194) makalenin kendisinden doğrulanmadı;
//   · yoksa kayıtlı boyuttan: dağınık yansıtan küre, etkin alan × yansıtma = 0,04 · boyut² (boyutun karesinin beşte biri dolu, albedo 0,2);
//   · boyutu da bilinmiyorsa null: görünür denmez, "bilinmiyor" denir.
//   Anlık kadir: standart + 5·log10(uzaklık/1000) − 2,5·log10(evre). Parlamalar ve ufuktaki hava sönümü hesapta yoktur; belirsizlik ±1–2 kadir.
import { modelFor } from './satcatalog.js';
import { FAMILIES, familyOf } from './satfamilies.js';

export const GOZ_SINIRI = 6;                                // karanlık gökyüzünde çıplak gözle seçilen en sönük kadir
const GUNES = -26.74, DOLULUK = 0.04;
export const evre = (fi) => Math.sin(fi) + (Math.PI - fi) * Math.cos(fi);      // dağınık yansıtan küre, 90°'de 1
export const boyuttanKadir = (m) => GUNES - 2.5 * Math.log10(DOLULUK * m * m * 2 / (3 * Math.PI ** 2) / 1e12);
// o: GP kaydı (NORAD_CAT_ID, OBJECT_NAME, MEAN_MOTION, ECCENTRICITY) → standart kadir ya da null (bilinmiyor)
export function standartKadir(o) {
  if (!o) return null;
  const n = o.OBJECT_NAME || '', m = modelFor(o.NORAD_CAT_ID, n, +o.MEAN_MOTION);
  if (m) return m.bom ? null : boyuttanKadir(m.size);       // bom: boyut ince tel ya da direk açıklığı, gövde değil
  if (/^STARLINK-11\d{3}\b/.test(n) || /^STARLINK.*DTC/.test(n)) return 6.5;            // telefona doğrudan (DTC): daha alçakta ve öteki v2 mini'lerden parlak
  if (/^QIANFAN/.test(n)) return 5.2;
  if (/^(SPACEMOBILE|BLUEWALKER|BLUEBIRD)/.test(n)) return null;                         // dev anten yüzeyi: sınıfının (küçük uydu) ölçüsü geçerli değil
  const f = FAMILIES[familyOf(o)];
  return f.kadir != null ? f.kadir : f.olcu ? boyuttanKadir(f.olcu) : null;
}
// p, g, s: uydu, gözlemci ve Güneş'in konumu (km, aynı eksenlerde)
export function kadir(std, p, g, s) {
  const a = [g[0] - p[0], g[1] - p[1], g[2] - p[2]], b = [s[0] - p[0], s[1] - p[1], s[2] - p[2]], ra = Math.hypot(...a);
  const fi = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (ra * Math.hypot(...b)))));
  return std + 5 * Math.log10(ra / 1000) - 2.5 * Math.log10(Math.max(1e-6, evre(fi)));
}
