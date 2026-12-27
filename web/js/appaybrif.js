// Görev brifingi (brifing.js): Ay görevinin girişi. Seçimler yapılandırmaya yazılır, görev bir kez tasarlanır; sonra rampadan (kalkış), yörüngeden ya da
// fragmanla başlar (appkalkis.js gorevBaslat).
import { S } from './appstate.js';
import { PROFILES } from './design.js';
import { Briefing } from './brifing.js';
import { DesignJob } from './designjob.js';
import { LEGACY_SITE, padShort } from './pads.js';
import { CUSTOM_ID, rocketOf, setCustomRocket, customSpec } from './rockets.js';
import { $ } from './uiutil.js';
import { briefs } from './appbrif.js';
import { sakla, world } from './appekran.js';
import { ui } from './appfizik.js';
import { gorevBaslat, ascent } from './appkalkis.js';
import { launch, compare, scanner, applyRocket } from './approket.js';
import { vehicleMode, aracSakla, setLanding, syncLanding, landingMode } from './appsecim.js';
import { cacheKey, cachedDesign, designCache, startDesign, tasarimHatasi } from './apptasarim.js';
import { tOfUtcMs, missionEtWindow, DEFAULT_DATE } from './appzaman.js';

export let brief = null;
// brifing: seçilen yer, tarih, roket (ve rampası) ile bir profilin gerçek tasarımı: önbellek (hazır tasarımlar dahil) ya da iş parçacığı (designwork.js).
// Sonuç ortak önbelleğe yazılır: brifingin sonundaki "Görevi tasarla" aynı seçimle anında biter. Yol (design.js missionPath) çizim içindir
const briefJob = new DesignJob(), briefPaths = new Map();
// roketin uçacağı rampa: kendi rampası, yoksa seçili olan
const rampaOf = (id) => { const p = launch.padFor(id); return p !== undefined ? p : ui.site; };
async function briefDesign(sel, key, onProg, stop) {
  const ms = Date.parse(sel.date + 'T00:00:00Z'); if (!Number.isFinite(ms) || !S.K) return null;
  const cfg = { ...PROFILES[key].cfg, rocket: sel.rocket, ...(sel.rocket === CUSTOM_ID ? { ozel: sel.ozel } : {}), lander: sel.lander || undefined, site: rampaOf(sel.rocket) || undefined, moonSite: sel.site };
  const ck = cacheKey(ms, cfg), tFrom = tOfUtcMs(ms);
  const is = (tStart, ek) => briefJob.run({ tFrom, tStart, cfg, win: missionEtWindow(tStart, cfg), ...ek }, onProg, stop);
  let hit = cachedDesign(ms, cfg);
  if (!hit) {
    const tStart = tFrom - 86400, D = await is(tStart, { path: true });
    if (!D) return null;                                                      // iptal ya da iş parçacığı yok
    hit = { tStart, design: D, nominal: null }; designCache.set(ck, hit); briefPaths.set(ck, briefJob.lastPath);
  } else if (!briefPaths.has(ck) && !stop()) {
    // hazır tasarımın yolu yalnız çizim içindir: hesaplanamazsa tasarım yine geçerli (şematik çizim kalır)
    await is(hit.tStart, { pathFor: hit.design }).catch(() => null); if (briefJob.lastPath) briefPaths.set(ck, briefJob.lastPath);
  }
  return { D: hit.design, path: briefPaths.get(ck) || null };
}
// roketin rampası: brifinglerin roket adımındaki işaret (ad: roket · rampa)
export function padOfRocket(id) {
  const q = rampaOf(id) || LEGACY_SITE;
  return { lat: q.lat, lon: q.lon, name: `${rocketOf(id).short} · ${q.short || padShort((/(Space )?Launch Complex\s+\S+/.exec(q.name) || [q.name])[0])}` };
}
// brifingin seçimleri → görev
async function secimiTasarla(sel) {
  compare.cancel(); scanner.cancel();
  if (sel.rocket === CUSTOM_ID) setCustomRocket(sel.ozel);                   // kullanıcının roketi önce kurulur (ui.setRocket isRocket'a bakar)
  if (sel.rocket !== ui.rocket) applyRocket(sel.rocket);
  ui.setConfig({ ...PROFILES[sel.profile].cfg, moonSite: sel.site, lander: sel.lander || null });
  if (sel.vehicle && sel.vehicle !== vehicleMode) aracSakla(sel.vehicle);
  if (sel.landing) setLanding(sel.landing);
  syncLanding();
  sakla('ls19.rocket', ui.rocket);
  await startDesign(sel.date);
}
export function kurAyBrifingi() {
  brief = new Briefing({ world, ui, root: $('#app'), latest: () => S.latest, defs: () => S.K && S.K.defs,
    preload: (id) => ascent.preload(id, rampaOf(id)),                          // seçilen roket ve rampası: kalkış beklemeden açılsın
    live: briefDesign, liveStop: () => briefJob.drop(),
    padOf: padOfRocket,                                                        // roket adımı: rampa işareti
    current: () => ({ site: $('#cfgMoonSite').value, date: $('#dateInput').value || DEFAULT_DATE, profile: ui.profileKeyOf(ui.getConfig()), rocket: ui.rocket, vehicle: vehicleMode, landing: landingMode,
      ozel: customSpec(), lander: ui.lander }),
    design: secimiTasarla,
    launch: gorevBaslat,
    onClose: () => { if (tasarimHatasi) $('#loading').style.display = 'grid'; } });
  briefs.ay = brief;
  $('#btnBrief').addEventListener('click', () => { if (!S.designing) { brief.open('new'); brief.go(0); } });
}
