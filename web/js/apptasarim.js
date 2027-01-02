// Görevin tasarımı: açılış (boot), tarih seçilince tasarım (startDesign), tasarım önbelleği ve başarısız tasarım.
import { S } from './appstate.js';
import { etOf, makeLive } from './live.js';
import { EphStore } from './ephstore.js';
import * as EO from './earth.js';
import { PROFILES, normalizeConfig, designMissionAsync, checkLander } from './design.js';
import { twoStageDesign } from './mission.js';
import { validSite } from './moonsite.js';
import { ayStateFromLink } from './aytext.js';
import { tamAdres } from './adres.js';
import { ikiKademe } from './girdi.js';
import { olculenHiz } from './veriindir.js';
import { acilisYeri } from './appadres.js';
import { uyduIstenir, uyduBasla, uyduSaati } from './appgok.js';
import { $ } from './uiutil.js';
import { t as tr, hataMetni } from './i18n.js';
import { setVehReady } from './apparac.js';
import { brief } from './appaybrif.js';
import { applyAyLink } from './appaylink.js';
import { resize, world, sakla } from './appekran.js';
import { fizik, ui, send, ayRefresh } from './appfizik.js';
import { oynatmaDurdu } from './appkumanda.js';
import { nominalDurdur } from './appnominal.js';
import { compare, scanner } from './approket.js';
import { vehicleMode, landingMode, rocketOk, kurulan, goodDate } from './appsecim.js';
import { DEFAULT_DATE, tOfUtcMs, missionEtWindow } from './appzaman.js';

let designAuto = false, designSeq = 0;
export let pendingDate = null, tasarimHatasi = false;                                          // tasarimHatasi: son tasarım başarısız, görev kurulu değil: çıkış yolu (geri dön düğmesi) görünür kalmalı

const yuklemeCubugu = (oran) => { $('#loadBar').style.width = (100 * oran).toFixed(0) + '%'; };
// JPL çekirdekleri parçalı depodan (ephstore.js): yalnız gereken yılların kayıtları iner (~120 KB/yıl; eskiden 45,6 MB'lık iki dosyanın tamamı).
// Açılışta: varsayılan/istenen görev tarihinin ve bugünün (Canlı Gökyüzü saati) yılı. Başka tarihler startDesign / ensureSky'da gerektikçe.
async function efemerisYukle() {
  const q0 = tamAdres().searchParams, d0 = Date.parse((q0.get('date') || DEFAULT_DATE) + 'T00:00:00Z');
  const [eph, eo, defs] = await Promise.all([EphStore.open(new URL('data/eph/v1/', location.href).href), fetch('data/earth_orient.json').then((r) => r.json()),
    fetch('data/designs_default.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
  EO.loadEarthOrientation(eo);
  const now = etOf(tOfUtcMs(Date.now()));
  await Promise.all([eph.ensure(now - 2 * 86400, now + 2 * 86400), Number.isFinite(d0) ? eph.ensure(...missionEtWindow(tOfUtcMs(d0) - 86400)) : null]);
  S.K = { spk: eph.spk, pck: eph.pck, eph, eo, defs };
  if (S.sats) uyduSaati();
}
export async function boot() {
  resize();
  const kp = efemerisYukle();
  const dokular = world.load('./', (f, name) => { yuklemeCubugu(f); $('#loadMsg').textContent = 'Yükleniyor: ' + name; });
  // sayfa uyduları gösteren bir görünümle açılıyor: liste dokularla birlikte istenir, örtü kalkınca uydular yerinde olsun. Yavaş bağlantıda (liste ~1,1 MB, 2 sn'den uzun)
  // dokulardan sonra: örtü gecikmesin. Saklı liste hiç beklemez
  const r0 = acilisYeri(tamAdres().searchParams);
  if (r0 && (r0.view === 'sky' || r0.exp === 'carpma') && uyduIstenir()) uyduBasla(olculenHiz(performance.getEntriesByType('resource')) > 5 ? null : dokular);
  await dokular;
  $('#loadMsg').textContent = 'JPL efemeris çekirdekleri yükleniyor…';
  await kp;
  const q = tamAdres().searchParams, L = ayStateFromLink(q, { profiles: PROFILES, validSite });
  await applyAyLink(L);
  designAuto = !L;                                                            // açılış tasarımı: araç gizli kalır (bağlantıyla gelindiyse görünür)
  startDesign((L && L.date) || DEFAULT_DATE);
}

// ---------------------------------------------------------------- hazır tasarımlar (varsayılan tarih için tüm profiller) ve bu oturumda hesaplananlar: anahtar tarih|yapılandırma
const sameCfg = (a, b) => JSON.stringify(normalizeConfig(a)) === JSON.stringify(normalizeConfig(b));
export const designCache = new Map();
export const cacheKey = (ms, cfg) => ms + '|' + JSON.stringify(normalizeConfig(cfg));
export function cachedDesign(ms, cfg) {
  const c = designCache.get(cacheKey(ms, cfg)); if (c) return c;
  const d = S.K.defs; if (!d || Math.abs(d.startMs - ms) > 1000) return null;
  const v = Object.values(d.profiles).find((x) => sameCfg(x.design.cfg, cfg)); if (!v) return null;
  // nominalBy: öteki güdüm/araç birleşimlerinin hazır Δv'si (test/make_designs.js); önbelleğe alınır ki sonradan hesaplananlar da saklansın
  const e = { tStart: d.tStart, design: v.design, nominal: v.nominal, nominalBy: { ...(v.nominalBy || {}) } }; designCache.set(cacheKey(ms, cfg), e); return e;
}

// ---------------------------------------------------------------- tarih seç -> görev o tarih için tasarlanır
// Ana iş parçacığında, adım adım (bazı tarayıcılarda worker'lar düşük öncelikte koşup birkaç kat yavaşlıyor), sonra tasarım fizik worker'ına gönderilir.
// Ölçüm (2026-11, telefon taklidi CPU ×4, Apollo 15): Apollo profili 13 sn (en uzun görev 5,3 sn), NRHO 132 sn (129 sn uzun görev). Bilerek burada
// kalır: yükleme katmanı altında beklenir, etkileşim yoktur. Canlı sayfadaki tasarımlar (profil karşılaştırması) iş parçacığındadır (designwork.js).
// Canlı efemeris seçilen günden 1 gün önce DE440 durumundan başlar.
export async function startDesign(dateStr) {
  const ms = Date.parse(dateStr + 'T00:00:00Z');
  if (!Number.isFinite(ms)) return;
  if (designAuto) designAuto = false; else setVehReady();
  const id = ++designSeq;
  compare.cancel(); scanner.cancel();                               // yeni tasarım: süren profil karşılaştırması ve pencere taraması durur (iş parçacığı kapatılır; önbellekten anında biten tasarımı da kaçırmasın)
  tasarimaGec(ms, dateStr);
  const cfg = ui.getConfig(), pre = cachedDesign(ms, cfg);
  try { await S.K.eph.ensure(...missionEtWindow(pre ? pre.tStart : tOfUtcMs(ms) - 86400, cfg)); }           // o yılın JPL kayıtları (önbellekteyse hemen)
  catch (err) { if (id === designSeq) designFailed(String(err.message || err)); return; }
  if (id !== designSeq) return;
  if (pre) ui.designLog('Hazır tasarım yüklendi (' + pre.design.label + ')');
  const msg = pre ? { startMs: ms, tStart: pre.tStart, design: pre.design, nominal: pre.nominal || null } : await yeniTasarim(ms, cfg, id);
  if (!msg) return;
  $('#loadMsg').textContent = 'Görev kuruluyor…';
  const design = aracaGore(msg, cfg);
  if (design) fizik.gorev({ ...msg, design, landing: landingMode });
}
// seçili araç düzenindeki tasarım; kullanıcının aracı bu düzende inemiyorsa null (neden gösterilir)
function aracaGore(msg, cfg) {
  const design = vehicleMode === 'two' ? twoStageDesign(msg.design, ikiKademe(cfg.lander)) : msg.design;
  try { checkLander(design); return design; } catch (err) { designFailed(String(err.message || err)); return null; }
}
// arayüz tasarım bekleme durumuna geçer; kurulu görev durur
function tasarimaGec(ms, dateStr) {
  S.START_MS = ms; pendingDate = dateStr; S.designing = true; S.latest = null; tasarimHatasi = false;
  $('#dateInput').value = dateStr; ui.beginDesign(dateStr);
  nominalDurdur();
  send({ cmd: 'pause', on: true });
  oynatmaDurdu();
  if (!(brief && brief.active)) { $('#loading').style.display = 'grid'; $('#loadBar').style.width = '0%'; $('#loadBack').hidden = true; }      // brifingde örtü yok: brifing kendi bekleme göstergesini gösterir
  $('#loadMsg').textContent = 'Görev tasarlanıyor: ' + dateStr;
  ayRefresh();
}
export function tasarimIlerledi(m, f) {
  $('#loadMsg').textContent = m; if (f != null) yuklemeCubugu(f);
  ui.designLog(m);
}
// hesaplanan tasarım; bu arada yeni bir tasarım başladıysa ya da tasarlanamadıysa null
async function yeniTasarim(ms, cfg, id) {
  const tStart = tOfUtcMs(ms) - 86400;
  try {
    await new Promise((r) => setTimeout(r, 30));                    // katman görünsün
    makeLive(S.K.spk, S.K.pck, S.K.eo, tStart);
    const design = await designMissionAsync(tOfUtcMs(ms), (m, f) => { if (id === designSeq) tasarimIlerledi(m, f); },
      () => id !== designSeq, cfg, { retry: true });            // Tasarla: tasarlanamayan pencereden sonraki aydınlanma penceresi denenebilir
    if (!design || id !== designSeq) return null;
    designCache.set(cacheKey(ms, cfg), { tStart, design, nominal: null });
    return { startMs: ms, tStart, design, nominal: null };
  } catch (err) {
    if (id === designSeq) designFailed(String(err.message || err));
    return null;
  }
}
export function designFailed(ham) {
  const m = hataMetni(ham);                                                // İngilizcede neden önce çevrilir (i18n.js)
  tasarimHatasi = true;
  if (/gönderemez/.test(ham) && ui.rocket !== rocketOk) {                     // roketin yakıtı yetmedi: önceki rokete dön (Geri dön düğmesi onunla tasarlar)
    ui.setRocket(rocketOk, m + '.');
    sakla('ls19.rocket', ui.rocket);
  }
  $('#loadMsg').textContent = tr('Tasarım başarısız: {0}', m); $('#loadBack').hidden = false;
  $('#loadBack').textContent = kurulan ? goodDate + ' görevine dön' : 'Varsayılan göreve dön';
  ui.designMsg(tr('Bu tarih için tasarım başarısız: {0}', m));
  if (brief && brief.waiting) { $('#loading').style.display = 'none'; brief.onFail(m); }          // brifing: hata brifingde gösterilir, seçimler değiştirilebilir; brifing görev kurulmadan kapanırsa örtü geri gelir (brief.onClose)
}
