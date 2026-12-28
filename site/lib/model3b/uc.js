// Yüklenmiş modeli (glb.js) three.js ağacına çevirir: düğüm sırası, adlar, dönüşümler ve extras (userData) GLTFLoader'ın kurduğuyla aynıdır; sahneyi, derinliği ve
// ışığı gezegenlerle paylaşan modeller bununla çizilir. Dizi ve dokular kopyalanmaz. Işık geçirgenliği okunmaz: dosyalardaki değer dışa aktarıcı artığı (VAB'ın
// üç malzemesi tam geçirgen), sitenin hiçbir modelinde gerçek cam yok. THREE dışarıdan verilir (iki ürünün three sürümü ayrı). Sınama: test_model3b.js.
import { dizi, dokuKaynagi, dokulu } from './glb.js';

const AD = { POSITION: 'position', NORMAL: 'normal', TANGENT: 'tangent', TEXCOORD_0: 'uv', COLOR_0: 'color' };
const renk = (THREE, [r, g, b]) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
// kırılma, yansıma rengi, vernik ve kadife parlaklığı uzantıları (yoksa null: sade yüzey daha ucuz çizilir)
function parlaklik(THREE, { KHR_materials_specular: s, KHR_materials_ior: k, KHR_materials_clearcoat: v, KHR_materials_sheen: d }) {
  if (!s && !k && !v && !d) return null;
  return { ior: k?.ior ?? 1.5, specularIntensity: s?.specularFactor ?? 1, specularColor: renk(THREE, s?.specularColorFactor || [1, 1, 1]), clearcoat: v?.clearcoatFactor || 0, clearcoatRoughness: v?.clearcoatRoughnessFactor || 0,
    sheen: d ? 1 : 0, sheenColor: renk(THREE, d?.sheenColorFactor || [0, 0, 0]), sheenRoughness: d?.sheenRoughnessFactor || 0 };
}
function malzemeKur(THREE, g, doku, { teget, duz, renkli }) {
  const b = g.pbrMetallicRoughness || {}, taban = b.baseColorFactor || [1, 1, 1, 1], ek = parlaklik(THREE, g.extensions || {}), yuzey = doku(b.metallicRoughnessTexture);
  const M = new (ek ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    name: g.name || '', color: renk(THREE, taban), map: doku(b.baseColorTexture, true), metalness: b.metallicFactor ?? 1, roughness: b.roughnessFactor ?? 1, metalnessMap: yuzey, roughnessMap: yuzey,
    normalMap: doku(g.normalTexture), emissive: renk(THREE, g.emissiveFactor || [0, 0, 0]), side: g.doubleSided ? THREE.DoubleSide : THREE.FrontSide, flatShading: duz, vertexColors: renkli, ...ek });
  if (M.normalMap) M.normalScale.setScalar(g.normalTexture.scale ?? 1); if (M.normalMap && !teget) M.normalScale.y *= -1;                // teğeti türevden bulunan yüzeyde y ters
  if (g.alphaMode === 'BLEND') { M.transparent = true; M.depthWrite = false; M.opacity = taban[3]; }
  Object.assign(M.userData, g.extras); return M;
}
export function ucAgaci(THREE, m) {
  const { J } = m, tek = new Map(), bir = (ad, kur) => { if (!tek.has(ad)) tek.set(ad, kur()); return tek.get(ad); };      // ortak ağ, doku ve malzeme bir kez kurulur
  const nitelik = (i) => bir(`n${i}`, () => {
    const a = dizi(m, i); if (a.adim === a.boyut) return new THREE.BufferAttribute(a.dizi.subarray(a.ofset, a.ofset + a.adet * a.boyut), a.boyut, a.normal);
    return new THREE.InterleavedBufferAttribute(bir(`b${J.accessors[i].bufferView},${a.tur}`, () => new THREE.InterleavedBuffer(a.dizi, a.adim)), a.boyut, a.ofset, a.normal);
  });
  const doku = (t, renkli) => (t ? bir(`d${JSON.stringify(t)}${renkli}`, () => {
    const g = m.G[dokuKaynagi(J, t)]; if (!g) return null;
    const d = new THREE.Texture(g), s = (J.samplers || [])[J.textures[t.index].sampler] || {}, x = (t.extensions || {}).KHR_texture_transform || {};
    d.flipY = false; d.wrapS = d.wrapT = THREE.RepeatWrapping; if (renkli) d.colorSpace = THREE.SRGBColorSpace; if (s.magFilter === 9728) d.magFilter = THREE.NearestFilter; if (s.minFilter === 9728) d.minFilter = THREE.NearestFilter;
    if (x.offset) d.offset.fromArray(x.offset); if (x.scale) d.repeat.fromArray(x.scale); d.needsUpdate = true; return d;
  }) : null);
  const malzeme = (i, p) => {
    const teget = p.attributes.TANGENT !== undefined, duz = p.attributes.NORMAL === undefined, renkli = p.attributes.COLOR_0 !== undefined;
    return bir(`m${i},${teget},${renkli},${duz}`, () => malzemeKur(THREE, (J.materials || [])[i] || {}, doku, { teget, duz, renkli }));
  };
  for (const p of J.meshes.flatMap((g) => g.primitives).sort((a, b) => dokulu(J, a.material) - dokulu(J, b.material))) malzeme(p.material, p);         // three aynı derinlikte malzemenin kuruluş sırasına göre çizer
  const parca = (p) => {
    const g = bir(`g${JSON.stringify([p.attributes, p.indices])}`, () => { const y = new THREE.BufferGeometry(); for (const [ad, i] of Object.entries(p.attributes)) if (AD[ad]) y.setAttribute(AD[ad], nitelik(i)); if (p.indices !== undefined) y.setIndex(nitelik(p.indices)); return y; });
    return new THREE.Mesh(g, malzeme(p.material, p));
  };
  const adlar = new Map(), tekAd = (ad) => { const a = THREE.PropertyBinding.sanitizeNodeName(ad || ''), n = adlar.get(a); adlar.set(a, (n ?? -1) + 1); return n === undefined ? a : `${a}_${n + 1}`; };
  const s = J.scenes[J.scene || 0], ad = [], kok = new THREE.Group(); if (s.name) kok.name = tekAd(s.name); Object.assign(kok.userData, s.extras);
  const adla = (i) => { const d = J.nodes[i]; if (d.name) ad[i] = tekAd(d.name); (d.children || []).forEach(adla); }; s.nodes.forEach(adla);                       // önce düğümler, sonra ağlar: aynı adlı ağ düğümün adını almasın
  const dugum = (i) => {
    const d = J.nodes[i], ag = d.mesh !== undefined && J.meshes[d.mesh], P = ag ? ag.primitives.map(parca) : [], o = P.length === 1 ? P[0] : P.length ? new THREE.Group() : new THREE.Object3D();
    for (const q of P) { q.name = tekAd(ag.name || `mesh_${d.mesh}`); Object.assign(q.userData, ag.extras); if (q !== o) o.add(q); }
    if (ad[i]) { o.name = ad[i]; o.userData.name = d.name; } Object.assign(o.userData, d.extras);
    if (d.matrix) o.applyMatrix4(new THREE.Matrix4().fromArray(d.matrix)); if (d.translation) o.position.fromArray(d.translation); if (d.rotation) o.quaternion.fromArray(d.rotation); if (d.scale) o.scale.fromArray(d.scale);
    for (const c of d.children || []) o.add(dugum(c)); return o;
  };
  for (const i of s.nodes) kok.add(dugum(i)); kok.updateMatrixWorld(); return kok;
}
