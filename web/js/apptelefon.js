// Panel düğmeleri ve telefon yerleşimi (style.css ≤ 760 px): tek satırlık bilgi kartları, alttan açılan sayfalar, kısaltılan notlar.
import { S } from './appstate.js';
import { $ } from './uiutil.js';
import { hataMetni } from './i18n.js';
import { installGlossary } from './glossary.js';
import { narrowScreen } from './appekran.js';
import { sheetGrip } from './appyaprak.js';

// bilgi kartları tek satır: dokununca tam kart (içindeki düğme ve bağlantılar kartı kapatmaz)
function bilgiKarti(h) {
  h.setAttribute('aria-expanded', 'false');
  h.addEventListener('click', (e) => { if (!narrowScreen() || e.target.closest('button, a, input, select, label')) return; const on = h.classList.toggle('open'); h.setAttribute('aria-expanded', on ? 'true' : 'false'); });
}
// açık kart ya da panel → body.acik-kart (style.css). Aynı kural :has() ile yazılınca göstergeler her yenilendiğinde bütün sayfanın biçemi yeniden hesaplanıyordu
function acikKartiIsaretle() {
  const K = ['#hud', '#skyHud', '#labPanel', '#skyPanel'].map((s) => $(s)), yaz = () => document.body.classList.toggle('acik-kart', K.some((e) => e.classList.contains('open')));
  const g = new MutationObserver(yaz); for (const e of K) g.observe(e, { attributes: true, attributeFilter: ['class'] }); yaz();
}
// telefonda iki satıra kısaltılan açıklama notları (style.css): dokununca tamamı açılır/kapanır; kısalmayan nota dokunmak bir şey yapmaz
const NOTE_SEL = '#labPanel :is(p.note, .stepsub, .kp-note), #skyPanel p.note';
function notaDokunuldu(e) {
  if (!narrowScreen() || e.target.closest('a, button, input, select, label, summary')) return;
  const n = e.target.closest(NOTE_SEL); if (!n) return;
  if (n.classList.contains('open') || n.scrollHeight > n.clientHeight + 2) n.classList.toggle('open');
}
export function kurPaneller() {
  $('#btnPanel').onclick = () => $('#labPanel').classList.toggle('open');
  for (const id of ['#hud', '#skyHud']) bilgiKarti($(id));
  sheetGrip($('#labPanel')); sheetGrip($('#skyPanel'));
  acikKartiIsaretle();
  document.addEventListener('gesturestart', (e) => e.preventDefault());              // iOS Safari touch-action'ı tam uygulamaz: sayfa büyütme hareketi kesilir
  installGlossary([$('#labPanel'), $('#skyPanel')]);                                 // kısaltmalara dokununca tanım (glossary.js)
  document.addEventListener('click', notaDokunuldu);
  $('#btnCineMenu').addEventListener('click', () => $('#btnCine').click());          // telefonda sinematik gösterim "⋯" menüsünde
  $('#btnSkyPanel').onclick = () => (S.VIEW === 'lab' ? $('#labPanel') : $('#skyPanel')).classList.toggle('open');
}
// kaynaklar ve lisanslar (üst çubukta LS19 adı, laboratuvar girişinin altı): içerik açılınca yüklenir
export function kurKaynaklar() {
  document.querySelectorAll('[data-kaynaklar]').forEach((b) => b.addEventListener('click', () => import('./kaynaklar.js').then((m) => m.kaynaklariAc()).catch((e) => S.skyui && S.skyui.toast(hataMetni(e)))));
}
