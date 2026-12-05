'use client';
// asteroidin gerçek şekil modeli (GLB, hacim eşdeğeri yarıçap 1; +Y dönme ekseni). Kobalt alanda tek Güneş ışığıyla; kendi ekseni çevresinde yavaş
// döner (azaltılmış hareket tercihinde durur), sürükleme ve ok tuşlarıyla döndürülür. three yalnız bu bileşen görününce yüklenir.
// Yakınlaştırma: +/− düğmeleri, iki parmakla sıkıştırma, Ctrl (Mac'te ⌘ da) + tekerlek ya da dokunmatik yüzeyde sıkıştırma (tarayıcı bunu
// ctrlKey'li tekerlek olarak verir), +/−/0 tuşları. Yalın tekerlek sayfayı kaydırmaya devam eder (model sayfanın ortasında; tekerleği
// yakalamak okuru modelin üstünde takılı bırakırdı); yalnız kısa bir ipucu gösterilir. Dil adresten okunur (çağıranlara dokunmadan).
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { t } from '@/lib/i18n';

// keepMaterials: uydu modellerinin kendi renkleri (folyo, paneller) korunur; asteroitlerde dokusuz yüzey kaya grisine çevrilir
// rocket: GLB yerine ölçülerden çizilecek roket (lib/rocket3d.js); dik durur, sahne uzun
export default function ModelViewer({ src, label, loading, error, hint, scaleLabel, scaleValue, keepMaterials = false, yaw = 0, rocket = null }) {
  const host = useRef(null), api = useRef(null), nudgeT = useRef(0);
  const [state, setState] = useState('loading'), [nudge, setNudge] = useState(false), [zoomed, setZoomed] = useState(false);
  const Z = t(usePathname()?.split('/')[1] === 'tr' ? 'tr' : 'en').mv;
  useEffect(() => {
    let disposed = false, raf = 0, ro = null, renderer = null, cleanup = () => {};
    const el = host.current; if (!el) return undefined;
    (async () => {
      try {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
        if (disposed) return;
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
        el.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-hidden', 'true');
        const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
        cam.position.set(0, 0, 5.6);
        const sun = new THREE.DirectionalLight(0xfff4e6, 3.1); sun.position.set(3.2, 1.6, 2.4); scene.add(sun);
        scene.add(new THREE.HemisphereLight(0xc9d3ff, 0x0b1660, 0.35));
        let root;
        if (rocket) root = (await import('@/lib/rocket3d')).buildRocket(THREE, rocket);
        else root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(src)).scene;
        if (disposed) return;
        root.traverse((o) => {
          if (!o.isMesh) return;
          const m = o.material;
          if (keepMaterials || rocket) return;
          if (!m || !m.map) o.material = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.92, metalness: 0 });
          else { m.roughness = 0.95; m.metalness = 0; }
        });
        const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
        root.position.sub(c);
        const spin = new THREE.Group(), tilt = new THREE.Group();          // tilt: kullanıcının sürüklemesi; spin: kendi ekseni (+Y)
        spin.add(root); tilt.add(spin); scene.add(tilt);
        tilt.rotation.x = rocket ? 0.12 : 0.35; spin.rotation.y = yaw;                         // yaw: ilk görünüş açısı (uydularda dörtte üç görünüş)
        cam.position.z = r / Math.tan((cam.fov * Math.PI) / 360) * 1.18;
        cam.near = r / 100; cam.far = cam.position.z + r * 10; cam.updateProjectionMatrix();   // model ölçeğine göre (uydular metre, asteroitler birim yarıçap)
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
        ro = new ResizeObserver(size); ro.observe(el); size();
        let drag = null, last = performance.now(), idle = 0, zoom = 1, zoomT = 1, pinch = null;
        const base = cam.position.z, pts = new Map(), dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
        const setZoom = (z) => { zoomT = Math.max(0.6, Math.min(4, z)); idle = 0; setZoomed(Math.abs(zoomT - 1) > 0.01); };
        api.current = { by: (f) => setZoom(zoomT * f), reset: () => setZoom(1) };
        const down = (e) => {
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); idle = 0;
          if (pts.size === 2) { pinch = { d: dist(), z: zoomT }; drag = null; } else if (pts.size === 1) drag = { x: e.clientX, y: e.clientY };
        };
        const move = (e) => {
          if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pinch && pts.size === 2) { setZoom(pinch.z * (dist() / pinch.d)); return; }
          if (!drag) return;
          spin.rotation.y += (e.clientX - drag.x) * 0.008; tilt.rotation.x = Math.max(-1.3, Math.min(1.3, tilt.rotation.x + (e.clientY - drag.y) * 0.008));
          drag = { x: e.clientX, y: e.clientY };
        };
        const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; drag = null; idle = 0; };
        const wheel = (e) => {
          if (!(e.ctrlKey || e.metaKey)) { setNudge(true); clearTimeout(nudgeT.current); nudgeT.current = setTimeout(() => setNudge(false), 1600); return; }
          e.preventDefault(); setZoom(zoomT * Math.exp(-Math.max(-50, Math.min(50, e.deltaY)) * 0.01));
        };
        const key = (e) => {
          const z = { '+': 1.25, '=': 1.25, '-': 0.8, _: 0.8 }[e.key];
          if (z) { e.preventDefault(); setZoom(zoomT * z); return; }
          if (e.key === '0') { e.preventDefault(); setZoom(1); return; }
          const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
          if (!d) return; e.preventDefault(); spin.rotation.y += d[0]; tilt.rotation.x = Math.max(-1.3, Math.min(1.3, tilt.rotation.x + d[1])); idle = 0;
        };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('keydown', key); el.addEventListener('wheel', wheel, { passive: false });
        cleanup = () => { el.removeEventListener('wheel', wheel); clearTimeout(nudgeT.current); api.current = null; el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('keydown', key); };
        const frame = (now) => {
          const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt;
          if (!drag && !reduce.matches && idle > 1.2) spin.rotation.y += dt * 0.22;
          zoom = reduce.matches ? zoomT : zoom + (zoomT - zoom) * Math.min(1, dt * 14); cam.position.z = base / zoom;
          renderer.render(scene, cam); raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        setState('ready');
      } catch (e) {
        if (!disposed) setState('error');
      }
    })();
    return () => {
      disposed = true; cancelAnimationFrame(raf); cleanup(); if (ro) ro.disconnect();
      if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
    };
  }, [src, keepMaterials, yaw, rocket]);
  return (
    <figure className={rocket ? 'mv mv--tall' : 'mv'}>
      <div className="mv__box">
        <div className="mv__stage" ref={host} tabIndex={0} role="img" aria-label={label} data-state={state}>
          {state !== 'ready' ? <p className="mv__msg" role="status">{state === 'error' ? error : loading}</p> : null}
        </div>
        {state === 'ready' ? (
          <div className="mv__zoom" role="group" aria-label={Z.group}>
            <button type="button" onClick={() => api.current?.by(1.25)} aria-label={Z.in} title={Z.in}>+</button>
            <button type="button" onClick={() => api.current?.by(0.8)} aria-label={Z.out} title={Z.out}>−</button>
            {zoomed ? <button type="button" className="mv__z0" onClick={() => api.current?.reset()}>{Z.reset}</button> : null}
          </div>
        ) : null}
        <p className={nudge ? 'mv__nudge is-on' : 'mv__nudge'} aria-hidden="true">{Z.wheel}</p>
      </div>
      <figcaption className="mv__cap">
        <span>{hint}{state === 'ready' ? <> · {Z.hint}</> : null}</span>
        <span className="mv__scale">{scaleLabel} <b>{scaleValue}</b></span>
      </figcaption>
    </figure>
  );
}
