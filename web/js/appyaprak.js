// Telefonda paneller alttan açılan sayfa (yaprak): tutamaçla sürükle (yukarı tam ekran, aşağı kapanır), tutamağa dokunmak yarım ↔ tam.
import { narrowScreen } from './appekran.js';

const TEXT = 'input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=date]):not([type=button]), textarea';
const surukleniyor = () => document.body.classList.contains('sheet-drag');

class Yaprak {
  constructor(panel) {
    this.panel = panel;
    this.kbd = null;                                                                    // { prev: önceki --sheet-h, h0: odaktaki pencere yüksekliği, low: klavye açıldı mı }
    this.surukle(this.tutamac());
    this.klavyeyiIzle();
  }
  tutamac() {
    const g = document.createElement('div'); g.className = 'sheet-grip'; g.setAttribute('aria-hidden', 'true'); this.panel.prepend(g);
    return g;
  }
  boy(h) { if (h) this.panel.style.setProperty('--sheet-h', h); else this.panel.style.removeProperty('--sheet-h'); }

  // Sürükleme: yükseklik doğrudan öğeye yazılır (kalıtılan --sheet-h her harekette tüm alt öğelerin stilini yeniden hesaplatırdı),
  // kare başına bir kez (rAF). Bırakınca hız da sayılır: hızlı bir fiske (> 0,11 px/ms) mesafeden bağımsız bir sonraki duruşa götürür.
  surukle(g) {
    const panel = this.panel;
    let y0 = 0, h0 = 0, moved = false, raf = 0, nextH = 0, samples = [];
    const paint = () => { raf = 0; panel.style.height = nextH + 'px'; };
    g.addEventListener('pointerdown', (e) => {
      if (surukleniyor()) return;                             // ikinci parmak sürüklemeyi devralmaz
      this.kbd = null; g.setPointerCapture(e.pointerId);          // kullanıcı yüksekliği kendisi seçiyor: klavye dönüşü iptal
      y0 = e.clientY; h0 = panel.getBoundingClientRect().height; moved = false; samples = [{ y: e.clientY, t: e.timeStamp }]; document.body.classList.add('sheet-drag');
    });
    g.addEventListener('pointermove', (e) => {
      if (!surukleniyor()) return;
      if (Math.abs(e.clientY - y0) > 6) moved = true;
      samples.push({ y: e.clientY, t: e.timeStamp }); if (samples.length > 5) samples.shift();
      nextH = Math.max(60, h0 + (y0 - e.clientY)); if (!raf) raf = requestAnimationFrame(paint);
    });
    const end = (e) => {
      if (!surukleniyor()) return;
      if (raf) { cancelAnimationFrame(raf); paint(); }
      this.birak(h0, moved, hiz(samples, e));
    };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  }
  // Geçiş yeniden açılır ve satır içi yükseklik kaldırılır: panel şu anki yüksekliğinden hedefe çekmece eğrisiyle oturur.
  birak(h0, moved, v) {
    const panel = this.panel, h = panel.getBoundingClientRect().height, vh = innerHeight, full = parseFloat(getComputedStyle(panel).maxHeight) || vh, orta = (0.52 * vh + full) / 2;
    document.body.classList.remove('sheet-drag'); panel.style.removeProperty('height');
    if (!moved) { this.boy(h0 < orta - 10 ? full + 'px' : '52dvh'); return; }
    const alcak = h < 0.28 * vh;
    if (Math.abs(v) > 0.11) { this.otur(v < 0 ? 'tam' : h0 > orta && h > 0.28 * vh ? 'yarim' : 'kapali', full); return; }
    if (alcak) { this.otur('kapali', full); return; }
    this.otur(h > orta ? 'tam' : 'yarim', full);
  }
  otur(durus, full) {
    if (durus === 'kapali') this.panel.classList.remove('open');
    this.boy(durus === 'tam' ? full + 'px' : '');
  }

  // Klavye açılınca yarım sayfa daralır: yazı alanına girilince sayfa tam yüksekliğe çıkar, klavye kapanınca önceki yüksekliğine döner.
  // Dönüş üç yoldan: odak yazı alanından çıkınca; paneldeki başka bir şeye dokununca (iOS'ta odaklanamayan öğeye dokunmak odağı taşımaz: alan bırakılır);
  // görünür alan yeniden büyüyünce (Android'de geri tuşu klavyeyi kapatır, odak alanda kalır).
  klavyeyiIzle() {
    const panel = this.panel;
    panel.addEventListener('focusin', (e) => {
      if (!narrowScreen() || !e.target.matches(TEXT)) return;
      if (!this.kbd) this.kbd = { prev: panel.style.getPropertyValue('--sheet-h'), h0: innerHeight, low: false };
      this.boy('100dvh');
    });
    panel.addEventListener('focusout', () => setTimeout(() => { if (!this.yazilanAlan()) this.klavyeKapandi(); }, 0));
    panel.addEventListener('click', (e) => { const a = this.kbd && this.yazilanAlan(); if (a && !e.target.closest(TEXT + ', label')) a.blur(); });
    if (window.visualViewport) visualViewport.addEventListener('resize', () => this.gorunurAlan(visualViewport.height));
  }
  // panelin odaktaki yazı alanı (yoksa null)
  yazilanAlan() { const a = document.activeElement; return a && this.panel.contains(a) && a.matches(TEXT) ? a : null; }
  klavyeKapandi() { if (!this.kbd) return; const p = this.kbd.prev; this.kbd = null; this.boy(p); }
  gorunurAlan(h) {
    const K = this.kbd; if (!K) return;
    if (h < K.h0 * 0.8) { K.low = true; return; }
    if (!K.low || h <= K.h0 * 0.9) return;
    const a = document.activeElement; if (a && this.panel.contains(a)) a.blur();
    this.klavyeKapandi();
  }
}
// bırakma hızı: + aşağı, px/ms; durup bırakınca 0
function hiz(samples, e) {
  const a = samples[0], b = samples[samples.length - 1];
  return b && a && b.t > a.t && !(e && e.timeStamp - b.t > 100) ? (b.y - a.y) / (b.t - a.t) : 0;
}
export const sheetGrip = (panel) => new Yaprak(panel);
