// Ay iniş yerinin arazisi: yer tutucu ağ, iniş yerine göre yükseklik verisi, ayrı iş parçacığında kurulan yama (araziyama.js), görüntüsü (arazigoruntu.js),
// her karedeki yerleşimi ve Ay küresinde açtığı delik.
import * as THREE from 'three';
import { loadTerrain, terrainBasis, HOLE_R } from './araziyama.js';
import { israrla } from '../israr.js';
import { SiteImage } from './arazigoruntu.js';
import { add, sub, norm, dot, mtv } from '../vec3.js';

const DELIK_YOK = 2.0;                   // holeCos: hiçbir yön delikte değil
// yamanın (60 km yarıçap) çizildiği en büyük kamera uzaklığı: ötesinde kürenin yüzey parçaları aynı görüntüyü en az onun kadar net gösterir
const UZAK_KM = 120;
const GECE_KM = 30;                      // bundan uzakta gece ya da tutulmada arazi yerine küre çizilir
const COKLU = 'site_dems.json';
const KABARTMA = [-10.1, 11.05];         // km: LOLA kabartmasının sınırları

export class InisArazisi {
  constructor(scene, RM) {
    this.scene = scene; this.RM = RM; this.base = '';                          // RM: Ay yarıçapı (km); base: site kökü
    this.site = null; this.ag = null;                                          // iniş yeri (moonsite.js siteOf) ve yamanın ağı
    this.hazir = false; this.sira = this.is = 0; this.delik = DELIK_YOK;
  }
  // üretimi Web Worker'da (~0,9 sn, ana iş parçacığını tutmaz). Gelene dek aynı öznitelik/malzeme kümesiyle yer tutucu ağ durur:
  // gölgelendirici derlemesi (precompile) hazır olur, Ay küresinde delik açılmaz; hazır olunca geometri ve ayrıntı dokusu yerine geçer
  // mu: Ay küresinin gölgelendirici değişkenleri, harita: Ay renk dokusu, katman: Kaguya parça katmanı
  kur({ site, mu, harita, katman, lowMem }) {
    this.site = site; this.mu = mu;
    const ph = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); ph.channel = 1; ph.needsUpdate = true;          // yer tutucu normal haritası (aynı uv kanalı: aynı program)
    const mat = new THREE.MeshStandardMaterial({ map: harita, vertexColors: true, roughness: 1.0, metalness: 0.0, color: new THREE.Color(0.8, 0.8, 0.8),
      normalMap: ph, normalScale: new THREE.Vector2(0.9, 0.9) });
    this.goruntu = new SiteImage(katman, mu, lowMem); this.goruntu.bagla(mat);
    const g0 = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 3]]) g0.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const t = this.ag = new THREE.Mesh(g0, mat);
    t.receiveShadow = true; t.visible = false; t.frustumCulled = false;
    this.konum = this.yerKonumu(site);
    this.scene.add(t);
    this.yamaKur();                                                                // hazır olunca yerlestir görünürlüğü ve deliği ayarlar
  }
  yerKonumu(site) { return terrainBasis(site.latDeg, site.lonDeg, this.RM, site.r - this.RM).sitePos; }
  // İniş yeri değişince (görev hazır): küredeki delik yönü ve yama birlikte taşınır. Apollo 11: ölçülmüş LOLA 16 ppd yaması
  // (site_dem.json); öteki yerler: küresel dokudan türetilmiş yama (site_dems.json, yalnız gerekince indirilir). Eski yükleme sıra numarasıyla atılır.
  yerSec(site) {
    if (!this.ag) return Promise.resolve();
    if (this.site.id !== site.id) {
      this.site = site; this.is = 0; this.goruntu.birak();
      this.mu.siteDir.value.set(site.me[0], site.me[1], site.me[2]);               // yüzey parçaları da aynı uniform nesnesini paylaşır
      this.hazir = false; this.ag.visible = false; this.delik = this.mu.holeCos.value = DELIK_YOK;
    }
    return this.hazir || this.is ? Promise.resolve() : this.yamaKur();             // aynı yer: hazırsa ya da kuruluyorsa iş yok; önceki deneme başarısızsa yeniden
  }
  // iniş yerinin yükseklik verisi; dosya inmezse null (sonraki çağrı yeniden indirir)
  async veri({ id, dem }) {
    const al = async (f) => { const r = await fetch(`${this.base}data/${f}`); if (!r.ok) throw new Error(f); return r.json(); };
    const tek = dem !== COKLU;                                                     // Apollo 11'in kendi dosyası; öteki yerler tek dosyada
    try {
      if (tek) return this.olculen || (this.olculen = await al(dem));
      this.coklu ||= al(dem);
      return (await this.coklu).sites[id] || null;
    } catch (e) { if (!tek) this.coklu = null; return null; }
  }
  // geçerli iniş yerinin arazisini kur; veri inmezse ya da kurulum düşerse artan aralıkla yeniden dener. Eski iş sıra numarasıyla geçersizleşir.
  // is: o an süren denemenin numarası (bekleme sırasında 0: yerSec beklemeden yeniden başlatabilir)
  yamaKur() {
    const { site, RM } = this, sira = ++this.sira, eskidi = () => sira !== this.sira;
    return israrla(async () => {
      if (eskidi()) return true;
      this.is = sira;
      try {
        const dem = await this.veri(site); if (eskidi()) return true;
        if (!dem) return false;
        const yama = await loadTerrain(dem, site.latDeg, site.lonDeg, RM, site.r - RM);
        if (eskidi()) { yama.geometry.dispose(); yama.detail.dispose(); return true; }        // bu arada başka iniş yeri seçildi
        this.yamaTak(yama, site);
        return true;
      } finally { if (this.is === sira) this.is = 0; }
    }).ilk;
  }
  // hazır yama yer tutucunun (ya da önceki yerin) yerine geçer; küredeki delik açılabilir
  yamaTak({ geometry, detail }, site) {
    const t = this.ag, old = t.geometry, oldMap = t.material.normalMap;
    t.geometry = geometry; t.material.normalMap = detail; t.frustumCulled = true;
    old.dispose(); if (oldMap) oldMap.dispose();
    this.konum = this.yerKonumu(site);
    this.delik = Math.cos(HOLE_R / this.RM); this.hazir = true;
  }
  // Her kare: yalnız yakınken çizilir; uzakta hem yama hem Ay küresindeki delik kapatılır (yarım milyon üçgen ve delik gölgelendirme işi kalmaz)
  // Ufuk ötesi: yama, kameradan bakışta Ay'ın ufkunun tamamen ötesindeyse görünemez (LLO'da yörüngenin çoğu): çizilmez. Görülebilen bir noktaya
  // giden doğru parçası (R_ay − 10,1) küresine giremez → Ay merkezinden açı ≤ acos(rMin/d) + acos(rMin/rMax); yamanın köşeleri (~85 km) için
  // 0,06 rad pay (köşeler 0,049 rad; gezegen3b/bodyband.js ile aynı sınır).
  // Arazi sahnenin ışığıyla (aracın tutulması ve ortam ışığı) boyanır, küre kendi gölgelendiricisiyle: uzaktan bakışta iniş yeri geceyse ya da araç
  // gölgedeyse arazi kara (ya da parlayan) bir daire olurdu; o durumda küre çizilir.
  // rm: Ay'ın yeri, Mme: ICRF → Ay'a bağlı eksenler, eye: kamera, sun: Güneş (km, ICRF); rel: kameraya göre konum; q: Ay küresinin yönelimi; aydinlik: aracın gördüğü Güneş kesri
  yerlestir({ rm, Mme, eye, sun, rel, q, aydinlik = 1 }) {
    if (!this.hazir) return;
    const sp = add(rm, mtv(Mme, this.konum)), ce = sub(eye, rm), sv = sub(sp, rm), dm = norm(ce), enAlcak = this.RM + KABARTMA[0], enYuksek = this.RM + KABARTMA[1];
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(ce, sv) / (dm * norm(sv)))));
    const ufukOtesi = dm > enAlcak && ang > Math.acos(Math.min(1, enAlcak / dm)) + Math.acos(enAlcak / enYuksek) + 0.06;
    const uz = norm(sub(sp, eye)), karanlik = uz > GECE_KM && (aydinlik < 1 || dot(sub(sun, sp), sv) < 0);
    const yakin = uz < UZAK_KM && !ufukOtesi && !karanlik;
    rel(sp, this.ag.position); this.ag.quaternion.copy(q);
    if (this.ag.visible !== yakin) { this.ag.visible = yakin; this.mu.holeCos.value = yakin ? this.delik : DELIK_YOK; }
    if (yakin) { this.goruntu.update(this.site); this.goruntu.uniforms.siteYukari.value.set(...sv).normalize(); }
  }
}
