// Profil karşılaştırması (app.js'ten ayrıldı): seçili tarih ve roketle her hazır profilin tasarımı (yörünge optimizasyonu görünümü).
// Önbellekteki tasarımlar hemen gösterilir, eksikler sırayla hesaplanıp önbelleğe yazılır; yeni bir tasarım başlarsa ya da cancel() çağrılırsa durur.
import { designMissionAsync, PROFILES } from './design.js';
import { S } from './appstate.js';
import { DesignJob } from './designjob.js';
import { kisa } from './windowscan.js';

export class ProfileCompare {
  // deps: { ui, cachedDesign(ms, cfg), designCache (Map), cacheKey(ms, cfg), tOfUtcMs, missionEtWindow(tStart, cfg) }; başlangıç günü ve tasarım durumu ortak durumdan (appstate.js)
  constructor(deps) { Object.assign(this, deps); this.comparing = false; this.cancelled = false; this.job = new DesignJob(); this.errors = new Map(); }
  cancel() { this.cancelled = true; this.job.drop(); }
  // profil + seçili roket (kullanıcınınki tanımıyla), iniş aracı, rampa ve Ay iniş yeri: satıra tıklayınca tasarlanacak görevin aynısı (ui.setConfig profilde bunları korur)
  cfg(key) { const c = this.ui.getConfig(); return { ...PROFILES[key].cfg, rocket: this.ui.rocket, ozel: c.ozel, lander: c.lander, site: c.site, moonSite: c.moonSite }; }
  // başarısız tasarımın nedeni, tasarım önbelleğiyle aynı anahtarla saklanır: tarih, roket ya da iniş yeri değişince eski neden kendiliğinden görünmez olur
  rows() {
    const ms = S.START_MS;
    return Object.entries(PROFILES).map(([key, p]) => {
      const cfg = this.cfg(key), c = this.cachedDesign(ms, cfg), err = c ? null : this.errors.get(this.cacheKey(ms, cfg));
      return { key, name: p.name, D: c ? c.design : null, ...(err ? { err } : {}) };
    });
  }
  refresh(status) { if (!this.comparing) this.ui.setCompare(this.rows(), status ?? ''); }
  // iş parçacığında, kurulamazsa ana iş parçacığında adım adım; döner: tasarım | null (durduruldu)
  async design(job, prog) {
    const stop = () => this.cancelled || S.designing;
    let D = this.noWorker ? undefined : await this.job.run({ ...job, win: this.missionEtWindow(job.tStart, job.cfg) }, prog, stop);
    if (D === undefined) D = await designMissionAsync(job.tFrom, prog, stop, job.cfg);
    return D && !stop() ? D : null;
  }
  async run() {
    if (this.comparing || S.designing) return;
    this.comparing = true; this.cancelled = false; this.errors.clear();                       // yeniden istenen karşılaştırma başarısız olanları da yeniden dener
    const ms = S.START_MS, rows = this.rows(), cfgs = Object.fromEntries(rows.map((r) => [r.key, this.cfg(r.key)])), tFrom = this.tOfUtcMs(ms), tStart = tFrom - 86400, show = (msg) => this.ui.setCompare(rows, msg);
    try {
      for (const r of rows) {
        if (r.D) continue;
        const cfg = cfgs[r.key], id = this.cacheKey(ms, cfg);                                 // seçim karşılaştırma sürerken değişirse satırlar baştaki seçimle kalır
        r.busy = true; show(`${r.name} hesaplanıyor…`);
        try {
          r.D = await this.design({ tFrom, tStart, cfg }, (m) => show(`${r.name}: ${kisa(m, 70)}`));
          if (!r.D) break;
          this.designCache.set(id, { tStart, design: r.D, nominal: null });
        } catch (err) { r.err = 'tasarım başarısız: ' + kisa(err.message || err); this.errors.set(id, r.err); }
        r.busy = false; show('');
      }
    } finally { this.comparing = false; this.job.drop(); this.refresh(''); }
  }
}
