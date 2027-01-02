// Fragman (cinema.js), Yapımcı masası (producerui.js), masanın ayrı penceresi (producersync.js) ve video dışa aktarımı (exporter.js).
import { S } from './appstate.js';
import { Cinema } from './cinema.js';
import { Gosterim } from './gosterim.js';
import { ProducerDesk } from './producerui.js';
import { decodeCut, loadCut } from './producer.js';
import { MainLink } from './producersync.js';
import { $ } from './uiutil.js';
import { dropLayer, pushLayer } from './appadres.js';
import { setWorkspace } from './appalan.js';
import { setVehReady } from './apparac.js';
import { world, resize } from './appekran.js';
import { ui, send } from './appfizik.js';
import { ascent } from './appkalkis.js';
import { cinePlay } from './appkumanda.js';
import { landingMode } from './appsecim.js';

export const BG = new URLSearchParams(location.search).get('bg') === '1';                    // ?bg=1: arka planda da sürsün
let cinema, desk, link, gosterici, exportHost;
export { cinema, desk, link, exportHost };
let sharedCut = null;                                                                 // paylaşılan bağlantıdaki kurgu (#kurgu=…): bu oturumda önceliklidir
export function paylasilanKurgu(hk) { sharedCut = hk ? decodeCut(hk) : null; return !!sharedCut; }
const gecerliKurgu = () => sharedCut || loadCut();
// yanaşık masa için geniş masaüstü ekranı (dar ekranda ve dokunmatikte masa fragmanı durdurup ortada açılır)
const dockable = () => matchMedia('(min-width: 1100px) and (hover: hover)').matches;
export const gosterim = (basla) => gosterici.baslat(basla);
// fragman görev motorunda çekilir: Canlı Gökyüzü ya da başka bir deney açıkken (ayrı pencere, ?cine=1) önce Ay görevine geçilir, yoksa ekran kara kalır
// Görev kurulmadan da araç görünür olur (vehReady)
const filmeHazirla = () => { if (S.MODE === 'sky') setWorkspace('lab', true, 'ay'); setVehReady(); };
export const playCine = (opts = {}) => { filmeHazirla(); return cinema.start({ ...opts, cut: sharedCut || undefined }); };
const playCut = (cut) => { if (kayitta()) return; if (sharedCut) sharedCut = cut; filmeHazirla(); gosterim(() => cinema.start({ cut })); };
const previewCut = (cut, k, fromDesk) => { filmeHazirla(); return gosterim(() => cinema.preview(null, 0.45, null, { cut, fromDesk, grp: k })); };

// sinematik "fragman" gösterimi: görevi baştan oynatır; kamera, zaman hızı ve bindirmeleri yönetir
function yeniSinema() {
  return new Cinema({ world, send, ui, root: $('#app'), latest: () => S.latest, play: (on) => cinePlay(on), running: () => S.running, landing: () => landingMode, ascent: () => ascent, hidden: () => document.hidden && !BG,
    onStart: () => { if (world.vehicle && S.MODE !== 'sky') world.vehicle.visible = true; document.querySelectorAll('.tm-pop').forEach((p) => { p.hidden = true; }); ui.hidePick(); $('#hoverTip').hidden = true; },
    onStop: () => { resize(); dropLayer('cine'); if (desk.docked) desk.setDock(false); }, openDesk: (o) => openDesk(o),
    onError: () => { ui.designMsg && ui.designMsg('Fragman yüklenemedi: bağlantını denetleyip yeniden dene.'); },
    onShot: (st) => { link.setState(st); desk.setNowPlaying(st.grp, st.on); } });
}
// Yapımcı masası: izleyici fragmanın kurgusunu kurar (bölümler, kamera, metinler, görünüm, ses)
function yeniMasa() {
  return new ProducerDesk({ cinema, onPlay: (cut) => { if (desk.docked) { desk.setDock(false); desk.hide(); } playCut(cut); },
    onChange: (cut) => { sharedCut = null; link.sendCut(cut); if (cinema.on) cinema.liveCut(cut); },              // yerel düzenleme: oynayan fragmana canlı, ayrı pencereye eşit
    onDock: () => requestAnimationFrame(() => { resize(); if (cinema.on && cinema.shots) cinema.ui.ticks(cinema.tickMarks()); }),     // sahne daralır; çizelge etiketleri yeni genişliğe göre
    onPopOut: () => openPopOut(),
    onExport: (cut) => openExport(cut),
    onPreview: (cut, k) => { previewCut(cut, k, true).then((ok) => { if (ok === false && !desk.isOpen) desk.reopen(); }); } });
}
// Ayrı pencerede editör (yapimci.html): bu sekmeyle BroadcastChannel üzerinden konuşur (producersync.js)
function yeniBaglanti() {
  return new MainLink({ chapters: () => cinema.chapterInfo(), cut: gecerliKurgu, estimate: (cut) => cinema.estimate(cut, true),
    onCut: (cut) => { sharedCut = null; desk.load(cut); if (cinema.on && !kayitta()) cinema.liveCut(cut); },          // kaydedilen video, başlatıldığı kurguyla biter
    onPlay: (cut) => { if (kayitta()) return; if (desk.isOpen) desk.close(); playCut(cut); },
    onPreview: (cut, k) => { if (kayitta()) return; if (desk.isOpen) desk.hide(); previewCut(cut, k, 'pop'); },
    onStop: () => { if (cinema.on && !kayitta()) cinema.stop(); },
    onExport: (cut) => { openExport(cut); try { window.focus(); } catch (e) { /* yok */ } } });
}
export function kurFilm() {
  cinema = yeniSinema();
  gosterici = new Gosterim({ cinema, ac: () => pushLayer('cine'), kapat: () => dropLayer('cine') });
  desk = yeniMasa();
  link = yeniBaglanti();
  exportHost = { world, cinema, appEl: $('#app'), resize: () => resize(), send: (m) => send(m), step: (dt, n) => new Promise((resolve) => { stepWaiter = { n, resolve }; send({ cmd: 'step', dt, n }); }) };
}

// o.back: bölüm önizlemesinden dönüş (masa olduğu gibi); yoksa masa kayıtlı (ya da paylaşılan) kurguyla açılır.
// Fragman oynarken geniş ekranda masa sağa yanaşır, fragman sürer ve değişiklikler canlı yansır; dar ekranda fragman durur.
export function openDesk(o = {}) {
  if (kayitta()) return;
  if (o.back) { desk.reopen(); return; }
  if (desk.isOpen && desk.docked) { desk.close(); return; }                       // Y: yanaşık masayı kapat/aç
  const live = cinema.on && cinema.state !== 'preview' && dockable();
  if (cinema.on && !live) cinema.stop();
  desk.open(gecerliKurgu(), { shared: !!sharedCut, dock: live, instant: !!o.key });
}

// ---------------------------------------------------------------- video dışa aktarımı (4K): kare kare, sanal saatle (exporter.js; ilk kullanımda yüklenir)
// Panel exportui.js; masa ve ayrı pencere açar.
export let exporter = null;
let stepWaiter = null, exportPanel = null;
// video dışa aktarımı sürüyor: fragman kare kare kaydediliyor, onu durduracak ya da değiştirecek komutlar (masa, ayrı pencere, düğmeler) kabul edilmez
export const kayitta = () => !!(exportPanel && exportPanel.running);
// dışa aktarım: elle saatte kare adımı (exporter.js) bitti
export function adimBitti(d) {
  if (stepWaiter && d.step === stepWaiter.n) { const r = stepWaiter.resolve; stepWaiter = null; r(d); }
}
export async function openExport(cut) {
  if (kayitta()) return;                                                            // süren kaydın paneli zaten açık: ilerleme ve İptal yerinde kalır
  let EX, UI;                                                                       // önce modüller: inmezse masa ve oynayan fragman yerinde kalır, neden söylenir
  try { [EX, UI] = await Promise.all([import('./exporter.js'), import('./exportui.js')]); }
  catch (e) {
    console.error('Dışa aktarma modülü yüklenemedi', e); const m = 'Video dışa aktarımı yüklenemedi: bağlantını denetleyip yeniden dene.';
    if (desk.isOpen) desk.say(m); else ui.designMsg && ui.designMsg(m);
    return;
  }
  if (kayitta()) return;
  if (desk.isOpen) { if (desk.docked) desk.setDock(false); desk.close(); }
  if (cinema.on) cinema.stop();
  exporter = exporter || new EX.Exporter(exportHost);
  exportPanel = exportPanel || new UI.ExportPanel({ exporter, EX, planned: () => (ui.plan || []).length > 0, estimate: (c) => cinema.estimate(c),
    onRun: (on) => { if (on) filmeHazirla(); link.setState({ kayit: on }); } });
  exportPanel.open(cut || gecerliKurgu());
}
function openPopOut() {
  const u = new URL('yapimci.html', location.href); u.searchParams.set('ana', link.id);
  const dil = new URLSearchParams(location.search).get('lang'); if (dil) u.searchParams.set('lang', dil);          // dil adresteyse pencere ve oradan kopyalanan bağlantı da o dilde
  const w = window.open(u.href, 'ls19-yapimci', 'popup,width=1040,height=920');
  if (!w) { desk.say('Tarayıcı açılır pencereyi engelledi: bu site için açılır pencerelere izin ver.'); return; }
  if (desk.docked) desk.setDock(false);
  desk.close(); try { w.focus(); } catch (e) { /* yok */ }
}
