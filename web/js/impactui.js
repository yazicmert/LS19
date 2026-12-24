// "Çarpma" sekmesi: Dünya'ya çarpma / yeniden giriş tahmini
//  • Uydular: yörünge bozunmasından tahmini yeniden giriş yılı (manevrasız); seçilince yükseklik-zaman eğrisi
//  • Asteroitler: JPL Sentry sanal çarpıcıları (olasılık, olası yıllar); seçilince N-cisim taraması için Saptırma laboratuvarı
import { fmtReentry, fmtSpan, fmtDate, sentryRows, fmtOdds, fmtDiam, fmtVinf, fmtGozlem, asteroitAdi, ageYears, controlNote, selectSats, CONF_TR, KLASS_TR, SAT_FIELDS } from './impact.js';
import { packOmm } from './gpdata.js';
import { loadHist, histData, histEksik, decayOf } from './decayhist.js';
import { fmt, eskiMi } from './format.js';
import { hepsiVar } from './arama.js';
import { SAT_GROUPS } from './satlayer.js';
import { $, mk, listeKur } from './uiutil.js';
import { LOC, workerOpts, t } from './i18n.js';

const DOT = { high: '#34d399', mid: '#f5b93a', low: '#8591a3' };
const KLASS_LONG = { kept: 'yörüngesi korunuyor', free: 'serbestçe bozunuyor', unknown: 'belirsiz' };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
// 2.94e-6 -> "2,94×10⁻⁶" (arayüz dilinin ondalık ayracıyla)
const sci = (x) => { if (!(x > 0)) return '—'; const [m, e] = x.toExponential(2).split('e'); return `${fmt(+m, 2)}×10${+e < 0 ? '⁻' : ''}${String(Math.abs(+e)).replace(/\d/g, (c) => SUP[c])}`; };
const SINIF = { R: 'roket gövdesi', D: 'enkaz', P: 'yük' };
const HORIZON = { all: Infinity, d30: 30, y1: 365.25, y5: 5 * 365.25, y25: 25 * 365.25, y100: 100 * 365.25 };
const LIMIT = 80;
const say = (n, bir, cok) => (n === 1 ? t(bir) : t(cok, fmt(n, 0)));                       // İngilizcede tekil ayrı ("1 manoeuvre")
// dikey eksen: 0'dan başlayan yuvarlak adımlar (en çok 5 aralık); 3.000 km'den büyük yörüngede logaritmik (yeniden girişi belirleyen perije alt kenara yapışmasın)
export function yukseklikEkseni(hmin, hmax) {
  if (hmax > 3000) return { log: true, isaret: [100, 300, 1000, 3000, 10000, 30000, 100000].filter((h) => h >= hmin && h <= hmax) };
  const adim = [50, 100, 200, 500, 1000].find((a) => hmax / a <= 5) || 1000, isaret = []; for (let h = Math.ceil(hmin / adim) * adim; h <= hmax; h += adim) isaret.push(h);
  return { log: false, isaret };
}
// a(t) dilimleri: iki örnek adımından uzun boşlukta çizgi kopar. noktalar [gün, km][]
export function dilimle(pts, adimGun = 7) { const D = []; pts.forEach((p, k) => { if (!k || p[0] - pts[k - 1][0] > 2 * adimGun + 0.5) D.push([]); D[D.length - 1].push(p); }); return D; }
// uçlardaki tarih: 2 yıldan kısa eksende gün, uzunda yıl
const ucTarih = (ms, gun) => (gun < 730 ? fmtDate(ms) : String(new Date(ms).getUTCFullYear()));

export class ImpactUI {
  constructor({ sats, asts, astui, follow }) {
    this.sats = sats; this.asts = asts; this.astui = astui; this.follow = follow;
    this.mode = 'sat'; this.res = null; this.doneFor = null; this.selId = null; this.selAst = null; this.eksik = null; astui.impact = this;      // eksik: son hesapta bulunmayan yardımcı veriler
    this.hook = null;                                                                     // brifing (brifcarpma.js): 'sats' (bozunma hesabı bitti), 'progress', 'asts' (Sentry ya da katalog yenilendi)
    $('#cpGroup').append(...[['all', 'Tüm gruplar'], ...SAT_GROUPS.map((g, i) => [String(i), g.name])].map(([v, t]) => { const o = mk('option', null, t); o.value = v; return o; }));
    document.querySelectorAll('#cpMode button').forEach((b) => b.addEventListener('click', () => { this.mode = b.dataset.m; this.render(); }));
    for (const id of ['#cpGroup', '#cpCtl', '#cpHorizon', '#cpSatQ', '#cpSort', '#cpYear', '#cpAstQ']) $(id).addEventListener(id.endsWith('Q') ? 'input' : 'change', () => this.renderList());
    window.addEventListener('resize', () => { if (this.cizim && !$('#cpSatDet').hidden) this.cizim(); });          // tuval genişliği pencereyle değişir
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
  // liste neden boş: veri daha gelmedi mi, alınamadı mı (updater.js 10 dakikada bir yeniden dener)
  yokNeden(tur) {
    if (tur === 'ast') return this.asts.sentryHata ? 'Sentry verisi alınamadı; 10 dakikada bir yeniden denenir.' : 'Sentry verisi henüz yüklenmedi.';
    return this.sats.hata ? 'Uydu verisi alınamadı; 10 dakikada bir yeniden denenir.' : 'Uydu verisi henüz yüklenmedi.';
  }
  // bir yükleme turu bitti (app.js updater.onChange): boş listenin nedeni değişmiş olabilir
  yuklemeBitti() {
    const sat = !(this.sats.gp || this.sats.omm || []).length, ast = !(this.asts.sentry && this.asts.sentry.size);
    if (this.opened && (this.mode === 'sat' ? sat : ast)) this.render();
    if (sat) this.emit('sats'); if (ast) this.emit('asts');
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
    if (!omm || !omm.length) { $('#cpSatSum').textContent = this.yokNeden('sat'); $('#cpSatList').replaceChildren(); return; }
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
    const B = (n) => `<b>${fmt(n, 0)}</b>`, src = this.sats.src, kat = src && src.t > 0 ? src.t - 1000 * (src.yas || 0) : null;
    $('#cpSatSum').innerHTML = [
      (byHist ? t('Son ~14 ayda hiç yükseltme yapmadan serbestçe alçalan {0} cisim (gözlenen bozunma B*\'la uyumlu)', B(live.length)) : minAge > 0 ? t('Fırlatmadan ≥ {0} yıl geçmiş, kontrolsüz olabilecek {1} cisim', minAge, B(live.length))
        : t('Tüm etkin katalogda {0} cisim (manevrasız senaryo)', B(live.length))) + (minAge > 0 || byHist ? ' ' + t('(katalogda bozunan {0} cisimden)', fmt(alive.length, 0)) : ''),
      t('{0} tanesi 1 yıl, {1} tanesi 5 yıl içinde yeniden girer', B(n1), B(n5)), t('{0} cisim çok yüksek yörüngede (bozunma ihmal edilebilir)', fmt(nHigh, 0)),
      nKept ? t('yaşı yeterli ama son ~14 ayda yörüngesini koruyan {0} cisim elendi', fmt(nKept, 0)) : '',
      this.eksik && this.eksik.gecmis ? `<b>${t('geçmiş verisi yüklenemedi: yalnız yaş süzgeci, süreler olduğundan uzun çıkabilir')}</b>` : '',
      this.eksik && this.eksik.f107 ? `<b>${t('Güneş etkinliği tablosu yüklenemedi: ortalama çevrim kullanıldı')}</b>` : '',
      stale ? t('{0} cismin hesaplanan süresi veri çağından beri dolmuş (veri eski ya da çoktan yeniden girdi)', fmt(stale, 0)) : '',
      kat ? `<span class="${eskiMi(kat) ? 'veri-eski' : ''}">${t('CelesTrak kataloğu: {0}', fmtDate(kat))}</span>` : ''].filter(Boolean).join(' · ');
    const L = [];
    for (const x of sel.slice(0, LIMIT)) {
      const li = mk('li', 'cp-li' + (x.id === this.selId ? ' on' : '')), left = mk('div'), rem = days(x);
      const ag = ageOf(x);
      const alt = [t('perije {0} km', fmt(x.r.perigeeKm, 0)), x.r.ecc > 0.01 ? t('apoje {0} km', fmt(x.r.apogeeKm, 0)) : '', ag != null ? say(Math.round(ag), '1 yıllık', '{0} yıllık') : '', x.h ? t('geçmiş: {0}', t(KLASS_TR[x.h.ctl.klass])) : '',
        x.r.deep ? t(x.r.lunisolar ? 'Ay–Güneş çekimi dahil' : 'Ay–Güneş etkisi modelde yok') : '', t('güven: {0}', t(CONF_TR[x.r.conf] || CONF_TR.low))];          // güven yalnız nokta rengiyle değil, yazıyla da
      left.append(mk('b', null, x.o.OBJECT_NAME), mk('div', 'k small', alt.filter(Boolean).join(' · ')));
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
    const rows = [['Tahmini yeniden giriş', fmtReentry(r)], ['Kontrol durumu', controlNote(ageYears(x.o), this.groupOf.get(x.id) === 0)], ['Yörünge', `${fmt(r.perigeeKm, 0)} × ${fmt(r.apogeeKm, 0)} km · e ${fmt(r.ecc, 4)}`],
      ['Sürüklenme kaynağı', r.method === 'hist' ? `gözlenen a(t) eğimi (${h.segDays.toFixed(0)} gün)${r.ratio ? ` ile B* birlikte · bugünkü yörüngeye indirgenince eğim / B* oranı ${fmt(r.ratio, 2)}` : ''}` : r.method === 'bstar' ? `B* = ${sci(+x.o.BSTAR)}${r.ratio ? ` · gözlenen bozunmayla (MEAN_MOTION_DOT) oran ${fmt(r.ratio, 2)}` : ''}` : r.method === 'prior' ? `veri yok (B* ≤ 0): sınıfın (${SINIF[r.klass]}) tipik B* değeri` : r.method === 'ndot' ? 'MEAN_MOTION_DOT (gözlenen bozunma)' : '—'], ['Veri çağı (epoch)', fmtDate(r.epochMs)]];
    if (r.deep) rows.splice(1, 0, ['Model sınırı', r.lunisolar ? 'Periyot ≥ 225 dk: perijeyi Ay ve Güneş\'in çekimi değiştirir. Ortalama (yörünge üzerinden) Ay–Güneş ve J2 modeli kullanılır; 1975–2016 arasında yeniden girmiş 437 GTO/HEO cisminde 0,7 yıldan uzun tahminlerin %90\'ı gerçeğin 2 katı içindeydi, son aylarda isabet düşer: güven düşük' : 'Periyot ≥ 225 dk: perijeyi Ay ve Güneş\'in çekimi değiştirir; yörünge açıları olmadığından yalnız atmosfer sürüklenmesi hesaplandı, tahmin güvenilmez']);
    if (h) rows.splice(r.deep ? 3 : 2, 0, ['Geçmiş yörünge (CelesTrak, ~' + Math.round(h.spanDays / 30.4) + ' ay)', this.histText(h)]);
    el.hidden = false; el.append(mk('b', 'cp-ad', x.o.OBJECT_NAME));                          // kart açıkken çizilir: tuval genişliği ölçülebilsin
    const tb = mk('table', 'tbl'); for (const [k, v] of rows) { const tr = mk('tr'); tr.append(mk('td', 'k', k), mk('td', null, v)); tb.appendChild(tr); } el.appendChild(tb);
    const ser = histData() && histData().seri && histData().seri[x.id];
    let hc = null;
    if (ser) { hc = mk('canvas'); hc.id = 'cpHist'; el.append(mk('div', 'k small', 'Geçmiş: ortalama irtifa (a − Rₑ) ve gözlenen eğim'), hc); }
    el.append(mk('div', 'k small', r.apogeeKm - r.perigeeKm < 5 ? 'Tahmin: yükseklik (perije ve apoje neredeyse aynı)' : 'Tahmin: perije (sarı) ve apoje (mavi) yüksekliği'));
    const cv = mk('canvas'); cv.id = 'cpChart'; el.appendChild(cv);
    this.cizim = () => { if (hc) this.drawHist(hc, ser, h); this.drawCurve(cv, r); }; this.cizim();
    const act = mk('div', 'daterow'), b = mk('button', 'sm', 'Kamerayla izle'); b.addEventListener('click', () => this.follow(x.id)); act.appendChild(b); el.appendChild(act);
    this.renderSatList();
  }
  histText(h) {
    const c = h.ctl, last = h.lastBoostMs ? t('son yükseltme {0}', fmtDate(h.lastBoostMs)) : t('yükseltme yok'), v = h.slopeKmDay * 365.25;
    const slope = !(Math.abs(v) >= 0.05) ? t('ölçülebilir eğim yok') : v > 0 ? t('{0} km/yıl yükselme', fmt(v, 1)) : t('{0} km/yıl alçalma', fmt(-v, 1));
    const exp = h.expKmDay > 0 ? ' ' + t('(B*\'tan beklenen {0})', fmt(h.expKmDay * 365.25, 1)) : '';
    return `${[say(h.boostCount, '1 manevra', '{0} manevra'), last, slope].join(' · ')}${exp} → ${t(KLASS_LONG[c.klass])} (${t(c.neden)})`;
  }
  tuval(cv, H) {
    const dpr = window.devicePixelRatio || 1, W = Math.max(240, cv.clientWidth || 320); cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = '10px "Roboto Mono", monospace'; g.lineWidth = 1; return { g, W, H };
  }
  // a(t) geçmişi: dikey eksen irtifa (a − Rₑ), düz çizgi Theil–Sen eğimi
  drawHist(cv, ser, h, M = histData().meta) {
    const { g, W, H } = this.tuval(cv, 120), ax = M.eksen, pts = []; ser.forEach((a, k) => { if (a != null) pts.push([ax[k], a - 6378.135]); });
    if (pts.length < 2) return;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0], ys = pts.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), pad = Math.max(0.5, (hi - lo) * 0.15), nd = hi - lo < 10 ? 1 : 0, L = 54, B = 16, R = 8, Tp = 8;
    const X = (d) => L + ((d - t0) / (t1 - t0 || 1)) * (W - L - R), Y = (y) => Tp + (1 - (y - (lo - pad)) / (hi - lo + 2 * pad)) * (H - Tp - B);
    g.fillStyle = '#8591a3'; g.fillText(fmt(hi, nd) + ' km', 2, Y(hi) + 3); if (Y(lo) - Y(hi) > 10) g.fillText(fmt(lo, nd) + ' km', 2, Y(lo) + 3);
    const gun = (d) => fmtDate((M.t0Gun + d) * 864e5); g.fillText(gun(t0), L, H - 3); g.textAlign = 'right'; g.fillText(gun(t1), W - R, H - 3); g.textAlign = 'left';
    g.strokeStyle = g.fillStyle = '#ffd166'; g.lineWidth = 1.5; g.beginPath();
    for (const D of dilimle(pts, M.adimGun)) { if (D.length === 1) { g.fillRect(X(D[0][0]) - 1, Y(D[0][1]) - 1, 2, 2); continue; } D.forEach((p, k) => (k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); }
    g.stroke();
    if (h && h.slopeKmDay) { const ts = Math.max(t0, t1 - h.segDays), yEnd = pts[pts.length - 1][1], yStart = yEnd - h.slopeKmDay * (t1 - ts);          // eğim yalnız son manevradan beriki dilimin
      g.strokeStyle = '#5ee7ff'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(ts), Y(yStart)); g.lineTo(X(t1), Y(yEnd)); g.stroke(); g.setLineDash([]); }
  }
  // tahmin: yatay eksen takvim tarihi (veri çağından yeniden girişe), "şimdi" çizgisi; veri çağı günler öncesi olabilir
  drawCurve(cv, r) {
    const { g, W, H } = this.tuval(cv, 150), C = r.curve; if (!C || C.length < 2) return;
    const tmax = C[C.length - 1][0] || 1, hMax = Math.max(...C.flatMap((c) => [c[1], c[2]])), hEsik = r.lunisolar ? 60 : 120, E = yukseklikEkseni(hEsik - 20, hMax), hmin = E.log ? hEsik * 0.7 : hEsik - 20, hmax = E.log ? hMax * 1.3 : hMax + Math.max(20, 0.06 * hMax), L = 46, B = 20, R = 8, Tp = 8;
    const f = E.log ? Math.log : (h) => h, X = (d) => L + (d / tmax) * (W - L - R), Y = (h) => Tp + (1 - (f(Math.max(h, hmin)) - f(hmin)) / (f(hmax) - f(hmin))) * (H - Tp - B);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.fillStyle = '#8591a3';
    for (const h of E.isaret) { if (Math.abs(Y(h) - Y(hEsik)) < 10) continue; g.beginPath(); g.moveTo(L, Y(h)); g.lineTo(W - R, Y(h)); g.stroke(); g.fillText(fmt(h, 0), 4, Y(h) + 3); }
    g.fillText(ucTarih(r.epochMs, tmax), L, H - 6); g.textAlign = 'right'; g.fillText(ucTarih(r.epochMs + tmax * 864e5, tmax), W - R, H - 6);
    const xs = X((Date.now() - r.epochMs) / 864e5);
    if (xs > L + 1 && xs < W - R) { g.strokeStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(xs, Tp); g.lineTo(xs, H - B); g.stroke(); const sag = xs < W / 2; g.textAlign = sag ? 'left' : 'right'; g.fillText('şimdi', xs + (sag ? 4 : -4), H - B - 4 - (Y(hEsik) > H - B - 16 ? 18 : 0)); }
    g.textAlign = 'left'; g.strokeStyle = '#f87171'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(L, Y(hEsik)); g.lineTo(W - R, Y(hEsik)); g.stroke(); g.setLineDash([]); g.fillStyle = '#f87171'; g.fillText(`${hEsik} km · yeniden giriş`, L + 4, Y(hEsik) - 4);
    const line = (idx, col) => { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); C.forEach((c, k) => { const x = X(c[0]), y = Y(c[idx]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    line(2, '#5ee7ff'); line(1, '#ffd166');
  }

  // ---------------------------------------------------------------- asteroitler
  renderAst() {
    const A = this.asts;
    if (!A.sentry || !A.sentry.size) { $('#cpAstSum').textContent = this.yokNeden('ast'); $('#cpAstList').replaceChildren(); this.astRows = null; return; }
    this.astRows = sentryRows(A.sentry); this.renderAstList();
    if (this.selAst != null) this.renderAstDet();                                          // açık kart da yeni veriyle (düğmeleri katalog gelince açılır)
  }
  // canlı katmandaki sıra no; asteroit kataloğu henüz inmediyse ya da inemediyse (Sentry ayrı indirilir) null
  astIndex(des) { const m = this.asts.index; return m ? m.get(des) ?? null : null; }
  renderAstList() {
    const rows = this.astRows; if (!rows) return;
    const lim = +$('#cpYear').value, sort = $('#cpSort').value, q = $('#cpAstQ').value.trim();
    const label = (d) => { const i = this.astIndex(d.des); return asteroitAdi(d.des, i != null ? this.asts.label(i) : d.des); };
    const sel = rows.filter((d) => (d.y0 == null || d.y0 <= lim) && (!q || hepsiVar(label(d), q)));
    sel.sort(sort === 'ip' ? (a, b) => b.ip - a.ip : sort === 'ps' ? (a, b) => b.ps - a.ps : (a, b) => (a.y0 ?? 9999) - (b.y0 ?? 9999) || b.ip - a.ip);
    const t1 = rows.filter((d) => +d.ts >= 1).length, high = rows.filter((d) => d.ip >= 1e-3).length;
    $('#cpAstSum').innerHTML = `JPL Sentry'de <b>${rows.length.toLocaleString(LOC)}</b> asteroit için sıfır olmayan çarpma olasılığı var · olasılığı ≥ 1/1000 olan: <b>${high}</b> · Torino ≥ 1: <b>${t1}</b>. <b>Kesin çarpacağı bilinen asteroit yok</b>; bunlar yörünge belirsizliğinden doğan olasılıklardır.<span class="${eskiMi(this.asts.sentryT, true) ? 'veri-eski' : ''}"> ${this.asts.sentryT > 0 ? t('Sentry listesi: {0}', fmtDate(this.asts.sentryT)) : ''}</span>`;
    const L = [];
    for (const d of sel.slice(0, LIMIT)) {
      const li = mk('li', 'cp-li' + (d.des === this.selAst ? ' on' : '')), left = mk('div'), right = mk('div', 'cp-r');
      left.append(mk('b', null, label(d)), mk('div', 'k small', `${d.y0 === d.y1 ? d.y0 : d.y0 + '–' + d.y1} · Ø ${fmtDiam(d.D)} · ${say(d.n, '1 sanal çarpıcı', '{0} sanal çarpıcı')}`));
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
      ['Palermo / Torino (en yüksek)', `${fmt(d.ps, 2)} / ${d.ts ?? t('— (100 yıldan uzak: ölçek uygulanmaz)')}`], ['Çap (tahmini)', fmtDiam(d.D, 2)], ['Dünya\'ya varış hızı (v∞)', fmtVinf(d.vinf)],
      ['Son gözlem', fmtGozlem(d.last_obs)]];
    const ai = this.astIndex(d.des); el.append(mk('b', 'cp-ad', asteroitAdi(d.des, ai != null ? this.asts.label(ai) : d.des)));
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
