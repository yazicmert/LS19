// scene.js birkaç modüle bölündü (World sınıfı, yükleme, kurulum, araç, çizgiler, ışık, gölgelendiriciler, yardımcılar, kalkış sahnesi, kamera, yüzey): kaynağı okuyan sözleşme testleri
// hepsini tek metin olarak görür. Yeni bir scene parçası eklenince yalnız bu liste güncellenir.
import fs from 'fs';
const SKY_PARTS = ['skyview.js', 'skycelestial.js', 'skyplanets.js'];
const SURFACE_PARTS = ['surfaceview.js', 'yuzey3b/katmanlar.js', 'surfacebadge.js', 'surfacecredit.js'];
// kalkış sahnesi (kalkis3b/kalkis.js AscentView): kurulum, yükleme, roketin değerleri, kare güncellemesi, kameralar
export const VIEW_PARTS = ['kalkis3b/kalkis.js', 'kalkis3b/yukle.js', 'kalkis3b/roket.js', 'kalkis3b/kare.js', 'kalkis3b/cevre.js', 'kalkis3b/parca.js', 'ascentpose.js'];
export const SCENE_PARTS = ['scene.js', 'sceneload.js', 'scenebuild.js', 'yuzey3b/arazi.js', 'yuzey3b/arazigoruntu.js', 'arac3b/arac.js', 'arac3b/motorlar.js', 'arac3b/modeller.js', 'arac3b/enkaz.js', 'scenewarm.js', 'gezegen3b/kure.js', 'gezegen3b/cisimler.js', 'temel3b/sahne.js', 'temel3b/derle.js', 'yuzey3b/canlidunya.js',
  'scenelines.js', 'scenelabels.js', 'scenelight.js', 'arac3b/efekt.js', 'gezegen3b/gezegen.js', 'gezegen3b/gunes.js', 'gezegen3b/bodyshaders.js', 'scenegeom.js', ...VIEW_PARTS, 'camerarig.js', ...SKY_PARTS, 'gezegen3b/veri.js', 'gezegen3b/yuzey.js', ...SURFACE_PARTS];
const birlestir = (L) => L.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
export const sceneSrc = () => birlestir(SCENE_PARTS);
export const viewSrc = () => birlestir(VIEW_PARTS);
// arayüzün (ui.js UI sınıfı) parçaları: aynı düzen
export const UI_PARTS = ['ui.js', 'missionform.js', 'designinfo.js', 'missionlog.js', 'missionlabels.js', 'missioncharts.js', 'hud.js'];
export const uiSrc = () => birlestir(UI_PARTS);
// kalkış oynatıcısı (ascentplay.js AscentPlayer): başlatma, kare hesabı, yayın bandı
export const PLAY_PARTS = ['ascentplay.js', 'ascentstep.js', 'ascentband.js'];
export const playSrc = () => birlestir(PLAY_PARTS);
// Canlı Gökyüzü (skyview.js), yüzey ayrıntısı (surfaceview.js), yüzey parçaları (yuzey3b/karo.js), uydu katmanı (satlayer.js) ve parçaları: aynı düzen
export const skySrc = () => birlestir(SKY_PARTS);
export const surfaceSrc = () => birlestir(SURFACE_PARTS);
export const TILE_PARTS = ['yuzey3b/karo.js', 'yuzey3b/karoag.js', 'yuzey3b/karosec.js', 'yuzey3b/karociz.js', 'yuzey3b/karoindir.js'];
export const tilesSrc = () => birlestir(TILE_PARTS);
export const SAT_PARTS = ['satlayer.js', 'satload.js', 'satgp.js', 'uydu3b/index.js', 'uydu3b/tur.js', 'satmoon.js', 'satinfo.js'];
export const satSrc = () => birlestir(SAT_PARTS);
