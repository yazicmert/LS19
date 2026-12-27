// LS19 (Look Star 19) — ana iş parçacığının girişi. Uygulama app*.js parçalarına bölünmüştür; her parça yalnız tanımlar, işe burada, bu sırayla başlar
// (olay dinleyicilerinin sırası da budur):
//   appekran sahne ve tuval · appfizik fizik iş parçacığı ve arayüz · appfilm fragman ve kayıt · appalan çalışma alanları · appadres adres ve geçmiş ·
//   appbrif brifingler · apptasarim, appsecim, appnominal, approket görevin tasarımı · appkalkis kalkış · appkare kare döngüsü · appkumanda, appkamera,
//   appklavye kontroller · apptelefon, appyaprak paneller · appgok, appmotor Canlı Gökyüzü · appileti fizik iletileri. Ortak durum: appstate.js
import { S } from './appstate.js';
import { kurGecmis } from './appadres.js';
import { kurLaboratuvar, kurAlanDugmeleri, setWorkspace, labui, openLab, lagrange } from './appalan.js';
import { kurAyBrifingi, brief } from './appaybrif.js';
import { kurBrifGirisi, briefs } from './appbrif.js';
import { kurEkran, world, clock } from './appekran.js';
import { kurFilm, cinema, desk, link, exportHost, openExport } from './appfilm.js';
import { kurFizik, ui, send, aymc, ayabort } from './appfizik.js';
import { skyT, deflect, updater } from './appgok.js';
import { kurKalkis, ascent } from './appkalkis.js';
import { kurKamera, setCam, focusOn, setSkyCam, followSat, lookAtSat } from './appkamera.js';
import { kurKare } from './appkare.js';
import { kurKlavye } from './appklavye.js';
import { kurKumanda, setPlay } from './appkumanda.js';
import { kurRoketKarti, kurRampa, kurKarsilastirma, compare } from './approket.js';
import { kurSecimler, kurSecimDugmeleri } from './appsecim.js';
import { boot } from './apptasarim.js';
import { kurKaynaklar, kurPaneller } from './apptelefon.js';

kurEkran();
kurFizik();
kurFilm();
kurLaboratuvar();
kurBrifGirisi();
kurGecmis();
kurAlanDugmeleri();
kurSecimler();
kurRoketKarti();
kurKalkis();
kurRampa();
kurAyBrifingi();
kurSecimDugmeleri();
kurKare();
kurKumanda();
kurKamera();
kurKaynaklar();
kurKlavye();
ui.onSeek = (t) => send({ cmd: 'seek', t });                                      // olaya atla: görev baştan, hedef ana kadar hızlı (ekransız) koşulur — fizik deterministik
kurKarsilastirma();
kurPaneller();

// tarayıcı konsolu ve testler için
window.LS19 = { get brief() { return brief; }, briefs, world, ui, send, ascent, setCam, setPlay, cinema, desk, link, exportHost, openExport, focusOn, setWorkspace, setSkyCam, clock, followSat, lookAtSat, labui, openLab, aymc, ayabort, lagrange, compare,
  get mode() { return S.MODE; }, get view() { return S.VIEW; }, get skyT() { return skyT; }, get deflect() { return deflect; },
  get sats() { return S.sats; }, get asts() { return S.asts; }, get astui() { return S.astui; }, get updater() { return updater; }, get tracker() { return S.tracker; }, get skyui() { return S.skyui; }, get launches() { return S.launches; } };
window.ROCSIM = window.LS19;

// modüller çalıştı: açılış bekçisi (index.html) susar; açılış verisi inmezse nedeni ve "Sayfayı yenile" yine onunla gösterilir
window.LS19_ACILIS.hazir();
boot().catch((err) => { window.LS19_ACILIS.hata(/fetch|load|network|http|json|\b[45]\d\d\b/i.test(err.message) ? 'veri' : 'kod', err.message); console.error(err); });
