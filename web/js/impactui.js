// "Çarpma" sekmesi: Dünya'ya çarpma / yeniden giriş tahmini
//  • Uydular: yörünge bozunmasından tahmini yeniden giriş yılı (manevrasız); seçilince yükseklik-zaman eğrisi
//  • Asteroitler: JPL Sentry sanal çarpıcıları (olasılık, olası yıllar); seçilince N-cisim taraması için Saptırma laboratuvarı
import { fmtReentry, fmtSpan, fmtDate, sentryRows, fmtOdds, ageYears, controlNote, selectSats, CONF_TR, KLASS_TR, SAT_FIELDS } from './impact.js';
import { packOmm } from './gpdata.js';
import { loadHist, histData, histEksik, decayOf } from './decayhist.js';
import { fmt } from './format.js';
import { yazSigdir, guzelAdim } from './linechart.js';
import { hepsiVar } from './arama.js';
import { SAT_GROUPS } from './satlayer.js';
import { $, mk, listeKur } from './uiutil.js';
import { LOC, workerOpts } from './i18n.js';

const DOT = { high: '#34d399', mid: '#f5b93a', low: '#8591a3' };
const KLASS_LONG = { kept: 'yörüngesi korunuyor', free: 'serbestçe bozunuyor', unknown: 'belirsiz' };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
// 2.94e-6 -> "2,94×10⁻⁶" (arayüz dilinin ondalık ayracıyla)
const sci = (x) => { if (!(x > 0)) return '—'; const [m, e] = x.toExponential(2).split('e'); return `${fmt(+m, 2)}×10${+e < 0 ? '⁻' : ''}${String(Math.abs(+e)).replace(/\d/g, (c) => SUP[c])}`; };
const diam = (D, d = 1) => (D == null ? '—' : D >= 1 ? `${fmt(D, d)} km` : `${Math.round(D * 1000)} m`);
const HORIZON = { all: Infinity, d30: 30, y1: 365.25, y5: 5 * 365.25, y25: 25 * 365.25, y100: 100 * 365.25 };
const LIMIT = 80;

export class ImpactUI {
  constructor({ sats, asts, astui, follow }) {
    this.sats = sats; this.asts = asts; this.astui = astui; this.follow = follow;
    this.mode = 'sat'; this.res = null; this.doneFor = null; this.selId = null; this.selAst = null; this.eksik = null; astui.impact = this;      // eksik: son hesapta bulunmayan yardımcı veriler
    this.hook = null;                                                                     // brifing (brifcarpma.js): 'sats' (bozunma hesabı bitti), 'progress', 'asts' (Sentry ya da katalog yenilendi)
    $('#cpGroup').append(...[['all', 'Tüm gruplar'], ...SAT_GROUPS.map((g, i) => [String(i), g.name])].map(([v, t]) => { const o = mk('option', null, t); o.value = v; return o; }));
    document.querySelectorAll('#cpMode button').forEach((b) => b.addEventListener('click', () => { this.mode = b.dataset.m; this.render(); }));
    for (const id of ['#cpGroup', '#cpCtl', '#cpHorizon', '#cpSatQ', '#cpSort', '#cpYear', '#cpAstQ']) $(id).addEventListener(id.endsWith('Q') ? 'input' : 'change', () => this.renderList());
  }
  emit(type, d) { if (this.hook) this.hook(type, d); }
  // ---------------------------------------------------------------- brifingin kullandığı arayüz
  satsReady() { if (!this.res) return false; const omm = this.sats.gp || this.sats.omm; return !!(omm && this.doneFor === omm && this.res.length >= omm.length); }
  // kontrolsüz olabilecek (≥ 10 yıllık, yörüngesi korunmayan) cisimler, yeniden giriş sırasıyla; ve sayılar (panelin varsayılan süzgeciyle aynı)
  // Brifing bunu her karede ister (sahnede seçili uydunun adı; brifcarpma.js aim): 17.000 cisimlik süzgeç masaüstünde 6–10 ms sürdüğü için sonuç saklanır.
  // Yeni hesap (res, groupOf yeni nesne) ya da 1 dk sonra yenilenir: süzgeç yalnız "şimdi"ye göre geçmişte kalanları ayıklar, dakikalar içinde değişmez.
  topSats(n = 6) {
    if (!this.satsReady()) return null;
    const now = Date.now(), m = this.topSatMemo;
    if (m && m.res === this.res && m.g === this.groupOf && m.n === n && now - m.t < 60e3) return m.v;
    const S = selectSats(this.res, { now, ctl: '10', groupOf: (id) => this.groupOf && this.groupOf.get(id) });
    const v = { list: S.sel.slice(0, n), n1: S.n1, n5: S.n5, live: S.live.length };
    this.topSatMemo = { res: this.res, g: this.groupOf, n, t: now, v }; return v;
  }
  // Sentry: çarpma olasılığı en yüksek olanlar (liste yenilenince yeni Map gelir: asteroids.js; o zamana dek saklanır)
  topAsts(n = 6) {
    const A = this.asts; if (!A.sentry || !A.sentry.size) return null;
    const m = this.topAstMemo; if (m && m.src === A.sentry && m.n === n) return m.v;
    const rows = sentryRows(A.sentry), v = { list: [...rows].sort((a, b) => b.ip - a.ip).slice(0, n), all: rows };
    this.topAstMemo = { src: A.sentry, n, v }; return v;
  }
  // sekme açıldığında: geçmiş yörünge özeti (decayhist.js) inince hesap başlar; inemezse yalnız yaş süzgeci kullanılır
  open() {
    // bozunma iş parçacığı hemen kurulur: modülleri ve geçmiş verisi uydu kataloğu gelene dek hazır olsun (geç kurulunca yazılım çiziminde açılışı ~70 sn ölçüldü)
    const w = this.decayWorker(); if (w && !this.warmed) { this.warmed = true; w.postMessage({ cmd: 'warm' }); }
    loadHist().then(() => { this.opened = true; this.render(); });
  }
  // uydu kataloğu yenilendi (app.js sats.onData): sekme daha önce açıldıysa uydu listesi yeni veriyle hesaplanır (aynı katalogsa bir şey yapmaz)
  refresh() { if (this.opened && this.mode === 'sat') this.computeSats(); }
  // Sentry listesi ya da asteroit kataloğu yenilendi (astui.js, asts.onChange: sık çağrılır, yalnız nesne değiştiyse iş yapar)
  refreshAst() {
    const A = this.asts; if (this.astSrc === A.sentry && this.astIdx === A.index) return;
    this.astSrc = A.sentry; this.astIdx = A.index;
    if (this.opened && this.mode === 'ast') this.renderAst();
    this.emit('asts');
  }
  // geçmiş ya da F10.7 dosyası inmediyse tahminler belirgin uzar: dosya artan aralıkla istenir, gelince liste yeniden hesaplanır
  eksikBekle() {
    clearTimeout(this.eksikT); if (!this.eksik || !(this.eksik.gecmis || this.eksik.f107)) { this.eksikAra = 0; return; }
    this.eksikAra = Math.min(30 * 60e3, this.eksikAra ? 2 * this.eksikAra : 65e3);
    this.eksikT = setTimeout(() => loadHist().then(() => {
      const y = histEksik(), e = this.eksik;
      if (e && ((e.gecmis && !y.gecmis) || (e.f107 && !y.f107))) { this.doneFor = null; this.refresh(); } else this.eksikBekle();
    }), this.eksikAra);
  }
  render() {
    document.querySelectorAll('#cpMode button').forEach((b) => b.classList.toggle('on', b.dataset.m === this.mode));
    $('#cpSat').hidden = this.mode !== 'sat'; $('#cpAst').hidden = this.mode !== 'ast';
    if (this.mode === 'sat') this.computeSats(); else this.renderAst();
  }

  // ---------------------------------------------------------------- uydular
  computeSats() {
    const omm = this.sats.gp || this.sats.omm;                                                  // standart GP: SupGP'nin B* değerleri bozunma için güvenilir değil
    if (!omm || !omm.length) { $('#cpSatSum').textContent = 'Uydu verisi henüz yüklenmedi.'; $('#cpSatList').replaceChildren(); return; }
    if (this.doneFor === omm) { this.renderList(); return; }
    this.doneFor = omm; this.res = null; const now = Date.now();
    $('#cpSatList').replaceChildren(); $('#cpSatDet').hidden = true; this.selId = null;                 // eski katalogdan kalan liste ve seçim
    const prog = (i) => { $('#cpSatSum').textContent = `Yörünge bozunması hesaplanıyor… ${i.toLocaleString(LOC)} / ${omm.length.toLocaleString(LOC)}`; this.emit('progress', i / omm.length); };
    const finish = (res, eksik) => { if (this.doneFor !== omm) return; this.res = res; this.eksik = eksik; this.eksikBekle(); this.groupOf = new Map((this.sats.ids || []).map((id, k) => [+id, this.sats.groups[k]])); this.renderList(); this.emit('sats'); };
    prog(0);
    // iş parçacığında (decaywork.js): ana iş parçacığı ve çizim serbest. Sonuç omm sırasıyla gelir; GP kaydı (o) buradaki nesnedir (geri taşınmaz)
    const w = this.decayWorker();
    if (w) {
      const id = (this.decaySeq = (this.decaySeq || 0) + 1);
      this.decayCb = (d) => {
        if (d.id !== id || this.doneFor !== omm) return;
        if (d.type === 'progress') prog(d.i);
        else if (d.type === 'done') { this.decayMs = d.ms; finish(omm.map((o, k) => ({ o, id: +o.NORAD_CAT_ID, ...d.out[k] })), d.eksik); }        // decayMs: iş parçacığındaki süre (ölçüm)
      };
      const p = packOmm(omm, SAT_FIELDS); w.postMessage({ cmd: 'run', id, n: p.n, cols: p.cols, now }, p.transfer);        // sütunlu: yalnız hesabın okuduğu alanlar; sayı sütunları kopyalanmadan
      return;
    }
    // yedek (iş parçacığı yok): eski yol, 12 ms'lik dilimlerle ana iş parçacığında
    const res = []; let i = 0;
    const step = () => {
      if (this.doneFor !== omm) return;
      const t0 = performance.now();
      while (i < omm.length && performance.now() - t0 < 12) { const o = omm[i++]; res.push({ o, id: +o.NORAD_CAT_ID, ...decayOf(o, now, false) }); }
      prog(i);
      if (i < omm.length) setTimeout(step, 0); else finish(res, histEksik());
    };
    step();
  }
  // bozunma iş parçacığı (ilk gerektiğinde kurulur); kurulamazsa ya da hata verirse null: yedek yol
  decayWorker() {
    if (this.dw !== undefined) return this.dw;
    try {
      this.dw = new Worker(new URL('./decaywork.js', import.meta.url), workerOpts());
      this.dw.onmessage = (e) => { if (this.decayCb) this.decayCb(e.data); };
      this.dw.onerror = () => { this.dw.terminate(); this.dw = null; const omm = this.doneFor; this.doneFor = null; if (omm) this.computeSats(); };       // iş parçacığı çöktü: yedek yolla yeniden
    } catch (e) { this.dw = null; }
    return this.dw;
  }
  renderList() { if (this.mode === 'sat') this.renderSatList(); else this.renderAstList(); }
  renderSatList() {
    const omm = this.sats.gp || this.sats.omm;
    if (omm && omm.length && this.doneFor !== omm) { this.computeSats(); return; }                   // katalog yenilendi: eski sonuçla süzme, yeniden hesapla
    if (!this.res || !omm || this.res.length < omm.length) return;                                    // hesap sürüyor
    const now = Date.now(), ctl = $('#cpCtl').value, days = (x) => (x.r.reentryMs - now) / 864e5, ageOf = (x) => ageYears(x.o, now);
    const { sel, live, alive, byHist, minAge, stale, nKept, n1, n5, nHigh } = selectSats(this.res, { now, ctl, group: $('#cpGroup').value, horizonDays: HORIZON[$('#cpHorizon').value], q: $('#cpSatQ').value, groupOf: (id) => this.groupOf.get(id) });
    $('#cpSatSum').innerHTML = `${byHist ? 'Son ~14 ayda <b>hiç yükseltme yapmadan serbestçe alçalan</b> (gözlenen bozunma B*\'la uyumlu)' : minAge > 0 ? `Fırlatmadan ≥ ${minAge} yıl geçmiş, <b>kontrolsüz olabilecek</b>` : 'Tüm aktif katalogda (manevrasız senaryo)'} <b>${live.length.toLocaleString(LOC)}</b> cisim${minAge > 0 || byHist ? ` (katalogda bozunan ${alive.length.toLocaleString(LOC)} cisimden)` : ''} · <b>${n1.toLocaleString(LOC)}</b> tanesi 1 yıl, <b>${n5.toLocaleString(LOC)}</b> tanesi 5 yıl içinde yeniden girer · ${nHigh.toLocaleString(LOC)} cisim çok yüksek yörüngede (bozunma ihmal edilebilir)${nKept ? ` · yaşı yeterli ama son ~14 ayda yörüngesini koruyan ${nKept.toLocaleString(LOC)} cisim elendi` : ''}${this.eksik && this.eksik.gecmis ? ' · <b>geçmiş verisi yüklenemedi</b>: yalnız yaş süzgeci, süreler olduğundan uzun çıkabilir' : ''}${this.eksik && this.eksik.f107 ? ' · <b>Güneş etkinliği tablosu yüklenemedi</b>: ortalama çevrim kullanıldı' : ''}${stale ? ` · ${stale.toLocaleString(LOC)} cismin hesaplanan süresi veri çağından beri dolmuş (veri eski ya da çoktan yeniden girdi)` : ''}`;
    const L = [];
    for (const x of sel.slice(0, LIMIT)) {
      const li = mk('li', 'cp-li' + (x.id === this.selId ? ' on' : '')), left = mk('div'), rem = days(x);
      const ag = ageOf(x);
      left.append(mk('b', null, x.o.OBJECT_NAME), mk('div', 'k small', `perije ${Math.round(x.r.perigeeKm)} km${x.r.ecc > 0.01 ? ` · apoje ${Math.round(x.r.apogeeKm)} km` : ''}${ag != null ? ` · ${Math.round(ag)} yıllık` : ''}${x.h ? ` · geçmiş: ${KLASS_TR[x.h.ctl.klass]}` : ''}${x.r.deep ? (x.r.lunisolar ? ' · Ay–Güneş çekimi dahil' : ' · Ay–Güneş etkisi modelde yok') : ''}`));
      const right = mk('div', 'cp-r'), dot = mk('i', 'cp-dot'); dot.style.background = DOT[x.r.conf] || DOT.low; dot.title = 'güven: ' + (CONF_TR[x.r.conf] || CONF_TR.low);
      right.append(mk('div', null, rem <= 0 ? 'şimdi' : rem < 730 ? fmtDate(x.r.reentryMs) : String(new Date(x.r.reentryMs).getUTCFullYear())), mk('div', 'k small', rem <= 0 ? '—' : fmtSpan(rem) + ' sonra')); right.prepend(dot);
      li.append(left, right); L.push({ li, on: x.id === this.selId, sec: () => this.pickSat(x) });
    }
    if (sel.length > LIMIT) L.push({ li: mk('li', 'k small', `… ve ${(sel.length - LIMIT).toLocaleString(LOC)} tane daha (filtreleyin)`) });
    if (!sel.length) L.push({ li: mk('li', 'k small', 'Bu filtreyle eşleşen cisim yok.') });
    listeKur($('#cpSatList'), L);
  }
  pickSat(x) {
    this.selId = x.id; const i = this.sats.indexOf(x.id); if (i >= 0) this.sats.select(i);
    const { h, r } = decayOf(x.o, Date.now(), true), el = $('#cpSatDet'); el.replaceChildren();
    const rows = [['Tahmini yeniden giriş', fmtReentry(r)], ['Kontrol durumu', controlNote(ageYears(x.o), this.groupOf.get(x.id) === 0)], ['Yörünge', `${Math.round(r.perigeeKm)} × ${Math.round(r.apogeeKm)} km · e ${fmt(r.ecc, 4)}`],
      ['Sürüklenme kaynağı', r.method === 'hist' ? `gözlenen a(t) eğimi (${h.segDays.toFixed(0)} gün)${r.ratio ? ` ile B* birlikte · eğim / B* oranı ${fmt(r.ratio, 2)}` : ''}` : r.method === 'bstar' ? `B* = ${sci(+x.o.BSTAR)}${r.ratio ? ` · gözlenen bozunmayla (MEAN_MOTION_DOT) oran ${fmt(r.ratio, 2)}` : ''}` : 'MEAN_MOTION_DOT (gözlenen bozunma)'], ['Veri çağı (epoch)', fmtDate(r.epochMs)]];
    if (r.deep) rows.splice(1, 0, ['Model sınırı', r.lunisolar ? 'Periyot ≥ 225 dk: perijeyi Ay ve Güneş\'in çekimi değiştirir. Ortalama (yörünge üzerinden) Ay–Güneş ve J2 modeli kullanılır; 1975–2016 arasında yeniden girmiş 464 GTO/HEO cisminde 0,7 yıldan uzun tahminlerin %88\'i gerçeğin 2 katı içindeydi, son aylarda isabet düşer: güven düşük' : 'Periyot ≥ 225 dk: perijeyi Ay ve Güneş\'in çekimi değiştirir; yörünge açıları olmadığından yalnız atmosfer sürüklenmesi hesaplandı, tahmin güvenilmez']);
    if (h) rows.splice(r.deep ? 3 : 2, 0, ['Geçmiş yörünge (CelesTrak, ~' + Math.round(h.spanDays / 30.4) + ' ay)', this.histText(h)]);
    const tb = mk('table', 'tbl'); for (const [k, v] of rows) { const tr = mk('tr'); tr.append(mk('td', 'k', k), mk('td', null, v)); tb.appendChild(tr); } el.appendChild(tb);
    const ser = histData() && histData().seri && histData().seri[x.id];
    const cizilen = [];
    if (ser) { const hc = mk('canvas'); hc.id = 'cpHist'; hc.setAttribute('role', 'img'); hc.setAttribute('aria-label', 'Geçmiş: ortalama irtifa (a − Rₑ) ve gözlenen eğim'); el.append(mk('div', 'k small', 'Geçmiş: ortalama irtifa (a − Rₑ) ve gözlenen eğim'), hc); cizilen.push([hc, () => this.drawHist(hc, ser, h)]); }
    el.append(mk('div', 'k small', 'Tahmin: perije (sarı) ve apoje (mavi) yüksekliği'));
    const cv = mk('canvas'); cv.id = 'cpChart'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Tahmin: perije (sarı) ve apoje (mavi) yüksekliği'); el.appendChild(cv); cizilen.push([cv, () => this.drawCurve(cv, r)]);
    const act = mk('div', 'daterow'), b = mk('button', 'sm', 'Kamerayla izle'); b.addEventListener('click', () => this.follow(x.id)); act.appendChild(b); el.appendChild(act);
    el.hidden = false;
    // kart görünür olduktan sonra gerçek genişlikte çizilir; genişlik değişince (telefon dönünce) yeniden (gözlemci tuvalle birlikte bırakılır)
    for (const [c, ciz] of cizilen) if (window.ResizeObserver) { let w0 = -1; new ResizeObserver(() => { if (c.clientWidth !== w0) { w0 = c.clientWidth; ciz(); } }).observe(c); } else ciz();
    this.renderSatList();
  }
  histText(h) {
    const c = h.ctl, last = h.lastBoostMs ? `son yükseltme ${fmtDate(h.lastBoostMs)}` : 'yükseltme yok', slope = h.slopeKmDay ? `${fmt(-h.slopeKmDay * 365.25, 1)} km/yıl alçalma` : 'ölçülebilir eğim yok';
    const exp = h.expKmDay > 0 ? ` (B*'tan beklenen ${fmt(h.expKmDay * 365.25, 1)})` : '';
    return `${h.boostCount} manevra · ${last} · ${slope}${exp} → ${KLASS_LONG[c.klass]} (${c.neden})`;
  }
  tuval(cv, H) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || 320; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = '10px "Roboto Mono", monospace'; return { g, W };
  }
  // a(t) geçmişi: dikey eksen irtifa (a − Rₑ); kesikli çizgi Theil–Sen eğimi, yalnız hesaplandığı son serbest bölüm boyunca (h.segDays). Örnek olmayan aralık
  // (üç örnekleme adımından uzun) çizgiyle doldurulmaz: soluk noktalı bağ, "veri yok" demektir
  drawHist(cv, ser, h, meta = histData().meta) {
    const H = 120, { g, W } = this.tuval(cv, H), ax = meta.eksen, pts = []; ser.forEach((a, k) => { if (a != null) pts.push([ax[k], a - 6378.135]); });
    if (pts.length < 2) return;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0], ys = pts.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), pad = Math.max(0.5, (hi - lo) * 0.15), L = 50, B = 16, R = 8, Tp = 8, bos = 3 * (meta.adimGun || 7);
    const X = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R), Y = (y) => Tp + (1 - (y - (lo - pad)) / (hi - lo + 2 * pad)) * (H - Tp - B), d = hi - lo < 3 ? 1 : 0;
    g.fillStyle = '#8591a3'; g.fillText(fmt(hi, d) + ' km', 2, Y(hi) + 3); if (Y(lo) - Y(hi) > 11) g.fillText(fmt(lo, d) + ' km', 2, Y(lo) + 3);
    g.fillText('0', L, H - 3); yazSigdir(g, `${fmt(t1 - t0, 0)} gün`, W, H - 3, W - R + 2);
    const kes = pts.map((p, k) => k > 0 && p[0] - pts[k - 1][0] > bos);
    g.strokeStyle = 'rgba(133,145,163,.6)'; g.lineWidth = 1; g.setLineDash([1, 4]); g.beginPath(); pts.forEach((p, k) => { if (kes[k]) { g.moveTo(X(pts[k - 1][0]), Y(pts[k - 1][1])); g.lineTo(X(p[0]), Y(p[1])); } }); g.stroke(); g.setLineDash([]);
    g.strokeStyle = g.fillStyle = '#ffd166'; g.lineWidth = 1.5; g.beginPath(); pts.forEach((p, k) => (k && !kes[k] ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke();
    pts.forEach((p, k) => { if ((!k || kes[k]) && (k + 1 >= pts.length || kes[k + 1])) { g.beginPath(); g.arc(X(p[0]), Y(p[1]), 1.5, 0, 7); g.fill(); } });      // iki boşluk arasında tek örnek
    if (h && h.slopeKmDay) {
      const s0 = Math.max(t0, t1 - (h.segDays || t1 - t0)), S = pts.filter((p) => p[0] >= s0), fark = S.map((p) => p[1] - h.slopeKmDay * (p[0] - t1)).sort((a, b) => a - b), son = fark[fark.length >> 1];       // Theil–Sen: kesişim, artıkların ortancası
      g.save(); g.beginPath(); g.rect(L, 0, W - L, H - B + 2); g.clip(); g.strokeStyle = '#5ee7ff'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(s0), Y(son + h.slopeKmDay * (s0 - t1))); g.lineTo(X(t1), Y(son)); g.stroke(); g.restore(); g.setLineDash([]);
    }
  }
  drawCurve(cv, r) {
    const H = 150, { g, W } = this.tuval(cv, H);
    const C = r.curve; if (!C || C.length < 2) return;
    const tmax = C[C.length - 1][0], useY = tmax > 400, T = (d) => (useY ? d / 365.25 : d), unit = useY ? 'yıl' : 'gün';
    const hs = C.flatMap((c) => [c[1], c[2]]), hmax = Math.ceil(Math.max(...hs) / 50) * 50 + 20, hmin = 100, B = 20, R = 8, Tp = 8, adim = guzelAdim(hmax - hmin, 5).adim, ek = [];
    for (let h = Math.ceil(hmin / adim) * adim; h <= hmax; h += adim) ek.push(h);
    const L = Math.max(...ek.map((h) => g.measureText(fmt(h, 0) + ' km').width)) + 8;
    const X = (d) => L + (T(d) / T(tmax || 1)) * (W - L - R), Y = (h) => Tp + (1 - (h - hmin) / (hmax - hmin)) * (H - Tp - B);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.fillStyle = '#8591a3'; g.lineWidth = 1;
    for (const h of ek) { g.beginPath(); g.moveTo(L, Y(h)); g.lineTo(W - R, Y(h)); g.stroke(); g.fillText(fmt(h, 0) + ' km', 2, Math.max(9, Y(h) + 3)); }
    g.fillText('0', L, H - 6); yazSigdir(g, `${fmt(T(tmax), T(tmax) < 10 ? 1 : 0)} ${unit}`, W, H - 6, W - R + 2);
    g.strokeStyle = '#f87171'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(120)); g.lineTo(W - R, Y(120)); g.stroke(); g.setLineDash([]); g.fillStyle = '#f87171'; g.fillText('120 km · yeniden giriş', L + 4, Y(120) - 4);
    const line = (idx, col) => { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); C.forEach((c, k) => { const x = X(c[0]), y = Y(c[idx]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    if (r.ecc > 0.005) line(2, '#5ee7ff'); line(1, '#ffd166');
  }

  // ---------------------------------------------------------------- asteroitler
  renderAst() {
    const A = this.asts;
    if (!A.sentry || !A.sentry.size) { $('#cpAstSum').textContent = 'Sentry verisi henüz yüklenmedi.'; $('#cpAstList').replaceChildren(); this.astRows = null; return; }
    this.astRows = sentryRows(A.sentry); this.renderAstList();
    if (this.selAst != null) this.renderAstDet();                                          // açık kart da yeni veriyle (düğmeleri katalog gelince açılır)
  }
  // canlı katmandaki sıra no; asteroit kataloğu henüz inmediyse ya da inemediyse (Sentry ayrı indirilir) null
  astIndex(des) { const m = this.asts.index; return m ? m.get(des) ?? null : null; }
  renderAstList() {
    const rows = this.astRows; if (!rows) return;
    const lim = +$('#cpYear').value, sort = $('#cpSort').value, q = $('#cpAstQ').value.trim();
    const label = (d) => { const i = this.astIndex(d.des); return i != null ? this.asts.label(i) : d.des; };
    const sel = rows.filter((d) => (d.y0 == null || d.y0 <= lim) && (!q || hepsiVar(label(d), q)));
    sel.sort(sort === 'ip' ? (a, b) => b.ip - a.ip : sort === 'ps' ? (a, b) => b.ps - a.ps : (a, b) => (a.y0 ?? 9999) - (b.y0 ?? 9999) || b.ip - a.ip);
    const t1 = rows.filter((d) => +d.ts >= 1).length, high = rows.filter((d) => d.ip >= 1e-3).length;
    $('#cpAstSum').innerHTML = `JPL Sentry'de <b>${rows.length.toLocaleString(LOC)}</b> asteroit için sıfır olmayan çarpma olasılığı var · olasılığı ≥ 1/1000 olan: <b>${high}</b> · Torino ≥ 1: <b>${t1}</b>. <b>Kesin çarpacağı bilinen asteroit yok</b>; bunlar yörünge belirsizliğinden doğan olasılıklardır.`;
    const L = [];
    for (const d of sel.slice(0, LIMIT)) {
      const li = mk('li', 'cp-li' + (d.des === this.selAst ? ' on' : '')), left = mk('div'), right = mk('div', 'cp-r');
      left.append(mk('b', null, label(d)), mk('div', 'k small', `${d.y0 === d.y1 ? d.y0 : d.y0 + '–' + d.y1} · Ø ${diam(d.D)} · ${d.n} sanal çarpıcı`));
      right.append(mk('div', null, fmtOdds(d.ip)), mk('div', 'k small', [d.inYears == null ? null : d.inYears === 0 ? 'bu yıl' : `${`${d.inYears} yıl`} sonra`, `Palermo ${fmt(d.ps, 1)}`, +d.ts >= 1 ? `Torino ${d.ts}` : null].filter(Boolean).join(' · ')));
      li.append(left, right); L.push({ li, on: d.des === this.selAst, sec: () => this.pickAst(d) });
    }
    if (sel.length > LIMIT) L.push({ li: mk('li', 'k small', `… ve ${(sel.length - LIMIT).toLocaleString(LOC)} tane daha (filtreleyin)`) });
    if (!sel.length) L.push({ li: mk('li', 'k small', 'Bu filtreyle eşleşen asteroit yok.') });
    listeKur($('#cpAstList'), L);
  }
  pickAst(d) {
    this.selAst = d.des; const i = this.astIndex(d.des); if (i != null) this.asts.select(i);
    this.renderAstDet(); this.renderAstList();
  }
  // seçili asteroidin kartı; Sentry listesinden çıkmışsa kapanır
  renderAstDet() {
    const d = (this.astRows || []).find((q) => q.des === this.selAst), el = $('#cpAstDet'); el.replaceChildren();
    if (!d) { this.selAst = null; el.hidden = true; return; }
    const rows = [['Olası çarpma yılı', d.y0 === d.y1 ? String(d.y0) : `${d.y0} – ${d.y1}`], ['Toplam çarpma olasılığı', `${sci(d.ip)}  (${fmtOdds(d.ip)})`],
      ['Palermo / Torino', `${fmt(d.ps, 2)} / ${d.ts ?? '— (100 yıldan uzak: ölçek uygulanmaz)'}`], ['Çap (tahmini)', diam(d.D, 2)], ['Dünya\'ya varış hızı (v∞)', `${fmt(+d.vinf, 1)} km/s`],
      ['Son gözlem', d.last_obs || '—']];
    const tb = mk('table', 'tbl'); for (const [k, v] of rows) { const tr = mk('tr'); tr.append(mk('td', 'k', k), mk('td', null, v)); tb.appendChild(tr); } el.appendChild(tb);
    const note = mk('p', 'note', 'Yıl aralığı, Sentry\'nin yörünge belirsizliği içindeki sanal çarpıcılarının (olası yörüngelerinin) Dünya\'ya çarpabileceği yıllardır. Olasılık, bunların toplamıdır. Gözlem arttıkça çoğu kez sıfıra iner.'); el.appendChild(note);
    const act = mk('div', 'daterow');
    if (this.astIndex(d.des) != null) {
      // sıra numarası tıklama anında bulunur (katalog yenilenince kayar); cisim katalogdan çıktıysa kart bunu söyleyerek yeniden çizilir
      const dug = (ad, is) => { const b = mk('button', 'sm', ad); b.addEventListener('click', () => { const i = this.astIndex(d.des); if (i != null) is(i); else this.renderAstDet(); }); return b; };
      act.append(dug('Haritada izle', (i) => this.astui.follow(i)), dug('Laboratuvarda dene (N-cisim taraması)', (i) => this.astui.openLab(i, { hypo: true })));        // sanal çarpıcı: "çarpacak olsaydı" senaryosuyla başlar
    } else act.appendChild(mk('span', 'k small', 'Bu asteroit canlı katmanda yok (çok sönük/kısa yay).'));
    el.appendChild(act); el.hidden = false;
  }
}
