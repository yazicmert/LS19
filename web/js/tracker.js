// Canlı uydu takibi: izleme listesi, gözlemci, yer izi ve kapsama dairesi (3B), geçiş tahmini ve bildirimler.
// Konumlar SatLayer'ın (CelesTrak GP + SupGP) kayıtlarından SGP4 ile; geçişler passes.js ile (Skyfield'la ~1 s uyumlu).
import * as THREE from 'three';
import * as E from './engine.js';
import * as P from './passes.js';
import * as EO from './earth.js';
import { placeScreenLabel, ortulu, etiketYap, halkaIsareti, cizgiYap, cizgiYaz } from './temel3b/index.js';
import { t as tr } from './i18n.js';
import { standartKadir } from './parlaklik.js';
import { saat, fark, dilimGecerli } from './gecissaati.js';

const LS_WATCH = 'ls19.watch.v1', LS_OBS = 'ls19.observer.v1', LS_NOTIFY = 'ls19.notify.v1';
// tz: konumun saat dilimi (IANA); geçiş saatleri bu dilimde yazılır (gecissaati.js)
export const CITIES = [
  { name: 'İstanbul', lat: 41.0082, lon: 28.9784, h: 0.04 }, { name: 'Ankara', lat: 39.9334, lon: 32.8597, h: 0.94 },
  { name: 'İzmir', lat: 38.4237, lon: 27.1428, h: 0.03 }, { name: 'Antalya', lat: 36.8969, lon: 30.7133, h: 0.05 },
  { name: 'Bursa', lat: 40.1885, lon: 29.0610, h: 0.10 }, { name: 'Konya', lat: 37.8746, lon: 32.4932, h: 1.02 },
  { name: 'Trabzon', lat: 41.0027, lon: 39.7168, h: 0.04 }, { name: 'Erzurum', lat: 39.9055, lon: 41.2658, h: 1.86 },
  { name: 'Diyarbakır', lat: 37.9144, lon: 40.2306, h: 0.67 }, { name: 'Van', lat: 38.5012, lon: 43.3730, h: 1.73 }].map((c) => ({ ...c, tz: 'Europe/Istanbul' }));
const HALK_ADI = { 48274: 'Tiangong (Tianhe)', 20580: 'Hubble (HST)' };      // katalogdaki adı (CSS, HST) halkın bildiği addan farklı olanlar
const DEFAULT_WATCH = [25544, 48274, 20580];                 // ISS, Tiangong (Tianhe), Hubble
const WATCH_COLORS = [0x5ee7ff, 0xff8fd8, 0xb6ff7a, 0xffc15e, 0xa99bff, 0xff7a7a, 0x7affc7, 0xfff17a];
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const AD_EN_AZ_PX = 40;                                      // Dünya'nın ekrandaki yarıçapı bundan küçükse adlar yazılmaz
export const TAKIP_MAX = 40;                                 // her uydu kare başına bir SGP4 ve geçiş taramasında ~90 ms: sınır eklerken söylenir, okurken kesilmez
// saklanan ya da girilen değerler: bozuksa null (çağıran varsayılana düşer ya da kullanıcıya söyler)
export const takipOku = (v) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((x) => Number.isInteger(x) && x > 0))] : null);
// { name, lat (°), lon (°), h (km) }; boylam 0–360 da verilebilir, −180…180'e çevrilir. Boş alan 0 sayılmaz
export function gozlemciOku(o) {
  const say = (x) => (x === '' || x == null || typeof x === 'boolean' ? NaN : +x);
  if (!o || typeof o !== 'object') return null;
  const lat = say(o.lat), lon = say(o.lon), h = o.h == null || o.h === '' ? 0 : +o.h;
  if (!(Math.abs(lat) <= 90) || !(lon >= -180 && lon <= 360) || !(h >= -0.5 && h <= 9)) return null;
  const g = { name: String(o.name || 'Özel konum').slice(0, 60), lat, lon: lon > 180 ? lon - 360 : lon, h };
  // dilim: verilmişse (geçerliyse) o; eski kayıtta yoksa aynı adlı ve aynı yerdeki yerleşik kentinki. Bilinmiyorsa alan yoktur
  const k = CITIES.find((c) => c.name === g.name && Math.hypot(c.lat - lat, c.lon - g.lon) < 0.5), tz = dilimGecerli(o.tz) ? o.tz : k && k.tz;
  return tz ? { ...g, tz } : g;
}
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* özel pencere */ } };

const HALKA = { cizgi: 6, yaricap: 20, nokta: 6 };                             // ortası noktalı halka: takip listesi ve gözlemci
export class Tracker {
  constructor(scene, labelsEl, sats) {
    this.scene = scene; this.labelsEl = labelsEl; this.sats = sats;
    this.watch = takipOku(load(LS_WATCH, null)) || [...DEFAULT_WATCH];
    this.renk = new Map(); for (const id of this.watch) this.renkVer(id);   // renk uyduyla kalır: listeden biri çıkınca ötekilerin rengi değişmez
    this.trackOn = new Set(this.watch.slice(0, 1));             // yer izi açık olanlar (varsayılan: ilk uydu)
    this.observer = gozlemciOku(load(LS_OBS, null)) || CITIES[0];
    this.notify = !!load(LS_NOTIFY, false);
    this.passes = []; this.passT = 0; this.timers = []; this.bildirilen = []; this.onChange = null; this.onToast = null;
    this.items = new Map();                                    // id -> { sprite, label, track, trackPast, foot, color }
    this.obsMark = halkaIsareti(scene, { renk: 0xffffff, boy: 0.012, sira: 9, ...HALKA, onde: false });          // gözlemci işareti
    this.obsLabel = etiketYap(labelsEl, 'lbl lbl-obs');
  }
  // ne: 'liste' | 'konum' | 'gecis' | 'iz' — arayüz yalnız ilgili bölümü yeniler (geçiş hesabı bitince konum formu yeniden yazılmaz)
  changed(ne) { if (this.onChange) this.onChange(ne); }
  // en az kullanılan ilk renk
  renkVer(id) {
    const say = WATCH_COLORS.map((c) => [...this.renk.values()].filter((x) => x === c).length), c = WATCH_COLORS[say.indexOf(Math.min(...say))];
    this.renk.set(id, c); return c;
  }
  colorOf(id) { return this.renk.get(+id) ?? WATCH_COLORS[0]; }

  // ---------------------------------------------------------------- liste ve gözlemci
  has(id) { return this.watch.includes(+id); }
  // eklenemezse (sınır dolu, geçersiz numara) false; nedeni kullanıcıya söylenir
  add(id) {
    id = +id; if (!Number.isInteger(id) || id <= 0) return false;
    if (this.has(id)) return true;
    if (this.watch.length >= TAKIP_MAX) { if (this.onToast) this.onToast(tr('Takip listesi dolu ({0} uydu): eklemek için önce birini çıkar.', TAKIP_MAX)); return false; }
    this.watch.push(id); this.renkVer(id); this.listeDegisti(); return true;
  }
  remove(id) {
    id = +id; if (!this.has(id)) return;
    this.watch = this.watch.filter((x) => x !== id); this.trackOn.delete(id); this.renk.delete(id); this.sil3b(id);
    this.passes = this.passes.filter((p) => p.id !== id); this.listeDegisti();
  }
  listeDegisti() { save(LS_WATCH, this.watch); this.passT = 0; this.changed('liste'); }
  sil3b(id) {
    const it = this.items.get(id); if (!it) return;
    for (const o of [it.sprite, it.track, it.trackPast, it.foot]) { this.scene.remove(o); o.material.dispose(); if (o !== it.sprite) o.geometry.dispose(); }      // işaret geometrisi ve dokusu ortaktır
    it.label.remove(); this.items.delete(id);
  }
  toggleTrack(id) { id = +id; if (this.trackOn.has(id)) this.trackOn.delete(id); else this.trackOn.add(id); this.changed('iz'); }
  // geçersiz konumda false (konum değişmez). Eski konumun geçişleri yeni konum için gösterilmez
  setObserver(o) {
    const g = gozlemciOku(o); if (!g) return false;
    this.hYok = o.h == null;                                             // yükseklik bilinmiyor (haritadan, tarayıcıdan): kabartmadan tamamlanır (yeriTamamla)
    this.observer = g; save(LS_OBS, g); this.passes = []; this.passT = 0; this.passBusy = false; this.passTok = (this.passTok || 0) + 1; this.changed('konum'); return true;
  }
  // aynı yer için sonradan öğrenilenler (kalkis3b/gozlem.js): bilinmiyorsa saat dilimi ve yükseklik (km); geçişler yeniden hesaplanır
  yeriTamamla({ lat, lon }, { tz, h }) {
    const o = this.observer; if (o.lat !== lat || o.lon !== lon) return;
    const n = gozlemciOku({ ...o, ...(!o.tz && tz ? { tz } : {}), ...(this.hYok && Number.isFinite(h) ? { h: Math.round(h * 1000) / 1000 } : {}) });
    if (!n || (n.tz === o.tz && n.h === o.h)) return;
    if (n.h !== o.h) { this.hYok = false; this.passT = 0; }
    this.observer = n; save(LS_OBS, n); this.changed('konum');
  }
  setNotify(on) { this.notify = on; save(LS_NOTIFY, on); this.schedule(); }
  // Gözlemci kamerası: gerçek konum (WGS-84 + yükseklik) ve jeodezik dikey, ICRF (passes.observerFrame; Dünya yönelimi earth.js)
  obsTrue(t) { const o = this.observer; return P.observerFrame(o.lat, o.lon, o.h || 0, E.earthIcrfToItrf(t)); }
  // Dünya küresi çizimindeki işaret için: küre üstünde, konumun yer merkezinden gerçek yönünde nokta (harita da o yöne çizilir: gezegen3b/bodyshaders.js VS_BODY)
  obsIcrf(t, liftKm = 0) {
    const o = this.observer, g = P.ecfFromGeodetic(o.lat, o.lon, 0), k = (E.R_E + liftKm) / Math.hypot(...g);
    return E.mtv(E.earthIcrfToItrf(t), g.map((x) => x * k));
  }
  // izlenen uydunun anlık durumu (kart ve liste için)
  state(id, ms) { const rec = this.sats.satrec(id); return rec ? P.stateAt(rec, ms, this.observer) : null; }
  icrfOf(id, t) { return this.sats.icrfOf(id, t); }
  name(id) { const o = this.sats.recordOf(id); return HALK_ADI[id] || (o ? o.OBJECT_NAME : +id === 25544 ? 'ISS (ZARYA)' : `NORAD ${id}`); }

  // ---------------------------------------------------------------- geçişler (gerçek "şimdi"den 3 gün)
  // Tarama zaman dilimlerine bölünür (dilim ≤ ~8 ms, aralarda tarayıcıya dönülür): 3 günlük tarama uydu başına ~90 ms'dir ve eskiden hepsi tek uzun görevdi.
  // Yeni hesap başlarsa eskisi bırakılır; liste (passes) tamamlanınca bir kerede değişir.
  computePasses(force = false) {
    const now = Date.now();
    if (!force && now - this.passT < 10 * 60000) return;
    if (!this.sats.byId) return;
    this.passT = now; this.passBusy = true;                              // arayüz: "hesaplanıyor" ile "geçiş yok"u ayırır
    const tok = this.passTok = (this.passTok || 0) + 1, ids = [...this.watch], all = []; let cur = null;
    const finish = () => {
      this.passes = all.filter((p) => p.kind === 'sabit' || p.set.ms > now).sort((a, b) => (a.rise ? a.rise.ms : 0) - (b.rise ? b.rise.ms : 0));
      this.passBusy = false; this.schedule(); this.changed('gecis');
    };
    const slice = () => {
      if (tok !== this.passTok) return;                                  // daha yeni bir hesap başladı
      const t0 = performance.now();
      while (performance.now() - t0 < 8) {
        if (!cur) {
          const id = ids.shift(); if (id === undefined) { finish(); return; }
          const rec = this.sats.satrec(id); if (!rec) continue;
          cur = { id, name: this.name(id), it: P.findPassesIter(rec, this.observer, now - 20 * 60000, 3, { minMaxEl: 10, kadir: standartKadir(this.sats.recordOf(id)) }) };
        }
        try { const r = cur.it.next(); if (r.done) { for (const p of r.value) all.push({ ...p, id: cur.id, name: cur.name }); cur = null; } } catch (e) { cur = null; }          // bozuk kayıt
      }
      setTimeout(slice, 0);
    };
    slice();
  }
  // üst kart ve geçiş listesi aynı durumu söyler: 'bos' liste boş | 'veri' uydu verisi bekleniyor | 'hesap' hesaplanıyor | 'yok' | 'gorunmez' (yalnız görünmeyen geçiş var) | 'var'
  passState() {
    if (!this.watch.length) return 'bos';
    const now = Date.now(), L = this.passes.filter((p) => p.kind === 'sabit' || p.set.ms > now);
    if (L.some((p) => p.visible && p.visTo > now)) return 'var';
    if (L.length) return 'gorunmez';
    return !this.sats.byId ? 'veri' : this.passBusy || !this.passT ? 'hesap' : 'yok';
  }
  // görünür geçiş uydu gölgeye girince (visTo) biter, batınca değil
  nextPass(visibleOnly = true) { const now = Date.now(); return this.passes.find((p) => p.rise && (visibleOnly ? p.visible && p.visTo > now : p.set.ms > now)) || null; }
  // bildirim: görünür geçişten 5 dk önce (sayfa açıkken)
  schedule() {
    for (const t of this.timers) clearTimeout(t); this.timers = [];
    if (!this.notify) return;
    const now = Date.now();
    for (const p of this.passes) {
      if (!p.rise || !p.visible) continue;
      const at = (p.visFrom || p.rise.ms) - 5 * 60000; if (at < now - 30000 || at - now > 24 * 3600e3) continue;
      this.timers.push(setTimeout(() => this.fire(p), Math.max(0, at - now)));
    }
  }
  // bilgisayar uyurken zamanlayıcı da durur: uyanınca geç çalışan bildirim, geçiş başladıysa yazılmaz, başlamadıysa kalan süreyi söyler
  fire(p) {
    const g = p.visFrom || p.rise.ms, kalan = g - Date.now(); if (kalan <= 0) return;
    // liste, bildirimin hemen ardından yeniden hesaplanırsa aynı geçiş ikinci kez bildirilmez (doğuş anı yeni veriyle saniyelerce oynayabilir)
    if (this.bildirilen.some((x) => x.id === p.id && Math.abs(x.ms - p.rise.ms) < 10 * 60000)) return;
    this.bildirilen = [...this.bildirilen.slice(-40), { id: p.id, ms: p.rise.ms }];
    const hm = (ms) => saat(ms, this.observer), dk = Math.max(1, Math.round(kalan / 60000));
    // görünür olduğu an ve o andaki yönü: gölgeden çıkan uydu ufukta değil, gökyüzünün ortasında belirir
    const body = tr('Saat {0} ({1}), yön {2}: çıplak gözle görünmesi bekleniyor. En yüksek {3}° ({4}); görünürlüğün sonu {5}.', hm(g), fark(g, this.observer), P.compass(p.visAz ?? p.rise.az), Math.round(p.max.el), P.compass(p.max.az), hm(p.visTo || p.set.ms));
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification(tr('{0} geçişi {1} dk sonra', p.name, dk), { body, icon: 'icon-192.png', tag: 'ls19-' + p.id + '-' + p.rise.ms }); } catch (e) { /* bazı tarayıcılar */ }
    if (this.onToast) this.onToast(tr('{0} geçişi {1} dk sonra — {2}', p.name, dk, body));
  }

  // ---------------------------------------------------------------- 3B: işaretler, yer izi, kapsama dairesi
  item(id) {
    let it = this.items.get(id); if (it) return it;
    const color = this.colorOf(id);
    const sprite = halkaIsareti(this.scene, { renk: color, boy: 0.016, sira: 12, ...HALKA });
    // yer izi ve kapsama dairesi Dünya'ya bağlı eksenlerde (ECF, km) tutulur; her karede yalnız nesnenin konumu ve dönüşü verilir
    const line = (n, opak) => cizgiYap(this.scene, n, color, { opak, gorunur: false });
    it = { color, sprite, label: etiketYap(this.labelsEl, 'lbl lbl-watch'), track: line(P.IZ_EN_COK + 1, 0.95), trackPast: line(P.IZ_EN_COK + 1, 0.35), foot: line(129, 0.7), izMs: null, izRec: null, izP: 0, iz: null };
    it.label.style.color = '#' + color.toString(16).padStart(6, '0');
    this.items.set(id, it); return it;
  }
  hideAll() {
    for (const it of this.items.values()) { it.sprite.visible = it.track.visible = it.trackPast.visible = it.foot.visible = false; it.label.style.display = 'none'; }
    this.obsMark.visible = false; this.obsLabel.style.display = 'none';
  }
  update(t, eye, camera, canvas, show, far) {
    if (!show) { this.hideAll(); return; }
    // Dünya ekranda küçükken (Ay ve sistem görünümü) uydu ve konum adları Dünya'nın üstünde birbirine biner: işaretler kalır, adlar gizlenir
    const adlar = E.R_E / Math.max(1, Math.hypot(eye[0], eye[1], eye[2])) / Math.tan(camera.fov * Math.PI / 360) * canvas.clientHeight / 2 > AD_EN_AZ_PX;
    const ms = E.utcMsFromT(t), Mi = E.earthIcrfToItrf(t);
    const place = (d, p, dy = 12) => placeScreenLabel(d, p, eye, camera, canvas, dy);
    // Dünya'yla birlikte dönen çizgi: ECF noktaları -> ICRF, kameraya göre
    const [a, b, c] = Mi, don = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1));
    const yerCiz = (l, pts) => { cizgiYaz(l, pts); l.visible = pts.length > 1; l.position.set(-eye[0], -eye[1], -eye[2]); l.quaternion.copy(don); };
    const Mt = this.watch.length && !far ? EO.temeToIcrf(E.jdTdb(t)) : null;     // işaret modelle ve uydu noktasıyla aynı dönüşümde
    const keep = new Set(this.watch), yerden = !!this.sats.obsView;                   // yerden bakış: ufkun altındaki uydu ve Dünya üstündeki izler çizilmez
    for (const id of this.items.keys()) if (!keep.has(id)) this.sil3b(id);
    for (const id of this.watch) {
      const it = this.item(id), rec = this.sats.satrec(id);
      const pv = rec ? P.propagate(rec, ms) : null;
      if (!pv || far) { it.sprite.visible = it.track.visible = it.trackPast.visible = it.foot.visible = false; it.label.style.display = 'none'; continue; }
      const p = E.mv(Mt, pv.p);
      const arkada = ortulu(p, eye);                                          // Dünya'nın ardındaki uydunun halkası kalır, adı yazılmaz
      it.sprite.visible = !(yerden && arkada) && !(this.sats.models && this.sats.models.active('e' + id)); it.sprite.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      const nm = this.name(id); if (it.nm !== nm) { it.nm = nm; it.label.textContent = nm; } if (adlar && !arkada) place(it.label, p, 12); else it.label.style.display = 'none';          // metin yalnız değişince (her yazım düzeni geçersiz kılar)
      if (this.trackOn.has(id) && !yerden) {
        // iz turun 1/60'ında bir ya da yörünge verisi yenilenince hesaplanır; geçmiş ile geleceğin sınırı ise her karede uydunun altındadır
        if (it.izRec !== rec || Math.abs(ms - it.izMs) > it.izP / 60) {
          const gt = P.groundTrack(rec, ms); it.izMs = ms; it.izRec = rec; it.izP = gt.P; it.iz = gt.pts;
        }
        const ecf = P.eciToEcf(pv.p, P.gmst(ms)), { gecmis, gelecek } = P.izBol(it.iz, ms, P.izNoktasi(ecf));
        yerCiz(it.trackPast, gecmis); yerCiz(it.track, gelecek); yerCiz(it.foot, P.footprint(ecf));
      } else { it.track.visible = it.trackPast.visible = it.foot.visible = false; }
    }
    // gözlemci
    const o = this.obsIcrf(t, 0.5);
    this.obsMark.visible = !far && !yerden; this.obsMark.position.set(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]);
    if (this.obsNm !== this.observer.name) { this.obsNm = this.observer.name; this.obsLabel.textContent = this.obsNm; } if (far || !adlar || yerden || ortulu(o, eye)) this.obsLabel.style.display = 'none'; else place(this.obsLabel, o, 10);
  }
}
