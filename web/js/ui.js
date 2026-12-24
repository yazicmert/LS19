// LS19 arayüzü: HUD, görev paneli (olaylar, Δv bütçesi, grafikler, yörünge öğeleri)
import * as E from './engine.js';
import { STAGES } from './mission.js';
import { VIEW, LUNAR_SITES, DEFAULT_SITE, siteOf, planTime } from './moonsite.js';
import { ControlPanel } from './controlpanel.js';
import { sunElevationAtSite, PROFILES, normalizeConfig, validLander } from './design.js';
import { ROCKETS, ROCKET_IDS, DEFAULT_ROCKET, rocketOf, tliCapacity, parkPropellant, isRocket, CUSTOM_ID, customSpec, setCustomRocket } from './rockets.js';
import { ROCKET_INFO } from './rocketinfo.js';
import { dvKeys, DV_NAMES, dvFromEvents } from './dvbudget.js';
import { fmt, fmtDur, olayAni } from './format.js';
import { ns, ew, t as tr, translateText } from './i18n.js';
import { homeSite, LEGACY_SITE } from './pads.js';

import { ellipsoidAlt, OMEGA_E } from './geo.js';
import { linkState, shadowAt, envAt, stationById, NET_NAME, HANDOVER_KM } from './groundnet.js';
import { LANDING_PHASES } from './telemetry.js';
import { $, setText, setWidth, utcShort } from './uiutil.js';
import { temasT } from './brifingtext.js';
import { mixin } from './mixin.js';
import { PickCard } from './pickcard.js';
import { SatPanel } from './satpanel.js';
import { FlightTools } from './flighttools.js';
import { LineChart } from './linechart.js';
;

const PHASE_TR = { KALKIS: 'Kalkış (canlandırma; fizik yörüngeye girişte başlar)', PARK: 'Park yörüngesi', YUKSELTME: 'Yörünge yükseltme: eliptik park yörüngesi', TLI: "Ay'a transfer yakışı (TLI)", SUZULME: 'Serbest süzülme', 'MCC-1': 'Orta rota düzeltmesi 1',
  'MCC-2': 'Orta rota düzeltmesi 2', 'MCC-3': 'Orta rota düzeltmesi 3', LOI: 'Ay yörüngesine giriş (LOI)', AY_YORUNGESI: 'Ay yörüngesi',
  DOI: 'İniş yörüngesine geçiş (DOI)', INIS_SUZULME: "15 km'ye alçalış", PDI: 'Motorlu iniş: frenleme', YAKLASMA: 'Motorlu iniş: yaklaşma',
  SON_INIS: 'Son iniş', INDI: 'Yüzeyde', NRI: 'Halo yörüngesine giriş (NRI)', HALO: 'Halo yörüngesinde', DEP: "Halo'dan ayrılış yakışı",
  TRANSFER: "LLO'ya iniş transferi" };
const phaseName = (p) => PHASE_TR[p] || (/^SK-\d+$/.test(p) ? `İstasyon tutma yakışı (${p})` : /^RAISE-\d+$/.test(p) ? `Yörünge yükseltme yakışı ${p.slice(6)}` : p);
// gösterim olayları (groundnet.js; fizik değil): iletişim ve gölge. Ad, günlük metni ve HUD'daki kısa ad
const stName = (id) => { const s = stationById(id); return s ? (s.net === 'DSN' ? `${s.name} (${s.id})` : s.name) : id || '—'; };
const shadowOf = (by) => (by === 'Ay' ? "Ay'ın gölgesi" : "Dünya'nın gölgesi");
const DISP_SHORT = { LOS: 'LOS', AOS: 'AOS', ECL_IN: 'Gölgeye giriş', ECL_OUT: 'Gölgeden çıkış', HANDOVER: 'İstasyon devri', NET: 'Ağ devri' };
function dispText(e) {
  switch (e.key) {
    case 'LOS': return e.cause === 'moon' ? `LOS: ${stName(e.from)} ile bağlantı kesildi — Ay araç ile Dünya arasında` : `LOS: ${stName(e.from)} ile bağlantı kesildi — ufkun üstünde istasyon yok`;
    case 'AOS': return e.dur != null ? `AOS: ${stName(e.to)} bağlantıyı aldı (LOS süresi ${fmtDur(e.dur)})` : `AOS: ${stName(e.to)} bağlantıyı aldı`;
    case 'HANDOVER': return `İstasyon devri: ${stName(e.from)} → ${stName(e.to)}`;
    case 'NET': return `Ağ devri: ${NET_NAME.NSN} → ${NET_NAME.DSN} (Dünya'dan ~${fmt(HANDOVER_KM, 0)} km; Artemis I'de olduğu gibi) · ${stName(e.to)}`;
    case 'ECL_IN': return `Gölgeye giriş: ${shadowOf(e.by)}`;
    case 'ECL_OUT': return e.dur != null ? `Gölgeden çıkış: ${shadowOf(e.by)} (gölgede ${fmtDur(e.dur)})` : `Gölgeden çıkış: ${shadowOf(e.by)}`;
    default: return e.key;
  }
}
// sayaç öneki: yakışlar ateşlemeye kalan süre (TIG−, time of ignition), diğer olaylar "kalan"; görev saati (T±) ile karışmasın
const BURN_KEYS = /^(TLI|MCC-\d|LOI|NRI|DEP|DOI|PDI|SK-\d+|RAISE-\d+)$/;
const countdown = (key, dt) => (BURN_KEYS.test(key || '') ? 'TIG−' + fmtDur(Math.max(0, dt)) : tr('kalan {0}', fmtDur(Math.max(0, dt))));
const sameCfg = (a, b) => JSON.stringify(normalizeConfig(a)) === JSON.stringify(normalizeConfig(b));
// roket kartı: ad, durum, rampa; TLI kademesi; türetilmiş TLI kapasitesi (rockets.js)
function rocketCard(id) {
  const r = ROCKETS[id], st = r.stage, cap = tliCapacity(id), w = document.createElement('div'), b = document.createElement('button');
  w.className = 'rcard'; b.className = 'optcard'; b.type = 'button'; b.dataset.rocket = id;
  const t = document.createElement('b'); t.textContent = r.name;
  const sm = document.createElement('small');
  sm.textContent = `${r.status} · ${homeSite(id) || !r.ref ? r.pad : LEGACY_SITE.short + (r.pad === LEGACY_SITE.short ? '' : ` (gerçekte çoğu ${r.pad})`)}. TLI kademesi${st.name === 'TLI kademesi' ? '' : ' ' + st.name}${st.engine ? ' (' + st.engine + ')' : ''}: ${fmt(st.T, 1)} kN, Isp ${fmt(st.isp, 1)} s, ${st.prop}` +
    (cap ? ` · TLI kapasitesi ≈ ${fmt(cap / 1000, 1)} t` : ' · yakıt göreve göre boyutlanır');
  b.append(t, sm); w.append(b);
  if (ROCKET_INFO[id]) {                                                   // bilgi kartı (3B, tarihçe, görevler, kaynaklar)
    const i = document.createElement('button'); i.className = 'rinfo'; i.type = 'button'; i.dataset.rocketInfo = id; i.textContent = 'ⓘ';
    i.title = `${r.name}: 3B model, tarihçe, görevler ve kaynaklar`; i.setAttribute('aria-label', i.title); w.append(i);
  }
  return w;
}
const DATE_MIN = '1850-01-01', DATE_MAX = '2149-12-01';        // de440s kapsamı (1849-12 … 2150-01) içinde, görev süresi payıyla

export class UI {
  constructor(world, send) {
    this.world = world; this.send = send;
    this.events = []; this.plan = []; this.t0 = 0; this.tLaunch = 0; this.dispEvents = []; this.fc = null; this.fcSig = '';
    this.series = { t: [], alt: [], spd: [], gecis: [] }; this.lastSample = -Infinity;
    this.lastHud = 0; this.lastEph = 0; this.tab = 'gorev'; this.nominal = null; this.live = null; this.design = null;
    this.skyTab = 'takip';
    document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    // sekmeler arasında ok tuşlarıyla gezinme (erişilebilirlik)
    document.querySelectorAll('.tabs').forEach((nav) => nav.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const bs = [...nav.querySelectorAll('.tab')], i = bs.indexOf(document.activeElement); if (i < 0) return;
      const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; n.focus(); this.setTab(n.dataset.tab); e.preventDefault();
    }));
    this.charts = [new LineChart($('#chartAlt'), 'İrtifa', 'km', true), new LineChart($('#chartSpd'), 'Hız', 'km/s', false)];
    $('#chartInis').addEventListener('click', (e) => { const b = e.currentTarget; b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); this.drawCharts(); });
    this.cp = new ControlPanel($('#tab-kontrol')); this.lastS = null;
    // görev tarihi: seçilen günden itibaren ilk uygun pencere için tarayıcıda yeniden tasarım
    const go = (d) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(d || '') || d < DATE_MIN || d > DATE_MAX) { this.designMsg(`Tarih ${DATE_MIN.slice(0, 4)}–${DATE_MAX.slice(0, 4)} arasında olmalı (JPL DE440 kapsamı).`); return; }
      this.onDesign && this.onDesign(d);
    };
    $('#btnDesign').addEventListener('click', () => go($('#dateInput').value));
    $('#dateInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e.target.value); e.stopPropagation(); });
    document.querySelectorAll('.presets [data-date]').forEach((b) => b.addEventListener('click', () =>
      go(b.dataset.date === 'today' ? new Date().toISOString().slice(0, 10) : b.dataset.date)));
    // görev yapılandırması (modüler park yörüngeleri)
    $('#cfgProfile').addEventListener('change', (e) => { if (PROFILES[e.target.value]) this.setConfig(PROFILES[e.target.value].cfg); });
    // Ay iniş yeri (moonsite.js): değişince Tasarla ile görev o yere yeniden tasarlanır
    const ms = $('#cfgMoonSite');
    for (const [id, S] of Object.entries(LUNAR_SITES)) { const o = document.createElement('option'); o.value = id; o.textContent = S.name; ms.appendChild(o); }
    ms.value = DEFAULT_SITE; ms.addEventListener('change', () => { this.moonSiteInfo(); this.syncProfileSel(); });
    this.moonSiteInfo();
    for (const id of ['cfgEh', 'cfgEi', 'cfgEr', 'cfgRn', 'cfgRa', 'cfgMt', 'cfgHp', 'cfgHr', 'cfgLh', 'cfgLr'])
      $('#' + id).addEventListener('change', () => { this.syncProfileSel(); this.syncCfgVis(); });
    document.querySelectorAll('.cfg input').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go($('#dateInput').value); }));
    // fırlatma aracı (roket): kartlar rockets.js'ten
    this.rocket = DEFAULT_ROCKET; this.site = null; this.lander = null;          // lander: kullanıcının iniş aracı (design.js validLander) ya da null
    const rc = $('#rocketCards');
    if (rc) { for (const id of ROCKET_IDS) rc.append(rocketCard(id)); rc.addEventListener('click', (e) => {
      const inf = e.target.closest('[data-rocket-info]'); if (inf) { this.onRocketInfo && this.onRocketInfo(inf.dataset.rocketInfo); return; }
      const b = e.target.closest('[data-rocket]'); if (b && this.onRocket) this.onRocket(b.dataset.rocket);
    }); }
    this.setRocket(DEFAULT_ROCKET);
    this.setConfig(PROFILES.APOLLO.cfg);
    $('#btnCompare').addEventListener('click', () => this.onCompare && this.onCompare());
  }
  // ------------------------------------------------------------------ görev yapılandırması
  getConfig() {
    const n = (id) => parseFloat($('#' + id).value);
    return normalizeConfig({ rocket: this.rocket, ozel: this.rocket === CUSTOM_ID ? customSpec() : undefined, lander: this.lander || undefined, site: this.site || undefined, moonSite: $('#cfgMoonSite').value, earth: { h: n('cfgEh'), inc: n('cfgEi'), revs: n('cfgEr'), raise: { n: n('cfgRn') || 0, ha: n('cfgRa') } },
      moon: { type: $('#cfgMt').value, llo: { h: n('cfgLh'), revs: n('cfgLr') }, halo: { preset: $('#cfgHp').value, revs: n('cfgHr') } } });
  }
  setConfig(c) {
    const cfg = normalizeConfig(c), set = (id, v) => ($('#' + id).value = v);
    set('cfgEh', cfg.earth.h); set('cfgEi', cfg.earth.inc); set('cfgEr', cfg.earth.revs); set('cfgRn', cfg.earth.raise.n); set('cfgRa', cfg.earth.raise.ha); set('cfgMt', cfg.moon.type);
    set('cfgHp', cfg.moon.halo.preset); set('cfgHr', cfg.moon.halo.revs); set('cfgLh', cfg.moon.llo.h); set('cfgLr', cfg.moon.llo.revs);
    if (c && c.ozel) setCustomRocket(c.ozel);                               // kullanıcının roketi (tanımı yapılandırmada)
    if (c && 'lander' in c) this.lander = validLander(c.lander);            // kullanıcının iniş aracı (yoksa varsayılan araç)
    if (c && 'rocket' in c) this.setRocket(c.rocket);                     // profiller roketi taşımaz: seçili roket kalır
    if (c && 'moonSite' in c) { $('#cfgMoonSite').value = cfg.moonSite || DEFAULT_SITE; this.moonSiteInfo(); }     // profiller iniş yerini taşımaz: seçili yer kalır
    if (c && 'site' in c) { this.site = c.site || null; this.onSiteSync && this.onSiteSync(this.site); }   // rampa da (profiller taşımaz)
    this.syncProfileSel(); this.syncCfgVis();
  }
  // profil eşleşmesi roketten bağımsız; rampa profilin eğimini kendi sınırına çekiyorsa (ör. Baykonur ≥ 46°) yine aynı profil sayılır
  profileKeyOf(cfg) { const c = { ...cfg, rocket: undefined }; return Object.keys(PROFILES).find((k) => sameCfg({ ...PROFILES[k].cfg, site: cfg.site, moonSite: cfg.moonSite }, c)) || 'CUSTOM'; }
  // seçili iniş yerinin koordinatı ve yerel yarıçapının kaynağı (Apollo 11: ölçülmüş LOLA yaması; öteki yerler: küresel LOLA dokusundan, ≈ ±0,1 km)
  moonSiteInfo(note = '') {
    const S = siteOf($('#cfgMoonSite').value), el = $('#moonSiteInfo'); if (!el) return;
    const ll = `${fmt(Math.abs(S.latDeg), 4)}° ${ns(S.latDeg)} ${fmt(Math.abs(S.lonDeg), 4)}° ${ew(S.lonDeg)}`;
    el.textContent = (note ? note + '. ' : '') + `${ll} · yerel yarıçap ${fmt(S.r, 2)} km (${S.src}). Değiştirince Tasarla'ya bas.`;
    el.classList.toggle('warn', !!note);
  }
  // roket seçimi (yalnız arayüz durumu; görevi app.js yeniden tasarlar). pay: iniş aracı kütlesi (kg; tasarım varsa ondan)
  setRocket(id, msg = '') {
    this.rocket = isRocket(id) ? id : DEFAULT_ROCKET;
    document.querySelectorAll('[data-rocket]').forEach((b) => b.classList.toggle('on', b.dataset.rocket === this.rocket));
    this.rocketInfo(msg);
  }
  rocketInfo(msg = '') {
    const el = $('#rocketInfo'); if (!el) return;
    const r = rocketOf(this.rocket), D = this.design, S = D && D.STAGES;
    const pay = S ? S.slice(1).reduce((q, x) => q + x.dry + x.prop, 0) : null, prop = pay != null ? parkPropellant(this.rocket, pay) : null;
    const st = S && S[0] && (S[0].rocket || DEFAULT_ROCKET) === this.rocket ? S[0] : null;
    let t = r.note;
    if (st && pay != null) {
      const m0 = st.dry + st.prop + pay, c = st.isp * 9.80665, dv = D.DV && D.DV.TLI, mCut = dv ? m0 * Math.exp(-dv / c) : null;
      t += ` Bu görevde: yük ${fmt(pay, 0)} kg, ${st.name} park yörüngesinde ${fmt(st.prop, 0)} kg yakıtla` + (mCut ? `, TLI ${fmt(dv, 0)} m/s, ~${fmt((m0 - mCut) / (st.T * 1000 / c), 0)} s yakış, kesmede ivme ${fmt(st.T * 1000 / mCut / 9.80665, 1)} g` : '') + '.';
    } else if (prop != null) t += ` Park yörüngesindeki yakıt yükle değişir (bu yükle ≈ ${fmt(prop, 0)} kg).`;
    if (r.ref) t += ` Başarım kaynağı: ${r.ref.src}.`;
    el.textContent = (msg ? msg + ' ' : '') + t;
    el.classList.toggle('warn', !!msg);
  }
  syncProfileSel() { $('#cfgProfile').value = this.profileKeyOf(this.getConfig()); }
  syncCfgVis() { $('#rowHalo').style.display = $('#cfgMt').value === 'HALO' ? '' : 'none'; $('#cfgRa').disabled = !(parseFloat($('#cfgRn').value) > 0); this.moonSiteInfo(); }
  // profil karşılaştırma tablosu: rows = [{key, name, D (tasarım) | null, err, busy}]
  setCompare(rows, status = '') {
    const tb = $('#cmptable tbody'); tb.replaceChildren();
    const curKey = this.design ? this.profileKeyOf(this.design.cfg || PROFILES.APOLLO.cfg) : null;
    for (const r of rows) {
      const tr = document.createElement('tr'); if (r.key === curKey) tr.className = 'cur';
      const td = (html, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.append(...html); return c; };
      const txt = (t, small) => { const e = document.createElement(small ? 'small' : 'span'); e.textContent = t; return e; };
      const D = r.D, dv = D ? D.DV : null;
      const moon = dv ? Object.entries(dv).filter(([k]) => k !== 'TLI' && k !== 'RAISE').reduce((a, [, v]) => a + v, 0) : null;
      const tot = dv ? moon + dv.TLI + (dv.RAISE || 0) : null;
      const days = D ? (temasT(D) - D.LAUNCH.t_launch) / 86400 : null;
      // seçim düğmesi: satır fareyle de tıklanır (düğmenin tıklaması satıra çıkar)
      const sec = document.createElement('button'); sec.type = 'button'; sec.className = 'cmp-sec'; sec.textContent = r.name; if (r.key === curKey) sec.setAttribute('aria-current', 'true');
      tr.append(td([sec, txt(D ? `fırlatma ${utcShort(D.LAUNCH.t_launch).slice(0, 10)}, iniş aracı yakıtı ${fmt(D.STAGES[1].prop, 0)} kg` : (r.err || (r.busy ? 'hesaplanıyor…' : '—')), true)]),
        td([txt(moon != null ? fmt(moon, 0) : '')], 'num'), td([txt(tot != null ? fmt(tot, 0) : '')], 'num'), td([txt(days != null ? fmt(days, 1) + ' g' : '')], 'num'));
      tr.addEventListener('click', () => this.onProfile && this.onProfile(r.key));
      tb.appendChild(tr);
    }
    $('#cmpStatus').textContent = status;
  }
  // ------------------------------------------------------------------ görev tasarımı bilgisi
  designMsg(txt) { const el = $('#designInfo'); el.replaceChildren(); const p = document.createElement('div'); p.textContent = txt; el.appendChild(p); }
  beginDesign(dateStr) {
    $('#designLog').replaceChildren();
    this.designMsg(`${dateStr} için görev tasarlanıyor…`);
    this.nominal = null;
  }
  designLog(msg) {
    const li = document.createElement('li'); li.textContent = msg; $('#designLog').appendChild(li);
  }
  setDesign(D, startMs) {
    this.design = D;
    if (D.cfg) this.setConfig({ ...D.cfg, site: D.cfg.site || null });          // tasarımın rampası (varsayılan: null)
    this.setRocket((D.STAGES && D.STAGES[0] && D.STAGES[0].rocket) || DEFAULT_ROCKET);   // tasarımı yapan roket (hazır tasarımlar: genel kademe)
    const day = new Date(startMs).toISOString().slice(0, 10), tl = D.LAUNCH.t_launch, tTouch = temasT(D);
    const wait = (tl - E.tFromUtcMs(startMs)) / 86400;
    const el = $('#designInfo'); el.replaceChildren();
    const line = (parts) => {
      const div = document.createElement('div');
      for (const [txt, bold] of parts) { const s = document.createElement(bold ? 'b' : 'span'); s.textContent = txt; div.appendChild(s); }
      el.appendChild(div);
    };
    line([[`${day} sonrası ilk uygun pencere` + (wait > 1 ? ` (${fmt(wait, 0)} gün sonra)` : '')]]);
    line([['Fırlatma: '], [utcShort(tl), true]]);
    line([[`${(D.LAUNCH.site || 'KSC LC-39B').replace(/\s*\(.*$/, '')} · azimut ${fmt(D.LAUNCH.az, 1)}° · park eğimi ${fmt(D.inc, 1)}°`]]);
    if (D.RAISE) {
      const R = D.RAISE;
      line([[`Yörünge yükseltme: ${R.n} yakış (${R.burns.map((b) => `${fmt(b.dur, 0)} s`).join(' + ')}), apoje ${R.burns.map((b) => fmt(b.apo, 0)).join(' → ')} km; park yörüngesi ${fmt(R.leo.alt, 0)} km`]]);
      line([[`TLI: ${utcShort(D.TLI.t_ign)} (girişten ${fmt((D.TLI.t_ign - D.INS.t) / 3600, 1)} sa sonra, ${fmt(D.TLI.x[1], 0)} s yakış)`]]);
    }
    if (D.profile === 'HALO') {
      const H = D.HALO;
      line([[`Halo girişi (NRI): ~${utcShort(D.ARRIVAL.t_P)}`]]);
      line([[`${H.name}: periyot ${fmt(H.T / 86400, 2)} g, periselen ${fmt(H.stats.rpKm, 0)} km, aposelen ${fmt(H.stats.raKm, 0)} km, kararlılık ν ${fmt(H.stability, 2)}`]]);
      line([[`Halo'dan ayrılış (${D.DEP.from === 'apo' ? 'aposelenden' : 'periselenden'}): ~${utcShort(D.DEP.t)} · LLO girişi ~${utcShort(D.LLO.tP)}`]]);
    } else line([['Ay yörüngesine varış: ~' + utcShort(D.ARRIVAL.t_P)]]);
    line([['İniş: ~'], [utcShort(tTouch), true]]);
    line([[`İniş yerinde Güneş ${fmt(D.sunElAtLanding ?? sunElevationAtSite(tTouch), 1)}° (Apollo 11'de 10,8°)`]]);
    if (day >= '1969-07-01' && day <= '1969-07-31') line([['Gerçek Apollo 11: fırlatma 16 Temmuz 1969 13:32 UTC, iniş 20 Temmuz 1969 20:17 UTC']]);
    // tasarım Δv bütçesi (itkisel tahmin) ve araç
    if (D.DV) {
      const tbl = document.createElement('table'); tbl.className = 'dvmini';
      const row = (a, b, cls) => { const tr = document.createElement('tr'); if (cls) tr.className = cls; const x = document.createElement('td'); x.textContent = a; const y = document.createElement('td'); y.className = 'num'; y.textContent = b; tr.append(x, y); tbl.appendChild(tr); };
      let tot = 0;
      for (const [k, v] of Object.entries(D.DV)) { tot += v; row(DV_NAMES[k] || k, fmt(v, 0) + ' m/s'); }
      row('Toplam (tasarım)', fmt(tot, 0) + ' m/s', 'tot');
      el.appendChild(tbl);
    }
    if (D.STAGES) line([[`Araç: ${fmt(D.STAGES.reduce((s, q) => s + q.dry + q.prop, 0), 0)} kg · ${D.STAGES.map((q) => `${q.name} yakıtı ${fmt(q.prop, 0)} kg`).join(' · ')}${D.SEP2 ? ` · yörünge kademesi ${fmt(D.SEP2.hSep, 0)} km irtifada ayrılır` : ''}`]]);
  }
  setNominal(dv) { this.nominal = dv; this.renderDv(); }
  isSkyTab(t) { const pg = document.getElementById('tab-' + t); return !!(pg && pg.closest('#skyPanel')); }
  isMissionTab(t) { const pg = document.getElementById('tab-' + t); return !!(pg && pg.closest('#lab-ay')); }
  // Sekme yalnız kendi grubunda değişir. Grup: sekme sayfasının ebeveyni (sekme çubuğu ve sayfalar kardeştir): Canlı Gökyüzü'nde <aside id="skyPanel">,
  // Ay görevinde <div id="lab-ay"> (dört adım) ve iç içe <div id="tab-ucus"> (Uçuş adımının aletleri). İç sayfa açılınca onu taşıyan adım da açılır.
  // this.tab / this.skyTab GÖRÜNEN yaprak sayfadır (kare başına güncellenen sekmeler buna bakar: kontrol, yorunge, efemeris, grafik).
  _activate(pg) {
    const g = pg.parentElement, t = pg.id.slice(4);
    g.querySelectorAll(':scope > .tabs .tab').forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    g.querySelectorAll(':scope > .tabpage').forEach((p) => (p.hidden = p !== pg));
  }
  _leaf(g) {
    for (;;) {
      const on = [...g.children].find((c) => c.classList.contains('tabpage') && !c.hidden); if (!on) return null;
      if (![...on.children].some((c) => c.classList.contains('tabpage'))) return on.id.slice(4);
      g = on;
    }
  }
  setTab(tab) {
    const pg = document.getElementById('tab-' + tab); if (!pg || !pg.classList.contains('tabpage')) return;
    for (let p = pg; p; p = p.parentElement.closest('.tabpage')) this._activate(p);
    const sky = pg.closest('#skyPanel'), root = sky || pg.closest('#lab-ay') || pg.parentElement, t = this._leaf(root) || tab;
    if (sky) this.skyTab = t; else this.tab = t;
    if (this.onTab) this.onTab(t, tab);
    if (t === 'grafik') this.charts.forEach((c) => { c._sig = null; c.draw(); });
    if (t === 'kontrol' && this.lastS) this.cp.update(this.lastS, this.cpCtx(this.lastS.t));
  }
  pickTick(t, now) { if (this.pick && now - (this.lastPick || 0) > 500) { this.lastPick = now; this.renderPick(t); } }
  reset(plan, t0, tLaunch) {
    this.plan = plan; this.t0 = t0; this.tLaunch = tLaunch; this.events = []; this.evVer = (this.evVer || 0) + 1; this.planUi = null;
    this.series = { t: [], alt: [], spd: [], gecis: [] }; this.lastSample = -Infinity;
    this.dispEvents = []; this.fc = null; this.fcSig = '';
    $('#log').replaceChildren(); this.renderPlan(t0); this.renderDv(); this.cp.reset();
  }
  // gösterim olayları (worker: groundnet taraması): gerçekleşenler günlüğe; öngörü (N-cisim yolu boyunca beklenenler) çizelgenin altına ve HUD'a
  addDispEvents(evs) {
    for (const e of evs) {
      this.dispEvents.push(e);
      const li = document.createElement('li'); li.className = 'disp ' + (e.key === 'LOS' || e.key === 'ECL_IN' ? 'dk' : '');
      const tm = document.createElement('span'); tm.className = 'ev-t'; tm.textContent = 'T+' + fmtDur(e.t - this.tLaunch);
      const tx = document.createElement('span'); tx.className = 'ev-m'; tx.textContent = dispText(e);
      li.append(tm, tx); $('#log').prepend(li);
    }
  }
  onState(d) {
    if (d.disp && d.disp.length) this.addDispEvents(d.disp);
    if (d.fc !== undefined) { this.fc = d.fc; this.fcSig = ''; }
  }
  // yaklaşan iletişim ve gölge olayları (öngörü): en çok 8, ekran saatine göre kalan süreyle
  renderComm(t) {
    const ul = $('#commPlan'); if (!ul) return;
    const F = this.fc, ev = F ? F.ev.filter((e) => e.t > t) : [], sig = (F ? F.ver : 'x') + ':' + ev.length;
    if (sig !== this.fcSig) {
      this.fcSig = sig; ul.replaceChildren(); this.commItems = [];
      for (const e of ev.slice(0, 8)) {
        const li = document.createElement('li'), dot = document.createElement('span'), name = document.createElement('span'), when = document.createElement('span');
        dot.className = 'pl-dot'; name.className = 'pl-n'; name.textContent = dispText(e).replace(/ \(LOS süresi .*\)$| \(gölgede .*\)$/, '') + (e.dur != null ? ` · ${fmtDur(e.dur)}` : '');
        when.className = 'pl-t'; li.className = 'later comm ' + (e.key === 'LOS' || e.key === 'ECL_IN' ? 'dk' : ''); li.append(dot, name, when); ul.appendChild(li);
        this.commItems.push({ e, when });
      }
      const note = $('#commNote');
      if (note) note.textContent = F ? `Öngörü: şimdiki durumdan itkisiz N-cisim yayınımı (Dünya, Ay, Güneş)${F.burn ? `, ${F.burn} ateşlemesine dek` : ''}; küçük rota düzeltmeleri dahil değil.` : 'Öngörü yok: motor çalışıyor ya da görev bitti.';
    }
    for (const it of this.commItems || []) setText(it.when, '≈' + E.utcString(it.e.t).slice(11, 16) + ' · kalan ' + fmtDur(Math.max(0, it.e.t - t)));
  }
  addEvents(evs) {
    if (evs.length) this.evVer = (this.evVer || 0) + 1;
    for (const e of evs) {
      this.events.push(e);
      const li = document.createElement('li');
      const tm = document.createElement('span'); tm.className = 'ev-t'; tm.textContent = 'T+' + fmtDur(e.t - this.tLaunch);
      const tx = document.createElement('span'); tx.className = 'ev-m'; tx.textContent = e.msg;
      li.append(tm, tx);
      if (e.key === 'PERTURB') li.classList.add('warn');
      if (e.key === 'INDI' && /ÇARPMA/.test(e.msg)) li.classList.add('bad');
      $('#log').prepend(li);
    }
    if (evs.length) this.renderDv();
  }

  // plan listesi: öğeler plan değişince bir kez kurulur; her güncellemede yalnız sınıf ve geri sayım/saat metni değişenlere yazılır (liste 10 Hz'te yeniden kurulmaz)
  buildPlan(ul) {
    ul.replaceChildren(); const items = [];
    for (const p of this.plan) {
      const li = document.createElement('li'), dot = document.createElement('span'), name = document.createElement('span'), when = document.createElement('span');
      dot.className = 'pl-dot'; name.className = 'pl-n'; name.textContent = p.name; when.className = 'pl-t';
      li.append(dot, name, when); ul.appendChild(li);
      li.title = 'Bu olaya atla'; li.tabIndex = 0;
      const jump = () => this.onSeek && this.onSeek(this.planAt(p).t - (p.key === 'INS' ? 0 : p.key === 'INDI' ? 90 : p.key === 'PDI' ? 40 : 120));
      li.addEventListener('click', jump); li.addEventListener('keydown', (e) => { if (e.key === 'Enter') jump(); });
      items.push({ p, li, when, cls: '', evFor: null, evTxt: '', laterTxt: '' });
    }
    this.planUi = { plan: this.plan, items, evVer: -1, done: new Map() };
  }
  // olayın bilinen en iyi anı (moonsite.js planTime): gerçekleşen → gerçek an, sıradaki → fiziğin öngörüsü, sonrakiler → kestirim ('≈')
  planAt(p) {
    const olay = (q) => this.events.find((e) => e.key === q.key) || this.events.find((e) => e.key === q.key + '_SKIP');
    return planTime(p, olay(p), this.plan.find((q) => !olay(q)) === p, this.tNext, this.planNow);
  }
  renderPlan(t) {
    this.planNow = t;
    if (!this.planUi || this.planUi.plan !== this.plan) this.buildPlan($('#plan'));
    const U = this.planUi;
    if (U.evVer !== this.evVer) { U.evVer = this.evVer; U.done = new Map(this.events.map((e) => [e.key, e])); }          // olaylar değişince tamamlanan anahtarlar
    let nextMarked = false;
    for (const it of U.items) {
      const p = it.p, ev = U.done.get(p.key) || U.done.get(p.key + '_SKIP');
      let cls, when;
      if (ev) { cls = 'done'; if (it.evFor !== ev) { it.evFor = ev; it.evTxt = olayAni(E.utcString(ev.t), 19); } when = it.evTxt; }
      else if (!nextMarked) { cls = 'next'; nextMarked = true; const q = planTime(p, null, true, this.tNext, t); when = (q.est ? '≈' : '') + countdown(p.key, q.t - t); }
      else { cls = 'later'; if (!it.laterTxt) it.laterTxt = '≈' + olayAni(E.utcString(p.t)); when = it.laterTxt; }
      if (it.cls !== cls) { it.cls = cls; it.li.className = cls; it.li.title = cls === 'later' ? 'Bu olaya atla (an kestirimdir)' : 'Bu olaya atla'; }
      setText(it.when, when);
    }
    this.renderComm(t);
  }

  renderDv() {
    const act = dvFromEvents(this.events), N = this.nominal, keys = dvKeys(this.design || undefined);
    const tb = $('#dvtable tbody'); tb.replaceChildren();
    let sumNom = 0;
    for (const k of keys) {
      const v = act[k], nom = N ? N[k] : null;
      const tr = document.createElement('tr');
      const c = (txt, cls) => { const td = document.createElement('td'); td.textContent = txt; if (cls) td.className = cls; return td; };
      if (nom != null) sumNom += nom;
      const d = v != null && nom != null ? v - nom : null;
      const dTxt = d == null ? '' : Math.abs(d) < 0.05 ? fmt(0, 1) : (d > 0 ? '+' : '−') + fmt(Math.abs(d), 1);
      tr.append(c(DV_NAMES[k] || k), c(nom != null ? fmt(nom, 1) : N ? '—' : '…', 'num'), c(v != null ? fmt(v, 1) : '—', 'num'), c(dTxt, 'num ' + (d != null && Math.abs(d) > 1 ? 'dev' : '')));
      tb.appendChild(tr);
    }
    $('#dvNom').textContent = N ? fmt(sumNom, 1) : 'hesaplanıyor…';
  }

  // irtifa ve hız grafikleri. İniş görünümü: ~100 saatlik eksende ~10 dakikalık motorlu iniş bir pikseldir; düğme (PDI'dan sonra görünür) ekseni inişe daraltır
  drawCharts() {
    const S = this.series, var_ = S.inis != null, b = $('#chartInis'); b.hidden = !var_;
    if (!var_ && b.getAttribute('aria-pressed') === 'true') b.setAttribute('aria-pressed', 'false');                  // yeni görev: tam görünüme dön
    const k = b.getAttribute('aria-pressed') === 'true' ? Math.max(0, S.t.findIndex((x) => x >= S.inis)) : 0, kes = (a) => (k ? a.slice(k) : a);
    this.charts.forEach((c, i) => { c.set(kes(S.t), kes(i === 0 ? S.alt : S.spd), S.gecis); c.draw(); });
  }
  // grafik örnekleri worker'ın yol noktalarından (olaya atlamada geçmiş de gelir)
  addSamples(points, reset) {
    if (reset) { this.series = { t: [], alt: [], spd: [], gecis: [] }; this.cp.reset(); }
    for (const q of points) {
      const rm = E.moonPos(q.t), rsv = E.sub(q.r, rm), rs = E.norm(rsv), nearM = rs < E.MOON_ZONE;
      let alt, vv, powered = false;
      // Ay: ortalama yarıçapa göre (Ay yörüngesi panel ve günlükle aynı); motorlu inişte (q.ph: PDI → temas) iniş yeri yüzeyine göre ve yüzeye göre hız
      if (nearM) {
        const vs = E.sub(q.v, E.moonVel(q.t)); powered = LANDING_PHASES.has(q.ph);
        alt = powered ? rs - VIEW.site.r : rs - E.R_M;
        if (powered) this.cp.izEkle(q.t, E.dot(vs, rsv) / rs * 1000, alt * 1000);
        vv = powered ? E.norm(E.sub(vs, E.cross(E.omegaMoon(q.t), rsv))) : E.norm(vs);
      } else { alt = ellipsoidAlt(q.r, E.earthIcrfToItrf(q.t)[2]); vv = E.norm(q.v); }
      if (powered && this.series.inis == null) this.series.inis = (q.t - this.tLaunch) / 3600;       // motorlu inişin başı (iniş görünümü)
      if (this.series.ay !== undefined && this.series.ay !== nearM) this.series.gecis.push({ x: (q.t - this.tLaunch) / 3600, ad: nearM ? tr("Ay'a göre") : tr("Dünya'ya göre") });      // irtifa ve hızın merkezi değişti
      this.series.ay = nearM;
      this.series.t.push((q.t - this.tLaunch) / 3600); this.series.alt.push(Math.max(alt, 0.001)); this.series.spd.push(vv);
    }
    if (this.series.t.length > 8000) { const n = this.series.t.length; for (const k of ['t', 'alt', 'spd']) this.series[k] = this.series[k].filter((_, i) => i % 2 === 0 || i === n - 1); }       // eskiler atılmaz (kalkış kaybolurdu): iki örnekten biri kalır
  }

  // evre adı (HUD ve kontrol paneli ortak): park yörüngesinde irtifa da yazar
  phaseLabel(p) { return p === 'PARK' && this.design && this.design.EARTH ? `Park yörüngesi (${fmt(this.design.RAISE ? this.design.RAISE.leo.alt : this.design.EARTH.h, 0)} km)` : phaseName(p); }
  // sıradaki planlı olay ve ona kalan süre (görev çizelgesiyle aynı mantık)
  nextEvent(t) {
    const done = new Set(this.events.map((e) => e.key)), p = this.plan.find((q) => !done.has(q.key) && !done.has(q.key + '_SKIP'));
    if (!p) return null;
    const dt = planTime(p, null, true, this.tNext, t).t - t;
    return { name: p.name, key: p.key, dt, label: countdown(p.key, dt) };
  }
  // kontrol paneli bağlamı: araç kademeleri, tasarım, olaylar, nominal Δv, iniş yeri
  cpCtx(t) {
    const D = this.design;
    return { stages: (D && D.STAGES) || STAGES, design: D, events: this.events, nominal: this.nominal, siteIcrf: VIEW.site.icrf, rSite: VIEW.site.r, tLaunch: this.tLaunch, phaseName: (p) => this.phaseLabel(p), next: this.nextEvent(t) };
  }

  // HUD bağlantı satırı (DSN Now gibi): etkin ağ ve istasyon, istasyondan yükseklik, gidiş-dönüş ışık süresi; LOS ve nedeni; gölge; öngörüdeki sıradaki LOS/AOS/gölge olayı
  hudLink(s, H) {
    if (!H.linkSt) return;
    let L, sh;
    try { const en = envAt(s.t); L = linkState(s.t, s.r, en); sh = shadowAt(s.r, en); } catch (err) { return; }
    const A = L.active, D = 180 / Math.PI;
    const st = A ? `${A.net === 'DSN' ? 'DSN' : 'NSN'} ${stName(A.id)}${A.el != null ? ` · ${fmt(A.el * D, 1)}°` : ''} · gidiş-dönüş ${fmt(L.rtlt, 2)} s`
      : `LOS — ${L.cause === 'moon' ? 'Ay engelliyor' : 'ufkun üstünde istasyon yok'}`;
    setText(H.linkSt, translateText(st) + (sh.by ? ' ' + tr(sh.by === 'Ay' ? "· Ay'ın gölgesinde" : "· Dünya'nın gölgesinde") : ''));          // iki parça ayrı çevrilir: birleşik satır kalıba uymaz, yarısı Türkçe kalırdı
    if (H.link) H.link.classList.toggle('los', !A);
    const F = this.fc, nx = F ? F.ev.find((e) => e.t > s.t && e.key !== 'HANDOVER' && e.key !== 'NET') : null;
    setText(H.linkNext, nx ? `Sıradaki: ${DISP_SHORT[nx.key]}${nx.key === 'AOS' ? ' ' + stName(nx.to) : ''} · kalan ${fmtDur(nx.t - s.t)} (öngörü)` : '');
  }

  hud(s, now) {
    if (now - this.lastHud < 100) return; this.lastHud = now;
    const H = this.hudRefs || (this.hudRefs = Object.fromEntries(['utc', 'met', 'phase', 'altRef', 'spdRef', 'alt', 'spd', 'vv', 'mass', 'dvu', 'propName', 'propVal', 'propBar', 'thrBar', 'thrVal', 'warpVal', 'status', 'linkSt', 'linkNext', 'link'].map((k) => [k, $('#' + k)])));
    const t = s.t, met = t - this.tLaunch, rm = E.moonPos(t), rsv = E.sub(s.r, rm), rs = E.norm(rsv);
    const nearM = rs < E.MOON_ZONE;
    setText(H.utc, E.utcString(t).replace(/ UTC$/, ''));                                    // başlık zaten "UTC"
    setText(H.met, met < 0 ? 'T−' + fmtDur(-met) : 'T+' + fmtDur(met));
    setText(H.phase, this.phaseLabel(s.phase));
    // irtifa: Dünya'da WGS-84 elipsoidine göre (gerçek kutupla: ICRF z alınsaydı ~40 m sapardı), Ay'da ortalama yarıçapa (1737,4 km) göre — kontrol paneli, grafik ve
    // günlükle aynı tanım; yalnız motorlu inişte (PDI → temas) iniş yeri yüzeyine göre. altKm: kalkış canlandırmasının (aynı tanımla) irtifası
    const powered = nearM && !!s.local && LANDING_PHASES.has(s.phase);
    let alt = s.altKm != null ? s.altKm : nearM ? (powered ? s.local.p[2] : rs - E.R_M) : ellipsoidAlt(s.r, E.earthIcrfToItrf(t)[2]);
    if (Math.abs(alt) < 5e-5) alt = 0;                          // yüzeyde "−0,0 m" görünmesin
    const surf = powered && s.local.p[2] < 50;
    const vRelVec = nearM ? E.sub(s.v, E.moonVel(t)) : s.v;
    // kalkış canlandırması (s.asc): birincil yere göre hız (Dünya ile dönen çerçeve; alttaki bantla aynı) — rampada 0; eylemsiz hız ayrıca yazılır (ascentplay.js)
    const A = s.asc, vRel = A ? A.spd : surf ? E.norm(s.local.v) : E.norm(vRelVec);
    setText(H.altRef, nearM ? (powered ? 'iniş yerine göre' : 'Ay ort. yarıçapı') : 'WGS-84');
    setText(H.spdRef, A ? 'yere göre' : surf ? 'yüzeye göre' : nearM ? "Ay'a göre, eylemsiz" : "Dünya'ya göre, eylemsiz");
    setText(H.alt, alt > 100 ? fmt(alt, 0) + ' km' : alt > 2 ? fmt(alt, 2) + ' km' : fmt(alt * 1000, 1) + ' m');
    setText(H.spd, vRel > 0.1 ? fmt(vRel, 3) + ' km/s' : fmt(vRel * 1000, 2) + ' m/s');
    if (s.local && s.local.p[2] < 20) {
      const up = E.unit(rsv), vs = E.sub(s.v, E.moonVel(t)), vr = E.sub(vs, E.cross(E.omegaMoon(t), rsv));
      const vz = E.dot(vr, up), vh = E.norm(E.sub(vr, E.scale(up, vz))), rng = Math.hypot(s.local.p[0], s.local.p[1]);
      setText(H.vv, `dikey ${fmt(vz * 1000, 1)} m/s · yatay ${fmt(vh * 1000, 1)} m/s · iniş yerine ${rng > 5 ? fmt(rng, 1) + ' km' : fmt(rng * 1000, 0) + ' m'}`);
    } else if (A && A.vIn != null) {                                                     // kalkış: eylemsiz hız da (girişte gösterge buna geçer), Mach, menzil, eksenel ivme
      setText(H.vv, `eylemsiz ${fmt(A.vIn, 3)} km/s · Mach ${A.mach != null ? fmt(A.mach, 2) : '—'} · menzil ${fmt(A.down, 0)} km · eksenel ${A.gAx != null ? fmt(A.gAx, 2) : '—'} g`);
    } else if (!nearM && alt < 2000) {                                                   // alçak yörünge: yere göre hız da (kalkış bandının hızıyla aynı tanım: v − ω×r, gerçek kutup)
      const w = E.scale(E.earthIcrfToItrf(t)[2], OMEGA_E), vg = E.norm(E.sub(s.v, E.cross(w, s.r)));
      setText(H.vv, `yere göre ${fmt(vg, 3)} km/s · Ay'a uzaklık ${fmt(rs, 0)} km`);
    } else setText(H.vv, `Ay'a uzaklık ${fmt(rs, 0)} km · Dünya'ya ${fmt(E.norm(s.r), 0)} km`);
    this.hudLink(s, H);
    if (A) {                                                                             // kalkış: roketin yaklaşık kütlesi, yanan kademenin kalan yakıtı, itkisi
      setText(H.mass, A.m != null ? '≈ ' + fmt(A.m, 0) + ' kg' : '—'); setText(H.dvu, '—');
      setText(H.propName, A.stage); setText(H.propVal, A.left != null ? '%' + fmt(100 * A.left, 0) : '—');                          // "<kademe> yakıtı" (index.html)
      setWidth(H.propBar, (A.left != null ? 100 * A.left : 0).toFixed(1) + '%');
      setWidth(H.thrBar, (100 * A.thr).toFixed(1) + '%'); setText(H.thrVal, '%' + fmt(100 * A.thr, 0));
    } else {
      setText(H.mass, fmt(s.m, 0) + ' kg');
      setText(H.dvu, fmt(s.dv * 1000, 1) + ' m/s');
      const ST = (this.design && this.design.STAGES) || [{ name: 'TLI kademesi', prop: 6200 }, { name: 'İniş aracı', prop: 2300 }];
      const stg = { name: (ST[s.k] || ST[ST.length - 1]).name || (s.k === 0 ? 'TLI kademesi' : 'İniş aracı'), cap: (ST[s.k] || ST[ST.length - 1]).prop };
      setText(H.propName, stg.name); setText(H.propVal, fmt(s.prop, 0) + ' kg');
      setWidth(H.propBar, Math.max(0, Math.min(100, (100 * s.prop) / stg.cap)).toFixed(1) + '%');
      setWidth(H.thrBar, (100 * (s.thr || 0)).toFixed(1) + '%'); setText(H.thrVal, '%' + fmt(100 * (s.thr || 0), 0));
    }
    setText(H.warpVal, '×' + (s.warp >= 100 ? fmt(s.warp, 0) : fmt(s.warp, s.warp < 10 ? 1 : 0)));
    setText(H.status, s.status || (s.done ? (s.result && s.result.ok ? 'Görev tamamlandı: iniş başarılı' : 'Görev sona erdi') : ''));
    // sonraki olay
    this.tNext = s.tNext; this.renderPlan(t);
    // yörünge sekmesi
    this.lastS = s;
    if (this.tab === 'kontrol') this.cp.update(s, this.cpCtx(t));
    if (this.tab === 'yorunge') { this.orbitTab(s); this.forceTab(s); }
    if (this.tab === 'efemeris' && now - this.lastEph > 250) { this.lastEph = now; this.ephTab(t); }
    if (this.pick && now - (this.lastPick || 0) > 500) { this.lastPick = now; this.renderPick(t); }
    if (this.tab === 'grafik') this.drawCharts();
  }





}

mixin(UI, PickCard, SatPanel, FlightTools);
