// Tuval girdisi (app.js'ten ayrıldı): sürükleyerek kamerayı döndürme, tekerlekle yakınlaşma (kipe göre sınırlar), üzerine gelince ad ipucu,
// kısa tıklamayla seçme (gezegen, uydu, asteroit, Ay uydusu) ve seçilen cismin bilgi kartı ile eylemleri.
import * as E from './engine.js';
import { MODELS, MOON_MODELS } from './uydu3b/tur.js';
import { S } from './appstate.js';
import { $ } from './uiutil.js';
import { bakisCevir } from './gozlemci.js';

// ctx: { world, ui, curT, focusOn, followSat, lookAtSat, setCam, setSkyCam }; motor, son durum ve katmanlar ortak durumdan (appstate.js)
export function attachCanvasInput(canvas, ctx) {
  // dokunmatik: tek parmak döndürür, iki parmak yakınlaştırır (tuvalde touch-action: none; tarayıcı sayfayı büyütmez). Fare: sürükle + tekerlek
  let drag = null, press = null, pinchD = 0;
  const pts = new Map();
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => {
    $('#hoverTip').hidden = true; canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size > 1) { pinchD = spread(); drag = null; press = null; return; }         // ikinci parmak: döndürme ve seçim biter, yakınlaştırma başlar
    drag = { x: e.clientX, y: e.clientY }; press = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  const lift = (e, tap) => {
    const had = pts.size; pts.delete(e.pointerId);
    if (pts.size > 1) { pinchD = spread(); return; }                                   // üç parmaktan biri kalktı: ölçü yeni çifte göre baştan (yakınlık sıçramaz)
    if (had === 2 && pts.size === 1) { const [q] = pts.values(); drag = { x: q.x, y: q.y }; press = null; pinchD = 0; return; }   // kalan parmak döndürmeye sıçramadan devam eder
    if (pts.size) return;
    drag = null;
    // sürüklemeden kısa dokunuş/tıklama: gezegen / uydu seçimi (parmakta 10 px pay)
    if (tap && press && Math.hypot(e.clientX - press.x, e.clientY - press.y) < (e.pointerType === 'touch' ? 10 : 5) && performance.now() - press.t < 450) handleClick(e);
    press = null;
  };
  canvas.addEventListener('pointerup', (e) => lift(e, true));
  canvas.addEventListener('pointercancel', (e) => lift(e, false));
  function pickAt(e) {
    if (document.body.dataset.exp === 'home') return null;                               // Laboratuvar ana sayfası: Dünya arka plandır, cisim seçilmez
    const rect = canvas.getBoundingClientRect(), mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const cands = [];
    const pp = ctx.world.pickPlanet(mx, my); if (pp) cands.push({ ...pp, d2: pp.d * pp.d });
    if (S.MODE === 'sky') {
      if (S.sats && ctx.world.eye) { const sp = S.sats.pick(mx, my, ctx.world.camera, ctx.world.eye, canvas, ctx.curT()); if (sp) cands.push(sp); }
      if (S.asts && ctx.world.eye) { const ap = S.asts.pick(mx, my, ctx.world.camera, ctx.world.eye, canvas, ctx.curT()); if (ap) cands.push(ap); }
    }
    cands.sort((a, b) => a.d2 - b.d2);
    return cands[0] ? { ...cands[0], mx, my } : null;
  }
  // fareyle üzerine gelince: imleç ve ad ipucu
  let hoverT = 0;
  function hover(e) {
    const tip = $('#hoverTip');
    const c = (S.MODE === 'sky' || S.latest) && !S.designing ? pickAt(e) : null;
    canvas.style.cursor = c ? 'pointer' : '';
    if (!c) { tip.hidden = true; return; }
    tip.textContent = c.kind === 'sat' ? S.sats.names[c.i] : c.kind === 'msat' ? c.m.name : c.kind === 'ast' ? S.asts.label(c.i) : c.i === 3 ? 'Dünya–Ay' : ctx.world.planetName(c.i);
    tip.hidden = false; tip.style.transform = `translate(${c.mx + 12}px, ${c.my - 22}px)`;
  }
  function handleClick(e) {
    if (S.MODE !== 'sky' && !S.latest) return;
    const kutu = canvas.getBoundingClientRect(); if (ctx.yerSecildi(e.clientX - kutu.left, e.clientY - kutu.top)) return;          // gözlemci için yer seçiliyor
    const c = pickAt(e), t = ctx.curT();
    if (!c) { ctx.ui.hidePick(); return; }
    const mx = c.mx, my = c.my;
    if (c.kind === 'planet' && c.i === 3) { ctx.ui.hidePick(); if (S.MODE === 'sky') ctx.setSkyCam('SYSTEM'); else ctx.setCam('SYSTEM'); return; }
    if (c.kind === 'planet') {
      const R = ctx.world.planetInfo(c.i, t).R;
      ctx.ui.showPick({ kind: 'planet', refresh: (tt) => ctx.world.planetInfo(c.i, tt),
        actions: [{ label: 'Yakınlaş', fn: () => ctx.focusOn({ kind: 'planet', i: c.i }, 6 * R) }] }, mx, my, t);
    } else if (c.kind === 'sat') {
      // kart sıraya değil NORAD numarasına bağlanır: katalog yenilenince sıralar kayar; uydu listeden çıkarsa kart kapanır (refresh null)
      const id = +S.sats.ids[c.i], ad = S.sats.names[c.i];
      const watchAct = () => (S.tracker.has(id) ? { label: 'Takipten çıkar', fn: () => { S.tracker.remove(id); ctx.ui.hidePick(); } } : { label: 'Takibe al', fn: () => { ctx.ui.hidePick(); if (!S.tracker.add(id)) return; S.tracker.computePasses(true); S.skyui.toast(S.VIEW === 'lab' ? `${ad} takip listesine eklendi (Canlı Gökyüzü › Takip).` : `${ad} takip listesine eklendi (Takip sekmesi).`); } });
      ctx.ui.showPick({ kind: 'sat', refresh: (tt) => {
        const i = S.sats.indexOf(id), d = i >= 0 ? S.sats.satDetails(i, tt) : null; if (!d) return null;
        const s = S.tracker.state(id, E.utcMsFromT(tt)); if (s) { d.obs = S.tracker.observer; d.obsName = d.obs.name; d.obsEl = s.el; d.obsAz = s.az; d.obsRange = s.range; }
        const np = S.tracker.passes.find((p) => p.id === id && p.rise && p.set.ms > Date.now()); if (np) d.nextPass = np;
        return d; },
      actions: [watchAct(), { label: 'Yörüngesini göster', fn: () => { const i = S.sats.indexOf(id); if (i >= 0) S.sats.select(i); } }, { label: 'Kamerayla izle', fn: () => ctx.followSat(id) },
        { label: '3B modeli yakından gör', fn: () => ctx.followSat(id, (S.sats.boyM(id) || 10) * 2.4 / 1000) },
        { label: 'Gökte izle', fn: () => ctx.lookAtSat(id) }] }, mx, my, t);
    } else if (c.kind === 'ast') {
      // kart dizine değil tanımlayıcıya bağlanır: katalog yeniden kurulunca (güncel öğeler, çarpmış cisimlerin çıkarılması) dizinler kayabilir
      const des = S.asts.C.des[c.i], at = () => S.asts.index.get(des) ?? -1, run = (f) => { const i = at(); if (i >= 0) f(i); };
      S.asts.fetchDetail(c.i);
      ctx.ui.showPick({ kind: 'ast', refresh: (tt) => { const i = at(); return i >= 0 ? S.asts.details(i, tt) : null; }, card: (d) => S.astui.card(d),
        actions: [{ label: 'Yörüngesini göster', fn: () => run((i) => S.asts.select(i)) }, { label: 'Kamerayla izle', fn: () => run((i) => S.astui.follow(i)) },
          { label: 'Laboratuvarda dene', fn: () => run((i) => { ctx.ui.hidePick(); S.astui.openLab(i); }) }] }, mx, my, t);
    } else if (c.kind === 'msat') {
      const m = c.m, git = (km) => ctx.focusOn({ kind: 'msat', fn: (tt) => { const r = S.sats.moonState(m, tt); return r ? E.add(E.moonPos(tt), r) : null; } }, km);
      ctx.ui.showPick({ kind: 'msat', refresh: (tt) => S.sats.moonSatDetails(m, tt),
        actions: [{ label: 'Kamerayla izle', fn: () => git(300) },
          ...(MOON_MODELS[m.name] ? [{ label: '3B modeli yakından gör', fn: () => git(MODELS[MOON_MODELS[m.name]].size * 2.4 / 1000) }] : [])] }, mx, my, t);
    }
  }
  canvas.addEventListener('pointermove', (e) => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) { const d = spread(); if (pinchD > 0 && d > 0) zoom(pinchD / d, pinchD / d); pinchD = d; return; }   // parmaklar açılınca yakınlaşır
    if (!drag) { const now = performance.now(); if (now - hoverT > 120) { hoverT = now; hover(e); } return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
    if (ctx.world.cam.mode === 'SITE') return;
    if (ctx.world.cam.mode === 'OBS') {                               // gözlemci: bakış yönü (sürükleyince hedef izleme bırakılır)
      const c = ctx.world.cam, k = 2 * Math.tan(ctx.world.camera.fov * Math.PI / 360) / canvas.clientHeight;          // piksel başına açı: gökyüzü parmağın altında kalır
      bakisCevir(c, -dx * k / Math.max(0.3, Math.cos(c.el)), dy * k); return;
    }
    if (ctx.world.cam.auto) { ctx.world.cam.auto = false; document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('on', b.dataset.cam === ctx.world.cam.mode)); }
    ctx.world.cam.az -= dx * 0.005; ctx.world.cam.el = Math.max(-1.5, Math.min(1.5, ctx.world.cam.el + dy * 0.005));
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001), Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  // yakınlaştırma (tekerlek ve iki parmak ortak): kf görüş açısı çarpanı (yer/gözlemci kipleri), kd uzaklık çarpanı; > 1 uzaklaşır. Kipe göre sınırlar
  function zoom(kf, kd) {
    if (ctx.world.cam.mode === 'SITE' || ctx.world.cam.mode === 'OBS') { ctx.world.cam.userFov = true; ctx.world.camera.fov = Math.max(2, Math.min(ctx.world.cam.mode === 'OBS' ? 100 : 70, ctx.world.camera.fov * kf)); ctx.world.camera.updateProjectionMatrix(); return; }
    const f = ctx.world.cam.focus;
    const minD = ctx.world.cam.mode === 'FOCUS' ? (f && f.kind === 'planet' ? ctx.world.planetInfo(f.i, ctx.curT()).R * 1.15 : f && (f.kind === 'ast' || f.R) ? Math.max(0.004, f.R * 1.3) : 0.004)
      : { VEHICLE: 0.012, LAUNCH: 0.03, EARTH: E.R_E * 1.05, MOON: E.R_M * 1.03, SYSTEM: 50000, EMB: 9000, SOLAR: 2e6 }[ctx.world.cam.mode] || 0.01;
    const maxD = ctx.world.cam.mode === 'SOLAR' || ctx.world.cam.mode === 'FOCUS' ? 1e10 : 3e6;
    ctx.world.cam.dist = Math.max(minD, Math.min(maxD, ctx.world.cam.dist * kd)); ctx.world.cam.userDist = true;
  }
}
