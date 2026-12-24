// Ay görevi › 1. adım: fırlatma rampası seçimi (dünyadaki yörüngesel rampalar, data/pads.json), rampa bilgisi (menzil, eğim aralığı, kalkış maliyeti),
// fırlatma anının hava durumu (weather.js) ve fırlatma penceresi tarayıcısının tablosu. Görevi app.js tasarlar; bu modül yalnız arayüzdür.
import { padIndex, siteOf, padShort, padAllowed, homeSite, rangeOf, inclRange, minIncl, ROCKET_PADS, LEGACY_SITE, V_EQ, DEFAULT_PAD_ID } from './pads.js';
import { launchWeather, STATUS_TR, WX_SOURCES } from './weather.js';
import { fmt } from './format.js';
import { utcMsFromT } from './engine.js';
import { $ } from './uiutil.js';
import { ns, ew, t, LOC } from './i18n.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const COUNTRY_TR = { US: 'ABD', RU: 'Rusya', KZ: 'Kazakistan', CN: 'Çin', FR: 'Fransız Guyanası (Fransa)', GF: 'Fransız Guyanası (Fransa)', JP: 'Japonya', IN: 'Hindistan', NZ: 'Yeni Zelanda',
  KP: 'Kuzey Kore', KR: 'Güney Kore', IR: 'İran', IL: 'İsrail', BR: 'Brezilya', AU: 'Avustralya', GB: 'Birleşik Krallık', NO: 'Norveç', SE: 'İsveç', KE: 'Kenya', DZ: 'Cezayir', IT: 'İtalya', ES: 'İspanya', MH: 'Marshall Adaları', XX: 'Deniz / diğer' };

export class LaunchUI {
  constructor({ onSite, onScan, onPick, getRocket, onDay, onPickInc }) {
    this.onSite = onSite; this.onScan = onScan; this.onPick = onPick; this.getRocket = getRocket; this.onDay = onDay; this.onPickInc = onPickInc;
    this.dayBtn = $('#btnDay'); this.dayTb = $('#daytable tbody'); this.dayMsg = $('#dayMsg');
    this.dayBtn.addEventListener('click', () => this.onDay && this.onDay());
    this.dayTb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-inc]'); if (tr && this.onPickInc) this.onPickInc(+tr.dataset.inc); });
    this.sel = $('#padSel'); this.info = $('#padInfo'); this.wx = $('#wxBox'); this.scanBtn = $('#btnScan'); this.scanTb = $('#wintable tbody'); this.scanMsg = $('#winMsg');
    this.pads = new Map(); this.site = null; this.wxSeq = 0;
    this.ready = fetch('data/pads.json').then((r) => (r.ok ? r.json() : null)).then((j) => { this.pads = padIndex(j); this.meta = j; this.fill(); }).catch(() => { this.info.textContent = 'Rampa listesi yüklenemedi; varsayılan KSC LC-39B kullanılıyor.'; });
    this.sel.addEventListener('change', () => { const id = +this.sel.value; this.site = id ? siteOf(this.pads.get(id)) : null; this.renderInfo(); this.onSite && this.onSite(this.site); });
    this.scanBtn.addEventListener('click', () => this.onScan && this.onScan());
    this.scanTb.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-date]'); if (tr && this.onPick) this.onPick(tr.dataset.date); });
  }
  fill() {
    const sel = this.sel; sel.replaceChildren();
    const def = el('option', null, `${LEGACY_SITE.short} — varsayılan (hazır tasarımlar)`); def.value = '0'; sel.append(def);
    // listedeki LC-39B (LL2 4) varsayılanın kendisi: ayrıca listelenmez
    const groups = new Map();
    for (const p of this.pads.values()) {
      const g = t(COUNTRY_TR[/Algeria/.test(p.loc) ? 'DZ' : p.cc || 'XX'] || p.country || p.cc);         // Hammaguir: kaynak ülkeyi Fransa yazar, FR kodu burada Guyana'dır
      if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p);
    }
    for (const g of [...groups.keys()].sort((a, b) => a.localeCompare(b, LOC))) {
      const og = document.createElement('optgroup'); og.label = g;
      for (const p of groups.get(g).sort((a, b) => b.n - a.n)) {
        if (p.id === DEFAULT_PAD_ID) continue;
        const o = el('option', null, t(p.n === 1 ? '{0} · {1} (1 fırlatma{2})' : '{0} · {1} ({2} fırlatma{3})', p.loc.replace(/,.*$/, ''), padShort(p.name), ...(p.n === 1 ? [] : [p.n]), p.active ? '' : t(', etkin değil'))); o.value = String(p.id); og.append(o);
      }
      sel.append(og);
    }
    this.syncRocket(); this.setSite(this.site);
  }
  // seçili roket yalnız gerçek rampalarından fırlayabilir: diğerleri devre dışı (varsayılan LC-39B de: Vulcan ve Falcon oradan fırlamaz)
  syncRocket() {
    const rk = this.getRocket ? this.getRocket() : null;
    for (const o of this.sel.querySelectorAll('option')) { const id = +o.value; o.disabled = !!(rk && !padAllowed(rk, id)); }
    this.setSite(this.site);
  }
  // site yokken tasarımın kullandığı rampa: roketin kendi rampası (design.js; LC-39B'den fırlayan rokette null = varsayılan)
  homeSite() { const rk = this.getRocket ? this.getRocket() : null; return rk ? homeSite(rk) : null; }
  // roket için rampa değişikliği: undefined = gerek yok; null = varsayılan LC-39B (roket oradan fırlayabiliyorsa: SLS, Saturn V); yoksa ilk gerçek rampası
  padFor(rocket) {
    const cur = this.site ? this.site.id : 0;
    if (padAllowed(rocket, cur)) return undefined;
    if (padAllowed(rocket, DEFAULT_PAD_ID)) return null;
    const p = this.pads.get((ROCKET_PADS[rocket] || [])[0]); return p ? siteOf(p) : homeSite(rocket) || undefined;
  }
  setSite(site) {
    this.site = site && site.id ? site : null;
    const eff = this.site || this.homeSite();
    this.sel.value = String(eff ? eff.id : 0);
    if (eff && this.sel.value !== String(eff.id)) this.sel.value = '0';
    this.renderInfo();
  }
  renderInfo() {
    const eff = this.site || this.homeSite(), s = eff || LEGACY_SITE, p = eff ? this.pads.get(eff.id) : null, r = p ? rangeOf(p.loc) : { name: 'Doğu Menzili', az: [35, 120] };
    const ir = s.az ? inclRange(s.lat, s.az) : [minIncl(s.lat), 90];
    const lat = `${fmt(Math.abs(s.lat), 3)}° ${ns(s.lat)}`, lon = `${fmt(Math.abs(s.lon), 3)}° ${ew(s.lon)}`;
    const m = [];
    m.push(`${p ? `${p.loc} · ${p.name}` : eff ? eff.name : LEGACY_SITE.name + ' (varsayılan)'} — ${lat}, ${lon}.`);
    m.push(r ? `${r.name}: izinli azimut ${r.az[0]}°–${r.az[1]}° → park eğimi ${ir ? `${fmt(ir[0], 1)}°–${fmt(ir[1], 1)}°` : 'yok'}.` : `Menzil güvenliği sınırı verisi yok: yalnız enlem sınırı (eğim ≥ ${fmt(minIncl(s.lat), 1)}°).`);
    m.push(`Dünya dönüşünün katkısı ${fmt(V_EQ * 1000, 0)}·cos i m/s; en düşük eğimde ${fmt(V_EQ * 1000 * Math.cos((ir ? ir[0] : minIncl(s.lat)) * Math.PI / 180), 0)} m/s (Florida 28,5° için ${fmt(V_EQ * 1000 * Math.cos(28.5 * Math.PI / 180), 0)} m/s).`);
    this.info.replaceChildren(document.createTextNode(m.join(' ')));
    if (p && p.wiki) { const a = el('a', null, 'Rampa hakkında'); a.href = p.wiki; a.target = '_blank'; a.rel = 'noopener noreferrer'; this.info.append(a); }
    const src = el('small', null, ` · Rampa listesi: ${this.meta ? this.meta.kaynak + ', ' + this.meta.derlendi : 'Launch Library 2'}`); this.info.append(src);
  }
  // tasarlanan görev: kalkış özeti + fırlatma anının hava durumu
  async showDesign(D) {
    const id = ++this.wxSeq, L = D.LAUNCH, s = { lat: L.lat ?? LEGACY_SITE.lat, lon: L.lon ?? LEGACY_SITE.lon };
    const A = D.ASCENT, box = this.wx; box.replaceChildren();
    const head = el('div', 'wx-head');
    head.append(el('b', null, 'Kalkış'), document.createTextNode(` ${(L.site || '').replace(/\s*\(.*$/, '')}: azimut ${fmt(L.az, 1)}°, park eğimi ${fmt(D.inc, 1)}°` +
      (A ? ` · dönüş katkısı ${fmt(V_EQ * 1000 * Math.cos(D.inc * Math.PI / 180), 0)} m/s, 28,5°'ye göre ${A.dvPen >= 0 ? '+' : '−'}${fmt(Math.abs(A.dvPen), 1)} m/s` : '')));
    box.append(head);
    if (D.TLI_NEED != null && D.STAGES && D.STAGES[0] && D.STAGES[0].rocket && D.STAGES[0].rocket !== 'GENEL') {
      const m = D.STAGES[0].prop - D.TLI_NEED;
      box.append(el('div', 'wx-line', `TLI kademesi: park yörüngesinde ${fmt(D.STAGES[0].prop, 0)} kg yakıt, TLI${D.RAISE ? ' ve yükseltme' : ''} için ${fmt(D.TLI_NEED, 0)} kg gerekli → yakıt payı ${m >= 0 ? '+' : '−'}${fmt(Math.abs(m), 0)} kg.`));
    }
    const wl = el('div', 'wx-line', 'Hava durumu yükleniyor…'); box.append(wl);
    const tMs = utcMsFromT(D.LAUNCH.t_launch);
    const res = await launchWeather(s.lat, s.lon, tMs);
    if (id !== this.wxSeq) return;
    this.renderWx(wl, res, tMs);
  }
  renderWx(node, res, tMs) {
    node.replaceChildren();
    const when = new Date(tMs).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    if (res.status === 'na') { node.append(document.createTextNode(`Hava (${when}): veri yok — ${res.why}.`)); return; }
    const badge = el('span', 'wx-badge ' + res.status, STATUS_TR[res.status]);
    node.append(el('b', null, `Hava (${when}, ${res.kind === 'past' ? 'geçmiş, model' : 'model tahmini'}): `), badge);
    const ul = el('ul', 'wx-checks');
    for (const c of res.checks) { const li = el('li', 'st-' + c.st); li.append(el('span', 'k', c.k), el('span', 'v', c.v), el('span', 'r', STATUS_TR[c.st])); li.title = c.rule; ul.append(li); }
    node.append(ul);
    if (res.status !== 'go') {                                                         // hava uygun değil/riskli: aynı günün diğer fırsatları
      const b = el('button', 'sm', 'Günün diğer fırsatlarını havayla değerlendir'); b.type = 'button';
      b.addEventListener('click', () => { this.onDay && this.onDay(); this.dayTb.closest('table').scrollIntoView({ block: 'nearest' }); });
      node.append(b);
    }
    const src = el('small', 'wx-src', 'Kurallar yaklaşık (saatlik model verisi): ');
    WX_SOURCES.forEach((x, i) => { const a = el('a', null, x.t); a.href = x.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; src.append(a); if (i < WX_SOURCES.length - 1) src.append(document.createTextNode(' · ')); });
    node.append(src);
  }
  // günlük pencere tablosu: rows = [{ inc, D, cost, margin, wx, err, busy }], pick = { index, why }
  setDay(rows, msg = '', busy = false, pick = null) {
    this.dayBtn.disabled = busy; this.dayMsg.textContent = msg;
    const tb = this.dayTb; tb.replaceChildren();
    rows.forEach((r, i) => {
      const tr = el('tr');
      if (r.D) {
        const D = r.D, L = D.LAUNCH, ms = utcMsFromT(L.t_launch), rec = pick && pick.index === i;
        tr.dataset.inc = String(D.inc); tr.className = 'pick' + (rec ? ' best' : ''); tr.title = rec ? 'Önerilen: ' + pick.why : 'Bu fırsatla görevi kur';
        tr.append(el('td', null, (rec ? '★ ' : '') + new Date(ms).toISOString().slice(0, 16).replace('T', ' ')), el('td', 'num', fmt(L.az, 0) + '°'), el('td', 'num', fmt(D.inc, 1) + '°'),
          el('td', 'num', fmt(D.sunElAtLanding, 1) + '°'), el('td', 'num', fmt(r.cost, 0)), el('td', null, r.margin == null ? '—' : (r.margin >= 0 ? '+' : '−') + fmt(Math.abs(r.margin), 0) + ' kg'));
        const w = el('td'); w.append(el('span', 'wx-badge ' + (r.wx ? r.wx.status : 'na'), r.wx ? (r.wx.status === 'na' ? '—' : STATUS_TR[r.wx.status]) : '…'));
        if (r.wx) w.title = r.wx.why || (r.wx.checks || []).filter((c) => c.st !== 'go').map((c) => `${t(c.k)}: ${t(c.v)}`).join(' · ') || 'tüm ölçütler uygun';
        tr.append(w);
      } else { const td = el('td', null, `eğim ${fmt(r.inc, 1)}°: ${r.busy ? 'hesaplanıyor…' : r.err || '—'}`); td.colSpan = 7; tr.append(td); }
      tb.append(tr);
    });
  }
  // pencere tarayıcı tablosu: rows = [{ date, D, wx, err, busy }]
  setScan(rows, msg = '', busy = false) {
    this.scanBtn.disabled = busy; this.scanMsg.textContent = msg;
    const tb = this.scanTb; tb.replaceChildren();
    const ok = rows.filter((r) => r.D), best = ok.length ? Math.min(...ok.map((r) => r.cost)) : null;
    for (const r of rows) {
      const tr = el('tr');
      if (r.D) {
        const D = r.D, L = D.LAUNCH, ms = utcMsFromT(L.t_launch); tr.dataset.date = new Date(ms).toISOString().slice(0, 10); tr.className = 'pick' + (r.cost === best ? ' best' : ''); tr.title = 'Bu pencereyle görevi kur';
        const d = r.cost - best;
        tr.append(el('td', null, new Date(ms).toISOString().slice(0, 16).replace('T', ' ')), el('td', 'num', fmt(L.az, 0) + '°'), el('td', 'num', fmt(D.inc, 1) + '°'),
          el('td', 'num', fmt(r.dvTot, 0)), el('td', 'num', fmt(r.cost, 0)), el('td', 'num ' + (d > 0.5 ? 'worse' : 'better'), d > 0.5 ? '+' + fmt(d, 0) : 'en az'),
          el('td', null, r.margin == null ? '—' : (r.margin >= 0 ? '+' : '−') + fmt(Math.abs(r.margin), 0) + ' kg'));
        const w = el('td'); w.append(el('span', 'wx-badge ' + (r.wx ? r.wx.status : 'na'), r.wx ? (r.wx.status === 'na' ? '—' : STATUS_TR[r.wx.status]) : '…'));
        if (r.wx) w.title = r.wx.why || (r.wx.status === 'nogo' ? 'Bu fırsatta hava uygun değil: pencereyi kurup günlük pencerede diğer fırsatlara bakın' : ''); tr.append(w);
      } else {
        const td = el('td', null, r.busy ? `${r.from}: hesaplanıyor…` : `${r.from}: ${r.err || '—'}`); td.colSpan = 8; tr.append(td);
      }
      tb.append(tr);
    }
  }
}
