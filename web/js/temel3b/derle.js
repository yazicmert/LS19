// Gölgelendirici programlarını ilk çizimden önce hazırlama. KHR_parallel_shader_compile varsa ana iş parçacığını tutmaz; yoksa eşzamanlı derlenir.
import * as THREE from 'three';

const enCok10sn = (p) => Promise.race([p, new Promise((res) => setTimeout(res, 10000))]);          // takılırsa ilk çizimde derlenir
// nesnenin yerine geçen geçici çizim: aynı geometri, malzeme ve gölge durumu (program aynı olsun); çizgi ve grup için null
function vekil(o) {
  let p = null;
  if (o.isInstancedMesh) p = new THREE.InstancedMesh(o.geometry, o.material, 1);
  else if (o.isPoints) p = new THREE.Points(o.geometry, o.material);
  else if (o.isMesh) p = new THREE.Mesh(o.geometry, o.material);
  else if (o.isSprite) p = new THREE.Sprite(o.material);
  if (p) { p.receiveShadow = o.receiveShadow; p.castShadow = o.castShadow; }
  return p;
}
const gorunmezMesh = (mat) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1e-6, 1e-6), mat); o.frustumCulled = false; return o; };
// hedef: ışıkların ve sisin alındığı sahne (three r170: compile(nesneSahnesi, kamera, hedefSahne)); kök kendisiyse null
async function derle(r, kok, camera, hedef) {
  if (r.extensions.has('KHR_parallel_shader_compile')) await enCok10sn(r.compileAsync(kok, camera, hedef));
  else r.compile(kok, camera, hedef);                                     // eklenti yokken compileAsync uyarı basardı
}

// Bütün sahne. ek: sahnede henüz nesnesi olmayan malzemeler; derleme boyunca görünmez boyutta bir meshle sahnededirler ve atılmazlar (program önbellekte kalır).
// Eşzamanlı hata denetimi paralel derlemeyi engeller: derleme sırasında kapatılır, sonra bağlama durumu toplu denetlenir.
export async function sahneDerle(r, scene, camera, ek = []) {
  const gl = r.getContext(), was = r.debug.checkShaderErrors, gecici = ek.map(gorunmezMesh);
  for (const o of gecici) scene.add(o);
  try {
    r.debug.checkShaderErrors = false;
    await derle(r, scene, camera, null);
  } catch (e) { /* ilk çizimde derlenir */ } finally { r.debug.checkShaderErrors = was;
    for (const o of gecici) { scene.remove(o); o.geometry.dispose(); }
  }
  for (const p of r.info.programs || []) {
    if (p.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('Gölgelendirici bağlanamadı:', gl.getProgramInfoLog(p.program));
  }
}
// Sonradan eklenen katmanlar: aynı geometri ve malzemeyle vekiller geçici bir sahneye konur ve yalnız onlar derlenir. Bütün sahne derlenseydi bu görünümde hiç
// çizilmeyen nesnelerin programları da derlenirdi. Hata denetimi ilk kullanımda yapılır (checkShaderErrors).
export async function katmanDerle(r, kokler, scene, camera) {
  const tmp = new THREE.Scene(), ekle = (o) => { const p = o.material && o.geometry && !o.isSprite ? vekil(o) : null; if (p) tmp.add(p); };
  for (const k of kokler) if (k) k.traverse(ekle);
  if (!tmp.children.length) return;
  try { await derle(r, tmp, camera, scene); } catch (e) { /* ilk çizimde derlenir */ }
}
// Gizli nesnelerin ilk çizimi: vekilleri asıl sahnenin ışıklarıyla tuvalin tek pikseline çizilir, sahnenin geri kalanı o an gizlenir. Dönen: çizilen nesne sayısı
export function gizliyiCiz(r, kokler, scene, camera) {
  const vekiller = [], gizli = (o) => { for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) return true; return false; };
  const ekle = (o) => {
    const p = o.material && gizli(o) && !o.isSkinnedMesh ? vekil(o) : null;
    if (p) { p.frustumCulled = false; vekiller.push(p); }
  };
  for (const k of kokler) k.traverse(ekle);
  if (!vekiller.length) return 0;
  const hid = scene.children.filter((c) => !c.isLight && c.visible);
  for (const c of hid) c.visible = false;
  scene.add(...vekiller);
  try {
    r.setScissorTest(true); r.setScissor(0, 0, 1, 1); r.render(scene, camera);
  } catch (e) { /* ilk görünüşte çizilir */ } finally {
    r.setScissorTest(false); scene.remove(...vekiller);
    for (const c of hid) c.visible = true;
    for (const p of vekiller) if (p.isInstancedMesh) p.dispose();
  }
  return vekiller.length;
}
