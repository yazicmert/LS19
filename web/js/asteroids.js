// Canlı asteroitler: JPL Small-Body Database (Dünya'ya yakın tüm asteroitler + büyük ana kuşak ve Jüpiter Truvalıları).
// Konumlar ayrı iş parçacığında (astwork.js) Kepler çözümüyle hesaplanır, GPU'da kısa süre ileri taşınır.
// Tıklanan asteroidin ayrıntıları (fiziksel özellikler, keşif, Dünya yakın geçişleri, Sentry çarpma riski) istek üzerine alınır.
import { capKm, grupTaban, sutunOku } from './astveri.js';
import { IsciSoru, tamAdres } from './iscisoru.js';
import * as THREE from 'three';
import { modelBirak, modelIndir } from './modeldoku.js';
import { gzIndir, indir } from './veriindir.js';
import { israrla } from './israr.js';
import * as E from './engine.js';
import { NoktaBulutu } from './noktabulutu.js';
import { cizgiYaz } from './cizgi.js';
import { keplerHelio, AU } from './deflect.js';
import { placeScreenLabel, etiketYap } from './screenlabel.js';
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

// bulutun asteroitlere özgü kısmı (noktabulutu.js): çapa göre boy (sz); sunGeo: Güneş'in Dünya'ya göre yeri, nearLim: bundan (km) uzaktakiler gizli, gizle: 3B şekli çizilen asteroit
const GLSL = { ek: 'attribute float sz; uniform vec3 sunGeo; uniform float nearLim; uniform int gizle;', kenar: '0.12', parlak: ['1.2', '1.4'],
  boy: 's * sz * px * clamp(pow(3.0e7 / max(d, 1.0), 0.45), 1.0, 6.0)', gorunur: 'gl_VertexID != gizle && length(sunGeo + p) < nearLim' };
// yakın plan kaya modeli (birim yarıçap; ölçek = yarıçap km)
const VS_ROCK = `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN;
  void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
  }`;
const FS_ROCK = `#include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 color, sunDir; varying vec3 vN;
  void main() {
    #include <logdepthbuf_fragment>
    float l = max(dot(normalize(vN), sunDir), 0.0);
    gl_FragColor = vec4(color * (0.03 + 1.1 * pow(l, 0.9)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// dokulu yakın plan modeli (uzay aracı görüntülerinden NASA Eyes modelleri): renk dokusu + teğet uzayı normal haritası.
// Teğet çerçevesi türevlerden (three.js getTangentFrame ile aynı); glTF normal haritası türev teğetlerle y'si ters (GLTFLoader de normalScale.y'yi çevirir).
// Aydınlatma düz kayadakiyle aynı Güneş yönü (asteroitten Güneş'e), sRGB doku doğrusal uzayda, çıktı ton eşleme + renk uzayı.
const VS_TROCK = `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vN, vP; varying vec2 vUv;
  void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
  }`;
const FS_TROCK = `#include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D map, nmap; uniform float hasN; uniform vec3 sunDir; varying vec3 vN, vP; varying vec2 vUv;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 N = normalize(vN);
    if (hasN > 0.5) {
      vec3 q0 = dFdx(vP), q1 = dFdy(vP); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
      vec3 q1p = cross(q1, N), q0p = cross(N, q0), T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
      float d = max(dot(T, T), dot(B, B)); vec3 m = texture2D(nmap, vUv).xyz * 2.0 - 1.0; m.y = -m.y;
      if (d > 0.0) N = normalize(mat3(T * inversesqrt(d), B * inversesqrt(d), N) * m);
    }
    float l = max(dot(N, sunDir), 0.0) * smoothstep(-0.05, 0.1, dot(normalize(vN), sunDir));
    gl_FragColor = vec4(texture2D(map, vUv).rgb * (0.03 + 1.6 * pow(l, 0.9)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const GRUP_KUME = [['neo', 'sentry'], ['neo'], ['neo'], ['mb'], ['mb']];            // AST_GROUPS sırasıyla: grubun sayısı hangi kümelerden çıkar
const RETRY_MS = 60e3;                                                         // inmeyen ayrıntı ya da şekil en erken bu süre sonra yeniden istenir
export class AsteroidLayer extends NoktaBulutu {
  constructor(scene, labelsEl) {
    super(scene, labelsEl, { gruplar: AST_GROUPS, mu: GM_SUN, glsl: GLSL, sira: 3, secili: { renk: 0xffb36b, sinif: 'lbl lbl-ast', nokta: 1025, opak: 0.85, halka: 6 },
      uniforms: { sunGeo: { value: new THREE.Vector3() }, nearLim: { value: 1e12 }, gizle: { value: -1 } },
      plan: { yari: 1800, araMs: 150, atla: 86400 } });                       // Güneş çevresinde yarım saatte ilerletme hatası metreler; konumun kendi yuvarlaması (float32) ~8 km
    // kHata: son denemesi başarısız kümeler · kurulu: çizilen katalogdaki kümeler
    this.sets = {}; this.kHata = {}; this.kurulu = new Set(); this.sentry = new Map();
    this.info = { status: 'bekleniyor' }; this.detail = new Map();
    this.worker = new Worker(new URL('./astwork.js', import.meta.url), workerOpts());
    this.worker.onmessage = (e) => this.onMsg(e.data); this.soru = new IsciSoru(this.worker, 'asteroit iş parçacığı çalışmadı'); this.birNo = 0;
    this.bigLabels = [];
    this.sunDir = { value: new THREE.Vector3(1, 0, 0) };                       // çizilen asteroitten Güneş'e: kaya ve dokulu modeller ortak kullanır
    this.rock = new THREE.Mesh(rockGeometry(), new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(0x8d8478) }, sunDir: this.sunDir },
      vertexShader: VS_ROCK, fragmentShader: FS_ROCK }));
    this.rock.visible = false; scene.add(this.rock);
    // gerçek şekil modeli bilinen asteroitler (NASA PDS, uzay aracı ve radar): models/ast/<anahtar>.glb, birim hacim-eşdeğeri yarıçap
    this.rockObj = this.rock; this.rockDefault = this.rock.geometry; this.rockKey = null; this.shapeGeo = new Map(); this.shapes = null;
    // DAMIT (ışık eğrisi tersine çevirme, CC BY 4.0): ~5800 asteroit için şekil + dönme ekseni; gzip'li parçalarda
    this.damit = null;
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
  // en çok 12 dizin: önce tam tanımlayıcı ("433"), sonra adı ya da numarası öyle başlayanlar, sonra içinde geçenler
  search(q) {
    const s = fold(q).trim(); if (!this.C || !s) return [];
    if (!this.katli || this.katli.C !== this.C) this.katli = { C: this.C, ad: this.C.name.map(fold), no: this.C.des.map(fold) };          // 55.000 ad katalog başına bir kez katlanır
    const { ad, no } = this.katli, tam = [], bas = [], ic = [];
    for (let i = 0; i < this.n; i++) {
      if (no[i] === s || ad[i] === s) tam.push(i);
      else if (bas.length < 12 && (ad[i].startsWith(s) || no[i].startsWith(s + ' '))) bas.push(i);
      else if (s.length > 2 && ic.length < 12 && (ad[i].includes(s) || no[i].includes(s))) ic.push(i);
    }
    return [...tam, ...bas, ...ic].slice(0, 12);
  }
  select(i) {
    this.sel = i; this.selOrbit = null; this.sekilBirak(i >= 0 ? this.C.des[i] : null);
    if (i >= 0) { this.selLabel.textContent = this.label(i); this.fetchDetail(i); }
    else this.selLabel.style.display = 'none';
    this.changed();
  }
  async fetchDetail(i) {
    this.dizinIste();
    const des = this.C.des[i], eski = this.detail.get(des);
    if (eski && !(eski.hata && Date.now() - eski.hataT > RETRY_MS)) return eski;           // hata kalıcı sayılmaz: bir dakika sonra yeniden seçilince sorulur
    const p = indir('api/sbdb?des=' + encodeURIComponent(des)).then(async (r) => { const d = await r.json(); if (!d || !d.object) throw new Error('beklenmeyen yanıt'); d.alindiT = +r.headers.get('X-LS19-T') || null; return d; })
      .catch((e) => { console.warn('LS19 asteroit ayrıntısı:', e.message); return { hata: true }; });
    this.detail.set(des, p);
    const d = await p; if (d.hata) d.hataT = Date.now(); this.detail.set(des, d); this.changed(); return d;
  }
  // şekil dizinleri (katalog.json: NASA PDS · damit.json: DAMIT, ~100 KB): ilk seçilen asteroitle istenir, inmezse artan aralıkla yeniden denenir
  dizinIste() {
    if (this.dizin) return; this.dizin = true;
    for (const [ad, yol] of [['shapes', 'models/ast/katalog.json'], ['damit', 'models/ast/damit/damit.json']]) israrla(async () => { this[ad] = await (await indir(yol)).json(); return true; });
  }
  // asteroidin gerçek şekil modeli (yoksa null): önce NASA PDS (uzay aracı / radar), sonra DAMIT (ışık eğrisi); geometri yaklaşınca indirilir (update).
  // req_km: birim modelin ölçeği (hacim eşdeğeri yarıçap); DAMIT'te ölçülmüş SBDB çapı, yoksa modelin kendi kalibrasyonu, o da yoksa tahmini çap
  shapeOf(i) {
    if (!this.C) return null;
    const des = this.C.des[i];
    if (this.shapes && this.shapes[des]) return this.shapes[des];
    const m = this.damit && this.damit.m[des];
    if (!m) return null;
    return { key: 'damit:' + des, damit: true, shard: m[0], off: m[1], nv: m[2], nf: m[3], lam: m[4], bet: m[5], P: m[6], jd0: m[7], phi0: m[8], nonconvex: m[11],
      yontem: 'isik', req_km: (this.C.D[i] > 0 || !(m[9] && m[10]) ? this.diam(i) || 0.1 : m[9]) / 2, kaynak: 'DAMIT (' + (m[11] ? 'dışbükey olmayan' : 'dışbükey') + ' ışık eğrisi modeli) · CC BY 4.0 · damit.cuni.cz, Ďurech ve ark. 2010' };
  }
  shapeGeometry(sh) {
    let e = this.shapeGeo.get(sh.key);
    if (!e || (e.hataT && Date.now() - e.hataT > RETRY_MS)) {
      e = { geo: null }; this.shapeGeo.set(sh.key, e);
      if (sh.damit) gzIndir(`models/ast/damit/damit_${String(sh.shard).padStart(3, '0')}.bin.gz`).then((buf) => {
        const q = this.damit.q, nv = sh.nv, nf = sh.nf, v16 = new Int16Array(buf.slice(sh.off, sh.off + nv * 6)), f16 = new Uint16Array(buf.slice(sh.off + nv * 6, sh.off + nv * 6 + nf * 6));
        const pos = new Float32Array(nv * 3); for (let k = 0; k < pos.length; k++) pos[k] = v16[k] / q;
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(f16, 1)); g.computeVertexNormals(); e.geo = g;
      }).catch(() => { e.hataT = Date.now(); });
      else modelIndir(`models/ast/${sh.key}.glb`).then((g) => {
        if (this.shapeGeo.get(sh.key) !== e) { modelBirak(g); return; }                 // inerken başka asteroit seçildi
        if (!sh.tex) { g.traverse((o) => { if (o.isMesh && !e.geo) e.geo = o.geometry; }); return; }
        // dokulu model: her malzeme için renk + normal haritalı gölgelendirici (Güneş yönü ortak uniform)
        g.traverse((o) => {
          if (!o.isMesh) return;
          const m = o.material, map = m.map, nm = m.normalMap;
          o.material = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, nmap: { value: nm || map }, hasN: { value: nm ? 1 : 0 }, sunDir: this.sunDir },
            vertexShader: VS_TROCK, fragmentShader: FS_TROCK });
          o.frustumCulled = false; m.dispose();
        });
        g.visible = false; this.scene.add(g); e.obj = g; e.geo = this.rockDefault;
      }).catch(() => { e.hataT = Date.now(); });
    }
    return e.geo;
  }
  // seçilen dışındaki asteroitlerin şekillerini bellekten at (dokulu model ~10–40 MB; dosya tarayıcı önbelleğinden döner)
  sekilBirak(des) {
    const tut = des && ((this.shapes && this.shapes[des] && this.shapes[des].key) || 'damit:' + des);
    for (const [key, e] of this.shapeGeo) {
      if (key === tut) continue;
      this.shapeGeo.delete(key);
      if (key === this.rockKey) { this.rockObj.visible = false; this.rockObj = this.rock; this.rock.geometry = this.rockDefault; this.rockKey = null; }
      if (e.obj) { this.scene.remove(e.obj); modelBirak(e.obj); } else if (e.geo) e.geo.dispose();
    }
  }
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
      shape: sh, shapeErr: !!sh && !!(this.shapeGeo.get(sh.key) || {}).hataT, epochAgeDays: (E.jdTdb(t) - C.ep[i]), nbAgeDays: C.ep0[i] != null ? E.jdTdb(t) - C.ep0[i] : null, sentry: sen || null, group: AST_GROUPS[this.groupOf(i)].name };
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
    if (!this.n) return null;                                               // katalog daha inmedi: gezegen ve Güneş seçimi sürer
    const s = E.sunPos(t), G = this.geo.attributes.grp.array, lim = this.mat.uniforms.nearLim.value; let best = null;
    this.yakindakiler({ mx, my, camera, eye, canvas, merkez: s, t: etOfT(t), yaricap: radiusPx }, (i, d2, x, y, z) => {
      if (Math.hypot(x + eye[0], y + eye[1], z + eye[2]) > lim) return;
      const pri = G[i] <= 1 ? 0.6 : 1;                                       // üst üste binmede riskli olanlar öne
      if (!best || d2 * pri < best.d2 * best.pri) best = { kind: 'ast', i, d2, pri, dist: Math.hypot(x, y, z) };
    });
    return best;
  }

  hideAll() {
    this.points.visible = false; this.seciliGizle(); this.rockObj.visible = false;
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
      const sh = this.shapeOf(this.sel), R = sh ? sh.req_km : (this.diam(this.sel) || 0.1) / 2, dCam = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      const shGeo = sh && dCam < 2000 * R ? this.shapeGeometry(sh) : null;       // model 600 R'den yakında görünür: uzaktayken indirilmez
      const key = shGeo ? sh.key : null;
      if (key !== this.rockKey) {
        const e = key && this.shapeGeo.get(key), obj = (e && e.obj) || this.rock;
        this.rock.geometry = shGeo || this.rockDefault; this.rockKey = key;
        if (obj !== this.rockObj) { this.rockObj.visible = false; this.rockObj = obj; }
      }
      const rk = this.rockObj; rk.visible = dCam < 600 * R;
      this.selRing.visible = nearOk && !rk.visible; this.mat.uniforms.gizle.value = rk.visible ? this.sel : -1;
      this.selRing.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      if (rk.visible) {
        rk.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]); rk.scale.setScalar(R);
        if (sh && shGeo && sh.damit) rk.quaternion.setFromRotationMatrix(damitMatrix(sh, 2451545 + et / 86400));   // gerçek kutup ve faz (DAMIT: λ, β, P, φ0)
        else rk.rotation.set(0.4, (et / 3600 / ((this.C.rot[this.sel] || 6))) * 2 * Math.PI % (2 * Math.PI), 0.2, 'XZY');       // önce kendi ekseninde döner, sonra eğilir (yoksa yalpalıyordu)
        this.sunDir.value.set(-r[0], -r[1], -r[2]).normalize();
      }
    } else { this.seciliGizle(); this.rockObj.visible = false; this.mat.uniforms.gizle.value = -1; }
  }
}
// DAMIT dönüşümü: gövde -> ekliptik = Rz(λ) Ry(90°−β) Rz(φ), φ = φ0 + 360°·(JD−JD0)/P; sonra ekliptik -> ICRF (J2000 eğikliği)
const EPS_J2000 = (84381.448 / 3600) * Math.PI / 180;
function damitMatrix(sh, jd) {
  const ph = (sh.phi0 * Math.PI / 180) + 2 * Math.PI * (((jd - sh.jd0) / (sh.P / 24)) % 1);
  const m = new THREE.Matrix4().makeRotationX(EPS_J2000);
  m.multiply(new THREE.Matrix4().makeRotationZ(sh.lam * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - sh.bet * Math.PI / 180)).multiply(new THREE.Matrix4().makeRotationZ(ph));
  return m;
}
// CAD kaydının JD'si (sbdb.api ca_data'da "jd" alanı yok: "cd" tarih metninden)
function cadJd(c) {
  const ms = Date.parse(c.cd.replace(/-(\w{3})-/, ' $1 ') + ' UTC');
  return ms / 86400000 + 2440587.5;
}
// patatesimsi kaya: gürültülü ikosahedron (tohum sabit)
function rockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position, v = new THREE.Vector3();
  const lumps = []; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 28; k++) { const u = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(); lumps.push([u, 0.25 + rnd() * 0.5, (rnd() - 0.45) * 0.28]); }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let h = 1;
    for (const [u, w, amp] of lumps) { const d = v.distanceTo(u); if (d < w) h += amp * 0.5 * (1 + Math.cos(Math.PI * d / w)); }
    // kraterler
    h -= 0.03 * Math.max(0, Math.sin(v.x * 9.1) * Math.sin(v.y * 8.3) * Math.sin(v.z * 7.7));
    p.setXYZ(i, v.x * h * 1.25, v.y * h * 0.95, v.z * h * 0.85);
  }
  g.computeVertexNormals();
  return g;
}
