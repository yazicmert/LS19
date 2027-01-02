// Görselleştirme incelemesinde bulunan hatalar geri gelmesin (Node 20+): cd web && node test/test_gorselhata.js
//  ölçülebilenler gerçek kodla (örtülme, ufuk, aile, parçacık boyu, rampa payı, kalite kademesi, kamera), sahne akışları kaynak denetimiyle.
import fs from 'node:fs';
import { satSrc, tilesSrc, skySrc, surfaceSrc } from './scenesrc.js';
import { register } from 'node:module';
import { check, bitir } from './denetim.js';
import { tuval } from './tuval_kayit.js';
import { sahteSayfa } from './sahte_dom.js';
import { sinemaSrc } from './sinemasrc.js';
import { deflectuiSrc } from './labsrc.js';
import { appSrc } from './appsrc.js';
register('./importmap_loader.mjs', import.meta.url);
sahteSayfa();
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
const oku = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const THREE = await import('three'), { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');

// 1) uydular
const { ortulu } = await import('../js/temel3b/isaret.js'), { ufukUstu } = await import('../js/satlayer.js');
check('örtülme: Dünya\'nın ardındaki nokta örtülü, önündeki ve yanındaki değil; Ay için de', ortulu([-7000, 0, 0], [40000, 0, 0]) && !ortulu([7000, 0, 0], [40000, 0, 0]) && !ortulu([-7000, 12000, 0], [40000, 0, 0])
  && !ortulu([6378.6, 0, 0], [40000, 0, 0]) && ortulu([384400 - 1900, 0, 0], [394400, 0, 0], [384400, 0, 0], 1737.4) && !ortulu([384400 + 1900, 0, 0], [394400, 0, 0], [384400, 0, 0], 1737.4));
check('yerden bakış: elipsoit yarıçapındaki gözlemcide ufkun altı örtülü, üstü değil', ortulu([5000, 6000, 0], [6369, 0, 0]) && !ortulu([6800, 900, 0], [6369, 0, 0]));
{
  const eye = [6369, 0, 0], P = Array.from({ length: 361 }, (_, k) => { const a = (k - 90) * Math.PI / 180; return [8000 * Math.cos(a), 8000 * Math.sin(a), 0]; }), U = ufukUstu(P, eye), Z = ufukUstu(P.map((q) => [-q[0], q[1], q[2]]), eye);
  const adim = Math.max(...U.slice(1).map((q, k) => Math.hypot(q[0] - U[k][0], q[1] - U[k][1])));
  check('yerden bakış: yörünge çizgisinin yalnız ufuk üstündeki kesintisiz parçası çizilir', U.length > 20 && U.length < 120 && U.every((q) => q[0] > eye[0]) && adim < 200 && Z.length > 20 && Z.every((q) => q[0] > eye[0])
    && ufukUstu(P.map((q) => [q[0], q[1], -9e9]), [0, 0, 6369]).length === 0);
}
const SF = await import('../js/uydu3b/tur.js'), { modelFor } = SF;
const gp = JSON.parse(oku('test/fixtures/gp_active.json'));
const gizli = gp.filter((o) => SF.FAMILIES[SF.familyOf(o)].cizilmez && modelFor(o.NORAD_CAT_ID, o.OBJECT_NAME, +o.MEAN_MOTION)).map((o) => o.OBJECT_NAME).filter((n) => !/^(ISS|CSS) \((?!ZARYA|TIANHE)/.test(n));
check(`gerçek modeli olan ana uydu "çizilmez" aileye düşmez (ISS görünür) ${gizli.join()}`, !gizli.length && SF.familyOf({ OBJECT_NAME: 'ISS (ZARYA)' }) === 'iss' && !SF.FAMILIES.iss.cizilmez && SF.FAMILIES.iss.kod);
const SL = satSrc(), TR = oku('js/tracker.js'), AS = oku('js/asteroids.js') + oku('js/asteroit3b/index.js') + oku('js/asteroit3b/yuzey.js');
check('nokta boyu çizim oranıyla aynı sınırda (en çok 2)', [SL, AS].every((s) => (s.match(/window\.devicePixelRatio/g) || []).length === (s.match(/Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/g) || []).length));
check('yakın modeli çizilen uydunun işareti gizli; ardındaki uydunun adı yazılmaz', /sprite\.visible = !\(yerden && arkada\) && !\(this\.sats\.models/.test(TR) && /if \(adlar && !arkada\)/.test(TR) && /!this\.models\.active\('m' \+ m\.name\)/.test(SL));

// 2) asteroitler
check('asteroit: model görününce noktası gizli, seçili yörünge çağa göre yenilenir, büyük ad seçilinin üstüne binmez', /gl_VertexID != gizle/.test(AS) && /Math\.abs\(et - this\.selOrbitEt\) > 1800/.test(AS) && /b\.i !== this\.sel && this\.mask/.test(AS));
check('asteroit: saptırma oku yalnız saptırma deneyinde; izlenen asteroit seçimle değişir', /dataset\.exp === 'saptirma' && this\.world\.cam\.mode/.test(deflectuiSrc()) && /f\.des !== A\.C\.des\[A\.sel\]/.test(oku('js/astui.js')) && /kind: 'ast', des: /.test(oku('js/astui.js')));

// 3) yüzey
{
  const { InisArazisi } = await import('../js/yuzey3b/index.js'), E = await import('../js/engine.js');
  const kur = (uzak, sun, aydinlik) => {
    const A = new InisArazisi(null, E.R_M), mu = { holeCos: { value: 0.99 } };
    Object.assign(A, { hazir: true, delik: 0.99, konum: [E.R_M, 0, 0], mu, ag: { position: {}, quaternion: { copy() {} }, visible: true }, goruntu: { update() {}, uniforms: { siteYukari: { value: new THREE.Vector3() } } } });
    A.yerlestir({ rm: [0, 0, 0], Mme: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], eye: [E.R_M + uzak, 0, 0], sun, rel() {}, q: null, aydinlik });
    return A.ag.visible === (mu.holeCos.value < 1) && A.ag.visible;
  };
  const G = [1.5e8, 0, 0], K = [-1.5e8, 0, 0];
  check('iniş arazisi: yakında gündüz çizilir, uzakta (≥120 km) aynı görüntülü küreye bırakılır; araç tutulmada ya da iniş yeri geceyken da küreye; çok yakında hep çizilir', kur(100, G, 1) === true && kur(3000, G, 1) === false && kur(100, G, 0) === false && kur(100, K, 1) === false && kur(20, K, 0) === true);
}
check('yüzey karosu saydamken atmosferden önce çizilir, bitince eski sırasına döner', /m\.renderOrder = tr \? -1 : 1/.test(tilesSrc()) && /transparent = false; m\.renderOrder = 1/.test(tilesSrc()));
const { Gezegen } = await import('../js/gezegen3b/index.js'), venus = new Gezegen(new THREE.Scene(), 2); venus.goster(true, 50); const acikken = venus.mesh.visible && venus.atm.visible; venus.goster(false, 50);
check('gökyüzü sahnesi görev aracının ortam ışığını taşımaz; gizlenen gezegenin atmosferi de gizlenir', /environmentIntensity = 0; this\.cineFill\.intensity = 0; this\.beacon\.visible = /.test(skySrc()) && /if \(pl\.govde\) pl\.govde\.goster\(on, pl\.appR\)/.test(skySrc()) && acikken && !venus.mesh.visible && !venus.atm.visible);
check('mozaik öncesi tarihte bugünün bulutları kapanır', /gun < B\.ILK_GUN\) \{ this\.eu\.useReal\.value = 0/.test(oku('js/yuzey3b/canlidunya.js')) && (await import('../js/yuzey3b/bulutlar.js')).ILK_GUN === '2018-01-05');

// 4) kalkış: ekip kolu ve kule hiçbir roketin gövdesine girmez
{
  const { buildPad } = await import('../js/kalkis3b/rampa.js'), { makeLaunchVehicle } = await import('../js/arac3b/roket.js'), a = new THREE.Vector3(), profil = new Map(), kotu = [];
  const tara = (root, f) => { root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, g = (k) => a.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(o.matrixWorld).clone();
    for (let k = 0; k + 2 < n; k += 3) { const T = [g(k), g(k + 1), g(k + 2)]; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) f(new THREE.Vector3().addScaledVector(T[0], i / 6).addScaledVector(T[1], j / 6).addScaledVector(T[2], (6 - i - j) / 6)); } }); };
  const prof = (lv) => { if (!profil.has(lv)) { const p = []; if (lv === 'saturnv') for (let k = 0; k < 100; k++) p[k] = k < 72 ? 5.05 : 3.3; else tara(makeLaunchVehicle(lv), (q) => { const k = Math.floor(q.y); p[k] = Math.max(p[k] || 0, Math.hypot(q.x, q.z)); }); profil.set(lv, p); } return profil.get(lv); };
  for (const [key, L] of [['LC-39A', ['saturnv', 'f9', 'fh']], ['LC-39B', ['saturnv']], ['SLC-40', ['f9']], ['SLC-41', ['vulcan']]]) { const B = buildPad(THREE, mergeGeometries, key, {});
    for (const lv of L) { const p = prof(lv); let iceride = 0; tara(B.group, (q) => { const h = q.y - B.top; if (h < 3) return; const R = p[Math.floor(h)]; if (R && Math.hypot(q.x, q.z) < R - 0.05) iceride++; }); if (iceride) kotu.push(`${key}/${lv}`); } }
  check(`rampa yapıları roketin içine girmez ${kotu.join()}`, !kotu.length);
}
{
  const { AscentPlay } = await import('../js/ascentplay.js'), { AscentPlayer } = await import('../js/ascentplay.js'), S = AscentPlay || AscentPlayer, don = S.prototype.kameraDon, P = { mode: 'EARTH', dist: 5 };
  const c1 = { mode: 'LAUNCH', dist: 1 }, c2 = { mode: 'MOON', dist: 9 }; don.call({ camRef: c1, camPrev: P }); don.call({ camRef: c2, camPrev: P });
  check('kalkış bitince kamera açıldığı nesneye döner; bu arada kurulan başka kamera ezilmez', c1.mode === 'EARTH' && c1.dist === 5 && c2.mode === 'MOON' && c2.dist === 9);
}
const APP = appSrc();
check('kalkış sürerken alan değişince kalkış motor değişmeden durur; Esc önce kalkışı kapatır', /ascent\.stop\(\);[^\n]*\n\s*if \(m !== S\.MODE \|\| !camStore\[m\]\) switchEngine/.test(APP) && /else if \(ascent\.active \|\| ascent\.starting\) ascent\.stop\(\); else if \(S\.VIEW/.test(APP));

// 5) fragman
{
  const { Post } = await import('../js/etki3b/film.js'), yeni = () => { const d = []; return { d, active: true, level: 'high', t: 0, ema: 16, slow: 0, locked: false, film: { uniforms: { time: {} } }, composer: { render() {} }, setLevel(l) { d.push(l); this.level = l; } }; };
  const a = yeni(); for (let k = 0; k < 60; k++) Post.prototype.render.call(a, 1 / 60, 1 / 60); Post.prototype.render.call(a, 0.1, 3); for (let k = 0; k < 60; k++) Post.prototype.render.call(a, 1 / 60, 1 / 60);
  const b = yeni(); for (let k = 0; k < 100; k++) Post.prototype.render.call(b, 0.05, 0.05);
  check('fragman kalitesi: tek uzun kare (gizli sekme) kademe düşürmez, sürekli yavaşlık düşürür', !a.d.length && b.d[0] === 'medium');
}
{
  const SC = await import('../js/scene.js'), sC = SC.World.prototype.setCinematic;
  const dunya = (yukle) => { const W = { pr: 2, canvas: { clientWidth: 900, clientHeight: 580 }, cine: {}, labelsEl: { style: {} }, resize() {}, renderer: { getPixelRatio: () => W.pr, setPixelRatio: (v) => { W.pr = v; }, getContext: () => ({ getParameter: () => 8192 }) },
    _prOf: (l) => (l === 'ultra' ? 3.7 : 1) }; const post = { level: 'ultra', setLevel(l) { this.level = l; W.pr = W._prOf(l); } }; if (yukle) W._postLoad = new Promise((r) => { W.indir = () => { W.pr = 3.7; r(post); }; }); else W.post = post; return W; };
  const A = dunya(false); await sC.call(A, true, { level: 'high' }); await sC.call(A, false);
  const B = dunya(true), s = sC.call(B, true, {}); await sC.call(B, false); B.indir(); await s; await sC.call(B, false);
  check(`fragman kapanınca çizim oranı eskisi (kalite değişince ${A.pr}; yüklenirken vazgeçince ${B.pr})`, A.pr === 2 && B.pr === 2);
}
{
  const { Particles } = await import('../js/etki3b/index.js'), p = new Particles(new THREE.Group(), 8, [1, 1, 1]), u = p.mat.uniforms, o = []; for (const r of [1, 2]) { p.setView(580 * r, 50, r); o.push(u.scalePx.value, u.maxPx.value); }
  check('toz ve puflar yoğun ekranda küçülmez', Math.abs(o[2] / o[0] - 2) < 1e-9 && o[1] === 192 && o[3] === 384 && /h: this\.renderer\.domElement\.height \|\| 800, fov: this\.camera\.fov, pr: this\.renderer\.getPixelRatio\(\)/.test(oku('js/scene.js')) && /p\.setView\(ekran\.h, ekran\.fov, ekran\.pr\)/.test(oku('js/arac3b/efekt.js')));
}
const CI = sinemaSrc();
check('fragman: görev motoruna geçer, araç görünür, kullanıcının uydusu rampada görünmez, kamera Ay yüzeyinin altına inmez', /filmeHazirla\(\); gosterim\(/.test(APP) && /filmeHazirla\(\); return gosterim\(/.test(APP) && /if \(on\) filmeHazirla\(\)/.test(APP) && /onStart: \(\) => \{ if \(world\.vehicle && S\.MODE !== 'sky'\) world\.vehicle\.visible = true;/.test(APP)
  && /if \(this\.h\.world\.asc\) \{[^\n]*\n\s+this\.uydu\.obj\.visible = false;\s+return;/.test(CI) && /if \(n < enAz\) pose\.eye = /.test(CI) && /remove\('ended', 'closing', 'kunye', 'nostrip'\)/.test(CI));

// 6) brifing ve grafikler
{
  const { BriefShell } = await import('../js/brifkabuk.js'), kapat = BriefShell.prototype.close, kur = (skyMode, how) => { const cam = { mode: 'FOCUS', dist: 9 }, W = { cam, skyMode, camera: { fov: 50, updateProjectionMatrix() {} } };
    kapat.call({ active: true, root: {}, o: {}, h: { world: W }, onClosing() {}, hidePins() {}, markSeen() {}, viewOffset() {}, saved: { camObj: cam, cam: { mode: 'OBS', dist: 5, userFov: true }, fov: 12, vis: [] } }, how); return W; };
  const a = kur(true, null), b = kur(false, null), c = kur(false, 'away');
  check('brifing: gökyüzü motorunda kapanınca kamera ve görüş açısı eskisi; görevde otomatik kamera', a.cam.mode === 'OBS' && a.camera.fov === 12 && b.cam.mode === 'FOCUS' && b.cam.auto === true && c.cam.dist === 5);
  const sig = (w, h, kart = 432) => { const c0 = { sigKm: 4.1e5 }, d = BriefShell.prototype.yanSigdir.call({ olcu: { w, h }, root: { classList: { contains: () => false } }, card: { offsetWidth: kart } }, { camera: { fov: 50 } }, c0); return d && c0.sigKm * (h / 2) / Math.tan(25 * Math.PI / 180) / d + (w + kart + 14) / 2; };
  check('brifing: kart yandayken Dünya–Ay sahnesi kalan alana sığar, telefonda dokunulmaz', [[900, 580], [1024, 768], [1280, 800], [768, 1024]].every(([w, h]) => sig(w, h) <= w - 55) && sig(390, 800) === 0);
}
{
  const { LineChart } = await import('../js/linechart.js'), cv = tuval(340, 160, { dpr: 1 }), g = new LineChart(cv, 'İrtifa', 'km'), solu = () => cv.kayit.yazi.filter((z) => /İrtifa/.test(z.t)).map((z) => `${z.x0 ?? z.x}:${z.h ?? z.hiza ?? z.align ?? ''}`).pop();
  for (let k = 0; k < 9; k++) g.push ? g.push(k, k * k) : (g.x.push(k), g.y.push(k * k)); g.draw(); const a = solu(); g.x.push(9); g.y.push(81); g.draw(); const b = solu();
  check(`grafik başlığı yeniden çizimde yerinde (${a} → ${b})`, !!a && a === b);
}
check('geçiş kartı yeniden hesapta açık kalır, tuval görününce çizilir', /Math\.abs\(this\.selPass\.ms - p\.set\.ms\) < 5000/.test(oku('js/skyui.js')) && /new ResizeObserver\(\(\) => this\.drawSky/.test(oku('js/skyui.js')));
{
  const { World } = await import('../js/scene.js'), { Arac } = await import('../js/arac3b/index.js'), P = World.prototype, arac = new Arac(new THREE.Scene()); arac.kur(); arac.enkaz.parcalar.set(1, { visible: true });
  const W = { trail: 'iz', arac, debrisMarkers: new Map([[1, { mk: { visible: true }, key: 'deb1' }]]), lMarkers: [{ visible: true }], ...Object.fromEntries(['vehMarker', 'osc', 'trailLineE', 'trailLineM', 'haloPath'].map((k) => [k, { visible: true }])), labels: { veh: { style: {} }, deb1: { style: {} } } };
  P.gorevGizle.call({}); P.resetDynamic.call(W); const iz = W.trail === 'iz'; const sifir = !arac.enkaz.parcalar.get(1).visible; arac.enkaz.parcalar.get(1).visible = true; P.gorevGizle.call(W);
  check('Canlı Gökyüzü\'ne gidip dönünce görev izi silinmez; yeni görevde silinir; araç gizliyken kademeler ve etiketleri de gizli', iz && (APP.match(/world\.resetTrail\(\); world\.resetDynamic/g) || []).length === 2 && sifir && !arac.enkaz.parcalar.get(1).visible && !W.debrisMarkers.get(1).mk.visible && !W.lMarkers[0].visible && !arac.grup.visible && !W.trailLineE.visible && W.labels.veh.style.display === 'none' && W.labels.deb1.style.display === 'none');
}
// Laboratuvar ana sayfası: gizli aracın yerinden (180 km) boş ufka değil Dünya'nın bütününe bakılır; kurulu göreve dönünce otomatik kamera, kullanıcının seçtiği kamera kalır
check('ana sayfa: araç gizliyken kamera Dünya görünümünde, göreve dönünce otomatik; seçilen kamera değişmez',
  /if \(!briefOn\(\) && \(world\.cam\.auto \|\| world\.cam\.mode === 'VEHICLE'\)\) Object\.assign\(world\.cam, \{ mode: 'EARTH'/.test(APP)
  && /else if \(S\.MODE === 'mission' && vehReady && world\.cam\.vehWait[^\n]*auto: true, key: '', vehWait: false/.test(APP)
  && /function setCam\(mode\) \{[^}]*?world\.cam\.vehWait = false/s.test(APP));
// Landsat kaplaması denizde ve uzakta kare kenarıyla kesilmez: hep saydam çizilir, açık denizde ve parçaların istenmediği uzaklığa varmadan söner (0,489 km / 0,9)
{
  const BS = oku('js/gezegen3b/bodyshaders.js'), SV = surfaceSrc(), TL = tilesSrc(), son = +(/smoothstep\(0\.42, ([\d.]+), length\(vPos\) \* pikselAci\)/.exec(BS) || [])[1];
  check('Landsat: kare kenarı yerine yumuşak sönme', son > 0.42 && son < 2.25 * Math.PI / 180 * 6378.137 / 512 / 0.9 && /ort = \(1\.0 - acikDeniz\)/.test(BS) && /: 1\.0\) \* ort\);/.test(BS)
    && /this\.earthWeld = [^\n]*blend: true/.test(SV) && /pikselAci\.value = 2 \* Math\.tan\(fov \/ 2\) \/ H/.test(SV) && /const tr = !!this\.blend \|\|/.test(TL) && /transparent && !this\.blend/.test(TL));
}
// Otomatik kamera (camerarig.js): kullanıcının yakınlığı ve görüş açısı evre değişene dek kalır; uzak kipler arasında uçulmaz; Dünya–Ay kadrajı sürükleyince sıçramaz
{
  const { CameraRig } = await import('../js/camerarig.js'), { attachCanvasInput } = await import('../js/canvasinput.js'), E = await import('../js/engine.js'), P = CameraRig.prototype, AY = [384400, 0, 0];
  const kur = (cam) => ({ __proto__: P, cam: { auto: true, key: '', ...cam }, camera: { fov: 50, updateProjectionMatrix() {}, clearViewOffset() {}, setViewOffset() {} }, cine: {}, haloPts: null });
  const saglayici = E.getProvider(); E.setProvider({ sunPos: () => [1.5e8, 0, 0] }); const ham = { t: 1e8, v: [0, 1, 0], thr: 0 }, an = (r, phase = 'SEYIR') => ({ ...ham, r, phase });
  const teker = (W, dy) => { const L = {}; attachCanvasInput({ addEventListener: (k, f) => { L[k] = f; } }, { world: W, curT: () => 0 }); L.wheel({ preventDefault() {}, deltaY: dy }); };
  for (const [ad, r] of [['Dünya', [14000, 0, 0]], ['Ay', [384400 - 30000, 0, 0]]]) {
    const W = kur(), kare = (n, x = an(r)) => { for (let i = 0; i < n; i++) W.autoCamera(x, { rm: AY, local: null }); };
    kare(5); const d0 = W.cam.dist; teker(W, -600); const d1 = W.cam.dist; kare(400); const d2 = W.cam.dist; W.cam.key = ''; kare(400);
    check(`otomatik kamera: ${ad} görünümünde tekerlek yakınlığı geri kaymaz, Otomatik düğmesi izlemeyi geri getirir`, d1 < 0.6 * d0 && d2 === d1 && Math.abs(W.cam.dist / d0 - 1) < 0.01, `${[d0, d1, d2, W.cam.dist].map(Math.round)}`);
  }
  const S = kur({ mode: 'SITE', key: 'SITE', userFov: true }); S.cam.key = ''; S.autoCamera(an(AY, 'SON_INIS'), { rm: AY, local: { p: [0, 0, 0.01] } });
  check('otomatik kamera: Otomatik düğmesi elle ayarlanan görüş açısını bırakır', S.cam.mode === 'SITE' && S.cam.userFov === false);
  // iniş yerinden park yörüngesine atlama: kamera ilk karede yeni yerinde; yakın geçiş yumuşak kalır
  const gec = (uzak) => { const G = kur({ mode: 'VEHICLE' }); G.camBlend = { from: { mode: 'SITE' }, p: 0 }; G.cameraPose = function () { return { eye: this.cam.mode === 'SITE' ? [uzak, 0, 0] : [0, 0, 0], target: [0, 0, 0], up: [0, 0, 1], fov: 50 }; };
    return [G.blendedPose({}, {}, 0.016).eye[0], !!G.camBlend]; };
  const u = gec(390000), y = gec(0.2); check('zaman atlayınca kamera Ay\'dan Dünya\'ya uçmaz; yakın geçiş yumuşak', u[0] === 0 && !u[1] && y[0] > 0.19 && y[1], `${u} / ${y}`);
  // telefon: otomatik kamerada Dünya–Ay görünümü, sonra sürükleme (auto kapanır) → aynı uzaklık
  const body = globalThis.document.body.classList, K = kur(); globalThis.document.body.classList = { contains: () => false }; K.canvas = { clientWidth: 390, clientHeight: 844 }; K.kadrajR = [[8, 8, 382, 42], [8, 400, 382, 830]]; K.kadrajT = performance.now() + 1e6;
  K.autoCamera(an([200000, 0, 0]), { rm: AY, local: null }); const uz = () => { const p = K.kadrajla({ target: [AY[0] * E.MU_M / (E.MU_E + E.MU_M), 0, 0], eye: [AY[0] * E.MU_M / (E.MU_E + E.MU_M), 0, K.cam.dist] }); return p.eye[2]; };
  const o1 = uz(); K.cam.auto = false; const o2 = uz(); globalThis.document.body.classList = body;
  check('telefonda Dünya–Ay görünümü ilk sürükleyişte sıçramaz', K.cam.mode === 'SYSTEM' && o1 > 760000 && o1 === o2, `${Math.round(o1)} → ${Math.round(o2)}`);
  E.setProvider(saglayici); check('Dünya–Ay düğmesi kendi uzaklığını yazar', /SYSTEM: \{ dist: 900000, ref: 900000/.test(APP));
}
bitir('görselleştirme hataları');
