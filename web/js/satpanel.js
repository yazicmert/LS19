// Uydular sekmesi (ui.js'ten ayrıldı; UI'ya karıştırılır): uydu katmanına bağlanma, grup listesi, arama, Ay uyduları ve seçili uydunun ayrıntı tablosu.
import * as E from './engine.js';
import { SAT_GROUPS } from './uydu3b/tur.js';
import { fmt, yasMetni, ESKI_MS } from './format.js';
import { $, mk, listeKur, aramaKutusu } from './uiutil.js';

export class SatPanel {
  // ------------------------------------------------------------------ uydular
  bindSats(L) {
    this.sats = L;
    $('#chkSats').addEventListener('change', (e) => { L.enabled = e.target.checked; });
    $('#chkMoonSats').addEventListener('change', (e) => { L.moonEnabled = e.target.checked; });
    this.satKutu = aramaKutusu($('#satSearch'), $('#satResults'), (q) => this.satSearch(q));
    L.onChange = () => this.renderSats();
    this.renderSats();
  }
  renderSats() {
    const L = this.sats; if (!L) return;
    const st = $('#satStatus'); st.replaceChildren();
    const line = (txt, uyari) => { const d = document.createElement('div'); d.textContent = txt; if (uyari) d.className = 'veri-eski'; st.appendChild(d); };
    if (L.yarim) line(L.hata ? 'Uydu listesinin yalnız bir bölümü alındı; 10 dakikada bir yeniden denenir.' : `Uydu listesi iniyor: ${fmt(L.n, 0)} uydu geldi…`, L.hata);
    else if (L.n > 0) {
      const ep = new Date(L.epochMs).toISOString().slice(0, 16).replace('T', ' ');
      const yas = L.yasMs(), ek = L.supEksik();
      line(`${fmt(L.n, 0)} aktif uydu · kaynak: ${L.src ? L.src.kaynak : '—'}${yas > 60e3 ? ` (${yasMetni(yas)} önce)` : ''}`, yas > ESKI_MS);
      if (L.eski && !L.hata) line('Önceki ziyaretin listesi gösteriliyor; yenisi iniyor.', true);
      if (L.hata) line('Yenilenemedi; eldeki veri gösteriliyor, 10 dakikada bir yeniden denenir.', true);
      if (ek) line(`Operatör verisi: ${ek.inen}/${ek.n} dosya alındı; ötekilerde standart CelesTrak öğeleri kullanılıyor.`);
      line(`Yörünge öğeleri çağı: ~${ep} UTC`);
    } else line(L.info.status);
    const ul = $('#satGroups'); ul.replaceChildren();
    if (L.counts) SAT_GROUPS.forEach((g, i) => {
      const li = document.createElement('li');
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!L.mask[i]; cb.addEventListener('change', () => L.setMask(i, cb.checked));
      const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = '#' + g.color.toString(16).padStart(6, '0');
      const nm = document.createElement('span'); nm.textContent = g.name;
      const c = document.createElement('span'); c.className = 'v'; c.textContent = fmt(L.counts[i], 0);
      const et = document.createElement('label'); et.append(cb, sw, nm); li.append(et, c); ul.appendChild(li);          // ada dokunmak da kutuyu işaretler; ekran okuyucu grubun adını söyler
    });
    this.renderMoonSats();
  }
  satSearch(q) {
    const L = this.sats, R = q ? L.search(q) : [];
    if (q && !R.length) listeKur($('#satResults'), [{ li: mk('li', 'dim', L.aramaNotu()) }]);
    else listeKur($('#satResults'), R.map((i) => {
      const id = +L.ids[i], ad = L.names[i];                                 // sıra numarası değil: liste açıkken katalog yenilenebilir
      return { li: mk('li', null, `${ad} (${id})`), sec: () => { const k = L.indexOf(id); if (k >= 0) L.select(k); this.satKutu.bitti(ad); } };
    }));
    if (!q) L.select(-1);
  }
  renderMoonSats(t = null) {
    const L = this.sats, tb = $('#moonSatTable tbody'); tb.replaceChildren();
    for (const m of L.moonSats) {
      const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td'); b.className = 'num';
      a.textContent = m.name;
      const r = m.cur || (t != null && m.rows ? L.moonState(m, t) : null);
      b.textContent = r ? `irtifa ${fmt(Math.hypot(...r) - E.R_M, 0)} km` : m.status;
      tr.append(a, b); tb.appendChild(tr);
    }
  }
  satTab(t) {
    const L = this.sats; if (!L) return;
    const inf = L.selInfo(t), el = $('#satSel'); el.replaceChildren();
    if (inf) {
      const add = (txt, b) => { const d = document.createElement(b ? 'b' : 'div'); d.textContent = txt; el.appendChild(d); };
      add(`${inf.name} (NORAD ${inf.id})`, true);
      add(`İrtifa ${fmt(inf.alt, 0)} km · hız ${fmt(inf.v, 2)} km/s`);
      add(`Periyot ${fmt(inf.periodMin, 1)} dk · eğim ${fmt(inf.inc, 1)}° · dış merkezlik ${fmt(inf.ecc, 4)}`);
    }
    if (!L.validAt(t) && L.n > 0) { const d = document.createElement('div'); d.textContent = 'Simülasyon tarihi yörünge öğelerinin çağından 30 günden uzak: Dünya uyduları gizlendi.'; el.appendChild(d); }
    this.renderMoonSats(t);
  }
}
