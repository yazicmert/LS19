// Sahnenin yükleme hattı (scene.js'ten ayrıldı; World'e karıştırılır): dokular, ince küre ağları, büyük indirmelerin ağ sırası, tam çözünürlüğe
// yükseltme ve ertelenen Ay/bulut dokuları. Araç modelleri vehiclemodels.js'te, iniş arazisi siteterrain.js'te.
import * as E from './engine.js';
import { israrla } from './israr.js';
import { DEFAULT_SITE } from './moonsite.js';
import { loadTextures, lowMemory } from './texload.js';
import { TEX, UPGRADE, laterKeys, moonFirst, vehicleFirst } from './texplan.js';
import { EARTH_SEG, BODY_PATCH } from './bodylod.js';
import { MODEL_KINDS, MODEL_PLACE } from './vehiclemodels.js';

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const veriTasarrufu = () => typeof navigator !== 'undefined' && navigator.connection && navigator.connection.saveData;

export class SceneLoad {
  // Yükleme hattı: dokular (texload.js: ana iş parçacığı dışında çözme, GPU'ya kareler arasında yükleme), arazi verisi ve modeller birlikte iner;
  // sahne kurulunca gölgelendiriciler önceden derlenir (ilk çizim derleme için donmasın). Dokular her cihazda önce önceden küçültülmüş (_lo)
  // dosyalardan gelir (masaüstünde ~29 MB yerine ~9 MB); masaüstü tam çözünürlüğü sonra alır (upgradeTextures).
  // İnmeyen her doku ve model yer tutucuyla kurulur ve artan aralıkla yeniden istenir (israr.js): tek bir ağ hatası oturum boyunca eksik görüntü bırakmaz.
  async load(base, onProgress = () => {}) {
    this.base = base;
    const search = typeof location !== 'undefined' ? location.search : '';
    // Ay ve bulut dokuları ilk görüntüyü beklemez (texplan.js laterKeys): sahne yer tutucularla kurulur, dokular sonra iner (startMoonLo, startClouds)
    const deferMoon = !moonFirst(search), deferModels = !vehicleFirst(search);
    const later = laterKeys(search), first = TEX.filter((s) => !later.includes(s.key));
    const lowmem = this.lowMem = lowMemory();
    const total = first.length * 2 + (deferModels ? 2 : 5); let done = 0;       // doku başına 2 adım (çözüldü, GPU'da) + arazi verisi + 3 model + derleme
    const tick = (n) => { done++; onProgress(Math.min(1, done / total), n); };
    const aglar = this.inceAglar();                                        // dokular inerken iş parçacığında
    const [T, dem, models] = await Promise.all([loadTextures(this.renderer, base, { specs: first, lowmem: true, conc: lowmem ? 2 : 3, tick }),
      this.siteDem(DEFAULT_SITE).then((d) => { tick('dem'); return d; }),
      deferModels ? {} : this.fetchModels(MODEL_KINDS, tick)]);            // NASA resmî Apollo modelleri: LM, S-IVB, hizmet modülü (tools/apollo_modelleri.mjs)
    this.noteLoaded(T, models);
    this.aglar = await aglar;
    this.build({ ...T, dem, ...models });
    if (later.includes('clouds')) this.startClouds();                     // ilk görüntünün dokuları indi: bant genişliği boş
    await this.precompile(); tick('gölgelendiriciler');
    this.ready = true;
    this.modelsDeferred = MODEL_KINDS.some((k) => !this.modelVar[k]);     // eksik araç modelleri yükleme örtüsü kalkınca iner (startModels); araç görünürse hemen (modelWait)
    this.moonDeferred = deferMoon;                                        // Ay dokuları yükleme örtüsü kalkınca iner (startMoonLo; app.js reveal); Ay yakınsa hemen (moonTexWait)
    this.texIsrar(first.map((s) => s.key), 1);                            // ilk yüklemede inmeyenler
    // masaüstü: Dünya ve yıldızların tam çözünürlüğü ilk görüntüden kısa süre sonra; Ay'ınki kamera yaklaşınca (placeFrame). Veri tasarrufunda yükseltme yok.
    const saveData = veriTasarrufu();
    if (!lowmem && !saveData) { this.texUp = {}; setTimeout(() => this.netTurn().then(() => this.upgradeTextures('earth')), 1500); }
  }
  // inen dokuların katı (texKat) ve modeller (modelVar); inmeyen modelin yerleşim sayıları MODEL_PLACE'ten
  noteLoaded(T, models) {
    this.texKat = {};
    for (const [k, t] of Object.entries(T)) if (t) this.texKat[k] = 1;
    this.modelVar = {};
    for (const k of MODEL_KINDS) {
      if (models[k]) this.modelVar[k] = true;
      else Object.assign(this.place[k], MODEL_PLACE[k]);
    }
  }
  // Dünya ve Ay'ın ince ağları (kurework.js) → { dunya, ay }; iş parçacığı yoksa, hata verirse ya da 4 sn'de yetişmezse null: build ağları kendisi kurar
  async inceAglar(ms = 4000) {
    let w = null, z = 0;
    try {
      w = new Worker(new URL('./kurework.js', import.meta.url), { type: 'module', name: 'ls19:kure' });
      return await new Promise((ok, no) => {
        z = setTimeout(() => ok(null), ms);
        w.onmessage = (e) => ok(e.data);
        w.onerror = w.onmessageerror = () => no(new Error('kurework'));
        w.postMessage({ Re: E.R_E, Rm: E.R_M, seg: EARTH_SEG[0], patch: BODY_PATCH });
      });
    } catch (e) { return null; } finally { clearTimeout(z); if (w) w.terminate(); }
  }
  // Büyük dokuların ve modellerin ağ sırası: yükleme örtüsü kalkınca (revealed; app.js), canlı katmanın asıl verisi (netFirst: uydu listesi, app.js initSky)
  // indikten sonra. Birlikte inince yavaş ağda uydular en sona kalıyordu. İki bekleyişin de üst sınırı var; Ay görevinde netFirst yoktur, beklenmez
  async netTurn(revealMs = 30000, firstMs = 15000) {
    const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), bekle(ms)]);
    if (!this.isRevealed) await wait(this.revealP || (this.revealP = new Promise((r) => { this.revealDone = r; })), revealMs);
    await wait(this.netFirst, firstMs);
  }
  revealed() { this.isRevealed = true; if (this.revealDone) this.revealDone(); }
  // bulut dokusu (küçük): kurulumdan sonra iner, gelince ~1 sn'de belirir (cloudFade). Tam çözünürlüğü upgradeTextures seçer
  startClouds() {
    this.earthU.cloudOn.value = 0;
    this.texIsrar(['clouds'], 1);
  }
  // geçici hareket: yüzey parçaları yükleniyor ya da geçiyor, kamera geçişi, bulutlar beliriyor (app.js çizim hızı)
  get akiyor() {
    const u = this.earthU && this.earthU.cloudOn, belirir = u && u.value < 1 && this.texKat && this.texKat.clouds;
    return !!(this.tilesBusy || this.camBlend || belirir);
  }
  cloudFade(dt) {
    const u = this.earthU && this.earthU.cloudOn;
    if (u && u.value < 1 && this.texKat.clouds) u.value = Math.min(1, u.value + dt);
  }

  // Dokunun sahnedeki katı (texKat): yok 0, küçük 1, tam 2. Yalnız uygulanan doku sayılır; bir dokuya daha düşük kat sonradan yazılmaz
  eksikDoku(keys, kat) { return TEX.filter((s) => keys.includes(s.key) && (this.texKat[s.key] || 0) < kat); }
  // eksik dokuları indir ve uygula → hepsi istenen kata ulaştı mı. Tam çözünürlük kullanıcı gezinirken iner: düşük öncelik, tek tek, GPU yüklemesi tarayıcı boştayken
  async texGetir(keys, kat) {
    const specs = this.eksikDoku(keys, kat); if (!specs.length) return true;
    const o = kat === 2 ? { lowmem: false, conc: 1, priority: 'low', idle: true } : { lowmem: true, conc: 2, priority: 'low' };
    // tam çözünürlükte her doku ekran kartına geçince ayrı karede devreye girer: aktarım ilk çizimde biter, üçü aynı karede girince o kare üçünü birden
    // bekliyordu (yazılım çiziminde 2 sn donma; docs/performans.md §22)
    if (kat === 2) o.hazir = (k, t) => this.applyUpgrade({ [k]: t }, kat);
    const T = await loadTextures(this.renderer, this.base, { specs, ...o }).catch(() => ({}));
    if (kat !== 2) this.applyUpgrade(T, kat);
    return !this.eksikDoku(keys, kat).length;
  }
  texIsrar(keys, kat) { return israrla(() => this.texGetir(keys, kat)); }
  // önceden küçültülmüş dokuları tam çözünürlüklüleriyle değiştir; ilk deneme beklenir, inmeyenler arkada yeniden denenir.
  // Yüzey parçaları aynı uniform nesnelerini paylaşır ({ ...eu }): değer burada değişince onlarda da değişir.
  async upgradeTextures(group) {
    if (!this.texUp || this.texUp[group]) return;
    this.texUp[group] = 'iniyor';
    const isler = [this.texIsrar(UPGRADE[group].filter((k) => k !== 'clouds'), 2)];
    await isler[0].ilk;
    // statik bulut dokusu (8192×4096, ~6,5 MB) en sona: görev gününün gerçek bulutları (setRealClouds) gelirse bulut onlardan okunur, statik doku yalnız
    // buzul ve kapsam boşluğunda kullanılır (bodyshaders.js cloudAt) ve orada önceden küçültülmüş 4096×2048'lik doku yeter: tam doku hiç indirilmez.
    // Gerçek bulutlar gelmezse (bulut=0, ağ hatası, istenmedi) eskisi gibi indirilir.
    if (UPGRADE[group].includes('clouds')) {
      await this.realCloudsSettled();
      isler.push(israrla(async () => {
        this.texUp.cloudsSkipped = this.earthU.useReal.value > 0.5;
        return this.texUp.cloudsSkipped || this.texGetir(['clouds'], 2);
      }));
    }
    const bitti = async (p) => (await Promise.all(isler.map((x) => x[p]))).every(Boolean);
    this.texUp[group] = (await bitti('ilk')) ? 'tamam' : 'eksik';
    if (this.texUp[group] === 'eksik') bitti('son').then((t) => { if (t) this.texUp[group] = 'tamam'; });
  }
  // gelen dokuları sahneye koy (kat: 1 küçük, 2 tam); kullanılmayan her doku atılır (GPU belleği)
  applyUpgrade(T, kat = 1) {
    const eu = this.earthU, mu = this.moonU, varKat = this.texKat, yildiz = this.stars && this.stars.material;
    const slot = { day: [eu, 'dayMap'], night: [eu, 'nightMap'], clouds: [eu, 'cloudMap'], spec: [eu, 'specMap'], enorm: [eu, 'normalMap'], mcol: [mu, 'colorMap'], mnorm: [mu, 'normalMap'], mh: [mu, 'heightMap'] };
    // eski dokuyu kullanan her malzemede (iniş arazisi Ay renk dokusunu map olarak kullanır) ve uniform'da yenisiyle değiştir: atılan doku bir daha
    // çizilirse kapatılmış bitmap'ten yeniden yüklenmeye çalışılır (WebGL hatası, siyah yüzey)
    const swapMat = (m, old, t) => {
      for (const k of Object.keys(m)) if (m[k] === old) { m[k] = t; m.needsUpdate = true; }
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u && u.value === old) u.value = t;
    };
    const swap = (old, t) => this.scene.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) swapMat(m, old, t); });
    for (const [k, t] of Object.entries(T)) {
      if (!t) continue;                                                            // inmediyse eldeki kalır
      if ((varKat[k] || 0) >= kat) { t.dispose(); continue; }                      // bu arada aynı ya da daha yüksek kat uygulandı
      const old = k === 'stars' ? yildiz.map : slot[k][0][slot[k][1]].value;
      if (old) swap(old, t);
      else { yildiz.map = t; yildiz.needsUpdate = true; }                          // yıldız dokusu ilk yüklemede inmediyse malzemede map yoktur
      varKat[k] = kat;
      if (k === 'mh') { mu.hSize.value.set(...t.userData.size); mu.useHeight.value = 1; }      // ertelenmiş yüklemede kabartma ilk kez burada açılır
      if (old && !old.isDataTexture) old.dispose();
    }
  }
  // gerçek bulut isteğinin sonucunu bekle; istek yoksa en çok waitMs bekler (gökyüzüyle açılışta tasarım olmayabilir). Sonuçtan sonra useReal okunur
  async realCloudsSettled(waitMs = 20000) {
    const t0 = performance.now();
    while (!this.realP && performance.now() - t0 < waitMs) await bekle(500);
    if (this.realP) await this.realP.catch(() => false);
    while (this.realBusy) await this.realBusy.catch(() => null).then(() => bekle(0));     // aynı gün ikinci istek hemen döner: sürmekte olan indirme beklenir
  }

  // ertelenen Ay dokularını başlat (bir kez): yükleme örtüsü kalkınca ya da kamera Ay'a yaklaşınca. İlk görüntüye gereken verilerle (efemeris, görev
  // durumu) bant genişliği paylaşılmasın diye örtü kalkmadan başlamaz
  // (küçük dosyalar, düşük öncelikle). O sırada tam çözünürlük uygulandıysa küçükler atılır (applyUpgrade); inmediyse küçükler kalır
  startMoonLo() {
    if (!this.moonDeferred) return;
    this.moonDeferred = false; this.moonPending = true;
    this.texIsrar(UPGRADE.moon, 1).ilk.finally(() => { this.moonPending = false; });
  }
  // Ay dokuları henüz yokken kamera Ay'a yakın mı (~40 Ay yarıçapı, tam çözünürlük eşiği): yükleme örtüsü dokuları bekler (app.js reveal); indirme hemen başlar
  moonTexWait() {
    if (!(this.moonDeferred || this.moonPending) || !this.moon || !(this.moon.position.length() < 40 * E.R_M)) return false;
    this.startMoonLo(); return true;
  }
}
