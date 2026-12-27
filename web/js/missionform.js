// Görev yapılandırması (ui.js'ten ayrıldı; UI'ya karıştırılır): tarih, profil, yörüngeler, Ay iniş yeri, roket kartları ve profil karşılaştırma tablosu.
// Yalnız form durumu: görevi app.js yeniden tasarlar (onDesign, onRocket, onProfile, onCompare).
import { LUNAR_SITES, DEFAULT_SITE, siteOf } from './moonsite.js';
import { PROFILES, normalizeConfig, validLander } from './design.js';
import { ROCKETS, ROCKET_IDS, DEFAULT_ROCKET, rocketOf, tliCapacity, parkPropellant, isRocket, CUSTOM_ID, customSpec, setCustomRocket } from './rockets.js';
import { ROCKET_INFO } from './rocketinfo.js';
import { fmt } from './format.js';
import { ns, ew } from './i18n.js';
import { homeSite, LEGACY_SITE } from './pads.js';
import { $, mk, utcShort } from './uiutil.js';
import { temasT } from './brifingtext.js';

const DATE_MIN = '1850-01-01', DATE_MAX = '2149-12-01';        // de440s kapsamı (1849-12 … 2150-01) içinde, görev süresi payıyla
const G0 = 9.80665;
const CFG_IDS = ['cfgEh', 'cfgEi', 'cfgEr', 'cfgRn', 'cfgRa', 'cfgMt', 'cfgHp', 'cfgHr', 'cfgLh', 'cfgLr'];
const sameCfg = (a, b) => JSON.stringify(normalizeConfig(a)) === JSON.stringify(normalizeConfig(b));

// kartın alt satırı: durum, rampa; TLI kademesi; türetilmiş TLI kapasitesi (rockets.js)
function rocketLine(id, r) {
  const st = r.stage, cap = tliCapacity(id), eski = LEGACY_SITE.short;
  const rampa = homeSite(id) || !r.ref ? r.pad : eski + (r.pad === eski ? '' : ` (gerçekte çoğu ${r.pad})`);
  const kademe = st.name === 'TLI kademesi' ? '' : ' ' + st.name, motor = st.engine ? ' (' + st.engine + ')' : '';
  return `${r.status} · ${rampa}. TLI kademesi${kademe}${motor}: ${fmt(st.T, 1)} kN, Isp ${fmt(st.isp, 1)} s, ${st.prop}` +
    (cap ? ` · TLI kapasitesi ≈ ${fmt(cap / 1000, 1)} t` : ' · yakıt göreve göre boyutlanır');
}
function rocketCard(id) {
  const r = ROCKETS[id], w = mk('div', 'rcard'), b = mk('button', 'optcard');
  b.type = 'button'; b.dataset.rocket = id;
  b.append(mk('b', '', r.name), mk('small', '', rocketLine(id, r))); w.append(b);
  if (ROCKET_INFO[id]) {                                                   // bilgi kartı (3B, tarihçe, görevler, kaynaklar)
    const i = mk('button', 'rinfo'); i.type = 'button'; i.dataset.rocketInfo = id; i.textContent = 'ⓘ';
    i.title = `${r.name}: 3B model, tarihçe, görevler ve kaynaklar`; i.setAttribute('aria-label', i.title); w.append(i);
  }
  return w;
}
// TLI yakışının bu görevdeki süresi ve kesmedeki ivmesi (roket denklemi); st: TLI kademesi, pay: üstündeki yük (kg)
function burnText(D, st, pay) {
  const m0 = st.dry + st.prop + pay, c = st.isp * G0, dv = D.DV && D.DV.TLI, mCut = dv ? m0 * Math.exp(-dv / c) : null;
  return ` Bu görevde: yük ${fmt(pay, 0)} kg, ${st.name} park yörüngesinde ${fmt(st.prop, 0)} kg yakıtla` +
    (mCut ? `, TLI ${fmt(dv, 0)} m/s, ~${fmt((m0 - mCut) / (st.T * 1000 / c), 0)} s yakış, kesmede ivme ${fmt(st.T * 1000 / mCut / G0, 1)} g` : '') + '.';
}
// roketin tasarımdaki yükle açıklaması; tasarım yoksa ya da başka roketinse yalnız genel bilgi
function missionLoadText(id, D) {
  const S = D && D.STAGES;
  if (!S) return '';
  const pay = S.slice(1).reduce((q, x) => q + x.dry + x.prop, 0), prop = parkPropellant(id, pay);
  if (S[0] && (S[0].rocket || DEFAULT_ROCKET) === id) return burnText(D, S[0], pay);
  return prop != null ? ` Park yörüngesindeki yakıt yükle değişir (bu yükle ≈ ${fmt(prop, 0)} kg).` : '';
}
// karşılaştırma satırının sayıları: Ay tarafı Δv, toplam Δv (m/s), süre (gün); tasarım yoksa boş
function compareNumbers(D) {
  if (!D) return ['', '', ''];
  const gun = fmt((temasT(D) - D.LAUNCH.t_launch) / 86400, 1) + ' g', dv = D.DV;
  if (!dv) return ['', '', gun];
  const moon = Object.entries(dv).filter(([k]) => k !== 'TLI' && k !== 'RAISE').reduce((a, [, v]) => a + v, 0);
  return [fmt(moon, 0), fmt(moon + dv.TLI + (dv.RAISE || 0), 0), gun];
}
const compareNote = (r) => (r.D ? `fırlatma ${utcShort(r.D.LAUNCH.t_launch).slice(0, 10)}, iniş aracı yakıtı ${fmt(r.D.STAGES[1].prop, 0)} kg` : r.err || (r.busy ? 'hesaplanıyor…' : '—'));

export class MissionForm {
  bindForm() {
    this.bindDates();
    $('#cfgProfile').addEventListener('change', (e) => { if (PROFILES[e.target.value]) this.setConfig(PROFILES[e.target.value].cfg); });
    // Ay iniş yeri (moonsite.js): değişince Tasarla ile görev o yere yeniden tasarlanır
    const ms = $('#cfgMoonSite');
    for (const [id, S] of Object.entries(LUNAR_SITES)) { const o = mk('option'); o.value = id; o.textContent = S.name; ms.appendChild(o); }
    ms.value = DEFAULT_SITE; ms.addEventListener('change', () => { this.moonSiteInfo(); this.syncProfileSel(); });
    this.moonSiteInfo();
    for (const id of CFG_IDS) $('#' + id).addEventListener('change', () => { this.syncProfileSel(); this.syncCfgVis(); });
    this.rocket = DEFAULT_ROCKET; this.site = null; this.lander = null;          // lander: kullanıcının iniş aracı (design.js validLander) ya da null
    this.bindRocketCards();
    this.setRocket(DEFAULT_ROCKET);
    this.setConfig(PROFILES.APOLLO.cfg);
    $('#btnCompare').addEventListener('click', () => this.onCompare && this.onCompare());
  }
  // görev tarihi: seçilen günden itibaren ilk uygun pencere için tarayıcıda yeniden tasarım
  bindDates() {
    const go = (d) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(d || '') || d < DATE_MIN || d > DATE_MAX) {
        this.designMsg(`Tarih ${DATE_MIN.slice(0, 4)}–${DATE_MAX.slice(0, 4)} arasında olmalı (JPL DE440 kapsamı).`);
      } else if (this.onDesign) this.onDesign(d);
    };
    $('#btnDesign').addEventListener('click', () => go($('#dateInput').value));
    $('#dateInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e.target.value); e.stopPropagation(); });
    document.querySelectorAll('.presets [data-date]').forEach((b) => b.addEventListener('click', () =>
      go(b.dataset.date === 'today' ? new Date().toISOString().slice(0, 10) : b.dataset.date)));
    document.querySelectorAll('.cfg input').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go($('#dateInput').value); }));
  }
  // fırlatma aracı (roket): kartlar rockets.js'ten
  bindRocketCards() {
    const rc = $('#rocketCards'); if (!rc) return;
    for (const id of ROCKET_IDS) rc.append(rocketCard(id));
    rc.addEventListener('click', (e) => {
      const inf = e.target.closest('[data-rocket-info]');
      if (inf) { if (this.onRocketInfo) this.onRocketInfo(inf.dataset.rocketInfo); return; }
      const b = e.target.closest('[data-rocket]'); if (b && this.onRocket) this.onRocket(b.dataset.rocket);
    });
  }

  getConfig() {
    const n = (id) => parseFloat($('#' + id).value);
    return normalizeConfig({ rocket: this.rocket, ozel: this.rocket === CUSTOM_ID ? customSpec() : undefined, lander: this.lander || undefined,
      site: this.site || undefined, moonSite: $('#cfgMoonSite').value,
      earth: { h: n('cfgEh'), inc: n('cfgEi'), revs: n('cfgEr'), raise: { n: n('cfgRn') || 0, ha: n('cfgRa') } },
      moon: { type: $('#cfgMt').value, llo: { h: n('cfgLh'), revs: n('cfgLr') }, halo: { preset: $('#cfgHp').value, revs: n('cfgHr') } } });
  }
  setConfig(c) {
    const { earth, moon, moonSite } = normalizeConfig(c);
    const degerler = { cfgEh: earth.h, cfgEi: earth.inc, cfgEr: earth.revs, cfgRn: earth.raise.n, cfgRa: earth.raise.ha, cfgMt: moon.type,
      cfgHp: moon.halo.preset, cfgHr: moon.halo.revs, cfgLh: moon.llo.h, cfgLr: moon.llo.revs };
    for (const [id, v] of Object.entries(degerler)) $('#' + id).value = v;
    // profiller roketi, aracı, iniş yerini ve rampayı taşımaz: yapılandırmada yoksa seçili olan kalır
    if (c && c.ozel) setCustomRocket(c.ozel);                               // kullanıcının roketi (tanımı yapılandırmada)
    if (c && 'lander' in c) this.lander = validLander(c.lander);            // kullanıcının iniş aracı (yoksa varsayılan araç)
    if (c && 'rocket' in c) this.setRocket(c.rocket);
    if (c && 'moonSite' in c) { $('#cfgMoonSite').value = moonSite || DEFAULT_SITE; this.moonSiteInfo(); }
    if (c && 'site' in c) { this.site = c.site || null; if (this.onSiteSync) this.onSiteSync(this.site); }
    this.syncProfileSel(); this.syncCfgVis();
  }
  // profil eşleşmesi roketten bağımsız; rampa profilin eğimini kendi sınırına çekiyorsa (ör. Baykonur ≥ 46°) yine aynı profil sayılır
  profileKeyOf(cfg) {
    const c = { ...cfg, rocket: undefined };
    return Object.keys(PROFILES).find((k) => sameCfg({ ...PROFILES[k].cfg, site: cfg.site, moonSite: cfg.moonSite }, c)) || 'CUSTOM';
  }
  syncProfileSel() { $('#cfgProfile').value = this.profileKeyOf(this.getConfig()); }
  syncCfgVis() {
    $('#rowHalo').style.display = $('#cfgMt').value === 'HALO' ? '' : 'none';
    $('#cfgRa').disabled = !(parseFloat($('#cfgRn').value) > 0);
    this.moonSiteInfo();
  }
  // seçili iniş yerinin koordinatı ve yerel yarıçapının kaynağı (Apollo 11: ölçülmüş LOLA yaması; öteki yerler: küresel LOLA dokusundan, ≈ ±0,1 km)
  moonSiteInfo(note = '') {
    const S = siteOf($('#cfgMoonSite').value), el = $('#moonSiteInfo'); if (!el) return;
    const ll = `${fmt(Math.abs(S.latDeg), 4)}° ${ns(S.latDeg)} ${fmt(Math.abs(S.lonDeg), 4)}° ${ew(S.lonDeg)}`;
    el.textContent = (note ? note + '. ' : '') + `${ll} · yerel yarıçap ${fmt(S.r, 2)} km (${S.src}). Değiştirince Tasarla'ya bas.`;
    el.classList.toggle('warn', !!note);
  }
  // roket seçimi (yalnız arayüz durumu; görevi app.js yeniden tasarlar)
  setRocket(id, msg = '') {
    this.rocket = isRocket(id) ? id : DEFAULT_ROCKET;
    document.querySelectorAll('[data-rocket]').forEach((b) => b.classList.toggle('on', b.dataset.rocket === this.rocket));
    this.rocketInfo(msg);
  }
  rocketInfo(msg = '') {
    const el = $('#rocketInfo'); if (!el) return;
    const r = rocketOf(this.rocket);
    el.textContent = (msg ? msg + ' ' : '') + r.note + missionLoadText(this.rocket, this.design) + (r.ref ? ` Başarım kaynağı: ${r.ref.src}.` : '');
    el.classList.toggle('warn', !!msg);
  }

  // profil karşılaştırma tablosu: rows = [{key, name, D (tasarım) | null, err, busy}]
  setCompare(rows, status = '') {
    const curKey = this.design ? this.profileKeyOf(this.design.cfg || PROFILES.APOLLO.cfg) : null;
    $('#cmptable tbody').replaceChildren(...rows.map((r) => this.compareRow(r, r.key === curKey)));
    $('#cmpStatus').textContent = status;
  }
  compareRow(r, cur) {
    const satir = mk('tr', cur ? 'cur' : ''), ilk = mk('td');
    // seçim düğmesi: satır fareyle de tıklanır (düğmenin tıklaması satıra çıkar)
    const sec = mk('button'); sec.type = 'button'; sec.className = 'cmp-sec'; sec.textContent = r.name;
    if (cur) sec.setAttribute('aria-current', 'true');
    ilk.append(sec, mk('small', '', compareNote(r)));
    satir.append(ilk);
    for (const t of compareNumbers(r.D)) { const td = mk('td', 'num'); td.append(mk('span', '', t)); satir.append(td); }
    satir.addEventListener('click', () => this.onProfile && this.onProfile(r.key));
    return satir;
  }
}
