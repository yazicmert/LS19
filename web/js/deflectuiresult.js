// Asteroit saptırma paneli, 4. adım (DeflectUI'ye karıştırılır): yargı, ölçek, belirsizlik, sonraki geçişler, ayrıntı tablosu ve grafikler.
import { R_E } from './deflect.js';
import { fmt } from './format.js';
import { $, mk } from './uiutil.js';
import { t as tr } from './i18n.js';
import { massSigma, diamSigma, dvSigma, carpmaOlasiligi, BETA_SIG } from './uncert.js';
import { sig, kmText, distText, dateLong, etToISO, verdictOf, needText, DIRS, uncertText, disruptionOf, laterRows, passText, kgSayi, not3b } from './labtext.js';
import { prepTuval } from './deflectuidraw.js';
import { drawBplane } from './deflectuibplane.js';
import { drawSweep } from './deflectuisweep.js';

const hucre = (cls, yazi) => mk('td', cls, yazi);
// çarpıcı satırları: araç, parçalanma ölçütü, doğrusal tahmin; öteki yöntemlerde yalnız araç
function aracSatiri(r, p) {
  if (p.method === 'kinetic') return ['Çarpıcı', `${fmt(p.m, 0)} kg · ${fmt(p.U, 2)} km/s · β ${fmt(p.beta, 2)} · momentum ${sig(p.m * p.U * 1000, 3)} kg·m/s`];
  if (p.method === 'tractor') return ['Çekim traktörü', `${fmt(p.gm, 0)} kg · ${fmt(p.gk, 1)} yarıçap (${fmt(p.gk * p.R, 0)} m) · F ${sig(r.Fn, 3)} N × ${fmt(p.days, 0)} gün`];
  return ['Sürekli kuvvet', `${sig(r.Fn, 3)} N × ${fmt(p.days, 0)} gün · toplam itme ${sig(r.Fn * p.days * 86400, 3)} N·s`];
}
function parcalanmaSatiri(r, p) {
  const q = disruptionOf(p.m, p.U, r.M, p.D, p.rho);
  return ['Parçalanma (Q / Q*_D)', `${sig(q.Q, 2)} / ${sig(q.Qs, 2)} J/kg (%${fmt(100 * q.ratio, q.ratio < 0.1 ? 1 : 0)})`, q.kind === 'ok' ? '' : 'hl'];
}
const isaretli = (x, birim) => `${x >= 0 ? '+' : ''}${sig(x, 3)} ${birim}`;
function gecisSatirlari(r) {
  const sonra = r.after, S = [];
  if (r.dtCa != null) S.push(['Geçiş anındaki kayma', `${fmt(r.dtCa, 1)} s`]);
  S.push(['Yakalama yarıçapı bE', `${kmText(r.b0.bE)} (v∞ ${fmt(r.b0.vinf, 2)} km/s, çekim odaklaması dahil)`]);
  S.push(['En yakın geçiş', `${distText(r.b0.rp)} → ${sonra ? distText(sonra.rp) : '—'}${sonra && sonra.impact ? ' — ÇARPMA' : ''}`]);
  return S;
}
// ayrıntı tablosunun satırları: [ad, değer, sınıf]
function sonucSatirlari(r, p) {
  const dB = Math.hypot(r.dXi, r.dZeta), kinetik = p.method === 'kinetic';
  return [
    ['Yakın geçiş', `${etToISO(r.ca.et)} UTC · ${distText(r.ca.dist)}`],
    ['İtki anı / önceden uyarı', `${etToISO(r.ca.et - r.leadDays * 86400, false)} · ${fmt(r.leadDays, 0)} gün (${fmt(r.leadDays / 365.25, 2)} yıl)`],
    ['Asteroit kütlesi', `${kgSayi(r.M, 2)} kg`],
    aracSatiri(r, p),
    ...(kinetik ? [parcalanmaSatiri(r, p)] : []),
    ['Hız değişimi Δv', `${sig(r.dvMps * 1000, 3)} mm/s (${tr(DIRS[p.dir])})`],
    ['Yarı büyük eksen / periyot', `${isaretli(r.orbit.da, 'km')} / ${isaretli(r.orbit.dP, 's')}`],
    ['B-düzleminde kayma |ΔB|', `${kmText(dB)} = ${sig(dB / R_E, 3)} R⊕`, 'hl'],
    ['  Δζ (zamanlama) / Δξ', `${fmt(r.dZeta, 1)} / ${fmt(r.dXi, 1)} km`],
    ...(kinetik ? [['  doğrusal tahmin (STM)', `${fmt(Math.hypot(r.lin.dXi, r.lin.dZeta), 1)} km`]] : []),
    ...gecisSatirlari(r),
  ];
}
function gecisHucresi(g) {
  const td = hucre('num', passText(g));
  if (g && g.impact) td.classList.add('bad');
  return td;
}

export class DeflectResult {
  clearResult() {
    this.mc = null;
    for (const id of ['#dfResult', '#dfRunning', '#dfStale']) $(id).hidden = true;
    $('#dfOut').replaceChildren(); this.clearCharts();
  }
  renderResult() {
    const r = this.result, p = this.lastP, v = verdictOf(r, p);
    $('#dfRunning').hidden = true; $('#dfResult').hidden = false; $('#dfStale').hidden = !this.stale; $('#df3d').disabled = false;
    this.verdict = v; $('#dfVerdict').className = 'verdict ' + v.kind;
    $('#dfVT').textContent = v.title; $('#dfVD').textContent = v.detail;
    this.renderGauge(v);
    $('#dfNeed').textContent = needText(r, p); $('#df3dNote').textContent = not3b(r, p.hypo);
    this.renderDisrupt(r, p);
    this.renderUnc();
    this.renderLater();
    this.renderTable();
    this.drawCharts();
  }
  // kaymanın yakalama yarıçapına oranı (yalnız "çarpacak olsaydı" senaryosunda, asteroit parçalanmıyorsa)
  renderGauge(v) {
    const g = $('#dfGauge'), olcek = v.hypo && !v.parcalanir; g.hidden = !olcek; $('#dfGaugeTxt').textContent = '';
    if (!olcek) return;
    const max = Math.max(1.25, v.ratio * 1.08);
    g.style.setProperty('--fill', String(Math.min(1, v.ratio / max))); g.style.setProperty('--mark', String(1 / max));
    $('#dfGaugeTxt').textContent = `Kayma ${kmText(v.dB)} · gereken (yakalama yarıçapı) ${kmText(v.bE)}`;
  }
  renderDisrupt(r, p) {
    const q = p.method === 'kinetic' ? disruptionOf(p.m, p.U, r.M, p.D, p.rho) : null, kutu = $('#dfDisrupt');
    kutu.hidden = !q || q.kind === 'ok'; if (!q) return;
    const kotu = q.kind === 'bad';
    kutu.className = 'unc ' + (kotu ? 'bad' : 'warn');
    $('#dfDT').textContent = kotu ? 'Parçalanma ölçütü' : 'Parçalanma riski'; $('#dfDD').textContent = q.olcu || q.text;
  }
  // belirsizlik: kütle ve β (log-normal) + yörünge kovaryansı (B-düzlemi) → çarpma olasılığı (uncert.js)
  renderUnc() {
    const r = this.result, p = this.lastP;
    const msrc = p.elleKutle ? { D: p.D, Dmeasured: true } : (this.target.msrc || {});
    const sM = massSigma(msrc), sBeta = BETA_SIG, sDv = dvSigma(p.method, sM, sBeta, diamSigma(msrc)), SB = p.hypo ? null : r.SB || null;
    const mc = carpmaOlasiligi({ n0: p.hypo ? [0, 0] : [r.b0.xi, r.b0.zeta], shift: [r.dXi, r.dZeta], bE: r.b0.bE, sDv, SB });
    this.mc = { ...mc, sDv, SB };
    this.unc = uncertText(mc, { hypo: p.hypo, sM, sBeta, sDv, method: p.method, SB, dvReqMps: r.dvReqMps, M: r.M, p, parcalanir: !!(this.verdict && this.verdict.parcalanir) });
    const box = $('#dfUnc'); box.hidden = false; box.className = 'unc ' + this.unc.kind;
    $('#dfUT').textContent = this.unc.title;
    $('#dfUD').replaceChildren(...this.unc.detail.flatMap((t, k) => (k ? [' ', mk('span', null, t)] : [mk('span', null, t)])));
  }
  // sonraki geçişler (gerçek yörünge senaryosu): nominal ve saptırılmış yörünge geçişten sonra tümlenir
  renderLater() {
    const lt = this.result.later, box = $('#dfLaterBox');
    box.hidden = !!this.lastP.hypo || !lt; if (box.hidden) return;
    const rows = laterRows(lt), kalan = laterRows(lt, Infinity).length - rows.length;
    const satir = (...td) => { const s = mk('tr'); s.append(...td); return s; };
    const satirlar = rows.map((x) => satir(hucre(null, dateLong(x.et)), gecisHucresi(x.n), gecisHucresi(x.d)));
    if (!rows.length) satirlar.push(satir(hucre('dim', 'Bu aralıkta 0,05 AB\'den yakın başka geçiş yok'), mk('td'), mk('td')));
    $('#dfLater tbody').replaceChildren(...satirlar);
    $('#dfLaterNote').textContent = `${kalan > 0 ? `${tr('Tabloda yer almayan geçiş sayısı: {0}.', kalan)} ` : ''}${tr(`Yakın geçişten ${dateLong(lt.etEnd)} tarihine dek (0,05 AB'den yakın geçişler). Büyük bir yakın geçiş yörüngeyi değiştirir: küçük bir kayma bile sonraki geçişleri binlerce km oynatabilir. Daha uzak geçişler kaotik bölgededir; belirsizlikle birlikte okunmalıdır.`)}`;
  }
  renderTable() {
    const tb = mk('table', 'tbl');
    for (const [k, v, cls] of sonucSatirlari(this.result, this.lastP)) {
      const satir = mk('tr'); if (cls) satir.className = cls;
      satir.append(hucre(null, k), hucre('num', v)); tb.appendChild(satir);
    }
    $('#dfOut').replaceChildren(tb);
  }

  // ---------------------------------------------------------------- grafikler
  clearCharts() { for (const id of ['#dfBplane', '#dfSweep']) { const c = $(id); c.getContext('2d').clearRect(0, 0, c.width, c.height); } }
  drawCharts() { this.drawBplane(); this.drawSweep(); }
  drawBplane() {
    const P = this.result && prepTuval($('#dfBplane'));
    if (P) drawBplane(P, this.result, this.lastP, this.mc);
  }
  drawSweep() {
    const P = this.result && this.result.sweep.length && prepTuval($('#dfSweep'));
    if (P) drawSweep(P, this.result, this.lastP);
  }
}
