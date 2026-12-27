'use client';
// dokulu gezegen küresi: ölçülmüş doku (public/tex/), IAU basıklığı ve gerçek oranda normal haritası (lib/globe.js), eksen eğikliği JPL değeriyle,
// ters dönenler ters yönde (lib/spinAxis.js). Güneş'in geldiği enlem bugünün mevsimi. Satürn'de halka (km ile yerinde) ve karşılıklı gölgeler.
// Önce 640 piksellik küçük doku, inince tamı; küçük ekrana 2048'lik kopya. layers: görünüm düğmeleri (Dünya, Venüs).
// Sürükleyerek çevrilir; azaltılmış harekette kendiliğinden dönmez. three yalnız görününce yüklenir; alan ModelViewer'daki gibi kobalt (--cobalt-field).
import { useEffect, useRef, useState } from 'react';
import { orbitDrag } from '@/lib/orbitDrag';
import { spinAxis } from '@/lib/spinAxis';
import { cleanupBag, disposeTree } from '@/lib/cleanup';
import { shapeOf, ringOf, ellipsoid, ringGeometry, uniformsOf, ringShadowOnGlobe, globeShadowOnRing, sunLat, earthSunLat, sunDir, texFor } from '@/lib/globe';

const D2R = Math.PI / 180, WANT = [-0.733, 0.293, 0.611];
const yol = (f) => (f.startsWith('/') ? f : `/tex/${f}`), mini = (f) => (f.startsWith('/') ? null : `/mini/${f.replace(/\.\w+$/, '.webp')}`);   // tam yol: uydu dokuları (/gok/tex/), küçüğü yok
// pitchMin: aşağı bakışın sınırı (radyan). Plüton'da güney hiç görüntülenmedi (gri); sürükleyip alttan bakınca küre gri bir diske dönmesin
export default function PlanetGlobe({ slug = null, r = 1, layers, ring = null, sun = null, front = -90, tilt = 0, retro = false, pitchMin = -1.2, label, loading, error, hint, names = null }) {
  const host = useRef(null), api = useRef(null), [state, setState] = useState('loading'), [lay, setLay] = useState(0);
  const key = JSON.stringify([layers, sun]);
  useEffect(() => {
    // bileşen dokular inerken kapanırsa geç gelen doku da bırakılır (lib/cleanup.js)
    const el = host.current, bag = cleanupBag(); if (!el) return undefined;
    (async () => {
      try {
        const THREE = await import('three'); if (bag.closed) return;
        const load = (u) => new Promise((res, rej) => new THREE.TextureLoader().load(u, (x) => { bag.add(() => x.dispose()); res(x); }, undefined, rej));
        const px = Math.max(el.clientWidth, el.clientHeight) * Math.min(2, window.devicePixelRatio || 1);
        // önce küçük doku, yoksa tamı; halka şeridi küçük, baştan iner
        const first = async (y) => { const m = mini(y.tex); if (m) { try { return await load(m); } catch { /* küçüğü yoksa tamı */ } } return null; };
        const full = (y) => Promise.all([load(yol(texFor(y.tex, px, y.hi))), y.normal ? load(yol(texFor(y.normal, px, y.hi))) : null]);
        let [map, ringMap] = await Promise.all([first(layers[0]), ring ? load(yol(ring)) : null]), nor = null;
        if (!map) [map, nor] = await full(layers[0]);
        if (bag.closed) return;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        bag.add(() => { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-hidden', 'true');
        const scene = new THREE.Scene(); bag.add(() => disposeTree(scene));
        const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50), S = shapeOf(slug, r);
        const ax = spinAxis(tilt, retro), axis = new THREE.Group(); axis.rotation.z = -ax.tilt * D2R; scene.add(axis);
        // ışık: Güneş'in bugün dik geldiği enlem (veri yoksa ekvator); eksen çevresindeki yönü soldan
        const A = [Math.sin(ax.tilt * D2R), Math.cos(ax.tilt * D2R), 0], lat = (slug === 'earth' ? earthSunLat(Date.now()) : sunLat(sun, Date.now())) ?? 0, L = new THREE.Vector3(...sunDir(A, lat, WANT));
        const light = new THREE.DirectionalLight(0xffffff, 2.6); light.position.copy(L); scene.add(light); scene.add(new THREE.AmbientLight(0xffffff, 0.22));
        const sunAx = L.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), ax.tilt * D2R), sunBody = sunAx.clone(), Y = new THREE.Vector3(0, 1, 0);   // eksen ve gövde çerçevesinde
        const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), put = (m, n) => {
          m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; mat.map = m; if (!!mat.normalMap !== !!n) mat.needsUpdate = true; mat.normalMap = n; if (n) n.anisotropy = 4;
        };
        put(map, nor);
        const yaw0 = Math.atan2(WANT[0], WANT[2]) - Math.atan2(L.x, L.z);                   // ışık hep sol önden: başlangıç bakışı ona göre
        const body = new THREE.Mesh(ellipsoid(THREE, S), mat); body.rotation.y = (-90 - front) * D2R - yaw0; axis.add(body);   // front boylamı izleyiciye
        const turnSun = () => sunBody.copy(sunAx).applyAxisAngle(Y, -body.rotation.y); turnSun();
        let span = 1.25;
        if (ringMap) {
          ringMap.colorSpace = THREE.SRGBColorSpace; ringMap.anisotropy = 8; ringMap.generateMipmaps = true;
          const R = ringOf(r);
          ringShadowOnGlobe(mat, uniformsOf(THREE, sunBody, ringMap, R, S));
          const rm = new THREE.Mesh(ringGeometry(THREE, R), globeShadowOnRing(new THREE.MeshBasicMaterial({ map: ringMap, color: new THREE.Color(0.8, 0.8, 0.8), transparent: true, side: THREE.DoubleSide, depthWrite: false }), uniformsOf(THREE, sunAx, ringMap, R, S)));
          axis.add(rm); span = 2.45;
        }
        // görünüm değiştirme: yeni doku inene dek eskisi kalır; son istenen kazanır
        let ask = 0;
        const show = async (i) => {
          const me = ++ask, y = layers[i]; el.dataset.full = '0';
          if (i !== api.current?.i) { const m = await first(y); if (m && me === ask && !bag.closed) put(m, null); }
          if (api.current) api.current.i = i;
          const [m, n] = await full(y); if (me !== ask || bag.closed) return;
          put(m, n); el.dataset.full = '1';
        };
        api.current = { show, i: 0 }; bag.add(() => { api.current = null; });
        if (nor || !mini(layers[0].tex)) el.dataset.full = '1'; else show(0).catch(() => { /* küçük doku kalır */ });
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let last = performance.now(), idle = 3, visible = true;
        const wake = () => { idle = 0; };
        const view = orbitDrag(el, { yaw: yaw0, pitch: 0.25, k: 0.01, min: pitchMin, max: 1.2, keys: { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0] }, onStart: wake, onChange: wake }); bag.add(() => view.dispose());
        const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; const f = Math.tan((cam.fov * D2R) / 2); cam.position.set(0, 0, (span / f) * Math.max(1, 1 / cam.aspect) * 1.08); cam.updateProjectionMatrix(); };
        const ro = new ResizeObserver(size); ro.observe(el); bag.add(() => ro.disconnect()); size();
        const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el); bag.add(() => io.disconnect());
        let raf = 0; bag.add(() => cancelAnimationFrame(raf));
        const loop = (now) => {
          raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt; if (!visible) return;
          if (!reduce && !view.drag && idle > 1.5) body.rotation.y += dt * 0.25 * ax.spin;
          turnSun();
          scene.rotation.set(view.pitch, view.yaw, 0); renderer.render(scene, cam);
        };
        raf = requestAnimationFrame(loop); setState('ready');
      } catch { if (!bag.closed) setState('error'); }
    })();
    return () => bag.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, r, key, ring, tilt, retro, front, pitchMin]);
  const pick = (i) => { setLay(i); api.current?.show(i).catch(() => {}); };
  return (
    <figure className="mv">
      <div className="mv__stage pg__stage" ref={host} tabIndex={0} role="img" aria-label={label}>
        {state === 'loading' ? <p className="mv__msg">{loading}</p> : null}
        {state === 'error' ? <p className="mv__msg">{error}</p> : null}
      </div>
      <figcaption className="mv__cap pg__cap">
        <span>{hint}</span>
        {names && layers.length > 1 ? <span className="pg__lay" role="group" aria-label={names.aria}>{layers.map((y, i) => <button key={y.k} type="button" className="chip" aria-pressed={lay === i} onClick={() => pick(i)}>{names[y.k]}</button>)}</span> : null}
      </figcaption>
    </figure>
  );
}
