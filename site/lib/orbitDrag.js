// küre ve yörünge sahnelerinin ortak sürükleme/klavye denetimi (saf; Node'da sahte öğeyle sınanır). Görünüm açıları view.yaw ve view.pitch'te
// tutulur (radyan); sahne kendi canlandırmasında bunları doğrudan değiştirebilir. view.drag: sürükleme sürüyor mu.
//  - sürükleme yalnız başlatan parmağı/fareyi izler; pointerup, pointercancel (dokunmatikte sayfa kaydırması devralınca) ve yakalamanın
//    yitirilmesi sürüklemeyi bitirir: açık kalan sürükleme küreyi kendiliğinden dönmekten alıkoyuyor ya da basılmadan döndürüyordu,
//  - ikinci parmak basılıyken (kıstırma) dönme durur; tek parmak kalınca kaldığı yerden sürer. k: piksel başına radyan, kYaw: yatayda (eksi: ters yön)
//  - onTap: 3 pikselden az oynayan basıp bırakma (iptalde çağrılmaz). onHover: basılı değilken fare. keys: { ArrowLeft: [Δyaw, Δpitch], … }
const TAP = 3;
export function orbitDrag(el, { yaw = 0, pitch = 0, k = 0.008, kYaw = k, min = -1.3, max = 1.3, keys = {}, onStart, onChange, onTap, onHover } = {}) {
  const clamp = (x) => Math.max(min, Math.min(max, x)), view = { yaw, pitch, drag: null }, basili = new Set();
  const down = (e) => {
    if (e.target?.closest?.('button')) return;                              // kutunun içindeki düğme ("yeniden dene"): yakalanan işaretçi tıklamayı düğmeden alıyordu
    basili.add(e.pointerId);
    if (view.drag) return;                                                 // ikinci parmak sürüklemeyi devralmaz
    view.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false };
    try { el.setPointerCapture?.(e.pointerId); } catch { /* işaretçi bu arada kalkmış olabilir */ }
    onStart?.(e);
  };
  const move = (e) => {
    const d = view.drag;
    if (!d) { if (e.pointerType === 'mouse') onHover?.(e); return; }
    if (e.pointerId !== d.id) return;
    if (basili.size > 1) { Object.assign(d, { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: true }); return; }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > TAP) d.moved = true;
    view.yaw = d.yaw + dx * kYaw; view.pitch = clamp(d.pitch + dy * k); onChange?.();
  };
  const finish = (e) => { basili.delete(e.pointerId); const d = view.drag; if (!d || e.pointerId !== d.id) return null; view.drag = null; return d; };
  const up = (e) => { const d = finish(e); if (d && !d.moved) onTap?.(e); };
  const key = (e) => {
    const d = keys[e.key]; if (!d) return;
    e.preventDefault(); onStart?.(e); view.yaw += d[0]; view.pitch = clamp(view.pitch + d[1]); onChange?.();
  };
  const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: finish, lostpointercapture: finish, keydown: key };
  for (const [n, f] of Object.entries(on)) el.addEventListener(n, f);
  view.dispose = () => { for (const [n, f] of Object.entries(on)) el.removeEventListener(n, f); view.drag = null; basili.clear(); };
  return view;
}
