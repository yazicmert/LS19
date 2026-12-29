// Yüzey parçalarının indirilmesi (yuzey3b/karo.js'ten ayrıldı; TileLayer'a karıştırılır): öncelikli kuyruk, adreslerin denenmesi, çözme.
// Bozuk ağ: yanıt vermeyen istek TIMEOUT_MS sonra bırakılır · başarısız parça artan aralıkla yeniden denenir (RETRY: 15 sn … 5 dk; 404 = parça yok: hemen en
// uzunu) · art arda DOWN_N başarısızlıkta sunucu "erişilemiyor" sayılır: katman bekler, sonra tek istekle yoklar; yanıt gelince ya da bağlantı dönünce sürer.
import * as THREE from 'three';
import { bitmapSupported } from '../temel3b/index.js';
import { karoBellek } from '../karobellek.js';

const STALE_MS = 2500, KUYRUK_MS = 6000;                 // bu kadar süredir istenmeyen sürmekteki / bekleyen istek bırakılır
const CACHE_NAME = 'ls19-yuzey-v1';                      // 'ls19-tiles-v1' olamaz: kalkış zemini (kalkis3b/zemin.js) o adı eski önbellek diye siler
export const RETRY = [15e3, 30e3, 60e3, 120e3, 300e3], TIMEOUT_MS = 45000, DOWN_N = 12;
const YOK = [400, 404, 410];                             // sunucu yanıt verdi: parça yok (401, 403, 429, 5xx: sunucu geri çeviriyor)
let netBack = -1e9;                                      // bağlantının geri geldiği an: bekleyen yeniden denemeler hemen yapılır
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', () => { netBack = performance.now(); });

const karo = karoBellek({ ad: CACHE_NAME, enCok: 4000, kalan: 3000, her: 300 });
// atılan dokunun çözülmüş piksel belleğini bırak
export const closeBitmap = (t) => {
  const im = t && t.image;
  if (im && typeof im.close === 'function') try { im.close(); } catch (err) { /* zaten kapalı */ }
};

async function bitmapDokusu(blob) {
  const bm = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const t = new THREE.Texture(bm); t.flipY = false;
  t.onUpdate = () => { t.onUpdate = null; bm.close(); };                                    // GPU'ya yüklenince çözülmüş piksel belleği bırakılır (yüzlerce parça × 1 MB)
  return t;
}
// yedek: flipY'yi sessizce yok sayan tarayıcılarda parçalar ters çıkmasın
async function imgDokusu(blob) {
  const img = new Image(), u = URL.createObjectURL(blob);
  img.src = u;
  try { await img.decode(); } finally { URL.revokeObjectURL(u); }
  const t = new THREE.Texture(img); t.flipY = true; return t;
}

export class TileFetch {
  // n parçasını prio önceliğiyle iste (küçük olan önce); ahead: henüz gerekmiyor, önceden isteniyor
  request(n, prio, ahead = false) {
    const e = this.cache.get(n.key), now = performance.now();
    if (e) { this.yenidenIste(e, prio, ahead, now); return; }
    const yeni = { tex: null, ready: null, loading: false, queued: true, ahead, last: this.frame, t: now, n, prio, ctl: null };
    this.cache.set(n.key, yeni); this.queue.push(yeni);
  }
  yenidenIste(e, prio, ahead, now) {
    e.last = this.frame; e.t = now;
    if (!ahead) e.ahead = false;
    if (e.failed && (now > e.retryAt || netBack > e.failedAt)) { e.failed = false; this.kuyruga(e, prio); return; }        // geçici hatada yeniden dene
    if (prio < e.prio) e.prio = prio;
    // kuyruktan düşmüş (uzun süre istenmemiş) ama şimdi yine gerekli: yeniden kuyruğa al — yoksa parça sonsuza dek eksik kalırdı
    const sonuclandi = e.tex || e.ready || e.empty || e.failed;
    if (!sonuclandi && !e.loading && !e.queued) this.kuyruga(e, prio);
  }
  kuyruga(e, prio) { e.prio = prio; e.queued = true; this.queue.push(e); }

  // adresleri sırayla dene; yeterli büyüklükte ilk yanıt kazanır (HLS'te günlük şeritler boş olabilir); hiçbiri yoksa null
  async getBlobs(urls, ctl, e = null) {
    let last = null, err = null;
    for (const u of urls) {
      try { last = await this.getBlob(u, ctl); } catch (hata) {
        if (hata && hata.name === 'AbortError') throw hata;
        err = hata; continue;                                                                // henüz yayımlanmamış tarih vb.: sonrakini dene
      }
      if (!this.minBytes || last.size >= this.minBytes) { if (e) e.src = u; return last; }    // src: kazanan adres (HLS'te görüntünün günü: surfacebadge.js)
    }
    if (this.minBytes && last) return null;                                                  // yanıt geldi ama hepsi boş: veri yok
    throw err || new Error('veri yok');
  }
  getBlob(url, ctl) { return karo(url, ctl.signal); }
  async decode(blob) {
    if (await bitmapSupported()) {                                                           // tarayıcı flipY'yi uyguluyor (yoklama temel3b/doku.js'te): çözme ana iş parçacığı dışında
      try { return await bitmapDokusu(blob); } catch (err) { /* aşağıdaki <img> yoluna düş */ }
    }
    return imgDokusu(blob);
  }

  // her karede: süresi dolan ve gerekmeyen istekleri bırak, boş yuvaları kuyruğun başındakilerle doldur
  pump(now) {
    this.gereksizleriBirak(now);
    if (this.queue.length) this.kuyruguDuzenle(now);
    if (netBack > this.downAt) this.downUntil = 0;
    if (now < this.downUntil) return;                                                        // sunucuya erişilemiyor: bekle
    const conc = this.downK ? 1 : this.concurrency;                                          // yoklama: tek istek
    while (this.loading.size < conc && this.queue.length) this.indir(this.queue.shift(), now);
  }
  gereksizleriBirak(now) {
    if (!this.loading.size) return;
    // yanıt vermeyen istek: yuvayı sonsuza dek tutmasın (abort → gelmedi() başarısız sayar)
    for (const e of this.loading) if (now - e.t0 > TIMEOUT_MS && !e.late) { e.late = true; e.ctl.abort(); }
    for (const e of [...this.loading]) if (now - e.t > STALE_MS && e.last < this.frame - 30) {
      if (e.ctl) e.ctl.abort();
      this.loading.delete(e); this.cache.delete(e.n.key);
    }
  }
  kuyruguDuzenle(now) {
    this.queue = this.queue.filter((e) => {
      const keep = this.cache.get(e.n.key) === e && !e.loading && now - e.t < KUYRUK_MS;
      if (!keep) e.queued = false;
      return keep;
    });
    this.queue.sort((a, b) => a.prio - b.prio);
  }
  indir(e, now) {
    const { z, x, y } = e.n;
    e.queued = false; e.loading = true; e.late = false; e.t0 = now; e.ctl = new AbortController(); this.loading.add(e);
    this.getBlobs(this.urls ? this.urls(z, x, y) : [this.url(z, x, y)], e.ctl, e).then((b) => (b ? this.decode(b) : null))
      .then((t) => this.geldi(e, t)).catch((err) => this.gelmedi(e, err));
  }
  geldi(e, t) {
    this.loading.delete(e); e.loading = false;                                               // loading burada kapanmalı: evict yüklenen parçayı atmaz
    this.failRun = 0; this.downK = 0; this.downUntil = 0;
    if (!t) { e.empty = true; return; }                                                      // bu parçada veri yok (taban doku kalır)
    if (this.cache.get(e.n.key) !== e) { t.dispose(); closeBitmap(t); return; }
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    e.ready = t; this.okCount++; this.nReady++;
  }
  gelmedi(e, err) {
    this.loading.delete(e); e.loading = false;
    if (this.cache.get(e.n.key) !== e) return;                                               // iptal edilen istek (artık gerekmiyor)
    const at = performance.now(), yok = err && YOK.includes(err.status);
    e.failed = true; e.failedAt = at; e.nFail = (e.nFail || 0) + 1;
    e.retryAt = at + RETRY[yok ? RETRY.length - 1 : Math.min(e.nFail, RETRY.length) - 1];
    this.fails++;
    if (yok) { this.failRun = 0; this.downK = 0; return; }
    this.failRun++;
    if ((this.failRun >= DOWN_N || this.downK) && at >= this.downUntil) this.sunucuKapali(at);
  }
  // sunucu erişilemiyor sayılır: sonraki yoklamaya dek bekle (aralık her yoklamada büyür)
  sunucuKapali(at) {
    this.downAt = at; this.downUntil = at + RETRY[Math.min(this.downK, RETRY.length - 1)]; this.downK++;
  }
}
