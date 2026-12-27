// Asteroit saptırma denemelerinin geçmişi (DeflectUI'ye karıştırılır): tablo, tarayıcıda saklama, CSV.
import { $, mk } from './uiutil.js';
import { isEn } from './i18n.js';
import { dateLong, howText, leadText, kmText, stateFromLink, linkFromState, historyRow, historyCsv } from './labtext.js';

const HIST_KEY = 'ls19.dfHist', HIST_MAX = 30;
export function loadHist() {
  try {
    const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]');
    return Array.isArray(a) ? a.filter((h) => h && h.link && Number.isFinite(h.caEt)) : [];
  } catch (e) { return []; }
}
function saveHist(a) {
  try { localStorage.setItem(HIST_KEY, JSON.stringify(a)); } catch (e) { /* özel pencere ya da kota: geçmiş yalnız bu oturumda kalır */ }
}
function howCell(h) {
  const td = mk('td', null, howText(h));
  if (h.hypo) td.append(' · ', mk('span', 'k', 'çarpacak olsaydı'));
  return td;
}

export class DeflectHistory {
  bindGecmis() {
    $('#dfHistCsv').addEventListener('click', () => this.downloadCsv());
    $('#dfHistClear').addEventListener('click', () => { this.hist = []; saveHist(this.hist); this.renderHist(); });
  }
  remember(st) {
    const o = linkFromState(st), qs = this.resLink = String(new URLSearchParams(o));
    const row = historyRow(this.result, this.lastP, this.target, qs);
    this.hist = [row, ...this.hist.filter((h) => h.link !== qs)].slice(0, HIST_MAX); saveHist(this.hist);
    this.writeUrl(o); this.renderHist();
  }
  renderHist() {
    const n = this.hist.length;
    $('#dfHist').hidden = !n; $('#dfHistN').textContent = n ? `(${n})` : '';
    $('#dfHistTbl tbody').replaceChildren(...this.hist.map((h) => this.denemeSatiri(h)));
  }
  denemeSatiri(h) {
    const satir = mk('tr', 'hrow ' + h.kind); satir.tabIndex = 0; satir.title = 'Bu denemeyi yeniden kur';
    satir.append(mk('td', null, `${h.name} · ${dateLong(h.caEt)}`), howCell(h), mk('td', 'num', leadText(h.leadDays)),
      mk('td', 'num', `${kmText(h.shiftKm)} / ${kmText(h.bEKm)}`), mk('td', 'res', h.title));
    const go = () => { const L = stateFromLink(new URLSearchParams(h.link)); if (L) this.applyLink(L); };
    satir.addEventListener('click', go);
    satir.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(); } });
    return satir;
  }
  downloadCsv() {
    if (!this.hist.length) return;
    const rows = this.hist.map((h) => ({ ...h, link: this.linkUrl(h.link) })), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', historyCsv(rows)], { type: 'text/csv;charset=utf-8' }));
    a.download = isEn ? 'ls19_deflection_runs.csv' : 'ls19_saptirma_denemeleri.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
