// Canlı veri güncelleyici: 10 dakikada bir /api/surum'u sorar; sürümü değişen kaynağın katmanını yeniden yükler.
// Kaynakların kendi kuralları sunucuda uygulanır (CelesTrak aynı veriyi 2 saatten sık vermez, JPL SBDB/Sentry günlük, Launch Library 2 saatte 15 istek),
// bu yüzden sık denetim kaynağa yük bindirmez: çoğu denetim "değişiklik yok" ile biter.
import { LOC, t } from './i18n.js';
import { HM, yasMetni } from './format.js';
import { indir } from './veriindir.js';
const CHECK_MS = 10 * 60 * 1000;

// kaynağın ziyaretçiye görünen adı (h anahtarları iç addır)
const kaynakAdi = (k) => ({ gp: t('uydu listesi'), neo: t('yakın asteroitler'), mb: t('ana kuşak'), sentry: 'Sentry', launch: t('fırlatmalar') })[k] || k;

export class Updater {
  // once: açılışta önce inmesi gereken kaynak; geri: onu bekleyen büyük kümeler. Yavaş ağda hepsi birlikte inince uydu listesi en sona kalıyordu.
  // Beklemenin üst sınırı var: ilk kaynak takılırsa öbürleri yine iner. Yalnız ilk denetimde uygulanır
  // veriAni: gösterilen verinin alındığı an ({ gp: ms, … }; bilinmeyen null). Bulutta /api/surum'un yas_s'i verinin yaşı değil, zaman kovasının
  // başından beri geçen süredir: kopyalama hattı günlerce dursa da "uydular 5 dk" yazıyordu
  // arkada: gizli sekmede de denetlensin mi (geçiş bildirimi açıkken); değilse dönüşte denetlenir
  constructor(handlers, { once = null, geri = [], bekleMs = 15000, veriAni = null, arkada = () => false } = {}) {
    this.veriAni = veriAni; this.arkada = arkada;
    this.once = once; this.geri = geri; this.bekleMs = bekleMs; this.onceP = new Promise((r) => { this.onceBitti = r; });
    this.h = handlers;                  // { gp: (v) => …, neo: (v) => …, mb: …, sentry: …, launch: … }
    this.seen = {}; this.okT = {}; this.last = null; this.next = null; this.info = null; this.err = null; this.onChange = null;
  }
  start() {
    this.check(true);
    setInterval(() => { if (!document.hidden || this.arkada()) this.check(false); }, CHECK_MS);
    document.addEventListener('visibilitychange', () => {        // sekme uzun süre arka plandaysa dönüşte hemen denetle
      if (!document.hidden && this.last && Date.now() - this.last > CHECK_MS) this.check(false);
    });
  }
  // sonradan gereken kaynak (deneyde çizilmeyen uydular): hemen yüklenir, sonra ötekilerle birlikte denetlenir
  ekle(k, f) { this.h[k] = f; return this.check(false); }
  // Sürüm ancak katman yüklenince "görülmüş" sayılır: işleyici hata fırlatır ya da false dönerse sonraki denetimde (10 dk) yeniden denenir.
  async check(first) {
    this.last = Date.now(); this.next = this.last + CHECK_MS;
    let s = null;
    try {
      s = await (await indir('api/surum', 10e3, { cache: 'no-store' })).json(); this.info = s; this.err = null;
    } catch (e) { this.err = 'Yeni veri olup olmadığı denetlenemedi; 10 dakikada bir yeniden denenir.'; console.warn('LS19 sürüm denetimi:', e.message); }
    const changed = [], jobs = [];
    for (const k of Object.keys(this.h)) {
      const v = s && s.kaynaklar && s.kaynaklar[k] ? s.kaynaklar[k].surum : null;
      if (v != null && this.seen[k] === null && this.okT[k]) {      // ilk denetim sürümü okuyamadı ama katman yüklendi: veri o zamandan beri değişmediyse yeniden indirme
        const yas = s.kaynaklar[k].yas_s;
        if (yas == null || yas * 1000 + 5000 >= Date.now() - this.okT[k]) this.seen[k] = v;
      }
      if (first || (v != null && v !== this.seen[k]) || !(k in this.seen)) {
        this.seen[k] = v;
        const sira = first && this.once in this.h && this.geri.includes(k) ? Promise.race([this.onceP, new Promise((r) => setTimeout(r, this.bekleMs))]) : Promise.resolve();
        jobs.push(sira.then(() => this.h[k](v)).then((r) => r !== false, () => false).then((ok) => {     // katmanlar kendi hatasını gösterir
          if (k === this.once) this.onceBitti();
          if (ok) { this.okT[k] = Date.now(); if (!first) changed.push(k); } else if (this.seen[k] === v) delete this.seen[k];
        }));
      }
    }
    await Promise.allSettled(jobs);
    this.lastChanged = changed;
    if (this.onChange) this.onChange();
  }
  text() {
    const hm = (ms) => (ms ? new Date(ms).toLocaleTimeString(LOC, HM) : '—');
    const an = this.veriAni && this.veriAni(), age = (x) => yasMetni(x > 0 ? Date.now() - x : NaN);
    const lines = [`Otomatik güncelleme: 10 dakikada bir denetim · son ${hm(this.last)}, sonraki ${hm(this.next)}${this.info ? (this.info.mod === 'bulut' ? ' (bulut)' : ' (yerel sunucu)') : ''}`];
    if (an) lines.push(`Veri yaşı: uydular ${age(an.gp)}, asteroitler ${age(an.neo)}, Sentry ${age(an.sentry)}, fırlatmalar ${age(an.launch)}`);
    if (this.lastChanged && this.lastChanged.length) lines.push('Son denetimde yenilenen: ' + this.lastChanged.map(kaynakAdi).join(', '));
    if (this.err) lines.push(this.err);
    return lines;
  }
}
