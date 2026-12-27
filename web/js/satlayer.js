// Canlı uydular: Dünya çevresi (CelesTrak aktif uydular, SGP4, ayrı iş parçacığı) ve Ay çevresi (JPL Horizons vektörleri).
// Veriler yerel sunucunun (sunucu.py) ya da bulut işlevlerinin (Cloudflare, api/) vekilinden gelir; CelesTrak'a doğrudan gitmek son çaredir, Horizons tarayıcıdan okunamaz (CORS).
// Burada katmanın kendisi, seçim ve her kare; listenin yüklenmesi satload.js (doğrudan indirme satgp.js), Ay uyduları satmoon.js, arama ve kartlar satinfo.js.
import * as THREE from 'three';
import * as E from './engine.js';
import { mixin } from './mixin.js';
import { NoktaBulutu } from './noktabulutu.js';
import { cizgiYaz } from './cizgi.js';
import * as S from '../lib/satellite.esm.js';
import * as EO from './earth.js';
import * as PS from './passes.js';
import { IsciSoru } from './iscisoru.js';
import { SatModels, modelFor } from './satmodels.js';
import { SatInstancer } from './satinstancer.js';
import { SAT_GROUPS } from './satgroups.js';
import { SatLoad } from './satload.js';
import { SatMoon } from './satmoon.js';
import { SatInfo } from './satinfo.js';
import { placeScreenLabel, ortulu } from './screenlabel.js';
import { workerOpts } from './i18n.js';

export { SAT_GROUPS } from './satgroups.js';
export { PROXY_LABELS, fetchGpCatnr } from './satgp.js';
const VALID_DAYS = 30;                              // GP verisinin geçerli sayılacağı süre (± gün)
const SEL_ORBIT_S = 60;                             // seçili uydunun yörünge çizgisi bu aralıkla yenilenir (s)

// yerden bakışta yörünge çizgisinin ufkun üstünde kalan (tek ve kesintisiz) parçası
export function ufukUstu(P, eye) {
  const n = P.length, ust = P.map((q) => (q[0] - eye[0]) * eye[0] + (q[1] - eye[1]) * eye[1] + (q[2] - eye[2]) * eye[2] > 0);
  if (ust.every(Boolean)) return P;
  const s = ust.findIndex((v, k) => v && !ust[(k - 1 + n) % n]), out = [];
  if (s < 0) return out;
  for (let k = 0; k < n && ust[(s + k) % n]; k++) out.push(P[(s + k) % n]);
  return out;
}
// bulutun uydulara özgü kısmı (noktabulutu.js). Uzaktan kabuk gibi, yakından tek tek seçilebilir noktalar; yerden bakışta (obsView) yıldız gibi sabit boy, ufkun altı gizli,
// Dünya'nın gölgesindekiler soluk (gözle görülmez). nearHide: bundan yakın uydu 3B modelle çizilir, noktası gizlidir
const GLSL = { ek: 'uniform vec3 sunDir; uniform float obsView, nearHide;', kenar: '0.14', parlak: ['1.25', '1.6'],
  boy: 'obsView > 0.5 ? max(1.6, s * 0.75) * px : s * px * clamp(pow(18000.0 / max(d, 1.0), 0.65), 1.0, 7.0)',
  gorunur: 'd > nearHide && (obsView < 0.5 || dot(p + kay, kay) < 0.0)',
  isik: '(obsView > 0.5 && dot(p, sunDir) < 0.0 && length(p - dot(p, sunDir) * sunDir) < 6378.0) ? 0.22 : 1.0' };

export class SatLayer extends NoktaBulutu {
  constructor(scene, labelsEl) {
    super(scene, labelsEl, { gruplar: SAT_GROUPS, mu: E.MU_E, glsl: GLSL, sira: 4, secili: { renk: 0xffe08a, sinif: 'lbl lbl-sat', nokta: 362, opak: 0.8, halka: 7 },
      uniforms: { sunDir: { value: new THREE.Vector3(1, 0, 0) }, obsView: { value: 0 }, nearHide: { value: 0 } },
      plan: { yari: 2.5, araMs: 120, atla: 600 } });                          // 2,5 sn ilerletmenin hatası: ortanca 0,1 m, en çok ~2 m (17 bin uydunun dörtte biriyle ölçüldü; GP verisinin kendi doğruluğu ~1 km)
    this.moonEnabled = true; this.info = { status: 'bekleniyor' }; this.moonSats = [];
    this.selId = null;                                         // seçim NORAD numarasıdır; sel onun geçerli listedeki sırası (liste yenilenince yeniden bulunur)
    this.worker = new Worker(new URL('./sats.js', import.meta.url), workerOpts());
    this.worker.onmessage = (e) => this.onMsg(e.data);
    this.soru = new IsciSoru(this.worker, 'uydu iş parçacığı çalışmadı');
    this.inst = new SatInstancer(scene); this.realIdx = new Map();
    this.models = new SatModels(scene); this.modelEntries = []; this.moonModelEntries = [];
    this.tablo = this.gpTablo = null; this.gpNo = this.supNo = this.kurSup = 0;
    this.extra = new Map(); this.yukNo = 0; this.bekleyen = [];             // etkin listede olmayan, sonradan eklenen uydular (yükler: geçmiş görevler)
    this.ilk = null; this.yarim = false;                                    // ilk listenin sözü (satload.js basla); yarım: liste hâlâ iniyor, gelen kadarı gösteriliyor
  }
  onMsg(d) {
    if (this.soru.yanit(d)) return;
    if (d.type === 'loaded') this.listeGeldi(d); else if (d.type === 'pos') this.konumAl(d, d.t);
  }

  // ---------------------------------------------------------------- kayıtlar
  // liste tamamlanmadan null: yarım listede olmayan uydu "yok" sayılmasın, geçişler eksik listeyle hesaplanmasın
  get byId() { return this.yarim ? null : this.tablo; }                 // NORAD -> OMM kaydı (has, get)
  get omm() { return this.tablo && !this.yarim ? this.tablo.liste() : null; }          // bütün kayıtlar: yalnız gerçekten gerekince (17 bin nesne kurulur)
  get gp() { return this.gpTablo && !this.yarim ? this.gpTablo.liste() : null; }       // operatör verisi katılmamış standart GP
  recordOf(id) { return this.tablo ? this.tablo.get(+id) || null : null; }
  // sürüklenme (B*) için standart GP kaydı: operatör (SupGP) çözümleri yörünge konumu için daha iyi ama B* değerleri bozunma için güvenilir değil (ör. ISS ~10×)
  gpRecord(id) { return (this.gpTablo && this.gpTablo.get(id)) || this.recordOf(id); }
  // NORAD -> listedeki sıra; yoksa −1
  indexOf(id) {
    if (!this.ids) return -1;
    if (!this.idIndex || this.idIndex.n !== this.n) { this.idIndex = new Map(this.ids.map((x, i) => [+x, i])); this.idIndex.n = this.n; }
    return this.idIndex.get(+id) ?? -1;
  }
  // NORAD -> satrec (önbellekli, ana iş parçacığında: takip, geçiş tahmini, yer izi)
  satrec(id) {
    id = +id;
    if (!this.tablo) return null;
    let r = this.recCache.get(id);
    if (r !== undefined) return r;
    const o = this.tablo.get(id);
    try { r = o ? S.json2satrec(o) : null; } catch (e) { r = null; }
    if (r && r.error) r = null;
    this.recCache.set(id, r);
    return r;
  }
  familySizeM(id) { const i = this.indexOf(id); return i >= 0 && this.famKeys ? this.inst.sizeOf(this.famKeys[i]) : 0; }
  modelOf(id) { const o = this.recordOf(id); return o ? modelFor(id, o.OBJECT_NAME, +o.MEAN_MOTION) : modelFor(id); }
  // çizilen boy (m): gerçek modeli varsa onunki, yoksa ailesininki
  boyM(id) { const m = this.modelOf(id); return m ? m.size : this.familySizeM(id); }
  validAt(t) { return this.n > 0 && Math.abs(E.utcMsFromT(t) - this.epochMs) < VALID_DAYS * 86400000; }

  // Dünya uydusunun ICRF konumu (km) ya da null: seçim, takip, kamera odağı ve modeller hep bunu kullanır (iş parçacığıyla aynı TEME -> ICRF)
  icrfOf(id, t) {
    const rec = this.satrec(id), pv = rec && PS.propagate(rec, E.utcMsFromT(t));
    return pv ? E.mv(EO.temeToIcrf(E.jdTdb(t)), pv.p) : null;
  }
  // model yerleşimi için konum; Ay uyduları Horizons + Ay konumu
  modelPos(e, t) {
    if (!e.m) return this.icrfOf(e.id, t);
    const r = this.moonEnabled ? this.moonState(e.m, t) : null;
    return r && E.add(E.moonPos(t), r);
  }

  // i: listedeki sıra; geçersizse seçim kalkar
  select(i) {
    if (!(i >= 0) || !this.ids || i >= this.n) {
      this.sel = -1; this.selId = null; this.selRec = this.selOmm = null; this.selLabel.style.display = 'none';
    } else {
      this.sel = i; this.selId = +this.ids[i]; this.selRec = this.satrec(this.selId); this.selOmm = this.recordOf(this.selId); this.selOrbitT = null;
      this.selLabel.textContent = this.names[i];
    }
    this.selLine.visible = false; this.changed();
  }

  // ---------------------------------------------------------------- her kare
  update(t, eye, camera, canvas, showSats, showMoon) {
    const vis = this.enabled && showSats && this.n > 0 && this.validAt(t);
    this.points.visible = vis;
    if (vis) this.updatePoints(t, eye);
    this.updateSelected(t, eye, camera, canvas, vis);
    this.updateModels(t, eye, camera, canvas, vis, showMoon);
    this.updateMoonSats(t, eye, camera, canvas, showMoon && this.moonEnabled);
  }
  updatePoints(t, eye) {
    this.konumIste(t, (an) => ({ an: { t: an, utcMs: E.utcMsFromT(an), jdTT: E.jdTdb(an) } }));
    const U = this.mat.uniforms; this.points.visible = this.tHesap !== null;
    U.dt.value = t - this.tHesap; U.kay.value.set(-eye[0], -eye[1], -eye[2]); U.sunDir.value.set(...E.unit(E.sunPos(t))); U.obsView.value = this.obsView ? 1 : 0;
  }
  updateSelected(t, eye, camera, canvas, vis) {
    const p = vis && this.sel >= 0 && this.selRec ? this.icrfOf(this.selId, t) : null;
    if (!p) { this.seciliGizle(); return; }
    const id = this.ids[this.sel], arkada = ortulu(p, eye);                   // Dünya'nın ardında ya da (yerden bakışta) ufkun altında: ad yazılmaz
    if (arkada || (this.suppressLabel && this.suppressLabel(+id))) this.selLabel.style.display = 'none'; else placeScreenLabel(this.selLabel, p, eye, camera, canvas);
    if (this.selOrbitT === null || Math.abs(t - this.selOrbitT) > SEL_ORBIT_S) this.sampleSelOrbit(t);
    cizgiYaz(this.selLine, this.obsView ? ufukUstu(this.selOrbitPts, eye) : this.selOrbitPts, undefined, eye); this.selLine.visible = true;
    this.selRing.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
    this.selRing.visible = !this.models.active('e' + id) && !(this.obsView && arkada);
  }
  sampleSelOrbit(t) {
    const ms = E.utcMsFromT(t);
    this.selOrbitT = t; this.selOrbitPts = [];
    for (const m of PS.turAnlari(this.selRec, ms)) { const q = this.icrfOf(this.selId, t + (m - ms) / 1000); if (q) this.selOrbitPts.push(q); }
  }
  updateModels(t, eye, camera, canvas, vis, showMoon) {
    // her uydunun ailesinin modeli (InstancedMesh): yakın ~1500 uydu model, ötesi nokta · yerden bakışta kapalı
    const instOn = vis && !this.obsView && this.tHesap !== null, { position, vel } = this.geo.attributes;
    this.inst.update(position ? position.array : null, vel ? vel.array : null, t - this.tHesap, eye, camera, canvas.clientHeight, this.mask, this.groups, E.MU_E,
      instOn, this.realIdx, (uid) => this.models.active(uid), (i) => this.icrfOf(this.ids[i], t));
    // gerçek 3B modeller: yalnız kamera bir modelli uyduya yaklaşınca yüklenir/çizilir (aileler hazır değilse tüm liste)
    this.models.setEntries([...(this.inst.ready ? this.inst.realNear : this.modelEntries), ...this.moonModelEntries]);
    if (vis || (showMoon && this.moonEnabled)) this.models.update(t, eye, (e, tt) => ((e.m ? showMoon : vis) ? this.modelPos(e, tt) : null), E.unit(E.sunPos(t)));
    else this.models.hideAll();
    this.mat.uniforms.nearHide.value = Math.max(this.models.hideRadius || 0, instOn ? this.inst.hideRadius : 0);
  }
}
mixin(SatLayer, SatLoad, SatMoon, SatInfo);
