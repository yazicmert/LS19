// Fırlatmalar sekmesi: üç görünüm.
//   Yaklaşan  — canlı LL2 kayıtları (launches.js): satıra dokununca ayrıntı (görev, müşteri, roket ve itici istatistikleri, iniş, pencere,
//               hava, canlı yayın, yılın kaçıncı fırlatması, görev yükü); kesin saatli olanda canlı geri sayım.
//   Geçmiş    — 1957'den bugüne veritabanı (launchdb.js, GCAT — J. McDowell, CC-BY-4.0) ve veritabanından yeni son günlerin LL2 kayıtları:
//               arama (roket, görev, COSPAR, yer, kuruluş, ülke, yük adı), yıl/ülke/sonuç/amaç süzgeci; ayrıntıda yörünge, itici ve yükler
//               (payloadui.js: her yükün amacı, araştırma alanı, bugünkü durumu, Vikipedi özeti, yörünge çizimi, yörüngedekiler için 3B'de izle).
//   İstatistik — seçili yılın sayıları, yıllara göre fırlatmalar (tek seri sütun; seçili yıl vurgulu, üzerine gelince değer; tıklayınca o yıl),
//               en çok fırlatan roketler / ülkeler / yerler ve ana yükün amacına göre dağılım (dokununca Geçmiş o süzgeçle açılır).
// Veritabanı yalnız Geçmiş ya da İstatistik ilk açılınca indirilir. Kaynak verisi (roket, görev, açıklama) çevrilmez: translate="no".
// Görünümler launchlive.js, launchhistory.js ve launchstats.js'tedir (LaunchPanel'e karıştırılır); satır ve ayrıntı parçaları launchrow.js.
import { kaynaklari, kaynakT } from './launchdata.js';
import { veriGunu, loadLaunchDb } from './launchdb.js';
import { cdText } from './launchcal.js';
import { PayloadView } from './payloadui.js';
import { fmt, yasMetni, eskiMi } from './format.js';
import { $, mk } from './uiutil.js';
import { applyIcons } from './icons.js';
import { t, hataMetni } from './i18n.js';
import { mixin } from './mixin.js';
import { noTr, dateLong, button } from './launchrow.js';
import { LaunchLive } from './launchlive.js';
import { LaunchHistory, NOF, PAGE } from './launchhistory.js';
import { LaunchStats } from './launchstats.js';
export { eksenAdimi } from './launchstats.js';

const link = (txt, u) => { const a = noTr(mk('a', null, txt)); a.href = u; a.target = '_blank'; a.rel = 'noopener'; return a; };

export class LaunchPanel {
  constructor({ launches, sats, follow }) {
    Object.assign(this, { launches, sats, follow });
    this.root = $('#launchList'); this.view = 'yak'; this.open = null; this.db = null; this.dbErr = null; this.dbLoading = false;
    this.f = NOF(); this.shown = PAGE; this.statYear = new Date().getUTCFullYear(); this.cdEl = null;
    this.pv = new PayloadView({ sats, follow, search: (q) => { this.f = { ...NOF(), q }; this.shown = PAGE; this.setView('gec'); } });
    if (!this.root) return;
    this.build();
  }
  build() {
    const seg = mk('div', 'tk-seg lp-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Fırlatma görünümü');
    for (const [v, lab] of [['yak', 'Yaklaşan'], ['gec', 'Geçmiş'], ['ist', 'İstatistik']]) {
      const b = button(null, lab, () => this.setView(v)); b.dataset.v = v; seg.appendChild(b);
    }
    this.seg = seg; this.body = mk('div', 'lp-body'); this.src = mk('p', 'note lp-src');
    this.root.replaceChildren(seg, this.body, this.src);
    this.syncSeg();
  }
  syncSeg() { this.seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === this.view ? 'true' : 'false')); }
  setView(v) {
    this.view = v; this.open = null; this.syncSeg();
    if ((v === 'gec' || v === 'ist') && !this.db && !this.dbLoading) this.loadDb();
    this.render();
  }
  async loadDb() {
    this.dbLoading = true; this.dbErr = null;
    try { this.db = await loadLaunchDb(); } catch (e) { this.dbErr = hataMetni(e); }
    this.dbLoading = false;
    if (this.view === 'gec' && this.list && this.list.isConnected) this.historyLoaded(); else this.render();
  }
  visible() { return this.root && !this.root.closest('.tabpage').hidden; }
  render() {
    if (!this.root) return;
    this.cdEl = null;
    if (this.view === 'yak') this.renderUpcoming();
    else if (this.view === 'gec') this.renderHistory();
    else this.renderStats();
    applyIcons(this.body);
  }
  // her saniye (launchcal.tick): açık ayrıntının geri sayımı
  tick() { if (this.cdEl && this.cdEl.isConnected) { const s = cdText(this.cdEl._l); if (s && this.cdEl.textContent !== s) this.cdEl.textContent = s; } }
  // katalogdaki uydular değişti (uydu verisi yüklendi)
  satsChanged() { if (this.view !== 'ist' && this.open && this.visible()) this.catalogChanged(); }
  // canlı katalog yenilendi ya da ilk fırlatma listeden düştü. Geçmiş'te yalnız liste yeniden kurulur: arama kutusu yerinde kalır, yazan kişinin
  // odağı ve yazdığı kaybolmaz. İstatistik canlı katalogdan yalnız kaynak satırını alır.
  catalogChanged() {
    if (!this.root) return;
    if (this.view === 'gec' && this.list && this.list.isConnected) this.renderHistoryList();
    else if (this.view === 'ist' && this.db) this.setSrc(null, true);
    else this.render();
  }
  toggle(key) {
    this.open = this.open === key ? null : key;
    if (this.view === 'gec') this.renderHistoryList(); else this.render();
  }

  // ---------------------------------------------------------------- kaynak satırları; db: veritabanı da kullanılıyor
  setSrc(cat, db = false) {
    const c = cat || this.launches.cat, satirlar = [...(db ? [this.dbSource()] : []), ...(c ? [this.liveSource(c, db)] : [])];
    this.src.replaceChildren(...satirlar.flatMap((s, k) => (k ? [mk('br'), ...s] : s)));
    if (!db) this.src.append(mk('br'), mk('span', null, 'Saatler yerel saattir; T-0 kesinliği kaynağın bildirdiği kadardır.'));
  }
  dbSource() {
    const out = [mk('span', null, 'Geçmiş:'), ' ', link('GCAT — J. McDowell, planet4589.org', 'https://planet4589.org/space/gcat'), ' (CC BY 4.0)'], m = this.db && this.db.meta;
    if (!m) return out;
    const gun = veriGunu(this.db);
    return [...out, ' · ', mk('span', null, `${fmt(m.n, 0)} fırlatma`), ' · ', mk('span', null, `veri: ${gun !== null ? dateLong(gun) : m.veri}`)];
  }
  // karma takvimde iki kaynak
  liveSource(c, db) {
    const out = [mk('span', null, db ? 'Son günler:' : 'Kaynak:'), ' '];
    kaynaklari(c, db).forEach((x, i) => {
      const an = kaynakT(c, x, db);
      out.push(...(i ? [' · '] : []), link(t(x.t), x.u), ' · ', mk('span', eskiMi(an) ? 'veri-eski' : null, `${yasMetni(Date.now() - an)} önce alındı`));
    });
    return out;
  }
}
mixin(LaunchPanel, LaunchLive, LaunchHistory, LaunchStats);
