// LS19 kontrol paneli: aracın anlık durumunu canlı gösteren uçuş panosu (Ay Görevi paneli, "Kontrol" sekmesi).
// Hesap telemetry.js'te yapılır (saf, test/test_telemetry.js'te sınanır); burada yalnız biçimlendirme ve çizim vardır.
// Parçalar: controlrows.js (bölümler ve satırlar), controlformat.js (sayı biçimleri), controldraw.js (yörünge ve faz düzlemi grafikleri).
import * as T from './telemetry.js';
import { fmtEksi as fmt } from './format.js';
import { mk, setText, setWidth } from './uiutil.js';
import { t as tr } from './i18n.js';
import { linkState } from './groundnet.js';
import { km, spd, dur, sg } from './controlformat.js';
import { SECTIONS, NOTES } from './controlrows.js';
import { ControlDraw } from './controldraw.js';
import { mixin } from './mixin.js';

const IZ_EN_COK = 1600;
const KARTLAR = { alt: 'İrtifa', spd: 'Hız', vz: 'Dikey hız', fuel: 'Yakıt' };
const BUTCE_BASLIGI = '<thead><tr><th>Kademe</th><th class="num">Kalan</th><th class="num">Gerekli</th><th class="num">Pay</th></tr></thead><tbody></tbody>';

// büyük gösterge metni: son boşluktan sonrası birimdir, küçük yazılır (dar kartta sığsın)
function setBig(el, text) {
  if (el._t === text) return;
  el._t = text;
  const i = text.lastIndexOf(' ');
  if (i <= 0 || !/[a-zA-Z]/.test(text.slice(i + 1))) { el.textContent = text; return; }
  const u = document.createElement('i');
  u.textContent = ' ' + text.slice(i + 1);
  el.replaceChildren(text.slice(0, i), u);
}
// açılır bölüm: <details class="kp-sec"> + başlık
function acilir(baslik, open) {
  const d = mk('details', 'kp-sec');
  if (open !== undefined) d.open = open;
  d.appendChild(mk('summary', null, baslik));
  return d;
}
const rozet = (txt, cls = '') => `<span class="kp-badge ${cls}">${txt}</span>`;
const rozetler = (tel, s) => (tel.F > 0 ? rozet('MOTOR AÇIK', 'on') : rozet('MOTOR KAPALI'))
  + (s.auto ? rozet('OTOPİLOT') : rozet('ELLE', 'warn'))
  + rozet(s.nbody ? 'N-CİSİM' : 'ETKİ KÜRESİ')
  + (s.paused ? rozet('DURAKLATILDI', 'warn') : rozet('×' + fmt(s.warp, s.warp < 10 ? 1 : 0)));

function siradakiOlay(s, c) {
  if (s.done || !c.next) return '';
  return `Sıradaki: ${c.next.name} · ${c.next.label || 'kalan ' + dur(Math.max(0, c.next.dt))}`;
}
function sonucMetni(R) {
  if (R.reentry) return 'Dünya atmosferine girdi — görev sona erdi';
  if (R.stranded) return 'Yakıt bitti: araç Ay yörüngesinde kaldı';
  const [vx, vy, vz] = R.v_mps, ad = R.ok ? 'TEMAS' : 'ÇARPMA', elle = R.manual ? ' (elle)' : '';
  const dikey = fmt(Math.abs(vz), 2), yatay = fmt(Math.hypot(vx, vy), 2), sapma = fmt(Math.hypot(...R.posErr_m), 1);
  return `${ad}${elle}: dikey ${dikey} m/s, yatay ${yatay} m/s, konum hatası ${sapma} m, kalan yakıt ${fmt(R.prop, 0)} kg`;
}
function dikeyOk(vr) {
  if (vr < 0) return '↓ ';
  return vr > 0 ? '↑ ' : '';
}
function irtifaBasvurusu(tel, onSite) {
  if (!tel.isMoon) return 'WGS-84 elipsoidine göre';
  return onSite ? 'iniş yeri yüzeyine göre' : 'Ay ortalama yarıçapına göre';
}
// Δv bütçesinin bir kademesi: [ad, kalan, gerekli, pay, payın sınıfı, açıklama]
function payRengi(q) {
  if (q.margin < 0) return 'bad';
  return q.base > 0 && q.unplanned > Math.max(5, 0.5 * q.base) ? 'warn' : 'good';
}
function butceSatiri(q, stages) {
  const ad = stages[q.stage] ? stages[q.stage].name : 'Kademe ' + q.stage, kalan = fmt(q.avail, 1);
  const ipucu = `Plan dışı harcama: ${fmt(q.unplanned, 1)} m/s · tasarım payı ${fmt(q.base, 1)} m/s`;
  if (!(q.req > 0)) return [ad, kalan, '—', '(serbest)', 'num ', ipucu];
  return [ad, kalan, fmt(q.req, 1), sg(q.margin, (x) => fmt(x, 1)), 'num ' + payRengi(q), ipucu];
}
function baglanti(s) {
  try { return linkState(s.t, s.r); } catch (err) { return null; }
}
// satırı yeniden yaz: yalnız değişen metin, sınıf, başlık ve açıklama (düğüm yenilenmez, stil/düzen geçersiz kılınmaz)
function satiriYaz(row, tel, bag) {
  const q = row.fn(tel, bag), [txt, cls] = Array.isArray(q) ? q : [q];
  const gizli = txt == null;
  if (row.tr.hidden !== gizli) row.tr.hidden = gizli;
  if (gizli) return;
  if (typeof row.label === 'function') {
    const l = row.label(tel);
    if (l !== row.lastLabel) { row.a.textContent = l; row.lastLabel = l; }
  }
  if (typeof row.tip === 'function') {                                            // iniş yeri değişince yeniden yazılır
    const ip = row.tip(bag);
    if (ip !== row.lastTip) { row.tr.title = ip; row.lastTip = ip; }
  }
  if (txt !== row.last) { row.b.textContent = txt; row.last = txt; }
  const sinif = cls || '';
  if (sinif !== row.cls) { row.b.className = 'num kp-v' + (sinif ? ' ' + sinif : ''); row.cls = sinif; }
}

export class ControlPanel {
  constructor(root) {
    this.root = root; this.trail = []; this.lastT = -Infinity; this.alertSig = '';
    this.rows = []; this.sections = {};
    this.build();
  }

  // ---------------------------------------------------------------- kurulum
  build() {
    const r = this.root;
    r.replaceChildren(); r.classList.add('kp');
    this.el = {};
    r.append(this.baslikKur(), this.uyariKur(), this.kartlariKur(), this.gazKur());
    // telefonda bölümler kapalı başlar (iniş hariç: yalnız inişe yakın görünür): yarım sayfada ana göstergeler kaydırmadan görünsün
    const telefon = typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;
    r.appendChild(this.butceKur(!telefon));
    for (const S of SECTIONS) r.appendChild(this.bolumKur(S, !!S.open && (!telefon || S.id === 'inis')));
    r.appendChild(this.notlariKur());
    for (const cv of [this.orbitCv, this.phaseCv]) if (cv) new ResizeObserver(() => { if (this.tel) this.draw(); }).observe(cv);
  }
  // başlık: evre, rozetler, sonraki olay, sonuç
  baslikKur() {
    const E = this.el;
    E.head = mk('div', 'kp-head');
    E.phase = mk('div', 'kp-phase', 'Bekleniyor…'); E.badges = mk('div', 'kp-badges'); E.next = mk('div', 'kp-next');
    E.result = mk('div', 'kp-result'); E.result.hidden = true;
    E.head.append(E.phase, E.badges, E.next, E.result);
    return E.head;
  }
  uyariKur() {
    const ul = this.el.alerts = mk('ul', 'kp-alerts');
    ul.setAttribute('role', 'status');
    return ul;
  }
  // ana göstergeler: v büyük değer, s alt yazı, f yakıt çubuğu
  kartlariKur() {
    const grid = mk('div', 'kp-grid');
    this.cards = {};
    for (const [id, title] of Object.entries(KARTLAR)) {
      const c = mk('div', 'kp-card'), k = mk('span', 'k', title), v = mk('span', 'kp-big', '—'), s = mk('span', 'kp-sub', ''), b = mk('div', 'track'), f = mk('div', 'fill');
      b.appendChild(f); c.append(k, v, s);
      if (id === 'fuel') c.appendChild(b);
      grid.appendChild(c);
      this.cards[id] = { v, s, f, c, k };
    }
    return grid;
  }
  gazKur() {
    const thr = mk('div', 'kp-thr'), cubuk = mk('div', 'track');
    this.thrLabel = mk('span', 'k', 'Gaz'); this.thrVal = mk('span', 'v', '—'); this.thrFill = mk('div', 'fill thr');
    cubuk.appendChild(this.thrFill);
    thr.append(this.thrLabel, this.thrVal, cubuk);
    return thr;
  }
  butceKur(open) {
    const d = this.sections.budget = acilir(tr('Δv bütçesi (m/s)'), open);
    this.budget = mk('table', 'tbl kp-budget'); this.budget.innerHTML = BUTCE_BASLIGI;
    this.budgetNote = mk('div', 'note kp-note');
    d.append(this.budget, this.budgetNote);
    return d;
  }
  bolumKur(S, open) {
    const d = this.sections[S.id] = acilir(S.title, open), tablo = mk('table', 'tbl kp-tbl'), body = mk('tbody');
    tablo.appendChild(body);
    for (const satir of S.rows) this.rows.push(this.satirKur(satir, body, S.id));
    const ekler = (S.notlar || []).map((n) => mk('div', 'note kp-note', n));
    if (S.canvas) {
      const cv = this[S.canvas + 'Cv'] = mk('canvas', 'kp-canvas');
      cv.id = 'kp-' + S.canvas;
      ekler.unshift(cv);
    }
    d.append(...(S.ustte ? [...ekler, tablo] : [tablo, ...ekler]));
    d.addEventListener('toggle', () => {                                          // açılınca değerler hemen yazılsın
      if (d.open) for (const x of this.rows) if (x.sec === S.id) x.last = null;
    });
    return d;
  }
  satirKur([label, fn, tip], body, sec) {
    const ad = typeof label === 'string' ? label : '';
    const satir = mk('tr'), a = mk('td', 'kp-k', ad), b = mk('td', 'num kp-v', '—');
    if (typeof tip === 'string') satir.title = tip;
    satir.append(a, b); body.appendChild(satir);
    return { tr: satir, a, b, fn, label, tip, last: '', cls: '', lastLabel: ad, sec };
  }
  notlariKur() {
    const d = acilir('Fizik notları'), ul = mk('ul', 'kp-notes');
    for (const n of NOTES) ul.appendChild(mk('li', null, n));
    d.appendChild(ul);
    return d;
  }

  // ---------------------------------------------------------------- iniş izi
  reset() { this.trail = []; this.lastT = -Infinity; }
  // iz worker'ın yol noktalarından da dolar (missioncharts.js addSamples): sekme kapalıyken ya da olaya atlanınca alçalma yolu eksik kalmaz. v: dikey hız (m/s), h: iniş yerine göre irtifa (m)
  izEkle(t, v, h) {
    const son = this.trail[this.trail.length - 1];
    if (!(h < 3000) || (son && !(t > son.t))) return;
    this.trail.push({ t, v, h });
    if (this.trail.length > IZ_EN_COK) this.trail.shift();
  }
  // faz düzlemi izi: yalnız iniş yakınında, zaman geriye giderse (olaya atlama) sıfırla
  iziSurdur(tel) {
    const L = tel.land;
    if (tel.t < this.lastT - 1e-6) this.trail = [];
    this.lastT = tel.t;
    if (!L || L.h > 3.2) { this.trail = []; return; }
    const son = this.trail[this.trail.length - 1];
    if (L.h < 3 && (!son || tel.t - son.t > 0.5)) this.izEkle(tel.t, L.vz * 1000, L.h * 1000);
  }

  // ---------------------------------------------------------------- her güncelleme
  // s: çalışan görev durumu (worker); c: { stages, design, events, nominal, siteIcrf, rSite, tLaunch, phaseName, next }
  update(s, c) {
    let tel;
    try {
      tel = T.computeTelemetry(s, { stages: c.stages, siteIcrf: c.siteIcrf, rSite: c.rSite, tLaunch: c.tLaunch });
    } catch (err) { setText(this.el.phase, 'Telemetri hesaplanamadı'); console.error(err); return; }
    this.tel = tel; this.s = s;
    const budget = T.dvBudget(c.design, c.nominal, c.events, s, c.stages), uyarilar = T.alerts(tel, budget.rows, { stages: c.stages, rSite: c.rSite });
    const risk = T.touchRisk(tel);
    this.basligiYaz(tel, s, c);
    this.sonucuYaz(s.done ? s.result : null);
    this.uyarilariYaz(uyarilar);
    this.kartlariYaz(tel, T.LANDING_PHASES.has(s.phase), risk);
    this.yakitVeGaz(tel);
    this.butceyiYaz(budget.rows, c);
    this.satirlariYaz(tel, this.satirBaglami(s, c, risk));
    this.sections.inis.hidden = !(tel.land && (T.LANDING_PHASES.has(s.phase) || tel.land.h < 30));
    this.iziSurdur(tel);
    this.draw();
  }
  basligiYaz(tel, s, c) {
    setText(this.el.phase, c.phaseName(s.phase));
    const html = rozetler(tel, s);
    if (html !== this.badgeHtml) { this.badgeHtml = html; this.el.badges.innerHTML = html; }               // rozetler yalnız değişince yeniden kurulur
    setText(this.el.next, siradakiOlay(s, c));
  }
  sonucuYaz(R) {
    const el = this.el.result;
    el.hidden = !R;
    if (!R) return;
    const cls = 'kp-result ' + (R.ok ? 'good' : 'bad');
    if (el.className !== cls) el.className = cls;
    setText(el, sonucMetni(R));
  }
  uyarilariYaz(uyarilar) {
    const sig = uyarilar.map((a) => a.level + a.text).join('|'), ul = this.el.alerts;
    if (sig === this.alertSig) return;
    this.alertSig = sig;
    ul.replaceChildren(...uyarilar.map((a) => mk('li', 'kp-al ' + a.level, a.text)));
    ul.hidden = !uyarilar.length;
  }
  // irtifa kartı HUD ile aynı tanım: Ay'da ortalama yarıçap, yalnız motorlu inişte (PDI → temas) iniş yeri yüzeyi
  kartlariYaz(tel, inisEvresi, risk) {
    const C = this.cards, onSite = tel.isMoon && tel.altSite != null && inisEvresi;
    const surf = onSite && tel.altSite < 50;                                       // HUD gibi: yüzeye göre hız yalnız motorlu inişte, iniş yerinin yakınında birincil
    setBig(C.alt.v, km(onSite ? tel.altSite : tel.alt)); setText(C.alt.s, irtifaBasvurusu(tel, onSite));
    setBig(C.spd.v, spd(surf ? tel.vRel : tel.v)); setText(C.spd.s, surf ? 'yüzeye göre' : `${tel.body} merkezine göre, eylemsiz`);
    setBig(C.vz.v, dikeyOk(tel.vr) + spd(Math.abs(tel.vr))); setText(C.vz.s, `yatay ${spd(surf ? tel.vRelH : tel.vt)}`);
    C.vz.c.classList.toggle('bad', risk);
  }
  yakitVeGaz(tel) {
    const F = this.cards.fuel, oran = tel.propFrac, acik = tel.F > 0;
    setText(F.v, oran != null ? `%${fmt(100 * oran, 1)}` : '—'); setText(F.s, tel.stage ? `${tel.stage.name}: ${fmt(tel.prop, 0)} kg` : '');
    setWidth(F.f, Math.max(0, Math.min(100, 100 * (oran || 0))).toFixed(1) + '%');
    F.f.classList.toggle('low', oran != null && oran < 0.1);
    setText(this.thrVal, acik ? `%${fmt(100 * tel.thr, 0)} · ${fmt(tel.F, 1)} kN` : 'kapalı');
    setWidth(this.thrFill, (100 * (acik ? tel.thr : 0)).toFixed(1) + '%');
  }
  butceyiYaz(satirlar, c) {
    const L = satirlar.map((q) => butceSatiri(q, c.stages)), sig = JSON.stringify(L);
    if (sig !== this.budgetSig) { this.budgetSig = sig; this.butceTablosu(L); }                           // tablo yalnız değerleri değişince yeniden kurulur
    const nominal = c.nominal && Object.keys(c.nominal).length;
    setText(this.budgetNote, (nominal ? 'Gerekli: bozulmasız (nominal) uçuşun kalan manevraları.' : 'Gerekli: tasarım tahmini (nominal uçuş hesaplanıyor).')
      + ' Pay = kalan − gerekli; plan dışı harcama payı azaltır.');
  }
  butceTablosu(L) {
    this.budget.tBodies[0].replaceChildren(...L.map(([ad, kalan, gerekli, pay, payCls, ipucu]) => {
      const satir = mk('tr');
      satir.append(mk('td', undefined, ad), mk('td', 'num', kalan), mk('td', 'num', gerekli), mk('td', payCls, pay));
      satir.title = ipucu;
      return satir;
    }));
  }
  // satır işlevlerinin ikinci girdisi (controlrows.js)
  satirBaglami(s, c, risk) {
    const gudumlu = s.landing && s.opt !== undefined && T.LANDING_PHASES.has(s.phase);
    return { rSite: c.rSite, touchCls: risk ? 'warn' : null, temas: s.done && !!s.result && s.result.ok, landing: gudumlu ? s.landing : null, opt: s.opt, link: baglanti(s) };
  }
  satirlariYaz(tel, bag) {
    for (const row of this.rows) if (this.sections[row.sec].open) satiriYaz(row, tel, bag);               // kapalı bölüm: hesaplanmaz, yazılmaz
  }
}
mixin(ControlPanel, ControlDraw);
