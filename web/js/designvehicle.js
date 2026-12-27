// Araç boyutlandırma: iniş aracının ve TLI kademesinin yakıtı Δv bütçesinden (varsayılandan küçük olmaz); araç göreve yetmiyorsa nedenini söyleyen hata
// (görev tasarımı, design.js). Sonuç bağlamın (K) kademelerine yazılır.
import * as E from './engine.js';
import { STAGES as BASE_STAGES } from './mission.js';
import { DEFAULT_ROCKET, parkPropellant, rocketOf } from './rockets.js';
import { incPenalty } from './pads.js';
import { fmt } from './format.js';

const PDI_DV = 1.915, MCC_RES = 0.020, MARGIN = 1.03, PDI_ALT = 15;                // km/s, km/s, —, km
const upTo10 = (kg) => Math.ceil(kg / 10) * 10;
// kuru kütleye dv için gereken yakıt (kg)
const propFor = (dry, dv, c) => dry * (Math.exp(dv / c) - 1);

// ---------------------------------------------------------------- iniş Δv'si
export function doiDv(K) {                       // LLO -> 15 km perilünlü elips (Hohmann yarısı)
  const r1 = K.R_LLO, r2 = K.moonSite.r + PDI_ALT, a = (r1 + r2) / 2;
  return Math.sqrt(E.MU_M / r1) - Math.sqrt(E.MU_M * (2 / r1 - 1 / a));
}
// PDI'dan temasa Δv (km/s): LLO 110 km'de 1915 m/s; daha yüksek LLO'da periselen hızı farkı eklenir (500 km: +77 m/s; uçulan 1982)
export function pdiDv(K) {
  const rp = K.moonSite.r + PDI_ALT, v = (h) => Math.sqrt(E.MU_M * (2 / rp - 2 / (rp + E.R_M + h)));
  return PDI_DV + Math.max(0, v(K.H_LLO) - v(110)) + (K.PDI_EK || 0);
}
// Düşük itkide frenleme uzar ve yer çekimi kaybı büyür: PDI'da itki/kütle a (m/s²) iken uçulan iniş Δv'si ~2190 + 525·(4,75 − a) m/s (18 uçuş, 200–5000 kg
// kuru kütle, a = 2,6–4,8; en çok 45 m/s üstünde). a < 2,5 m/s²'de iniş yayı aracı durdurmaya yetmez.
const pdiExtra = (a) => Math.max(0, 0.275 + 0.525 * (4.75 - a)), A_MIN = 2.5, A_ZEM = 4.6;

// ---------------------------------------------------------------- iniş aracı
// lunarDv: Ay'a varıştan LLO'ya kadarki yakışlar (km/s). K.LANDER_NEED: gereken yakıt (tabansız; pencere karşılaştırması için)
export function sizeLander(K, lunarDv, log) {
  K.PDI_EK = 0;
  const st = K.STAGES[1], dv = (MCC_RES + lunarDv + doiDv(K) + pdiDv(K)) * MARGIN;
  K.LANDER_NEED = upTo10(propFor(st.dry, dv, st.isp * E.G0));
  if (st.tank != null) fillLanderTank(K, st, dv, lunarDv, log);
  else st.prop = Math.max(BASE_STAGES[1].prop, K.LANDER_NEED);
}
// Kullanıcının aracı dolu tankla uçar, gereken sığmalı: PDI'daki kütle ve itki/kütle bellidir. Gereken yakıt dolu aracın harcayacağıdır (fazla yakıt da taşınır)
function fillLanderTank(K, st, dv, lunarDv, log) {
  if (K.LANDER_NEED > st.tank) throw new Error(`İniş aracının yakıtı bu göreve yetmez: ${K.LANDER_NEED} kg gerekir, tankta ${st.tank} kg (eksik ${K.LANDER_NEED - st.tank} kg)`);
  const c = st.isp * E.G0, m0 = st.dry + st.tank, m1 = m0 * Math.exp(-(MCC_RES + lunarDv + doiDv(K)) / c), a = st.T * 1000 / m1;
  const extra = pdiExtra(a), need = m0 * (1 - Math.exp(-(dv + extra * MARGIN) / c));
  if (a < A_MIN) throw new Error(`İniş aracının itkisi bu kütle için düşük: motorlu iniş ${fmt(a, 1)} m/s² ile başlar, en az ${A_MIN} m/s² gerekir. İtkiyi artır ya da aracı hafiflet`);
  if (need > st.tank) throw new Error(`İniş aracının itkisi bu kütle için düşük: motorlu iniş ${fmt(a, 1)} m/s² ile başlar ve ~${fmt((pdiDv(K) + extra) * 1000, 0)} m/s ister, kalan yakıt ${fmt(c * Math.log(m1 / st.dry) * 1000, 0)} m/s verir. İtkiyi artır ya da aracı hafiflet`);
  K.PDI_EK = extra;
  K.LANDER_NEED = Math.min(st.tank, upTo10(need));
  st.prop = st.tank;
  if (a < A_ZEM && log) log(`  Uyarı: iniş aracının itkisi düşük (motorlu iniş ${fmt(a, 1)} m/s² ile başlar): dengeli ya da en az yakıtlı güdümle iner, ZEM/ZEV ile çarpar`, 0.5);
}

// ---------------------------------------------------------------- TLI kademesi
// dvTli: itkisel TLI Δv'si (km/s), incT: park eğimi (°). K.TLI_NEED: tabansız gereken yakıt
export function sizeTli(K, dvTli, incT = 28.5) {
  const st = K.STAGES[0], c = st.isp * E.G0, flow = st.T / c, pay = K.STAGES[1].dry + K.STAGES[1].prop;
  // sonlu yakış yerçekimi kaybı payı: yakış süresinin karesiyle büyür (varsayılan araçta ~20 m/s)
  const tb = propFor(pay + st.dry, dvTli + 0.02, c) / flow, margin = 0.004 + 0.016 * (tb / 274) ** 2 + 0.008 * Math.max(0, tb / 274 - 1);
  const prop = propFor(pay + st.dry, dvTli + margin, c);
  // yakış park yörüngesinin ~0,4 turunu aşarsa perijede tek yakış olmaktan çıkar, hedefleme yakınsamaz (genel kademe, 100 kN: ~33 t'dan ağır araç)
  const sure = prop / flow, sinir = 0.4 * 2 * Math.PI * Math.sqrt(K.R_PARK ** 3 / E.MU_E);
  if (sure > sinir) throw new Error(`${rocketOf(K.ROCKET || DEFAULT_ROCKET).name} bu aracı Ay'a gönderemez: ${fmt(pay, 0)} kg yük için TLI yakışı ${fmt(sure / 60, 0)} dakika sürer (en çok ${fmt(sinir / 60, 0)}); üst kademenin itkisi ${st.T} kN. Daha hafif araç ya da daha güçlü roket seç`);
  K.ASCENT = { inc: incT, dvPen: incPenalty(incT) * 1000 };                       // başvuru eğimine (28,5°) göre kalkışın ek Δv'si (m/s; bilgi)
  if (K.ROCKET) { fillUpperStage(K, st, prop, pay, incT); return; }
  // yükseltmeli tasarımda burası yalnız TLI yakışının yakıtı (yükseltme yakışlarınınki raiseChain'de eklenir): taban yakıt uygulanmaz
  K.TLI_NEED = upTo10(prop);
  st.prop = Math.max(K.RAISE.n ? 0 : BASE_STAGES[0].prop, K.TLI_NEED);
}
// Gerçek roket: üst kademenin park yörüngesindeki yakıtı roketin başarımından gelir (rockets.js); gereken yakıt sığmalı, artanı kademede kalır.
// Park eğimi başvurudan (28,5°) yüksekse Dünya dönüşünün katkısı azalır: üst kademe ek Δv'yi karşılar, park yörüngesine daha az kütle ulaşır (pads.js)
function fillUpperStage(K, st, prop, pay, incT) {
  const c = st.isp * E.G0, avail = parkPropellant(K.ROCKET, pay, incPenalty(incT));
  // yükseltmeli tasarımda kademe yükseltme yakışlarını da yapar: TLI başındaki yakıt x, yükseltme yakıtı (kuru + yük + x)(e^(Δv/c) − 1) (dürtüsel kestirim;
  // gerçeği raiseChain'de sonlu yakışlarla eklenir), toplam = park yakıtı → x = (avail + kuru + yük)·e^(−Δv/c) − (kuru + yük)
  const kR = K.RAISE.n ? Math.exp((K.V_PRE - Math.sqrt(E.MU_E / K.R_PARK)) / c) : 1;
  const x = (avail * (kR > 1 ? 0.99 : 1) + pay + st.dry) / kR - (pay + st.dry);                 // sonlu yakış kaybı için %1 pay (yalnız yükseltmede)
  const need = (pay + st.dry + prop) * kR - pay - st.dry;                                       // gereken (yükseltme dahil); st.prop − TLI_NEED: yakıt payı
  if (prop > x) {
    const r = rocketOf(K.ROCKET);
    throw new Error(`${r.name} bu aracı Ay'a gönderemez: TLI için ${Math.ceil(need / 100) * 100} kg yakıt gerekir, ${r.stage.name} park yörüngesinde ${Math.floor(avail / 100) * 100} kg yakıtla kalır (yük ${fmt(pay, 0)} kg)`);
  }
  st.prop = Math.floor(x / 10) * 10;
  K.TLI_NEED = upTo10(need);
}
