// Gösterge (HUD; ui.js'ten ayrıldı, UI'ya karıştırılır): saat, evre, irtifa, hız, bağlantı, kütle, yakıt, itki; açık sekmelerin canlı değerleri. En çok 10 Hz.
import * as E from './engine.js';
import { STAGES } from './mission.js';
import { VIEW } from './moonsite.js';
import { fmt, fmtDur } from './format.js';
import { t as tr, translateText } from './i18n.js';
import { ellipsoidAlt, OMEGA_E } from './geo.js';
import { linkState, shadowAt, envAt } from './groundnet.js';
import { LANDING_PHASES } from './telemetry.js';
import { $, setText, setWidth } from './uiutil.js';
import { phaseName, stName, DISP_SHORT } from './missionlabels.js';

const REFS = ['utc', 'met', 'phase', 'altRef', 'spdRef', 'alt', 'spd', 'vv', 'mass', 'dvu', 'propName', 'propVal', 'propBar', 'thrBar', 'thrVal', 'warpVal', 'status',
  'linkSt', 'linkNext', 'link'];
const VARSAYILAN_ARAC = [{ name: 'TLI kademesi', prop: 6200 }, { name: 'İniş aracı', prop: 2300 }];          // tasarım gelene dek
const DERECE = 180 / Math.PI;

// İrtifa (km): Dünya'da WGS-84 elipsoidine göre (gerçek kutupla: ICRF z alınsaydı ~40 m sapardı), Ay'da ortalama yarıçapa (1737,4 km) göre — kontrol paneli, grafik ve
// günlükle aynı tanım; yalnız motorlu inişte (PDI → temas) iniş yeri yüzeyine göre. altKm: kalkış canlandırmasının (aynı tanımla) irtifası
function irtifa(s, nearM, powered, rs) {
  if (s.altKm != null) return s.altKm;
  if (!nearM) return ellipsoidAlt(s.r, E.earthIcrfToItrf(s.t)[2]);
  return powered ? s.local.p[2] : rs - E.R_M;
}
// Karede gösterilecek hareket büyüklükleri. surf: yüzeye yakın motorlu iniş (hız yüzeye göre)
function hareket(s) {
  const rsv = E.sub(s.r, E.moonPos(s.t)), rs = E.norm(rsv), nearM = rs < E.MOON_ZONE;
  const powered = nearM && !!s.local && LANDING_PHASES.has(s.phase), surf = powered && s.local.p[2] < 50;
  let alt = irtifa(s, nearM, powered, rs);
  if (Math.abs(alt) < 5e-5) alt = 0;                          // yüzeyde "−0,0 m" görünmesin
  return { rsv, rs, nearM, powered, surf, alt };
}
// kalkış canlandırması (s.asc): birincil yere göre hız (Dünya ile dönen çerçeve; alttaki bantla aynı) — rampada 0; eylemsiz hız ayrıca yazılır (ascentplay.js)
function hiz(s, h) {
  if (s.asc) return s.asc.spd;
  if (h.surf) return E.norm(s.local.v);
  return E.norm(h.nearM ? E.sub(s.v, E.moonVel(s.t)) : s.v);
}
function irtifaReferansi(h) {
  if (!h.nearM) return 'WGS-84';
  return h.powered ? 'iniş yerine göre' : 'Ay ort. yarıçapı';
}
function hizReferansi(s, h) {
  if (s.asc) return 'yere göre';
  if (h.surf) return 'yüzeye göre';
  return h.nearM ? "Ay'a göre, eylemsiz" : "Dünya'ya göre, eylemsiz";
}
function irtifaMetni(alt) {
  if (alt > 2) return fmt(alt, alt > 100 ? 0 : 2) + ' km';
  return fmt(alt * 1000, 1) + ' m';
}
const hizMetni = (v) => (v > 0.1 ? fmt(v, 3) + ' km/s' : fmt(v * 1000, 2) + ' m/s');
// yüzeye yakın: dikey ve yatay hız (Ay'la dönen çerçeve), iniş yerine uzaklık
function inisMetni(s, h) {
  const up = E.unit(h.rsv), vs = E.sub(s.v, E.moonVel(s.t)), vr = E.sub(vs, E.cross(E.omegaMoon(s.t), h.rsv));
  const vz = E.dot(vr, up), vh = E.norm(E.sub(vr, E.scale(up, vz))), rng = Math.hypot(s.local.p[0], s.local.p[1]);
  return `dikey ${fmt(vz * 1000, 1)} m/s · yatay ${fmt(vh * 1000, 1)} m/s · iniş yerine ${rng > 5 ? fmt(rng, 1) + ' km' : fmt(rng * 1000, 0) + ' m'}`;
}
// hızın altındaki ayrıntı satırı
function ayrintiMetni(s, h) {
  const A = s.asc;
  if (s.local && s.local.p[2] < 20) return inisMetni(s, h);
  if (A && A.vIn != null) {                                                     // kalkış: eylemsiz hız da (girişte gösterge buna geçer), Mach, menzil, eksenel ivme
    return `eylemsiz ${fmt(A.vIn, 3)} km/s · Mach ${A.mach != null ? fmt(A.mach, 2) : '—'} · menzil ${fmt(A.down, 0)} km · eksenel ${A.gAx != null ? fmt(A.gAx, 2) : '—'} g`;
  }
  if (!h.nearM && h.alt < 2000) {                                                   // alçak yörünge: yere göre hız da (kalkış bandının hızıyla aynı tanım: v − ω×r, gerçek kutup)
    const w = E.scale(E.earthIcrfToItrf(s.t)[2], OMEGA_E), vg = E.norm(E.sub(s.v, E.cross(w, s.r)));
    return `yere göre ${fmt(vg, 3)} km/s · Ay'a uzaklık ${fmt(h.rs, 0)} km`;
  }
  return `Ay'a uzaklık ${fmt(h.rs, 0)} km · Dünya'ya ${fmt(E.norm(s.r), 0)} km`;
}
function warpMetni(w) {
  if (w >= 100) return '×' + fmt(w, 0);
  return '×' + fmt(w, w < 10 ? 1 : 0);
}
function durumMetni(s) {
  if (s.status || !s.done) return s.status || '';
  return s.result && s.result.ok ? 'Görev tamamlandı: iniş başarılı' : 'Görev sona erdi';
}
// etkin ağ ve istasyon, istasyondan yükseklik, gidiş-dönüş ışık süresi; bağlantı yoksa nedeni
function baglantiMetni(L) {
  const A = L.active;
  if (!A) return `LOS — ${L.cause === 'moon' ? 'Ay engelliyor' : 'ufkun üstünde istasyon yok'}`;
  return `${A.net === 'DSN' ? 'DSN' : 'NSN'} ${stName(A.id)}${A.el != null ? ` · ${fmt(A.el * DERECE, 1)}°` : ''} · gidiş-dönüş ${fmt(L.rtlt, 2)} s`;
}
const golgeMetni = (by) => (by ? ' ' + tr(by === 'Ay' ? "· Ay'ın gölgesinde" : "· Dünya'nın gölgesinde") : '');

export class Hud {
  // evre adı (HUD ve kontrol paneli ortak): park yörüngesinde irtifa da yazar
  phaseLabel(p) {
    const D = this.design;
    if (p !== 'PARK' || !D || !D.EARTH) return phaseName(p);
    return `Park yörüngesi (${fmt(D.RAISE ? D.RAISE.leo.alt : D.EARTH.h, 0)} km)`;
  }
  // kontrol paneli bağlamı: araç kademeleri, tasarım, olaylar, nominal Δv, iniş yeri
  cpCtx(t) {
    const D = this.design;
    return { stages: (D && D.STAGES) || STAGES, design: D, events: this.events, nominal: this.nominal, siteIcrf: VIEW.site.icrf, rSite: VIEW.site.r,
      tLaunch: this.tLaunch, phaseName: (p) => this.phaseLabel(p), next: this.nextEvent(t) };
  }

  hud(s, now) {
    if (now - this.lastHud < 100) return;
    this.lastHud = now;
    const H = this.hudRefs || (this.hudRefs = Object.fromEntries(REFS.map((k) => [k, $('#' + k)]))), t = s.t, met = t - this.tLaunch;
    setText(H.utc, E.utcString(t).replace(/ UTC$/, ''));                                    // başlık zaten "UTC"
    setText(H.met, met < 0 ? 'T−' + fmtDur(-met) : 'T+' + fmtDur(met));
    setText(H.phase, this.phaseLabel(s.phase));
    const h = hareket(s);
    setText(H.altRef, irtifaReferansi(h)); setText(H.spdRef, hizReferansi(s, h));
    setText(H.alt, irtifaMetni(h.alt)); setText(H.spd, hizMetni(hiz(s, h)));
    setText(H.vv, ayrintiMetni(s, h));
    this.hudLink(s, H);
    if (s.asc) this.hudAscent(s.asc, H); else this.hudVehicle(s, H);
    setText(H.warpVal, warpMetni(s.warp));
    setText(H.status, durumMetni(s));
    this.tNext = s.tNext; this.renderPlan(t);
    this.lastS = s;
    this.updateTab(s, now);
    this.pickTick(t, now);
  }
  // bağlantı satırı (DSN Now gibi): bağlantı, gölge ve öngörüdeki sıradaki LOS/AOS/gölge olayı
  hudLink(s, H) {
    if (!H.linkSt) return;
    let L, sh;
    try { const en = envAt(s.t); L = linkState(s.t, s.r, en); sh = shadowAt(s.r, en); } catch (err) { return; }
    setText(H.linkSt, translateText(baglantiMetni(L)) + golgeMetni(sh.by));          // iki parça ayrı çevrilir: birleşik satır kalıba uymaz, yarısı Türkçe kalırdı
    if (H.link) H.link.classList.toggle('los', !L.active);
    const F = this.fc, nx = F ? F.ev.find((e) => e.t > s.t && e.key !== 'HANDOVER' && e.key !== 'NET') : null;
    setText(H.linkNext, nx ? `Sıradaki: ${DISP_SHORT[nx.key]}${nx.key === 'AOS' ? ' ' + stName(nx.to) : ''} · kalan ${fmtDur(nx.t - s.t)} (öngörü)` : '');
  }
  // kalkış: roketin yaklaşık kütlesi, yanan kademenin kalan yakıtı ("<kademe> yakıtı", index.html), itkisi
  hudAscent(A, H) {
    const left = A.left != null ? 100 * A.left : null;
    setText(H.mass, A.m != null ? '≈ ' + fmt(A.m, 0) + ' kg' : '—'); setText(H.dvu, '—');
    setText(H.propName, A.stage);
    this.hudGauges(H, left != null ? '%' + fmt(left, 0) : '—', left ?? 0, A.thr);
  }
  hudVehicle(s, H) {
    const ST = (this.design && this.design.STAGES) || VARSAYILAN_ARAC, kademe = ST[s.k] || ST[ST.length - 1];
    setText(H.mass, fmt(s.m, 0) + ' kg');
    setText(H.dvu, fmt(s.dv * 1000, 1) + ' m/s');
    setText(H.propName, kademe.name || VARSAYILAN_ARAC[s.k === 0 ? 0 : 1].name);
    this.hudGauges(H, fmt(s.prop, 0) + ' kg', Math.max(0, Math.min(100, (100 * s.prop) / kademe.prop)), s.thr || 0);
  }
  // yakıt ve itki göstergeleri; prop: yakıt yüzdesi, thr: 0..1
  hudGauges(H, propText, prop, thr) {
    setText(H.propVal, propText); setWidth(H.propBar, prop.toFixed(1) + '%');
    setWidth(H.thrBar, (100 * thr).toFixed(1) + '%'); setText(H.thrVal, '%' + fmt(100 * thr, 0));
  }
  // yalnız görünen sekme güncellenir
  updateTab(s, now) {
    if (this.tab === 'kontrol') this.cp.update(s, this.cpCtx(s.t));
    if (this.tab === 'yorunge') { this.orbitTab(s); this.forceTab(s); }
    if (this.tab === 'efemeris' && now - this.lastEph > 250) { this.lastEph = now; this.ephTab(s.t); }
    if (this.tab === 'grafik') this.drawCharts();
  }
}
