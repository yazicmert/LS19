// scene.js birkaç modüle bölündü (World sınıfı, yükleme, kurulum, araç, çizgiler, ışık, gölgelendiriciler, yardımcılar, kalkış sahnesi, kamera, yüzey): kaynağı okuyan sözleşme testleri
// hepsini tek metin olarak görür. Yeni bir scene parçası eklenince yalnız bu liste güncellenir.
import fs from 'fs';
// kalkış sahnesi (ascentview.js AscentView): kurulum, yükleme, roketin değerleri, kare güncellemesi, kameralar
export const VIEW_PARTS = ['ascentview.js', 'ascentload.js', 'ascentrocket.js', 'ascentframe.js', 'ascentground.js', 'ascentdebris.js', 'ascentpose.js'];
export const SCENE_PARTS = ['scene.js', 'sceneload.js', 'scenebuild.js', 'siteterrain.js', 'vehicleview.js', 'vehiclemodels.js', 'scenewarm.js', 'bodylod.js', 'earthlive.js',
  'scenelines.js', 'scenelabels.js', 'scenelight.js', 'scenefx.js', 'planetbuild.js', 'bodyshaders.js', 'scenegeom.js', ...VIEW_PARTS, 'camerarig.js', 'skyview.js', 'planets.js', 'surfaceview.js'];
const birlestir = (L) => L.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
export const sceneSrc = () => birlestir(SCENE_PARTS);
export const viewSrc = () => birlestir(VIEW_PARTS);
// arayüzün (ui.js UI sınıfı) parçaları: aynı düzen
export const UI_PARTS = ['ui.js', 'missionform.js', 'designinfo.js', 'missionlog.js', 'missionlabels.js', 'missioncharts.js', 'hud.js'];
export const uiSrc = () => birlestir(UI_PARTS);
// kalkış oynatıcısı (ascentplay.js AscentPlayer): başlatma, kare hesabı, yayın bandı
export const PLAY_PARTS = ['ascentplay.js', 'ascentstep.js', 'ascentband.js'];
export const playSrc = () => birlestir(PLAY_PARTS);
