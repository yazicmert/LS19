// Fırlatmalar sekmesi: İstatistik görünümü (launchpanel.js'ten ayrıldı; LaunchPanel'e karıştırılır): yılın sayıları, yıllara göre sütun grafiği, sıralamalar.
import { veriGunu, perYear, yearSummary, countryName } from './launchdb.js';
import { groupName } from './payloads.js';
import { fmt } from './format.js';
import { mk } from './uiutil.js';
import { t } from './i18n.js';
import { NOF, PAGE, selectBox } from './launchhistory.js';
import { noTr, dateLong, pct, dots, button } from './launchrow.js';

// sütun grafiğinin ekseni: 3 ya da 4 aralık, en az boşluk (tepe 329 → 0, 120, 240, 360)
export function eksenAdimi(max) {
  let iyi = null;
  for (const step of [5, 10, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150, 200, 250, 300, 400, 500]) {
    const n = Math.ceil(max / step);
    if ((n === 3 || n === 4) && (!iyi || n * step < iyi.top)) iyi = { step, top: n * step };
  }
  const step = Math.max(1, Math.ceil(max / 3));
  return iyi || { step, top: 3 * step };
}
function tile(label, value, sub) {
  const d = mk('div', 'lp-tile'); d.append(mk('span', 'lp-tl', label), mk('b', 'lp-tv', value));
  if (sub) d.appendChild(mk('span', 'lp-ts', sub));
  return d;
}
// sıralama: ad, çubuk, sayı; satıra dokununca Geçmiş o süzgeçle açılır. data: adlar kaynak verisi (çevrilmez)
function rank(title, items, { ad = (k) => k, data = false, sec }) {
  const box = mk('div', 'lp-rank'), ul = mk('ul'), max = items.length ? items[0][1] : 1;
  for (const [k, n] of items) {
    const li = mk('li'), b = button('lp-rrow', null, () => sec(k)), nm = mk('span', 'lp-rname', ad(k)), bar = mk('span', 'lp-rbar'), fill = mk('span');
    b.title = 'Geçmişte göster'; if (data) noTr(nm);
    fill.style.width = `${Math.max(2, (100 * n) / max)}%`; bar.appendChild(fill);
    b.append(nm, bar, mk('span', 'lp-rv', fmt(n, 0)));
    li.appendChild(b); ul.appendChild(li);
  }
  box.append(mk('p', 'lp-chart-t', title), ul);
  return box;
}

// ---------------------------------------------------------------- yıllara göre sütun grafiği (SVG, tek seri)
const W = 320, H = 132, SOL = 30, ALT = 19, UST = 6, TABAN = H - ALT;
const svgEl = (tag, a, txt) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
  if (txt != null) e.textContent = txt;
  return e;
};
// veri ucu yuvarlak, tabanda düz
function barPath(x, y, w) {
  const r = Math.min(2, w / 2);
  if (Math.max(0, TABAN - y) <= r) return `M${x},${TABAN}V${y}H${x + w}V${TABAN}Z`;
  return `M${x},${TABAN}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${TABAN}Z`;
}
function gridAndYears(svg, yillar, slot, max, yOf) {
  const { step, top } = eksenAdimi(max);
  for (let v = 0; v <= top; v += step) {
    const y = yOf(v);
    svg.append(svgEl('line', { x1: SOL, x2: W, y1: y, y2: y, class: 'lp-grid' }), svgEl('text', { x: SOL - 5, y: y + 4, class: 'lp-ax', 'text-anchor': 'end' }, fmt(v, 0)));
  }
  for (const yr of [1960, 1980, 2000, 2020]) {
    const k = yillar.indexOf(yr);
    if (k >= 0) svg.appendChild(svgEl('text', { x: SOL + slot * (k + 0.5), y: H - 4, class: 'lp-ax', 'text-anchor': 'middle' }, String(yr)));
  }
}
function legend() {
  const p = mk('p', 'lp-leg'); p.append(mk('i', 'b'), mk('span', null, 'Başarılı'), mk('i', 'f'), mk('span', null, 'Başarısız'));
  return p;
}
// seçili yıl (sel) vurgulu; üzerine gelince yıl/sayı/başarısız; tıklayınca sec(yıl)
function yearChart({ yillar, toplam, basarisiz }, sel, sec) {
  const n = yillar.length, max = Math.max(...toplam), slot = (W - SOL) / n, bw = Math.max(1.5, slot - 2), { top } = eksenAdimi(max), yOf = (v) => UST + (TABAN - UST) * (1 - v / top);
  const wrap = mk('div', 'lp-chart'), tip = mk('div', 'lp-tip'); tip.hidden = true;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('Yıllara göre yörüngesel fırlatma sayısı, {0}–{1}; en çok {2} ({3})', yillar[0], yillar[n - 1], fmt(max, 0), yillar[toplam.indexOf(max)]) });
  gridAndYears(svg, yillar, slot, max, yOf);
  // ipucu grafiğin içinde, sütunun yanında (sağ yarıda solunda): sayı kutucuklarını ve sütunu örtmez
  const show = (k) => {
    const sag = k > n / 2;
    tip.replaceChildren(mk('b', null, String(yillar[k])), mk('div', null, `${fmt(toplam[k], 0)} fırlatma`), ...(basarisiz[k] ? [mk('div', 'k', `${fmt(basarisiz[k], 0)} başarısız`)] : []));
    tip.hidden = false;
    tip.style.left = `${((SOL + slot * (sag ? k : k + 1)) / W) * 100}%`; tip.style.transform = sag ? 'translateX(calc(-100% - 6px))' : 'translateX(6px)';
  };
  yillar.forEach((yr, k) => {
    const x = SOL + slot * k + (slot - bw) / 2, g = svgEl('g', { class: 'lp-bar' + (yr === sel ? ' on' : '') });
    g.appendChild(svgEl('path', { d: barPath(x, yOf(toplam[k]), bw) }));
    if (basarisiz[k]) { const y = yOf(basarisiz[k]); g.appendChild(svgEl('rect', { x, y, width: bw, height: TABAN - y, class: 'lp-fail' })); }      // başarısızlar sütunun dibinde
    g.appendChild(svgEl('rect', { x: SOL + slot * k, y: UST, width: slot, height: TABAN - UST, class: 'lp-hit' }));      // isabet alanı sütundan geniş
    g.addEventListener('pointerenter', () => { show(k); g.classList.add('hover'); });
    g.addEventListener('pointerleave', () => { tip.hidden = true; g.classList.remove('hover'); });
    g.addEventListener('click', () => sec(yr));
    svg.appendChild(g);
  });
  wrap.append(svg, tip, legend());
  return wrap;
}

export class LaunchStats {
  renderStats() {
    const db = this.db;
    if (!db) { this.body.replaceChildren(this.dbWait()); this.setSrc(null, true); return; }
    const py = perYear(db), { yillar } = py, y = Math.min(Math.max(this.statYear, yillar[0]), yillar[yillar.length - 1]), s = yearSummary(db, y);
    const sec = (yr) => { this.statYear = yr; this.render(); }, gecmiste = (ad) => (k) => { this.f = { ...NOF(), yil: y, [ad]: k }; this.shown = PAGE; this.setView('gec'); };
    const head = mk('div', 'lp-stathead');
    head.append(mk('h3', null, 'Yörüngesel fırlatmalar'), selectBox('Yıl', [...yillar].reverse().map((k) => [String(k), String(k)]), y, (v) => sec(+v)));
    this.body.replaceChildren(head, this.tiles(py, y, s), mk('p', 'lp-chart-t', 'Yıllara göre fırlatmalar'), yearChart(py, y, sec),
      rank('Roketler', s.roket, { data: true, sec: gecmiste('roket') }),
      rank('Ülkeler', s.ulke, { ad: (k) => t(countryName(k)), sec: gecmiste('ulke') }),
      rank('Fırlatma yerleri', s.yer, { data: true, sec: gecmiste('yer') }),
      ...(s.amac.length ? [rank('Amaçlar (ana yük)', s.amac, { ad: (k) => t(groupName(k)), sec: gecmiste('amac') })] : []));
    this.setSrc(null, true);
  }
  // sayı kutucukları
  tiles({ yillar, toplam }, y, s) {
    const box = mk('div', 'lp-tiles'), once = yillar.indexOf(y - 1);
    box.append(tile('Fırlatma', fmt(s.n, 0), dots(once >= 0 && `${y - 1}: ${fmt(toplam[once], 0)}`, this.partialYear(y))),
      tile('Başarı', s.oran === null ? '—' : pct(s.oran), `${fmt(s.basarili, 0)} başarılı`),
      tile('Başarısız', fmt(s.basarisiz, 0), s.basarisiz ? null : 'kayıp yok'));
    return box;
  }
  // veri yılın sonuna ulaşmıyorsa notu
  partialYear(y) {
    const kesim = veriGunu(this.db);
    if (kesim !== null) return kesim < Date.UTC(y + 1, 0, 1) ? `veri: ${dateLong(kesim)}` : null;
    return y === new Date().getUTCFullYear() ? 'yıl sürüyor' : null;
  }
}
