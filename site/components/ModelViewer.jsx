'use client';
// asteroidin gerçek şekil modeli (GLB, hacim eşdeğeri yarıçap 1; +Y dönme ekseni). Kobalt alanda tek Güneş ışığıyla; kendi ekseni çevresinde yavaş
// döner (azaltılmış hareket tercihinde durur), sürükleme ve ok tuşlarıyla döndürülür. three yalnız bu bileşen görününce yüklenir.
import { useEffect, useRef, useState } from 'react';
import { disposeTree } from '@/lib/cleanup';
import { zoomOf } from '@/lib/modelzoom';

// keepMaterials: uydu modellerinin kendi renkleri (folyo, paneller) korunur; asteroitlerde dokusuz yüzey kaya grisine çevrilir
// shape: GLB yerine ışık eğrisi modeli (src: /models/damit kovası, shape: asteroidin gösterimi; lib/damit.js)
// fill: gölgede kalan yüzler için güçlü dolgu ışığı (temsili uydu tipleri: anten yüzü de okunur kalsın)
// olcu: { lang, unit } verilirse yazılan ölçü modelin kendi en uzun kenarıdır (metreyle çizilen modeller)
// rocket: GLB yerine ölçülerden çizilecek roket (lib/rocket3d.js); dik durur, sahne uzun
export default function ModelViewer({ src, label, loading, error, hint, scaleLabel, scaleValue, keepMaterials = false, yaw = 0, rocket = null, fill = false, shape = null, olcu = null }) {
  const host = useRef(null);
  const [state, setState] = useState('loading'), [boy, setBoy] = useState(null);
  useEffect(() => {
    let disposed = false, raf = 0, ro = null, renderer = null, scene = null, cleanup = () => {};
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
        scene = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
        cam.position.set(0, 0, 5.6);
        const sun = new THREE.DirectionalLight(0xfff4e6, 3.1); sun.position.set(3.2, 1.6, 2.4); scene.add(sun);
        scene.add(fill ? new THREE.HemisphereLight(0xe4e9ff, 0x5a6690, 1.25) : new THREE.HemisphereLight(0xc9d3ff, 0x0b1660, 0.35));
        let root;
        if (rocket) root = (await import('@/lib/rocket3d')).buildRocket(THREE, rocket);
        else if (shape) {
          const { decodeShape } = await import('@/lib/damit'), r = await fetch(src);
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const d = decodeShape(await r.arrayBuffer(), shape), g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3)); g.setIndex(new THREE.BufferAttribute(d.index, 1)); g.computeVertexNormals();
          root = new THREE.Group(); root.add(new THREE.Mesh(g));
        } else root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(src)).scene;
        if (disposed) return;
        root.traverse((o) => {
          if (!o.isMesh) return;
          const m = o.material;
          if (keepMaterials || rocket) return;
          if (shape || !m || !m.map) o.material = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.92, metalness: 0 });
          else { m.roughness = 0.95; m.metalness = 0; }
        });
        const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), kenar = box.getSize(new THREE.Vector3()), r = kenar.length() / 2, yakin = zoomOf(src);
        setBoy(Math.max(kenar.x, kenar.y, kenar.z));
        root.position.sub(c);
        const spin = new THREE.Group(), tilt = new THREE.Group();          // tilt: kullanıcının sürüklemesi; spin: kendi ekseni (+Y)
        spin.add(root); tilt.add(spin); scene.add(tilt);
        tilt.rotation.x = rocket ? 0.12 : 0.35; spin.rotation.y = yaw;                         // yaw: ilk görünüş açısı (uydularda dörtte üç görünüş)
        cam.position.z = r / Math.tan((cam.fov * Math.PI) / 360) * 1.18 / yakin;
        cam.near = r / 100 / yakin; cam.far = cam.position.z + r * 10; cam.updateProjectionMatrix();   // model ölçeğine göre (uydular metre, asteroitler birim yarıçap)
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
        ro = new ResizeObserver(size); ro.observe(el); size();
        let drag = null, last = performance.now(), idle = 0;
        const down = (e) => { if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); idle = 0; };
        const move = (e) => {
          if (!drag || e.pointerId !== drag.id) return;                                // yalnız başlatan parmak: ikinci parmak modeli sıçratmasın
          spin.rotation.y += (e.clientX - drag.x) * 0.008; tilt.rotation.x = Math.max(-1.3, Math.min(1.3, tilt.rotation.x + (e.clientY - drag.y) * 0.008));
          drag.x = e.clientX; drag.y = e.clientY;
        };
        const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; idle = 0; };
        const key = (e) => {
          const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
          if (!d) return; e.preventDefault(); spin.rotation.y += d[0]; tilt.rotation.x = Math.max(-1.3, Math.min(1.3, tilt.rotation.x + d[1])); idle = 0;
        };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('keydown', key);
        cleanup = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('keydown', key); };
        const frame = (now) => {
          const dt = Math.min(0.05, (now - last) / 1000); last = now; idle += dt;
          if (!drag && !reduce.matches && idle > 1.2) spin.rotation.y += dt * 0.22;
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
      if (scene) disposeTree(scene);
      if (renderer) { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); }          // sayfadan sayfaya geçerken WebGL bağlamı birikmesin
    };
  }, [src, keepMaterials, yaw, rocket, fill, shape]);
  return (
    <figure className={rocket ? 'mv mv--tall' : 'mv'}>
      <div className="mv__stage" ref={host} tabIndex={0} role="img" aria-label={label} data-state={state}>
        {state !== 'ready' ? <p className="mv__msg" role="status">{state === 'error' ? error : loading}</p> : null}
      </div>
      <figcaption className="mv__cap">
        <span>{hint}</span>
        <span className="mv__scale">{olcu ? (boy ? <>{scaleLabel} <b>{new Intl.NumberFormat(olcu.lang, { maximumFractionDigits: boy < 10 ? 1 : 0 }).format(boy)} {olcu.unit}</b></> : null) : <>{scaleLabel} <b>{scaleValue}</b></>}</span>
      </figcaption>
    </figure>
  );
}
