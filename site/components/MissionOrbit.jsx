'use client';
// bir fırlatmanın ulaştığı yörünge: Dünya (doku, ölçekli; yarıçap = 1) ve yakın/uzak nokta ile eğiklikten çizilen elips, fırlatma üssünde işaret.
// Yörünge düğümü ve yakın nokta argümanı kayıtta yok: düğüm +X ekseninde, argüman 0 (Molniya'da 270°, uzak nokta kuzeyde) seçilir; sayfa notu söyler.
// Eğiklik yoksa elips ekvator düzleminde. Dünya, üs yörünge düzleminin altından geçecek biçimde döndürülür. Kamera uzak noktaya göre ölçeklenir.
// three yalnız görününce yüklenir; alan ModelViewer'daki gibi kobalt (--cobalt-field); renkler CSS değişkenlerinden. Sürükleyerek döner; azaltılmış harekette kendiliğinden dönmez.
import { useEffect, useRef, useState } from 'react';

const D2R = Math.PI / 180, RE = 6378.137;
export default function MissionOrbit({ hp, ha, inc = null, lat = null, lon = null, omega = 0, label, loading, error, hint }) {
  const host = useRef(null), [state, setState] = useState('loading');
  useEffect(() => {
    let disposed = false, raf = 0, renderer = null, ro = null, io = null, mo = null, cleanup = () => {}, lazy = null;
    const el = host.current; if (!el) return undefined;
    const start = async () => {
      try {
        const THREE = await import('three');
        const map = await new Promise((res, rej) => new THREE.TextureLoader().load('/tex/earth_day_lo.webp', res, undefined, rej));
        if (disposed) return;
        map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
        const tok = (v) => getComputedStyle(el).getPropertyValue(v).trim(), col = (v) => new THREE.Color(tok(v));
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement); renderer.domElement.setAttribute('aria-hidden', 'true');
        const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.05, 400);
        const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-3, 1.2, 4); scene.add(sun); scene.add(new THREE.AmbientLight(0xffffff, 0.3));
        const root = new THREE.Group(); scene.add(root);
        // Dünya
        const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map, roughness: 1, metalness: 0 })); root.add(earth);
        // yörünge elipsi: odak (Dünya merkezi) başlangıçta; düzlem +X (düğüm) ve (0, sin i, cos i) ile gerilir
        const rp = (RE + Math.min(hp, ha)) / RE, ra = (RE + Math.max(hp, ha)) / RE, a = (rp + ra) / 2, e = (ra - rp) / (ra + rp), b = a * Math.sqrt(1 - e * e);
        const i = (inc == null ? 0 : inc) * D2R, w = omega * D2R, ci = Math.cos(i), si = Math.sin(i);
        const at = (E) => {
          const u0 = a * (Math.cos(E) - e), v0 = b * Math.sin(E), u = u0 * Math.cos(w) - v0 * Math.sin(w), v = u0 * Math.sin(w) + v0 * Math.cos(w);
          return new THREE.Vector3(u, v * si, v * ci);
        };
        const pts = []; for (let k = 0; k <= 256; k++) pts.push(at((k / 256) * 2 * Math.PI));
        const orbitMat = new THREE.LineBasicMaterial({ color: col('--on-cobalt') });
        root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), orbitMat));
        // ekvator çemberi (başvuru)
        const eqPts = []; for (let k = 0; k <= 128; k++) { const t = (k / 128) * 2 * Math.PI; eqPts.push(new THREE.Vector3(1.003 * Math.cos(t), 0, 1.003 * Math.sin(t))); }
        const refMat = new THREE.LineBasicMaterial({ color: col('--on-cobalt-2'), transparent: true, opacity: 0.55 });
        root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(eqPts), refMat));
        // yakın ve uzak nokta işaretleri
        const R = Math.max(0.012, ra * 0.012), dotMat = new THREE.MeshBasicMaterial({ color: col('--on-cobalt') });
        for (const E of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 14, 10), dotMat); m.position.copy(at(E)); root.add(m); }
        // fırlatma üssü: Dünya'ya bağlı; yönü (enlem, boylam) → doku düzenine göre (boylam 0 = +X, doğu = −Z)
        const has = lat != null && lon != null, phi = (has ? lat : 0) * D2R, lam = (has ? lon : 0) * D2R, sd = new THREE.Vector3(Math.cos(phi) * Math.cos(lam), Math.sin(phi), -Math.cos(phi) * Math.sin(lam));
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: col('--on-cobalt') })); pin.position.copy(sd.clone().multiplyScalar(1.005)); if (has) earth.add(pin);
        const halo = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.062, 32), new THREE.MeshBasicMaterial({ color: col('--on-cobalt'), side: THREE.DoubleSide })); halo.position.copy(sd.clone().multiplyScalar(1.006)); halo.lookAt(sd.clone().multiplyScalar(2)); if (has) earth.add(halo);
        // Dünya'yı üs yörünge düzleminin altına getir: yörünge enlemi üssün enlemine eşit olan noktanın yönü (eğiklik yetmezse kameraya bakan yön)
        let tx = 0.35, tz = 1;
        if (inc != null && si > 1e-6 && Math.abs(Math.sin(phi)) <= si) { const th = Math.asin(Math.sin(phi) / si); tx = Math.cos(th); tz = Math.sin(th) * ci; if (Math.hypot(tx, tz) < 1e-6) { tx = 0.35; tz = 1; } }
        if (has) earth.rotation.y = Math.atan2(sd.z, sd.x) - Math.atan2(tz, tx);
        // kamera: uzak noktayı kadraja sığdır
        const span = Math.max(ra * 1.12, 1.25), reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let yaw = -0.5, pitch = 0.4, drag = null, dirty = true, visible = true;
        const size = () => { const wd = el.clientWidth, h = el.clientHeight; renderer.setSize(wd, h, false); cam.aspect = wd / h; const f = Math.tan((cam.fov * D2R) / 2); cam.position.set(0, 0, (span / f) * Math.max(1, 1 / cam.aspect)); cam.updateProjectionMatrix(); dirty = true; };
        const down = (ev) => { drag = { x: ev.clientX, y: ev.clientY, yaw, pitch }; el.setPointerCapture?.(ev.pointerId); };
        const move = (ev) => { if (!drag) return; yaw = drag.yaw + (ev.clientX - drag.x) * 0.01; pitch = Math.max(-1.3, Math.min(1.3, drag.pitch + (ev.clientY - drag.y) * 0.01)); dirty = true; };
        const up = () => { drag = null; };
        const key = (ev) => { const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[ev.key]; if (!d) return; ev.preventDefault(); yaw += d[0]; pitch = Math.max(-1.3, Math.min(1.3, pitch + d[1])); dirty = true; };
        el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('keydown', key);
        ro = new ResizeObserver(size); ro.observe(el); size();
        io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; }); io.observe(el);
        let last = performance.now();
        const loop = (now) => {
          raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!visible) return;
          if (!reduce && !drag) { yaw += dt * 0.12; dirty = true; }
          if (!dirty) return; dirty = false; root.rotation.set(pitch, yaw, 0); renderer.render(scene, cam);
        };
        raf = requestAnimationFrame(loop); setState('ready');
        // tema değişince renkleri değişkenlerden yeniden oku
        const recolor = () => { const c = tok('--on-cobalt'); orbitMat.color.set(c); dotMat.color.set(c); pin.material.color.set(c); halo.material.color.set(c); refMat.color.set(tok('--on-cobalt-2')); dirty = true; };
        mo = new MutationObserver(recolor); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        cleanup = () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('keydown', key); map.dispose(); };
      } catch { if (!disposed) setState('error'); }
    };
    lazy = new IntersectionObserver(([en]) => { if (en.isIntersecting) { lazy.disconnect(); start(); } }, { rootMargin: '200px' }); lazy.observe(el);
    return () => { disposed = true; lazy.disconnect(); cancelAnimationFrame(raf); cleanup(); ro?.disconnect(); io?.disconnect(); mo?.disconnect(); if (renderer) { renderer.dispose(); renderer.domElement.remove(); } };
  }, [hp, ha, inc, lat, lon, omega]);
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
