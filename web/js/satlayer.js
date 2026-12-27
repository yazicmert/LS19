// Canlı uydular: Dünya çevresi (CelesTrak aktif uydular, SGP4, ayrı iş parçacığı) ve Ay çevresi (JPL Horizons vektörleri).
// Veriler yerel sunucunun (sunucu.py) ya da bulut işlevlerinin (deploy/cloudflare/src) vekilinden gelir; CelesTrak'a doğrudan gitmek son çaredir, Horizons tarayıcıdan okunamaz (CORS).
import * as THREE from 'three';
import * as E from './engine.js';
import { hermitePos } from './groundnet.js';
import { sureli } from './veriindir.js';
import { NoktaBulutu, ekranaIzdusum } from './noktabulutu.js';
import { cizgiYap, cizgiYaz } from './cizgi.js';
import * as S from '../lib/satellite.esm.js';
import * as EO from './earth.js';
import * as PS from './passes.js';
import { SUP_FILES } from './config.js';
import { epochMs, GP_KUTU, GP_URL, gpKayit, isStale, OmmTablo } from './gpdata.js';
import { fold } from './arama.js';
import { IsciSoru, tamAdres } from './iscisoru.js';
import { SatModels, modelFor, MOON_MODELS, MODELS, showDist } from './satmodels.js';
import { SatInstancer } from './satinstancer.js';
import { FAMILIES } from './satfamilies.js';
import { loadHist, dataVersion, decayOf } from './decayhist.js';
import { placeScreenLabel, ortulu, etiketYap, halkaIsareti } from './screenlabel.js';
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
// bulutun uydulara özgü kısmı (noktabulutu.js). Uzaktan kabuk gibi, yakından tek tek seçilebilir noktalar; yerden bakışta (obsView) yıldız gibi sabit boy, ufkun altı gizli,
// Dünya'nın gölgesindekiler soluk (gözle görülmez). nearHide: bundan yakın uydu 3B modelle çizilir, noktası gizlidir
const GLSL = { ek: 'uniform vec3 sunDir; uniform float obsView, nearHide;', kenar: '0.14', parlak: ['1.25', '1.6'],
  boy: 'obsView > 0.5 ? max(1.6, s * 0.75) * px : s * px * clamp(pow(18000.0 / max(d, 1.0), 0.65), 1.0, 7.0)',
  gorunur: 'd > nearHide && (obsView < 0.5 || dot(p + kay, kay) < 0.0)',
  isik: '(obsView > 0.5 && dot(p, sunDir) < 0.0 && length(p - dot(p, sunDir) * sunDir) < 6378.0) ? 0.22 : 1.0' };

// CelesTrak'tan doğrudan (kullanıcının tarayıcısından). CelesTrak kuralı: aynı veri 2 saatten sık indirilmez ->
// yanıt tarayıcının Cache Storage'ında 2 saat saklanır; ağ hatasında eski kopya kullanılır.
// bulut vekilinin kaynak etiketi (X-LS19-Kaynak; deploy/cloudflare/src/uclar.js): panelde gösterilir, çeviri sözlüğü de bilsin
export const PROXY_LABELS = ['CelesTrak kopyası'];
// en çok bu kadar beklenir: CelesTrak bağlantıyı açık bırakıp yanıt vermezse yükleme asılı kalmasın (~7 MB yavaş bağlantıda da sığar)
const DIRECT_TIMEOUT_MS = 90e3, STALE_DIRECT_S = 12 * 3600;
// CelesTrak kuralı: aynı veri ziyaretçi başına 2 saatte bir; hata (ör. 403) alınırsa 2 saat hiç denenmez (çok hata IP engeline yol açar)
const DIRECT_BACKOFF_KEY = 'ls19.celestrak.hata', DIRECT_BACKOFF_MS = 2 * 3600e3;
const directBlocked = () => { try { return Date.now() - +(localStorage.getItem(DIRECT_BACKOFF_KEY) || 0) < DIRECT_BACKOFF_MS; } catch (e) { return false; } };
// ağ hatası ve zaman aşımı da beklemeyi başlatır (CelesTrak'ı yoran tam da budur); yalnız tarayıcı çevrimdışıysa istek hiç gitmemiştir
const directFailed = () => { if (typeof navigator !== 'undefined' && navigator.onLine === false) return; try { localStorage.setItem(DIRECT_BACKOFF_KEY, String(Date.now())); } catch (e) { /* */ } };
const NO_GP = /No GP data/i;
// url'in metni: 2 saatten yeni kopya varsa ondan, yoksa CelesTrak'tan; istek başarısızsa eski kopya. oku(metin, yaş s) çözer ve doğrular: bozuk yanıt hata verir ve
// önbelleğe girmez → [oku'nun sonucu, kaynak metni]. "No GP data" bir sunucu hatası değildir (kayıt yok), beklemeyi başlatmaz
async function celestrak(url, ms, oku) {
  let cache = null, hit = null;
  try { cache = await caches.open(GP_KUTU); hit = await cache.match(url); } catch (e) { cache = null; }
  const tHit = hit ? +hit.headers.get('X-LS19-T') : 0, eski = async (kaynak) => [await oku(await hit.text(), (Date.now() - tHit) / 1000), kaynak];
  if (hit && Date.now() - tHit < 2 * 3600e3) return eski('CelesTrak (tarayıcı önbelleği)');
  try {
    if (directBlocked()) throw new Error('son denemede hata; 2 saat beklenir');
    let r, txt;
    try { r = await fetch(url, sureli(ms)); txt = await r.text(); } catch (e) { directFailed(); throw new Error('uydu verisi hizmetine ulaşılamıyor'); }
    if (!r.ok && !NO_GP.test(txt)) { directFailed(); throw new Error('HTTP ' + r.status); }
    const d = await oku(txt, 0);
    if (cache) try { await cache.put(url, new Response(txt, { headers: { 'Content-Type': 'application/json', 'X-LS19-T': String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
    return [d, 'CelesTrak (doğrudan)'];
  } catch (e) {
    if (hit && !e.final) return eski('CelesTrak (eski tarayıcı önbelleği)');
    throw e;
  }
}
// oku(metin, yaş): metni iş parçacığında çözer (SatLayer.oku)
const celestrakDirect = async (oku) => { const [d, kaynak] = await celestrak(GP_URL, DIRECT_TIMEOUT_MS, oku); return { ...d, kaynak }; };

// tek uydu (NORAD) — etkin listede olmayan, görevi bitmiş ama hâlâ yörüngedeki yükler için: vekil (api/gp?catnr=) ya da tarayıcıdan CelesTrak.
// Aynı kayıt 2 saatten sık indirilmez (Cache Storage). Atmosfere girmiş ya da izlenmeyen nesnede CelesTrak "No GP data found" der -> hata.
const KAYIT_YOK = 'güncel yörünge verisi yok', kayitYok = () => Object.assign(new Error(KAYIT_YOK), { final: true });
const oneRecord = (arr, n) => { const o = gpKayit(Array.isArray(arr) ? arr.find((x) => x && +x.NORAD_CAT_ID === n) : null); if (!o) throw kayitYok(); return o; };
export async function fetchGpCatnr(n) {
  n = +n;
  if (!(n > 0 && n < 1e6)) throw new Error('geçersiz NORAD numarası');
  try {
    const r = await fetch(`api/gp?catnr=${n}`, sureli());
    // kaydın olmadığını yalnız vekilin JSON yanıtı söyler; JSON olmayan 404 (günlük kota dolunca gelen sayfa, API'siz sunucu) hizmetin yokluğudur
    if (r.status === 404 && ((await r.json().catch(() => null)) || {}).hata === KAYIT_YOK) throw kayitYok();
    if (r.ok) return oneRecord(await r.json(), n);
  } catch (e) { if (e.final) throw e; /* vekil yok: doğrudan */ }
  return (await celestrak(`https://celestrak.org/NORAD/elements/gp.php?CATNR=${n}&FORMAT=json`, 30e3, (txt) => {
    let arr; try { arr = JSON.parse(txt); } catch (e) { throw NO_GP.test(txt) ? kayitYok() : new Error('beklenmeyen yanıt'); }
    return oneRecord(arr, n);
  }))[0];
}

const MOON_RETRY_MS = 10 * 60e3;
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
    this.ilk = null; this.yarim = false;                                    // ilk listenin sözü (basla); yarım: liste hâlâ iniyor, gelen kadarı gösteriliyor
  }

  // ---------------------------------------------------------------- Dünya uyduları
  // Liste iş parçacığında indirilir, çözülür ve birleştirilir (sats.js, satveri.js); buraya sütunlu tablo gelir (gpdata.js OmmTablo)
  oku(m) { return this.soru.sor({ cmd: 'oku', ...m }); }
  // Dünya yönelimi ve saat (UTC ms, benzetim t): iş parçacığı listeyi konumlarıyla birlikte yollayabilsin
  eoVer(eo, utcMs, t) { if (!this.eo) this.worker.postMessage({ cmd: 'eo', eo: this.eo = eo, an: { t, utcMs, jdTT: E.jdTdb(t) } }); }
  // İlk liste: önceki ziyarette saklandıysa hemen o (yaşıyla), yoksa sira sözü bitince (yavaş bağlantıda dokular; app.js boot) ağdan; geldikçe gösterilir
  basla(sira = null) {
    return this.ilk || (this.ilk = (async () => {
      let d = await this.oku({ ilk: true });
      if (!d.no) { await sira; d = await this.oku({ url: tamAdres('api/gp?group=active'), ilk: true }); }
      this.kaynakYaz(d); return d;
    })().catch((e) => { this.ilk = null; throw e; }));
  }
  birak(d) { if (d && d.no && d.no !== this.gpNo) this.worker.postMessage({ cmd: 'birak', no: d.no }); }
  // gösterilen listenin yaşı (ms): iniş anındaki yaş + o andan beri geçen süre; liste yoksa null
  yasMs() { return this.src ? 1000 * this.src.yas + Date.now() - this.src.t : null; }
  // inmeyen operatör dosyası varsa { inen, n }; hepsi indiyse ya da henüz denenmediyse null
  supEksik() { const F = Object.values(this.supStats || {}), inen = F.filter((x) => x != null).length; return F.length && inen < F.length ? { inen, n: F.length } : null; }
  // önceki ziyaretin listesi gösteriliyor ve daha yenisi olabilir (CelesTrak listeyi 2 saatte bir yeniler)
  get eski() { return !!(this.src && this.src.sakli) && isStale(this.yasMs() / 1000); }
  // sonuç vermeyen aramada yazılacak not: listenin yokluğu "bulunamadı" sayılmaz
  aramaNotu() { return this.n && !this.yarim ? 'Eşleşen uydu yok' : this.hata ? 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.' : 'Uydu verisi henüz yüklenmedi.'; }
  // liste tamamlanmadan null: yarım listede olmayan uydu "yok" sayılmasın, geçişler eksik listeyle hesaplanmasın
  get byId() { return this.yarim ? null : this.tablo; }                 // NORAD -> OMM kaydı (has, get)
  get omm() { return this.tablo && !this.yarim ? this.tablo.liste() : null; }          // bütün kayıtlar: yalnız gerçekten gerekince (17 bin nesne kurulur)
  get gp() { return this.gpTablo && !this.yarim ? this.gpTablo.liste() : null; }       // operatör verisi katılmamış standart GP
  async load(v) {
    if (!this.n) { this.info = { status: 'CelesTrak verisi alınıyor…' }; this.changed(); }
    if (!this.aile) this.aile = this.inst.loadAll();                // aile modelleri (12 küçük dosya) listeyle birlikte
    const errs = [], token = (this.loadId = (this.loadId || 0) + 1);
    let d = null, direct = false;
    // 1) sunucu vekili (yerel sunucu.py ya da bulut api/; bulut gerekirse özel depodaki kopyayı okur) · 2) tarayıcıdan doğrudan CelesTrak.
    // Saklı liste 2 saatten yeniyse daha yenisi yoktur: günceldir, yeniden indirilmez. Eskiyse yenisi gelene dek ekranda kalır
    try {
      if (token === 1 || !this.src) d = await this.basla();
      if (d && d.sakli) { if (isStale(d.yas)) d = null; else d.sakli = this.src.sakli = false; }
      if (!d) d = await this.oku({ url: tamAdres('api/gp?group=active' + (v != null ? '&v=' + v : '')) });
    } catch (e) { errs.push(tr('sunucu') + ': ' + hataMetni(e)); }
    const metin = (txt, yas) => this.oku({ txt, yas });
    // iş parçacığı kurulamadıysa sorulmaz: veri çözülemez, CelesTrak boşuna yorulur
    if (!d && !this.soru.yok) try { d = await celestrakDirect(metin); direct = true; } catch (e) { errs.push(tr('doğrudan') + ': ' + hataMetni(e)); }
    if (direct && this.src && isStale(d.yas) && d.yas > this.yasMs() / 1000 - 60) { this.birak(d); d = null; }            // kaynaklar düşük, gelen ekrandaki listenin saklı kopyası
    if (token !== this.loadId) { this.birak(d); return; }         // bu arada daha yeni bir yükleme başladı
    if (!d) { this.hata = true; console.warn('LS19 uydu verisi:', errs.join(' · ')); this.info = { status: 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.' }; this.changed(); return false; }     // false: updater.js sonraki denetimde yeniden dener
    this.hata = false;
    // operatör verisi: ilk açılışta liste beklemeden gösterilir, operatör kayıtları arkadan katılır; yenilemede ikisi birlikte, bir kez kurulur (en çok 20 sn beklenir)
    const sup = this.loadSup(v, token);
    if (this.gpNo !== d.no) {
      if (this.src) { await Promise.race([sup, new Promise((r) => setTimeout(r, 20e3))]); if (token !== this.loadId) { this.birak(d); return; } }
      this.setGp(d);
    }
    sup.then((ok) => { if (ok && token === this.loadId && this.supNo !== this.kurSup) this.apply(); });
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
  setGp(d) { this.kaynakYaz(d); this.apply(); }
  kaynakYaz(d) { this.src = { kaynak: d.kaynak, yas: d.yas, t: Date.now(), sakli: d.sakli }; this.gpNo = d.no; }
  // CelesTrak Supplemental GP: operatörlerin kendi yörünge çözümleri (ISS, Starlink, OneWeb, GPS…), GP'den daha doğru.
  // Operatör kaydı yalnız normal GP kaydından yeniyse kullanılır (gpdata.js mergeSupGP): bayat kopya taze GP'yi bozmasın
  async loadSup(v, token) {                                     // yeni operatör verisi okunduysa true
    let d; try { d = await this.soru.sor({ cmd: 'sup', urls: Object.fromEntries(SUP_FILES.map((f) => [f, tamAdres(`api/supgp?file=${f}` + (v != null ? '&v=' + v : ''))])) }); } catch (e) { return false; }
    if (token !== this.loadId) { this.birak(d); return false; }
    this.supStats = d.files; this.supNo = d.no; this.changed();
    return !!d.no;
  }
  // iş parçacığı seçili listeyi kurar; dönen numaralı yükleme 'loaded' ile biter. Seçim yeni listede kimliğiyle eşlenir
  apply() {
    const no = ++this.yukNo; this.kurSup = this.supNo;
    this.worker.postMessage({ cmd: 'kur', no, gp: this.gpNo, sup: this.supNo, ek: [...this.extra.values()] });
    return no;
  }
  // etkin listede olmayan uyduyu (NORAD) CelesTrak'tan alıp sahneye ekle; uydu iş parçacığı yeni listeyi kurunca biter (seçili uydu korunur)
  async addByNorad(n) {
    n = +n;
    if (this.byId && this.byId.has(n)) return this.byId.get(n);
    if (!this.gpNo) throw new Error('uydu verisi henüz yüklenmedi');
    const o = await fetchGpCatnr(n);
    this.extra.set(n, { ...o, _extra: true });
    const no = this.apply();
    await new Promise((bitti) => this.bekleyen.push({ no, bitti }));           // yoldaki önceki yükleme bu uyduyu içermez: onun yanıtı sayılmaz
    return o;
  }
  // NORAD -> satrec (önbellekli, ana iş parçacığında: takip, geçiş tahmini, yer izi)
  satrec(id) {
    id = +id; if (!this.tablo) return null;
    let r = this.recCache.get(id); if (r !== undefined) return r;
    const o = this.tablo.get(id); r = null;
    try { r = o ? S.json2satrec(o) : null; if (r && r.error) r = null; } catch (e) { r = null; }
    this.recCache.set(id, r); return r;
  }
  familySizeM(id) { const i = this.indexOf(id); return i >= 0 && this.famKeys ? this.inst.sizeOf(this.famKeys[i]) : 0; }
  modelOf(id) { const o = this.recordOf(id); return o ? modelFor(id, o.OBJECT_NAME, +o.MEAN_MOTION) : modelFor(id); }
  // çizilen boy (m): gerçek modeli varsa onunki, yoksa ailesininki
  boyM(id) { const m = this.modelOf(id); return m ? m.size : this.familySizeM(id); }
  // Dünya uydusunun ICRF konumu (km) ya da null: seçim, takip, kamera odağı ve modeller hep bunu kullanır (iş parçacığıyla aynı TEME -> ICRF)
  icrfOf(id, t) { const rec = this.satrec(id), pv = rec && PS.propagate(rec, E.utcMsFromT(t)); return pv ? E.mv(EO.temeToIcrf(E.jdTdb(t)), pv.p) : null; }
  // model yerleşimi için konum; Ay uyduları Horizons + Ay konumu
  modelPos(e, t) {
    if (!e.m) return this.icrfOf(e.id, t);
    const r = this.moonEnabled ? this.moonState(e.m, t) : null; return r && E.add(E.moonPos(t), r);
  }
  // sürüklenme (B*) için standart GP kaydı: operatör (SupGP) çözümleri yörünge konumu için daha iyi ama B* değerleri bozunma için güvenilir değil (ör. ISS ~10×)
  gpRecord(id) { return (this.gpTablo && this.gpTablo.get(id)) || this.recordOf(id); }
  recordOf(id) { return this.tablo ? this.tablo.get(+id) || null : null; }
  indexOf(id) { if (!this.ids) return -1; if (!this.idIndex || this.idIndex.n !== this.n) { this.idIndex = new Map(this.ids.map((x, i) => [+x, i])); this.idIndex.n = this.n; } const i = this.idIndex.get(+id); return i == null ? -1 : i; }
  onMsg(d) {
    if (this.soru.yanit(d)) return;
    if (d.type === 'loaded') {
      this.tablo = new OmmTablo(d.tablo); if (d.ayni) this.gpTablo = this.tablo; else if (d.ham) this.gpTablo = new OmmTablo(d.ham);
      this.recCache = new Map(); this.yarim = !!d.yarim;
      this.listeKur(d.n, d.groups); if (d.konum) this.konumAl({ id: this.reqId, ...d.konum }, d.konum.t); this.groups = d.groups; this.names = d.n ? d.names.split('\n') : []; this.ids = d.ids; this.epochMs = d.epochMs;
      this.counts = SAT_GROUPS.map((_, i) => d.groups.reduce((s, g) => s + (g === i), 0));
      this.info = { status: 'hazır' }; this.changed();
      this.idIndex = null;
      // gerçek 3B modeli olan uydular (yakınlaşınca çizilir)
      this.modelEntries = [];
      for (const [i, key] of d.models) this.modelEntries.push({ uid: 'e' + this.ids[i], id: +this.ids[i], key, name: this.names[i] });          // aile ve model anahtarları iş parçacığından (sats.js)
      // tüm uydular için model ailesi (gerçek modeli olanlar yakında SatModels'e bırakılır)
      this.famKeys = Array.from(d.fams, (f) => d.famAd[f]); this.realIdx = new Map(d.models.map(([i, key], k) => [i, { entry: this.modelEntries[k], show: showDist(key) }]));
      this.inst.setFamilies(this.famKeys);
      if (this.selId != null) this.select(this.indexOf(this.selId));        // listeden çıktıysa (−1) seçim kalkar
      if (d.yarim) return;                                                  // geçişler ve Çarpma riski tam listeyi bekler
      if (this.onData) this.onData();
      const hazir = this.bekleyen.filter((b) => b.no <= d.no); this.bekleyen = this.bekleyen.filter((b) => b.no > d.no);
      for (const b of hazir) b.bitti();
    } else if (d.type === 'pos') this.konumAl(d, d.t);
  }
  validAt(t) { return this.n > 0 && Math.abs(E.utcMsFromT(t) - this.epochMs) < VALID_DAYS * 86400000; }

  // ---------------------------------------------------------------- Ay uyduları (Horizons)
  async loadMoon(t0, t1) {
    const iso = (t) => new Date(E.utcMsFromT(t)).toISOString().slice(0, 16).replace('T', ' ');
    this.moonKey = `${Math.round(t0)}|${Math.round(t1)}`;
    const key = this.moonKey;
    for (const m of this.moonSats) { if (m.label) m.label.remove(); if (m.sprite) this.scene.remove(m.sprite); if (m.trail) this.scene.remove(m.trail); }
    this.moonSats = MOON_SATS.map((s) => ({ ...s, status: 'alınıyor…', rows: null }));
    this.moonModelEntries = [];
    this.changed();
    const al = async (m) => {
      m.fail = false;
      try {
        const q = new URLSearchParams({ cmd: m.cmd, start: iso(t0), stop: iso(t1), step: '10m' });
        const r = await fetch('api/horizons?' + q.toString(), sureli()), d = await r.json();
        if (key !== this.moonKey) return;
        if (!r.ok) { m.fail = true; m.status = 'veri alınamadı'; return; }
        if (d.hata || !d.satirlar || d.satirlar.length < 2) { m.status = 'bu tarihlerde veri yok'; return; }
        m.rows = d.satirlar.map((row) => ({ t: E.tFromJdTdb(row[0]), r: row.slice(1, 4), v: row.slice(4, 7) }));
        m.status = 'hazır';
        m.sprite = halkaIsareti(this.scene, { renk: 0xff9ee8, boy: 0.013, sira: 11, cizgi: 7 }); m.label = etiketYap(this.labelsEl, 'lbl lbl-msat', m.name);
        m.trail = cizgiYap(this.scene, 200, 0xff9ee8, { opak: 0.55 });
        if (MOON_MODELS[m.name]) { this.moonModelEntries.push({ uid: 'm' + m.name, m, key: MOON_MODELS[m.name], name: m.name, center: (tt) => E.moonPos(tt) }); }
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
  moonState(m, t) {                                  // Hermite ara değer (Ay merkezli)
    const R = m.rows; if (!R || t < R[0].t || t > R[R.length - 1].t) return null;
    let lo = 0, hi = R.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (R[mid].t <= t) lo = mid; else hi = mid; }
    return hermitePos(R[lo], R[hi])(t);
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
    return { name: this.names[this.sel], id: this.ids[this.sel], alt: s.alt, v: s.speed, periodMin: per, inc: +o.INCLINATION, ecc: +o.ECCENTRICITY };
  }

  // ---------------------------------------------------------------- fareyle tıklama: ekranda en yakın (Dünya'nın arkasında kalmayan) uydu
  pick(mx, my, camera, eye, canvas, t, radiusPx = 11) {
    const out = [], ekran = ekranaIzdusum(camera, canvas);
    const C = [-eye[0], -eye[1], -eye[2]], C2 = C[0] * C[0] + C[1] * C[1] + C[2] * C[2], R2 = (E.R_E + 30) ** 2;
    const hidden = (rx, ry, rz) => {                    // kameradan uyduya giden doğru Dünya'yı kesiyor mu
      const L = Math.hypot(rx, ry, rz), s0 = (C[0] * rx + C[1] * ry + C[2] * rz) / L, d2 = C2 - s0 * s0;
      return s0 > 0 && d2 < R2 && s0 - Math.sqrt(R2 - d2) < L;
    };
    this.yakindakiler({ mx, my, camera, eye, canvas, merkez: [0, 0, 0], t, yaricap: radiusPx }, (i, d2, x, y, z) => { if (!hidden(x, y, z)) out.push({ kind: 'sat', i, d2, dist: Math.hypot(x, y, z) }); });
    for (const m of this.moonSats) {
      if (!m.sprite || !m.cur || !m.geo) continue;
      const q = ekran(m.geo[0] - eye[0], m.geo[1] - eye[1], m.geo[2] - eye[2]); if (!q) continue;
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
      epochAgeDays: (E.utcMsFromT(t) - epochMs(o)) / 86400000, launchYear: (o.OBJECT_ID || '').slice(0, 4),
      decay: this.decayFor(this.gpRecord(this.ids[i]) || o), model: this.modelOf(o.NORAD_CAT_ID), family: FAMILIES[this.famKeys && this.famKeys[i]] || null,
      source: o._sup ? `CelesTrak SupGP (${o._sup.src || o._sup.file}${o._sup.rms != null ? `, RMS ${fmt(+o._sup.rms, 3)} km` : ''})` : o._extra ? 'CelesTrak GP (tek kayıt, etkin listede değil)' : 'CelesTrak GP' };
    // takip listesiyle aynı hesap: WGS-84 elipsoidine göre irtifa, enlem ve boylam; Dünya'nın gölgesi
    if (st) { out.alt = st.alt; out.speed = st.speed; out.lat = st.lat; out.lon = st.lon; out.sunlit = st.sunlit; }
    out.orbitType = out.perigee > 30000 ? (Math.abs(out.periodMin - 1436) < 30 ? 'yer eşzamanlı (GEO)' : 'yüksek') : ecc > 0.25 ? 'yüksek eliptik (HEO)' : a - E.R_E > 2000 ? 'orta (MEO)' : 'alçak (LEO)';
    return out;
  }
  moonSatDetails(m, t) {
    const r = this.moonState(m, t), r2 = this.moonState(m, t + 1); if (!r || !r2) return null;
    const v = Math.hypot(r2[0] - r[0], r2[1] - r[1], r2[2] - r[2]), rn = Math.hypot(...r), a = 1 / (2 / rn - v * v / E.MU_M);
    return { name: m.name, model: MOON_MODELS[m.name] ? MODELS[MOON_MODELS[m.name]] : null, alt: rn - E.R_M, speed: v, periodMin: a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / E.MU_M) / 60 : NaN };
  }

  // ---------------------------------------------------------------- her kare
  update(t, eye, camera, canvas, showSats, showMoon) {
    const vis = this.enabled && showSats && this.n > 0 && this.validAt(t);
    this.points.visible = vis;
    if (vis) {
      this.konumIste(t, (an) => ({ an: { t: an, utcMs: E.utcMsFromT(an), jdTT: E.jdTdb(an) } }));
      const U = this.mat.uniforms; this.points.visible = this.tHesap !== null;
      U.dt.value = t - this.tHesap; U.kay.value.set(-eye[0], -eye[1], -eye[2]); U.sunDir.value.set(...E.unit(E.sunPos(t))); U.obsView.value = this.obsView ? 1 : 0;
    }
    // seçili uydu
    const place = (d, p, dy = 12) => placeScreenLabel(d, p, eye, camera, canvas, dy);
    if (this.sel >= 0 && this.selRec && vis) {
      const p = this.icrfOf(this.selId, t);
      if (p) {
        const arkada = ortulu(p, eye);                                          // Dünya'nın ardında ya da (yerden bakışta) ufkun altında: ad yazılmaz
        if (arkada || (this.suppressLabel && this.suppressLabel(+this.ids[this.sel]))) this.selLabel.style.display = 'none'; else place(this.selLabel, p);
        if (this.selOrbitT === null || Math.abs(t - this.selOrbitT) > 60) {
          this.selOrbitT = t; const ms = E.utcMsFromT(t);
          this.selOrbitPts = []; for (const m of PS.turAnlari(this.selRec, ms)) { const q = this.icrfOf(this.selId, t + (m - ms) / 1000); if (q) this.selOrbitPts.push(q); }
        }
        cizgiYaz(this.selLine, this.obsView ? ufukUstu(this.selOrbitPts, eye) : this.selOrbitPts, undefined, eye); this.selLine.visible = true;
        this.selRing.position.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
        this.selRing.visible = !this.models.active('e' + this.ids[this.sel]) && !(this.obsView && arkada);
      } else this.seciliGizle();
    } else this.seciliGizle();
    // her uydunun ailesinin modeli (InstancedMesh): yakın ~1500 uydu model, ötesi nokta · yerden bakışta kapalı
    const instOn = vis && !this.obsView && this.tHesap !== null;
    const ga = this.geo.attributes;
    this.inst.update(ga.position ? ga.position.array : null, ga.vel ? ga.vel.array : null, t - this.tHesap, eye, camera, canvas.clientHeight, this.mask, this.groups, E.MU_E,
      instOn, this.realIdx, (uid) => this.models.active(uid), (i) => this.icrfOf(this.ids[i], t));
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
      // son ~2,5 saatlik iz (Ay'a göre, 45 s'de bir nokta; ucu uydunun kendisi): noktalar yalnız yeni nokta gerekince hesaplanır
      const son = Math.floor(t / 45);
      if (m.izSon !== son) { m.izSon = son; m.iz = []; for (let j = son - 198; j <= son; j++) { const q = this.moonState(m, j * 45); if (q) m.iz.push(q); } }
      cizgiYaz(m.trail, [...m.iz, rs], rm, eye);
    }
  }
}
