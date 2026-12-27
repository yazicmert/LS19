// Canlı uydular: Dünya çevresi (CelesTrak aktif uydular, SGP4, ayrı iş parçacığı) ve Ay çevresi (JPL Horizons vektörleri).
// Veriler yerel sunucunun (sunucu.py) ya da bulut işlevlerinin (api/, Vercel) vekilinden gelir; tarayıcı CelesTrak/Horizons'a doğrudan erişemez (CORS).
import * as THREE from 'three';
import * as E from './engine.js';
import { KonumPlani } from './konumplani.js';
import * as S from '../lib/satellite.esm.js';
import * as EO from './earth.js';
import * as PS from './passes.js';
import { SUP_FILES } from './config.js';
import { gpKayit, isStale, OmmTablo } from './gpdata.js';
import { fold } from './arama.js';
import { IsciSoru, tamAdres } from './iscisoru.js';
import { SatModels, modelFor, MOON_MODELS, MODELS, showDist } from './satmodels.js';
import { SatInstancer } from './satinstancer.js';
import { FAMILIES } from './satfamilies.js';
import { loadHist, dataVersion, decayOf } from './decayhist.js';
import { placeScreenLabel, ortulu } from './screenlabel.js';
import { workerOpts, t as tr, hataMetni } from './i18n.js';
import { fmt } from './format.js';

export const SAT_GROUPS = [
  { name: 'Uzay istasyonları', color: 0xff5a5a, size: 5.0 },
  { name: 'Starlink', color: 0xcfe3ff, size: 1.6 },
  { name: 'OneWeb', color: 0x7fd6c2, size: 1.8 },
  { name: 'Seyrüsefer (GPS, GLONASS, Galileo, BeiDou)', color: 0xffc94d, size: 2.6 },
  { name: 'Yer eşzamanlı kuşak (GEO)', color: 0x8dff7a, size: 2.4 },
  { name: 'Diğer', color: 0x7fb3ff, size: 1.9 },
];
const MOON_SATS = [
  { cmd: '-85', name: 'LRO' }, { cmd: '-155', name: 'Danuri (KPLO)' }, { cmd: '-152', name: 'Chandrayaan-2' },
  { cmd: 'THEMIS-B', name: 'ARTEMIS P1' }, { cmd: 'THEMIS-C', name: 'ARTEMIS P2' }, { cmd: '-1176', name: 'CAPSTONE (NRHO)' },
];
// katalogdaki adı (HST, CSS, CXO) halkın bildiği addan farklı olanlar
const BILINEN = { 'uluslararasi uzay istasyonu': 25544, 'international space station': 25544, tiangong: 48274, hubble: 20580, chandra: 25867, fermi: 33053 };          // arama.js fold biçiminde
const VALID_DAYS = 30;                              // GP verisinin geçerli sayılacağı süre (± gün)

// yerden bakışta yörünge çizgisinin ufkun üstünde kalan (tek ve kesintisiz) parçası
export function ufukUstu(P, eye) {
  const n = P.length, ust = P.map((q) => (q[0] - eye[0]) * eye[0] + (q[1] - eye[1]) * eye[1] + (q[2] - eye[2]) * eye[2] > 0);
  if (ust.every(Boolean)) return P;
  const s = ust.findIndex((v, k) => v && !ust[(k - 1 + n) % n]), out = []; if (s < 0) return out;
  for (let k = 0; k < n && ust[(s + k) % n]; k++) out.push(P[(s + k) % n]);
  return out;
}
const VS = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 vel; attribute float grp;
  uniform vec3 eye, sunDir; uniform float dt, mu, px, obsView, nearHide, mask[6]; uniform float sizes[6]; uniform vec3 colors[6];
  varying vec3 vCol; varying float vOn; varying float vLit;
  void main() {
    int g = int(grp + 0.5);
    float on = 0.0; vec3 col = vec3(1.0); float sz = 2.0;
    for (int i = 0; i < 6; i++) if (i == g) { on = mask[i]; col = colors[i]; sz = sizes[i]; }
    vec3 p = position; float r = length(p);
    p += vel * dt - p * (mu / (r * r * r)) * (0.5 * dt * dt);
    vec4 mv = modelViewMatrix * vec4(p - eye, 1.0);
    gl_Position = projectionMatrix * mv;
    // yakındaki uydular daha büyük: uzaktan kabuk gibi, yakından tek tek seçilebilir noktalar
    float d = length(mv.xyz);
    // yerden bakışta yıldız gibi sabit boy; Dünya'nın gölgesindekiler soluk (gözle görülmez)
    gl_PointSize = obsView > 0.5 ? max(1.6, sz * 0.75) * px : sz * px * clamp(pow(18000.0 / max(d, 1.0), 0.65), 1.0, 7.0);
    float a = dot(p, sunDir); vLit = (a < 0.0 && length(p - a * sunDir) < 6378.0) ? 0.22 : 1.0; if (obsView < 0.5) vLit = 1.0;
    vCol = col; vOn = (on > 0.5 && r == r && d > nearHide && (obsView < 0.5 || dot(p - eye, eye) > 0.0)) ? 1.0 : 0.0;   // 3B modeli çizilen uydunun (ve ona kenetli araçların) noktası gizli
    if (vOn < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    #include <logdepthbuf_vertex>
  }`;
const FS = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vCol; varying float vOn; varying float vLit;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 c = gl_PointCoord - 0.5; float d = dot(c, c);
    if (d > 0.25 || vOn < 0.5) discard;
    gl_FragColor = vec4(vCol, (1.0 - smoothstep(0.14, 0.25, d)) * (0.35 + 0.65 * vLit));
    #include <colorspace_fragment>
    gl_FragColor.rgb *= (1.25 - 1.6 * d) * vLit;                                  // gölgeleme ekran renginde: noktanın rengi lejanttaki renktir
  }`;

// CelesTrak'tan doğrudan (kullanıcının tarayıcısından). CelesTrak kuralı: aynı veri 2 saatten sık indirilmez ->
// yanıt tarayıcının Cache Storage'ında 2 saat saklanır; ağ hatasında eski kopya kullanılır.
const GP_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json';
// bulut vekilinin kaynak etiketi (X-LS19-Kaynak; api/_lib.js celestrakOrMirror): panelde gösterilir, çeviri sözlüğü de bilsin
export const PROXY_LABELS = ['CelesTrak kopyası'];
// en çok bu kadar beklenir: CelesTrak bağlantıyı açık bırakıp yanıt vermezse yükleme asılı kalmasın (~7 MB yavaş bağlantıda da sığar)
const DIRECT_TIMEOUT_MS = 90e3, STALE_DIRECT_S = 12 * 3600;
const timeoutOpt = (ms) => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
// CelesTrak kuralı: aynı veri ziyaretçi başına 2 saatte bir; hata (ör. 403) alınırsa 2 saat hiç denenmez (çok hata IP engeline yol açar)
const DIRECT_BACKOFF_KEY = 'ls19.celestrak.hata', DIRECT_BACKOFF_MS = 2 * 3600e3;
const directBlocked = () => { try { return Date.now() - +(localStorage.getItem(DIRECT_BACKOFF_KEY) || 0) < DIRECT_BACKOFF_MS; } catch (e) { return false; } };
// ağ hatası ve zaman aşımı da beklemeyi başlatır (CelesTrak'ı yoran tam da budur); yalnız tarayıcı çevrimdışıysa istek hiç gitmemiştir
const directFailed = () => { if (typeof navigator !== 'undefined' && navigator.onLine === false) return; try { localStorage.setItem(DIRECT_BACKOFF_KEY, String(Date.now())); } catch (e) { /* */ } };
const directFetch = async (url, ms) => { try { return await fetch(url, timeoutOpt(ms)); } catch (e) { directFailed(); throw e; } };
// oku(metin, yaş): metni iş parçacığında çözer ve doğrular (SatLayer.oku); bozuk yanıt hata verir ve önbelleğe girmez
async function celestrakDirect(oku) {
  const eski = async (kaynak) => ({ ...await oku(await hit.text(), (Date.now() - tHit) / 1000), kaynak });
  let cache = null, hit = null;
  try { cache = await caches.open('ls19-celestrak'); hit = await cache.match(GP_URL); } catch (e) { cache = null; }
  const tHit = hit ? +hit.headers.get('X-LS19-T') : 0;
  if (hit && Date.now() - tHit < 2 * 3600e3) return await eski('CelesTrak (tarayıcı önbelleği)');
  try {
    if (directBlocked()) throw new Error('son denemede hata; 2 saat beklenir');
    const r = await directFetch(GP_URL, DIRECT_TIMEOUT_MS);
    if (!r.ok) { directFailed(); throw new Error('HTTP ' + r.status); }
    const txt = await r.text(), d = await oku(txt, 0);
    if (cache) try { await cache.put(GP_URL, new Response(txt, { headers: { 'Content-Type': 'application/json', 'X-LS19-T': String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
    return { ...d, kaynak: 'CelesTrak (doğrudan)' };
  } catch (e) {
    if (hit) return await eski('CelesTrak (eski tarayıcı önbelleği)');
    throw e;
  }
}

// tek uydu (NORAD) — etkin listede olmayan, görevi bitmiş ama hâlâ yörüngedeki yükler için: vekil (api/gp?catnr=) ya da tarayıcıdan CelesTrak.
// Aynı kayıt 2 saatten sık indirilmez (Cache Storage). Atmosfere girmiş ya da izlenmeyen nesnede CelesTrak "No GP data found" der -> hata.
const gpCatUrl = (n) => `https://celestrak.org/NORAD/elements/gp.php?CATNR=${n}&FORMAT=json`;
const KAYIT_YOK = 'güncel yörünge verisi yok';
const oneRecord = (arr, n) => { const o = gpKayit(Array.isArray(arr) ? arr.find((x) => x && +x.NORAD_CAT_ID === n) : null); if (!o) throw new Error(KAYIT_YOK); return o; };
export async function fetchGpCatnr(n, v = null) {
  n = +n;
  if (!(n > 0 && n < 1e6)) throw new Error('geçersiz NORAD numarası');
  try {
    const r = await fetch(`api/gp?catnr=${n}` + (v != null ? '&v=' + v : ''));
    // kaydın olmadığını yalnız vekilin JSON yanıtı söyler; JSON olmayan 404 (günlük kota dolunca gelen sayfa, API'siz sunucu) hizmetin yokluğudur
    if (r.status === 404 && ((await r.json().catch(() => null)) || {}).hata === KAYIT_YOK) throw Object.assign(new Error(KAYIT_YOK), { final: true });
    if (r.ok) return oneRecord(await r.json(), n);
  } catch (e) { if (e.final) throw e; /* vekil yok: doğrudan */ }
  const url = gpCatUrl(n);
  let cache = null, hit = null;
  try { cache = await caches.open('ls19-celestrak'); hit = await cache.match(url); } catch (e) { cache = null; }
  if (hit && Date.now() - +hit.headers.get('X-LS19-T') < 2 * 3600e3) return oneRecord(await hit.json(), n);
  if (directBlocked()) throw new Error('son denemede hata; 2 saat beklenir');
  let r, txt;
  try { r = await directFetch(url, 30e3); txt = await r.text(); } catch (e) { throw new Error('uydu verisi hizmetine ulaşılamıyor'); }
  if (!r.ok && !/No GP data/i.test(txt)) { directFailed(); throw new Error('HTTP ' + r.status); }
  let arr = null; try { arr = JSON.parse(txt); } catch (e) { throw new Error(/No GP data/i.test(txt) ? KAYIT_YOK : 'beklenmeyen yanıt'); }
  const o = oneRecord(arr, n);
  if (cache) try { await cache.put(url, new Response(txt, { headers: { 'Content-Type': 'application/json', 'X-LS19-T': String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
  return o;
}

const MOON_RETRY_MS = 10 * 60e3;
export class SatLayer {
  constructor(scene, labelsEl, eoData) {
    this.scene = scene; this.labelsEl = labelsEl; this.eo = eoData;
    this.n = 0; this.tProp = null; this.pending = false; this.reqId = 0; this.enabled = true; this.moonEnabled = true;
    this.plan = new KonumPlani({ yari: 2.5, araMs: 120, atla: 600 });              // 2,5 sn ilerletmenin hatası: ortanca 0,1 m, en çok ~2 m (17 bin uydunun dörtte biriyle ölçüldü; GP verisinin kendi doğruluğu ~1 km)
    this.mask = [1, 1, 1, 1, 1, 1]; this.info = { status: 'bekleniyor' }; this.moonSats = [];
    this.selId = null; this.sel = -1;                          // seçim NORAD numarasıdır; sel onun geçerli listedeki sırası (liste yenilenince yeniden bulunur)
    this.worker = new Worker(new URL('./sats.js', import.meta.url), workerOpts());
    this.worker.onmessage = (e) => this.onMsg(e.data);
    this.soru = new IsciSoru(this.worker, 'uydu iş parçacığı çalışmadı');
    this.mat = new THREE.ShaderMaterial({
      uniforms: { eye: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, obsView: { value: 0 }, nearHide: { value: 0 }, dt: { value: 0 }, mu: { value: E.MU_E }, px: { value: Math.min(window.devicePixelRatio || 1, 2) },
        mask: { value: this.mask.slice() }, sizes: { value: SAT_GROUPS.map((g) => g.size) }, colors: { value: SAT_GROUPS.map((g) => new THREE.Color(g.color)) } },
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false });
    this.geo = new THREE.BufferGeometry();
    this.points = new THREE.Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 4; this.points.visible = false;
    scene.add(this.points);
    // seçili uydu: işaret + etiket + yörünge çizgisi
    this.selLine = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(362 * 3), 3)),
      new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, toneMapped: false }));
    this.selLine.frustumCulled = false; this.selLine.visible = false; scene.add(this.selLine);
    this.selLabel = this.mkLabel('lbl lbl-sat');
    this.selRing = this.mkSprite(0xffe08a); this.selRing.scale.set(0.02, 0.02, 1); this.selRing.visible = false;
    this.inst = new SatInstancer(scene); this.realIdx = new Map();
    this.models = new SatModels(scene); this.modelEntries = []; this.moonModelEntries = [];
    this.onChange = null;
    this.tablo = this.gpTablo = null; this.gpNo = this.supNo = 0;
    this.extra = new Map(); this.yukNo = 0; this.bekleyen = [];             // etkin listede olmayan, sonradan eklenen uydular (yükler: geçmiş görevler)
  }
  mkLabel(cls) { const d = document.createElement('div'); d.className = cls; d.style.display = 'none'; this.labelsEl.appendChild(d); return d; }

  // ---------------------------------------------------------------- Dünya uyduları
  // Liste iş parçacığında indirilir, çözülür ve birleştirilir (sats.js, satveri.js); buraya sütunlu tablo gelir (gpdata.js OmmTablo)
  oku(m) { return this.soru.sor({ cmd: 'oku', ...m }); }
  birak(d) { if (d && d.no) this.worker.postMessage({ cmd: 'birak', no: d.no }); }
  // gösterilen listenin yaşı (ms): iniş anındaki yaş + o andan beri geçen süre; liste yoksa null
  yasMs() { return this.src ? 1000 * this.src.yas + Date.now() - this.src.t : null; }
  // inmeyen operatör dosyası varsa { inen, n }; hepsi indiyse ya da henüz denenmediyse null
  supEksik() { const F = Object.values(this.supStats || {}), inen = F.filter((x) => x != null).length; return F.length && inen < F.length ? { inen, n: F.length } : null; }
  // sonuç vermeyen aramada yazılacak not: listenin yokluğu "bulunamadı" sayılmaz
  aramaNotu() { return this.n ? 'Eşleşen uydu yok' : this.hata ? 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.' : 'Uydu verisi henüz yüklenmedi.'; }
  get byId() { return this.tablo; }                                     // NORAD -> OMM kaydı (has, get); liste kurulmadan null
  get omm() { return this.tablo ? this.tablo.liste() : null; }          // bütün kayıtlar: yalnız gerçekten gerekince (17 bin nesne kurulur)
  get gp() { return this.gpTablo ? this.gpTablo.liste() : null; }       // operatör verisi katılmamış standart GP
  async load(v) {
    if (!this.n) { this.info = { status: 'CelesTrak verisi alınıyor…' }; this.changed(); }
    const errs = [], token = (this.loadId = (this.loadId || 0) + 1);
    let d = null, direct = false;
    // 1) sunucu vekili (yerel sunucu.py ya da bulut api/; bulut gerekirse özel depodaki kopyayı okur) · 2) tarayıcıdan doğrudan CelesTrak.
    try { d = await this.oku({ url: tamAdres('api/gp?group=active&fmt=col' + (v != null ? '&v=' + v : '')) }); } catch (e) { errs.push(tr('sunucu') + ': ' + hataMetni(e)); }
    const metin = (txt, yas) => this.oku({ txt, yas });
    // iş parçacığı kurulamadıysa sorulmaz: veri çözülemez, CelesTrak boşuna yorulur
    if (!d && !this.soru.yok) try { d = await celestrakDirect(metin); direct = true; } catch (e) { errs.push(tr('doğrudan') + ': ' + hataMetni(e)); }
    if (token !== this.loadId) { this.birak(d); return; }         // bu arada daha yeni bir yükleme başladı
    if (!d) { this.hata = true; console.warn('LS19 uydu verisi:', errs.join(' · ')); this.info = { status: 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.' }; this.changed(); return false; }     // false: updater.js sonraki denetimde yeniden dener
    this.hata = false; this.supNo = 0; this.supInfo = null;
    this.setGp(d);                                                // eldeki veri hemen gösterilir
    this.loadSup(v, token);                                       // operatör verisi arkadan gelir
    // Tarayıcıdan doğrudan CelesTrak yalnız son çare: vekilin verisi 12 saatten eskiyse (kopyalama hattı aksıyor demektir) arka planda
    // bir kez denenir; daha tazesi gelirse onunla değiştirilir. Okul gibi tek IP arkasındaki ziyaretçiler CelesTrak'ı yormasın.
    if (!direct && isStale(d.yas, STALE_DIRECT_S)) {
      celestrakDirect(metin).then((dd) => {
        if (token !== this.loadId || !(dd.yas < this.src.yas)) { this.birak(dd); return; }
        this.setGp(dd);
      }).catch(() => { /* eski veri kalır; panel yaşını gösterir */ });
    }
    return !direct || !isStale(d.yas, STALE_DIRECT_S);            // vekil düşükken eski tarayıcı kopyası gösteriliyorsa vekil yeniden denensin
  }
  // GP listesini kur; operatör verisi varsa onunla birleştirilir (seçili uydu korunur)
  setGp(d) { this.src = { kaynak: d.kaynak, yas: d.yas, t: Date.now() }; this.gpNo = d.no; this.apply(); }
  // CelesTrak Supplemental GP: operatörlerin kendi yörünge çözümleri (ISS, Starlink, OneWeb, GPS…), GP'den daha doğru.
  // Operatör kaydı yalnız normal GP kaydından yeniyse kullanılır (gpdata.js mergeSupGP): bayat kopya taze GP'yi bozmasın
  async loadSup(v, token) {
    let d; try { d = await this.soru.sor({ cmd: 'sup', urls: Object.fromEntries(SUP_FILES.map((f) => [f, tamAdres(`api/supgp?file=${f}` + (v != null ? '&v=' + v : ''))])) }); } catch (e) { return; }
    if (token !== this.loadId) { this.birak(d); return; }
    this.supStats = d.files;
    if (!d.no) { this.supInfo = { n: 0, older: 0, files: d.files }; this.changed(); return; }
    this.supNo = d.no; this.apply();
  }
  // iş parçacığı seçili listeyi kurar; dönen numaralı yükleme 'loaded' ile biter. Seçim yeni listede kimliğiyle eşlenir
  apply() {
    const no = ++this.yukNo, eo = this.eoGitti ? null : this.eo; this.eoGitti = true;
    this.worker.postMessage({ cmd: 'kur', no, gp: this.gpNo, sup: this.supNo, ek: [...this.extra.values()], eo });
    return no;
  }
  // etkin listede olmayan uyduyu (NORAD) CelesTrak'tan alıp sahneye ekle; uydu iş parçacığı yeni listeyi kurunca biter (seçili uydu korunur)
  async addByNorad(n, v = null) {
    n = +n;
    if (this.byId && this.byId.has(n)) return this.byId.get(n);
    if (!this.gpNo) throw new Error('uydu verisi henüz yüklenmedi');
    const o = await fetchGpCatnr(n, v);
    this.extra.set(n, { ...o, _extra: true });
    const no = this.apply();
    await new Promise((bitti) => this.bekleyen.push({ no, bitti }));           // yoldaki önceki yükleme bu uyduyu içermez: onun yanıtı sayılmaz
    return o;
  }
  isExtra(id) { return this.extra.has(+id); }
  // NORAD -> satrec (önbellekli, ana iş parçacığında: takip, geçiş tahmini, yer izi)
  satrec(id) {
    id = +id; if (!this.byId) return null;
    let r = this.recCache.get(id); if (r !== undefined) return r;
    const o = this.byId.get(id); r = null;
    try { r = o ? S.json2satrec(o) : null; if (r && r.error) r = null; } catch (e) { r = null; }
    this.recCache.set(id, r); return r;
  }
  familySizeM(id) { const i = this.indexOf(id); return i >= 0 && this.famKeys ? this.inst.sizeOf(this.famKeys[i]) : 0; }
  modelOf(id) { const o = this.recordOf(id); return o ? modelFor(id, o.OBJECT_NAME, +o.MEAN_MOTION) : modelFor(id); }
  // model yerleşimi için konum: Dünya uyduları SGP4 (selPos ile aynı dönüşüm), Ay uyduları Horizons + Ay konumu
  modelPos(e, t) {
    if (e.m) { const r = this.moonEnabled ? this.moonState(e.m, t) : null; if (!r) return null; const rm = E.moonPos(t); return [rm[0] + r[0], rm[1] + r[1], rm[2] + r[2]]; }
    const rec = this.satrec(e.id); if (!rec) return null;
    let pv = null; try { pv = S.propagate(rec, new Date(E.utcMsFromT(t))); } catch (err) { return null; }
    if (!pv || !pv.position || !Number.isFinite(pv.position.x)) return null;
    return E.mv(EO.temeToIcrf(E.jdTdb(t)), [pv.position.x, pv.position.y, pv.position.z]);     // uydu worker'ı ve kamera odağıyla aynı TEME -> ICRF
  }
  // sürüklenme (B*) için standart GP kaydı: operatör (SupGP) çözümleri yörünge konumu için daha iyi ama B* değerleri bozunma için güvenilir değil (ör. ISS ~10×)
  gpRecord(id) { return (this.gpTablo && this.gpTablo.get(id)) || this.recordOf(id); }
  recordOf(id) { return this.byId ? this.byId.get(+id) || null : null; }
  indexOf(id) { if (!this.ids) return -1; if (!this.idIndex || this.idIndex.n !== this.n) { this.idIndex = new Map(this.ids.map((x, i) => [+x, i])); this.idIndex.n = this.n; } const i = this.idIndex.get(+id); return i == null ? -1 : i; }
  setPixelScale(k) { this.mat.uniforms.px.value = Math.min(window.devicePixelRatio || 1, 2) * k; }          // uyarlanır çözünürlük: nokta boyu ekranda sabit kalsın (k = geçerli oran / en yüksek oran)
  onMsg(d) {
    if (this.soru.yanit(d)) return;
    if (d.type === 'loaded') {
      this.tablo = new OmmTablo(d.tablo); if (d.ayni) this.gpTablo = this.tablo; else if (d.ham) this.gpTablo = new OmmTablo(d.ham);
      this.recCache = new Map(); if (d.sup) this.supInfo = { ...d.sup, files: this.supStats || {} };
      this.n = d.n; this.groups = d.groups; this.names = d.n ? d.names.split('\n') : []; this.ids = d.ids; this.epochMs = d.epochMs;
      this.counts = SAT_GROUPS.map((_, i) => d.groups.reduce((s, g) => s + (g === i), 0));
      this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * this.n), 3));
      this.geo.setAttribute('vel', new THREE.BufferAttribute(new Float32Array(3 * this.n), 3));
      this.geo.setAttribute('grp', new THREE.BufferAttribute(Float32Array.from(d.groups), 1));
      this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);     // NaN (çökmüş) kayıtlar sıralamayı bozmasın
      this.info = { status: 'hazır' }; this.tProp = null; this.changed();
      this.satrecs = null; this.idIndex = null;
      // gerçek 3B modeli olan uydular (yakınlaşınca çizilir)
      this.modelEntries = [];
      for (const [i, key] of d.models) this.modelEntries.push({ uid: 'e' + this.ids[i], id: +this.ids[i], key, name: this.names[i] });          // aile ve model anahtarları iş parçacığından (sats.js)
      this.models.setEntries([...this.modelEntries, ...this.moonModelEntries]);
      // tüm uydular için model ailesi (gerçek modeli olanlar yakında SatModels'e bırakılır)
      this.famKeys = Array.from(d.fams, (f) => d.famAd[f]); this.realIdx = new Map(d.models.map(([i, key], k) => [i, { entry: this.modelEntries[k], show: showDist(key) }]));
      this.inst.setFamilies(this.famKeys);
      if (this.selId != null) this.select(this.indexOf(this.selId));        // listeden çıktıysa (−1) seçim kalkar
      if (this.onData) this.onData();
      const hazir = this.bekleyen.filter((b) => b.no <= d.no); this.bekleyen = this.bekleyen.filter((b) => b.no > d.no);
      for (const b of hazir) b.bitti();
    } else if (d.type === 'pos' && d.id === this.reqId) {
      this.geo.attributes.position.array.set(d.pos); this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.vel.array.set(d.vel); this.geo.attributes.vel.needsUpdate = true;
      this.tProp = d.t; this.pending = false;
    }
  }
  changed() { if (this.onChange) this.onChange(); }
  validAt(t) { return this.n > 0 && Math.abs(E.utcMsFromT(t) - this.epochMs) < VALID_DAYS * 86400000; }
  setMask(i, on) { this.mask[i] = on ? 1 : 0; this.mat.uniforms.mask.value = this.mask.slice(); }

  // ---------------------------------------------------------------- Ay uyduları (Horizons)
  async loadMoon(t0, t1) {
    const iso = (t) => new Date(E.utcMsFromT(t)).toISOString().slice(0, 16).replace('T', ' ');
    const span = t1 - t0, step = span > 20 * 86400 ? '20m' : '10m';
    this.moonKey = `${Math.round(t0)}|${Math.round(t1)}`;
    const key = this.moonKey;
    for (const m of this.moonSats) { if (m.label) m.label.remove(); if (m.sprite) this.scene.remove(m.sprite); if (m.trail) this.scene.remove(m.trail); }
    this.moonSats = MOON_SATS.map((s) => ({ ...s, status: 'alınıyor…', rows: null }));
    this.moonModelEntries = []; this.models.setEntries(this.modelEntries);
    this.changed();
    const al = async (m) => {
      m.fail = false;
      try {
        const q = new URLSearchParams({ cmd: m.cmd, start: iso(t0), stop: iso(t1), step });
        const r = await fetch('api/horizons?' + q.toString()), d = await r.json();
        if (key !== this.moonKey) return;
        if (!r.ok) { m.fail = true; m.status = 'veri alınamadı'; return; }
        if (d.hata || !d.satirlar || d.satirlar.length < 2) { m.status = 'bu tarihlerde veri yok'; return; }
        m.rows = d.satirlar.map((row) => ({ t: E.tFromJdTdb(row[0]), r: row.slice(1, 4), v: row.slice(4, 7) }));
        m.status = 'hazır';
        m.sprite = this.mkSprite(0xff9ee8); m.label = this.mkLabel('lbl lbl-msat'); m.label.textContent = m.name;
        m.trail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(200 * 3), 3)),
          new THREE.LineBasicMaterial({ color: 0xff9ee8, transparent: true, opacity: 0.55, toneMapped: false }));
        m.trail.frustumCulled = false; this.scene.add(m.trail);
        if (MOON_MODELS[m.name]) { this.moonModelEntries.push({ uid: 'm' + m.name, m, key: MOON_MODELS[m.name], name: m.name, center: (tt) => E.moonPos(tt) }); this.models.setEntries([...this.modelEntries, ...this.moonModelEntries]); }
      } catch (err) { m.fail = true; m.status = err instanceof TypeError ? 'veri alınamadı (bağlantı)' : 'veri alınamadı'; } finally { if (key === this.moonKey) this.changed(); }
    };
    // sırayla (JPL: aynı anda tek istek); geçici hatada yalnız inmeyenler 10 dk arayla, en çok 6 kez yeniden sorulur; tarih aralığı değişince durur
    const tur = async (kalan) => { for (const m of kalan) { if (key !== this.moonKey) return; await al(m); } };
    await tur(this.moonSats);
    for (let k = 0; k < 6 && key === this.moonKey && this.moonSats.some((m) => m.fail); k++) {
      await new Promise((z) => setTimeout(z, MOON_RETRY_MS));
      if (key === this.moonKey) await tur(this.moonSats.filter((m) => m.fail));
    }
  }
  mkSprite(color) {
    if (!this.ringTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.stroke(); this.ringTex = new THREE.CanvasTexture(c);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex, color, sizeAttenuation: false, depthTest: false, toneMapped: false }));
    s.scale.set(0.013, 0.013, 1); s.renderOrder = 11; this.scene.add(s); return s;
  }
  moonState(m, t) {                                  // Hermite ara değer (Ay merkezli)
    const R = m.rows; if (!R || t < R[0].t || t > R[R.length - 1].t) return null;
    let lo = 0, hi = R.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (R[mid].t <= t) lo = mid; else hi = mid; }
    const a = R[lo], b = R[hi], h = b.t - a.t, s = (t - a.t) / h;
    const h00 = 2 * s ** 3 - 3 * s * s + 1, h10 = s ** 3 - 2 * s * s + s, h01 = -2 * s ** 3 + 3 * s * s, h11 = s ** 3 - s * s;
    return [0, 1, 2].map((k) => h00 * a.r[k] + h10 * h * a.v[k] + h01 * b.r[k] + h11 * h * b.v[k]);
  }

  // ---------------------------------------------------------------- seçim ve arama
  search(q) {
    const s = fold(q).trim(); if (!this.names || !s) return [];
    if (!this.katli || this.katli.names !== this.names) this.katli = { names: this.names, ad: this.names.map(fold) };
    // tam NORAD numarası en başta (adında aynı rakamlar geçen uydular onu listeden düşürmesin); bilinen adlar katalog adının yanında aranır
    const out = [], no = /^\d+$/.test(s) ? this.indexOf(+s) : -1; if (no >= 0) out.push(no);
    for (const [ad, id] of Object.entries(BILINEN)) if (s.length > 2 && ad.includes(s)) { const i = this.indexOf(id); if (i >= 0 && !out.includes(i)) out.push(i); }
    for (let i = 0; i < this.n && out.length < 12; i++) if (this.katli.ad[i].includes(s) && !out.includes(i)) out.push(i);
    return out;
  }
  select(i) {
    if (!(i >= 0) || !this.ids || i >= this.n) {
      this.sel = -1; this.selId = null; this.selRec = this.selOmm = null; this.selLabel.style.display = 'none';
    } else {
      this.sel = i; this.selId = +this.ids[i]; this.selRec = this.satrec(this.selId); this.selOmm = this.recordOf(this.selId); this.selOrbitT = null;
      this.selLabel.textContent = this.names[i];
    }
    this.selLine.visible = false; this.changed();
  }
  selInfo(t) {
    if (this.sel < 0 || !this.selRec || !this.selOmm) return null;
    const s = PS.stateAt(this.selRec, E.utcMsFromT(t)); if (!s) return null;
    const o = this.selOmm, per = 1440 / o.MEAN_MOTION;
    return { name: this.names[this.sel], id: this.ids[this.sel], alt: s.alt, v: s.speed, periodMin: per, inc: +o.INCLINATION, ecc: +o.ECCENTRICITY, epoch: o.EPOCH };
  }
  selPos(t) {                                         // ICRF (earth.temeToIcrf: worker, model ve kamera odağıyla aynı dönüşüm)
    const pv = S.propagate(this.selRec, new Date(E.utcMsFromT(t))); if (!pv || !pv.position) return null;
    return E.mv(EO.temeToIcrf(E.jdTdb(t)), [pv.position.x, pv.position.y, pv.position.z]);
  }

  // ---------------------------------------------------------------- fareyle tıklama: ekranda en yakın (Dünya'nın arkasında kalmayan) uydu
  pick(mx, my, camera, eye, canvas, t, radiusPx = 11) {
    const out = [];
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const M = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), e = M.elements;
    const scr = (rx, ry, rz) => { const cw = e[3] * rx + e[7] * ry + e[11] * rz + e[15]; if (cw <= 0) return null;
      return [((e[0] * rx + e[4] * ry + e[8] * rz + e[12]) / cw + 1) / 2 * w, (1 - (e[1] * rx + e[5] * ry + e[9] * rz + e[13]) / cw) / 2 * h]; };
    const C = [-eye[0], -eye[1], -eye[2]], C2 = C[0] * C[0] + C[1] * C[1] + C[2] * C[2], R2 = (E.R_E + 30) ** 2;
    const hidden = (rx, ry, rz) => {                    // kameradan uyduya giden doğru Dünya'yı kesiyor mu
      const L = Math.hypot(rx, ry, rz), s0 = (C[0] * rx + C[1] * ry + C[2] * rz) / L, d2 = C2 - s0 * s0;
      return s0 > 0 && d2 < R2 && s0 - Math.sqrt(R2 - d2) < L;
    };
    if (this.points.visible && this.tProp !== null) {
      const P = this.geo.attributes.position.array, V = this.geo.attributes.vel.array, G = this.groups, dt = t - this.tProp;
      for (let i = 0; i < this.n; i++) {
        if (!this.mask[G[i]]) continue;
        let x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2]; if (x !== x) continue;
        const r = Math.hypot(x, y, z), k = -E.MU_E / (r * r * r) * 0.5 * dt * dt;
        x += V[3 * i] * dt + x * k - eye[0]; y += V[3 * i + 1] * dt + y * k - eye[1]; z += V[3 * i + 2] * dt + z * k - eye[2];
        const q = scr(x, y, z); if (!q) continue;
        const d2 = (q[0] - mx) ** 2 + (q[1] - my) ** 2; if (d2 > radiusPx * radiusPx) continue;
        if (hidden(x, y, z)) continue;
        out.push({ kind: 'sat', i, d2, dist: Math.hypot(x, y, z) });
      }
    }
    for (const m of this.moonSats) {
      if (!m.sprite || !m.cur || !m.geo) continue;
      const q = scr(m.geo[0] - eye[0], m.geo[1] - eye[1], m.geo[2] - eye[2]); if (!q) continue;
      const d2 = (q[0] - mx) ** 2 + (q[1] - my) ** 2; if (d2 <= 196) out.push({ kind: 'msat', m, d2, dist: 0 });
    }
    out.sort((a, b) => a.d2 - b.d2 || a.dist - b.dist);
    return out[0] || null;
  }
  // yeniden giriş tahmini: Çarpma sekmesiyle aynı hesap (geçmiş eğimiyle kalibrasyon dahil; decayhist.js). Kart sık yenilendiği için kayıt ve geçmiş
  // değişmedikçe sonuç saklanır; geçmiş ve F10.7 dosyaları ilk kartta istenir, inince tahmin kendiliğinden güncellenir.
  decayFor(o) {
    loadHist();
    const c = this._decay;
    if (c && c.o === o && c.v === dataVersion()) return c.r;
    const r = decayOf(o, Date.now(), false).r; this._decay = { o, v: dataVersion(), r }; return r;
  }
  // tıklanan uydunun ayrıntıları (SGP4, o anki durum + ortalama öğeler)
  satDetails(i, t) {
    const o = this.recordOf(this.ids[i]); if (!o) return null;
    const sr = this.satrec(this.ids[i]); if (!sr) return null;
    const st = PS.stateAt(sr, E.utcMsFromT(t));
    const n = (+o.MEAN_MOTION) * 2 * Math.PI / 86400, a = Math.cbrt(E.MU_E / (n * n)), ecc = +o.ECCENTRICITY;
    const out = { name: o.OBJECT_NAME, norad: o.NORAD_CAT_ID, cospar: o.OBJECT_ID, group: SAT_GROUPS[this.groups[i]].name,
      periodMin: 1440 / o.MEAN_MOTION, inc: +o.INCLINATION, ecc, perigee: a * (1 - ecc) - E.R_E, apogee: a * (1 + ecc) - E.R_E,
      epochAgeDays: (E.utcMsFromT(t) - Date.parse(o.EPOCH + 'Z')) / 86400000, launchYear: (o.OBJECT_ID || '').slice(0, 4),
      decay: this.decayFor(this.gpRecord(this.ids[i]) || o), model: modelFor(o.NORAD_CAT_ID, o.OBJECT_NAME, +o.MEAN_MOTION), family: FAMILIES[this.famKeys && this.famKeys[i]] || null,
      source: o._sup ? `CelesTrak SupGP (${o._sup.src || o._sup.file}${o._sup.rms != null ? `, RMS ${fmt(+o._sup.rms, 3)} km` : ''})` : o._extra ? 'CelesTrak GP (tek kayıt, etkin listede değil)' : 'CelesTrak GP' };
    // takip listesiyle aynı hesap: WGS-84 elipsoidine göre irtifa, enlem ve boylam; Dünya'nın gölgesi
    if (st) { out.alt = st.alt; out.speed = st.speed; out.lat = st.lat; out.lon = st.lon; out.sunlit = st.sunlit; out.pos = E.mv(EO.temeToIcrf(E.jdTdb(t)), st.eci); }
    out.orbitType = out.perigee > 30000 ? (Math.abs(out.periodMin - 1436) < 30 ? 'yer eşzamanlı (GEO)' : 'yüksek') : ecc > 0.25 ? 'yüksek eliptik (HEO)' : a - E.R_E > 2000 ? 'orta (MEO)' : 'alçak (LEO)';
    return out;
  }
  moonSatDetails(m, t) {
    const r = this.moonState(m, t), r2 = this.moonState(m, t + 1); if (!r || !r2) return null;
    const v = Math.hypot(r2[0] - r[0], r2[1] - r[1], r2[2] - r[2]), rn = Math.hypot(...r), a = 1 / (2 / rn - v * v / E.MU_M);
    return { name: m.name, model: MOON_MODELS[m.name] ? MODELS[MOON_MODELS[m.name]] : null, alt: rn - E.R_M, speed: v, periodMin: a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / E.MU_M) / 60 : NaN, rows: m.rows.length };
  }

  // ---------------------------------------------------------------- her kare
  update(t, eye, camera, canvas, showSats, showMoon) {
    const vis = this.enabled && showSats && this.n > 0 && this.validAt(t);
    this.points.visible = vis;
    if (vis) {
      const now = performance.now();
      const th = this.plan.iste(t, now, this.tProp, this.pending);
      if (th !== null) {
        this.pending = true; this.reqId++;
        this.worker.postMessage({ cmd: 'prop', id: this.reqId, t: th, utcMs: E.utcMsFromT(th), jdTT: E.jdTdb(th) });
      }
      if (this.tProp !== null) { this.mat.uniforms.dt.value = t - this.tProp; this.mat.uniforms.eye.value.set(eye[0], eye[1], eye[2]);
        const sd = E.unit(E.sunPos(t)); this.mat.uniforms.sunDir.value.set(sd[0], sd[1], sd[2]); this.mat.uniforms.obsView.value = this.obsView ? 1 : 0; }
      else this.points.visible = false;
    }
    // seçili uydu
    const place = (d, p, dy = 12) => placeScreenLabel(d, p, eye, camera, canvas, dy);
    if (this.sel >= 0 && this.selRec && vis) {
      const p = this.selPos(t);
      if (p) {
        const arkada = ortulu(p, eye);                                          // Dünya'nın ardında ya da (yerden bakışta) ufkun altında: ad yazılmaz
        if (arkada || (this.suppressLabel && this.suppressLabel(+this.ids[this.sel]))) this.selLabel.style.display = 'none'; else place(this.selLabel, p);
        if (this.selOrbitT === null || Math.abs(t - this.selOrbitT) > 60) {
          this.selOrbitT = t; const ms = E.utcMsFromT(t);
          this.selOrbitPts = []; for (const m of PS.turAnlari(this.selRec, ms)) { const q = this.selPos(t + (m - ms) / 1000); if (q) this.selOrbitPts.push(q); }
        }
        const a = this.selLine.geometry.attributes.position.array, P = this.obsView ? ufukUstu(this.selOrbitPts, eye) : this.selOrbitPts;
        for (let k = 0; k < P.length; k++) { a[k * 3] = P[k][0] - eye[0]; a[k * 3 + 1] = P[k][1] - eye[1]; a[k * 3 + 2] = P[k][2] - eye[2]; }
        this.selLine.geometry.setDrawRange(0, P.length); this.selLine.geometry.attributes.position.needsUpdate = true; this.selLine.visible = true;
        this.selRing.visible = true; this.selRing.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
        this.selRing.visible = !this.models.active('e' + this.ids[this.sel]) && !(this.obsView && arkada);
      } else { this.selLabel.style.display = 'none'; this.selLine.visible = false; this.selRing.visible = false; }
    } else { this.selLabel.style.display = 'none'; this.selLine.visible = false; this.selRing.visible = false; }
    // her uydunun ailesinin modeli (InstancedMesh): yakın ~1500 uydu model, ötesi nokta · yerden bakışta kapalı
    const instOn = vis && !this.obsView && this.tProp !== null;
    const ga = this.geo.attributes;
    this.inst.update(ga.position ? ga.position.array : null, ga.vel ? ga.vel.array : null, t - this.tProp, eye, camera, canvas.clientHeight, this.mask, this.groups, E.MU_E,
      instOn, this.realIdx, (uid) => this.models.active(uid), (i) => this.modelPos({ id: +this.ids[i] }, t));
    // gerçek 3B modeller: yalnız kamera bir modelli uyduya yaklaşınca yüklenir/çizilir (aileler hazır değilse tüm liste)
    this.models.setEntries([...(this.inst.ready ? this.inst.realNear : this.modelEntries), ...this.moonModelEntries]);
    if (vis || (showMoon && this.moonEnabled)) this.models.update(t, eye, (e, tt) => (e.m ? (showMoon ? this.modelPos(e, tt) : null) : (vis ? this.modelPos(e, tt) : null)), E.unit(E.sunPos(t)));
    else this.models.hideAll();
    this.mat.uniforms.nearHide.value = Math.max(this.models.hideRadius || 0, instOn ? this.inst.hideRadius : 0);
    // Ay uyduları
    const rm = E.moonPos(t);
    for (const m of this.moonSats) {
      if (!m.sprite) continue;
      const rs = showMoon && this.moonEnabled ? this.moonState(m, t) : null;
      m.trail.visible = !!rs; m.sprite.visible = !!rs && !this.models.active('m' + m.name); m.cur = rs;                 // yakın modelin üstünde işaret kalmaz
      if (!rs) { m.label.style.display = 'none'; continue; }
      const p = [rm[0] + rs[0], rm[1] + rs[1], rm[2] + rs[2]];
      m.sprite.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      m.geo = p;
      place(m.label, p, 10);
      const dm = Math.hypot(rm[0] - eye[0], rm[1] - eye[1], rm[2] - eye[2]);
      if (Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) < 40 || dm > 60000 || ortulu(p, eye, rm, E.R_M) || ortulu(p, eye)) m.label.style.display = 'none';   // uzaktan etiketler üst üste biner
      // son ~2 saatlik iz (Ay'a göre)
      const a = m.trail.geometry.attributes.position.array; let k = 0;
      for (let j = 0; j < 200; j++) { const q = this.moonState(m, t - (199 - j) * 45); if (!q) continue; a[k * 3] = rm[0] + q[0] - eye[0]; a[k * 3 + 1] = rm[1] + q[1] - eye[1]; a[k * 3 + 2] = rm[2] + q[2] - eye[2]; k++; }
      m.trail.geometry.setDrawRange(0, k); m.trail.geometry.attributes.position.needsUpdate = true;
    }
  }
}
