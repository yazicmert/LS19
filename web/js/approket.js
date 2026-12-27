// Roket, fırlatma rampası, pencere tarayıcısı ve profil karşılaştırması: görevi değiştiren seçimler yeniden tasarım başlatır.
import { S } from './appstate.js';
import { PROFILES } from './design.js';
import { RocketSheet } from './rocketsheet.js';
import { LaunchUI } from './launchui.js';
import { WindowScanner } from './windowscan.js';
import { ProfileCompare } from './profilecompare.js';
import { inclRange, minIncl, LEGACY_SITE } from './pads.js';
import { $ } from './uiutil.js';
import { sakla } from './appekran.js';
import { ui } from './appfizik.js';
import { pendingDate, startDesign, cachedDesign, designCache, cacheKey } from './apptasarim.js';
import { DEFAULT_DATE, tOfUtcMs, missionEtWindow } from './appzaman.js';

// Roket TLI kademesini (itki, Isp, park yörüngesindeki yakıt) değiştirir → görev yeniden tasarlanır. Roket bu aracı Ay'a gönderemezse (yakıt yetmez)
// tasarım hata verir: önceki rokete dönülür ve neden gösterilir (designFailed)
let launch, scanner, compare;
export { launch, scanner, compare };
const siteIncl = (st) => (st ? (st.az ? inclRange(st.lat, st.az) : [minIncl(st.lat), 90]) : inclRange(LEGACY_SITE.lat, LEGACY_SITE.az));
const seciliGun = () => $('#dateInput').value || pendingDate || DEFAULT_DATE;
const enKucukEgim = (ir) => { $('#cfgEi').min = String(ir ? ir[0] : 0); };
// Rampayı değiştirir; park eğimi eski rampanın en küçüğündeyse yeni rampanın en küçüğüne taşınır (ör. Baykonur 46,0° → Kourou'da da 46° kalmasın).
// Yeni rampanın eğim aralığını döndürür
function rampayaGec(st) {
  const c = ui.getConfig(), lo0 = (siteIncl(ui.site) || [28.7])[0], ir = siteIncl(st);
  ui.site = st;
  if (ir && Math.abs(c.earth.inc - lo0) < 0.05) c.earth.inc = ir[0];
  ui.setConfig({ ...c, site: st || null });
  return ir;
}
// roketi ve (gerekirse) roketin gerçek rampasını uygular; tasarlamaz (ui.onRocket ve brifing)
export function applyRocket(id) {
  ui.setRocket(id);
  sakla('ls19.rocket', ui.rocket);
  const p = launch.padFor(id);                                                  // gerçek roket yalnız kendi rampalarından: gerekirse ilkine geçilir (null = varsayılan LC-39B)
  if (p !== undefined) { rampayaGec(p); ui.setRocket(id, `Rampa ${p ? p.name : LEGACY_SITE.short} olarak değiştirildi (roketin gerçek rampası).`); }
  launch.syncRocket();
}
export function kurRoketKarti() {
  const rocketSheet = new RocketSheet(document.getElementById('rocketSheet'), { onFly: (id) => ui.onRocket(id) });
  ui.onRocketInfo = (id) => rocketSheet.open(id);
}
// fırlatma rampası (dünyadaki yörüngesel rampalar) ve fırlatma pencereleri tarayıcısı (launchui.js)
export function kurRampa() {
  launch = new LaunchUI({
    getRocket: () => ui.rocket,
    onSite: (st) => {
      if (S.designing) { launch.setSite(ui.site); return; }
      enKucukEgim(rampayaGec(st));
      compare.cancel(); scanner.cancel();
      startDesign(seciliGun());
    },
    onScan: () => scanner.scan(),
    onDay: () => scanner.day(),
    onPickInc: (inc) => {                                                           // günlük penceredeki fırsat: aynı gün, o park eğimiyle
      if (S.designing) return; scanner.cancel();
      const c = ui.getConfig(); c.earth.inc = inc; ui.setConfig(c);
      startDesign(seciliGun());
    },
    onPick: (d) => { if (!S.designing) { scanner.cancel(); $('#dateInput').value = d; startDesign(d); } },
  });
  scanner = new WindowScanner({ ui, launch, siteIncl, tOfUtcMs, missionEtWindow, dateStr: () => $('#dateInput').value || DEFAULT_DATE });
  ui.onSiteSync = (st) => { launch.setSite(st); enKucukEgim(siteIncl(st)); };
  ui.onRocket = (id) => {
    if (S.designing || id === ui.rocket) return;
    applyRocket(id);
    compare.cancel(); scanner.cancel();
    startDesign(seciliGun());
  };
}
// profil karşılaştırması (yörünge optimizasyonu görünümü)
export function kurKarsilastirma() {
  compare = new ProfileCompare({ ui, cachedDesign, designCache, cacheKey, tOfUtcMs, missionEtWindow });
  ui.onCompare = () => compare.run();
  ui.onProfile = (key) => {
    if (!PROFILES[key] || S.designing) return;
    compare.cancel();
    ui.setConfig(PROFILES[key].cfg);
    startDesign($('#dateInput').value || DEFAULT_DATE);
  };
}
