'use client';
// görev yolları sahnesi (3B, sinematik): dokulu cisim (Satürn'de halka), büyük uydular (oskülatör öğelerden Kepler ile, sahnenin saatine
// göre), uzay araçlarının yolları zamanla çizilir. Gerçek yollar JPL Horizons'tan (public/yol/*.json; cismin ekvator düzleminde, yarıçap
// birimi), şematikler GCAT öğelerinden (biçim ve boyut gerçek, yönelim temsilî; kesik çizgi).
//   mode 'craft': tek araç; varış kesiti, sonra varsa bilim yörüngesi. "Araca kilitlen" kamerayı aracın üstüne alır.
//   mode 'all'  : tarih kipi; saat yıllar boyunca ilerler, her görev varış tarihinde çizilir, geçmiştekiler soluk kalır. Lejanttan biri
//                 seçilirse yalnız o oynatılır.
// Kürenin yönelimi ve Güneş ışığı sahnenin saatine göre (body.rot: IAU dönme hızı + Horizons'tan yıllık yönelim ankrajları; body.sun: Güneş'in
// yönü, yıllık): gece yüzü karanlık. Hızlı oynatmada küre saniyede 0,3 turdan hızlı döneceğinse kesitin en yakın geçiş anındaki yönelimde durur.
// Küçük cisimlerde küre yerine cismin 3B şekil modeli (body.model; ortalama yarı boyutu 1 birime ölçeklenir); geçişler yüzlerce yarıçap
// uzaktan olabildiği için sahne boyutu en yakın geçişe göre büyür, araç noktası kamera uzaklığıyla ölçeklenir.
// Renkler belirteçlerden (kobalt alan üstünde --on-cobalt*). three yalnız görününce yüklenir; azaltılmış harekette kendiliğinden oynamaz.
import { surumlu } from '@/lib/config';
import { useEffect, useMemo, useRef, useState } from 'react';
import { num } from '@/lib/i18n';
import { cleanupBag, disposeTree } from '@/lib/cleanup';
import { orbitDrag } from '@/lib/orbitDrag';

const D2R = Math.PI / 180, DAYMS = 86400000;
// cismin ekvator çerçevesi (x, y ekvatorda, z kuzey) → three (y yukarı)
const toV = (x, y, z) => [x, z, -y];
// şematik yol: ν boyunca noktalar, zaman Kepler'in ikinci yasasıyla (dt ∝ r² dν); düğüm açısı araç kimliğinden (temsilî)
function schemPath(el, id) {
  const e = el.e, p = el.rp * (1 + e), hyp = el.type === 'hyp', rLim = Math.max(40, 3 * el.rp);
  const nuMax = hyp ? Math.min(Math.acos(-1 / e) * 0.985, Math.acos(Math.max(-1, Math.min(1, (p / rLim - 1) / e)))) : Math.PI;   // hiperbol: r ≤ rLim
  let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const om = (h % 360) * D2R, w = ((h >> 9) % 360) * D2R, inc = (el.inc || 0) * D2R, N = 360, pts = [], ts = [];
  let acc = 0;
  for (let k = 0; k <= N; k++) {
    const nu = -nuMax + (2 * nuMax * k) / N, r = p / (1 + e * Math.cos(nu)), u = nu + w;
    const x = r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(inc)), y = r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(inc)), z = r * Math.sin(u) * Math.sin(inc);
    if (k) acc += r * r; pts.push(...toV(x, y, z)); ts.push(acc);
  }
  return { pts, ts: ts.map((v) => v / acc) };
}
// uydu konumu (Kepler; öğeler gezegenin ekvator düzleminde, derece ve derece/gün)
function moonPos(m, tMs) {
  const d = (tMs - Date.parse(m.epoch)) / DAYMS, M = ((m.ma + m.n * d) % 360) * D2R;
  let E = M; for (let k = 0; k < 8; k++) E -= (E - m.e * Math.sin(E) - M) / (1 - m.e * Math.cos(E));
  const nu = 2 * Math.atan2(Math.sqrt(1 + m.e) * Math.sin(E / 2), Math.sqrt(1 - m.e) * Math.cos(E / 2)), r = m.a * (1 - m.e * Math.cos(E));
  const u = nu + m.w * D2R, om = m.om * D2R, i = m.i * D2R;
  return toV(r * (Math.cos(om) * Math.cos(u) - Math.sin(om) * Math.sin(u) * Math.cos(i)), r * (Math.sin(om) * Math.cos(u) + Math.cos(om) * Math.sin(u) * Math.cos(i)), r * Math.sin(u) * Math.sin(i));
}
// dönme açısı (derece): son ankrajdan dönme hızıyla; ankraj yoksa null (küre dönmez)
function spinAt(rot, t) {
  if (!rot || !rot.w || !rot.w.length || rot.wd == null) return null;
  let k = 0; while (k < rot.w.length - 1 && rot.w[k + 1][0] <= t) k++;
  return rot.w[k][1] + (rot.wd * (t - rot.w[k][0])) / DAYMS;
}
// Güneş'in yönü (birim vektör, ekvator çerçevesi): yıllık örnekler arasında doğrusal
function sunAt(sun, t) {
  if (!sun || !sun.length) return null;
  let k = 0; while (k < sun.length - 2 && sun[k + 1][0] <= t) k++;
  const a = sun[k], b = sun[Math.min(k + 1, sun.length - 1)], u = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 0;
  const v = [1, 2, 3].map((i) => a[i] + u * (b[i] - a[i])), r = Math.hypot(...v) || 1; return v.map((x) => x / r);
}
const fmtDate = (lang, ms) => new Date(ms).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function TrajectoryScene({ lang, mode = 'all', body, moons = [], tracks, S }) {
  const host = useRef(null), api = useRef(null), labelRef = useRef(null);
  const [state, setState] = useState('idle'), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1), [follow, setFollow] = useState(false);
  const [solo, setSolo] = useState(null), [hud, setHud] = useState({ date: '', name: '', seg: '' });
  const schem = useMemo(() => tracks.some((t) => !t.file), [tracks]);
  useEffect(() => {
    // kapanışta bırakılacak her şey kurulduğu anda bag'e yazılır; her await'ten sonra bag.closed'a bakılır (dokular inerken kapatılan sahne kurulmaz)
    const bag = cleanupBag(); let started = false, dirty = true;
    const el = host.current; if (!el) return undefined;
    const start = async () => {
      if (started) return; started = true; setState('loading');
      try {
        const THREE = await import('three');
        const data = await Promise.all(tracks.map((t) => (t.file ? fetch(surumlu(`/yol/${t.file}`)).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null)));
        if (bag.closed) return;
        const tok = (v) => getComputedStyle(el).getPropertyValue(v).trim();
        const load = async (u) => { const x = await new Promise((res) => new THREE.TextureLoader().load(u, res, undefined, () => res(null))); if (x) bag.add(() => x.dispose()); return x; };
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
        bag.add(() => { renderer.dispose(); renderer.domElement.remove(); });
        renderer.domElement.addEventListener('webglcontextrestored', () => { dirty = true; });      // bağlam geri gelince bir kez çiz
        el.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-hidden', 'true');
        const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.01, 4000);
        bag.add(() => disposeTree(scene));
        const sun = new THREE.DirectionalLight(0xffffff, body.model ? 3.4 : 2.6); sun.position.set(-4, 1.5, 3); scene.add(sun); scene.add(new THREE.AmbientLight(0xffffff, body.model ? 0.55 : body.sun ? 0.16 : 0.35));   // gerçek ışıkta gece yüzü loş; küçük cisimler çok koyu (Bennu %4 yansıtır), şekli seçilsin diye daha aydınlık
        const world = new THREE.Group(); scene.add(world);
        // cisim
        let globe;
        if (body.model) {
          // şekil modeli: ortası merkeze, ortalama yarı boyutu 1'e; dokusuz parçalar gri taş
          const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
          if (bag.closed) return;
          const root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(body.model)).scene;
          bag.add(() => disposeTree(root)); if (bag.closed) return;
          root.traverse((o) => { if (!o.isMesh) return; if (!o.material || !o.material.map) o.material = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.95, metalness: 0 }); else { o.material.roughness = 0.95; o.material.metalness = 0; } });
          const box = new THREE.Box3().setFromObject(root), sz = box.getSize(new THREE.Vector3()), k = 2 / ((sz.x + sz.y + sz.z) / 3 || 1);
          root.position.sub(box.getCenter(new THREE.Vector3())); globe = new THREE.Group(); const inner = new THREE.Group(); inner.add(root); inner.scale.setScalar(k); globe.add(inner);
        } else {
          const map = body.tex ? await load(body.tex) : null; if (bag.closed) return; if (map) map.colorSpace = THREE.SRGBColorSpace;
          globe = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 48), new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0x9a9690, roughness: 1, metalness: 0 }));
        }
        world.add(globe);
        if (body.ring) {
          const rm = await load(body.ring); if (bag.closed) return;
          if (rm) {
            rm.colorSpace = THREE.SRGBColorSpace;
            const r0 = 1.28, r1 = 2.35, g = new THREE.RingGeometry(r0, r1, 128, 1), uv = g.attributes.uv, pos = g.attributes.position, v = new THREE.Vector3();
            for (let k = 0; k < uv.count; k++) { v.fromBufferAttribute(pos, k); uv.setXY(k, (v.length() - r0) / (r1 - r0), 0.5); }
            const ring = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: rm, transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false })); ring.rotation.x = -Math.PI / 2; world.add(ring);
          }
        }
        // iniş yerleri (enlem/boylam; dokuyla aynı eşleme: u = (λ + 180) / 360)
        const sites = [];
        for (const t of tracks) if (t.land && !body.model) {   // düzensiz şekilde küre üstü işaret yüzeyde durmaz
          const la = t.land.lat * D2R, ph = ((t.land.lon + 180) / 360) * 2 * Math.PI, m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial());
          m.position.set(-Math.cos(ph) * Math.cos(la) * 1.004, Math.sin(la) * 1.004, Math.sin(ph) * Math.cos(la) * 1.004); m.userData.id = t.id; globe.add(m); sites.push(m);
        }
        // uydular: yörünge çizgisi ve küre
        const moonObjs = await Promise.all(moons.map(async (m) => {
          const pts = []; for (let k = 0; k <= 240; k++) pts.push(...moonPos({ ...m, ma: (k / 240) * 360, n: 0 }, Date.parse(m.epoch)));
          const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 }));
          const tx = m.tex ? await load(m.tex) : null; if (tx) tx.colorSpace = THREE.SRGBColorSpace;
          const ball = new THREE.Mesh(new THREE.SphereGeometry(Math.max(m.r, 0.05), 24, 16), new THREE.MeshStandardMaterial({ map: tx, color: tx ? 0xffffff : 0xb8b4ad, roughness: 1 }));
          world.add(line, ball); if (bag.closed) disposeTree(world); return { m, line, ball };
        }));
        if (bag.closed) return;
        // yollar: her biri kesitler listesi { pts (three), t (0..1 ya da ms), t0, t1, real }
        const segsOf = (t, d) => {
          if (d && d.seg) return d.seg.map((s) => { const b = Date.parse(s.t0), pts = []; for (let k = 0; k < s.p.length; k += 3) pts.push(...toV(s.p[k], s.p[k + 1], s.p[k + 2])); return { kind: s.kind, pts, ts: s.t.map((x) => b + x * 60000), real: true }; });
          if (t.el) { const { pts, ts } = schemPath(t.el, t.id), b = Date.parse(t.el.t || t.arrive || '2000-01-01'); return [{ kind: 'arrive', pts, ts: ts.map((x) => b + x * 3 * DAYMS), real: false }]; }
          return [];
        };
        const objs = tracks.map((t, k) => {
          const segs = segsOf(t, data[k]).map((s) => {
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s.pts, 3));
            const rs = []; for (let i = 0; i < s.pts.length; i += 3) rs.push(Math.hypot(s.pts[i], s.pts[i + 1], s.pts[i + 2])); rs.sort((a, b) => a - b);
            let im = 0; for (let i = 0, best = Infinity; i < s.pts.length; i += 3) { const r = Math.hypot(s.pts[i], s.pts[i + 1], s.pts[i + 2]); if (r < best) { best = r; im = i / 3; } }
            const rA = Math.hypot(s.pts[0], s.pts[1], s.pts[2]), n3 = s.pts.length - 3, rB = Math.hypot(s.pts[n3], s.pts[n3 + 1], s.pts[n3 + 2]), rmax = rs[rs.length - 1];
            const open = s.kind !== 'science' && (rB < 1.1 || (rA > 0.6 * rmax && rB > 0.6 * rmax));   // açık yol: iniş ya da geçip giden
            // kesik çizginin aralığı yolun boyuna göre (yüzlerce yarıçaplık şematik geçişte sık kesik düz çizgi gibi görünmesin)
            const mat = s.real ? new THREE.LineBasicMaterial({ transparent: true, opacity: 1 }) : new THREE.LineDashedMaterial({ transparent: true, opacity: 1, dashSize: Math.max(0.08, rmax * 0.012), gapSize: Math.max(0.06, rmax * 0.009) });
            const line = new THREE.Line(g, mat); if (!s.real) line.computeLineDistances(); line.visible = false; world.add(line);
            return { ...s, line, n: s.pts.length / 3, rmax, rmin: rs[0], r80: rs[Math.floor(rs.length * 0.8)], tMin: s.ts[im], open };   // r80: kamera çerçevesi; tMin: en yakın an
          }).filter((s) => s.n > 1);
          return { t, segs, arrive: Date.parse(t.arrive || (segs[0] ? segs[0].ts[0] : 0)) || 0 };
        }).filter((o) => o.segs.length);
        if (!objs.length) { setState('error'); return; }
        const craftDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial()); craftDot.visible = false; scene.add(craftDot);
        // küçük cisim gerçek ölçekte birkaç pikselden küçük kalınca (geçişler yüzlerce yarıçap uzaktan) yerini gösteren sabit boyutlu halka
        const mark = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthTest: false })); mark.visible = false; scene.add(mark);
        const recolor = () => {
          const fg = tok('--on-cobalt'), dim = tok('--on-cobalt-2');
          for (const o of objs) for (const s of o.segs) s.line.material.color.set(fg);
          for (const x of moonObjs) x.line.material.color.set(dim);
          mark.material.color.set(dim);
          for (const m of sites) m.material.color.set(fg);
          craftDot.material.color.set(fg);
        };
        // sahne boyutu: yolların ve uyduların çoğunu kapsayan uzaklık (en uzak %90, en az 2,4 yarıçap). Üst sınır 60 yarıçap; bir aracın en yakın
        // geçişi bundan uzaksa (küçük cisimlerde yüzlerce yarıçap) o geçişin üç katı
        const ext = [...objs.flatMap((o) => o.segs.map((s) => s.rmax)), ...moons.map((m) => m.a * (1 + m.e))].sort((a, b) => a - b);
        const nearMax = Math.max(0, ...objs.map((o) => Math.min(...o.segs.map((s) => s.rmin))));
        const span = Math.min(Math.max(60, 3 * nearMax), Math.max(2.4, ext[Math.floor(ext.length * 0.9)] || 3));
        // oynatma planı: 'craft' kesitleri sırayla (her biri 16 sn); 'all' görevler varış sırasıyla (her biri 2,2 sn çizim, aralar sıkıştırılmış)
        const plan = [];
        const build = (only) => {
          plan.length = 0; let t = 0;
          const list = only ? objs.filter((o) => o.t.id === only) : objs;
          for (const o of list) o.segs.forEach((s, si) => { const dur = mode === 'craft' || only ? 16 : 2.2; plan.push({ o, s, si, a: t, b: t + dur }); t += dur + (mode === 'craft' || only ? 0.6 : 0.25); });
          return t;
        };
        let total = build(null), clock = 0, last = performance.now(), visible = true, play = false, spd = 1, fol = false, soloId = null; dirty = true;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        // bir karede: oynatma saatine göre çizgilerin görünen kısmı, aracın yeri, uyduların konumu, üst yazı
        const tmp = new THREE.Vector3(); let hudAt = 0;
        const apply = () => {
          let cur = null;
          for (const o of objs) for (const s of o.segs) s.line.visible = false;
          for (const p of plan) {
            const f = Math.max(0, Math.min(1, (clock - p.a) / (p.b - p.a)));
            if (clock < p.a) continue;
            const s = p.s, line = s.line, tNow = s.ts[0] + f * (s.ts[s.ts.length - 1] - s.ts[0]);
            let i = 1; while (i < s.n - 1 && s.ts[i] < tNow) i++;
            line.visible = true; line.geometry.setDrawRange(0, f >= 1 ? s.n : i + 1);
            const active = clock <= p.b + 0.25;
            line.material.opacity = active ? 1 : mode === 'craft' || soloId ? 0.55 : 0.22;
            if (active) cur = { p, i, tNow };
          }
          // oynatma bitti (azaltılmış harekette açılış da böyledir): araç, uydular, ışık ve tarih son yolun son anında kalır
          if (!cur && plan.length && clock >= total) { const p = plan[plan.length - 1], ts = p.s.ts; cur = { p, i: p.s.n - 1, tNow: ts[ts.length - 1] }; p.s.line.material.opacity = 1; }
          if (cur) {
            const s = cur.p.s, i = cur.i, a = s.ts[i - 1], b = s.ts[i], u = b > a ? (cur.tNow - a) / (b - a) : 0;
            tmp.set(s.pts[3 * (i - 1)] + u * (s.pts[3 * i] - s.pts[3 * (i - 1)]), s.pts[3 * (i - 1) + 1] + u * (s.pts[3 * i + 1] - s.pts[3 * (i - 1) + 1]), s.pts[3 * (i - 1) + 2] + u * (s.pts[3 * i + 2] - s.pts[3 * (i - 1) + 2]));
            craftDot.position.copy(tmp).applyMatrix4(world.matrixWorld); craftDot.visible = true;
            const sd = s.ts[s.ts.length - 1] - s.ts[0], gunSn = (sd / DAYMS / (cur.p.b - cur.p.a)) * spd;      // oynatma hızı: gün/saniye
            for (const x of moonObjs) x.ball.position.set(...moonPos(x.m, (x.m.n * gunSn) / 360 > 1 ? s.tMin : cur.tNow));      // saniyede bir turdan hızlı dönecekse titrer: en yakın geçişteki yerinde durur
            const fast = body.rot && body.rot.wd != null && (Math.abs(body.rot.wd) * gunSn) / 360 > 0.3;
            const W = spinAt(body.rot, fast ? s.tMin : cur.tNow); if (W != null) globe.rotation.y = W * D2R;
            const sv = sunAt(body.sun, cur.tNow); if (sv) sun.position.set(...toV(sv[0] * 10, sv[1] * 10, sv[2] * 10));
            const name = mode === 'all' && !soloId ? cur.p.o.t.name : '', seg = cur.p.s.kind === 'science' ? 'science' : cur.p.s.real ? 'arrive' : 'schem';
            const nowMs = performance.now(); if (nowMs - hudAt > 120) { hudAt = nowMs; setHud((h) => { const date = fmtDate(lang, cur.tNow); return h.date === date && h.name === name && h.seg === seg ? h : { date, name, seg }; }); }   // üst yazı en çok saniyede ~8 kez
          } else craftDot.visible = false;
          return cur;
        };
        // kamera: sürükleyerek döndür, tekerlek/kıstırma ile yaklaş; boşta yavaşça döner; kilitliyken araca bakar
        let yaw = 0.6, pitch = 0.42, dist = span * 1.6, idle = 2, pinch = null, auto = true;   // auto: kamera oynayan yolu çerçeveler (kullanıcı yaklaşınca kapanır)
        // tek araçta ilk bakış: yolun yanından (yaklaşma doğrultusuna dik) ve Güneş'in aydınlattığı taraftan; dümdüz yaklaşan yol nokta gibi görünmesin
        // tarih kipinde: kamera Güneş'in aydınlattığı taraftan (ilk görevin anında)
        if (mode !== 'craft') { const sv = sunAt(body.sun, objs[0].segs[0].ts[0]); if (sv) { const sd = toV(sv[0], sv[1], sv[2]); yaw = Math.atan2(sd[0], sd[2]) + 0.6; } }
        if (mode === 'craft') {
          const s0 = objs[0].segs[0], p0 = new THREE.Vector3(s0.pts[0], s0.pts[1], s0.pts[2]), up = new THREE.Vector3(0, 1, 0);
          const side = new THREE.Vector3().crossVectors(p0, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
          const sv = sunAt(body.sun, s0.ts[0]); if (sv) { const sd = new THREE.Vector3(...toV(sv[0], sv[1], sv[2])); if (side.dot(sd) < 0) side.negate(); side.addScaledVector(sd, 0.7).normalize(); }
          yaw = Math.atan2(side.x, side.z); pitch = Math.max(0.15, Math.min(0.6, Math.asin(Math.max(-1, Math.min(1, side.y))) + 0.25));
        }
        const target = new THREE.Vector3();
        const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; };
        const uyan = () => { idle = 0; dirty = true; };
        const view = orbitDrag(el, { yaw, pitch, k: 0.007, kYaw: -0.007, min: -1.45, max: 1.45, keys: { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }, onStart: uyan, onChange: uyan });
        bag.add(view.dispose);
        const wheel = (e) => { e.preventDefault(); auto = false; dist = Math.max(1.4, Math.min(span * 6, dist * Math.exp(e.deltaY * 0.0012))); idle = 0; dirty = true; };
        const touch = (e) => { if (e.touches.length !== 2) { pinch = null; return; } const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) { auto = false; dist = Math.max(1.4, Math.min(span * 6, dist * (pinch / d))); } pinch = d; dirty = true; };
        const listen = (n, f, o) => { el.addEventListener(n, f, o); bag.add(() => el.removeEventListener(n, f, o)); };
        listen('wheel', wheel, { passive: false }); listen('touchmove', touch, { passive: true });
        const birak = () => { pinch = null; }; listen('touchend', birak); listen('touchcancel', birak);      // sonraki kıstırma eski parmak açıklığından başlamasın
        const mo = new MutationObserver(recolor); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        const ro = new ResizeObserver(size); ro.observe(el); size(); recolor();
        const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el);
        let raf = 0; bag.add(() => { cancelAnimationFrame(raf); mo.disconnect(); ro.disconnect(); io.disconnect(); api.current = null; });
        const loop = (now) => {
          raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!visible) return;
          idle += dt;
          if (play) { clock += dt * spd; if (clock > total + 1.5) { clock = 0; } dirty = true; }
          if (!view.drag && !reduce && idle > 2.5) { view.yaw += dt * 0.05; dirty = true; }
          if (!dirty) return; dirty = play;
          const cur = apply();
          // kamera çerçevesi: yaklaşma/geçiş/iniş yollarında aracın uzaklığına göre (araç yaklaştıkça kamera da yaklaşır); yörüngelerde yolun çoğunu kapsar
          if (auto && cur) { const S_ = cur.p.s, want = Math.max(2.4, Math.min(span * 2.4, S_.open ? craftDot.position.length() * 2.3 : S_.r80 * 1.5)); dist += (want - dist) * Math.min(1, dt * (S_.open ? 2.5 : 1.6)); dirty = true; }
          const want = fol && craftDot.visible ? craftDot.position : new THREE.Vector3(); target.lerp(want, fol ? 0.08 : 0.05);
          const d = fol && craftDot.visible ? Math.min(dist, Math.max(1.6, craftDot.position.length() * 0.9)) : dist;
          cam.position.set(target.x + d * Math.cos(view.pitch) * Math.sin(view.yaw), target.y + d * Math.sin(view.pitch), target.z + d * Math.cos(view.pitch) * Math.cos(view.yaw));
          if (cam.position.length() < 1.25) cam.position.setLength(1.25);                          // araca kilitliyken kamera cismin içine girmesin
          cam.near = Math.max(0.01, d * 0.002); cam.far = d + span * 8; cam.updateProjectionMatrix(); cam.lookAt(target);
          craftDot.scale.setScalar(Math.max(1, d / 8));   // uzak kamerada da görünür kalsın
          const tiny = !!body.model && cam.position.distanceTo(world.position) > 70;   // cisim ~6 pikselden küçük
          mark.visible = tiny; if (tiny) { mark.quaternion.copy(cam.quaternion); mark.scale.setScalar(cam.position.length() * 0.016); }
          renderer.render(scene, cam);
          // aracın adı etiketi (yalnız tarih kipinde, görev çizilirken)
          const lab = labelRef.current;
          if (lab) { if (craftDot.visible) { tmp.copy(craftDot.position).project(cam); lab.style.transform = `translate(${((tmp.x + 1) / 2) * el.clientWidth + 10}px, ${((1 - tmp.y) / 2) * el.clientHeight - 10}px)`; lab.style.opacity = tmp.z < 1 ? 1 : 0; } else lab.style.opacity = 0; }
        };
        // azaltılmış harekette: her şey çizili başlar, oynatma kullanıcıyla
        clock = reduce ? total : 0; play = !reduce; setPlaying(!reduce);
        api.current = {
          play: (v) => { play = v; if (v && clock >= total) clock = 0; dirty = true; },
          speed: (v) => { spd = v; },
          follow: (v) => { fol = v; dirty = true; },
          solo: (id) => { soloId = id; total = build(id); clock = 0; play = true; auto = true; setPlaying(true); dirty = true; },
          seek: (f) => { clock = f * total; dirty = true; },
        };
        raf = requestAnimationFrame(loop); setState('ready');
      } catch { if (!bag.closed) setState('error'); }
    };
    // yalnız görünür olunca yüklenir
    const lazy = new IntersectionObserver(([en]) => { if (en.isIntersecting) { lazy.disconnect(); start(); } }, { rootMargin: '200px' }); lazy.observe(el);
    bag.add(() => lazy.disconnect());
    return bag.close;
  }, [tracks, moons, body, mode, lang]);
  const toggle = () => { const v = !playing; setPlaying(v); api.current?.play(v); };
  return (
    <figure className="tj">
      <div className="mv__stage tj__stage" ref={host} tabIndex={0} role="img" aria-label={S.aria}>
        {state !== 'ready' ? <p className="mv__msg" role="status">{state === 'error' ? S.error : S.loading}</p> : null}
        <span className="tj__lab mono" ref={labelRef} aria-hidden="true">{hud.name}</span>
        {state === 'ready' ? <p className="tj__hud mono" aria-live="off"><b>{hud.date}</b>{hud.seg ? <span>{S.seg[hud.seg]}</span> : null}</p> : null}
      </div>
      <figcaption className="tj__bar">
        <button type="button" className="chip" onClick={toggle} disabled={state !== 'ready'}>{playing ? S.pause : S.play}</button>
        <span className="tj__grp" role="group" aria-label={S.speed}>{[0.5, 1, 2, 4].map((v) => <button key={v} type="button" className="chip" aria-pressed={speed === v} disabled={state !== 'ready'} onClick={() => { setSpeed(v); api.current?.speed(v); }}>×{num(lang, v, v % 1 ? 1 : 0)}</button>)}</span>
        {mode === 'craft' ? <button type="button" className="chip" aria-pressed={follow} disabled={state !== 'ready'} onClick={() => { setFollow(!follow); api.current?.follow(!follow); }}>{S.follow}</button> : null}
        <span className="tj__hint">{S.hint}</span>
      </figcaption>
      {mode === 'all' ? (
        <div className="tj__legend" role="group" aria-label={S.legend}>
          <button type="button" className="chip" aria-pressed={solo === null} onClick={() => { setSolo(null); api.current?.solo(null); }}>{S.allMissions}</button>
          {tracks.map((t) => <button key={t.id} type="button" className={`chip${t.file ? '' : ' tj__schem'}`} aria-pressed={solo === t.id} onClick={() => { setSolo(t.id); api.current?.solo(t.id); }}>{t.name}<span className="mono tj__yr">{(t.arrive || '').slice(0, 4)}</span></button>)}
        </div>
      ) : null}
      <p className="note">{S.note}{schem ? ` ${S.schemNote}` : ''}</p>
    </figure>
  );
}
