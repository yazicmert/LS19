// Atmosfer yoğunluğu: NRL MSIS 2.1 küresel ortalama tablosu (msis_data.js) ve mevsim düzeltmesi (msis_mevsim.js); yörünge bozunması hesabı (impact.js) kullanır.
//
// Küresel ortalama yoğunluğun ln ρ(h; F10.7, Ap) tablosu. Bir (F10.7, Ap) için 60–1000 km'lik "sütun" çift doğrusal aradeğerlemeyle kurulur (F10.7 ve Ap'de doğrusal,
// ln ρ üzerinde); sütun içinde h'de doğrusal (10 km'lik dilimlerde üstel). Tablo dışında uç dilimlerin eğimiyle dışdeğerlenir.
import MSIS from './msis_data.js';
import MEV from './msis_mevsim.js';
import { solarF107, solarAp } from './impactsolar.js';

const MS_N = MSIS.n, MS_F = MSIS.f107, MS_A = MSIS.ap, F_MEAN = 140, AP_MEAN = 15;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// artan g dizisinde x'in dilimi ve dilim içindeki oranı (0–1)
function bracket(g, x) {
  let i = 0;
  while (i < g.length - 2 && x > g[i + 1]) i++;
  return [i, clamp((x - g[i]) / (g[i + 1] - g[i]), 0, 1)];
}
// önbellek: dolunca boşaltılır
function remember(cache, limit, key, c) {
  if (cache.size > limit) cache.clear();
  cache.set(key, c);
  return c;
}

// doy: yılın günü (0–365; -1 = mevsim ortalaması). Mevsim düzeltmesi (msis_mevsim.js) F10.7'de ve yılın gününde doğrusal, 20 km'lik ızgaradan h'de doğrusal eklenir.
// Taban sütun (F10.7, Ap) ve mevsim sütunu (F10.7 1 sfu'ya yuvarlanmış, gün) ayrı önbelleklenir; toplamları ucuzdur.
// Sütun F10.7 ve Ap'nin 0,25'lik ızgaradaki değerinden kurulur (column): önbellek anahtarı da odur. Eskiden kovaya ilk düşen tam değerden kuruluyordu;
// sonuç, ondan önce hangi cisimlerin hesaplandığına bağlı kalıyordu (aynı uydu için ömürde ~10⁻³'e varan fark: bilgi kartı ile Çarpma riski listesi
// ayrı iş parçacıklarında hesaplandığından ayrışabiliyordu). Izgara aralığı (0,25 sfu, 0,25 Ap) aylık değerlerin belirsizliğinden çok küçük.
const colCache = new Map(), seasCache = new Map(), sumCache = new Map();

function baseColumn(F, A) {
  const key = Math.round(F * 4) * 4096 + Math.round(A * 4), hit = colCache.get(key);
  if (hit) return hit;
  const [i, u] = bracket(MS_F, F), [j, v] = bracket(MS_A, A), R = (fi, aj) => MSIS.lnrho[fi * MS_A.length + aj];
  const r00 = R(i, j), r10 = R(i + 1, j), r01 = R(i, j + 1), r11 = R(i + 1, j + 1), c = new Float64Array(MS_N);
  for (let k = 0; k < MS_N; k++) c[k] = (1 - u) * (1 - v) * r00[k] + u * (1 - v) * r10[k] + (1 - u) * v * r01[k] + u * v * r11[k];
  return remember(colCache, 8000, key, c);
}

function seasonColumn(F, doy) {
  const Fr = Math.round(F), key = Fr * 400 + doy, hit = seasCache.get(key);
  if (hit) return hit;
  const ND = MEV.nd, NH = MEV.nh, x = ((doy + 0.5) / 365.25) * ND - 0.5, d0 = Math.floor(x), w = x - d0, [fi, fu] = bracket(MEV.f107, Fr);
  const D = (ff, kk, hh) => MEV.d[(ff * ND + kk) * NH + hh];
  const fBins = [[fi, 1 - fu], [fi + 1, fu]], dayBins = [[(d0 + ND) % ND, 1 - w], [(d0 + 1) % ND, w]];
  const c = new Float64Array(MS_N);
  for (let k = 0; k < MS_N; k++) {
    const y = (MSIS.h0 + k * MSIS.dh - MEV.h0) / MEV.dh, h0 = clamp(Math.floor(y), 0, NH - 2), s = clamp(y - h0, 0, 1);
    let acc = 0;
    for (const [ff, wf] of fBins) for (const [kk, wk] of dayBins) acc += wf * wk * ((1 - s) * D(ff, kk, h0) + s * D(ff, kk, h0 + 1));
    c[k] = acc / 1000;
  }
  return remember(seasCache, 20000, key, c);
}

// taban + mevsim; fk, ak: F10.7 ve Ap'nin 0,25'lik ızgaradaki sırası
function seasonalColumn(fk, ak, doy) {
  const key = (fk * 4096 + ak) * 400 + doy, hit = sumCache.get(key);
  if (hit) return hit;
  const base = baseColumn(fk / 4, ak / 4), sc = seasonColumn(fk / 4, doy), c = new Float64Array(MS_N);
  for (let k = 0; k < MS_N; k++) c[k] = base[k] + sc[k];
  return remember(sumCache, 20000, key, c);
}

// son çağrı akılda: tümleyici ardışık adımlarda çoğunlukla aynı sütunu ister (aynı yuvarlanmış F10.7, Ap ve gün); büyük sayı anahtarlı iki Map araması atlanır
let lastFk = NaN, lastAk = NaN, lastDoy = NaN, lastCol = null;
export function column(f107, ap, doy = -1) {
  const fk = Math.round(clamp(f107, MS_F[0], MS_F[MS_F.length - 1]) * 4), ak = Math.round(clamp(ap, MS_A[0], MS_A[MS_A.length - 1]) * 4);
  if (fk === lastFk && ak === lastAk && doy === lastDoy) return lastCol;
  lastCol = doy >= 0 ? seasonalColumn(fk, ak, doy) : baseColumn(fk / 4, ak / 4);
  lastFk = fk; lastAk = ak; lastDoy = doy;
  return lastCol;
}

// yılın günü (0–365, UTC)
// (son yılın sınırları önbellekte: tümleyici aynı yıl içinde binlerce kez sorar; sonuç Date ile hesaplananın aynısı)
let doyY0 = 0, doyY1 = -1;
function doyOf(ms) {
  if (!(ms >= doyY0 && ms < doyY1)) {
    const y = new Date(ms).getUTCFullYear();
    doyY0 = Date.UTC(y, 0, 1); doyY1 = Date.UTC(y + 1, 0, 1);
  }
  return Math.floor((ms - doyY0) / 864e5);
}

export const COL_MEAN = column(F_MEAN, AP_MEAN);
// h irtifasının (km) sütundaki dilimi ve ln yoğunluğu
const slot = (x) => clamp(Math.floor(x), 0, MS_N - 2);
export function lnAt(c, h) {
  const x = (h - MSIS.h0) / MSIS.dh, k = slot(x);
  return c[k] + (c[k + 1] - c[k]) * (x - k);
}
// yerel ölçek yüksekliği (km)
export function scaleAt(c, h) {
  const k = slot((h - MSIS.h0) / MSIS.dh);
  return MSIS.dh / Math.max(1e-6, c[k] - c[k + 1]);
}
// t anındaki atmosfer sütunu: Güneş aktivitesi açıksa o ayın F10.7 ve Ap'si (tablo ya da ortalama çevrim), kapalıysa ortalama aktivite
export const colAt = (ms, solar, season = true) => (solar ? column(solarF107(ms), solarAp(ms), season ? doyOf(ms) : -1) : COL_MEAN);

// küresel ortalama yoğunluk (kg/m³); varsayılan ortalama Güneş aktivitesi; ms verilirse o günün mevsim (yarı yıllık) değişimiyle
export const atmosphereDensity = (hKm, f107 = F_MEAN, ap = AP_MEAN, ms = null) => Math.exp(lnAt(column(f107, ap, ms == null ? -1 : doyOf(ms)), hKm));
// ortalama aktiviteye göre yoğunluk çarpanı (sınama ve belge için)
export const solarDensityFactor = (hKm, f107, ap = AP_MEAN) => Math.exp(lnAt(column(f107, ap), hKm) - lnAt(COL_MEAN, hKm));
