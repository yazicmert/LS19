// Uydu listesinin yüklenmesi (satlayer.js'ten ayrıldı; SatLayer'a karıştırılır): vekilden ya da tarayıcıdan doğrudan GP, arkasından operatör verisi, tek uydu
// ekleme. Liste iş parçacığında indirilir, çözülür ve birleştirilir (sats.js, satveri.js); buraya sütunlu tablo gelir (gpdata.js OmmTablo).
import { SUP_FILES } from './config.js';
import { isStale, OmmTablo } from './gpdata.js';
import { tamAdres } from './iscisoru.js';
import { showDist } from './satmodels.js';
import { SAT_GROUPS } from './satgroups.js';
import { celestrakDirect, fetchGpCatnr } from './satgp.js';
import { t as tr, hataMetni } from './i18n.js';

const STALE_DIRECT_S = 12 * 3600, SUP_BEKLE_MS = 20e3;
const ALINAMADI = 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.';
const surumlu = (yol, v) => tamAdres(yol + (v != null ? '&v=' + v : ''));

export class SatLoad {
  oku(m) { return this.soru.sor({ cmd: 'oku', ...m }); }
  birak(d) { if (d && d.no) this.worker.postMessage({ cmd: 'birak', no: d.no }); }
  // gösterilen listenin yaşı (ms): iniş anındaki yaş + o andan beri geçen süre; liste yoksa null
  yasMs() { return this.src ? 1000 * this.src.yas + Date.now() - this.src.t : null; }
  // inmeyen operatör dosyası varsa { inen, n }; hepsi indiyse ya da henüz denenmediyse null
  supEksik() {
    const F = Object.values(this.supStats || {}), inen = F.filter((x) => x != null).length;
    return F.length && inen < F.length ? { inen, n: F.length } : null;
  }
  // sonuç vermeyen aramada yazılacak not: listenin yokluğu "bulunamadı" sayılmaz
  aramaNotu() {
    if (this.n) return 'Eşleşen uydu yok';
    return this.hata ? ALINAMADI : 'Uydu verisi henüz yüklenmedi.';
  }

  // Dönen: false ise updater.js sonraki denetimde yeniden dener; arada daha yeni bir yükleme başladıysa undefined
  async load(v) {
    if (!this.n) { this.info = { status: 'CelesTrak verisi alınıyor…' }; this.changed(); }
    if (!this.aile) this.aile = this.inst.loadAll();                // aile modelleri (12 küçük dosya) listeyle birlikte
    const token = this.loadId = (this.loadId || 0) + 1, { d, direct, hatalar } = await this.listeIndir(v);
    if (token !== this.loadId) { this.birak(d); return; }
    if (!d) {
      this.hata = true; console.warn('LS19 uydu verisi:', hatalar.join(' · '));
      this.info = { status: ALINAMADI }; this.changed();
      return false;
    }
    this.hata = false;
    // operatör verisi: ilk açılışta liste beklemeden gösterilir, operatör kayıtları arkadan katılır; yenilemede ikisi birlikte, bir kez kurulur (en çok 20 sn beklenir)
    const sup = this.loadSup(v, token);
    if (this.n) {
      await Promise.race([sup, new Promise((r) => setTimeout(r, SUP_BEKLE_MS))]);
      if (token !== this.loadId) { this.birak(d); return; }
    }
    this.setGp(d);
    sup.then((ok) => { if (ok && token === this.loadId && this.supNo !== this.kurSup) this.apply(); });
    const eski = isStale(d.yas, STALE_DIRECT_S);
    if (eski && !direct) this.arkadaTazele(token);
    return !direct || !eski;                                      // vekil düşükken eski tarayıcı kopyası gösteriliyorsa vekil yeniden denensin
  }
  // 1) sunucu vekili (yerel sunucu.py ya da bulut api/; bulut gerekirse özel depodaki kopyayı okur) · 2) tarayıcıdan doğrudan CelesTrak.
  // Dönen: { d: liste ya da null, direct: CelesTrak'tan mı, hatalar }
  async listeIndir(v) {
    const hatalar = [];
    try { return { d: await this.oku({ url: surumlu('api/gp?group=active&fmt=col', v) }), direct: false, hatalar }; } catch (e) { hatalar.push(tr('sunucu') + ': ' + hataMetni(e)); }
    if (this.soru.yok) return { d: null, direct: false, hatalar };          // iş parçacığı kurulamadıysa sorulmaz: veri çözülemez, CelesTrak boşuna yorulur
    try { return { d: await this.dogrudan(), direct: true, hatalar }; } catch (e) { hatalar.push(tr('doğrudan') + ': ' + hataMetni(e)); }
    return { d: null, direct: false, hatalar };
  }
  dogrudan() { return celestrakDirect((txt, yas) => this.oku({ txt, yas })); }
  // Tarayıcıdan doğrudan CelesTrak yalnız son çare: vekilin verisi 12 saatten eskiyse (kopyalama hattı aksıyor demektir) arka planda
  // bir kez denenir; daha tazesi gelirse onunla değiştirilir. Okul gibi tek IP arkasındaki ziyaretçiler CelesTrak'ı yormasın.
  arkadaTazele(token) {
    this.dogrudan().then((d) => {
      if (token === this.loadId && d.yas < this.src.yas) this.setGp(d); else this.birak(d);
    }).catch(() => { /* eski veri kalır; panel yaşını gösterir */ });
  }
  // GP listesini kur; operatör verisi varsa onunla birleştirilir (seçili uydu korunur)
  setGp(d) { this.src = { kaynak: d.kaynak, yas: d.yas, t: Date.now() }; this.gpNo = d.no; this.apply(); }
  // CelesTrak Supplemental GP: operatörlerin kendi yörünge çözümleri (ISS, Starlink, OneWeb, GPS…), GP'den daha doğru.
  // Operatör kaydı yalnız normal GP kaydından yeniyse kullanılır (gpdata.js mergeSupGP): bayat kopya taze GP'yi bozmasın
  // Dönen: yeni operatör verisi okunduysa true
  async loadSup(v, token) {
    const urls = Object.fromEntries(SUP_FILES.map((f) => [f, surumlu(`api/supgp?file=${f}`, v)]));
    let d;
    try { d = await this.soru.sor({ cmd: 'sup', urls }); } catch (e) { return false; }
    if (token !== this.loadId) { this.birak(d); return false; }
    this.supStats = d.files; this.supNo = d.no; this.changed();
    return !!d.no;
  }
  // iş parçacığı seçili listeyi kurar; dönen numaralı yükleme 'loaded' ile biter. Seçim yeni listede kimliğiyle eşlenir
  apply() {
    const no = ++this.yukNo, eo = this.eoGitti ? null : this.eo; this.eoGitti = true; this.kurSup = this.supNo;
    this.worker.postMessage({ cmd: 'kur', no, gp: this.gpNo, sup: this.supNo, ek: [...this.extra.values()], eo });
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

  // ---------------------------------------------------------------- iş parçacığı listeyi kurdu ('loaded')
  listeGeldi(d) {
    this.tablo = new OmmTablo(d.tablo);
    if (d.ayni) this.gpTablo = this.tablo; else if (d.ham) this.gpTablo = new OmmTablo(d.ham);
    this.recCache = new Map();
    this.listeKur(d.n, d.groups);
    this.groups = d.groups; this.names = d.n ? d.names.split('\n') : []; this.ids = d.ids; this.epochMs = d.epochMs;
    this.counts = SAT_GROUPS.map((_, i) => d.groups.reduce((s, g) => s + (g === i), 0));
    this.info = { status: 'hazır' }; this.changed();
    this.idIndex = null;
    this.modelleriKur(d);
    if (this.selId != null) this.select(this.indexOf(this.selId));        // listeden çıktıysa (−1) seçim kalkar
    if (this.onData) this.onData();
    const hazir = this.bekleyen.filter((b) => b.no <= d.no); this.bekleyen = this.bekleyen.filter((b) => b.no > d.no);
    for (const b of hazir) b.bitti();
  }
  // aile ve model anahtarları iş parçacığından (sats.js): gerçek 3B modeli olan uydular yakınlaşınca çizilir (SatModels), ötekiler ailesinin modeliyle
  modelleriKur(d) {
    this.modelEntries = d.models.map(([i, key]) => ({ uid: 'e' + this.ids[i], id: +this.ids[i], key, name: this.names[i] }));
    this.famKeys = Array.from(d.fams, (f) => d.famAd[f]);
    this.realIdx = new Map(d.models.map(([i, key], k) => [i, { entry: this.modelEntries[k], show: showDist(key) }]));
    this.inst.setFamilies(this.famKeys);
  }
}
