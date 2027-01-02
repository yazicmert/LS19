// Görev tasarımı (her tarih ve her görev yapılandırması için, tarayıcıda): ana giriş, pencere ve park eğimi yeniden denemeleri, tasarımın son kayıtları.
// Modüler: Dünya park yörüngesi (irtifa, eğim, tur) + Ay bekleme yörüngesi (alçak dairesel LLO ya da halo/NRHO) + iniş. Parçalar:
//   designconfig.js   yapılandırma, profiller          designcontext.js  bağlam K (türetilen sabitler, kademeler)
//   designapollo.js   Apollo profili (LLO)             designhalo.js     halo/NRHO profili (designtransfer.js: halo → LLO)
//   designmoon.js     aydınlanma ve LLO düzlemi        designback.js     Dünya'ya geri çözüm
//   designtli.js      TLI sonlu yakışı                 designraise.js    yörünge yükseltme zinciri
//   designphase.js    fırlatma fazlaması               designvehicle.js  araç boyutlandırma
//   designpath.js     gerçek yol çizimi                designsolve.js    sayısal çözücüler
import * as E from './engine.js';
import { siteOf, DEFAULT_SITE, lunarTimes } from './moonsite.js';
import { rocketOf } from './rockets.js';
import { padAllowed, homeSite } from './pads.js';
import { fmt } from './format.js';
import { DEFAULT_CONFIG, configLabel, normalizeConfig } from './designconfig.js';
import { designContext } from './designcontext.js';
import { sunElevationAtSite } from './designmoon.js';
import { designApollo } from './designapollo.js';
import { designHalo } from './designhalo.js';
import { padName } from './designphase.js';

export { DEFAULT_CONFIG, PROFILES, LANDER_LIMITS, normalizeConfig, validLander } from './designconfig.js';
export { ascentTime } from './designcontext.js';
export { checkLander, designFit, landerNote } from './designvehicle.js';
export { sunElevationAtSite, findLandingWindow } from './designmoon.js';
export { missionPath } from './designpath.js';

// ---------------------------------------------------------------- ana giriş
// tFrom: en erken fırlatma (motor zamanı); progress(msg, frac); cfg: görev yapılandırması
// Üreteç: her ilerleme adımında durur (yield). designMission eşzamanlı koşar (Node testleri, worker),
// designMissionAsync adımlar arasında tarayıcıya nefes aldırır (ana iş parçacığında çizim/ilerleme çubuğu donmaz).
// opts.retry: tasarlanamayan aydınlanma penceresinden sonra sonraki pencere (Apollo 11 yerinde bir, öteki yerlerde en çok iki) denensin mi (yalnız Tasarla: app.js;
// pencere/gün taramaları ve profil karşılaştırması "bu tarih" içindir, açmaz)
export function designMission(tFrom, progress = () => {}, cfg = DEFAULT_CONFIG, opts = {}) {
  const g = designSteps(tFrom, progress, cfg, opts);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
const macrotask = () => new Promise((res) => {
  const ch = new MessageChannel();
  ch.port1.onmessage = () => res();
  ch.port2.postMessage(0);
});
export async function designMissionAsync(tFrom, progress = () => {}, cancelled = () => false, cfg = DEFAULT_CONFIG, opts = {}) {
  const g = designSteps(tFrom, progress, cfg, opts);
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
    await macrotask();
    if (cancelled()) { g.return(); return null; }                     // üretecin finally'si koşsun: halo taramasının hızlı kipi ve kapalı gezegen çekimi geri alınır
  }
}
function* designSteps(tFrom, progress, cfg0, opts = {}) {
  const cfg = normalizeConfig(cfg0), log = (m, f) => progress(m, f);
  log('Yapılandırma: ' + configLabel(cfg), 0.01);
  if (cfg.rocket && cfg.site && !padAllowed(cfg.rocket, cfg.site.id)) throw new Error(`${rocketOf(cfg.rocket).name}: ${cfg.site.name} rampasından fırlatılmıyor (gerçek rampaları dışında seçilemez; her rampa için genel TLI kademesini seç)`);
  const { D, K } = yield* designWindows(cfg, tFrom, log, opts);
  finishDesign(D, K, cfg);
  const m0 = D.STAGES.reduce((s, q) => s + q.dry + q.prop, 0);
  log(`Araç: toplam ${fmt(m0, 0)} kg (TLI kademesi yakıtı ${D.STAGES[0].prop} kg, iniş aracı yakıtı ${D.STAGES[1].prop} kg)`, 0.99);
  log(`Tasarım tamam: fırlatma ${E.utcString(D.LAUNCH.t_launch)}, iniş ~${E.utcString(D.tTouch)}, Güneş ${fmt(D.sunElAtLanding, 1)}°`, 1);
  return D;
}

// ---------------------------------------------------------------- yeniden denemeler
const LUNATION_RETRY = 29.6 * 86400;             // s: sonraki aydınlanma penceresi (kameri ay 29,53 gün; arama başlangıcı önceki pencereyi kesin geçsin)
const WINDOW_FAILED = /yakınsamadı|geometrisi çözülemedi|fırsatı bulunamadı|transferi bulunamadı/;
// Bir aydınlanma penceresi tasarlanamazsa (varış geometrisi, TLI, fırlatma fırsatı) sonraki pencere (≈ 1 kameri ay sonra) denenir: "Tasarla" o tarihten sonraki
// ilk UYGUN pencereyi kurar. Her deneme tasarım bağlamını (K) baştan kurar. Apollo 11 yerinde bir kez (efemeris 120 gün yüklüdür), öteki yerlerde en çok iki kez (200 gün).
function* designWindows(cfg, tFrom, log, opts) {
  const retry = !opts.retry ? 0 : cfg.moonSite && cfg.moonSite !== DEFAULT_SITE ? 2 : 1;
  for (let k = 0, tF = tFrom; ; k++) {
    try { return yield* designAttempt(cfg, tF, log); }
    catch (e) {
      if (k >= retry || !WINDOW_FAILED.test(e.message)) throw k ? new Error(`${e.message}: ${siteOf(cfg.moonSite).name} için ${k + 1} aydınlanma penceresi denendi`) : e;
      tF += LUNATION_RETRY;
      log(`Bu aydınlanma penceresinde görev kurulamadı (${e.message}); sonraki pencere deneniyor (${E.utcString(tF).slice(0, 10)} sonrası)`, 0.05);
    }
  }
}
// Rampa verilmemişse gerçek roket kendi rampasından (pads.js homeSite: Vulcan → SLC-41, Falcon 9 → SLC-40, Falcon Heavy → LC-39A; SLS/Saturn V LC-39B'de kalır).
// Yapılandırmaya yazılmaz (cfg aynı kalır: önbellek anahtarı değişmez); fırlatma kaydı (LAUNCH.site, siteId, lat, lon) bu rampadandır
function setupRocket(K, cfg, log) {
  if (!cfg.rocket) return;
  const home = cfg.site ? null : homeSite(cfg.rocket);
  if (home) { K.site = home; K.SITE = home; log(`Rampa: ${home.name} (roketin kendi rampası)`, 0.015); }
  const r = rocketOf(cfg.rocket), st = r.stage;
  log(`Fırlatma aracı: ${r.name} (${padName(K.site)}); TLI kademesi ${st.name}: ${st.engine}, ${st.T} kN, Isp ${st.isp} s, kuru ${st.dry} kg`, 0.02);
}
// tek pencere denemesi (bağlam K baştan kurulur): park eğimi yeniden denemeleri burada
function* designAttempt(cfg, tFrom, log) {
  const K = designContext(cfg), design = cfg.moon.type === 'HALO' ? designHalo : designApollo;
  setupRocket(K, cfg, log);
  for (;;) {
    try { return { D: yield* design(K, tFrom, log), K }; }
    catch (e) {
      // uzun TLI yakışında (ör. ICPS ~13 dk) çözülen park düzlemi biraz döner; eğim KSC enleminin (28,57°) altına inerse rampa düzlemden geçmez.
      // Gerçek roket seçiliyse sıradaki park eğimiyle yeniden denenir (varsayılan araçta davranış değişmez)
      if (!((K.ROCKET || K.SITE) && /fırlatma fırsatı/.test(e.message) && K.incList.length > 1)) throw e;
      K.incList = K.incList.slice(1);
      log(`  ${e.message}: park eğimi ${K.incList[0]}° ile yeniden deneniyor`, 0.3);
    }
  }
}

// ---------------------------------------------------------------- son kayıtlar
// profil çıktısına (D) araç, gereken yakıtlar, yörüngeler, yer ve iniş anı eklenir
function finishDesign(D, K, cfg) {
  D.cfg = cfg; D.STAGES = K.STAGES.map((s) => ({ ...s }));
  if (D.RAISE) D.STAGES[0].prop = Math.round(D.STAGES[0].prop + D.RAISE.propExtra);   // TLI kademesi yükseltme yakışlarının yakıtını da taşır
  if (K.ASCENT) D.ASCENT = K.ASCENT;
  if (K.TLI_NEED != null) D.TLI_NEED = K.TLI_NEED;
  if (K.LANDER_NEED != null) D.LANDER_NEED = K.LANDER_NEED;
  D.EARTH = { h: K.H_PARK, revs: K.PARK_REVS };
  D.LLO = { ...(D.LLO || {}), h: K.H_LLO, revs: K.N_REV, P: K.P_LLO };
  if (K.moonSite.id !== DEFAULT_SITE) D.MOONSITE = K.moonSite.id;           // yalnız varsayılan değilse: Mission ve görüntü yeri buradan alır (moonsite.js siteOf)
  D.tTouch = lunarTimes(D).INDI;
  D.sunElAtLanding = sunElevationAtSite(D.tTouch, K.moonSite);
}
