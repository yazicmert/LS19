// Laboratuvar › Ay görevi › Sonuç: dağılım denemesi (Monte Carlo). Aynı görevi tohumlu hatalarla (TLI kesmesi, iniş seyrüseferi, isteğe bağlı algılayıcı
// arızası) birkaç iş parçacığında art arda uçurur (mcwork.js → nominalrun.js › flyDispersed) ve başarı oranını, yakıt payını, iniş dağılımını gösterir.
// Görev worker'ına komut göndermez: canlı uçuş etkilenmez. Özet ve metin: mcstats.js (saf).
import { $, mk } from './uiutil.js';
import { fmt } from './format.js';
import { workerOpts } from './i18n.js';
import { isciHatasi } from './dfisci.js';
import { summarize, mcText, compareGuidance, failReasons, sigmaOku, mcOlcek } from './mcstats.js';
import { TOUCH } from './touchdown.js';
import { utcString } from './engine.js';
import { siteOf } from './moonsite.js';

const FAULT_LABEL = { none: '', trn: 'arazi göreli seyrüsefer yok', alt: 'altimetre 3 km altında susar', vel: 'hız ölçer 2 km altında susar' };
const LANDING_LABEL = { opt: 'Optimal (dengeli)', free: 'Optimal (serbest)', zem: 'ZEM/ZEV' };
const HIST_KEY = 'ls19.mcHist';
const CMP_COL = { opt: '#5ee7ff', free: '#ffb36b', zem: '#c4a5ff' };          // karşılaştırmada güdüm renkleri (index.html #mcLegCmp ile aynı; başarısız uçuş kendi güdümünün renginde çarpı)
// metin parçaları " · " ile ayrı düğümler (çeviri her parçayı ayrı eşler)
const cell = (cls, v) => { const td = mk('td', cls); (Array.isArray(v) ? v : [v]).forEach((t, k) => { if (k) td.append(' · '); td.append(mk('span', null, t)); }); return td; };

const imza = (g) => JSON.stringify([g.tStart, g.design.cfg || null, g.vehicle]);                  // hangi görev uçuruluyor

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
    const tliSigma = sigmaOku($('#mcTli').value); if (tliSigma == null) { $('#mcMsg').textContent = 'TLI kesme 1σ 0 ile 10 m/s arasında bir sayı olmalı.'; $('#mcTli').focus(); return; }
    this.stop('');
    const N = +$('#mcN').value || 50, nav = $('#mcNav').value !== 'off', fault = nav ? $('#mcFault').value : 'none';
    const K = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) >> 1, N)), id = ++this.id;
    // K: çekirdeklerin en çok yarısı; kalanı çizime ve uçan göreve. Hepsi dolunca sayfa takılıyor, bilgisayar daha çok ısınıyordu
    const landings = cmp ? ['opt', 'free', 'zem'] : [g.landing];
    this.opts = { imza: imza(g), N, tliSigma, nav, fault, landing: g.landing, landings, cmp, total: N * landings.length, vehicle: g.vehicle, profileName: g.profileName, date: utcString(g.design.LAUNCH ? g.design.LAUNCH.t_launch : g.tStart).slice(0, 10), site: siteOf(g.design).name, t0: performance.now(), stages: (g.design.STAGES || []).length };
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
  // app.js yeni görev kurunca çağırır: eski görevin denemesi durur, ekranda kalan sonuçların kime ait olduğu yazılır
  gorev(g) {
    if (!this.opts || !(this.busy || this.runs.length) || imza(g) === this.opts.imza) return;
    this.stop('Görev değişti: aşağıdaki sonuçlar önceki göreve aittir.');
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
        this.hist.unshift({ at: Date.now(), profile: o.profileName || '', date: o.date, site: o.site, landing: l, vehicle: o.vehicle, tliSigma: o.tliSigma, nav: o.nav, fault: o.fault,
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
    $('#mcFails').textContent = s.fails.length ? 'Başarısız uçuşların nedeni: ' + failReasons(s.fails).map((x) => `${x.text} (${x.n})`).join('; ') : '';
    this.draw();
  }
  renderCmp() {
    const c = compareGuidance(this.runs), tb = $('#mcCmpTbl tbody'); tb.replaceChildren();
    const q = (v, d, u) => (v ? `${fmt(v[1], d)} ${u}` : '—'), sgn = (x, d) => (x >= 0 ? '+' : '') + fmt(x, d);
    for (const { landing, s } of c.rows) {
      const pd = c.paired[landing], tr = mk('tr');
      tr.append(mk('td', null, LANDING_LABEL[landing]), mk('td', 'num', `${s.ok}/${s.n} (aralık %${fmt(100 * s.ci[0], 0)}–${fmt(100 * s.ci[1], 0)})`), mk('td', 'num', q(s.prop, 0, 'kg')),
        mk('td', 'num', pd && pd.dProp ? `${sgn(pd.dProp[1], 1)} kg (%90 aralığı: ${sgn(pd.dProp[0], 1)} – ${sgn(pd.dProp[2], 1)})` : landing === c.ref ? 'karşılaştırma tabanı' : '—'),
        mk('td', 'num', q(s.miss, 1, 'm')), mk('td', 'num', q(s.vh, 2, 'm/s')));
      if (s.ok < s.n) tr.children[1].classList.add('bad');
      tb.appendChild(tr);
    }
  }
  // iki grafik: iniş noktaları (iniş yerine göre, m) ve temas hızları (yatay–dikey, güvenli temas zarfıyla). Başarılı uçuş daire, başarısız uçuş çarpı
  // (yalnız renge bağlı değil). Ölçek başarılı uçuşlara ve zarfa göre: uzağa düşen uçuş ölçeği ezmez, kenarda gösterilir. Açıklama grafiğin altında (index.html).
  draw() {
    const c = $('#mcScatter'), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.font = '11px system-ui, sans-serif';
    const pw = (w - 18) / 2, R = this.runs.filter((r) => r.pos), D = mcOlcek(R); let dis = 0;
    const nokta = (r, x, y) => {
      g.fillStyle = g.strokeStyle = this.col(r);
      if (r.ok) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); return; }
      g.lineWidth = 2; g.beginPath(); g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y - 3.5); g.lineTo(x - 3.5, y + 3.5); g.stroke(); g.lineWidth = 1;
    };
    const sagda = (t, x, y) => { g.textAlign = 'right'; g.fillText(t, x, y); g.textAlign = 'left'; };                 // İngilizce etiket daha uzun: sağ kenara yaslanır
    // sol: iniş noktaları
    {
      const x0 = 6, cx = x0 + pw / 2, cy = h / 2 + 8, ext = D.ext, s = Math.min(pw, h - 30) / 2 / ext;
      g.fillStyle = '#9aa3b2'; g.fillText(`İniş noktaları (±${fmt(ext, ext < 10 ? 1 : 0)} m)`, x0, 12);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + pw, cy); g.moveTo(cx, 20); g.lineTo(cx, h - 4); g.stroke();
      g.fillStyle = '#9aa3b2'; sagda('menzil →', x0 + pw - 2, h - 4); g.fillText('yan', cx + 4, 28);
      for (const r of R) { const d = Math.hypot(r.pos[0], r.pos[1]), k = d > ext ? ext / d : 1; if (k < 1 || r.vh > D.vhMax || -r.vz > D.vzMax) dis++; nokta(r, cx + r.pos[0] * k * s, cy - r.pos[1] * k * s); }
      g.strokeStyle = '#d8dde6'; g.beginPath(); g.moveTo(cx - 6, cy); g.lineTo(cx + 6, cy); g.moveTo(cx, cy - 6); g.lineTo(cx, cy + 6); g.stroke();       // iniş yeri (artı: çarpı başarısız uçuştur)
    }
    // sağ: temas hızları ve 10-7-4 zarfı (touchdown.js)
    {
      const x0 = 12 + pw, L = 24, B = 32, T = 20, { vhMax, vzMax } = D;
      const X = (v) => x0 + L + v / vhMax * (pw - L - 6), Y = (v) => h - B - v / vzMax * (h - B - T);
      g.fillStyle = '#9aa3b2'; g.fillText(g.measureText('Temas hızı (m/s)').width <= w - x0 - 2 ? 'Temas hızı (m/s)' : 'm/s', x0, 12); sagda('yatay →', w - 6, h - 4); g.fillText('dikey ↑', X(0) + 4, T + 6);
      g.strokeStyle = '#2b313c'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(vhMax), Y(0)); g.moveTo(X(0), Y(0)); g.lineTo(X(0), Y(vzMax)); g.stroke();
      const ax = vhMax > 2 ? 1 : 0.5, ay = vzMax > 5 ? 2 : 1;
      g.textAlign = 'center'; for (let v = 0; v <= vhMax; v += ax) { g.beginPath(); g.moveTo(X(v), Y(0)); g.lineTo(X(v), Y(0) + 3); g.stroke(); g.fillText(fmt(v, ax < 1 ? 1 : 0), X(v), Y(0) + 14); }
      g.textAlign = 'left'; for (let v = ay; v <= vzMax; v += ay) { g.beginPath(); g.moveTo(X(0) - 3, Y(v)); g.lineTo(X(0), Y(v)); g.stroke(); sagda(fmt(v, 0), X(0) - 5, Y(v) + 4); }
      g.strokeStyle = '#e66767'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(0), Y(TOUCH.VZ0)); g.lineTo(X(TOUCH.VH), Y(TOUCH.VZ4)); g.lineTo(X(TOUCH.VH), Y(0)); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#e66767'; g.fillText('güvenli temas sınırı', Math.min(X(0) + 4, w - 2 - g.measureText('güvenli temas sınırı').width), Y(TOUCH.VZ0) - 4);
      for (const r of R) { if (r.vh == null) continue; nokta(r, X(Math.min(r.vh, vhMax)), Y(Math.max(0, Math.min(-r.vz, vzMax)))); }
    }
    const cmp = !!(this.opts && this.opts.cmp); $('#mcLeg').hidden = cmp; $('#mcLegCmp').hidden = !cmp;
    $('#mcDis').textContent = dis ? `${dis} uçuş ölçeğin dışında: grafiğin kenarında gösterilir.` : '';
  }
  col(r) { return this.opts && this.opts.cmp ? CMP_COL[r.landing] : r.ok ? 'rgba(52,211,153,.85)' : '#f87171'; }
  renderHist() {
    const box = $('#mcHist'), tb = $('#mcHistTbl tbody'); tb.replaceChildren(); box.hidden = !this.hist.length;
    for (const h of this.hist) {
      const tr = mk('tr');
      tr.append(cell(null, [h.profile, h.date, h.site].filter(Boolean)), cell(null, [LANDING_LABEL[h.landing] || h.landing, h.vehicle === 'one' ? 'Tek kademe' : 'İki kademe']),
        cell(null, [`TLI ${fmt(h.tliSigma, 1)} m/s`, ...(h.nav ? [] : ['seyrüsefer kusursuz']), ...(h.fault && h.fault !== 'none' ? [FAULT_LABEL[h.fault]] : [])]),
        mk('td', 'num', `${h.ok}/${h.n}`), mk('td', 'num', h.prop != null ? `${fmt(h.prop, 0)} kg` : '—'), mk('td', 'num', h.miss != null ? `${fmt(h.miss, 1)} m` : '—'));
      tb.appendChild(tr);
    }
  }
}
