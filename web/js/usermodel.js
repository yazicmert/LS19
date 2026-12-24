// Kendi uydum (usersat.js): modeli çözme (GLB/STL/OBJ), ölçekleme, boyama ve fragman sahnesindeki uydu. three.js'e bağlıdır; ayrı pencerede yalnız önizleme için yüklenir.
//   Sahnede: ayrılmadan önce aracın yanına bağlı; ayrılınca aracın yörünge çerçevesinde (LVLH) Clohessy–Wiltshire göreli hareketi (ortak bozucular birbirini götürür).
import * as THREE from 'three';
import { cw, lvlh, uydumKayit, uydumPaylasilan, uydumAg, uydumAgYaz } from './usersat.js';
import { SINIR, BICIMLER } from './usersart.js';
import { modelDoku } from './modeldoku.js';

const KM = 0.001, MU_E = 398600.435507;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unt = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------------------------------------------------------------- model çözme ve sahneye hazırlama
// Dosya (kullanıcının ya da paylaşım bağlantısındaki başkasının) → çizime hazır model. Her yol buradan geçer: üçgen sınırı yüklemede de sahnede de aynıdır.
// Hatalar: 'bos', 'ucgen', 'parca', 'doku', 'dis-kaynak', çözücünün kendi hatası. Reddedilen modelin belleği bırakılır
export async function modelAl(buf, bicim) {
  return denetle(await modelCoz(buf, bicim));
}
function denetle(g) {
  const ucgen = ucgenSay(g), hata = !ucgen ? 'bos' : ucgen > SINIR.ucgen ? 'ucgen' : null;
  if (hata) { modelBirak(g); throw new Error(hata); }
  return { g, ucgen };
}
// Bu tarayıcıda saklanan model → { g, ucgen }. STEP/IGES'in üçgen ağı ilk çözümde saklanır: her fragmanda ve önizlemede yeniden üçgenlenmez (büyük montajda dakikalar)
export async function uydumModel(r) {
  if (!(BICIMLER[r.bicim] && BICIMLER[r.bicim].cad)) return modelAl(await r.dosya.arrayBuffer(), r.bicim);
  let parca = await uydumAg(r.ozet);
  if (!parca) { parca = await cadAg(await r.dosya.arrayBuffer(), r.bicim); await uydumAgYaz(r.ozet, parca); }
  return denetle(cadGrup(parca));
}
const PARCA = 20000, DOKU = 8192, DERIN = 1000;                                        // GLB: en çok çizim çağrısı, doku kenarı (piksel), düğüm derinliği
// gömülü görselin boyutu (PNG, JPEG, WebP üstbilgisi) → [en, boy] | null. Küçük bir dosya onlarca bin piksellik bir görsele açılabilir
export function gorselBoyu(u) {
  if (u.length < 30) return null;
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), im = (o) => String.fromCharCode(...u.subarray(o, o + 4));
  if (v.getUint32(0) === 0x89504e47) return [v.getUint32(16), v.getUint32(20)];
  if (im(0) === 'RIFF' && im(8) === 'WEBP') {
    if (im(12) === 'VP8X') return [1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(26, true) >>> 8)];
    if (im(12) === 'VP8L') { const b = v.getUint32(21, true); return [1 + (b & 0x3fff), 1 + ((b >>> 14) & 0x3fff)]; }
    return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
  }
  if (v.getUint16(0) !== 0xffd8) return null;
  for (let o = 2; o + 9 < u.length;) {
    if (u[o] !== 0xff) return null;
    const k = u[o + 1]; if (k === 0xff) { o++; continue; }
    if (k >= 0xc0 && k <= 0xcf && k !== 0xc4 && k !== 0xc8 && k !== 0xcc) return [v.getUint16(o + 7), v.getUint16(o + 5)];
    o += 2 + v.getUint16(o + 2);
  }
  return null;
}
// GLB'nin JSON bölümü, model çözülmeden önce. Yalnız dosyanın kendi içindeki veri kabul edilir: dış adresli tampon ya da doku, modeli açan
// herkesin tarayıcısından o adrese istek gönderirdi (paylaşılan bağlantıda izleme). Üçgen sayısı da bellek ayrılmadan önce buradan denetlenir
export function glbDenetle(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  let metin, ikili = null;
  if (n >= 20 && v.getUint32(0, true) === 0x46546c67) {
    const boy = v.getUint32(12, true);
    if (v.getUint32(16, true) !== 0x4e4f534a || 20 + boy > n) throw new Error('GLB bozuk');
    metin = new Uint8Array(buf, 20, boy); if (28 + boy <= n) ikili = new Uint8Array(buf, 28 + boy);
  } else metin = new Uint8Array(buf);                                        // GLTFLoader düz glTF JSON'unu da açar
  const j = JSON.parse(new TextDecoder().decode(metin)), dizi = (a) => (Array.isArray(a) ? a.filter(Boolean) : []);
  if ([...dizi(j.buffers), ...dizi(j.images)].some((x) => x.uri !== undefined && !/^data:/i.test(String(x.uri)))) throw new Error('dis-kaynak');
  const say = (i) => { const a = dizi(j.accessors)[i]; return a ? Number(a.count) || 0 : 0; };
  if (dizi(j.accessors).some((a) => !(a.count <= SINIR.ucgen * 3))) throw new Error('ucgen');
  const ag = dizi(j.meshes).map((m) => dizi(m.primitives).reduce((s, p) => {
    const k = say(p.indices ?? (p.attributes || {}).POSITION), mod = p.mode ?? 4; return s + (mod === 4 ? k / 3 : mod === 5 || mod === 6 ? Math.max(0, k - 2) : 0);
  }, 0));
  for (const g of dizi(j.images)) {
    const b = dizi(j.bufferViews)[g.bufferView], u = g.uri !== undefined ? veriAdresi(String(g.uri)) : b && !(b.buffer > 0) && ikili ? ikili.subarray(b.byteOffset || 0, (b.byteOffset || 0) + b.byteLength) : null, e = u && gorselBoyu(u);
    if (e && Math.max(e[0], e[1]) > DOKU) throw new Error('doku');
  }
  dugumAgaci(dizi(j.nodes));
  let top = 0, cagri = 0;
  for (const d of dizi(j.nodes)) {
    if (d.mesh === undefined) continue;
    cagri += dizi((dizi(j.meshes)[d.mesh] || {}).primitives).length;
    const ornek = ((d.extensions || {}).EXT_mesh_gpu_instancing || {}).attributes;
    top += (ag[d.mesh] || 0) * (ornek ? Math.max(0, ...Object.values(ornek).map(say)) : 1);
  }
  if (top > SINIR.ucgen) throw new Error('ucgen');
  if (cagri > PARCA) throw new Error('parca');
  return j;
}
const veriAdresi = (u) => { const m = /^data:[^,]*;base64,/i.exec(u); try { return m ? Uint8Array.from(atob(u.slice(m[0].length)), (c) => c.charCodeAt(0)) : null; } catch (e) { return null; } };
// düğümler ağaç olmalı: kendi atasına bağlanan ya da çok derin bir ağaç, yükleyicide ya da çizerken yığını taşırırdı
function dugumAgaci(nodes) {
  const durum = new Uint8Array(nodes.length);                                           // 0 görülmedi, 1 yolda, 2 bitti
  for (let k = 0; k < nodes.length; k++) {
    if (durum[k]) continue;
    const yol = [[k, 0]]; durum[k] = 1;
    while (yol.length) {
      const son = yol[yol.length - 1], c = nodes[son[0]].children, i = Array.isArray(c) && son[1] < c.length ? c[son[1]++] : -1;
      if (i === -1) { durum[son[0]] = 2; yol.pop(); continue; }
      if (!nodes[i]) continue;
      if (durum[i] === 1 || yol.length > DERIN) throw new Error('GLB bozuk');
      if (!durum[i]) { durum[i] = 1; yol.push([i, 0]); }
    }
  }
}
export async function modelCoz(buf, bicim) {
  if (BICIMLER[bicim] && BICIMLER[bicim].cad) return cadGrup(await cadAg(buf, bicim));
  if (bicim === 'glb') {
    glbDenetle(buf);
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const yonet = new THREE.LoadingManager(); yonet.setURLModifier((u) => (/^(blob|data):/i.test(u) ? u : 'data:,'));          // ikinci engel: yükleyici ağa hiç çıkmaz
    return modelDoku(isikAt((await new GLTFLoader(yonet).setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '')).scene), { gecirgen: true });
  }
  if (bicim !== 'stl' && bicim !== 'obj') throw new Error('bicim');
  const a = await agAl(buf, bicim), geo = new THREE.BufferGeometry(), renkli = !!a.renk;
  geo.setAttribute('position', new THREE.BufferAttribute(a.konum, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3)); if (renkli) geo.setAttribute('color', new THREE.BufferAttribute(a.renk, 3));
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(...a.kutu[0]), new THREE.Vector3(...a.kutu[1])); geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mat = boya(); if (renkli) { mat.vertexColors = true; mat.color.set(0xffffff); }
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat)); g.userData.boyanir = !renkli; return g;
}
// CAD çıktısının kaplaması: mat boya gibi (ortam yansıması olmadan da Güneş'te okunur). Çift yüz: CAD ağlarında yüz yönü tutarsız olabilir. c: sRGB [r, g, b] | yok
const boya = (c) => new THREE.MeshStandardMaterial({ color: c ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace) : 0xc9ccd2, metalness: 0.2, roughness: 0.55, side: THREE.DoubleSide });
// Modelin kendi ışığı ve kamerası sahneye girmez: fragmanın birimi km olduğundan modelin ışığı bütün sahneyi patlatırdı. Yerine boş düğüm konur (çocukları kalır)
function isikAt(g) {
  const at = []; g.traverse((o) => { if (o.isLight || o.isCamera) at.push(o); });
  for (const o of at) { const y = new THREE.Group(); y.position.copy(o.position); y.quaternion.copy(o.quaternion); y.scale.copy(o.scale); for (const c of [...o.children]) y.add(c); if (o.parent) o.parent.add(y); o.removeFromParent(); if (o.dispose) o.dispose(); }
  return g;
}
// STL / OBJ iş parçacığında çözülür (agwork.js); iş parçacığı açılamazsa aynı çözücü burada koşar
async function agAl(buf, bicim) {
  let w = null; const burada = async () => (await import('./agcoz.js')).agCoz(buf, bicim);
  try { w = new Worker(new URL('./agwork.js', import.meta.url), { type: 'module', name: 'ls19:ag' }); } catch (e) { return burada(); }
  try {
    const r = await new Promise((res) => { w.onmessage = (e) => res(e.data); w.onerror = w.onmessageerror = () => res(null); const k = buf.slice(0); w.postMessage({ buf: k, bicim }, [k]); });
    if (!r) return await burada();
    if (!r.ok) throw new Error(r.hata);
    return r.ag;
  } finally { w.terminate(); }
}
// STEP / IGES: ayrı iş parçacığında üçgenlenir (stepworker.js, occt-import-js) → renk başına tek ağ [{ renk, konum, normal, indis }]; parça ve yüz renkleri korunur.
// En çok 3 dakika; dönüştürücü yüklenemezse 'occt'.
export function cadAg(buf, bicim, sure = 180e3) {
  return new Promise((res, rej) => {
    let w; try { w = new Worker(new URL('./stepworker.js', import.meta.url)); } catch (e) { rej(new Error('occt')); return; }
    const t = setTimeout(() => { w.terminate(); rej(new Error('cad-sure')); }, sure);
    w.onerror = () => { clearTimeout(t); w.terminate(); rej(new Error('occt')); };
    w.onmessage = (ev) => { clearTimeout(t); w.terminate(); const r = ev.data; if (r && r.ok) res(r.parca); else rej(new Error((r && r.hata) || 'cad')); };
    const kopya = buf.slice(0); w.postMessage({ bicim, buf: kopya }, [kopya]);          // kopya aktarılır: çağıranın tamponu (özet, saklama) bozulmasın
  });
}
// ağlar → sahne nesnesi. Hiç renk yoksa boyanır (renk listesinden)
export function cadGrup(parca) {
  const g = new THREE.Group();
  for (const p of parca) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p.konum, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3)); geo.setIndex(new THREE.BufferAttribute(p.indis, 1));
    g.add(new THREE.Mesh(geo, boya(p.renk)));
  }
  g.userData.boyanir = !parca.some((p) => p.renk); return g;
}
// çizilecek üçgen sayısı: örneklenmiş ağ (InstancedMesh) her kopyasıyla sayılır
export function ucgenSay(g) {
  let n = 0;
  g.traverse((o) => { if (!o.isMesh || !o.geometry) return; const G = o.geometry; n += (G.index ? G.index.count : (G.attributes.position ? G.attributes.position.count : 0)) / 3 * (o.isInstancedMesh ? o.count : 1); });
  return Math.round(n);
}
export function modelBirak(g) {
  const doku = (t) => { t.dispose(); const d = t.source && t.source.data; if (d && typeof d.close === 'function') d.close(); };          // ImageBitmap'in belleği hemen (çöp toplayıcı beklenmez)
  g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.skeleton) o.skeleton.dispose(); const m = o.material; for (const x of Array.isArray(m) ? m : m ? [m] : []) { for (const v of Object.values(x)) if (v && v.isTexture) doku(v); x.dispose(); } });
}
// Köşelerin gerçek sınır kutusu (m, model birimi). Kutunun sekiz köşesini döndürmek dönük parçada kutuyu büyütür, model istenenden küçük çizilirdi;
// eksenlere oturan dönüşümde ikisi aynıdır, köşeler tek tek gezilmez
export function sinirKutusu(g) {
  const top = new THREE.Box3(), kutu = new THREE.Box3(), m = new THREE.Matrix4(), v = new THREE.Vector3(); g.updateWorldMatrix(true, true);
  const eksenel = (e) => [0, 1, 2].every((s) => { const a = [e[4 * s], e[4 * s + 1], e[4 * s + 2]].map(Math.abs), b = Math.max(...a); return a.filter((x) => x > 1e-9 * b).length <= 1; });
  g.traverse((o) => {
    const P = o.geometry && o.geometry.attributes.position; if (!P) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    for (let k = 0, n = o.isInstancedMesh ? o.count : 1; k < n; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      if (eksenel(m.elements) && !o.isSkinnedMesh && !o.morphTargetInfluences) top.union(kutu.copy(o.geometry.boundingBox).applyMatrix4(m));
      else for (let i = 0; i < P.count; i++) top.expandByPoint((o.isMesh && !o.isInstancedMesh ? o.getVertexPosition(i, v) : v.fromBufferAttribute(P, i)).applyMatrix4(m));
    }
  });
  return top;
}
// merkez sınır kutusunun ortasına, en uzun boyut = boy (m) olacak biçimde; birim: sahne (km) ya da metre (önizleme)
export function modelOlcekle(g, boy, birim = KM) {
  const kap = new THREE.Group(); kap.add(g);
  const box = sinirKutusu(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), m = Math.max(s.x, s.y, s.z) || 1;
  g.position.sub(c); kap.scale.setScalar((boy * birim) / m);
  return kap;
}
export function modelBoya(g, renk) {
  if (!g.userData.boyanir) return;
  g.traverse((o) => { if (o.isMesh && o.material && o.material.color) o.material.color.set(renk); });
}

// ---------------------------------------------------------------- fragman sahnesindeki uydu (cinema.js kurar, scene.js her karede yerleştirir)
export const AYRILMA = { yan: 3.4, hiz: 0.00035, radyal: -0.00005 };          // bağlı uzaklık (m, + yarı boy), ayrılma hızı (km/s), radyal bileşen (km/s)
export class UydumSahne {
  constructor(scene, kayit, model) {
    this.scene = scene; this.boy = kayit.boy; this.ad = kayit.ad;
    modelBoya(model, kayit.renk);
    this.obj = modelOlcekle(model, kayit.boy); this.obj.name = 'uydum'; this.obj.visible = false;
    scene.add(this.obj); this.ayr = null; this.pos = null; this.cer = null;
  }
  // tD: ayrılma anı (s); tSon: bu andan sonra (Ay'a transfer yakışı) yok — yakıştan sonra göreli hareket geçersiz.
  // Konum o karenin araç durumundan hesaplanır (kamera da aynı kare için çağırır: bir kare gecikme olmaz) → { p (ICRF km), cer (LVLH), q } | null
  konum(x, info, attQ, tD, tSon) {
    const t = x.t; if (!(t < tSon) || !attQ) return null;
    const cer = lvlh(x.r, x.v), veh = info.vehPos;
    const yan = (AYRILMA.yan + this.boy / 2) * KM, gx = new THREE.Vector3(1, 0, 0).applyQuaternion(attQ), bagli = [veh[0] + gx.x * yan, veh[1] + gx.y * yan, veh[2] + gx.z * yan];
    if (t < tD) { this.ayr = null; return { p: bagli, cer, q: attQ }; }           // ayrılmadı (ya da geri sarıldı)
    if (!this.ayr) {                                                              // tD'de bağlı konumdan, yana doğru hafif itişle (ilk çizilen kare daha geç olsa da: önizleme, sarma)
      const d = sub(bagli, veh), r0 = [dot(d, cer.R), dot(d, cer.S), dot(d, cer.W)], u = unt(r0);
      this.ayr = { t0: tD, r0, v0: [u[0] * AYRILMA.hiz + AYRILMA.radyal, u[1] * AYRILMA.hiz, u[2] * AYRILMA.hiz], n: Math.sqrt(MU_E / Math.hypot(...x.r) ** 3), q: attQ.clone() };
    }
    const A = this.ayr, q = cw(A.n, t - A.t0, A.r0, A.v0);
    const p = [0, 1, 2].map((i) => veh[i] + q[0] * cer.R[i] + q[1] * cer.S[i] + q[2] * cer.W[i]);
    return { p, cer, q: A.q };                                                    // ayrıldıktan sonra yönelim sabit (tork yok)
  }
  yerlestir(x, info, rel, attQ, tD, tSon) {
    const k = this.konum(x, info, attQ, tD, tSon); this.pos = k ? k.p : null; this.cer = k ? k.cer : null;
    if (!k) { this.obj.visible = false; return; }
    rel(k.p, this.obj.position); this.obj.quaternion.copy(k.q); this.obj.visible = true;
  }
  kaldir() { this.scene.remove(this.obj); modelBirak(this.obj); this.obj = null; }
}
// kayıttan sahne nesnesi (fragman başlarken); model çözülemezse null
// paylaşım bağlantısıyla gelen uydu (usersat.js uydumPaylasilan) önceliklidir: model arşivdeki adresten indirilir
export async function uydumSahneKur(scene) {
  const p = uydumPaylasilan();
  try {
    if (p) return new UydumSahne(scene, p, (await modelAl(await modelIndir(p.url), p.bicim)).g);
    const r = await uydumKayit(); if (!r || !r.dosya) return null;
    return new UydumSahne(scene, r, (await uydumModel(r)).g);
  } catch (e) { console.warn('uydum:', e); return null; }
}
// Paylaşılan model: boyut sınırı indirirken denetlenir (sunucunun bildirdiği uzunluğa güvenilmez); fragman bunu beklediği için en çok 'sure' ms
export async function modelIndir(url, sure = 60e3) {
  const res = await fetch(url, { signal: AbortSignal.timeout(sure), credentials: 'omit' }); if (!res.ok) throw new Error('HTTP ' + res.status);
  if (Number(res.headers.get('content-length') || 0) > SINIR.bayt) throw new Error('boyut');
  const r = res.body.getReader(), parca = []; let top = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; top += value.length; if (top > SINIR.bayt) { r.cancel().catch(() => {}); throw new Error('boyut'); } parca.push(value); }
  return new Blob(parca).arrayBuffer();
}
