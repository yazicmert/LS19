// görev yolları sahnesinin 3B kurulumu ve kare döngüsü (three.js). TrajectoryScene.jsx çağırır; React'ten bağımsızdır.
//   trajectoryScene(el, seçenekler) → { play, speed, follow, solo } denetimleri; çizilecek yol yoksa null.
// Kapanışta bırakılacak her şey kurulduğu anda bag'e yazılır; her await'ten sonra bag.closed'a bakılır (dokular inerken kapatılan sahne kurulmaz).
import { surumlu } from '@/lib/config';
import { disposeTree } from '@/lib/cleanup';
import { orbitDrag } from '@/lib/orbitDrag';
import { ellipsoid, ringGeometry } from '@/lib/globe';
import { D2R, DAYMS, toV, moonPos, spinAt, sunAt, segmentsOf, segmentStats, sceneSpan, playPlan, pointAt } from '@/lib/trajectoryMath';

const STONE = 0x9a9690;                                                     // dokusu olmayan cisim: gri taş
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const CLOSED = Symbol('kapandı');                                           // yüklenirken kapatıldı: kurulum sessizce durur
const checkOpen = (bag) => { if (bag.closed) throw CLOSED; };

async function loadTexture(THREE, bag, url) {
  const x = await new Promise((res) => new THREE.TextureLoader().load(url, res, undefined, () => res(null)));
  if (x) { bag.add(() => x.dispose()); x.colorSpace = THREE.SRGBColorSpace; }
  return x;
}
const loadTrack = (t) => (t.file ? fetch(surumlu(`/yol/${t.file}`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null);

function makeRenderer(THREE, bag, el, onRestore) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }), canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  bag.add(() => { renderer.dispose(); canvas.remove(); });
  canvas.addEventListener('webglcontextrestored', onRestore);
  el.appendChild(canvas); canvas.setAttribute('aria-hidden', 'true');
  return renderer;
}
// gerçek ışıkta gece yüzü loş; küçük cisimler çok koyu (Bennu %4 yansıtır), şekli seçilsin diye daha aydınlık
function addLights(THREE, scene, body) {
  const sun = new THREE.DirectionalLight(0xffffff, body.model ? 3.4 : 2.6); sun.position.set(-4, 1.5, 3);
  const ambient = body.model ? 0.55 : body.sun ? 0.16 : 0.35;
  scene.add(sun, new THREE.AmbientLight(0xffffff, ambient));
  return sun;
}

// küçük cismin şekil modeli: ortası merkeze, ortalama yarı boyutu 1'e; dokusuz parçalar gri taş
async function modelGlobe(THREE, bag, url) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
  checkOpen(bag);
  const root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
  bag.add(() => disposeTree(root)); checkOpen(bag);
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.material || !o.material.map) o.material = new THREE.MeshStandardMaterial({ color: STONE });
    o.material.roughness = 0.95; o.material.metalness = 0;
  });
  const box = new THREE.Box3().setFromObject(root), sz = box.getSize(new THREE.Vector3());
  root.position.sub(box.getCenter(new THREE.Vector3()));
  const inner = new THREE.Group(); inner.add(root); inner.scale.setScalar(2 / ((sz.x + sz.y + sz.z) / 3 || 1));
  return new THREE.Group().add(inner);
}
async function texturedGlobe(THREE, bag, body) {
  const map = body.tex ? await loadTexture(THREE, bag, body.tex) : null; checkOpen(bag);
  return new THREE.Mesh(ellipsoid(THREE, body.shape || {}, 72, 48), new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : STONE, roughness: 1, metalness: 0 }));
}
async function addRing(THREE, bag, world, body) {
  const map = await loadTexture(THREE, bag, body.ring); checkOpen(bag);
  if (!map) return;
  const color = new THREE.Color(0.8, 0.8, 0.8);                             // renk ışık alan yüzün görüntüsünden (lib/globe.js)
  world.add(new THREE.Mesh(ringGeometry(THREE, body.ringR), new THREE.MeshBasicMaterial({ map, color, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
}
// iniş yerleri (enlem/boylam; dokuyla aynı eşleme: u = (λ + 180) / 360)
function addSites(THREE, globe, tracks) {
  return tracks.filter((t) => t.land).map(({ land }) => {
    const la = land.lat * D2R, ph = ((land.lon + 180) / 360) * 2 * Math.PI, m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial());
    m.position.set(-Math.cos(ph) * Math.cos(la) * 1.004, Math.sin(la) * 1.004, Math.sin(ph) * Math.cos(la) * 1.004); globe.add(m);
    return m;
  });
}
// uydu: yörünge çizgisi ve küre
async function addMoon(THREE, bag, world, m) {
  const pts = []; for (let k = 0; k <= 240; k++) pts.push(...moonPos({ ...m, ma: (k / 240) * 360, n: 0 }, Date.parse(m.epoch)));
  const line = new THREE.Line(lineGeometry(THREE, pts), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 }));
  const map = m.tex ? await loadTexture(THREE, bag, m.tex) : null;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(Math.max(m.r, 0.05), 24, 16), new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xb8b4ad, roughness: 1 }));
  world.add(line, ball); if (bag.closed) disposeTree(world);
  return { m, line, ball };
}
const lineGeometry = (THREE, pts) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
// yol çizgisi: gerçek yol düz, şematik kesik. Kesik çizginin aralığı yolun boyuna göre (yüzlerce yarıçaplık geçişte sık kesik düz çizgi gibi görünmesin)
function trackLine(THREE, { pts, real }, rmax) {
  const mat = real ? new THREE.LineBasicMaterial({ transparent: true, opacity: 1 })
    : new THREE.LineDashedMaterial({ transparent: true, opacity: 1, dashSize: Math.max(0.08, rmax * 0.012), gapSize: Math.max(0.06, rmax * 0.009) });
  const line = new THREE.Line(lineGeometry(THREE, pts), mat); if (!real) line.computeLineDistances();
  line.visible = false;
  return line;
}
function trackObjects(THREE, world, tracks, data) {
  return tracks.map((t, k) => {
    const segs = segmentsOf(t, data[k]).map((s) => {
      const st = segmentStats(s), line = trackLine(THREE, s, st.rmax); world.add(line);
      return { ...s, ...st, line };
    }).filter((s) => s.n > 1);
    return { t, segs };
  }).filter((o) => o.segs.length);
}

// ilk bakış, hep Güneş'in aydınlattığı taraftan. Tek araçta yolun yanından (yaklaşma doğrultusuna dik): dümdüz yaklaşan yol nokta gibi görünmesin
function firstView(THREE, mode, body, seg) {
  const sv = sunAt(body.sun, seg.ts[0]), sun = sv ? new THREE.Vector3(...toV(...sv)) : null;
  if (mode !== 'craft') return { yaw: sun ? Math.atan2(sun.x, sun.z) + 0.6 : 0.6, pitch: 0.42 };
  const side = new THREE.Vector3().crossVectors(new THREE.Vector3(...seg.pts.slice(0, 3)), new THREE.Vector3(0, 1, 0));
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  if (sun) { if (side.dot(sun) < 0) side.negate(); side.addScaledVector(sun, 0.7).normalize(); }
  return { yaw: Math.atan2(side.x, side.z), pitch: clamp(Math.asin(clamp(side.y, -1, 1)) + 0.25, 0.15, 0.6) };
}

// sahnedeki nesneler: cisim, halka, iniş yerleri, uydular, yollar, araç noktası
async function buildWorld(THREE, bag, scene, { body, moons, tracks, data }) {
  const world = new THREE.Group(); scene.add(world);
  const globe = await (body.model ? modelGlobe(THREE, bag, body.model) : texturedGlobe(THREE, bag, body)); world.add(globe);
  if (body.ring) await addRing(THREE, bag, world, body);
  const sites = body.model ? [] : addSites(THREE, globe, tracks);           // düzensiz şekilde küre üstü işaret yüzeyde durmaz
  const moonObjs = await Promise.all(moons.map((m) => addMoon(THREE, bag, world, m))); checkOpen(bag);
  const objs = trackObjects(THREE, world, tracks, data);
  const craftDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial()); craftDot.visible = false;
  // küçük cisim gerçek ölçekte birkaç pikselden küçük kalınca (geçişler yüzlerce yarıçap uzaktan) yerini gösteren sabit boyutlu halka
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthTest: false })); mark.visible = false;
  scene.add(craftDot, mark);
  return { world, globe, sites, moonObjs, objs, craftDot, mark };
}
// renkler belirteçlerden (kobalt alan üstünde)
function recolor(el, { objs, moonObjs, mark, sites, craftDot }) {
  const css = getComputedStyle(el), fg = css.getPropertyValue('--on-cobalt').trim(), dim = css.getPropertyValue('--on-cobalt-2').trim();
  const paint = (list, c) => { for (const o of list) o.material.color.set(c); };
  paint([...objs.flatMap((o) => o.segs.map((s) => s.line)), ...sites, craftDot], fg);
  paint([...moonObjs.map((x) => x.line), mark], dim);
}

// oynatma saatine göre çizgilerin görünen kısmı → o an çizilen kesit { p, i, tNow }
function drawLines({ plan, total, clock, faded }) {
  let cur = null;
  for (const p of plan) {
    if (clock < p.a) continue;
    const { s } = p, { line, ts } = s, f = clamp((clock - p.a) / (p.b - p.a), 0, 1), tNow = ts[0] + f * (ts[ts.length - 1] - ts[0]), active = clock <= p.b + 0.25;
    let i = 1; while (i < s.n - 1 && ts[i] < tNow) i++;
    line.visible = true; line.geometry.setDrawRange(0, f >= 1 ? s.n : i + 1); line.material.opacity = active ? 1 : faded;
    if (active) cur = { p, i, tNow };
  }
  if (cur || !plan.length || clock < total) return cur;
  // oynatma bitti (azaltılmış harekette açılış da böyledir): araç, uydular, ışık ve tarih son yolun son anında kalır
  const p = plan[plan.length - 1], { ts, n, line } = p.s; line.material.opacity = 1;
  return { p, i: n - 1, tNow: ts[ts.length - 1] };
}
// uydular, küre ve ışık kesitin anına göre. Hızlı oynatmada titreyecek kadar hızlı dönecekse (uydu saniyede bir, küre 0,3 turdan hızlı)
// kesitin en yakın geçiş anındaki yerinde durur
function placeBodies({ globe, moonObjs, sun, body }, { p, tNow }, speed) {
  const { ts, tMin } = p.s, daysPerSec = ((ts[ts.length - 1] - ts[0]) / DAYMS / (p.b - p.a)) * speed, turns = (degPerDay) => (degPerDay * daysPerSec) / 360;
  for (const { m, ball } of moonObjs) ball.position.set(...moonPos(m, turns(m.n) > 1 ? tMin : tNow));
  const fast = body.rot && body.rot.wd != null && turns(Math.abs(body.rot.wd)) > 0.3, W = spinAt(body.rot, fast ? tMin : tNow);
  if (W != null) globe.rotation.y = W * D2R;
  const sv = sunAt(body.sun, tNow); if (sv) sun.position.set(...toV(sv[0] * 10, sv[1] * 10, sv[2] * 10));
}

// tekerlek ve iki parmakla yaklaşma; zoom(çarpan)
function listenZoom(el, bag, zoom) {
  const listen = (n, f, o) => { el.addEventListener(n, f, o); bag.add(() => el.removeEventListener(n, f, o)); };
  let pinch = null;
  const birak = () => { pinch = null; };                                    // sonraki kıstırma eski parmak açıklığından başlamasın
  listen('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  listen('touchmove', ({ touches: [a, b], touches }) => {
    if (touches.length !== 2) { birak(); return; }
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoom(pinch / d);
    pinch = d;
  }, { passive: true });
  listen('touchend', birak); listen('touchcancel', birak);
}
const KEYS = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] };

export async function trajectoryScene(el, opts) {
  try { return await build(el, opts); } catch (e) { if (e === CLOSED) return null; throw e; }
}
async function build(el, { mode, body, moons, tracks, bag, label, onHud }) {
  const THREE = await import('three'), data = await Promise.all(tracks.map(loadTrack)); checkOpen(bag);
  let dirty = true;
  const renderer = makeRenderer(THREE, bag, el, () => { dirty = true; });   // bağlam geri gelince bir kez çiz
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.01, 4000);
  bag.add(() => disposeTree(scene));
  const sun = addLights(THREE, scene, body), W = { ...await buildWorld(THREE, bag, scene, { body, moons, tracks, data }), sun, body };
  const { world, objs, craftDot, mark } = W;
  if (!objs.length) return null;

  // oynatma durumu
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches, span = sceneSpan(objs, moons), slow = mode === 'craft';
  let { plan, total } = playPlan(objs, slow), clock = reduce ? total : 0, play = !reduce, speed = 1, follow = false, soloId = null, visible = true;   // azaltılmış harekette her şey çizili başlar
  const drawTracks = () => {
    for (const o of objs) for (const s of o.segs) s.line.visible = false;
    const cur = drawLines({ plan, total, clock, faded: slow || soloId ? 0.55 : 0.22 });
    craftDot.visible = !!cur;
    if (!cur) return null;
    craftDot.position.set(...pointAt(cur.p.s, cur.i, cur.tNow)).applyMatrix4(world.matrixWorld);
    placeBodies(W, cur, speed);
    onHud({ t: cur.tNow, name: mode === 'all' && !soloId ? cur.p.o.t.name : '', seg: cur.p.s.kind === 'science' ? 'science' : cur.p.s.real ? 'arrive' : 'schem' });
    return cur;
  };

  // kamera: sürükleyerek döndür, tekerlek/kıstırma ile yaklaş; boşta yavaşça döner; kilitliyken araca bakar
  let dist = span * 1.6, idle = 2, auto = true;                             // auto: kamera oynayan yolu çerçeveler (kullanıcı yaklaşınca kapanır)
  const uyan = () => { idle = 0; dirty = true; }, target = new THREE.Vector3(), origin = new THREE.Vector3(), tmp = new THREE.Vector3();
  const view = orbitDrag(el, { ...firstView(THREE, mode, body, objs[0].segs[0]), k: 0.007, kYaw: -0.007, min: -1.45, max: 1.45, keys: KEYS, onStart: uyan, onChange: uyan });
  bag.add(view.dispose);
  listenZoom(el, bag, (k) => { auto = false; dist = clamp(dist * k, 1.4, span * 6); uyan(); });
  // çerçeve: yaklaşma/geçiş/iniş yollarında aracın uzaklığına göre (araç yaklaştıkça kamera da yaklaşır); yörüngelerde yolun çoğunu kapsar
  const frameTrack = ({ open, r80 }, dt) => {
    const want = clamp(open ? craftDot.position.length() * 2.3 : r80 * 1.5, 2.4, Math.max(2.4, span * 2.4));
    dist += (want - dist) * Math.min(1, dt * (open ? 2.5 : 1.6)); dirty = true;
  };
  const moveCamera = () => {
    const lock = follow && craftDot.visible, d = lock ? Math.min(dist, Math.max(1.6, craftDot.position.length() * 0.9)) : dist;
    target.lerp(lock ? craftDot.position : origin, follow ? 0.08 : 0.05);
    cam.position.set(target.x + d * Math.cos(view.pitch) * Math.sin(view.yaw), target.y + d * Math.sin(view.pitch), target.z + d * Math.cos(view.pitch) * Math.cos(view.yaw));
    if (cam.position.length() < 1.25) cam.position.setLength(1.25);         // araca kilitliyken kamera cismin içine girmesin
    cam.near = Math.max(0.01, d * 0.002); cam.far = d + span * 8; cam.updateProjectionMatrix(); cam.lookAt(target);
    craftDot.scale.setScalar(Math.max(1, d / 8));                           // uzak kamerada da görünür kalsın
    mark.visible = !!body.model && cam.position.distanceTo(world.position) > 70;   // cisim ~6 pikselden küçük
    if (mark.visible) { mark.quaternion.copy(cam.quaternion); mark.scale.setScalar(cam.position.length() * 0.016); }
  };
  // aracın adı etiketi (yalnız tarih kipinde, görev çizilirken)
  const moveLabel = (lab) => {
    if (!craftDot.visible) { lab.style.opacity = 0; return; }
    tmp.copy(craftDot.position).project(cam);
    lab.style.transform = `translate(${((tmp.x + 1) / 2) * el.clientWidth + 10}px, ${((1 - tmp.y) / 2) * el.clientHeight - 10}px)`; lab.style.opacity = tmp.z < 1 ? 1 : 0;
  };

  let raf = 0, last = performance.now();
  const loop = (now) => {
    raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!visible) return;
    idle += dt;
    if (play) { clock += dt * speed; if (clock > total + 1.5) clock = 0; dirty = true; }
    if (!view.drag && !reduce && idle > 2.5) { view.yaw += dt * 0.05; dirty = true; }
    if (!dirty) return;
    dirty = play;
    const cur = drawTracks();
    if (auto && cur) frameTrack(cur.p.s, dt);
    moveCamera();
    renderer.render(scene, cam);
    if (label.current) moveLabel(label.current);
  };
  const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
  const mo = new MutationObserver(() => { recolor(el, W); dirty = true; }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const ro = new ResizeObserver(size); ro.observe(el); size(); recolor(el, W);
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el);
  bag.add(() => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); io.disconnect(); });
  raf = requestAnimationFrame(loop);
  return {
    playing: play,
    play: (v) => { play = v; if (v && clock >= total) clock = 0; dirty = true; },
    speed: (v) => { speed = v; },
    follow: (v) => { follow = v; dirty = true; },
    solo: (id) => { soloId = id; ({ plan, total } = playPlan(id ? objs.filter((o) => o.t.id === id) : objs, slow || !!id)); clock = 0; play = true; auto = true; dirty = true; },
  };
}
