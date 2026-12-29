// Yüzey künyesi (surfaceview.js'ten ayrıldı; World'e karıştırılır): çizilen harita kaynağını yazan düğme (Dünya'da kaplama seçer, Ay'da yalnız atıf)
// ve altında yüzey ayrıntısının yükleme durumu.
import * as E from './engine.js';
import { t } from './i18n.js';
import { bakisMetni, yerNotlari } from './gozlemci.js';
import { $ } from './uiutil.js';
import { yuzeyMetni, havaMetni, kameraMetni } from './surfacecredit.js';

const KAPLAMALAR = ['weld', 'hls', 'bm'];                                       // düğmenin sırası; ilki varsayılan
const KAYIT = 'ls19.earthdetail';
const YAZ_MS = 250;                                                            // künye en sık bu aralıkla yazılır
const TEXEL_ENAZ = 1024, TEXEL_VARSAYILAN = 8192;                              // taban dokunun genişliği (piksel) bilinmiyorsa

function kayitliKaplama() {
  let ad = null;
  try { ad = localStorage.getItem(KAYIT); } catch (e) { /* depolama kapalı */ }
  return KAPLAMALAR.includes(ad) ? ad : KAPLAMALAR[0];
}
const gunduzGenisligi = (doku) => (doku && ((doku.userData.size && doku.userData.size[0]) || (doku.image && doku.image.width))) || TEXEL_VARSAYILAN;
// çizilen HLS parçalarının görüntü günleri (kazanan adresten: yuzey3b/karoindir.js getBlobs)
function hlsCizilenGunler(L) {
  const gunler = new Set();
  for (const k of L.visSet) {
    const e = L.cache.get(k), g = e && e.src && /\/default\/([\d-]{10})\//.exec(e.src);
    if (g) gunler.add(g[1]);
  }
  return [...gunler];
}
const cizili = (L) => !!L && L.stats.drawn > 0;
// düğmenin satırlarını yaz: her satır bir span, değişmeyene dokunulmaz
function satirlariYaz(mb, satirlar) {
  while (mb.children.length < satirlar.length) mb.appendChild(document.createElement('span'));
  while (mb.children.length > satirlar.length) mb.lastChild.remove();
  satirlar.forEach((x, i) => { if (mb.children[i].textContent !== x) mb.children[i].textContent = x; });
}
function durumMetni({ pending, failed, loaded, drawn }) {
  if (pending > 0) return `Yüzey ayrıntısı yükleniyor… (${pending})`;
  return failed > 0 && loaded === 0 && drawn === 0 ? 'Yüzey ayrıntısı alınamadı: NASA parça sunucusuna erişilemiyor (ağ/reklam engelleyici?)' : '';
}

export class SurfaceBadge {
  // seçili Dünya kaplaması: 'weld' | 'hls' | 'bm'
  earthDetailMode() {
    if (!this.earthDetail) this.earthDetail = kayitliKaplama();
    return this.earthDetail;
  }
  nextEarthDetail() {
    if (this.tileModeMoon) return;
    this.earthDetail = KAPLAMALAR[(KAPLAMALAR.indexOf(this.earthDetail) + 1) % KAPLAMALAR.length];
    try { localStorage.setItem(KAYIT, this.earthDetail); } catch (e) { /* depolama kapalı */ }
    this.tileModeTxt = null;
  }
  // kaynak künyesi ve altında yükleme durumu: tek sütun, uzun durum yazısı künyenin üstüne binmez
  buildTileBadge() {
    const kutu = this.tileBox = document.createElement('div'); kutu.className = 'tilebox'; $('#app').appendChild(kutu);
    const mb = this.tileModeEl = document.createElement('button'); mb.className = 'tilemode'; mb.hidden = true; kutu.appendChild(mb);
    mb.addEventListener('click', () => this.nextEarthDetail());
    const el = this.tileStatusEl = document.createElement('div'); el.className = 'tilestatus'; el.hidden = true; kutu.appendChild(el);
  }
  // her kare; K: karenin yüzey bilgisi (surfaceview.js)
  updateTileBadge(K, mode) {
    if (!this.tileModeEl) this.buildTileBadge();
    // Dünya ekranda büyükken (yarıçapı görüş açısının ~1/8'inden çok) görünür: bulutların ve kar örtüsünün günü uzaktan da okunsun
    const mb = this.tileModeEl, dE = this.earth.position.length();
    const yerden = this.cam.mode === 'OBS';                                       // yerden bakış: künyede bakış yönü, hava ve kaynaklar
    const showEarth = !yerden && !K.padGround && this.earth.visible && dE < E.R_E * 60 && Math.asin(Math.min(1, E.R_E / dE)) > K.fov / 8;
    // Ay'da ince parçalar çizilirken aynı yerde kaynak atfı (Kaguya TC JAXA verisidir; düğme orada geçiş yapmaz)
    const showMoon = !yerden && !K.padGround && !showEarth && this.moon.visible && (cizili(this.yuzey.moonTiles) || cizili(this.yuzey.moonTiles2));
    const now = performance.now(), degisti = mb.hidden === (yerden || showEarth || showMoon);
    if (!degisti && now - (this.tileModeT || -1e9) <= YAZ_MS) return;
    this.tileModeT = now; this.tileModeMoon = showMoon;
    let satirlar = null;
    if (yerden) satirlar = [bakisMetni(this.cam), ...yerNotlari(this)]; else if (showEarth) satirlar = this.earthBadgeLines(mode, dE); else if (showMoon) satirlar = this.moonBadgeLines();
    this.writeTileBadge(satirlar, showEarth);
  }
  earthBadgeLines(mode, dE) {
    const eu = this.earthU, L = { weld: this.yuzey.earthWeld, hls: this.yuzey.earthHls }[mode], bm = this.yuzey.earthTiles;
    let kat = 'temel', C = null;                                               // C: çizilen en ince katman
    if (L && L.userOn && cizili(L)) { kat = mode; C = L; } else if (cizili(bm)) { kat = 'bm'; C = bm; }
    const m = C ? C.S.span(C.stats.maxZ) * Math.PI / 180 * E.R_E * 1000 / C.tileSize : 2 * Math.PI * E.R_E * 1000 / Math.max(gunduzGenisligi(eu.dayMap.value), TEXEL_ENAZ);
    const gunler = kat === 'hls' ? hlsCizilenGunler(L) : [];
    const want = L ? L.stats.want || 0 : 0, pending = L ? L.stats.pending : 0;
    const bulut = eu.useReal.value > 0.5 ? this.canli.bulutGun : null, mevsim = eu.useSeason.value > 0.5 && kat !== 'hls' ? this.canli.mevsimAralik : null;
    return [yuzeyMetni({ kat, m, gunler, secili: mode, want, pending }) + '  ⟳', havaMetni(bulut, mevsim), kameraMetni(Math.max(0, dE - E.R_E))];
  }
  moonBadgeLines() {
    const kaynak = cizili(this.yuzey.moonTiles2) ? t('Ay yüzeyi: Kaguya TC ©JAXA/SELENE · LRO WAC NASA/GSFC/ASU · NASA Trek') : t('Ay yüzeyi: LRO WAC NASA/GSFC/ASU · NASA Trek');
    return [kaynak, kameraMetni(Math.max(0, this.moon.position.length() - E.R_M))];
  }
  // satirlar: null ise düğme gizlenir; secilir: tıklayınca kaplama değişir
  writeTileBadge(satirlar, secilir) {
    const mb = this.tileModeEl, txt = satirlar && satirlar.join('\n');
    if (mb.hidden === !!txt) mb.hidden = !txt;
    if (!txt || this.tileModeTxt === txt) return;
    this.tileModeTxt = txt;
    mb.disabled = !secilir; mb.title = secilir ? t('Tıkla: Landsat (2000) → güncel Sentinel-2 → yalnız Blue Marble') : '';
    satirlariYaz(mb, satirlar);
  }
  // kullanıcıya geri bildirim: yüzey ayrıntısı iniyor mu, alınamıyor mu. Kalkışta zemin kalkis3b/zemin.js'tendir (kendi atfı ascBar'da)
  updateTileStatus(K) {
    const msg = K.padGround ? '' : durumMetni(this.yuzey.durum);
    if (msg === this.tileMsg) return;
    const el = this.tileStatusEl;
    this.tileMsg = msg; el.textContent = msg; el.hidden = !msg;
    el.classList.toggle('warn', msg.startsWith('Yüzey ayrıntısı alınamadı'));
  }
}
