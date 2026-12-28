// tek temizlik listesi (saf; Node'da sınanır): eşzamansız kurulan 3B sahnenin bıraktığı her şey (renderer, gözlemci, dinleyici, döngü, doku)
// kurulduğu anda listeye yazılır; kapanışta sondan başa bırakılır. Liste kapandıktan SONRA eklenen iş hemen çalışır: bileşen dokular inerken
// kapatılırsa geç gelen kaynak da bırakılır. Kurulum her await'ten sonra closed'a bakıp durur.
export function cleanupBag() {
  const jobs = [], bag = { closed: false };
  const run = (f) => { try { f(); } catch { /* biri bırakılamazsa ötekiler yine bırakılır */ } };
  bag.add = (f) => { if (bag.closed) run(f); else jobs.push(f); };
  bag.close = () => { bag.closed = true; while (jobs.length) run(jobs.pop()); };
  return bag;
}
// WebGL bağlamını hemen geri verir. Yalnız dispose() bağlamı bırakmaz: sayfadan sayfaya geçerken birikiyor, tarayıcı 8 (telefon) ya da 16 bağlamdan sonra en
// eskisini, yani o anda görünen bir sahneninkini kapatabiliyordu
export function closeRenderer(renderer) { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); }
// three.js ağacının GPU kaynakları: geometri, malzeme ve malzemenin dokuları
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    for (const m of [].concat(o.material || [])) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose?.(); }
  });
}
