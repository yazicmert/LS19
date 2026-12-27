// Saptırma brifinginin 3B sahnesi (gökyüzü motoru; DeflectBrief'e karıştırılır): Güneş sistemi (hedefler işaretli) → Dünya yakını (yakın geçişin gerçek yolu,
// yer eşzamanlı kuşak, Ay'ın yörüngesi) → asteroidin yakın planı → fırlatma rampası → sonuç (nominal ve saptırılmış yol).
import * as THREE from 'three';
import * as E from './engine.js';
import { unit } from './brifkabuk.js';
import { rampaBakisi } from './rampabakis.js';
import { TARGETS } from './brifsaptirmatext.js';
import { kmText } from './labtext.js';
import { t as tr } from './i18n.js';
import { cizgiYap, cizgiYaz, cizgiDolu } from './cizgi.js';

const GEO_R = 42164;                                                          // yer eşzamanlı yörünge yarıçapı (km)
const GUN = 86400;
// adım → kamera (kip, uzaklık km, yükseklik açısı, dönme hızı). wide: telefonda geniş görünüm (sola kayar)
export const SCENES = {
  intro: { mode: 'SOLAR', dist: 6.2e8, el: 0.95, az: -1.0, spin: 0.02, wide: true, sys: true },
  hedef: { mode: 'SOLAR', dist: 5.4e8, el: 1.05, az: -1.0, wide: true, sys: true, targets: true },
  gecis: { mode: 'EARTH', dist: 160000, el: 0.4, flyby: true },
  yontem: { mode: 'FOCUS', dist: 2, el: 0.25, ast: true },
  arac: { mode: 'EARTH', dist: 15000, pad: true },
  brifing: { mode: 'EARTH', dist: 160000, el: 0.4, flyby: true, result: true },
};
const sinirla = (x, a) => Math.max(-a, Math.min(a, x));
const yolNoktasi = (P, k) => [P[k], P[k + 1], P[k + 2]];
// yolun Dünya'ya en yakın noktası: sırası (k), yeri (p), uzaklığı (d)
function enYakin(P) {
  let k = 0, d = Infinity;
  for (let i = 0; i < P.length; i += 3) { const q = Math.hypot(P[i], P[i + 1], P[i + 2]); if (q < d) { d = q; k = i; } }
  return { k, p: yolNoktasi(P, k), d };
}
// yolun düzlemine yukarıdan, en yakın nokta öne gelecek biçimde
function yolBakisi(P, y) {
  const v = E.sub(yolNoktasi(P, Math.min(P.length - 3, y.k + 3)), y.p), n = unit(E.cross(y.p, v)), up = n[2] < 0 ? E.scale(n, -1) : n;
  const look = unit(E.add(up, E.scale(unit(y.p), 0.35)));
  return { az: Math.atan2(look[1], look[0]), el: sinirla(Math.asin(look[2]), 1.25) };
}
// yer eşzamanlı kuşak ve Ay'ın yörüngesi: 181 noktalı kapalı eğriler
const egri = (at) => Array.from({ length: 181 }, (_, k) => at(k));
const geoNoktasi = (k) => { const q = 2 * Math.PI * k / 180; return [GEO_R * Math.cos(q), GEO_R * Math.sin(q), 0]; };

export class SaptirmaSahnesi {
  aim(c, x, show) {
    const goster = (ad, ...pin) => { this.placePin(ad, ...pin); show.add(ad); };
    const a = this.bakis(c, x.t, goster, show);
    this.flyLines(c, x, !!(c.flyby && !(c.result && this.sonuc())));
    return a;
  }
  bakis(c, t, goster, show) {
    if (c.sys) return this.sistemBakisi(c, t, goster);
    if (c.ast && this.hedefKurulu()) return this.asteroitBakisi(c, t);
    if (c.pad && this.h.padOf && this.sel.rocket) {                                  // rampa (Ay brifingiyle aynı bakış): Dünya üzerinde ortada, stüdyo ışığı
      const a = rampaBakisi(this, t); show.add('pad');
      return a;
    }
    return c.flyby ? this.gecisBakisi(c, t, goster) : null;
  }
  hedefKurulu() { const T = this.dui.target; return !!T && T.i != null; }
  // Güneş sistemi: Dünya ve hedefler işaretli; Hangi asteroit? adımında dokununca seçilir
  sistemBakisi(c, t, goster) {
    const A = this.A;
    goster('E', [0, 0, 0], 'Dünya');
    if (c.targets && A.n > 0 && A.index) for (const q of TARGETS) {
      const i = A.index.get(q.des), on = q.des === this.sel.des, p = i == null ? null : A.geoPos(i, t);
      if (p) goster('t:' + q.des, p, q.name, null, { on, pick: on ? null : () => this.pickTarget(q.des) });
    }
    return c.spin ? { az: c.az + c.spin * c.t, el: c.el } : null;
  }
  // asteroidin yakın planı: Güneş'in aydınlattığı yandan (AstUI.follow ile aynı bakış). Katalog yenilenince sıra numaraları kayar: hedef gösterimiyle bulunur
  asteroitBakisi(c, t) {
    const A = this.A, T = this.dui.target, i = (A.index && A.index.get(T.des)) ?? T.i; if (A.sel !== i) A.select(i);
    const R = Math.max(0.05, (A.diam(i) || 0.3) / 2);
    if (!c.focus || c.focus.i !== i) { c.focus = { kind: 'ast', fn: (tt) => A.selPos(tt), R, i }; c.dist = Math.max(8 * R, 3); }
    const [r] = A.helio(i, t), n = Math.hypot(...r), d = r.map((q) => -q / n);
    const B1 = [0, 0.9174820621, 0.3977771559], B2 = [0, -0.3977771559, 0.9174820621];
    return { az: Math.atan2(d[1] * B1[1] + d[2] * B1[2], d[0]) + 0.7, el: sinirla(Math.asin(d[1] * B2[1] + d[2] * B2[2]) + 0.25, 1.2) };
  }
  // Dünya yakını: yakın geçişin yolu, yer eşzamanlı kuşak, Ay'ın yörüngesi
  gecisBakisi(c, t, goster) {
    const sonuc = c.result && this.sonuc(), res = sonuc ? sonuc.r : null, ca = this.dui.cas[this.sel.ca], P = res ? res.pathN : this.gecisYolu();
    if (ca) c.dist = Math.min(1.1e6, Math.max(9e4, 3.2 * (res && res.after ? Math.min(ca.dist, res.after.dist) : ca.dist)));
    let a = null;
    if (P && P.length >= 6) {
      const y = enYakin(P);
      a = yolBakisi(P, y);
      if (!res) goster('ca', y.p, `${this.hedefKurulu() ? this.dui.target.name.replace(/^\d+\s+/, '') : ''} · ${kmText(y.d)}`, null, { on: true });
    }
    if (res) this.sonucIsaretleri(c, res, goster);
    goster('M', E.moonPos(t), 'Ay');
    if ((c.dist || 0) < 3.5e5) goster('geo', [GEO_R, 0, 0], 'Yer eşzamanlı kuşak');
    return a;
  }
  // seçili geçişin nominal yolu (geldiyse)
  gecisYolu() { return this.path && this.path.ca === this.sel.ca ? this.path.pts : null; }
  // sonuç: nominal ve saptırılmış yolların en yakın noktaları
  sonucIsaretleri(c, res, goster) {
    const D = this.dui, n = enYakin(res.pathN), d = enYakin(res.pathD), sapan = `${tr('Saptırılmış')} · ${kmText(d.d)}`;
    if (Math.hypot(...E.sub(n.p, d.p)) < 0.04 * c.dist) {                            // kayma bu ölçekte görünmez: tek işaret (iki ad üst üste binmesin)
      goster('d', d.p, `${sapan} · ${tr('kayma {0}', kmText(Math.hypot(res.dXi, res.dZeta)))}`, null, { on: true });
    } else {
      goster('n', n.p, `${tr(this.sel.hypo ? 'Gerçek yörünge' : 'Nominal')} · ${kmText(n.d)}`, null, { left: true });
      goster('d', d.p, sapan, null, { on: true });
    }
    if (!D.paths) D.paths = { N: res.pathN, D: res.pathD };                          // DeflectUI.update çizer (gökyüzü motoru, Dünya kipinde)
  }
  keepVisible() { return false; }

  // ---------------------------------------------------------------- Dünya yakını çizgileri
  // yer eşzamanlı kuşak (ekvator düzleminde), Ay'ın yörüngesi (bir ay), yakın geçişin nominal yolu (sonuçta DeflectUI'nin yolları)
  flyLines(c, x, showPath) {
    if (!c.result && this.dui.paths && this.dui.hook) this.dui.paths = null;                  // sonuçtan dönünce eski senaryonun yolları kalmaz (yakın geçiş adımında da)
    if (!c.flyby) { this.clearScene(); return; }
    const L = this.lines || (this.lines = this.cizgileriKur()), P = showPath ? this.gecisYolu() : null, eye = this.h.world.eye;
    L.g.visible = true;
    if (L.mt == null || Math.abs(L.mt - x.t) > GUN) { cizgiYaz(L.moon, egri((k) => E.moonPos(x.t + 27.32 * GUN * k / 180))); L.mt = x.t; }      // şimdiki andan bir ay
    L.path.visible = !!P;
    if (P && L.pk !== P) {
      const n = Math.min(161, P.length / 3);
      L.path.geometry.attributes.position.array.set(P.slice(0, 3 * n)); cizgiDolu(L.path, n); L.pk = P;
    }
    if (eye) L.g.position.set(-eye[0], -eye[1], -eye[2]);
  }
  cizgileriKur() {
    const g = new THREE.Group(), mk = (n, renk, opak) => cizgiYap(g, n, renk, { opak, derinlikYaz: false });
    const geo = mk(181, 0x8591a3, 0.55), moon = mk(181, 0xd9dee8, 0.35), path = mk(161, 0x5ee7ff, 0.95);
    cizgiYaz(geo, egri(geoNoktasi));
    g.renderOrder = 3; this.h.world.scene.add(g);
    return { g, geo, moon, path, mt: null, pk: null };
  }
  clearScene() { if (this.lines) this.lines.g.visible = false; }
  portraitScale(c, asp) { return c.mode === 'SOLAR' ? Math.min(2.2, 0.95 / asp) : 1.6; }
}
