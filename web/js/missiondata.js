// Görevin sabitleri ve hazır tasarımı (mission.js'ten ayrıldı): iniş yeri, kademeler, iki kademeli iniş, varsayılan fırlatma/TLI/varış, güdüm ayarları.
import * as E from './engine.js';

export const SITE_LAT = 0.67409 * Math.PI / 180, SITE_LON = 23.47298 * Math.PI / 180;
export const R_SITE = 1735.47, H_PARK = 185.0, H_LLO = 110.0;
export const STAGES = [
  { name: 'TLI kademesi', dry: 2300.0, prop: 6200.0, T: 100.0, isp: 450.0, thr_min: 1.0 },
  { name: 'İniş aracı', dry: 1300.0, prop: 2300.0, T: 16.0, isp: 320.0, thr_min: 0.10 }];
// İki kademeli iniş (gerçek ikinci itki sistemi): iniş aracı, Ay yörünge kademesi (MCC, LOI/NRI…, LLO işleri, DOI) ve iniş kademesi (motorlu iniş) olarak bölünür;
// yörünge kademesi iniş öncesi (H_SEP irtifasında) atılır, böylece ölü kütle (kuru kütle ve artan yakıt) motorlu inişe taşınmaz. Toplam kütle, itki ve Isp (yörünge kademesi)
// aynı kaldığından yörünge tasarımı (TLI, MCC, LOI…) değişmez; hazır tasarımlar olduğu gibi kullanılır. Yörünge kademesinin yakıtı tasarımın Δv'sinden (+%MARGIN +DVRES m/s) roket
// denklemiyle, iniş kademesininki kalandır (kuru kütleye DPEN kg ayırma cezası eklenir, toplam aynı kalsın diye yakıttan düşer).
export const TWO_STAGE = { D1: 380, DPEN: 60, MARGIN: 0.03, DVRES: 15, H_SEP: 15, T2: 12.0, ISP2: 325.0, THR_MIN2: 0.10 };
export function twoStageDesign(D, o = {}) {
  const c = { ...TWO_STAGE, ...o }, S = D.STAGES || STAGES;
  if (S.length > 2) return D;
  const L = S[1], dv = D.DV || {}, cEx = L.isp * E.G0 * 1000, mL = L.dry + L.prop;
  let dv1 = c.DVRES; for (const k of ['LOI', 'NRI', 'SK', 'DEP', 'LLOI', 'DOI']) dv1 += dv[k] || 0;
  dv1 *= 1 + c.MARGIN;
  const p1 = Math.ceil((mL * (1 - Math.exp(-dv1 / cEx))) / 10) * 10, d2 = L.dry + c.DPEN - c.D1, p2 = L.prop - p1 - c.DPEN;
  if (!(p2 > 0.2 * L.prop)) return D;
  return { ...D, STAGES: [S[0], { name: 'Ay yörünge kademesi', dry: c.D1, prop: p1, T: L.T, isp: L.isp, thr_min: L.thr_min }, { name: 'İniş kademesi', dry: d2, prop: p2, T: c.T2, isp: c.ISP2, thr_min: c.THR_MIN2 }],
    SEP2: { hSep: c.H_SEP }, TWO: { dv1, p1, p2, d1: c.D1, d2 } };
}
export const TLI = {
  x: [-0.15439776245200978, 272.83091805196824, -0.022276991913496073, 6.759823058395664e-05],
  t_ign: 1093113.5426107736,
  phat: [-0.3117337011889207, 0.8368331676337251, 0.4500359419992615],
  hhat: [0.3302313041907705, -0.3486918323997383, 0.8771324254353932] };
export const ARRIVAL = { t_P: 1434826.340426953, rP: [-440.1209747319318, -1534.658929695061, -929.5172172198984],
  vP: [-2.366133402092828, 0.6559758280060041, 0.03731590606260471],
  uP: 233.8652293328464, beta: -10.747537919560603, vp: 2.4556636659511857 };
export const LAUNCH = { t_launch: 1082571.0725359619, t_ins: 1083171.0725359619, az: 88.60848745290069,
  site: 'Kennedy Uzay Merkezi LC-39B (28,6271°K, 80,6210°B)' };
// kalkış, iniş ve güdüm ayarları
export const CMD = { FOH: true, JOIN: true, HANDOVER: 4.0, HANDOVER_FAST: 1.0, MINTHR_RATE: 15, PRE: 10.0 };                                  // FOH: plan düğümlerinde doğrusal ara değer (ZOH yerine); JOIN: yeni planın ilk düğümü önceki komuttan kesintisiz bağlanır; HANDOVER: plandan son iniş yasasına geçişte komutun yumuşak adım süresi (s);
// PRE: dengeli güdümde kapıya bu kadar s kala itki yönü son iniş yasasınınkine döner (ön geçiş; bkz. descentOptimal);
// HANDOVER_FAST: ZEM/ZEV güdümünde (frenleme → yaklaşma → son iniş) aynı yumuşak adım (s; serbest güdümde devir harmanı yok: yatay temas hızını 0,4 → 0,8 m/s artırıyordu); 4 s.lik harman son iniş yasasını geciktirip
// yakıtı (ZEM'de ~8 kg) ve yatay temas hızını (serbest, tek kademe: 0,4 → 1,0 m/s) artırıyordu, 1 s komut sıçramasını 40–44° → ≤ 8°'ye indirir
// Optimal iniş (pdg.js). Ortak: son iniş kapısı irtifası GATE_H (m; kapıdaki iniş hızı son iniş yasasının eğrisiyle uyumlu: 1 + 0,07·h), itki payı (planlama için üst sınır = pay × tam itki),
// kuru kütleye yedek (kg), yeniden çözüm aralığı (s), düğüm sayısı, gevşek kısıt ağırlığı, kumanda sürekliliği (REG: yeniden çözümde komutun önceki plandan sapma cezası; dengeli güdümde yüksek). Ön ayarlar (güvenlik koridoru):
//   opt  (dengeli): itki yönü dikeyden en çok CONE çizelgesindeki açı kadar sapar ([kalan süre s, açı °]; aralarında doğrusal): 180 s kalana dek 110° (kısıt yok gibi), 100 s kalana dek 45°'ye iner,
//                   60 s kalana dek 45°, 20 s kalana dek 20°'ye daralır ve kapıya dek 20° kalır (kapıya dikeye yakın varılır). Koni açısı basamak yerine eğimdir ve daralma yönelimin izleyebileceği kadar yavaştır:
//                   10 s'lik daralma (30 → 20 s) yönelimi planın gerisinde bırakıp son 30 s'de ani dönmelere (hata ≤ 29°, 15°/s) yol açıyordu; yakıt maliyeti ~6 kg.
//                   Daha dar son koni (≤ 15°) yakıtı artırır ve geç gelen bozulmayı gidermeyi güçleştirir (50 s'lik daralma + 15°'de 10 m/s bozulmalardan biri iniş planını bozdu; sona doğru 5° ve 0,5° koniler yakıtı bitirdi);
//                   son 200 s'de iniş hızı ≤ vd + 0,06·h ve yatay hız ≤ 1 + 0,15·h (yüzeye göre); Δv ZEM/ZEV ile aynı düzeyde (kazancı yakıt değil, koridor ve sakin yönelim)
//   free (serbest): işaretleme sınırı yok, hız hunisi gevşek (0,25 / 0,6, son 120 s) — saf yakıt-optimale en yakın; ZEM'e göre ~%5 daha az Δv (kapıda hızla döner)
export const OPT_DESCENT = { GATE_H: 120, THR_MARGIN: 0.9, RESERVE: 25, REPLAN: 10, N: 60, SOFT: 200, REG: 0.003,
  PRESETS: { opt: { CONE: [[180, 110], [100, 45], [60, 45], [20, 20], [0, 20]], REG: 0.3, KD: 0.06, VH0: 1.0, KH: 0.15, FUNNEL_TAIL: 200 }, free: { POINT_DEG: 0, POINT_TAIL: 0, END_DEG: 0, END_TAIL: 0, KD: 0.25, VH0: 1.0, KH: 0.6, FUNNEL_TAIL: 120 } } };
export const LANDING_MODES = { zem: 'ZEM/ZEV (Apollo benzeri)', opt: 'Optimal (SOCP, dengeli)', free: 'Optimal (SOCP, serbest)' };
export const T_L_TARGET = 1453339.4275498604;
// Ekim 2026 Apollo tasarımı (design.js, değişken kütleli sonlu itkiyle); diğer tarihler design.js ile tarayıcıda üretilir
export const DEFAULT_DESIGN = { TLI, ARRIVAL, LAUNCH, t_L: T_L_TARGET, label: '2026-10-13 (design.js)' };
// LOI doğruluğu: HA1 LOI-1'in hedef aposeleni (hedef irtifanın üstü, km; 0: yakışın bittiği yükseklik), DV_STOP kapalı döngü yakışın kesme eşiği (km/s), TOL bu kadar (km) içindeyse LOI-2 yakılmaz (v)
export const LOI_TRIM = { HA1: 0, DV_STOP: 0.00005, TOL: 0.2 };

export const siteMe = () => [Math.cos(SITE_LAT) * Math.cos(SITE_LON), Math.cos(SITE_LAT) * Math.sin(SITE_LON), Math.sin(SITE_LAT)];
export const siteIcrf = (t) => E.scale(E.mtv(E.moonIcrfToMe(t), siteMe()), R_SITE);
