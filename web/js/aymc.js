// Laboratuvar › Ay görevi › Sonuç: dağılım denemesi (Monte Carlo). Aynı görevi tohumlu hatalarla (TLI kesmesi, iniş seyrüseferi, isteğe bağlı algılayıcı
// arızası) birkaç iş parçacığında art arda uçurur (mcwork.js → nominalrun.js › flyDispersed) ve başarı oranını, yakıt payını, iniş dağılımını gösterir.
// Görev worker'ına komut göndermez: canlı uçuş etkilenmez. Özet ve metin: mcstats.js (saf).
import { $, mk } from './uiutil.js';
import { fmt } from './format.js';
import { t, workerOpts } from './i18n.js';
import { mcText, TrialSeries, trialPlan } from './mcstats.js';
import { TOUCH } from './touchdown.js';

const FAULT_LABEL = { none: '', trn: 'arazi göreli seyrüsefer yok', alt: 'altimetre 3 km altında susar', vel: 'hız ölçer 2 km altında susar' };
const LANDING_LABEL = { opt: 'Optimal (dengeli)', free: 'Optimal (serbest)', zem: 'ZEM/ZEV' };
const HIST_KEY = 'ls19.mcHist';
const CMP_COL = { opt: '#5ee7ff', free: '#ffb36b', zem: '#c4a5ff' };          // karşılaştırmada güdüm renkleri (başarısız uçuş her zaman kırmızı)
// metin parçaları " · " ile ayrı düğümler (çeviri her parçayı ayrı eşler)
const cell = (cls, v) => { const td = mk('td', cls); (Array.isArray(v) ? v : [v]).forEach((t, k) => { if (k) td.append(' · '); td.append(mk('span', null, t)); }); return td; };

export class AyMC {
  // get(): { tStart, design, landing, vehicle, profileName } — o anki görev (app.js)
  constructor({ get }) {
    this.get = get; this.ws = []; this.runs = []; this.busy = false; this.id = 0; this.opts = null;
    try { this.hist = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); if (!Array.isArray(this.hist)) this.hist = []; } catch (e) { this.hist = []; }
    $('#mcRun').addEventListener('click', () => this.start(false));
    $('#mcCmp').addEventListener('click', () => this.start(true));
    $('#mcStop').addEventListener('click', () => this.stop('Durduruldu.'));
    $('#mcClear').addEventListener('click', () => { this.hist = []; this.saveHist(); this.renderHist(); });
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (this.runs.length) this.draw(); }); ro.observe($('#mcScatter')); }
    for (const id of ['#mcNav', '#mcTli', '#mcN', '#mcFault']) {
      $(id).addEventListener('input', () => { this.reset(); this.syncControls(); });
    }
    this.syncControls(); this.renderHist();
  }
  syncControls() {
    const perfect = $('#mcNav').value === 'off';
    const fixed = perfect && $('#mcTli').valueAsNumber === 0;
    $('#mcFault').disabled = perfect;
    $('#mcN').disabled = fixed;
    $('#mcFixed').hidden = !fixed;
  }
  saveHist() { try { localStorage.setItem(HIST_KEY, JSON.stringify(this.hist.slice(0, 20))); } catch (e) { /* özel pencere */ } }
  // cmp: aynı tohumlar üç güdümle (eşleştirilmiş karşılaştırma)
  start(cmp = false) {
    const g = this.get();
    if (!g || !g.design || g.tStart == null) { $('#mcMsg').textContent = 'Önce görev kurulsun (Görev adımı).'; return; }
    if (cmp && !g.optimalOk) { $('#mcMsg').textContent = 'Konik çözücü yüklenemedi: optimal güdümler karşılaştırılamaz.'; return; }
    const field = $('#mcTli');
    if (field.validity && !field.reportValidity()) return;
    this.reset();
    const plan = trialPlan({
      count: +$('#mcN').value || 50, tliSigma: +field.value, nav: $('#mcNav').value !== 'off',
      fault: $('#mcFault').value, landing: g.landing, compare: cmp,
    });
    const { N, landings, tliSigma, nav, fault } = plan;
    const K = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, N)), id = ++this.id;
    this.opts = { ...plan, landing: g.landing, cmp, vehicle: g.vehicle, profileName: g.profileName,
      t0: performance.now(), stages: (g.design.STAGES || []).length };
    this.series = new TrialSeries(landings, 'zem', plan.deterministic);
    this.busy = true; this.left = K;
    $('#mcRun').disabled = true; $('#mcCmp').disabled = true; $('#mcStop').hidden = false; this.progress();
    const fail = (e) => { if (id === this.id) this.stop('Hesap iş parçacığı hatası: ' + (e.message || '')); };
    try {
      for (let k = 0; k < K; k++) {
        const w = new Worker(new URL('./mcwork.js', import.meta.url), workerOpts()), seeds = [];
        this.ws.push(w);
        for (let s = k + 1; s <= N; s += K) seeds.push(s);
        w.onmessage = (e) => this.onMsg(e.data, id);
        w.onerror = w.onmessageerror = fail;
        w.postMessage({ id, tStart: g.tStart, design: g.design, landing: g.landing, landings, seeds, tliSigma, nav, fault });
      }
    } catch (err) { fail(err); }
  }
  reset() {
    this.runs = []; this.opts = this.series = null;
    this.stop('');
    $('#mcOut').hidden = true;
  }
  stop(msg) {
    ++this.id;
    for (const w of this.ws) w.terminate();
    this.ws = []; this.busy = false;
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      if (this.runs.length) this.render();
    }
    $('#mcRun').disabled = false; $('#mcCmp').disabled = false; $('#mcStop').hidden = true; if (msg != null) $('#mcMsg').textContent = msg;
  }
  onMsg(d, id) {
    if (!this.busy || id !== this.id || d.id !== id) return;
    if (d.type === 'error') { this.stop(t('Hata: {0}', t(d.error))); return; }
    if (d.type === 'run') {
      const r = d.run;
      if (!Number.isInteger(r.seed) || r.seed < 1 || r.seed > this.opts.N || !this.series.add(r)) {
        this.stop('Deneme sonuçları beklenen uçuşlarla eşleşmiyor.');
        return;
      }
      this.runs.push(r);
      if (!this.frame) this.frame = requestAnimationFrame(() => {
        this.frame = 0; this.progress(); this.render();
      });
      return;
    }
    if (d.type === 'done' && --this.left === 0) {
      const o = this.opts;
      if (this.runs.length !== o.total) { this.stop('Deneme sonuçları beklenen uçuşlarla eşleşmiyor.'); return; }
      this.stop(`${this.runs.length} uçuş · ${fmt((performance.now() - o.t0) / 1000, 0)} s`);
      const at = Date.now();
      for (const { landing, s } of this.series.snapshot().rows) {
        this.hist.unshift({ at, profile: o.profileName || '', landing, vehicle: o.vehicle, tliSigma: o.tliSigma,
          nav: o.nav, fault: o.fault, n: s.n, ok: s.ok, lo: s.ci?.[0], hi: s.ci?.[1], fallbacks: s.fallbacks,
          prop: s.prop?.[1], propMin: s.propMin, miss: s.miss?.[1] });
      }
      this.hist.length = Math.min(this.hist.length, 20);
      this.saveHist(); this.renderHist();
    }
  }
  progress() { if (this.busy) $('#mcMsg').textContent = `Uçuluyor… ${this.runs.length}/${this.opts.total}`; }
  render() {
    const o = this.opts, summary = this.series.snapshot();
    $('#mcOut').hidden = false;
    $('#mcTbl').hidden = o.cmp; $('#mcCmpOut').hidden = !o.cmp;
    if (o.cmp) this.renderCmp(summary);
    else this.renderSingle(summary.rows[0].s);
    const why = new Map();
    for (const { s } of summary.rows) for (const f of s.fails) for (const reason of f.why) {
      why.set(reason, (why.get(reason) || 0) + 1);
    }
    const reasons = Array.from(why, ([reason, n]) => t(reason) + ' (' + n + ')');
    $('#mcFails').textContent = reasons.length ? t('Başarısız uçuşların nedeni: {0}', reasons.join('; ')) : '';
    this.draw();
  }
  renderSingle(s) {
    const o = this.opts, text = mcText(s, { tliSigma: o.tliSigma, nav: o.nav, faultLabel: FAULT_LABEL[o.fault] });
    $('#mcVerdict').className = 'unc ' + text.kind; $('#mcVT').textContent = text.title;
    const tb = $('#mcTbl tbody'); tb.replaceChildren();
    if (s.fallbacks) text.rows.push(['ZEM/ZEV ile devam eden uçuşlar', String(s.fallbacks)]);
    for (const [k, v] of text.rows) {
      const tr = mk('tr'); tr.append(mk('td', null, k), cell('num', v)); tb.appendChild(tr);
    }
  }
  renderCmp({ rows, paired, ref }) {
    const o = this.opts, tb = $('#mcCmpTbl tbody'); tb.replaceChildren();
    $('#mcVerdict').className = 'unc info';
    $('#mcVT').textContent = o.deterministic ? t('Hatasız modelde güdüm karşılaştırması')
      : t('Güdüm karşılaştırması: {0} tohum × 3 güdüm ({1}/{2} uçuş)', o.N, this.runs.length, o.total);
    $('#mcPairNote').hidden = o.deterministic;
    const median = (v, d, u) => v ? fmt(v[1], d) + ' ' + u : '—';
    const signed = (x) => (x >= 0 ? '+' : '') + fmt(x, 1);
    for (const { landing, s } of rows) {
      const pd = paired[landing], tr = mk('tr');
      const name = [LANDING_LABEL[landing]];
      if (s.fallbacks) name.push(t('{0} uçuş ZEM/ZEV ile devam etti', s.fallbacks));
      const success = s.ci ? t('{0}/{1} (aralık %{2}–{3})', s.ok, s.n, fmt(100 * s.ci[0], 0), fmt(100 * s.ci[1], 0)) : s.ok + '/' + s.n;
      const delta = [];
      if (landing === ref) delta.push('karşılaştırma tabanı');
      else if (pd?.dProp) {
        const [lo, mid, hi] = pd.dProp;
        if (o.deterministic) delta.push(signed(mid) + ' kg');
        else delta.push(t('{0} kg (%90 aralığı: {1} – {2})', signed(mid), signed(lo), signed(hi)), t('{0} geçerli çift', pd.nProp));
      } else delta.push('—');
      tr.append(cell(null, name), mk('td', 'num', success), mk('td', 'num', median(s.prop, 0, 'kg')),
        cell('num', delta), mk('td', 'num', median(s.miss, 1, 'm')), mk('td', 'num', median(s.vh, 2, 'm/s')));
      if (s.ok < s.n) tr.children[1].classList.add('bad');
      tb.appendChild(tr);
    }
  }
  // iki grafik: iniş noktaları (iniş yerine göre, m) ve temas hızları (yatay–dikey, güvenli temas zarfıyla)
  draw() {
    const c = $('#mcScatter'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.font = '11px system-ui, sans-serif';
    const pw = (w - 18) / 2, R = this.runs.filter((r) => r.pos);
    // sol: iniş noktaları
    {
      const x0 = 6, cx = x0 + pw / 2, cy = h / 2 + 8, ext = Math.max(5, ...R.map((r) => Math.hypot(r.pos[0], r.pos[1]))) * 1.2, s = Math.min(pw, h - 30) / 2 / ext;
      g.fillStyle = '#9aa3b2'; g.fillText(`İniş noktaları (±${fmt(ext, ext < 10 ? 1 : 0)} m)`, x0, 12);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + pw, cy); g.moveTo(cx, 20); g.lineTo(cx, h - 4); g.stroke();
      g.fillStyle = '#9aa3b2'; g.fillText('menzil →', x0 + pw - 50, cy - 4); g.fillText('yan', cx + 4, 28);
      for (const r of R) { g.fillStyle = this.col(r); g.beginPath(); g.arc(cx + r.pos[0] * s, cy - r.pos[1] * s, 3, 0, 7); g.fill(); }
      g.strokeStyle = '#d8dde6'; g.beginPath(); g.moveTo(cx - 5, cy - 5); g.lineTo(cx + 5, cy + 5); g.moveTo(cx + 5, cy - 5); g.lineTo(cx - 5, cy + 5); g.stroke();
    }
    // sağ: temas hızları ve 10-7-4 zarfı (touchdown.js)
    {
      const x0 = 12 + pw, L = 30, B = 22, T = 20, vhMax = Math.max(TOUCH.VH * 1.3, ...R.map((r) => r.vh || 0)) * 1.05, vzMax = Math.max(TOUCH.VZ0 * 1.2, ...R.map((r) => -r.vz || 0)) * 1.05;
      const X = (v) => x0 + L + v / vhMax * (pw - L - 4), Y = (v) => h - B - v / vzMax * (h - B - T);
      g.fillStyle = '#9aa3b2'; g.fillText('Temas hızı (m/s)', x0, 12); g.fillText('yatay →', X(vhMax) - 42, h - 6); g.fillText('dikey', x0, T + 4);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(vhMax), Y(0)); g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(vzMax)); g.stroke();
      g.strokeStyle = '#e66767'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(0), Y(TOUCH.VZ0)); g.lineTo(X(TOUCH.VH), Y(TOUCH.VZ4)); g.lineTo(X(TOUCH.VH), Y(0)); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#e66767'; g.fillText('güvenli temas sınırı', X(0) + 4, Y(TOUCH.VZ0) - 4);
      for (const r of R) { if (r.vh == null) continue; g.fillStyle = this.col(r); g.beginPath(); g.arc(X(r.vh), Y(-r.vz), 3, 0, 7); g.fill(); }
      if (this.opts && this.opts.cmp) { let ly = T + 14; for (const l of this.opts.landings) { g.fillStyle = CMP_COL[l]; g.fillText('● ' + LANDING_LABEL[l], X(vhMax) - 110, ly); ly += 13; } }
    }
  }
  col(r) { return !r.ok ? '#f87171' : this.opts && this.opts.cmp ? CMP_COL[r.landing] : 'rgba(52,211,153,.85)'; }
  renderHist() {
    const box = $('#mcHist'), tb = $('#mcHistTbl tbody'); tb.replaceChildren(); box.hidden = !this.hist.length;
    for (const h of this.hist) {
      const tr = mk('tr');
      const name = [h.profile, LANDING_LABEL[h.landing] || h.landing, h.vehicle === 'one' ? 'Tek kademe' : 'İki kademe'].filter(Boolean);
      if (h.fallbacks) name.push(t('{0} uçuş ZEM/ZEV ile devam etti', h.fallbacks));
      tr.append(cell(null, name),
        cell(null, [`TLI ${fmt(h.tliSigma, 1)} m/s`, ...(h.nav ? [] : ['seyrüsefer kusursuz']), ...(h.fault && h.fault !== 'none' ? [FAULT_LABEL[h.fault]] : [])]),
        mk('td', 'num', `${h.ok}/${h.n}`), mk('td', 'num', h.prop != null ? `${fmt(h.prop, 0)} kg` : '—'), mk('td', 'num', h.miss != null ? `${fmt(h.miss, 1)} m` : '—'));
      tb.appendChild(tr);
    }
  }
}
