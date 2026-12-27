// Adres ve geçmiş: açılıştaki parametreler, geri/ileri düğmesi ve ekranı kaplayan katmanların (kalkış izleme, gösterim) geçmiş kayıtları.
import { S } from './appstate.js';
import { LAB_HOME, resolveView } from './labui.js';
import { LINK_KEYS } from './labtext.js';
import { LG_LINK_KEYS } from './lagrange.js';
import { tamAdres, adresYaz } from './adres.js';
import { secenekParam, sayiParam } from './girdi.js';
import { Katmanlar } from './katman.js';
import { uydumPaylasilanAyarla, paylasimCoz } from './usersat.js';
import { $ } from './uiutil.js';
import { labui, syncWorkspace, setWorkspace } from './appalan.js';
import { writeAyUrl, syncAyUrl } from './appaylink.js';
import { ilkBrifing } from './appbrif.js';
import { narrowScreen } from './appekran.js';
import { cinema, paylasilanKurgu, playCine, openDesk } from './appfilm.js';
import { ui, send } from './appfizik.js';
import { initSky } from './appgok.js';
import { ascent } from './appkalkis.js';
import { CAM_DEFAULT, setCam, SKY_CAM, setSkyCam } from './appkamera.js';
import { setWarp, setPlay } from './appkumanda.js';

export let urlApplied = false;                                                      // adres ilk görev hazır olunca bir kez uygulanır
// alanın ve deneyin tam adresi (geçmiş kaydına yazılır, adres.js)
export function navUrl(view, exp) {
  const u = tamAdres(); u.searchParams.delete('tab'); u.searchParams.set('mode', view); if (exp && exp !== LAB_HOME) u.searchParams.set('exp', exp); else u.searchParams.delete('exp');
  if (exp !== 'saptirma') for (const k of LINK_KEYS) u.searchParams.delete(k);                 // saptırma denemesinin parametreleri yalnız o deneyde adreste kalır
  writeAyUrl(u);                                                                                 // Ay görevininkiler de
  if (exp !== 'lagrange') for (const k of LG_LINK_KEYS) u.searchParams.delete(k);                // Lagrange deneyininkiler de
  return u;
}
// İlk açılış kaydı. Site bir deneyde ya da Canlı Gökyüzü'nde açıldıysa altına Laboratuvar merkezi kaydı konur: tarayıcının geri düğmesi siteden çıkmadan önce
// merkeze döner. Kayıt ilk kullanıcı dokunuşunda eklenir: tarayıcılar (Chrome, Safari) kullanıcı etkileşimi olmadan eklenen geçmiş kayıtlarını geri düğmesinde
// atlar; açılışta eklenen kayıt telefonda atlanıp siteden çıkılıyordu. pointerup/keydown kullanıcı etkinleştirmesi sayılır (pointerdown dokunmatikte sayılmaz) ve
// tıklamadan önce gelir: ilk dokunuş bir gezinme tıklamasıysa merkez kaydı onun altında kalır. Sayfa yenilenince kayıt zaten vardır (history.state.based).
function initHistory() {
  const nav = S.VIEW + '/' + (S.VIEW === 'lab' ? labui.page : ''), st = history.state || {};
  const home = nav === 'lab/' + LAB_HOME;
  adresYaz(tamAdres(), { ...st, nav, based: !!st.based || home });
  if (st.based || home) return;
  const arm = () => {
    window.removeEventListener('pointerup', arm, true); window.removeEventListener('keydown', arm, true);
    const cur = history.state || {};
    if (cur.based || !cur.nav || cur.nav === 'lab/' + LAB_HOME) return;
    const here = tamAdres();
    adresYaz(navUrl('lab', LAB_HOME), { nav: 'lab/' + LAB_HOME, based: true }); adresYaz(here, { ...cur, based: true }, true);
  };
  window.addEventListener('pointerup', arm, true); window.addEventListener('keydown', arm, true);
}

// ---------------------------------------------------------------- geri/ileri
// Adresteki alanı ve deneyi kur (adres yazılmaz; kayıt zaten o adreste).
// Ekranı kaplayan katmanlar (kalkış izleme, sinematik gösterim) geçmişte ayrı kayıt: telefonda geri önce katmanı kapatır, görünüm aynı kalır.
// Kayıt kullanıcı tıklamasında, beklemeden önce eklenir (etkileşimsiz eklenen kaydı tarayıcı geri düğmesinde atlar); katman kendiliğinden bitince kaydı geri alınır.
const katmanlar = new Katmanlar(history);
export function pushLayer(layer) { katmanlar.ac(layer); }
export function dropLayer(layer) { katmanlar.kapat(layer); }
function geriIleri() {
  const kendi = katmanlar.geriAlinan, layer = katmanlar.geriGeldi();
  if (!urlApplied) return;
  // kendi geri almamız (katman çoktan kapandı) bu arada başlayan gösterimi kapatmaz; kullanıcının geri hareketi dışa aktarımı da iptal eder (exporter.js)
  if (kendi) { /* kapatılacak bir şey yok */ }
  else if (cinema.on && layer !== 'cine') cinema.stop();
  else if ((ascent.active || ascent.starting) && layer !== 'asc') ascent.stop();
  if (!history.state) { syncWorkspace(); return; }                                 // yalnız # kısmı değişti: görünüm aynı, yeri bu kayda da yazılır
  const q = tamAdres().searchParams;
  const r = resolveView({ mode: q.get('mode'), exp: q.get('exp'), tab: null, tabOwner: () => null }) || { view: 'lab', exp: LAB_HOME };
  setWorkspace(r.view, false, r.view === 'lab' ? (r.exp || LAB_HOME) : null);
  syncAyUrl();                                                                     // eski kaydın adresi başka bir görevi anlatıyor olabilir: kurulu göreve eşitlenir (yenileme ve kopyalama aynı görevi verir)
}
export function kurGecmis() { window.addEventListener('popstate', geriIleri); }

// ---------------------------------------------------------------- açılış parametreleri
// ilk görev hazır: adresin görünümü, deneyin brifingi, geçmiş kaydı
export function ilkAcilis() {
  urlApplied = true; applyUrlParams(); ilkBrifing(); initHistory(); if (new URLSearchParams(location.search).get('prefetch') === '1') initSky();
  if (narrowScreen() && S.VIEW === 'lab') $('#labPanel').classList.add('open');      // telefon: ilk açılışta deney paneli açık (hangi deney, geri dönüş görünsün)
}
function applyUrlParams() {
  const q = tamAdres().searchParams;
  const cam = secenekParam(q, 'cam', ['AUTO', ...Object.keys(CAM_DEFAULT)]), seek = sayiParam(q, 'seek'), wp = sayiParam(q, 'warp', 0);      // geçersiz değer yok sayılır (girdi.js)
  if (cam) setCam(cam);
  if (seek != null) send({ cmd: 'seek', t: seek });
  if (wp) setWarp(wp);
  if (q.get('play') === '1' && seek == null) setPlay(true);
  adresinYeri(q);
  const sc = secenekParam(q, 'skycam', Object.keys(SKY_CAM)); if (sc) setSkyCam(sc);
  paylasilanlar(q, seek);
}
// ?mode=sky | lab [&exp=ay|saptirma]; eski adresler: ?mode=mission → Laboratuvar › Ay görevi, ?tab=<görev sekmesi> → Ay görevi, ?tab=saptirma → saptırma
// yer adresten ya da (yenilemede) geçmiş kaydından gelir; önceki ziyaretin yeri hatırlanmaz: yeni açılış ana sayfadan başlar
export const acilisYeri = (q) => resolveView({ mode: q.get('mode'), exp: q.get('exp'), tab: q.get('tab'), tabOwner: (t) => (ui.isSkyTab(t) ? 'sky' : ui.isMissionTab(t) ? 'mission' : null) });
function adresinYeri(q) {
  const tab = q.get('tab'), r = acilisYeri(q);
  if (r) setWorkspace(r.view, false, r.exp); else syncWorkspace(false);                     // değer yok: açılış deney merkezi (HTML ilk durumu; motor ve araç görünürlüğü eşlenir)
  if (tab) ui.setTab(tab);
}
// paylaşılan kurgu: #kurgu=… (adresin # kısmı sunucuya gitmez); ?cine= ile açılışta oynar, yoksa Yapımcı masası açılır
function paylasilanlar(q, seek) {
  const hp = new URLSearchParams(location.hash.slice(1)), hk = hp.get('kurgu'), kurgu = paylasilanKurgu(hk);
  uydumPaylasilanAyarla(paylasimCoz(hp.get('uydu')));                             // bağlantıdaki kullanıcı uydusu (arşiv adresi; usersat.js)
  if (q.get('cine') && seek == null) setTimeout(() => playCine({ scale: Math.max(0.2, parseFloat(q.get('cine')) || 1) }), 800);       // ?cine=1: açılışta sinematik gösterim (sayı: süre ölçeği)
  else if (kurgu) setTimeout(() => openDesk(), 800);
}
