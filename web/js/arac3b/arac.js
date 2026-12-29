// Görev aracı: iniş aracı / Ay yörünge kademesi (varsa) / TLI kademesi yığını, alevleri, iticileri, motor ışığı, ayrılan kademeler ve parçacıklar.
// Kendi durumunu taşır; sahneden yalnız kareyi (World.kare: konum, yönelim, etkin kademe, gaz, 6-DOF) alır. Fizik ve kamera dışarıdadır.
import * as THREE from 'three';
import { israrla } from '../israr.js';
import { modelBirak } from '../temel3b/index.js';
import { alevAyarla, plumeTick } from '../etki3b/index.js';
import { MODEL_PLACE, MODEL_KINDS, modelleriIndir, aracModeli, yorungeKademesi, yuva } from './modeller.js';
import { inisAlevi, yorungeAlevi, kademeAlevleri, alevleriAt, gimbal, iticiler, iticileriYak } from './motorlar.js';
import { makeUpperStage } from './roket.js';
import { Enkaz } from './enkaz.js';
import { AracEfekt } from './efekt.js';

const KM = 0.001;                        // m -> km
const TABAN = 3.05;                      // yığının iniş aracından sonraki kademesinin başladığı yer (m, −z): ayak tabanı 2,9 + 0,15 aralık

export class Arac {
  // isit(nesneler): gelen modellerin programlarını çizimden önce derler; gunesI: Güneş aydınlığı (toz)
  constructor(scene, { isit = () => {}, gunesI = 1 } = {}) {
    this.scene = scene; this.isit = isit; this.gunesI = gunesI;
    this.roket = null;                   // kalkışta aracın yerine çizilen tam roket (kalkis3b)
    this.grup = null;                    // araç (THREE.Group, km): referans noktasında, gövde ekseninde
    this.kademe = 2;                     // tasarımdaki kademe sayısı (2: TLI kademesi + iniş aracı; 3: + Ay yörünge kademesi)
    // model yerleşimi (m): çan çıkışı z/yarıçap, iticiler halkası z/yarıçap, len: kademe boyu
    this.yer = Object.fromEntries(MODEL_KINDS.map((k) => [k, { ...MODEL_PLACE[k] }]));
    this.gaz = {};                       // alev gazı yumuşatma durumu (S: TLI kademesi, O: Ay yörünge kademesi, L: iniş aracı)
    this.gelen = {};                     // sahneye konmuş modeller (tür → true)
    this.enkaz = new Enkaz(scene);
    this.ertelendi = this.yolda = false;
  }

  // ---------------------------------------------------------------- modeller
  // ilk yükleme; ertele: modeller ilk görüntüden sonra iner (modelleriBaslat)
  async yukle(base, { ertele = false, tick } = {}) {
    this.base = base; this.ilk = ertele ? {} : await modelleriIndir(base, MODEL_KINDS, tick);
  }
  indir(kinds) { return modelleriIndir(this.base, kinds); }
  model(scene3, kind) {
    const { grup, yer } = aracModeli(scene3, kind), S = kind === 'stage' && this.kademeler;
    if (S) Object.assign(S.sivb.place, yer);                                               // sonradan gelen S-IVB: seçili kademe başkaysa onun yerleşimi değişmez
    if (!S || this.kademeAdi === 'sivb') Object.assign(this.yer[kind], yer);
    return grup;
  }
  // inmeyen modeller yer tutucuyla kurulur
  kur() {
    const M = this.ilk || {}; this.ilk = null;
    for (const k of Object.keys(M)) this.gelen[k] = true;
    this.ertelendi = MODEL_KINDS.some((k) => !this.gelen[k]);
    this.grup = new THREE.Group(); this.scene.add(this.grup);
    this.inis = this.model(M.lander, 'lander');
    const sivb = this.model(M.stage, 'stage');
    this.yorungeSablonu = this.model(M.orb, 'orb');                 // Ay yörünge kademesi (iki kademeli iniş aracı)
    // şablonlar: araçtaki ve ayrılan kopyalar bunlardan klonlanır. Yığın (üstten alta): iniş aracı / Ay yörünge kademesi / TLI kademesi; motorlar en altta
    this.kademeler = { sivb: { group: sivb, place: { ...this.yer.stage }, plume: 'hydrolox' } }; this.kademeAdi = 'sivb';
    this.yorunge = this.yorungeSablonu.clone(); this.yorunge.position.set(0, 0, -TABAN * KM);
    this.grup.add(this.inis, this.yorunge);
    const { lander, orb } = this.yer;
    this.alevL = inisAlevi(this.inis, lander); this.alevO = yorungeAlevi(this.yorunge, orb);
    // motor ışığı: yakındaki gövdeyi ve (inişte) zemini aydınlatır
    this.isik = new THREE.PointLight(0xffb070, 0, 0.1, 2); this.isik.position.set(0, 0, lander.exitZ - 1.0); this.inis.add(this.isik);
    this.iticiler = { lander: iticiler(lander.rcsZ, lander.rcsR), orb: iticiler(-TABAN + orb.rcsZ, orb.rcsR) };
    this.grup.add(this.iticiler.lander.grp, this.iticiler.orb.grp);
    this.tliKur();
    this.efekt = new AracEfekt(this.scene, this.gunesI);
  }
  // yığındaki TLI kademesi, alevleri ve iticileri: seçili şablondan (kademeAdi)
  tliKur() {
    const { group, place, plume } = this.kademeler[this.kademeAdi];
    this.yer.stage = { ...place };
    const { rcsZ, rcsR } = this.yer.stage;
    this.tli = group.clone(); this.tli.position.set(0, 0, -TABAN * KM);
    this.alevS = kademeAlevleri(this.tli, this.yer.stage, plume, place.engines);
    this.iticiler.tli = iticiler(-TABAN + rcsZ, rcsR);                                     // halka yığın düzenine göre guncelle'de kayar
    this.grup.add(this.tli, this.iticiler.tli.grp);
  }
  // tasarım: kademe sayısı ve roketin TLI kademesi (rockets.js model anahtarı): S-IVB resmî NASA modeli, diğerleri ölçüden çizim (roket.js)
  tasarim(kademe, ad) {
    this.kademe = kademe;
    if (!this.grup || ad === this.kademeAdi) return;
    const e = this.kademeler[ad] || makeUpperStage(ad); if (!e) return;
    this.kademeler[ad] = e; this.kademeAdi = ad;
    alevleriAt([...this.alevS, ...this.iticiler.tli.jets.map((j) => j.m)]);
    this.grup.remove(this.tli, this.iticiler.tli.grp);
    this.tliKur();
    this.enkaz.bosalt();
  }
  // eksik modelleri başlat (bir kez): yükleme örtüsü kalkınca ya da araç görünür olunca. İlk deneme beklenir, inmeyenler arkada yeniden denenir
  modelleriBaslat() {
    if (this.ertelendi) {
      this.ertelendi = false; this.yolda = true;
      this.beklenen = israrla(() => this.eksikleriGetir()).ilk.finally(() => { this.yolda = false; });
    }
    return this.beklenen;
  }
  // eksik modelleri indir ve yerlerine koy → hepsi geldi mi
  async eksikleriGetir() {
    const M = await this.indir(MODEL_KINDS.filter((k) => !this.gelen[k]));
    this.modelleriKoy(M);
    for (const k of Object.keys(M)) this.gelen[k] = true;
    return MODEL_KINDS.every((k) => this.gelen[k]);
  }
  // modeller yoldayken araç görünüyor mu: yükleme örtüsü modelleri bekler (app.js reveal); indirme hemen başlar
  bekliyor() {
    if (!(this.ertelendi || this.yolda) || !this.grup) return false;
    for (let o = this.grup; o; o = o.parent) if (!o.visible) return false;
    this.modelleriBaslat(); return true;
  }
  // gelen modeller yer tutucuların yerine geçer: şablon ve ondan klonlanmış yığındaki kopya. Alevler, iticiler ve motor ışığı grupta kalır (yerleşim
  // MODEL_PLACE ile aynı). İnmeyen tür: iniş aracı/S-IVB yer tutucusu kalır, Ay yörünge kademesi çizimle kurulur; model sonraki denemede gelirse çizimin de yerine geçer.
  modelleriKoy(M) {
    const sivb = this.kademeler.sivb.group;
    const yerler = { lander: [this.inis], stage: [sivb, this.kademeAdi === 'sivb' ? this.tli : null], orb: [this.yorungeSablonu, this.yorunge] };
    let degisti = false;
    for (const kind of MODEL_KINDS) {
      const old = yuva(yerler[kind][0]), cizim = !M[kind] && kind === 'orb' && old && old.userData.yerTutucu && yorungeKademesi();
      if (cizim) Object.assign(this.yer.orb, cizim.yer);
      const src = M[kind] ? this.model(M[kind], kind) : cizim && cizim.grup;
      if (!src) continue;
      let inner = yuva(src);
      if (!inner) { inner = new THREE.Group(); while (src.children.length) inner.add(src.children[0]); }       // çizimle kurulan kademe: parçalar doğrudan grupta
      inner.userData.modelSlot = true; degisti = true;
      if (old) modelBirak(old);
      yerler[kind].forEach((g, i) => { const s = yuva(g); if (!g || !s) return; g.remove(s); g.add(i ? inner.clone() : inner); });
      if (kind === 'orb') this.alevO.position.z = this.yer.orb.exitZ;                                    // çizilen kademenin çanı modelinkinden kısa: alev çıkışa taşınır
    }
    if (!degisti) return;
    this.enkaz.bosalt();
    this.isit([this.inis, sivb, this.yorungeSablonu]);               // yeni malzemelerin programları çizimden önce
  }

  // ---------------------------------------------------------------- her kare (f: World.kare; f.q: yönelim, f.k: etkin kademe, f.thr: gaz)
  // yığın: iniş aracı / Ay yörünge kademesi (ayrılana dek) / TLI kademesi (ayrılana dek); her kademenin kendi motoru yanar, ayrılan kademe enkaz olarak çizilir
  guncelle(f) {
    const { k, thr } = f, att = f.x.att, uc = this.kademe > 2;
    const etkin = { tli: k === 0, orb: uc && k === 1, lander: k === this.kademe - 1 };
    f.rel(f.vehPos, this.grup.position); this.grup.quaternion.copy(f.q);
    this.tli.visible = etkin.tli; this.yorunge.visible = uc && k <= 1;
    this.tli.position.z = -this.yiginUstu * KM;                                            // TLI kademesi Ay yörünge kademesinin altında
    this.iticiler.tli.grp.position.z = (-this.yiginUstu + this.yer.stage.rcsZ) * KM;
    // 6-DOF: gimbal (gövde x, y teğetleri) ve RCS görev oranı fizikten gelir
    plumeTick(f.dtFx);
    const gim = att && att.g && thr > 0 ? att.g : null;
    for (const [ad, on, alevler] of [['S', etkin.tli, this.alevS], ['O', etkin.orb, [this.alevO]], ['L', etkin.lander, [this.alevL]]]) {
      const v = this.gazYumusat(ad, on ? thr : 0, f.dtFx);
      for (const a of alevler) { alevAyarla(a, v); gimbal(a, on ? gim : null); }
    }
    this.iticiGoster(att ? ['lander', 'orb', 'tli'].find((a) => etkin[a]) : null, att && att.duty);
    this.isikAyarla(f, etkin);
    if (this.roket) this.yalnizRoket();
    this.enkaz.guncelle(f.extra.debris || [], { q: f.q, rel: f.rel, dt: f.dt, yorungeBoyu: uc ? this.yer.orb.len : 0,
      sablon: (kind) => (kind === 'orb' ? this.yorungeSablonu : this.kademeler[this.kademeAdi].group) });
  }
  // alev boyu/parlaklığı motorun gaz tepkisi gibi yumuşar (gaz basamakları alevi aniden büyütüp küçültmez; yalnız görüntü)
  gazYumusat(ad, hedef, dt) {
    const eski = this.gaz[ad] ?? 0, v = eski + (hedef - eski) * (1 - Math.exp(-dt / 0.3));
    return (this.gaz[ad] = hedef === 0 && v < 0.01 ? 0 : v);
  }
  // ad: yanan iticiler ('lander' | 'orb' | 'tli') ya da null (hepsi gizli)
  iticiGoster(ad, duty) {
    for (const [k, s] of Object.entries(this.iticiler)) s.grp.visible = k === ad;
    if (ad) iticileriYak(this.iticiler[ad], duty);
  }
  // etkin motorun çıkışının 1 m altında; ışık yakındaki gövdeyi ve (inişte) zemini turuncu aydınlatır (Ay'da gölge kenarları, bacaklar)
  isikAyarla(f, { tli }) {
    const L = this.isik, S = this.gaz;
    L.position.z = this.yigin(f.k).engine - 1.0;
    L.color.set(tli ? 0xa8c4ff : 0xffb070);
    L.intensity = f.dCam < 2 ? 3.0e-5 * (S.S || 0) * (tli ? 3 : 0) + 3.5e-5 * Math.max(S.L || 0, S.O || 0) : 0;
  }
  // parçacıklar: ışıktan (f.lit) sonra; ekran: { h, fov, pr } (efekt.js)
  efektGuncelle(f, ekran) {
    this.efekt.guncelle(f, ekran, { son: f.k === this.kademe - 1, exitZ: this.yer.lander.exitZ, zSep: (d) => (d.kind === 'orb' ? -TABAN : -this.yiginUstu) });
  }
  // kalkışta aracın yerine tam roket görünür (nesne; null: araç geri gelir, kademe ve iticileri sonraki kare açar)
  roketTak(nesne) {
    if (this.roket) this.grup.remove(this.roket);
    this.roket = nesne; this.inis.visible = !nesne;
    if (nesne) { this.grup.add(nesne); this.yalnizRoket(); }
  }
  yalnizRoket() {
    for (const c of this.grup.children) if (c !== this.roket) c.visible = false;
    this.isik.intensity = 0;
  }
  // yeni görev
  sifirla() {
    this.enkaz.gizle();
    if (!this.grup) return;
    this.efekt.sifirla(); this.iticiGoster(null);
  }
  gizle() { this.grup.visible = false; this.enkaz.gizle(); }

  // ---------------------------------------------------------------- yerleşim (gövde z'si, m)
  get yiginUstu() { return TABAN + (this.kademe > 2 ? this.yer.orb.len : 0); }            // TLI kademesinin üst yüzü (−z)
  // k. kademe etkinken: motor çıkışı ve yığının ortası
  yigin(k) {
    const P = this.yer, son = k === this.kademe - 1;
    let engine = -this.yiginUstu + P.stage.exitZ;
    if (son) engine = P.lander.exitZ; else if (this.kademe > 2 && k === 1) engine = -TABAN + P.orb.exitZ;
    return { engine, mid: (1.1 + (son ? -2.9 : engine)) / 2 };
  }
  // takılı TLI kademesinin ortası (km); kademe ayrıldıysa null
  tliOrtasi() { return this.tli.visible ? this.tli.position.z - (this.yer.stage.len ?? -this.yer.stage.exitZ) * KM * 0.5 : null; }
}
