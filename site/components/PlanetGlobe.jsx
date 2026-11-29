'use client';
// dokulu gezegen küresi: gerçek doku (public/tex/), eksen eğikliği JPL değeriyle, ters dönenler ters yönde; Satürn'de halka (iç ve dış
// yarıçap C halkasının içi ile A halkasının dışı, Satürn yarıçapı birimiyle). Sürükleyerek çevrilir; azaltılmış harekette kendiliğinden dönmez.
// three yalnız görününce yüklenir; alan ModelViewer'daki gibi kobalt (--cobalt-field).
import { useEffect, useRef, useState } from 'react';

const D2R = Math.PI / 180;
// pitchMin: aşağı bakışın sınırı (radyan). Plüton'da güney hiç görüntülenmedi (gri); sürükleyip alttan bakınca küre gri bir diske dönmesin
export default function PlanetGlobe({ tex, ring = null, tilt = 0, retro = false, pitchMin = -1.2, label, loading, error, hint }) {
  const host = useRef(null), [state, setState] = useState('loading');
  useEffect(() => {
    let disposed = false, raf = 0, renderer = null, ro = null, io = null, cleanup = () => {};
    const el = host.current; if (!el) return undefined;
    (async () => {
      try {
        const THREE = await import('three');
        const load = (u) => new Promise((res, rej) => new THREE.TextureLoader().load(u, res, undefined, rej));
        const [map, ringMap] = await Promise.all([load(tex.startsWith('/') ? tex : `/tex/${tex}`), ring ? load(`/tex/${ring}`) : null]);   // tam yol: uydu dokuları (/gok/tex/)
        if (disposed) return;
        map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-hidden', 'true');
        const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
        const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-3, 1.2, 2.5); scene.add(sun); scene.add(new THREE.AmbientLight(0xffffff, 0.22));
        const axis = new THREE.Group(); axis.rotation.z = -tilt * D2R; scene.add(axis);
        const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })); axis.add(body);
        let span = 1.25;
        if (ringMap) {
          ringMap.colorSpace = THREE.SRGBColorSpace;
          const r0 = 1.28, r1 = 2.35, g = new THREE.RingGeometry(r0, r1, 128, 1), uv = g.attributes.uv, pos = g.attributes.position, v = new THREE.Vector3();
          for (let k = 0; k < uv.count; k++) { v.fromBufferAttribute(pos, k); uv.setXY(k, (v.length() - r0) / (r1 - r0), 0.5); }   // halka dokusu iç → dış şerit
          const rm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: ringMap, transparent: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, depthWrite: false }));
          rm.rotation.x = -Math.PI / 2; axis.add(rm); span = 2.45;
        }
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let yaw = 0, pitch = 0.25, drag = null, last = performance.now(), idle = 3, visible = true;
        const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; const f = Math.tan((cam.fov * D2R) / 2); cam.position.set(0, 0, (span / f) * Math.max(1, 1 / cam.aspect) * 1.08); cam.updateProjectionMatrix(); };
        const down = (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; el.setPointerCapture?.(e.pointerId); idle = 0; };
        const move = (e) => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * 0.01; pitch = Math.max(pitchMin, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * 0.01)); idle = 0; };
        const up = () => { drag = null; };
        const key = (e) => { const d = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key]; if (d == null) return; e.preventDefault(); yaw += d; idle = 0; };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('keydown', key);
        ro = new ResizeObserver(size); ro.observe(el); size();
        io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el);
        const loop = (now) => {
          raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt; if (!visible) return;
          if (!reduce && !drag && idle > 1.5) body.rotation.y += dt * 0.25 * (retro ? -1 : 1);
          scene.rotation.set(pitch, yaw, 0); renderer.render(scene, cam);
        };
        raf = requestAnimationFrame(loop); setState('ready');
        cleanup = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('keydown', key); map.dispose(); ringMap?.dispose(); };
      } catch { if (!disposed) setState('error'); }
    })();
    return () => { disposed = true; cancelAnimationFrame(raf); cleanup(); ro?.disconnect(); io?.disconnect(); if (renderer) { renderer.dispose(); renderer.domElement.remove(); } };
  }, [tex, ring, tilt, retro, pitchMin]);
  return (
    <figure className="mv">
      <div className="mv__stage pg__stage" ref={host} tabIndex={0} role="img" aria-label={label}>
        {state === 'loading' ? <p className="mv__msg">{loading}</p> : null}
        {state === 'error' ? <p className="mv__msg">{error}</p> : null}
      </div>
      <figcaption className="mv__cap"><span>{hint}</span></figcaption>
    </figure>
  );
}
