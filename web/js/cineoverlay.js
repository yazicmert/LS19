// Sinematik gösterimin ekrandaki yazıları (cinema.js'ten ayrıldı): bölüm, açılış ve kapanış kartları, veri şeridi, cisim etiketleri, kalite rozeti.
// Metinler ve değerler burada hazırlanır, DOM'u cinemaui.js kurar. CineOverlay, Cinema sınıfına karıştırılır.
import * as THREE from 'three';
import * as E from './engine.js';
import { VIEW } from './moonsite.js';
import { ellipsoidAlt } from './geo.js';
import { LANDING_PHASES as POWERED } from './telemetry.js';
import { fmtDur } from './format.js';
import { translateText } from './i18n.js';
import { fmt } from './cinemath.js';

const { sub, cross, dot, norm, unit } = E;
const uzaklikYaz = (a) => (a > 100 ? fmt(a, 0) + ' km' : a > 2 ? fmt(a, 2) + ' km' : fmt(a * 1000, 1) + ' m');
const hizYaz = (v) => (v > 0.1 ? fmt(v, 3) + ' km/s' : fmt(v * 1000, 1) + ' m/s');
const SERIT_MS = 120;                                                              // veri şeridi ~8 Hz
const KADEME_NOTU = { high: 'Yüksek: 4K yerine ekran çözünürlüğü', medium: 'Orta: çizgi parlama ve MSAA kapalı', low: 'Düşük: son işlem kapalı' };

// veri şeridindeki hız: Ay yakınında Ay'a, yere çok yakınken (< 50 km, yerel veri varsa) yere, başka yerde Dünya'ya göre
function goreliHiz(x, nearM) {
  if (!nearM) return norm(x.v);
  return x.local && x.local.p[2] < 50 ? norm(x.local.v) : norm(sub(x.v, E.moonVel(x.t)));
}
// dönen Ay yüzeyine göre dikey hız (km/s); rsv: Ay merkezinden araca
function dikeyHiz(x, rsv) {
  const vr = sub(sub(x.v, E.moonVel(x.t)), cross(E.omegaMoon(x.t), rsv));
  return Math.abs(dot(vr, unit(rsv)));
}
// kapanış özeti; r: iniş sonucu
function ozetSatirlari(x, r, met) {
  const tam = { maximumFractionDigits: 0 };
  return [
    { label: 'Görev süresi', text: 'T+' + fmtDur(met) },
    { label: 'Kullanılan Δv', value: (x.dv || 0) * 1000, unit: 'm/s', format: tam },
    ...(r.v_mps ? [{ label: 'Temas: dikey', value: Math.abs(r.v_mps[2]), unit: 'm/s', format: { minimumFractionDigits: 2, maximumFractionDigits: 2 } }] : []),
    { label: 'Kalan yakıt', value: r.prop != null ? r.prop : (x.prop || 0), unit: 'kg', format: tam },
  ];
}
// jenerik: veri ve model kaynakları
const jenerik = (yapimci) => [
  ...(yapimci ? [[translateText('Yapımcı'), yapimci, true]] : []),
  [translateText('Efemeris ve yönelim'), 'JPL DE440 · IAU/IERS · GRAIL (GRGM)'],
  [translateText('Modeller'), 'NASA 3D Resources'],
  [translateText('Görüntü ve harita'), 'NASA GIBS · NASA Trek (LRO WAC, Kaguya TC ©JAXA/SELENE) · Solar System Scope (CC BY 4.0) · Sentinel-2 cloudless 2016 (EOX, CC BY 4.0) · USGS The National Map · © OpenStreetMap (ODbL) · © OpenMapTiles · OpenFreeMap · AWS Terrain Tiles (Mapzen; USGS 3DEP, SRTM, GMTED2010, ETOPO1)'],
  [translateText('Benzetim'), translateText('LS19 · gerçek efemeris, N-cisim fiziği')],
];

export class CineOverlay {
  // yazı, renk, yerleşim ve köşe işareti (yapımcının ayarları)
  gorunum(K) {
    this.ui.look(K);
    this.ui.bug(K.over || translateText('Ay görevi'), K.title || 'LS19');
  }
  // ---------------------------------------------------------------- kartlar
  // bölüm kartı: yapımcının konumu (bölümün kendi seçimi ya da genel), süre ölçeği; 'none' kart göstermez (bölüm çizelgede kalır). hold 0: kalıcı
  chapterCard(s, c, hold) {
    const ch = s.chapter, pos = s.cardPos || this.cut.cardPos;
    if (pos === 'none') return null;
    const sub = typeof ch.sub === 'function' ? ch.sub(c) : ch.sub;
    return this.ui.card({ kind: 'chapter', idx: s.chIdx, total: this.chTotal, title: ch.title, sub, hold: hold * this.cut.hold, user: ch.user, userSub: ch.userSub, pos: pos === 'bl' ? '' : pos });
  }
  // bölüm dışı kart (açılış)
  acilisKarti(s, hold) {
    const { kind, title, sub, user, userSub } = s.card;
    if (s.cardPos !== 'none') this.ui.card({ kind, title, sub, hold, user, userSub });
  }
  // önizlemede kartlar ve anlatıcı notu
  previewCards(s) {
    const x = this.h.latest(), ui = this.ui;
    ui.cards.textContent = '';
    if (s.chapter) this.chapterCard(s, this.ctxText(x), 0);
    if (s.card) this.acilisKarti(s, 0);
    if (s.closing) this.closingCard(x);
    if (s.narr) ui.cue(s.narr, 600000, true);
    else ui.cue('', 0);
    ui.tags(s.tags && this.cut.tags ? this.tagsFor(x) : []);
  }
  async closingCard(x) {
    const ui = this.ui, K = this.cut, ko = K.ch.outro, r = x.result || {};
    const stats = await ui.summary(ozetSatirlari(x, r, x.t - (this.h.ui.tLaunch || 0)));
    // yapımcı: kapanış başlığı ve sözü. Başarısız görevde ve sonuç yoksa (iniş tamamlanmadan bittiyse) başlık yine "GÖREV SONA ERDİ"
    const ok = !!x.result && r.ok !== false, title = ok ? ko.title || 'İNİŞ BAŞARILI' : 'GÖREV SONA ERDİ';
    const d = ui.card({ kind: 'close', title, user: ok && !!ko.title, sub: ko.sub || K.title || 'LS19 · Look Star 19', userSub: !!(ko.sub || K.title), extra: '' });
    ui.root.classList.add('nostrip');                                               // özet kartı aynı değerleri gösterir: veri şeridi söner (zaman çizelgesi kalır)
    d.appendChild(stats.box);
    setTimeout(() => stats.run(), 1100);
    const cr = ui.credits(jenerik(K.producer));                                     // özetten sonra belirir; o sırada zaman çizelgesi söner: kaynak satırları okunur kalır
    d.appendChild(cr);
    ui.after(4200, () => {
      ui.root.classList.add('kunye');
      cr.classList.add('in');
    });
  }
  // başlık ve alt yazılar için bağlam
  ctxText(x) {
    const r = x.result, st = this.h.ui.design && this.h.ui.design.STAGES;
    return {
      x, alt: this.alt(x), rE: norm(x.r), rM: norm(sub(x.r, E.moonPos(x.t))), vrel: norm(sub(x.v, E.moonVel(x.t))),
      touch: r && r.v_mps ? `dikey ${fmt(Math.abs(r.v_mps[2]), 2)} m/s · yatay ${fmt(Math.hypot(r.v_mps[0], r.v_mps[1]), 2)} m/s` : 'iniş tamamlandı',
      stage: (st && st[0] && st[0].name) || 'TLI kademesi',
    };
  }
  // kalite rozeti (4K: iç çözünürlük 3840 × 2160; HD: ekran çözünürlüğü); kademe düşünce küçük alt yazı (başlık ve bölüm kartlarının yerini almaz)
  onLevel(l) {
    if (!this.cu) return;
    this.cu.quality(l === 'ultra' ? '4K' : 'HD');
    if (l !== 'ultra') this.cu.cue(translateText(KADEME_NOTU[l] || KADEME_NOTU.low), 2600);
  }

  // ---------------------------------------------------------------- canlı veri
  // irtifa (HUD ile aynı tanım): Dünya'da gerçek kutupla WGS-84, Ay'da ortalama yarıçap; alçalma yörüngesinden (DOI sonu) temasa iniş yeri yüzeyine göre (referans
  // PDI'da değişse irtifa iniş başlarken ~2 km yükselmiş görünürdü)
  alt(x) {
    const rs = norm(sub(x.r, E.moonPos(x.t)));
    if (rs >= E.MOON_ZONE) return ellipsoidAlt(x.r, E.earthIcrfToItrf(x.t)[2]);
    if (x.local && POWERED.has(x.phase)) return x.local.p[2];
    return rs - (x.phase === 'INIS_SUZULME' ? VIEW.site.r : E.R_M);
  }
  // geniş çekimlerde cisim etiketleri (çekimde tags: true): Dünya, Ay ve araç ekrandaki yerlerinde, uzaklıklarıyla
  tagsFor(x) {
    const { camera, eye, canvas } = this.h.world, out = [];
    if (!eye || !canvas) return out;
    this._tv ||= new THREE.Vector3();
    const v = this._tv, rm = E.moonPos(x.t), km = (d) => fmt(d, 0) + ' km';
    const put = (k, name, alt, p) => {
      v.set(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]).project(camera);
      const kadrajda = Math.abs(v.z) <= 1 && Math.abs(v.x) <= 0.96 && Math.abs(v.y) <= 0.9;
      if (kadrajda) out.push({ k, name, sub: alt, x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight });
    };
    put('E', translateText('Dünya'), '', [0, 0, 0]);
    put('M', translateText('Ay'), km(norm(rm)), rm);
    put('V', 'LS19', `${translateText("Dünya'ya")} ${km(norm(x.r))} · ${translateText("Ay'a")} ${km(norm(sub(x.r, rm)))}`, x.r);
    return out;
  }
  // veri şeridi: görev süresi, aşama, iki gösterge, zaman hızı
  strip(x) {
    const now = performance.now();
    if (now - this.lastStrip < SERIT_MS) return;
    this.lastStrip = now;
    const H = this.h.ui;
    this.ui.strip({
      met: 'T+' + fmtDur(x.t - (H.tLaunch || 0)), phase: H.phaseLabel ? H.phaseLabel(x.phase) : x.phase, chap: this.state === 'ended' ? 'Gösterim bitti' : 'Aşama',
      ...this.gostergeler(x), warp: (x.warp || 1) > 1.05 ? 'Hızlandırılmış' : 'Gerçek zaman',
    });
  }
  // irtifa ve hız; yolculukta iki cisme uzaklık; son 20 km'de dikey hız; temastan sonra temas hızı
  gostergeler(x) {
    const rE = norm(x.r), rsv = sub(x.r, E.moonPos(x.t)), rs = norm(rsv), nearM = rs < E.MOON_ZONE;
    const g = { k1: 'İrtifa', v1: '', k2: 'Hız', v2: '' };
    if (!nearM && rE > 60000) {
      Object.assign(g, { k1: "Dünya'ya", v1: uzaklikYaz(rE), k2: "Ay'a", v2: uzaklikYaz(rs) });
    } else {
      const alt = this.alt(x);
      g.v1 = uzaklikYaz(Math.abs(alt) < 5e-5 ? 0 : alt);
      if (x.local && x.local.p[2] < 20) Object.assign(g, { k2: 'Dikey hız', v2: fmt(dikeyHiz(x, rsv) * 1000, 1) + ' m/s' });
      else g.v2 = hizYaz(goreliHiz(x, nearM));
    }
    if (x.phase === 'INDI' && x.result && x.result.v_mps) Object.assign(g, { k2: 'Temas hızı', v2: fmt(Math.abs(x.result.v_mps[2]), 2) + ' m/s' });
    return g;
  }
}
