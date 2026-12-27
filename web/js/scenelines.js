// Sahnedeki çizgiler (scene.js'ten ayrıldı; World'e karıştırılır): görevin izi (biriktirme ve çizim), anlık yörünge ve Ay'ın yolu.
// Noktalar ara dizi kurmadan doğrudan GPU tamponuna, kameraya göre yazılır.
import * as E from './engine.js';
import { conicEach } from './scenegeom.js';
import { PointStore, synodicBasis, moonSynodic, fillMoonSynodic } from './pointstore.js';

const { sub, norm, dot } = E;
const ORIJIN = [0, 0, 0];
const IZ_SINIR = 39000, IZ_AT = 1000;    // iz çizgisi 40.000 noktalık: dolmadan en eski noktalar atılır
// Dünya ve Ay merkezli iz (düz Float64 depolar); S ve SM: aynı izin Ay'la dönen çerçevedeki koordinatları
export const yeniIz = () => ({ E: new PointStore(), M: new PointStore(), S: new PointStore(), SM: new PointStore() });
const konum = (line) => line.geometry.attributes.position;
// tamponun i. noktası: p − göz
function yaz(a, i, p, eye) { a[i * 3] = p[0] - eye[0]; a[i * 3 + 1] = p[1] - eye[1]; a[i * 3 + 2] = p[2] - eye[2]; }

export class SceneLines {
  resetTrail() { this.izSon = null; this.trail = yeniIz(); }
  addTrail(points, reset) {
    if (reset) this.resetTrail();
    for (const q of points) {
      const rm = E.moonPos(q.t), rs = sub(q.r, rm), T = this.trail, B = synodicBasis(rm, E.moonVel(q.t));
      if (norm(rs) < E.MOON_ZONE) {
        if (this.izSon) this.addMoonTrail(...this.izSon);              // bölgeye girişte önceki nokta da eklenir: iki iz birleşir
        this.izSon = null; this.addMoonTrail(rs, rm, B);
      } else {
        T.E.push(q.r); T.S.push([dot(q.r, B[0]), dot(q.r, B[1]), dot(q.r, B[2])]);          // o anki Dünya→Ay eksenlerinde
        this.izSon = [rs, rm, B];
      }
    }
  }
  addMoonTrail(p, rm, B) { this.trail.M.push(p); this.trail.SM.push(moonSynodic(p, rm, B, E.MOON_ZONE)); }

  // her kare (f: World.kare)
  updateLines(f) {
    this.drawOsculating(f);
    this.drawTrails(f);
    // Ay'ın yolu (±4 gün)
    const uzak = norm(f.eye) > 60000 || (norm(sub(f.rm, f.eye)) > 30000 && f.central === 'E');
    this.drawMoonPath(f.t, f.eye, !['EMB', 'SYSTEM', 'SOLAR'].includes(this.cam.mode) && uzak);
  }
  // anlık (oskülatör) yörünge: merkez cisme göre
  drawOsculating({ x, t, rm, central, eye, extra }) {
    const ay = central === 'M', cen = ay ? rm : ORIJIN, mu = ay ? E.MU_M : E.MU_E;
    const r = sub(x.r, cen), v = sub(x.v, ay ? E.moonVel(t) : ORIJIN), el = E.elements(r, v, mu);
    const attr = konum(this.osc), oa = attr.array;
    const n = conicEach(el, r, mu, ay ? 60000 : 1.2e6, 721, (i, px, py, pz) => {
      oa[i * 3] = px + cen[0] - eye[0]; oa[i * 3 + 1] = py + cen[1] - eye[1]; oa[i * 3 + 2] = pz + cen[2] - eye[2];
    });
    this.osc.geometry.setDrawRange(0, n); this.upload(attr, n);
    const dunyaRengi = el.e < 1 ? 0x49b6ff : 0xff8a3d;
    this.osc.material.color.set(ay ? 0xc88cff : dunyaRengi);
    this.osc.visible = !this.asc && x.phase !== 'INDI' && !(extra.local && extra.local.p[2] < 20);        // kalkışta anlık yörünge elipsi yanıltıcı (yer altına inen balistik yay)
    this.oscEl = { ...el, central };
  }
  // iz: Dünya merkezli ve Ay merkezli ayrı (Ay yörüngesi Ay'la birlikte taşınır); noktalar fizik worker'ından gelir
  drawTrails(f) {
    const T = this.trail;
    if (T.E.n > IZ_SINIR) { T.E.dropFirst(IZ_AT); T.S.dropFirst(IZ_AT); }
    if (T.M.n > IZ_SINIR) { T.M.dropFirst(IZ_AT); T.SM.dropFirst(IZ_AT); }
    const nearGround = !!this.asc || (f.extra.local && f.extra.local.p[2] < 20);             // kalkışta görev izi (yörüngeye girişten sonrası) çizilmez: yatay hareket izlenimi vermesin
    this.trailLineM.visible = !nearGround; this.trailLineE.visible = !nearGround;
    if (nearGround || (this.cine.on && !this.cine.lines)) return;                         // görünmeyecek iz tamponları doldurulmaz/yüklenmez
    // Dünya–Ay görünümü (SYSTEM kamera): Dünya merkezli iz Ay'la birlikte dönen çerçevede çizilir — her nokta kendi anındaki Dünya→Ay eksenlerinde saklanır (T.S),
    // şimdiki eksenlere taşınır. Dünya–Ay doğrusu sabit kalır; gidiş yolu eylemsiz çerçevedeki yay yerine S biçiminde Ay'a varır (serbest dönüş "sekiz"inin gidiş yarısı).
    const donen = this.cam.mode === 'SYSTEM' || (this.cine.on && !!this.cine.syn);
    if (donen && T.S.n === T.E.n) this.drawSynodicTrails(f);
    else {
      this.drawTrail(this.trailLineE, T.E.fillRelative(konum(this.trailLineE).array, ORIJIN, f.eye), f, 'E');
      this.drawTrail(this.trailLineM, T.M.fillRelative(konum(this.trailLineM).array, f.rm, f.eye), f, 'M');
    }
  }
  // tamponda n noktası olan izi göster; araç bu izin bölgesindeyse iz ucu aracın anlık konumuna bağlanır
  drawTrail(line, n, f, bolge) {
    const attr = konum(line);
    if (n && f.central === bolge) yaz(attr.array, n++, f.x.r, f.eye);
    line.geometry.setDrawRange(0, n); this.upload(attr, n);
  }
  drawSynodicTrails(f) {
    const { eye, rm } = f, T = this.trail, B = synodicBasis(rm, E.moonVel(f.t)), [X, Y, Z] = B;
    const a = konum(this.trailLineE).array, sa = T.S.a, n = T.S.n;
    for (let i = 0; i < n * 3; i += 3) {
      const u = sa[i], v = sa[i + 1], w = sa[i + 2];
      for (let k = 0; k < 3; k++) a[i + k] = u * X[k] + v * Y[k] + w * Z[k] - eye[k];
    }
    this.drawTrail(this.trailLineE, n, f, 'E');
    this.drawTrail(this.trailLineM, fillMoonSynodic(konum(this.trailLineM).array, T.SM, T.M, B, norm(rm), E.MOON_ZONE, eye), f, 'M');
    this.osc.visible = false;                                                           // anlık yörünge elipsi eylemsiz çerçevededir: dönen çerçevedeki izle çelişir
  }
  // Ay'ın yolu (±4 gün, 600 nokta): örnekler saatte bir yenilenir, çizgi yalnız görünürken GPU'ya yüklenir (görev ve Canlı Gökyüzü ortak)
  drawMoonPath(t, eye, visible) {
    if (!this.moonPathT || Math.abs(t - this.moonPathT) > 3600) {
      this.moonPathT = t; this.moonPathPts = [];
      for (let i = 0; i < 600; i++) this.moonPathPts.push(E.moonPos(t - 4 * 86400 + (i * 8 * 86400) / 599));
    }
    if (visible) {
      const attr = konum(this.moonPath);
      this.moonPathPts.forEach((p, i) => yaz(attr.array, i, p, eye));
      this.moonPath.geometry.setDrawRange(0, 600); this.upload(attr, 600);
    }
    this.moonPath.visible = visible;
  }
  // tamponun yalnız kullanılan ilk n noktasını GPU'ya yükle (varsayılan: tüm dizi; 40.000 noktalık iz tamponu ~480 KB'tır)
  upload(attr, n) { attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 3); attr.needsUpdate = true; }
}
