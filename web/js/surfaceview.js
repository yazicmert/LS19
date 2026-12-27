// Yüzey ayrıntısı (scene.js'ten ayrıldı; World'e karıştırılır): yakınlaştıkça gelen NASA parçaları (Dünya: GIBS Blue Marble, Landsat WELD, HLS;
// Ay: Trek LRO WAC, Kaguya TC), kaplama kaynağı düğmesi ve durum iletisi, iniş arazisi yamasının yerleşimi.
import * as THREE from 'three';
import * as E from './engine.js';
import { TileLayer } from './tiles.js';
import { VS_BODY, FS_EARTH, FS_MOON } from './bodyshaders.js';
import { add, sub, norm, dot, mtv } from './vec3.js';
import { t } from './i18n.js';
import { fmt, dateFormat } from './format.js';
import { groundCovers } from './launchcam.js';
import { WGS84_F } from './geo.js';
import { bakisMetni } from './gozlemci.js';
import { $ } from './uiutil.js';

// Dünya haritalarının enlemi jeodeziktir: küredeki yön yer merkezli enlemdedir (tiles.js merkezEnlem, bodyshaders.js VS_BODY)
export const EARTH_E2 = WGS84_F * (2 - WGS84_F);
// kaynak düğmesinin metni: yalnız gerçekten çizilen katman, çözünürlüğü (çizilen en ince seviye) ve varsa tarihi; seçilen ayrıntı daha çizilmiyorsa nedeni.
// kat: 'weld' | 'hls' | 'bm' | 'temel', m: çözünürlük (m), gunler: HLS parçalarının günleri, secili: seçilen kaplama, want / pending: seçilen katmanın durumu
const gunYaz = (g) => dateFormat({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(g + 'T00:00:00Z'));
const araYaz = (a, b) => (a === b ? gunYaz(a) : `${gunYaz(a)} – ${gunYaz(b)}`);
const ikiHane = (x) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(x)) - 1); return Math.round(x / k) * k; };       // iki anlamlı hane
export function yuzeyMetni({ kat, m, gunler = [], secili = 'bm', want = 0, pending = 0 }) {
  const res = m >= 1000 ? `${fmt(m / 1000)} km` : `${fmt(ikiHane(m))} m`, g = [...gunler].sort();
  const p = [kat === 'weld' ? t('Dünya yüzeyi: Landsat ≈{0} (bulutsuz, 2000 yılı dolayı)', res) : kat === 'hls' ? t('Dünya yüzeyi: Sentinel-2 (HLS S30) ≈{0}', res)
    : kat === 'bm' ? t('Dünya yüzeyi: Blue Marble ≈{0}', res) : t('Dünya yüzeyi: temel harita ≈{0}', res)];
  if (kat === 'hls' && g.length) p.push(t('görüntü günü {0}', araYaz(g[0], g[g.length - 1])), t('değiştirilmiş Copernicus Sentinel verisi {0} içerir', [...new Set(g.map((x) => x.slice(0, 4)))].join(', ')));
  if (kat !== 'temel') p.push('NASA GIBS');
  if (secili !== kat && secili !== 'bm') { const ad = secili === 'hls' ? 'Sentinel-2' : 'Landsat'; if (!want) p.push(t('yaklaşınca {0}', ad)); else if (!pending) p.push(t('burada {0} yok', ad)); }
  return p.join(' · ');
}
// bulut ve mevsim: çizilen günler; gerçek mozaik yoksa bulutlar temsilîdir. bulut: gün ya da null, mevsim: [ilk dönem, son dönem] ya da null (dönemler 8 günlük)
export function havaMetni(bulut, mevsim) {
  const p = [bulut ? t('Bulutlar {0}', gunYaz(bulut)) : t('Bulutlar temsilî')];
  if (mevsim) p.push(t('kar ve bitki örtüsü {0}', araYaz(mevsim[0], new Date(Date.parse(mevsim[1]) + 7 * 864e5).toISOString().slice(0, 10))));
  if (bulut || mevsim) p.push('VIIRS, NASA GIBS');
  return p.join(' · ');
}
export const kameraMetni = (h) => t('Kamera yüksekliği {0} km', h < 10 ? fmt(h, 1) : fmt(ikiHane(h)));
const TERRAIN_GECE_KM = 300;             // bundan uzakta gece ya da tutulmada arazi yerine küre çizilir
const TERRAIN_FAR_KM = 25000;            // iniş arazisi yamasının (60 km yarıçap) çizildiği en büyük kamera uzaklığı

export class SurfaceView {
  // eu, mu: Dünya ve Ay küresinin gölgelendirici değişkenleri (parçalar aynı gölgelendiriciyi ve ışığı paylaşır)
  buildTiles(eu, mu) {
    // yakınlaştıkça yüksek çözünürlüklü parçalar (NASA GIBS Blue Marble kabartmalı + deniz tabanı · NASA Trek LRO WAC)
    const baseTexel = (R) => 2 * Math.PI * R / 8192, nTex = (n) => (this.lowMem ? Math.round(n / 2) : n);      // telefonda ekran küçük: yarısı yeter (512'lik parça ~1,4 MB)
    const dunya = { parent: this.earth, R: E.R_E, scheme: 'gibs', tileSize: 512, e2: EARTH_E2, shells: true };
    this.earthTiles = new TileLayer({ ...dunya, minZ: 3, maxZ: 7, baseTexelKm: baseTexel(E.R_E), maxTextures: nTex(130), concurrency: 16,
      url: (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_ShadedRelief_Bathymetry/default/500m/${z}/${y}/${x}.jpeg`,
      material: (tex) => new THREE.ShaderMaterial({ uniforms: { ...eu, tileMap: { value: tex }, useTile: { value: 1 } }, vertexShader: VS_BODY, fragmentShader: FS_EARTH }) });
    // Dünya kaplamaları (Blue Marble'ın ≈490 m'sinden daha ince): Landsat WELD (30 m, bulutsuz, ~2000) ya da HLS (30 m, güncel, bulutlu); düğmeyle seçilir
    const gibs = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';
    this.earthWeld = new TileLayer({ ...dunya, rootZ: 4, minZ: 8, maxZ: 11, baseTexelKm: 2.25 * Math.PI / 180 * E.R_E / 512, maxTextures: nTex(110), concurrency: 16, minBytes: 8000, overlay: true, blend: true,
      url: (z, x, y) => `${gibs}Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/31.25m/${z}/${y}/${x}.jpeg`,
      material: (tex) => new THREE.ShaderMaterial({ uniforms: { ...eu, tileMap: { value: tex }, useTile: { value: 1 }, tileKind: { value: 1 } }, vertexShader: VS_BODY, fragmentShader: FS_EARTH }) });
    const hlsDates = () => Array.from({ length: 9 }, (_, k) => new Date(Date.now() - (k + 1) * 864e5).toISOString().slice(0, 10));
    this.earthHls = new TileLayer({ ...dunya, rootZ: 4, minZ: 8, maxZ: 11, baseTexelKm: 2.25 * Math.PI / 180 * E.R_E / 512, maxTextures: nTex(70), concurrency: 12, minBytes: 3000, noBoost: true, overlay: true,
      urls: (z, x, y) => hlsDates().map((d) => `${gibs}HLS_S30_Nadir_BRDF_Adjusted_Reflectance/default/${d}/31.25m/${z}/${y}/${x}.png`),
      material: (tex) => new THREE.ShaderMaterial({ uniforms: { ...eu, tileMap: { value: tex }, useTile: { value: 1 }, tileKind: { value: 2 } }, vertexShader: VS_BODY, fragmentShader: FS_EARTH }) });
    this.moonTiles = new TileLayer({ parent: this.moon, R: E.R_M, scheme: 'eq', tileSize: 256, minZ: 4, maxZ: 8, baseTexelKm: baseTexel(E.R_M), maxTextures: nTex(260),
      url: (z, x, y) => `https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/${z}/${y}/${x}.jpg`,
      material: (tex, n) => new THREE.ShaderMaterial({ uniforms: { ...mu, tileMap: { value: tex }, useTile: { value: 1 }, tilePull: { value: 0.0589 }, radius: { value: E.R_M + 0.004 }, lodDelta: { value: Math.min(7, Math.max(0, Math.log2(baseTexel(E.R_M) / n.texelKm))) } },
        vertexShader: VS_BODY, fragmentShader: FS_MOON }) });
    // WAC'in (≈83 m) üstüne SELENE/Kaguya TC ortho mozaiği (≈21 m, yaklaşık 65°K–65°G): yalnız çok yakında; kapsam dışı saydam, orada WAC kalır
    this.moonTiles2 = new TileLayer({ parent: this.moon, R: E.R_M, scheme: 'eq', tileSize: 256, rootZ: 4, minZ: 8, maxZ: 10, latLimit: 58, baseTexelKm: 2 * Math.PI * E.R_M / (256 * 2 ** 9), maxTextures: nTex(200), lodBias: 1.15, overlay: true,
      url: (z, x, y) => `https://trek.nasa.gov/tiles/Moon/EQ/Kaguya_TCortho_Mosaic_Global_4096ppd/1.0.0/default/default028mm/${z}/${y}/${x}.png`,
      material: (tex, n) => new THREE.ShaderMaterial({ uniforms: { ...mu, tileMap: { value: tex }, useTile: { value: 1 }, tileAlpha: { value: 1 }, tilePull: { value: 0.0735 }, latCut: { value: Math.sin(58 * Math.PI / 180) }, radius: { value: E.R_M + 0.009 }, lodDelta: { value: Math.min(7, Math.max(0, Math.log2(baseTexel(E.R_M) / n.texelKm))) } },
        vertexShader: VS_BODY, fragmentShader: FS_MOON }) });
    this.moonTiles2.group.renderOrder = 2;
    for (const L of [this.earthTiles, this.earthWeld, this.earthHls, this.moonTiles, this.moonTiles2]) L.renderer = this.renderer;      // promote: bu karede çizilecek parçanın dokusu açılırken hemen yüklenir (tiles.js)
  }
  // iniş arazisi yaması: yalnız yakınken çizilir; uzakta (yama ~0,25°'nin altında) hem yama hem Ay küresindeki delik kapatılır (yarım milyon üçgen ve delik gölgelendirme işi kalmaz)
  // Ufuk ötesi: yama, kameradan bakışta Ay'ın ufkunun tamamen ötesindeyse görünemez (LLO'da yörüngenin çoğu): çizilmez. Görülebilen bir noktaya
  // giden doğru parçası (R_ay − 10,1) küresine giremez → Ay merkezinden açı ≤ acos(rMin/d) + acos(rMin/rMax); yamanın köşeleri (~85 km) için
  // 0,06 rad pay (köşeler 0,049 rad; bodyband.js ile aynı sınır).
  // Arazi sahnenin ışığıyla (aracın tutulması ve ortam ışığı) boyanır, küre kendi gölgelendiricisiyle: uzaktan bakışta iniş yeri geceyse ya da araç
  // gölgedeyse arazi kara (ya da parlayan) bir daire olurdu; o durumda küre çizilir.
  placeTerrain(rm, Mme, eye, rel, sun) {
    const sp = add(rm, mtv(Mme, this.terrainSite)), ce = sub(eye, rm), sv = sub(sp, rm), dm = norm(ce), rMin = E.R_M - 10.1, rMax = E.R_M + 11.05;
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(ce, sv) / (dm * norm(sv)))));
    const over = dm > rMin && ang > Math.acos(Math.min(1, rMin / dm)) + Math.acos(rMin / rMax) + 0.06;
    const uz = norm(sub(sp, eye)), karanlik = uz > TERRAIN_GECE_KM && ((this.eclipse ?? 1) < 1 || dot(sub(sun, sp), sv) < 0);
    const near = uz < TERRAIN_FAR_KM && !over && !karanlik;
    rel(sp, this.terrain.position); this.terrain.quaternion.copy(this.moon.quaternion);
    if (this.terrain.visible !== near) { this.terrain.visible = near; this.moonU.holeCos.value = near ? this.holeCos0 : 2.0; }
  }
  // yüksek çözünürlüklü yüzey parçaları: kamera cisim sabit çerçevesinde
  updateTiles() {
    const cam = this.camera; cam.updateMatrixWorld(true);
    const fov = cam.fov * Math.PI / 180, H = this.canvas.clientHeight || 800, fwdW = cam.getWorldDirection(new THREE.Vector3());
    let pending = 0, failed = 0, loaded = 0, drawn = 0, busy = false;
    let mode = this.earthDetail; if (!mode) { try { mode = localStorage.getItem('ls19.earthdetail'); } catch (e) { mode = null; } this.earthDetail = mode = ['weld', 'hls', 'bm'].includes(mode) ? mode : 'weld'; }
    if (this.earthWeld) { this.earthWeld.userOn = mode === 'weld'; this.earthHls.userOn = mode === 'hls'; }
    // kalkış canlandırmasında rampa çevresini padground.js çizer (ufka dek, kabartmalı): Dünya parçaları onun üstüne binmesin. Taban küre de gizlenir: zemin ağı
    // ~1650 km'ye dek uzanır; küre köşeleri zemine 0,25 m yaklaştığından derinlikte çakışırdı. Ama yalnız kameranın gördüğü yer (altındaki nokta + ufuk) bu
    // karenin içindeyken: kamera uzaklaşınca ya da roket karenin kıyısına varınca zemin gizlenir, gerçek küre ve yüzey parçaları çizilir (yoksa uzaktan
    // bakışta kara bir küre üstünde süzülen bir kare görünürdü). launchcam.js groundCovers
    const AG = this.asc && this.asc.ground, padP = this.asc && this.asc.state && this.asc.state.pad;
    const camE = this.earth.position, eyeE = [-camE.x, -camE.y, -camE.z];               // kamera Dünya merkezine göre (sahne kameraya göre)
    const padGround = !!(AG && AG.ready && padP && this.cam && this.cam.mode === 'LAUNCH' && groundCovers(eyeE, padP.pos, E.R_E));
    if (AG && AG.ready && AG.mesh.visible !== padGround) AG.mesh.visible = padGround;
    const em = this.earth.material[0];                                                     // tek elemanlı malzeme dizisi (ufuk yamaları: bodylod.js bodyBand)
    if (em.visible === padGround) em.visible = !padGround;
    for (const [layer, body] of [[this.earthTiles, this.earth], [this.earthWeld, this.earth], [this.earthHls, this.earth], [this.moonTiles, this.moon], [this.moonTiles2, this.moon]]) {
      if (!layer || !body.visible || layer.userOn === false || (padGround && body === this.earth)) { if (layer) layer.setEnabled(false); continue; }
      if (layer.blend) this.earthU.pikselAci.value = 2 * Math.tan(fov / 2) / H;
      // rampa zemini yokken (iniyor ya da alınamadı) alçak kalkış kamerası: ince parçaların kabuğu (~400 m, tiles.js shellLift) rampayı örtmesin, 360 m alçaltılır
      if (layer.shells) layer.group.scale.setScalar(this.cam && this.cam.mode === 'LAUNCH' && Math.hypot(...eyeE) < E.R_E + 30 ? 1 - 0.36 / E.R_E : 1);
      const qi = body.quaternion.clone().invert();
      layer.update(body.position.clone().negate().applyQuaternion(qi), fwdW.clone().applyQuaternion(qi), fov, cam.aspect, H);
      pending += layer.stats.pending; failed += layer.stats.failed; loaded += layer.stats.loaded; drawn += layer.stats.drawn; busy = busy || layer.busy;
    }
    this.tilesBusy = busy;                                                                  // parça GPU yüklemesi/geçişi sürüyor: app.js uyarlanır çözünürlüğe bildirir
    // Dünya kaplama kaynağı düğmesi: yalnız Dünya'da ince parçalar devredeyken görünür
    let mb = this.tileModeEl; if (!mb) {
      const kutu = this.tileBox = document.createElement('div'); kutu.className = 'tilebox'; $('#app').appendChild(kutu);          // kaynak künyesi ve altında yükleme durumu: tek sütun, uzun durum yazısı künyenin üstüne binmez
      mb = this.tileModeEl = document.createElement('button'); mb.className = 'tilemode'; mb.hidden = true; kutu.appendChild(mb);
      mb.addEventListener('click', () => { if (this.tileModeMoon) return; const o = ['weld', 'hls', 'bm']; this.earthDetail = o[(o.indexOf(this.earthDetail) + 1) % 3]; try { localStorage.setItem('ls19.earthdetail', this.earthDetail); } catch (e) { /* */ } this.tileModeTxt = null; });
    }
    // Dünya ekranda büyükken (yarıçapı görüş açısının ~1/8'inden çok) görünür: bulutların ve kar örtüsünün günü uzaktan da okunsun
    const eu = this.earthU, dE = camE.length(), dM = this.moon.position.length();
    const yerden = this.cam.mode === 'OBS';                                                // yerden bakış: yüzey görünmez, künyenin yerinde bakış yönü
    const showMode = !yerden && !padGround && this.earth.visible && dE < E.R_E * 60 && Math.asin(Math.min(1, E.R_E / dE)) > fov / 8;
    // Ay'da ince parçalar çizilirken aynı yerde kaynak atfı (Kaguya TC JAXA verisidir; düğme orada geçiş yapmaz)
    const kaguya = this.moonTiles2 && this.moonTiles2.stats.drawn > 0, showMoon = !yerden && !padGround && !showMode && this.moon.visible && this.moonTiles && (this.moonTiles.stats.drawn > 0 || kaguya);
    const now = performance.now();
    if (now - (this.tileModeT || -1e9) > 250 || mb.hidden === (yerden || showMode || showMoon)) {
      this.tileModeT = now; let sat = null;
      if (yerden) sat = [bakisMetni(this.cam)];
      else if (showMode) {
        const L = { weld: this.earthWeld, hls: this.earthHls }[mode], ust = L && L.userOn && L.stats.drawn > 0, bm = this.earthTiles && this.earthTiles.stats.drawn > 0, day = eu.dayMap.value;
        const kat = ust ? mode : bm ? 'bm' : 'temel', C = ust ? L : this.earthTiles, w = (day && ((day.userData.size && day.userData.size[0]) || (day.image && day.image.width))) || 8192;
        const m = kat === 'temel' ? 2 * Math.PI * E.R_E * 1000 / Math.max(w, 1024) : C.S.span(C.stats.maxZ) * Math.PI / 180 * E.R_E * 1000 / C.tileSize;
        const gunler = kat === 'hls' ? [...new Set([...L.visSet].map((k) => { const e = L.cache.get(k), g = e && e.src && /\/default\/([\d-]{10})\//.exec(e.src); return g ? g[1] : null; }).filter(Boolean))] : [];
        sat = [yuzeyMetni({ kat, m, gunler, secili: mode, want: L ? L.stats.want || 0 : 0, pending: L ? L.stats.pending : 0 }) + '  ⟳',
          havaMetni(eu.useReal.value > 0.5 ? this.bulutGun : null, eu.useSeason.value > 0.5 && kat !== 'hls' ? this.mevsimAralik : null), kameraMetni(Math.max(0, dE - E.R_E))];
      } else if (showMoon) sat = [t(kaguya ? 'Ay yüzeyi: Kaguya TC ©JAXA/SELENE · LRO WAC NASA/GSFC/ASU · NASA Trek' : 'Ay yüzeyi: LRO WAC NASA/GSFC/ASU · NASA Trek'), kameraMetni(Math.max(0, dM - E.R_M))];
      const txt = sat ? sat.join('\n') : null;
      if (mb.hidden === !!txt) mb.hidden = !txt;
      this.tileModeMoon = showMoon;
      if (txt && this.tileModeTxt !== txt) {
        this.tileModeTxt = txt; mb.disabled = !showMode; mb.title = showMode ? t('Tıkla: Landsat (2000) → güncel Sentinel-2 → yalnız Blue Marble') : '';
        while (mb.children.length < sat.length) mb.appendChild(document.createElement('span'));
        while (mb.children.length > sat.length) mb.lastChild.remove();
        sat.forEach((x, i) => { if (mb.children[i].textContent !== x) mb.children[i].textContent = x; });
      }
    }
    // kullanıcıya geri bildirim: yüzey ayrıntısı iniyor mu, alınamıyor mu
    let el = this.tileStatusEl; if (!el) { el = this.tileStatusEl = document.createElement('div'); el.className = 'tilestatus'; el.hidden = true; this.tileBox.appendChild(el); }
    if (padGround) pending = failed = 0;                                                     // kalkışta zemin padground.js'ten (kendi atfı ascBar'da)
    const msg = pending > 0 ? `Yüzey ayrıntısı yükleniyor… (${pending})` : (failed > 0 && loaded === 0 && drawn === 0 ? 'Yüzey ayrıntısı alınamadı: NASA parça sunucusuna erişilemiyor (ağ/reklam engelleyici?)' : '');
    if (msg !== this.tileMsg) { this.tileMsg = msg; el.textContent = msg; el.hidden = !msg; el.classList.toggle('warn', msg.startsWith('Yüzey ayrıntısı alınamadı')); }
  }
}
