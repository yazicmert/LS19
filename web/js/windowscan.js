// Fırlatma pencereleri (app.js'ten ayrıldı): günlük pencere (aynı gün, menzilin izin verdiği park eğimleri: farklı azimut → farklı saat; her fırsatın
// fırlatma anındaki hava, önerilen: hava uygun olanlar arasında en az yakıt) ve sonraki N pencere taraması. Tarama tasarımı kendi iş parçacığında yapar ve ana iş
// parçacığının efemeris kaynağına dokunmaz; yalnız yedek yol (iş parçacığı yok) kaynağı değiştirir ve değiştirdiğini geri koyar. Durum: scanning (sürüyor), cancelled (durdurma isteği: cancel()).
import * as E from './engine.js';
import { makeLive } from './live.js';
import { designMissionAsync } from './design.js';
import { minIncl, LEGACY_SITE, dailyIncls } from './pads.js';
import { launchWeather, pickLaunch } from './weather.js';
import { S } from './appstate.js';
import { DesignJob } from './designjob.js';
import { hataMetni } from './i18n.js';

// tasarım iletisi: önce çevrilir, sonra kısaltılır (kesik Türkçe metnin sözlükte karşılığı yoktur)
export const kisa = (m, n = 200) => { const s = hataMetni(m); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// durdurulabilen bekleme: söz sonuçlanır ya da durdurma istenir (null)
const orStop = (p, stop) => new Promise((res, rej) => {
  const z = setInterval(() => { if (stop()) { clearInterval(z); res(null); } }, 200);
  p.then((x) => { clearInterval(z); res(x); }, (e) => { clearInterval(z); rej(e); });
});
const propNeed = (D) => (D.LANDER_NEED ?? D.STAGES.slice(1).reduce((q, x) => q + x.prop, 0)) + (D.TLI_NEED ?? D.STAGES[0].prop);     // iniş aracının ve TLI'ın gerektirdiği (tasarım tabanları olmadan): fırsatlar arasındaki gerçek fark
const propMargin = (D) => (D.STAGES[0].rocket && D.STAGES[0].rocket !== 'GENEL' ? D.STAGES[0].prop - D.TLI_NEED : null);                // gerçek roketin yakıt payı; genel kademe ihtiyaca göre boyutlanır, payı yoktur
const weatherOf = (L) => launchWeather(L.lat ?? LEGACY_SITE.lat, L.lon ?? LEGACY_SITE.lon, E.utcMsFromT(L.t_launch));
const pickRow = (rows) => pickLaunch(rows.map((r) => (r.D ? { t: r.D.LAUNCH.t_launch, cost: r.cost, wx: r.wx } : null)));

export class WindowScanner {
  // deps: { ui, launch (LaunchUI), siteIncl, tOfUtcMs, missionEtWindow, dateStr }; çekirdekler, tasarım ve tasarım durumu ortak durumdan (appstate.js)
  constructor(deps) { Object.assign(this, deps); this.scanning = false; this.cancelled = false; this.job = new DesignJob(); }
  cancel() { this.cancelled = true; this.job.drop(); }
  stopped() { return this.cancelled || S.designing; }
  // tasarım iş parçacığında (designjob.js); kurulamazsa ana iş parçacığında. Yedek yol kendi efemeris kaynağını kurar; bitince kaynak hâlâ onunkiyse eskisini geri koyar
  // (tarama sürerken gökyüzü görünümüne geçilmiş ya da başka görev kurulmuşsa o kaynağa dokunulmaz).
  async design(tFrom, cfg, prog) {
    const stop = () => this.stopped(), K = S.K, tStart = tFrom - 86400;
    let D = this.noWorker ? undefined : await this.job.run({ tFrom, tStart, cfg, win: this.missionEtWindow(tStart, cfg) }, prog, stop);
    if (D === undefined && !stop()) {
      await K.eph.ensure(...this.missionEtWindow(tStart, cfg));
      if (stop()) return null;                                                // dosya inerken durdurulduysa (yeni görev kurulmuş olabilir) kaynağa dokunulmaz
      const before = E.getProvider();
      makeLive(K.spk, K.pck, K.eo, tStart);
      const own = E.getProvider();
      try { D = await designMissionAsync(tFrom, prog, stop, cfg); } finally { if (E.getProvider() === own) E.setProvider(before); }
    }
    return D && !stop() ? D : null;
  }
  // ortak tarama döngüsü. step(k): bir satırı işler, false → tarama biter; end(): son çizim. Bir hata taramayı 'sürüyor' durumunda bırakmaz.
  async loop(n, step, end) {
    this.scanning = true; this.cancelled = false; let err = null;
    try { for (let k = 0; k < n && !this.stopped(); k++) if ((await step(k)) === false) break; }
    catch (e) { err = kisa(e.message || e); }
    finally { this.scanning = false; this.job.drop(); }
    end(err);
  }
  // günlük fırlatma penceresi: aynı gün, menzilin izin verdiği park eğimleriyle (farklı azimut → farklı saat) fırsatlar; her birinin fırlatma anındaki hava;
  // önerilen: hava uygun olanlar arasında en az yakıt (weather.js pickLaunch)
  async day() {
    if (this.scanning || S.designing || !S.K || !S.DESIGN) return;
    const cfg0 = this.ui.getConfig(), st = cfg0.site || LEGACY_SITE, ir = this.siteIncl(cfg0.site) || [minIncl(st.lat), 90];
    let rows = dailyIncls(Math.max(ir[0], minIncl(st.lat)), ir[1]).map((inc) => ({ inc, busy: true }));
    const n = rows.length, tFrom = this.tOfUtcMs(Date.parse(this.dateStr() + 'T00:00:00Z'));
    const step = async (k) => {
      const row = rows[k]; this.launch.setDay(rows, `${k + 1}/${n}: eğim ${row.inc}° tasarlanıyor…`, true, null);
      try {
        const cfg = JSON.parse(JSON.stringify(cfg0)); cfg.earth.inc = row.inc;
        const D = await this.design(tFrom, cfg, () => {}); if (!D) return false;
        const wx = await orStop(weatherOf(D.LAUNCH), () => this.stopped());
        Object.assign(row, { D, wx, busy: false, cost: propNeed(D), margin: propMargin(D) });
      } catch (err) { row.busy = false; row.err = kisa(err.message || err); }
      return true;
    };
    await this.loop(n, step, (err) => {
      const fail = err || (rows.find((r) => r.err) || {}).err;
      // aynı fırsata düşen eğimler (±10 dk): yalnız en az yakıtlı kalır; saate göre sıralı
      const uniq = [];
      for (const r of rows.filter((x) => x.D).sort((a, b) => a.D.LAUNCH.t_launch - b.D.LAUNCH.t_launch)) {
        const last = uniq[uniq.length - 1];
        if (!last || r.D.LAUNCH.t_launch - last.D.LAUNCH.t_launch >= 600) uniq.push(r); else if (r.cost < last.cost) uniq[uniq.length - 1] = r;
      }
      rows = uniq; const p = pickRow(rows);
      const msg = this.stopped() ? 'Durduruldu.' : rows.length ? (p.index >= 0 ? `${rows.length} fırsat · önerilen ★: ${p.why}` : `${rows.length} fırsat · ${p.why}`) : fail ? `Fırsat bulunamadı: ${fail}` : 'Fırsat bulunamadı.';
      this.launch.setDay(rows, msg, false, p);
    });
  }
  // sonraki N pencere: her biri bir öncekinin fırlatmasından 1 gün sonrasından aranır
  async scan(N = 4) {
    if (this.scanning || S.designing || !S.K) return;
    const cfg = this.ui.getConfig(), rows = []; let tFrom = this.tOfUtcMs(Date.parse(this.dateStr() + 'T00:00:00Z')), msgEnd = '';
    const step = async (k) => {
      const row = { from: E.utcString(tFrom).slice(0, 10), busy: true }; rows.push(row); this.launch.setScan(rows, `${k + 1}/${N} tasarlanıyor…`, true);
      try {
        const D = await this.design(tFrom, cfg, (m) => this.launch.setScan(rows, `${k + 1}/${N}: ${kisa(m, 70)}`, true)); if (!D) return false;
        Object.assign(row, { D, busy: false, dvTot: Object.values(D.DV || {}).reduce((q, x) => q + x, 0), cost: propNeed(D), margin: propMargin(D) });
        weatherOf(D.LAUNCH).then((w) => { row.wx = w; if (!this.scanning && this.shown === rows) this.launch.setScan(rows, msgEnd); }, () => {});        // hava sonradan gelir; yeni tarama başladıysa eski satırlar çizilmez
        tFrom = D.LAUNCH.t_launch + 86400; return true;
      } catch (err) { row.busy = false; row.err = kisa(err.message || err); return false; }
    };
    this.shown = rows;
    await this.loop(N, step, (err) => {
      for (let i = rows.length - 1; i >= 0; i--) if (rows[i].busy) rows.splice(i, 1);            // yarıda kesilen satır 'hesaplanıyor' diye kalmaz
      msgEnd = this.stopped() ? 'Tarama durduruldu.' : err || ''; this.launch.setScan(rows, msgEnd, false);
    });
  }
}
