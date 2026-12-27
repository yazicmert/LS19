// 1) Sayısal çözücü: cevabı önceden bilinen üç problemde sınanır. Veri indirmek gerekmez.
import * as E from '../web/js/engine.js';
import { integrate } from '../web/js/cr3bp.js';
import { dpStep } from '../web/js/dopri.js';
import { baslik, satir, bitir, say, gbs, boy, topla, ic } from './ortak.mjs';

baslik('1) Sayısal çözücü', 'sitenin yörünge çözücüsü (Dormand–Prince 5(4)) 5. mertebedendir; saatler süren yolda hatası metrenin altındadır, günler süren alçak yörüngede birikir.',
  'cevabı kâğıt üzerinde bilinen yörünge, kapanması gereken yayımlanmış yörünge ve ayrı yazılmış 16. mertebeden ikinci çözücü.');

// ---- iki cisim (Kepler), dışmerkezlik 0,5: bir turda başladığı yere dönmeli. Adım yarıya inince hata 2⁵ = 32 kat küçülmeli
{
  const f = (t, y) => { const r3 = Math.hypot(y[0], y[1]) ** 3; return [y[2], y[3], -y[0] / r3, -y[1] / r3]; }, y0 = [0.5, 0, 0, Math.sqrt(3)];
  const hata = (n) => { let y = y0; for (let k = 0; k < n; k++) [y] = dpStep(f, 0, y, 2 * Math.PI / n, () => 1, 4); return Math.hypot(y[0] - y0[0], y[1] - y0[1]); };
  const n = [400, 800, 1600], h = n.map(hata), m = Math.log2(h[0] / h[2]) / 2;
  console.log(`Kepler, bir tur: ${n.map((k, i) => `${k} adım → hata ${say(h[i])}`).join('; ')} (yarı büyük eksen = 1)`);
  satir('Mertebe (Kepler, adım yarılama)', say(m), '4,8 – 5,2', m > 4.8 && m < 5.2);
}

// ---- Arenstorf yörüngesi: Dünya–Ay benzeri üç cisimde kapalı yörünge (Hairer, Nørsett, Wanner, "Solving ODEs I", denklem II.0.1–2)
{
  const mu = 0.012277471, T = 17.0652165601579625588917206249, Y0 = [0.994, 0, 0, 0, -2.00158510637908252240537862224, 0];
  const { Y } = integrate(Float64Array.from(Y0), 0, T, { mu }), km = Math.hypot(Y[0] - Y0[0], Y[1]) * 384400;
  satir('Arenstorf yörüngesi: bir tur sonra açıklık', `${say(km * 1e3)} m`, '1 m', km < 1e-3);
}

// ---- alçak Dünya yörüngesi, basık Dünya (J2): görev motoru ile bağımsız çözücü; enerji korunmalı. Ay ve Güneş etkisiz uzaklığa konur
{
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  E.setProvider({ kind: 'bos', moonPos: () => [1e12, 0, 0], moonVel: () => [0, 0, 0], sunPos: () => [0, 1e12, 0], planets: () => [], pole: () => [0, 0, 1], npb: () => I, earthIcrfToItrf: () => I, moonIcrfToPa: () => I, ttMinusUtc: () => 69 });
  const mu = E.MU_E, B = 1.5 * E.J2_E * mu * E.R_E ** 2, r0 = [6778, 0, 0], v0 = [0, 4.8, 6.0];
  const f = (t, [x, y, z, u, v, w]) => { const r2 = x * x + y * y + z * z, r = Math.sqrt(r2), a = -mu / (r2 * r), k = B / (r2 * r2 * r), q = 5 * z * z / r2; return [u, v, w, x * (a + k * (q - 1)), y * (a + k * (q - 1)), z * (a + k * (q - 3))]; };
  const enerji = (r, v) => { const n = boy(r); return ic(v, v) / 2 - mu / n + B / 3 / n ** 3 * (3 * (r[2] / n) ** 2 - 1); }, kayma = (r, v) => Math.abs(enerji(r, v) / enerji(r0, v0) - 1);
  // hata süreyle büyür: her adımın küçük enerji hatası birikir, konum farkı sürenin karesiyle artar
  for (const [ad, sure, sinir] of [['3 saat', 3, 1], ['1 gün', 24, 100], ['5 gün', 120, 2500]]) {
    const P = new E.Propagator(new E.State(0, r0, v0, 'E'), E.dummyVehicle(), 900); P.runUntil(sure * 3600);
    const { y } = gbs(f, [...r0, ...v0], 0, sure * 3600, { tol: 1e-10, olcek: (i) => (i < 3 ? 1 : 1e-3), h: 60 }), fark = boy(topla(P.s.r, y, -1)) * 1000;
    satir(`Alçak yörünge, ${ad}: bağımsız çözücüyle fark`, `${say(fark)} m`, `${sinir} m`, fark < sinir);
    console.log(`Alçak yörünge, ${ad}: enerji kayması görev motorunda ${say(kayma(P.s.r, P.s.v))}, bağımsız çözücüde ${say(kayma(y.slice(0, 3), y.slice(3)))}`);
  }
}
bitir();
