// Kalkış sahnesinin 3B düzeni: gerçek GLB dosyaları ve çizilen roketler (three, Node'da; dokusuz). Çalıştırma: node web/test/test_kalkis3b.js
//  1) Mobile Launcher: roket ekseni modelin orijininde mi (alev açıklığı, SRB destek ayakları, servis direkleri), kule kuzeyde mi, SLS'in iticileri ayaklara oturuyor mu
//  2) ekip erişim kolu geri çekilir: kalkış yolunda (roketin en geniş kesiti) hiçbir köşe kalmaz
//  3) gövdenin yuvarlanma açısı: rampanın sağ açıklığı ne olursa olsun yan iticiler doğu–batı (quatZto'nun bağımsız kurulmuş karşılığıyla)
//  4) Saturn V: kaçış kulesi ayrı parça, kademe kesmeleri modelin silindir/koni sınırlarında; yayımlanmış uçuş olayları
//  5) çizilen roketlerin boyu, çapı ve motor sayısı yayımlanmış değerlerle
import fs from 'node:fs';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const PM = await import('../js/padmodels.js'), RM = await import('../js/rocketmodels.js'), { ROCKETS } = await import('../js/rockets.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };

// GLB → three sahnesi; dokular atılır (Node'da görüntü çözücü yok)
async function glb(ad) {
  const b = fs.readFileSync(new URL(`../models/rockets/${ad}.glb`, import.meta.url)), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  delete j.images; delete j.textures; delete j.samplers; for (const m of j.materials || []) { delete m.pbrMetallicRoughness; delete m.normalTexture; delete m.emissiveTexture; delete m.occlusionTexture; delete m.extensions; }
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].filter((e) => e !== 'EXT_texture_webp');
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]);
  const rest = b.subarray(20 + jl), h = Buffer.alloc(20); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + t.length + rest.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
  const out = Buffer.concat([h, t, rest]);
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length), '')).scene;
}
// köşeler (dünya); f: ağ süzgeci
const verts = (root, f = () => true) => { root.updateMatrixWorld(true); const out = [], v = new THREE.Vector3(); root.traverse((o) => { if (!o.isMesh || !f(o)) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld); out.push([v.x, v.y, v.z]); } }); return out; };
const lim = (V, k) => V.reduce(([a, b], p) => [Math.min(a, p[k]), Math.max(b, p[k])], [Infinity, -Infinity]);
const partOf = (o) => { for (let p = o; p; p = p.parent) if (p.userData.part) return p.userData.part; return null; };

// 1–2) Mobile Launcher
{
  const m = await glb('ml'), v0 = verts(m), ayak = v0.filter(([x, y, z]) => Math.abs(x) < 4.8 && Math.abs(z) > 2.5 && Math.abs(z) < 9.4 && y > 15 && y < 16);
  const [ax0, ax1] = lim(ayak, 0), [az0, az1] = lim(ayak, 2), tepe = lim(ayak, 1)[1];
  check('ml.glb: SRB destek ayakları orijine göre bakışımlı (roket ekseni modelin orijini)', ayak.length > 100 && Math.abs(ax0 + ax1) < 0.1 && Math.abs(az0 + az1) < 0.1, `x ${ax0.toFixed(2)}…${ax1.toFixed(2)}, z ${az0.toFixed(2)}…${az1.toFixed(2)} m, tepe ${tepe.toFixed(2)} m`);
  const once = v0.filter(([x, y, z]) => y > 20 && Math.hypot(x, z) < 4.2).length, n = PM.foldArm(THREE, m);
  m.rotation.y = PM.ML.rotY; const V = verts(m), kule = V.filter((p) => p[1] > 40), son = V.filter(([x, y, z]) => y > 24 && Math.abs(x) < 9.2 && Math.abs(z) < 4.3).length;
  check('ekip erişim kolu geri çekilir: roketin (çekirdek + iki itici) yükseliş yolunda köşe kalmaz', n > 300 && once > 100 && son === 0 && V.length === v0.length, `${n} köşe döndürüldü; eksene 4,2 m'den yakın ${once} → ${son}`);
  const [kz0, kz1] = lim(kule, 2), [y0, y1] = lim(V, 1);
  check('Mobile Launcher: kule roketin kuzeyinde (−z), ayaklar zeminde, tepe 116 m', kz1 < -9 && kz0 < -25 && Math.abs(y0) < 0.05 && Math.abs(y1 - 116) < 0.5, `kule z ${kz0.toFixed(1)}…${kz1.toFixed(1)} m, y ${y0.toFixed(2)}…${y1.toFixed(1)} m`);
  // SLS iticileri: etek dibi ayakların tepesinde, itici ekseni ayak kümesinin üstünde (doğu–batı)
  const srb = verts(RM.makeLaunchVehicle('sls'), (o) => partOf(o) === 'booster').filter((p) => p[0] > 0), etek = Math.min(...srb.filter(([x, , z]) => Math.hypot(x - 6.505, z) > 1.5).map((p) => p[1])), ex = lim(srb, 0);
  const ay = V.filter(([x, y, z]) => x > 2.5 && x < 9.4 && Math.abs(z) < 4.8 && y > 15 && y < 16), ayx = lim(ay, 0);
  check('SLS: SRB eteği destek ayaklarının üstünde (≤ 0,15 m), itici ayakların üstüne düşer', Math.abs(PM.ML.taban + etek - tepe) < 0.15 && ayx[0] > ex[0] - 0.3 && ayx[1] < ex[1] + 0.3, `etek ${(PM.ML.taban + etek).toFixed(2)} m, ayak ${tepe.toFixed(2)} m; itici x ${ex.map((q) => q.toFixed(1)).join('…')}, ayaklar ${ayx.map((q) => q.toFixed(1)).join('…')} m`);
}
// 3) yuvarlanma: q (z → dikey, en kısa dönüş) · Rx(90°) · Ry(roll) modelin +x'ini doğuya, +y'sini dikeye, +z'sini güneye getirir
{
  let en = 0, ham = 0;
  for (const lat of [-31, 5.2, 28.6, 45.9]) for (let ra = 0; ra < 360; ra += 15) {
    const f = lat * Math.PI / 180, l = ra * Math.PI / 180, up = new THREE.Vector3(Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)), east = new THREE.Vector3(-Math.sin(l), Math.cos(l), 0), south = east.clone().cross(up);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), up), M = (r) => { const o = new THREE.Object3D(); o.rotation.set(Math.PI / 2, r, 0); return (v) => v.applyQuaternion(o.quaternion).applyQuaternion(q); };
    const a = M(PM.padRoll(up.toArray())), b = M(0);
    en = Math.max(en, a(new THREE.Vector3(1, 0, 0)).distanceTo(east), a(new THREE.Vector3(0, 1, 0)).distanceTo(up), a(new THREE.Vector3(0, 0, 1)).distanceTo(south)); ham = Math.max(ham, b(new THREE.Vector3(1, 0, 0)).angleTo(east) * 180 / Math.PI);
  }
  check('gövde rampada doğu–batı hizalı (4 enlem × 24 sağ açıklık)', en < 1e-9 && ham > 170, `en büyük sapma ${en.toExponential(1)}; düzeltmesiz ${ham.toFixed(0)}°'ye dek`);
}
// 4) Saturn V
{
  const m = await glb('saturnv'), n0 = verts(m).length, n = RM.splitAbove(m, RM.LAS_Y, 'las'), las = verts(m, (o) => partOf(o) === 'las'), alt = verts(m, (o) => partOf(o) !== 'las');
  const [l0, l1] = lim(las, 1), aTop = lim(alt, 1)[1];
  check('Saturn V kaçış kulesi ayrı parça (tepe 110,6 m); üçgen kaybı yok, kapsül kalır', n > 100 && las.length + alt.length === n0 && Math.abs(l1 - 110.6) < 0.1 && l0 >= RM.LAS_Y && aTop < 101.5, `${n} üçgen, y ${l0.toFixed(1)}…${l1.toFixed(1)} m; kalan ${aTop.toFixed(1)} m`);
  const ev = ROCKETS.SATURN_V.ascent.events, cut = ev.find((e) => e.name === 'S-II ayrıldı').cut, r = (y0, y1) => Math.max(...alt.filter((p) => p[1] >= y0 && p[1] <= y1).map((p) => Math.hypot(p[0], p[2])));
  check('S-II/S-IVB kesmesi: konik ara kademe S-II\'de kalır, S-IVB silindiri kesmenin üstünde başlar', r(cut - 3.2, cut - 0.2) > 4.2 && r(cut, cut + 3) < 3.7, `kesme ${cut} m; altında r ≤ ${r(cut - 3.2, cut - 0.2).toFixed(2)}, üstünde r ≤ ${r(cut, cut + 3).toFixed(2)} m`);
  check('Saturn V olayları: kaçış kulesi T+3:18 (S-IC ayrılmasından sonra)', ev.map((e) => e.t).join() === '162,198,549' && ev[1].part === 'las');
}
{
  const ev = ROCKETS.VULCAN.ascent.events, t = (f) => ev.find(f).t;
  check('Vulcan (ULA Cert-1): iticiler T+1:50, ayrılma T+5:05, kaporta ayrılmadan SONRA T+5:23', t((e) => e.part === 'booster') === 110 && t((e) => e.cut) === 305 && t((e) => e.part === 'fairing') === 323);
}
// 5) çizilen roketler: boy, genişlik (yayımlanmış, m)
for (const [k, boy, en] of [['f9', 70, null], ['fh', 70, 12.2], ['sls', 98.1, null], ['vulcan', 61.6, null]]) {
  const V = verts(RM.makeLaunchVehicle(k)), h = lim(V, 1), core = lim(verts(RM.makeLaunchVehicle(k)).filter((p) => p[1] > 41.16 && p[1] < 47.5), 0);
  check(`${k}: boy ${boy} m${en ? `, genişlik ${en} m` : ''}`, Math.abs(h[1] - Math.max(0, h[0]) - boy) < 0.7 && (!en || Math.abs(core[1] - core[0] - en) < 0.3), `${(h[1] - Math.max(0, h[0])).toFixed(1)} m${en ? `, ${(core[1] - core[0]).toFixed(2)} m` : ''}`);
}
{ // Saturn V modeli inmezse: yedek gövde ölçeklenir, son kesmenin üstünde gövde kalır; atmosfer kabuğu gök kubbesinin altında çizilir
  const src = fs.readFileSync(new URL('../js/ascentview.js', import.meta.url), 'utf8'), m = /template\.scale\.set\(5\.03 \/ 1\.7, 110\.6 \/ (\d+)/.exec(src), g = RM.makeLaunchVehicle('generic'), h = lim(verts(g), 1);
  check('Saturn V yedek gövdesi Saturn V boyunda (kademe kesmeleri gövdenin içinde)', g.userData.yedek === true && m && Math.abs(h[1] * 110.6 / +m[1] - 110.6) < 0.5 && ROCKETS.SATURN_V.ascent.events.every((e) => !(e.cut > 100)), `${h[1].toFixed(1)} m → 110,6 m`);
  const fx = fs.readFileSync(new URL('../js/fx.js', import.meta.url), 'utf8');
  check('alev rampada zeminde kesilir (zemin görüntüsü gelmeden de zeminin altına uzanmaz), uçuşta kesilmez', /1\.0 - smoothstep\(0\.8 \* yer, yer, s\)/.test(fx) && /yer: \{ value: 1e3 \}/.test(fx) && /yer\.value = o\.h < 0\.5 \? .*o\.h \* 1000 \+ o\.cut \+ A\.taban.* : 1e3;/.test(src));
  const sc = fs.readFileSync(new URL('../js/scene.js', import.meta.url), 'utf8');
  check('kalkışta atmosfer kabuğu gök kubbesinden önce çizilir (ufukta koyu şerit yok)', /this\.atm\.renderOrder = this\.asc && [^;]*BackSide \? -10 : 0/.test(sc) && /sky\.renderOrder = -9/.test(src));
}
// rampa yüzeyi: roket tabanı sekizgenin üstünde (motorlar betona gömülmez)
for (const k of ['LC-39A', 'SLC-40', 'SLC-41', 'generic']) {
  const B = PM.buildPad(THREE, mergeGeometries, k), v = verts(B.group, (o) => o.userData.kind === 'base' && !!o.geometry.index), up = lim(v, 1)[1];
  check(`${k}: rampa yüzeyi roket tabanıyla aynı düzeyde`, B.top > 0.4 && up - B.top >= 0 && up - B.top < 0.06, `yüzey ${B.top} m, en yüksek ${up.toFixed(2)} m`);
}
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
