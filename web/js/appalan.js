// Çalışma alanları: Laboratuvar (deney merkezi ve deneyler) ile Canlı Gökyüzü arasında geçiş; görünüm, motor, adres ve panel eşlenir.
import { S } from './appstate.js';
import { PROFILES } from './design.js';
import { engineFor, LAB_HOME, EXPERIMENTS, LabUI } from './labui.js';
import { LagrangeUI } from './lagrangeui.js';
import { LG_LINK_KEYS } from './lagrange.js';
import { adresYaz, tamAdres } from './adres.js';
import { $ } from './uiutil.js';
import { t as tr, isEn, setLang } from './i18n.js';
import { navUrl } from './appadres.js';
import { vehReady, syncVehClass, preloadLaunch } from './apparac.js';
import { briefs, briefOn } from './appbrif.js';
import { resize, world, narrowScreen } from './appekran.js';
import { cinema } from './appfilm.js';
import { ui } from './appfizik.js';
import { impactui, initSky, skyInit, deflect } from './appgok.js';
import { ascent } from './appkalkis.js';
import { switchEngine, merkezde, merkezGokte, camStore, merkezKamera } from './appmotor.js';

let labui, lagrange;
export { labui, lagrange };
let quietShow = false;                                                              // deney sessiz açılıyor: adres ve geçmiş yazılmaz

// Görünüm ve motoru eşler: body[data-mode] görünümü, body[data-engine] çalışan motoru, body[data-exp] açık deneyi taşır (CSS data-for kuralları bunlara bakar).
// Motor yalnız gerekince değişir (switchEngine): Laboratuvar ↔ Canlı Gökyüzü geçişi gökyüzü motorunu yeniden kurmaz.
export function syncWorkspace(push = true) {
  const exp = S.VIEW === 'lab' ? labui.page : null;
  motoruEsle(exp);
  gorunumuEsle(exp);
  if (push) gecmiseYaz(exp);
  if (exp === 'lagrange') lagrange.show();
  if (exp === 'carpma' && impactui) impactui.open();                             // gökyüzü motoru (initSky) yukarıda kuruldu
  resize();
}
function motoruEsle(exp) {
  const m = merkezde() && merkezGokte() ? 'sky' : engineFor(S.VIEW, exp, S.MODE);
  if ((ascent.active || ascent.starting) && !cinema.on && !(S.VIEW === 'lab' && exp === 'ay')) ascent.stop();      // kalkış izlenirken başka alana geçildi: motor değişmeden durur
  if (m !== S.MODE || !camStore[m]) switchEngine(m);
  merkezKamera(m === 'sky' && merkezde());
  if (m === 'sky' && !skyInit && !merkezde()) { initSky(); if (S.skyui) { S.skyui.setCamButtons(world.cam.mode); S.tracker.computePasses(); } }      // merkezden gelindi: gökyüzü motoru çalışıyor, katmanları şimdi kurulur
}
function gorunumuEsle(exp) {
  const b = document.body, lab = S.VIEW === 'lab'; b.dataset.mode = S.VIEW; b.dataset.engine = S.MODE; b.dataset.exp = exp || '';
  for (const B of Object.values(briefs)) if (B.active && !(lab && exp === B.id)) B.close('away');            // brifing yalnız kendi deneyinde
  // gökyüzü motorunda araç hiç çizilmez: konumu orada güncellenmez (kameranın noktasında kalır), açılırsa kamera aracın içine düşer
  if (world.vehicle && !briefOn()) world.vehicle.visible = S.MODE !== 'sky' && !(lab && (exp === LAB_HOME || !vehReady));
  syncVehClass();          // deney merkezinde yörüngedeki araç gizli (CSS göstergeleri de gizler)
  document.querySelectorAll('[data-workspace]').forEach((x) => { const on = x.dataset.workspace === S.VIEW; x.classList.toggle('on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
  if (lab && narrowScreen() && (exp === LAB_HOME || (EXPERIMENTS[exp] && EXPERIMENTS[exp].phoneOpen))) $('#labPanel').classList.add('open');     // telefonda deney paneli ana içerikse açılır
}
// alan ya da deney değişince geçmişe yeni kayıt: telefonda geri hareketi siteden çıkmak yerine bir önceki görünüme döner (popstate)
function gecmiseYaz(exp) {
  const u = navUrl(S.VIEW, exp), nav = S.VIEW + '/' + (exp || ''), st = history.state && history.state.nav;
  const based = !!(history.state && history.state.based);                       // merkez kaydı altta (initHistory): yenilemede yeniden eklenmesin
  if (st && st !== nav) adresYaz(u, { nav, based }, true); else adresYaz(u, { ...(history.state || {}), nav, based });     // aynı görünüm: katman işareti korunur
}
// view: 'sky' | 'lab' (eski 'mission' → Laboratuvar › Ay görevi); exp: Laboratuvar'da açılacak deney (verilmezse açık olan kalır)
export function setWorkspace(view, push = true, exp = null) {
  if (view === 'mission') { view = 'lab'; exp = 'ay'; }
  if (view !== 'sky' && view !== 'lab') return;
  S.VIEW = view;
  if (view === 'lab' && exp && exp !== labui.page) { quietShow = !push; labui.show(exp); quietShow = false; }          // labui.onShow → syncWorkspace
  else syncWorkspace(push);
}
// saptırma deneyini bir asteroitle açar (seçim kartı, Asteroitler sekmesi, Çarpma riski deneyi)
export function openLab(i, opts) {
  setWorkspace('lab', true, 'saptirma');
  if (deflect) deflect.setTarget(i, opts);
}

export function kurLaboratuvar() {
  // Laboratuvar › Lagrange noktaları (yalnız panel: dönen çerçeve çizimi; motor gökyüzü, değişmez). Ay görevine halo profiliyle geçiş: onFly
  lagrange = new LagrangeUI({
    onFly: (key) => { setWorkspace('lab', true, 'ay'); if (PROFILES[key]) ui.onProfile(key); },
    onLink: (o) => {
      if (document.body.dataset.exp !== 'lagrange' || !window.history || !history.replaceState) return;
      const u = tamAdres(); for (const k of LG_LINK_KEYS) u.searchParams.delete(k); for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v);
      if (u.href !== tamAdres().href) adresYaz(u);
    },
  });
  // deney değişince motor ve adres eşlenir
  labui = new LabUI({ initial: LAB_HOME });                                // açılış deney merkezi: Laboratuvar'da Ay görevinden başka deneyler de var
  labui.onShow = () => { if (S.VIEW === 'lab') { syncWorkspace(!quietShow); if (labui.page === 'ay') preloadLaunch(); } };
}
export function kurAlanDugmeleri() {
  // ayarı olmayan bölümlerin (Çarpma riski, Canlı Gökyüzü) bağlantısı
  document.querySelectorAll('[data-baglanti]').forEach((b) => b.addEventListener('click', async () => {
    const url = new URL(location.pathname + b.dataset.baglanti, location.origin).href, msg = b.nextElementSibling;
    try { await navigator.clipboard.writeText(url); msg.textContent = 'Bağlantı kopyalandı.'; setTimeout(() => { msg.textContent = ''; }, 4000); }
    catch (e) { window.prompt(tr('Bağlantıyı kopyala:'), url); }
  }));
  document.querySelectorAll('[data-workspace]').forEach((b) => b.addEventListener('click', () => setWorkspace(b.dataset.workspace)));
  dilDugmesi();
}
// arayüz dili: düğme öteki dili gösterir; seçim hatırlanır ve sayfa yeniden yüklenir (js/i18n.js)
function dilDugmesi() {
  const lb = $('#langBtn'); if (!lb) return;
  lb.textContent = isEn ? 'TR' : 'EN'; lb.lang = isEn ? 'tr' : 'en';
  lb.title = isEn ? 'Türkçe arayüz' : 'English interface'; lb.setAttribute('aria-label', lb.title);
  lb.addEventListener('click', () => setLang(isEn ? 'tr' : 'en'));
}
