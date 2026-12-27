// Ekran: tuval, 3B sahne (World), pencere boyu ve parçaların ortak kullandığı küçük araçlar (saat, geçerli an, kalıcı tercih).
import { S } from './appstate.js';
import { World } from './scene.js';
import { sayiAlanlari } from './sayialan.js';
import { SkyClock } from './skyui.js';
import { applyIcons } from './icons.js';
import { initTreeMenus } from './treemenu.js';
import { floorRatio } from './perfgov.js';
import { $ } from './uiutil.js';
import { cinema, kayitta } from './appfilm.js';
import { skyT } from './appgok.js';
import { gov, applyPixelRatio, scaleDots } from './appkare.js';

export const canvas = $('#view'), chkNbody = $('#chkNbody');
export let world;
// iki bağımsız MOTOR: "mission" (Ay görevi: fizik motoru, görev saati) ve "sky" (gerçek saat, uydular, asteroitler).
// İki GÖRÜNÜM (arayüz alanı): sky (Canlı Gökyüzü) ve lab (Laboratuvar). Laboratuvar'da motoru açık deney seçer (labui.js EXPERIMENTS:
// Ay görevi → mission, Asteroit saptırma → sky); deney ana sayfası gökyüzü motorunu kullanır (merkezGokte). Varsayılan açılış: Laboratuvar › Ay görevi.
export const clock = new SkyClock();
export const curT = () => (S.MODE === 'sky' ? skyT : S.latest ? S.latest.t : 0);
export const narrowScreen = () => window.matchMedia('(max-width: 760px)').matches;
// kalıcı tercih (özel pencerede yazılamaz: yok sayılır)
export function sakla(anahtar, deger) { try { localStorage.setItem(anahtar, deger); } catch (e) { /* özel pencere */ } }

// Tuval boyu ya da ekran yoğunluğu değişti (yakınlaştırma, pencerenin başka ekrana taşınması): çizim oranı sınırı ve uyarlanır çözünürlük yeni yoğunluğa göre kurulur
export function resize() {
  if (world.syncDpr()) { gov.setMax(world.prMax, floorRatio(world.prMax)); if (!cinema.on) applyPixelRatio(gov.r); scaleDots(); }
  world.resize(canvas.clientWidth, canvas.clientHeight);
}
// pencere başka yoğunlukta bir ekrana taşınınca boyut değişmeyebilir ('resize' gelmez): yoğunluk ayrıca izlenir
function dprIzle() {
  const q = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  if (q.addEventListener) q.addEventListener('change', () => { resize(); dprIzle(); }, { once: true });
}
// GPU bağlamı 30 sn içinde ikinci kez kaybolursa dokular geri yüklenemez (bellek için bırakılmıştı) ve sayfa yenileme döngüye girerdi: kullanıcıya bildirilir
function baglamKaybi() {
  world.onContextProblem = () => {
    $('#loading').style.display = 'grid'; $('#loadBar').style.width = '100%'; $('#loadMsg').textContent = 'Grafik bağlamı kayboldu; dokular geri yüklenemedi. Sayfayı yenile.';
    $('#loadBack').hidden = false; $('#loadBack').textContent = 'Sayfayı yenile'; $('#loadBack').onclick = () => location.reload();
  };
  // tarayıcı kaybolan bağlamı hiç geri vermezse 'restored' olayı gelmez ve ekran kara kalırdı: 6 sn beklenir (video kaydındaysa nedeni kayıt paneli anlatır)
  canvas.addEventListener('webglcontextlost', () => setTimeout(() => { if (world.renderer.getContext().isContextLost() && !kayitta()) world.onContextProblem(); }, 6000));
}
export function kurEkran() {
  sayiAlanlari(document);                                                             // ön ayar ve bağlantı değerleri alanlara yazılmadan önce (sayialan.js)
  applyIcons();
  initTreeMenus();
  world = new World(canvas, $('#labels'));
  baglamKaybi();
  window.addEventListener('resize', resize);
  dprIzle();
}
