// Canlı asteroitler: JPL Small-Body Database (Dünya'ya yakın tüm asteroitler + büyük ana kuşak ve Jüpiter Truvalıları).
// Konumlar ayrı iş parçacığında (astwork.js) Kepler çözümüyle hesaplanır, GPU'da kısa süre ileri taşınır.
// Tıklanan asteroidin ayrıntıları (fiziksel özellikler, keşif, Dünya yakın geçişleri, Sentry çarpma riski) istek üzerine alınır.
import { capKm, grupTaban, sutunOku } from './astveri.js';
import { IsciSoru, tamAdres } from './iscisoru.js';
import * as THREE from 'three';
import { indir } from './veriindir.js';
import { AsteroitGovde, NOKTA } from './asteroit3b/index.js';
import * as E from './engine.js';
import { NoktaBulutu, cizgiYaz, placeScreenLabel, etiketYap } from './temel3b/index.js';
import { keplerHelio, AU } from './deflect.js';
import { fold } from './arama.js';
import { jplTarih } from './gecissaati.js';
import { workerOpts } from './i18n.js';

export const AST_GROUPS = [
  { name: 'Sentry risk listesi', color: 0xff4fd8, size: 2.0 },
  { name: 'Potansiyel tehlikeli (PHA)', color: 0xff6a3d, size: 2.4 },
  { name: "Diğer Dünya'ya yakın (NEO)", color: 0xffd24a, size: 1.7 },
  { name: 'Jüpiter Truvalıları', color: 0x8be37a, size: 1.8 },
  { name: 'Ana kuşak (büyük)', color: 0x9fb4d9, size: 1.8 },
];
export const CLASS_TR = { APO: 'Apollo (Dünya yörüngesini keser)', AMO: "Amor (Dünya'ya yaklaşır, kesmez)", ATE: 'Aten (Dünya yörüngesini keser)',
  IEO: 'Atira (Dünya yörüngesinin içinde)', MBA: 'Ana kuşak', IMB: 'İç ana kuşak', OMB: 'Dış ana kuşak', MCA: 'Mars kesen', TJN: 'Jüpiter Truvalısı',
  CEN: 'Kentaur', TNO: 'Neptün ötesi', AST: 'Asteroit' };
const GM_SUN = 132712440041.279419;
const etOfT = (t) => t + (E.jdTdb(0) - 2451545.0) * 86400;

const GRUP_KUME = [['neo', 'sentry'], ['neo'], ['neo'], ['mb'], ['mb']];            // AST_GROUPS sırasıyla: grubun sayısı hangi kümelerden çıkar
const RETRY_MS = 60e3;                                                         // inmeyen ayrıntı en erken bu süre sonra yeniden istenir
export class AsteroidLayer extends NoktaBulutu {
  constructor(scene, labelsEl) {
    super(scene, labelsEl, { gruplar: AST_GROUPS, mu: GM_SUN, glsl: NOKTA, sira: 3, secili: { renk: 0xffb36b, sinif: 'lbl lbl-ast', nokta: 1025, opak: 0.85, halka: 6 },
      uniforms: { sunGeo: { value: new THREE.Vector3() }, nearLim: { value: 1e12 }, gizle: { value: -1 } },
      plan: { yari: 1800, araMs: 150, atla: 86400 } });                       // Güneş çevresinde yarım saatte ilerletme hatası metreler; konumun kendi yuvarlaması (float32) ~8 km
    // kHata: son denemesi başarısız kümeler · kurulu: çizilen katalogdaki kümeler
    this.sets = {}; this.kHata = {}; this.kurulu = new Set(); this.sentry = new Map();
    this.info = { status: 'bekleniyor' }; this.detail = new Map();
    this.worker = new Worker(new URL('./astwork.js', import.meta.url), workerOpts());
    this.worker.onmessage = (e) => this.onMsg(e.data); this.soru = new IsciSoru(this.worker, 'asteroit iş parçacığı çalışmadı'); this.birNo = 0;
    this.bigLabels = [];
    this.govde = new AsteroitGovde(scene);                                     // yaklaşılan asteroidin 3B şekli (asteroit3b/)
    // eski dönemli NEO'lar: N-cisim ile güncel döneme taşınmış öğeler ve Dünya'ya çarpmış cisimler (tools/neo_epok.mjs, haftalık).
    // Yalnız NEO kümesi yüklenirken istenir ve beklenmez: katman önce JPL öğeleriyle görünür, dosya gelince yeniden kurulur.
    this.epokP = null; this.epok = false;                                  // epok: taşınmış öğeler iş parçacığına indi mi
  }
  // kümenin (neo, mb, sentry) kendi durumu: { var, hata }. Var olmayan küme hiçbir yerde 0 ya da "bulunamadı" diye gösterilmez
  kume(k) { return { var: k === 'sentry' ? !!this.sentryT : this.kurulu.has(k), hata: k === 'sentry' ? !!this.sentryHata : !!this.kHata[k] }; }
  // AST_GROUPS[g] sayısının dayandığı kümelerden eksik olanın durumu: 'hata' | 'bekle'; sayı geçerliyse null
  grupEksik(g) { const e = GRUP_KUME[g].map((k) => this.kume(k)).filter((x) => !x.var); return !e.length ? null : e.some((x) => x.hata) ? 'hata' : 'bekle'; }
  kumeHatasi() { return ['neo', 'mb'].some((k) => !this.kurulu.has(k) && this.kHata[k]); }
  aramaNotu() { const e = ['neo', 'mb'].filter((k) => !this.kurulu.has(k)); return !e.length ? 'Eşleşen asteroit yok' : e.some((k) => this.kHata[k]) ? 'Asteroit listesinin bir bölümü alınamadığı için arama eksik; 10 dakikada bir yeniden denenir.' : 'Asteroit listesi henüz tam yüklenmedi; arama eksik olabilir.'; }

  // ---------------------------------------------------------------- veri
  async load(set, v) {
    if (!this.n) this.info = { status: 'JPL SBDB verisi alınıyor…' };
    this.changed();
    try {
      const d = await this.soru.sor({ cmd: 'oku', set, url: tamAdres(`api/asteroids?set=${set}${v != null ? '&v=' + v : ''}`) });      // iş parçacığında indirilir ve çözülür (astveri.js)
      this.sets[set] = { n: d.n, t: d.t }; this.kHata[set] = false;
      if (set === 'neo') this.epokAl();
      this.combineSoon(); return true;
    } catch (err) {
      console.warn('LS19 asteroit verisi (' + set + '):', err.message); this.kHata[set] = true;
      if (!this.n) this.info = { status: 'Asteroit verisi alınamadı; 10 dakikada bir yeniden denenir.' };
      this.changed(); return false;             // updater.js sonraki denetimde yeniden dener
    }
  }
  // güncel döneme taşınmış NEO öğeleri: inmezse artan aralıkla (1, 2, 4… en çok 30 dk) yeniden istenir; bir kez inince bir daha istenmez
  epokAl() {
    if (this.epok || this.epokP) return;
    this.epokP = this.soru.sor({ cmd: 'epok', url: tamAdres('data/neo_epok.json') }).then(() => true, () => false).then((ok) => {
      this.epokP = null;
      if (ok) { this.epok = true; if (this.C || this.combineT || this.birNo) this.combineSoon(); return; }
      this.epokAra = Math.min(30 * 60e3, this.epokAra ? 2 * this.epokAra : RETRY_MS);
      clearTimeout(this.epokT); this.epokT = setTimeout(() => this.epokAl(), this.epokAra);
    });
  }
  async loadSentry(v) {
    try {
      const d = await (await indir('api/sentry' + (v != null ? '?v=' + v : ''))).json(); if (!d.data || !d.data.length) throw new Error('beklenmeyen yanıt');
      this.sentry = new Map(d.data.map((s) => [s.des, s])); this.sentryT = d.t; this.sentryHata = false;
      if (this.n) this.regroup();
      this.changed(); return true;
    } catch (err) { console.warn('LS19 Sentry verisi:', err.message); this.sentryHata = true; this.changed(); return false; /* risk listesi isteğe bağlı; çarpma riski deneyi söyler (impactui.js yokNeden) */ }
  }
  // NEO, ana kuşak ve epok dosyası ~1–2 sn içinde ayrı ayrı gelir; her biri baştan yeniden kurulumdu (telefon taklidinde üç kez ~200 ms).
  // Son gelişten 800 ms sonra tek kurulum (ilk gelişten en çok 3 sn sonra mutlaka).
  combineSoon() {
    const now = performance.now(); if (!this.combineT0) this.combineT0 = now;
    clearTimeout(this.combineT);
    this.combineT = setTimeout(() => { this.combineT = null; this.combineT0 = 0; this.combine(); }, Math.max(0, Math.min(800, this.combineT0 + 3000 - now)));
  }
  combine() { this.birKume = Object.keys(this.sets); this.worker.postMessage({ cmd: 'birlestir', no: ++this.birNo }); }           // yanıtı 'birlesti' → kur
  // iş parçacığının birleştirdiği katalog (astveri.js birlestir + sutunYaz)
  kur(d) {
    const C = sutunOku(d.C);
    const selDes = this.C && this.sel >= 0 ? this.C.des[this.sel] : null;                // yeniden kurulumda seçim korunur (dizinler değişebilir)
    this.C = C; this.kurulu = new Set(this.birKume); this.nearCount = null; this.sel = -1; this.selOrbit = null;
    this.listeKur(C.a.length, d.grp, { sz: d.sz }); this.grp0 = d.grp;
    this.index = new Map(); for (let i = 0; i < this.n; i++) this.index.set(C.des[i], i);
    if (selDes != null && this.index.has(selDes)) this.sel = this.index.get(selDes);
    this.regroup();
    this.info = { status: 'hazır' }; this.changed();
    // büyükler için kalıcı etiket (Güneş sistemi görünümünde)
    for (const b of this.bigLabels) b.el.remove();
    this.bigLabels = [];
    for (const i of d.buyuk) {
      this.bigLabels.push({ i, el: etiketYap(this.labelsEl, 'lbl lbl-astbig', this.C.name[i] || this.C.des[i]) });
    }
  }
  groupOf(i) {
    const C = this.C;
    if (this.sentry.has(C.des[i])) return 0;
    return grupTaban(C, i);
  }
  regroup() {
    const g = this.geo.attributes.grp; if (!g) return;
    g.array.set(this.grp0); for (const des of this.sentry.keys()) { const i = this.index.get(des); if (i !== undefined) g.array[i] = 0; }           // groupOf ile aynı: yalnız Sentry'dekiler aranır
    this.counts = [0, 0, 0, 0, 0]; for (let i = 0; i < this.n; i++) this.counts[g.array[i]]++;
    g.needsUpdate = true;
  }
  onMsg(d) {
    if (this.soru.yanit(d)) return;
    if (d.type === 'birlesti') { if (d.no === this.birNo) this.kur(d); }
    else if (d.type === 'pos' && this.konumAl(d, d.et)) {
      // Dünya'nın 0,05 AB yakınındaki asteroit sayısı (Güneş sistemi dışındaki kameralarda yalnız bunlar görünür)
      const s = this.sunGeoAt ? this.sunGeoAt(d.et) : null;
      if (s) { let n = 0, L2 = (0.05 * AU) ** 2;
        const A = this.geo.attributes.position.array;
        for (let i = 0; i < this.n; i++) { const x = A[3 * i] + s[0], y = A[3 * i + 1] + s[1], z = A[3 * i + 2] + s[2]; if (x * x + y * y + z * z < L2) n++; }
        if (n !== this.nearCount) { this.nearCount = n; this.changed(); } }
    }
  }
  diam(i) { return capKm(this.C, i); }
  label(i) { const C = this.C; return C.name[i] ? `${C.des[i]} ${C.name[i]}` : C.des[i]; }
  elementsOf(i) { const C = this.C; return { a: C.a[i], e: C.e[i], i: C.i[i], om: C.om[i], w: C.w[i], ma: C.ma[i], epoch: C.ep[i] }; }
  helio(i, t) { return keplerHelio(this.elementsOf(i), etOfT(t)); }
  geoPos(i, t) { const [r] = this.helio(i, t), s = E.sunPos(t); return [s[0] + r[0], s[1] + r[1], s[2] + r[2]]; }
  selPos(t) { return this.sel >= 0 ? this.geoPos(this.sel, t) : null; }

  // ---------------------------------------------------------------- arama, seçim
  // en çok 12 dizin: önce tam tanımlayıcı ("433") ya da sitenin yazdığı tam ad ("433 Eros", "(433) Eros", "433 Eros (A898 PA)"), sonra adı ya da numarası öyle başlayanlar, sonra içinde geçenler
  search(q) {
    const s = fold(q).replace(/(\S)\s+\([^()]*\)\s*$/, '$1').replace(/[()]/g, '').trim(); if (!this.C || !s) return [];
    if (!this.katli || this.katli.C !== this.C) this.katli = { C: this.C, ad: this.C.name.map(fold), no: this.C.des.map(fold) };          // 55.000 ad katalog başına bir kez katlanır
    const { ad, no } = this.katli, on = s.includes(' ') ? s : s + ' ', tam = [], bas = [], ic = [];
    for (let i = 0; i < this.n; i++) {
      const ikisi = no[i] + ' ' + ad[i];
      if (no[i] === s || ad[i] === s || ikisi === s) tam.push(i);
      else if (bas.length < 12 && (ad[i].startsWith(s) || ikisi.startsWith(on))) bas.push(i);
      else if (s.length > 2 && ic.length < 12 && ikisi.includes(s)) ic.push(i);
    }
    return [...tam, ...bas, ...ic].slice(0, 12);
  }
  select(i) {
    this.sel = i; this.selOrbit = null; this.govde.birak(i >= 0 ? this.C.des[i] : null);
    if (i >= 0) { this.selLabel.textContent = this.label(i); this.fetchDetail(i); }
    else this.selLabel.style.display = 'none';
    this.changed();
  }
  async fetchDetail(i) {
    this.govde.dizinIste();
    const des = this.C.des[i], eski = this.detail.get(des);
    if (eski && !(eski.hata && Date.now() - eski.hataT > RETRY_MS)) return eski;           // hata kalıcı sayılmaz: bir dakika sonra yeniden seçilince sorulur
    const p = indir('api/sbdb?des=' + encodeURIComponent(des)).then(async (r) => { const d = await r.json(); if (!d || !d.object) throw new Error('beklenmeyen yanıt'); d.alindiT = +r.headers.get('X-LS19-T') || null; return d; })
      .catch((e) => { console.warn('LS19 asteroit ayrıntısı:', e.message); return { hata: true }; });
    this.detail.set(des, p);
    const d = await p; if (d.hata) d.hataT = Date.now(); this.detail.set(des, d); this.changed(); return d;
  }
  // asteroidin gerçek şeklinin kaydı (yoksa null)
  shapeOf(i) { return this.C ? this.govde.sekil(this.C.des[i], this.diam(i), this.C.D[i] > 0) : null; }
  // Güneş'in aydınlattığı yandan bakış (ekliptik tabanlı odak çerçevesinin açıları)
  gunesliBakis(i, t) {
    const [r] = this.helio(i, t), n = Math.hypot(...r), d = r.map((x) => -x / n), B1 = [0, 0.9174820621, 0.3977771559], B2 = [0, -0.3977771559, 0.9174820621];
    return { az: Math.atan2(d[1] * B1[1] + d[2] * B1[2], d[0]) + 0.7, el: Math.max(-1.2, Math.min(1.2, Math.asin(d[1] * B2[1] + d[2] * B2[2]) + 0.25)) };
  }
  // tıklanan asteroidin kartı
  details(i, t) {
    const C = this.C; if (!C || i < 0) return null;
    const [r, v] = this.helio(i, t), s = E.sunPos(t), geo = [s[0] + r[0], s[1] + r[1], s[2] + r[2]];
    const D = this.diam(i), sh = this.shapeOf(i), sen = this.sentry.get(C.des[i]);
    const det = this.detail.get(C.des[i]);
    const out = { name: this.label(i), des: C.des[i], cls: CLASS_TR[C.cls[i]] || C.cls[i], pha: !!C.pha[i], H: C.H[i], D, Dmeas: C.D[i] > 0, alb: C.alb[i],
      rot: C.rot[i], spec: C.spec[i], a: C.a[i], e: C.e[i], inc: C.i[i], q: C.a[i] * (1 - C.e[i]), Q: C.a[i] * (1 + C.e[i]),
      P: Math.pow(C.a[i], 1.5), moid: C.moid[i], cc: C.cc[i], arc: C.arc[i], dSun: Math.hypot(...r) / AU, dEarth: Math.hypot(...geo), v: Math.hypot(...v),
      shape: sh, shapeErr: !!sh && this.govde.inmedi(sh), epochAgeDays: (E.jdTdb(t) - C.ep[i]), nbAgeDays: C.ep0[i] != null ? E.jdTdb(t) - C.ep0[i] : null, sentry: sen || null, group: AST_GROUPS[this.groupOf(i)].name };
    if (det && det.object) {
      const now = E.jdTdb(t), nxt = (det.ca_data || []).find((c) => c.body === 'Earth' && cadJd(c) > now);
      if (nxt) out.nextCa = { cd: nxt.cd, dist: +nxt.dist * AU };
      const disc = det.discovery; if (disc) out.discovery = (disc.date ? jplTarih(disc.date) + ' · ' : '') + (disc.location || disc.site || '') + (disc.who ? ' · ' + disc.who : '');
      out.fullname = det.object.fullname;
      const pp = det.phys_par || []; const pv = (n) => { const x = pp.find((q) => q.name === n); return x ? x.value : null; };
      const ps = (n) => { const x = pp.find((q) => q.name === n); return x && +x.sigma > 0 ? +x.sigma : null; };          // 1σ (saptırma belirsizliği: uncert.js)
      if (pv('diameter')) { out.D = +pv('diameter'); out.Dmeas = true; out.Dsig = ps('diameter'); }
      if (pv('albedo')) { out.alb = +pv('albedo'); out.albSig = ps('albedo'); }
      if (pv('density')) { out.rho = +pv('density') * 1000; out.rhoMeas = true; }
      if (pv('GM')) { out.GM = +pv('GM'); out.GMsig = ps('GM'); }
      out.detailT = det.alindiT;
    } else if (det && det.hata) out.detailErr = true;
    else out.detailLoading = true;
    return out;
  }

  // ---------------------------------------------------------------- fareyle seçim
  pick(mx, my, camera, eye, canvas, t, radiusPx = 10) {
    if (!this.geo.attributes.grp) return null;                               // katalog henüz inmedi (ya da inemedi)
    const s = E.sunPos(t), G = this.geo.attributes.grp.array, lim = this.mat.uniforms.nearLim.value; let best = null;
    this.yakindakiler({ mx, my, camera, eye, canvas, merkez: s, t: etOfT(t), yaricap: radiusPx }, (i, d2, x, y, z) => {
      if (Math.hypot(x + eye[0], y + eye[1], z + eye[2]) > lim) return;
      const pri = G[i] <= 1 ? 0.6 : 1;                                       // üst üste binmede riskli olanlar öne
      if (!best || d2 * pri < best.d2 * best.pri) best = { kind: 'ast', i, d2, pri, dist: Math.hypot(x, y, z) };
    });
    return best;
  }

  hideAll() {
    this.points.visible = false; this.seciliGizle(); this.govde.gizle();
    for (const b of this.bigLabels) b.el.style.display = 'none';
  }
  // ---------------------------------------------------------------- her kare
  // full: Güneş sistemi görünümü (hepsi); değilse yalnız Dünya'nın 0,05 AB yakınındakiler
  update(t, eye, camera, canvas, full) {
    const vis = this.enabled && this.n > 0;
    this.points.visible = vis && this.tHesap !== null;
    const et = etOfT(t), s = E.sunPos(t);
    this.sunGeoAt = (e) => (Math.abs(e - et) < 60 ? s : E.sunPos(t + e - et));
    if (vis) {
      this.konumIste(et, (an) => ({ et: an }));
      this.mat.uniforms.dt.value = this.tHesap === null ? 0 : et - this.tHesap;
      this.mat.uniforms.kay.value.set(s[0] - eye[0], s[1] - eye[1], s[2] - eye[2]);
      this.mat.uniforms.sunGeo.value.set(s[0], s[1], s[2]);
      this.mat.uniforms.nearLim.value = full ? 1e13 : 0.05 * AU;
    }
    const place = (d, p, dy = 12) => placeScreenLabel(d, p, eye, camera, canvas, dy);
    for (const b of this.bigLabels) { if (vis && full && b.i !== this.sel && this.mask[this.groupOf(b.i)]) place(b.el, this.geoPos(b.i, t), 8); else b.el.style.display = 'none'; }
    if (vis && this.sel >= 0) {
      const [r] = this.helio(this.sel, t), p = [s[0] + r[0], s[1] + r[1], s[2] + r[2]];
      const nearOk = full || Math.hypot(...p) < 0.05 * AU;
      if (full && (!this.selOrbit || Math.abs(et - this.selOrbitEt) > 1800)) {                                                   // bir tam yörünge (Güneş merkezli)
        const el = this.elementsOf(this.sel), Pd = 365.25 * Math.pow(el.a, 1.5), pts = [];
        for (let k = 0; k <= 1024; k++) pts.push(keplerHelio(el, et + (k / 1024) * Pd * 86400)[0]);
        this.selOrbit = pts; this.selOrbitEt = et;
      }
      this.selLine.visible = full; if (full) cizgiYaz(this.selLine, this.selOrbit, s, eye);
      if (nearOk) place(this.selLabel, p); else this.selLabel.style.display = 'none';
      const sh = this.shapeOf(this.sel), R = sh ? sh.req_km : (this.diam(this.sel) || 0.1) / 2, yer = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
      const govde = this.govde.ciz({ sh, R, yer, gunes: [-r[0], -r[1], -r[2]], et, donme: this.C.rot[this.sel] || 6 });
      this.selRing.visible = nearOk && !govde; this.selRing.position.set(...yer); this.mat.uniforms.gizle.value = govde ? this.sel : -1;
    } else { this.seciliGizle(); this.govde.gizle(); this.mat.uniforms.gizle.value = -1; }
  }
}
// CAD kaydının JD'si (sbdb.api ca_data'da "jd" alanı yok: "cd" tarih metninden)
function cadJd(c) {
  const ms = Date.parse(c.cd.replace(/-(\w{3})-/, ' $1 ') + ' UTC');
  return ms / 86400000 + 2440587.5;
}
