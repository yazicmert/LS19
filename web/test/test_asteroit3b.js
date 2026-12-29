// Asteroid çizim kütüphanesi (js/asteroit3b/, site/lib/asteroit3b/) — cd web && node test/test_asteroit3b.js
import { register } from 'node:module'; register('./importmap_loader.mjs', import.meta.url);
import fs from 'node:fs'; import zlib from 'node:zlib';
const THREE = await import('three');
let fail = 0; const check = (ad, ok, ek = '') => { console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : ek); if (!ok) fail++; };
const oku = (p) => fs.readFileSync(new URL(p, import.meta.url)), bekle = (ms) => new Promise((r) => setTimeout(r, ms));
globalThis.document = { documentElement: { lang: 'tr' }, addEventListener() {} }; globalThis.window = { devicePixelRatio: 1 };
const M = await import('../js/asteroit3b/index.js'), { sekilOku, normaller } = await import('../js/asteroit3b/sekil.js'), S = await import('../../site/lib/asteroit3b/index.js'), { modelci } = await import('../js/temel3b/model.js');
{
  const src = ['index', 'sekil', 'yuzey'].map((d) => oku(`../js/asteroit3b/${d}.js`).toString()), D = [...src.join('\n').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
  check('sınır: dışarıya iki ad açılır; veri, arayüz ve dil modülü içe alınmaz', Object.keys(M).sort().join() === 'AsteroitGovde,NOKTA' && D.every((d) => ['three', '../temel3b/index.js', '../veriindir.js', '../israr.js', './sekil.js', './yuzey.js'].includes(d)), D.join());
  check('şekil çözücü simülatörde ve lookstar19\'da aynı', oku('../js/asteroit3b/sekil.js').equals(oku('../../site/lib/asteroit3b/sekil.js')) && !/import/.test(src[1]));
}
const idx = JSON.parse(oku('../models/ast/damit/damit.json')), gz = (n) => { const b = zlib.gunzipSync(oku(`../models/ast/damit/damit_${String(n).padStart(3, '0')}.bin.gz`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
{
  const [parca, ofset, nv, nf] = idx.m['3'], { pos, index } = sekilOku(gz(parca), ofset, nv, nf, idx.q), N = normaller(pos, index), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeVertexNormals(); const T = g.attributes.normal.array; let fark = 0;
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); for (let k = 0; k < 3; k++) fark = Math.max(fark, Math.abs(N[i + k] / l - T[i + k])); }
  check('gerçek şekil (3 Juno): normaller three.js ile aynı', fark < 1e-5 && pos.length === 3 * nv && index.length === 3 * nf, fark);
  const bayt = new Uint8Array(gz(parca), ofset, 6 * (nv + nf)), kova = S.encodeBucket([['x', new Uint8Array(6), 1, 0], ['3', bayt, nv, nf]]), m = await S.sekilCoz('3')(kova.buffer), P = new Float32Array(m.B[0].buffer);
  check('lookstar19 aynı şekli çizer (dönme ekseni +Z → +Y)', m.J.accessors[0].count === nv && P[1] === pos[2] && P[2] === -pos[1] && P[0] === pos[0] && await S.sekilCoz('yok')(kova.buffer).then(() => false, () => true));
}
{
  const sahne = new THREE.Scene(), G = new M.AsteroitGovde(sahne), yer = [500, 0, 0], ciz = (sh, ek) => G.ciz({ sh, R: sh ? sh.req_km : 5, yer, gunes: [2, 0, 0], et: 0, donme: 6, ...ek }), g = G.temsili;
  check('temsili kaya: köşeler birleşik (yüzey köşeli değil), normaller dışa bakar', g.attributes.position.count === 362 && g.index.count === 2160 && Array.from({ length: 362 }, (_, i) => [0, 1, 2].reduce((t, k) => t + g.attributes.position.array[3 * i + k] * g.attributes.normal.array[3 * i + k], 0)).every((x) => x > 0), g.attributes.position.count);
  check('şekli bilinmeyen: yakında temsili kaya, uzakta hiçbir şey', ciz(null) === true && G.kaya.visible && G.kaya.scale.x === 5 && G.gunes.value.x === 1 && ciz(null, { yer: [1e4, 0, 0] }) === false && !G.kaya.visible);
  let durum = 503, istek = []; globalThis.fetch = async (u) => { istek.push(String(u)); return durum === 200 ? new Response(oku('../' + String(u).replace(/^.*?models/, 'models'))) : new Response('x', { status: durum }); };
  G.nasa = { 433: { key: 'eros', req_km: 8.4, tex: true }, 1: { key: 'ceres', req_km: 469 } }; G.damit = idx; const J = G.sekil('3', 247, true), T = G.sekil('3', 247, false);
  check('şekil kaydı: önce NASA PDS, sonra DAMIT; ölçülmüş çap modelin ölçeğini verir, yoksa modelin kendi kalibrasyonu', G.sekil('433').key === 'eros' && J.damit && J.req_km === 123.5 && T.req_km === 124 && G.sekil('yok', 1, true) === null, `${J.req_km} ${T.req_km}`);
  ciz(J, { yer: [2100 * J.req_km, 0, 0] }); const uzak = istek.length; ciz(J, { yer: [300 * J.req_km, 0, 0] });
  check('şekil uzaktayken istenmez; inene dek temsili kaya görünür', uzak === 0 && G.sekiller.size === 1 && G.kaya.visible && G.kaya.geometry === G.temsili);
  for (let i = 0; i < 600 && !G.inmedi(J); i++) await bekle(10);
  const n = istek.length; ciz(J); check('inmeyen şekil bildirilir, bir dakika dolmadan yeniden istenmez', G.inmedi(J) && n > 0 && istek.length === n, n);
  durum = 200; G.sekiller.get(J.key).hataT -= 61e3; ciz(J); for (let i = 0; i < 200 && !G.sekiller.get(J.key).geo; i++) await bekle(10); ciz(J, { yer: [300 * J.req_km, 0, 0] });
  check('süre dolunca yeniden istenir ve çizilir', G.anahtar === J.key && G.kaya.geometry !== G.temsili && G.kaya.visible && !G.inmedi(J));
  { // ölçülmüş kutup: gövdenin +Z ekseni ekliptikte (λ, β) yönüne bakar; ekliptik → ICRF eğikliği ile
    const e = 84381.448 / 3600 * Math.PI / 180, l = J.lam * Math.PI / 180, b = J.bet * Math.PI / 180, k = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)], bek = new THREE.Vector3(k[0], k[1] * Math.cos(e) - k[2] * Math.sin(e), k[1] * Math.sin(e) + k[2] * Math.cos(e));
    const z = () => new THREE.Vector3(0, 0, 1).applyQuaternion(G.kaya.quaternion), x = () => new THREE.Vector3(1, 0, 0).applyQuaternion(G.kaya.quaternion), y0 = { yer: [300 * J.req_km, 0, 0] }; ciz(J, y0); const x0 = x();
    ciz(J, { ...y0, et: J.P * 1800 }); const yari = x().dot(x0); ciz(J, { ...y0, et: J.P * 3600 }); check('dönme ekseni ve süresi DAMIT modelinden: yarım turda ters, tam turda aynı yüz', z().distanceTo(bek) < 1e-6 && Math.abs(yari + 1) < 1e-6 && x().distanceTo(x0) < 1e-5, `${z().distanceTo(bek)} ${yari}`); }
  const doku = () => Object.assign(new THREE.Texture(), { atildi: 0 }), D = [doku(), doku()], asil = modelci.ac; let atildi = 0; D.forEach((d) => d.addEventListener('dispose', () => atildi++));
  modelci.ac = async () => { const k = new THREE.Group(); k.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: D[0], normalMap: D[1] }))); return k; };
  const E = G.sekil('433'), eskiGeo = G.kaya.geometry; let geoAtildi = false; eskiGeo.addEventListener('dispose', () => { geoAtildi = true; }); G.birak('433');
  check('başka asteroit seçilince öncekinin şekli atılır, temsili kayaya dönülür', geoAtildi && G.anahtar === null && G.kaya.geometry === G.temsili && !G.sekiller.size);
  const e = G.getir(E); await bekle(20); ciz(E); const y = G.nesne.children[0].material;
  check('dokulu şekil: sahneye eklenir, düz kaya gizlenir; doku ve kabartma gölgelendiricide', G.nesne === e.obj && e.obj.visible && !G.kaya.visible && sahne.children.includes(e.obj) && 'DOKU' in y.defines && 'KABARTMA' in y.defines && y.uniforms.gunes === G.gunes);
  G.birak(null); check('bırakılınca dokular ve malzeme GPU\'dan atılır, sahneden çıkar', atildi === 2 && !sahne.children.includes(e.obj) && G.nesne === G.kaya);
  atildi = 0; G.getir(E); G.birak(null); await bekle(20); check('inerken başka asteroit seçilirse gelen model sahneye girmez, bellekten atılır', atildi === 2 && sahne.children.length === 1); modelci.ac = asil;
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM: test_asteroit3b'); process.exit(fail ? 1 : 0);
