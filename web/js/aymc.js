// Laboratuvar › Ay görevi › Sonuç: dağılım denemesi (Monte Carlo). Aynı görevi tohumlu hatalarla (TLI kesmesi, iniş seyrüseferi, isteğe bağlı algılayıcı
// arızası) birkaç iş parçacığında art arda uçurur (mcwork.js → nominalrun.js › flyDispersed) ve başarı oranını, yakıt payını, iniş dağılımını gösterir.
// Görev worker'ına komut göndermez: canlı uçuş etkilenmez. Özet ve metin: mcstats.js (saf).
import { $, mk } from './uiutil.js';
import { fmt } from './format.js';
import { yazSigdir } from './linechart.js';
import { workerOpts, t as tr } from './i18n.js';
import { isciHatasi } from './dfisci.js';
import { summarize, mcText, compareGuidance } from './mcstats.js';
import { TOUCH } from './touchdown.js';

const FAULT_LABEL = { none: '', trn: 'arazi göreli seyrüsefer yok', alt: 'altimetre 3 km altında susar', vel: 'hız ölçer 2 km altında susar' };
const LANDING_LABEL = { opt: 'Optimal (dengeli)', free: 'Optimal (serbest)', zem: 'ZEM/ZEV' };
const HIST_KEY = 'ls19.mcHist';
const CMP_COL = { opt: '#5ee7ff', free: '#ffb36b', zem: '#c4a5ff' };          // karşılaştırmada güdüm renkleri (başarısız uçuş her zaman kırmızı çarpı)
const CMP_SIM = { opt: '●', free: '■', zem: '▲' };                            // aynı ayrım biçimle: grafikteki işaret, karşılaştırma tablosunda adın önünde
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
    this.renderHist();
  }
  saveHist() { try { localStorage.setItem(HIST_KEY, JSON.stringify(this.hist.slice(0, 20))); } catch (e) { /* özel pencere */ } }
  // cmp: aynı tohumlar üç güdümle (eşleştirilmiş karşılaştırma)
  start(cmp = false) {
    const g = this.get();
    if (!g || !g.design || g.tStart == null) { $('#mcMsg').textContent = 'Önce görev kurulsun (Görev adımı).'; return; }
    if (cmp && !g.optimalOk) { $('#mcMsg').textContent = 'Konik çözücü yüklenemedi: optimal güdümler karşılaştırılamaz.'; return; }
    this.stop('');
    const N = +$('#mcN').value || 50, tliSigma = Math.max(0, Math.min(10, +$('#mcTli').value || 0)), nav = $('#mcNav').value !== 'off', fault = nav ? $('#mcFault').value : 'none';
    const K = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1, N)), id = ++this.id;
    const landings = cmp ? ['opt', 'free', 'zem'] : [g.landing];
    this.opts = { N, tliSigma, nav, fault, landing: g.landing, landings, cmp, total: N * landings.length, vehicle: g.vehicle, profileName: g.profileName, t0: performance.now(), stages: (g.design.STAGES || []).length };
    this.runs = []; this.busy = true; this.left = K;
    $('#mcRun').disabled = true; $('#mcCmp').disabled = true; $('#mcStop').hidden = false; $('#mcOut').hidden = false; this.progress();
    for (let k = 0; k < K; k++) {
      const w = new Worker(new URL('./mcwork.js', import.meta.url), workerOpts()), seeds = [];
      for (let s = k + 1; s <= N; s += K) seeds.push(s);
      w.onmessage = (e) => this.onMsg(e.data, id);
      w.onerror = (e) => { if (id === this.id) this.stop(isciHatasi(e)); };
      w.postMessage({ id, tStart: g.tStart, design: g.design, landing: g.landing, landings, seeds, tliSigma, nav, fault });
      this.ws.push(w);
    }
  }
  stop(msg) {
    for (const w of this.ws) w.terminate(); this.ws = []; this.busy = false;
    $('#mcRun').disabled = false; $('#mcCmp').disabled = false; $('#mcStop').hidden = true; if (msg != null) $('#mcMsg').textContent = msg;
  }
  onMsg(d, id) {
    if (id !== this.id || d.id !== id) return;
    if (d.type === 'error') { this.stop('Hata: ' + d.error); return; }
    if (d.type === 'run') { this.runs.push(d.run); this.progress(); this.render(); return; }
    if (d.type === 'done' && --this.left === 0) {
      const o = this.opts;
      this.stop(`${this.runs.length} uçuş · ${fmt((performance.now() - o.t0) / 1000, 0)} s`);
      for (const l of o.landings) {                                               // karşılaştırmada her güdüm ayrı geçmiş satırı
        const s = summarize(this.runs.filter((r) => r.landing === l)); if (!s.n) continue;
        this.hist.unshift({ at: Date.now(), profile: o.profileName || '', landing: l, vehicle: o.vehicle, tliSigma: o.tliSigma, nav: o.nav, fault: o.fault,
          n: s.n, ok: s.ok, lo: s.ci[0], hi: s.ci[1], prop: s.prop && s.prop[1], propMin: s.propMin, miss: s.miss && s.miss[1] });
      }
      this.saveHist(); this.renderHist();
    }
  }
  progress() { if (this.busy) $('#mcMsg').textContent = `Uçuluyor… ${this.runs.length}/${this.opts.total}`; }
  render() {
    const o = this.opts, s = summarize(this.runs), t = mcText(s, { tliSigma: o.tliSigma, nav: o.nav, faultLabel: FAULT_LABEL[o.fault] });
    $('#mcVerdict').className = 'unc ' + t.kind; $('#mcVT').textContent = o.cmp ? `Güdüm karşılaştırması: ${o.N} tohum × 3 güdüm (${this.runs.length}/${o.total} uçuş)` : t.title;
    $('#mcTbl').hidden = !!o.cmp; $('#mcCmpOut').hidden = !o.cmp;
    if (o.cmp) this.renderCmp();
    const tb = $('#mcTbl tbody'); tb.replaceChildren();
    for (const [k, v] of t.rows) { const tr = mk('tr'); tr.append(mk('td', null, k), cell('num', v)); tb.appendChild(tr); }
    const why = {}; for (const f of s.fails) for (const w of f.why) why[w] = (why[w] || 0) + 1;
    $('#mcFails').textContent = s.fails.length ? 'Başarısız uçuşların nedeni: ' + Object.entries(why).map(([w, n]) => `${w} (${n})`).join('; ') : '';
    this.draw();
  }
  renderCmp() {
    const c = compareGuidance(this.runs), tb = $('#mcCmpTbl tbody'); tb.replaceChildren();
    const q = (v, d, u) => (v ? `${fmt(v[1], d)} ${u}` : '—'), sgn = (x, d) => (x >= 0 ? '+' : '') + fmt(x, d);
    for (const { landing, s } of c.rows) {
      const pd = c.paired[landing], tr = mk('tr');
      const ad = mk('td'), im = mk('span', null, CMP_SIM[landing] + ' '); im.style.color = CMP_COL[landing]; ad.append(im, mk('span', null, LANDING_LABEL[landing]));
      tr.append(ad, mk('td', 'num', `${s.ok}/${s.n} (aralık %${fmt(100 * s.ci[0], 0)}–${fmt(100 * s.ci[1], 0)})`), mk('td', 'num', q(s.prop, 0, 'kg')),
        mk('td', 'num', pd && pd.dProp ? `${sgn(pd.dProp[1], 1)} kg (%90 aralığı: ${sgn(pd.dProp[0], 1)} – ${sgn(pd.dProp[2], 1)})` : landing === c.ref ? 'karşılaştırma tabanı' : '—'),
        mk('td', 'num', q(s.miss, 1, 'm')), mk('td', 'num', q(s.vh, 2, 'm/s')));
      if (s.ok < s.n) tr.children[1].classList.add('bad');
      tb.appendChild(tr);
    }
  }
  // iki grafik: iniş noktaları (iniş yerine göre, m) ve temas hızları (yatay–dikey, güvenli temas zarfıyla). Başarısız uçuş çarpı (yalnız renkle ayrılmaz).
  // Ölçek başarılı uçuşlara ve zarfa göre kurulur; tek bir çakılma (km'lerce ıska, km/s'lik temas) ötekileri tek noktaya ezmez: o uçuş kenara çizilir ve sayısı yazılır.
  draw() {
    const c = $('#mcScatter'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.font = '11px system-ui, sans-serif';
    const pw = (w - 18) / 2, R = this.runs.filter((r) => r.pos), gri = '#9aa3b2';
    const kap = (F, en) => { const ic = Math.max(en, ...R.filter((r) => r.ok).map(F)), hep = Math.max(ic, ...R.map(F)); return hep > 3 * ic ? 1.5 * ic : hep; };        // eksenin gösterdiği en büyük değer
    const say = (n, x, y, W) => { if (n) { g.fillStyle = '#f87171'; yazSigdir(g, [tr('{0} uçuş ölçek dışında', n), `×${n} →`], x, y, W); } };
    // sol: iniş noktaları
    {
      const x0 = 6, cx = x0 + pw / 2, cy = h / 2 + 8, F = (r) => Math.hypot(r.pos[0], r.pos[1]), en = kap(F, 5 / 1.2), ext = en * 1.2, s = Math.min(pw, h - 30) / 2 / ext; let dis = 0;
      g.fillStyle = gri; yazSigdir(g, [tr('İniş noktaları (±{0} m)', fmt(ext, ext < 10 ? 1 : 0)), `±${fmt(ext, ext < 10 ? 1 : 0)} m`], x0, 12, x0 + pw);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + pw, cy); g.moveTo(cx, 20); g.lineTo(cx, h - 4); g.stroke();
      g.fillStyle = gri; yazSigdir(g, 'menzil →', x0 + pw - 50, cy - 4, x0 + pw); g.fillText('yan', cx + 4, 28);
      for (const r of R) { const d = F(r), k = d > en ? en / d : 1; if (k < 1) dis++; this.isaret(g, r, cx + r.pos[0] * k * s, cy - r.pos[1] * k * s); }
      g.strokeStyle = '#d8dde6'; g.beginPath(); g.moveTo(cx - 7, cy); g.lineTo(cx + 7, cy); g.moveTo(cx, cy - 7); g.lineTo(cx, cy + 7); g.stroke();
      say(dis, x0, h - 5, x0 + pw);
    }
    // sağ: temas hızları ve 10-7-4 zarfı (touchdown.js)
    {
      const x0 = 12 + pw, L = 30, B = 22, T = 20, vhMax = kap((r) => r.vh || 0, TOUCH.VH * 1.3) * 1.05, vzMax = kap((r) => -r.vz || 0, TOUCH.VZ0 * 1.2) * 1.05; let dis = 0;
      const X = (v) => x0 + L + v / vhMax * (pw - L - 4), Y = (v) => h - B - v / vzMax * (h - B - T);
      g.fillStyle = gri; yazSigdir(g, ['Temas hızı (m/s)', 'm/s'], x0, 12, w); const yx = yazSigdir(g, 'yatay →', w - 46, h - 6, w)[0]; g.fillText('dikey', x0, T + 4);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(vhMax), Y(0)); g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(vzMax)); g.stroke();
      g.strokeStyle = '#e66767'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(0), Y(TOUCH.VZ0)); g.lineTo(X(TOUCH.VH), Y(TOUCH.VZ4)); g.lineTo(X(TOUCH.VH), Y(0)); g.stroke(); g.setLineDash([]);
      g.fillStyle = gri; g.textAlign = 'right'; g.fillText(fmt(TOUCH.VZ0, 1), X(0) - 4, Y(TOUCH.VZ0) + 4); g.textAlign = 'center'; if (X(TOUCH.VH) + 12 < yx) g.fillText(fmt(TOUCH.VH, 1), X(TOUCH.VH), h - B + 13);
      g.fillStyle = '#e66767'; yazSigdir(g, ['güvenli temas sınırı', 'sınır'], X(0) + 4, Y(TOUCH.VZ0) - 7, w);
      for (const r of R) { if (r.vh == null) continue; const vh = Math.min(r.vh, vhMax), vz = Math.min(-r.vz, vzMax); if (vh < r.vh || vz < -r.vz) dis++; this.isaret(g, r, X(vh), Y(Math.max(0, vz))); }
      say(dis, X(0) + 4, h - B - 5, w);
    }
  }
  // tek uçuş: başarılı dolu daire (karşılaştırmada güdümün rengi ve biçimi), başarısız kırmızı çarpı
  isaret(g, r, x, y) {
    if (!r.ok) { g.strokeStyle = '#f87171'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y - 3.5); g.lineTo(x - 3.5, y + 3.5); g.stroke(); g.lineWidth = 1; return; }
    const cmp = this.opts && this.opts.cmp; g.fillStyle = cmp ? CMP_COL[r.landing] : 'rgba(52,211,153,.85)'; g.beginPath();
    if (!cmp || r.landing === 'opt') g.arc(x, y, 3, 0, 7); else if (r.landing === 'free') g.rect(x - 2.8, y - 2.8, 5.6, 5.6); else { g.moveTo(x, y - 3.8); g.lineTo(x + 3.6, y + 2.8); g.lineTo(x - 3.6, y + 2.8); }
    g.fill();
  }
  renderHist() {
    const box = $('#mcHist'), tb = $('#mcHistTbl tbody'); tb.replaceChildren(); box.hidden = !this.hist.length;
    for (const h of this.hist) {
      const tr = mk('tr');
      tr.append(cell(null, [LANDING_LABEL[h.landing] || h.landing, h.vehicle === 'one' ? 'Tek kademe' : 'İki kademe']),
        cell(null, [`TLI ${fmt(h.tliSigma, 1)} m/s`, ...(h.nav ? [] : ['seyrüsefer kusursuz']), ...(h.fault && h.fault !== 'none' ? [FAULT_LABEL[h.fault]] : [])]),
        mk('td', 'num', `${h.ok}/${h.n}`), mk('td', 'num', h.prop != null ? `${fmt(h.prop, 0)} kg` : '—'), mk('td', 'num', h.miss != null ? `${fmt(h.miss, 1)} m` : '—'));
      tb.appendChild(tr);
    }
  }
}
