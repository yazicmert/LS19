// 4) Lagrange noktasında kalma: sitedeki "düzenli düzeltme" deneyi binlerce tohumla koşar, sonuç kâğıt üzerindeki kuramla karşılaştırılır. Veri indirmek gerekmez.
import { parentPort, isMainThread } from 'node:worker_threads';
import { SYSTEMS, runKept, tutKuram, points } from '../web/js/lagrange.js';
import { quantile } from '../web/js/mcstats.js';
import { baslik, satir, bitir, say, sec, gbs, paylas, cekirdek } from './ortak.mjs';

const YIL = 365.25;
// sistem, nokta, ölçüm hatası (km, m/s), düzeltme aralığı (gün), süre (gün)
const DENEY = [['se', 'L2', 1, 1e-3, 21, 10 * YIL], ['em', 'L1', 1, 1e-2, 1.5, YIL], ['em', 'L2', 1, 1e-2, 1.5, YIL]];

// Bağımsız kuram. Noktanın çevresindeki küçük sapma δ' = A·δ ile yürür. Çözüm uzun süre taşınınca yalnız büyüyen kip kalır: geçiş matrisi Φ → e^(λτ)·r·lᵀ.
// λ ve l buradan okunur (sitedeki kapalı formül kullanılmaz). Ölçüm hatası ε, her düzeltmede b = ε_yeni − e^(λh)·ε_eski bırakır (Gauss):
//   ortalama |b| = √(2/π)·σ·√(1 + e^(2λh)); ardışık b'ler ρ = −e^(λh)/(1 + e^(2λh)) ile bağıntılıdır → n düzeltmenin ortalamasının dağılımı.
function kuram(S, id, km, ms, gun, sure) {
  const mu = S.mu, F = (x) => x - (1 - mu) * (x + mu) / Math.abs(x + mu) ** 3 - mu * (x - 1 + mu) / Math.abs(x - 1 + mu) ** 3;
  let [a, b] = id === 'L1' ? [1 - mu - 0.3, 1 - mu - 1e-3] : [1 - mu + 1e-3, 1 - mu + 0.3]; for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (F(a) * F(m) > 0) a = m; else b = m; }
  const c = (1 - mu) / Math.abs(a + mu) ** 3 + mu / Math.abs(a - 1 + mu) ** 3, A = [[0, 0, 1, 0], [0, 0, 0, 1], [1 + 2 * c, 0, 0, 2], [0, 1 - c, -2, 0]];
  const tasi = (tau) => [0, 1, 2, 3].map((k) => gbs((t, y) => A.map((s) => s.reduce((q, x, j) => q + x * y[j], 0)), [0, 1, 2, 3].map((j) => +(j === k)), 0, tau, { tol: Infinity, hmax: 0.05 }).y[0]);
  const l1 = tasi(6), l = tasi(7), lam = Math.log(l[0] / l1[0]), hiz = S.L_km / S.T_s * 1000, h = gun * 86400 / S.T_s, e = Math.exp(lam * h), n = Math.ceil(sure / gun - 1e-9) - 1, ro = -e / (1 + e * e);
  const sg = Math.hypot(Math.hypot(l[0], l[1]) * km / S.L_km, Math.hypot(l[2], l[3]) * ms / hiz) / Math.hypot(l[2], l[3]);
  return { yil: Math.sqrt(2 / Math.PI) * sg * Math.hypot(1, e) * hiz * YIL / gun, sapma: Math.sqrt((Math.PI / 2 - 1) / n + 2 * (n - 1) / (n * n) * (Math.sqrt(1 - ro * ro) + ro * Math.asin(ro) - 1)) };
}

if (!isMainThread) parentPort.on('message', ({ d, tohumlar }) => {
  const [s, id, km, ms, araGun, days] = DENEY[d];
  parentPort.postMessage(tohumlar.map((tohum) => runKept(SYSTEMS[s], id, { dr: [km, 0, 0], dv: [ms, 0, 0], araGun, days, tohum }).dvYil));
});
else {
  const n = sec(50, 4000, 40000), parca = 50;
  baslik('4) Lagrange noktasında kalmanın yakıtı', 'ölçüm hatası yüzünden her yıl gereken Δv, kapalı biçimli kuramın dediği kadardır; yalnız ortalaması değil dağılımı da tutar.',
    `sitenin doğrusal olmayan tümlemesi ${n} ayrı rastgele hata dizisiyle koşar; kuram burada geçiş matrisinden yeniden çıkarılır. ${cekirdek} çekirdek.`);
  const isler = DENEY.flatMap((_, d) => Array.from({ length: n / parca }, (__, k) => ({ d, tohumlar: Array.from({ length: parca }, (___, j) => 1 + k * parca + j) }))), S = await paylas(import.meta.url, isler);
  DENEY.forEach(([s, id, km, ms, gun, sure], d) => {
    const x = S.filter((_, i) => isler[i].d === d).flat(), y = x.filter((v) => v !== null), K = kuram(SYSTEMS[s], id, km, ms, gun, sure), ad = `${SYSTEMS[s].name} ${id}`;
    const ort = y.reduce((a, b) => a + b, 0) / y.length, sapma = Math.sqrt(y.reduce((a, b) => a + (b - ort) ** 2, 0) / y.length) / K.yil, site = tutKuram(points(SYSTEMS[s].mu).find((p) => p.id === id), SYSTEMS[s], km, ms, gun);
    console.log(`${ad}: ${say(gun, 1)} günde bir düzeltme, ölçüm hatası ${say(km, 0)} km ve ${ms * 1000} mm/s; ${y.length}/${x.length} koşuda noktada kaldı; %5–%95 aralığı ${say(quantile(y, 0.05), 3)} – ${say(quantile(y, 0.95), 3)} m/s/yıl`);
    satir(`${ad}: ortalama Δv, tümleme / bağımsız kuram`, `${say(ort, 4)} / ${say(K.yil, 4)} m/s/yıl`, 'fark %2', Math.abs(ort / K.yil - 1) < 0.02 && y.length === x.length);
    satir(`${ad}: yayılma (1σ), tümleme / kuram`, `%${say(100 * sapma)} / %${say(100 * K.sapma)}`, 'oran 0,8 – 1,2', Math.abs(sapma / K.sapma - 1) < 0.2);
    satir(`${ad}: sitedeki formül / bağımsız kuram`, say(site / K.yil, 6), '1 ± 1e-5', Math.abs(site / K.yil - 1) < 1e-5);
  });
  console.log(''); bitir();
}
