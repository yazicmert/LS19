// Nokta bulutu katmanı: binlerce cismin (uydu, asteroit) her biri bir nokta. İki katman (satlayer.js, asteroids.js) bundan türer; burada ortak olan durur:
//   - gölgelendirici: konum iki hesap arasında hız ve yerçekimi ivmesiyle ilerletilir, grup rengi, boyu ve görünürlüğü, yuvarlak nokta
//   - konumların iş parçacığından ne zaman istendiği (konumplani.js) ve yanıtın işlenmesi
//   - fareyle seçim (gölgelendiriciyle aynı ilerletme) ve seçili cismin halkası, etiketi, yörünge çizgisi
import * as THREE from 'three';
import { KonumPlani } from './konumplani.js';
import { etiketYap, halkaIsareti } from './screenlabel.js';

// ek: katmanın kendi uniform ve öznitelikleri; boy: nokta boyu (px), gorunur: çizilsin mi, isik: 0–1 (soluk). Kullanabildikleri: p (cisim, km), mv (kameradan), d (uzaklık), s (grup boyu)
const kose = (n, { ek, boy, gorunur, isik = '1.0' }) => `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 vel; attribute float grp;
  uniform vec3 kay; uniform float dt, mu, px, mask[${n}]; uniform float sizes[${n}]; uniform vec3 colors[${n}];
  ${ek}
  varying vec3 vCol; varying float vOn; varying float vLit;
  void main() {
    int g = int(grp + 0.5);
    float on = 0.0; vec3 col = vec3(1.0); float s = 2.0;
    for (int i = 0; i < ${n}; i++) if (i == g) { on = mask[i]; col = colors[i]; s = sizes[i]; }
    vec3 p = position; float r = length(p);
    p += vel * dt - p * (mu / (r * r * r)) * (0.5 * dt * dt);
    vec4 mv = modelViewMatrix * vec4(p + kay, 1.0);                       // kay: merkez cismin kameraya göre yeri
    gl_Position = projectionMatrix * mv;
    float d = length(mv.xyz);
    gl_PointSize = ${boy};
    vCol = col; vLit = ${isik}; vOn = (on > 0.5 && r == r && ${gorunur}) ? 1.0 : 0.0;
    if (vOn < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #include <logdepthbuf_vertex>
  }`;
// kenar: yumuşak kenarın başladığı yer; parlak: [orta, kenara doğru azalma]. Gölgeleme ekran renginde yapılır: noktanın rengi lejanttaki renktir
const parca = (kenar, [orta, azalma]) => `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vCol; varying float vOn; varying float vLit;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 c = gl_PointCoord - 0.5; float d = dot(c, c);
    if (d > 0.25 || vOn < 0.5) discard;
    gl_FragColor = vec4(vCol, (1.0 - smoothstep(${kenar}, 0.25, d)) * (0.35 + 0.65 * vLit));
    #include <colorspace_fragment>
    gl_FragColor.rgb *= (${orta} - ${azalma} * d) * vLit;
  }`;
const pikselOrani = () => Math.min(window.devicePixelRatio || 1, 2);

export class NoktaBulutu {
  // o: { gruplar: [{ color, size }], mu (merkez cisim, km³/s²), glsl: { ek, boy, gorunur, isik, kenar, parlak }, uniforms, plan (KonumPlani ayarı), sira (çizim sırası),
  //      secili: { renk, sinif (etiket), nokta (yörünge çizgisindeki nokta sayısı), opak, halka (çizgi kalınlığı) } }
  constructor(scene, labelsEl, o) {
    this.scene = scene; this.labelsEl = labelsEl; this.n = 0; this.enabled = true; this.sel = -1; this.onChange = null;
    this.mask = o.gruplar.map(() => 1); this.muMerkez = o.mu;
    this.tHesap = null; this.pending = false; this.reqId = 0; this.plan = new KonumPlani(o.plan);          // tHesap: eldeki konumların anı
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: kose(o.gruplar.length, o.glsl), fragmentShader: parca(o.glsl.kenar, o.glsl.parlak),
      uniforms: { kay: { value: new THREE.Vector3() }, dt: { value: 0 }, mu: { value: o.mu }, px: { value: pikselOrani() }, mask: { value: this.mask.slice() },
        sizes: { value: o.gruplar.map((g) => g.size) }, colors: { value: o.gruplar.map((g) => new THREE.Color(g.color)) }, ...o.uniforms } });
    this.geo = new THREE.BufferGeometry();
    this.points = new THREE.Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = o.sira; this.points.visible = false; scene.add(this.points);
    const { renk, sinif, nokta, opak, halka } = o.secili;
    this.selLine = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(nokta * 3), 3)),
      new THREE.LineBasicMaterial({ color: renk, transparent: true, opacity: opak, toneMapped: false }));
    this.selLine.frustumCulled = false; this.selLine.visible = false; scene.add(this.selLine);
    this.selLabel = etiketYap(labelsEl, sinif);
    this.selRing = halkaIsareti(scene, { renk, boy: 0.02, sira: 11, cizgi: halka }); this.selRing.visible = false;
  }
  changed() { if (this.onChange) this.onChange(); }
  setMask(i, on) { this.mask[i] = on ? 1 : 0; this.mat.uniforms.mask.value = this.mask.slice(); }
  setPixelScale(k) { this.mat.uniforms.px.value = pikselOrani() * k; }          // uyarlanır çözünürlük: nokta boyu ekranda sabit kalsın (k = geçerli oran / en yüksek oran)

  // yeni liste: n cisim, grp: grup numaraları; ek: katmanın kendi öznitelikleri. Yoldaki konum yanıtı eski listenindir: sayılmaz, yenisi hemen istenir
  listeKur(n, grp, ek = {}) {
    this.n = n; this.tHesap = null; this.reqId++; this.pending = false;
    const g = this.geo, oz = (ad, dizi, boy) => g.setAttribute(ad, new THREE.BufferAttribute(dizi, boy));
    oz('position', new Float32Array(3 * n), 3); oz('vel', new Float32Array(3 * n), 3); oz('grp', Float32Array.from(grp), 1);
    for (const [ad, dizi] of Object.entries(ek)) oz(ad, dizi, 1);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e12);             // NaN (çökmüş) kayıtlar sıralamayı bozmasın
  }
  // gerekiyorsa t anına yakın konumları iste; ileti(an): iş parçacığının hesap için istedikleri
  konumIste(t, ileti) {
    const an = this.plan.iste(t, performance.now(), this.tHesap, this.pending); if (an === null) return;
    this.pending = true; this.worker.postMessage({ cmd: 'prop', id: ++this.reqId, ...ileti(an) });
  }
  // iş parçacığının yanıtı; eski listenin ya da bırakılmış isteğin yanıtıysa false
  konumAl({ id, pos, vel }, an) {
    if (id !== this.reqId) return false;
    for (const [ad, v] of [['position', pos], ['vel', vel]]) { const a = this.geo.attributes[ad]; a.array.set(v); a.needsUpdate = true; }
    this.tHesap = an; this.pending = false; return true;
  }
  // tıklanan noktanın (mx, my) yaricap piksel yakınındaki görünür cisimler. merkez: merkez cismin yeri (km); f(i, d2, x, y, z): kameradan göreli konumla
  yakindakiler({ mx, my, camera, eye, canvas, merkez, t, yaricap }, f) {
    if (!this.points.visible || this.tHesap === null) return;
    const ekran = ekranaIzdusum(camera, canvas), P = this.geo.attributes.position.array, V = this.geo.attributes.vel.array, G = this.geo.attributes.grp.array, dt = t - this.tHesap;
    const kx = merkez[0] - eye[0], ky = merkez[1] - eye[1], kz = merkez[2] - eye[2];
    for (let i = 0; i < this.n; i++) {
      if (!this.mask[G[i]]) continue;
      let x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; if (x !== x) continue;
      const r = Math.hypot(x, y, z), k = 1 - this.muMerkez / (r * r * r) * 0.5 * dt * dt;
      x = x * k + V[3 * i] * dt + kx; y = y * k + V[3 * i + 1] * dt + ky; z = z * k + V[3 * i + 2] * dt + kz;
      const q = ekran(x, y, z); if (!q) continue;
      const d2 = (q[0] - mx) ** 2 + (q[1] - my) ** 2; if (d2 <= yaricap * yaricap) f(i, d2, x, y, z);
    }
  }
  // seçili cismin yörünge çizgisi: noktalar (km) merkez cisme göre
  yorungeCiz(noktalar, eye, merkez = [0, 0, 0]) {
    const at = this.selLine.geometry.attributes.position, a = at.array, k = [merkez[0] - eye[0], merkez[1] - eye[1], merkez[2] - eye[2]];
    noktalar.forEach((q, i) => { for (let j = 0; j < 3; j++) a[3 * i + j] = q[j] + k[j]; });
    this.selLine.geometry.setDrawRange(0, noktalar.length); at.needsUpdate = true;
  }
  seciliGizle() { this.selLine.visible = false; this.selRing.visible = false; this.selLabel.style.display = 'none'; }
}

// kameradan göreli konumu (km) ekran pikseline çeviren işlev; kameranın arkası null
export function ekranaIzdusum(camera, canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight, e = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  return (x, y, z) => {
    const cw = e[3] * x + e[7] * y + e[11] * z + e[15]; if (cw <= 0) return null;
    return [((e[0] * x + e[4] * y + e[8] * z + e[12]) / cw + 1) / 2 * w, (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / cw) / 2 * h];
  };
}
