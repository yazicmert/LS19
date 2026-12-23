// Kendi uydum (usersat.js): modeli çözme (GLB/STL/OBJ), ölçekleme, boyama ve fragman sahnesindeki uydu. three.js'e bağlıdır; ayrı pencerede yalnız önizleme için yüklenir.
//   Sahnede: ayrılmadan önce aracın yanına bağlı; ayrılınca aracın yörünge çerçevesinde (LVLH) Clohessy–Wiltshire göreli hareketi (ortak bozucular birbirini götürür).
import * as THREE from 'three';
import { cw, lvlh, uydumKayit, uydumPaylasilan } from './usersat.js';
import { SINIR, BICIMLER } from './usersart.js';
import { modelDoku } from './modeldoku.js';

const KM = 0.001, MU_E = 398600.435507;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unt = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------------------------------------------------------------- model çözme ve sahneye hazırlama
// Dosya (kullanıcının ya da paylaşım bağlantısındaki başkasının) → çizime hazır model. Her yol buradan geçer: üçgen sınırı yüklemede de sahnede de aynıdır.
// Hatalar: 'bos', 'ucgen', 'dis-kaynak', çözücünün kendi hatası. Reddedilen modelin belleği bırakılır
export async function modelAl(buf, bicim) {
  const g = await modelCoz(buf, bicim), ucgen = ucgenSay(g), hata = !ucgen ? 'bos' : ucgen > SINIR.ucgen ? 'ucgen' : null;
  if (hata) { modelBirak(g); throw new Error(hata); }
  return { g, ucgen };
}
// GLB'nin JSON bölümü, model çözülmeden önce. Yalnız dosyanın kendi içindeki veri kabul edilir: dış adresli tampon ya da doku, modeli açan
// herkesin tarayıcısından o adrese istek gönderirdi (paylaşılan bağlantıda izleme). Üçgen sayısı da bellek ayrılmadan önce buradan denetlenir
export function glbDenetle(buf) {
  const v = new DataView(buf), n = buf.byteLength;
  let metin;
  if (n >= 20 && v.getUint32(0, true) === 0x46546c67) {
    const boy = v.getUint32(12, true);
    if (v.getUint32(16, true) !== 0x4e4f534a || 20 + boy > n) throw new Error('GLB bozuk');
    metin = new Uint8Array(buf, 20, boy);
  } else metin = new Uint8Array(buf);                                        // GLTFLoader düz glTF JSON'unu da açar
  const j = JSON.parse(new TextDecoder().decode(metin)), dizi = (a) => (Array.isArray(a) ? a.filter(Boolean) : []);
  if ([...dizi(j.buffers), ...dizi(j.images)].some((x) => x.uri !== undefined && !/^data:/i.test(String(x.uri)))) throw new Error('dis-kaynak');
  const say = (i) => { const a = dizi(j.accessors)[i]; return a ? Number(a.count) || 0 : 0; };
  if (dizi(j.accessors).some((a) => !(a.count <= SINIR.ucgen * 3))) throw new Error('ucgen');
  const ag = dizi(j.meshes).map((m) => dizi(m.primitives).reduce((s, p) => {
    const k = say(p.indices ?? (p.attributes || {}).POSITION), mod = p.mode ?? 4; return s + (mod === 4 ? k / 3 : mod === 5 || mod === 6 ? Math.max(0, k - 2) : 0);
  }, 0));
  let top = 0;
  for (const d of dizi(j.nodes)) {
    if (d.mesh === undefined) continue;
    const ornek = ((d.extensions || {}).EXT_mesh_gpu_instancing || {}).attributes;
    top += (ag[d.mesh] || 0) * (ornek ? Math.max(0, ...Object.values(ornek).map(say)) : 1);
  }
  if (top > SINIR.ucgen) throw new Error('ucgen');
  return j;
}
export async function modelCoz(buf, bicim) {
  if (BICIMLER[bicim] && BICIMLER[bicim].cad) return cadCoz(buf, bicim);
  if (bicim === 'glb') {
    glbDenetle(buf);
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    const yonet = new THREE.LoadingManager(); yonet.setURLModifier((u) => (/^(blob|data):/i.test(u) ? u : 'data:,'));          // ikinci engel: yükleyici ağa hiç çıkmaz
    return modelDoku((await new GLTFLoader(yonet).setMeshoptDecoder(MeshoptDecoder).parseAsync(buf, '')).scene);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.2, roughness: 0.55, side: THREE.DoubleSide });   // çift yüz: CAD ağlarında yüz yönü tutarsız olabilir          // CAD çıktısı renksiz: mat boya gibi (ortam yansıması olmadan da Güneş'te okunur)
  if (bicim === 'stl') {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
    const geo = new STLLoader().parse(buf); geo.computeVertexNormals();          // dosyadaki yüz normalleri çoğu CAD çıktısında sıfır ya da yanlış: geometriden
    if (geo.hasColors) { mat.vertexColors = true; mat.color.set(0xffffff); }
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat)); g.userData.boyanir = !geo.hasColors; return g;
  }
  if (bicim === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    const g = new OBJLoader().parse(new TextDecoder().decode(buf));
    // köşe renkli OBJ ("v x y z r g b": tarama ve ağ düzenleme çıktıları): renk dosyadan, boyanmaz. Doku/MTL ayrı dosyadadır, tek dosya yüklemede gelmez
    const renkli = mat.clone(); renkli.vertexColors = true; renkli.color.set(0xffffff); let renk = false;
    g.traverse((o) => {
      if (!o.isMesh) { if (o.isLine || o.isPoints) o.visible = false; return; }
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      const c = o.geometry.attributes.color; o.material = c ? renkli : mat; if (!c) return;
      renk = true; for (let i = 0; i < c.array.length; i++) if (!Number.isFinite(c.array[i])) c.array[i] = 1;          // renksiz köşeler beyaz (yükleyici tanımsız bırakır)
    });
    g.userData.boyanir = !renk; return g;
  }
  throw new Error('bicim');
}
// STEP / IGES: ayrı iş parçacığında üçgenlenir (stepworker.js, occt-import-js). Montaj renkleri korunur: parça rengi ya da yüz rengi (BREP yüz aralıkları → malzeme grupları).
// Hiç renk yoksa boyanır (renk listesinden). En çok 3 dakika; dönüştürücü yüklenemezse 'occt'.
export function cadCoz(buf, bicim, sure = 180e3) {
  return new Promise((res, rej) => {
    let w; try { w = new Worker(new URL('./stepworker.js', import.meta.url)); } catch (e) { rej(new Error('occt')); return; }
    const t = setTimeout(() => { w.terminate(); rej(new Error('cad-sure')); }, sure);
    w.onerror = () => { clearTimeout(t); w.terminate(); rej(new Error('occt')); };
    w.onmessage = (ev) => {
      clearTimeout(t); w.terminate(); const r = ev.data;
      if (!r || !r.ok) { rej(new Error((r && r.hata) || 'cad')); return; }
      const g = new THREE.Group(); let renkli = false;
      const mat = (c) => new THREE.MeshStandardMaterial({ color: c ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace) : 0xc9ccd2, metalness: 0.2, roughness: 0.55, side: THREE.DoubleSide });
      for (const m of r.meshes) {
        if (!m.indis.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(m.konum, 3)); geo.setIndex(new THREE.BufferAttribute(m.indis, 1));
        if (m.normal && m.normal.length === m.konum.length) geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3)); else geo.computeVertexNormals();
        let malzeme = mat(m.renk);
        if (m.yuzler.length) {                                                    // yüz renkleri: üçgen aralıkları ayrı malzeme grupları
          const mats = [malzeme], ix = new Map(); let son = 0;
          const ekle = (a, b, k) => { if (b > a) geo.addGroup(a * 3, (b - a) * 3, k); };
          for (const f of [...m.yuzler].sort((a, b) => a.ilk - b.ilk)) {
            const key = f.renk.join(','); if (!ix.has(key)) { ix.set(key, mats.length); mats.push(mat(f.renk)); }
            ekle(son, f.ilk, 0); ekle(f.ilk, f.son + 1, ix.get(key)); son = f.son + 1;
          }
          ekle(son, m.indis.length / 3, 0); malzeme = mats; renkli = true;
        }
        if (m.renk) renkli = true;
        const mesh = new THREE.Mesh(geo, malzeme); mesh.name = m.ad; g.add(mesh);
      }
      g.userData.boyanir = !renkli; res(g);
    };
    const kopya = buf.slice(0); w.postMessage({ bicim, buf: kopya }, [kopya]);          // kopya aktarılır: çağıranın tamponu (özet, saklama) bozulmasın
  });
}
// çizilecek üçgen sayısı: örneklenmiş ağ (InstancedMesh) her kopyasıyla sayılır
export function ucgenSay(g) {
  let n = 0;
  g.traverse((o) => { if (!o.isMesh || !o.geometry) return; const G = o.geometry; n += (G.index ? G.index.count : (G.attributes.position ? G.attributes.position.count : 0)) / 3 * (o.isInstancedMesh ? o.count : 1); });
  return Math.round(n);
}
export function modelBirak(g) {
  g.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; for (const x of Array.isArray(m) ? m : m ? [m] : []) { for (const v of Object.values(x)) if (v && v.isTexture) v.dispose(); x.dispose(); } });
}
// merkez sınır kutusunun ortasına, en uzun boyut = boy (m) olacak biçimde; birim: sahne (km) ya da metre (önizleme)
export function modelOlcekle(g, boy, birim = KM) {
  const kap = new THREE.Group(); kap.add(g);
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), m = Math.max(s.x, s.y, s.z) || 1;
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
    if (this.ayr && t < this.ayr.t0 - 1) this.ayr = null;                        // geri sarıldı
    if (t < tD) return { p: bagli, cer, q: attQ };
    if (!this.ayr) {                                                              // ilk ayrılma karesi: bağlı konumdan, yana doğru hafif itişle
      const d = sub(bagli, veh), r0 = [dot(d, cer.R), dot(d, cer.S), dot(d, cer.W)], u = unt(r0);
      this.ayr = { t0: t, r0, v0: [u[0] * AYRILMA.hiz + AYRILMA.radyal, u[1] * AYRILMA.hiz, u[2] * AYRILMA.hiz], n: Math.sqrt(MU_E / Math.hypot(...x.r) ** 3), q: attQ.clone() };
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
    if (p) {
      const res = await fetch(p.url); if (!res.ok) throw new Error('HTTP ' + res.status);
      const n = Number(res.headers.get('content-length') || 0); if (n > SINIR.bayt) throw new Error('boyut');
      const buf = await res.arrayBuffer(); if (buf.byteLength > SINIR.bayt) throw new Error('boyut');
      return new UydumSahne(scene, p, (await modelAl(buf, p.bicim)).g);
    }
    const r = await uydumKayit(); if (!r || !r.dosya) return null;
    return new UydumSahne(scene, r, (await modelAl(await r.dosya.arrayBuffer(), r.bicim)).g);
  } catch (e) { console.warn('uydum:', e); return null; }
}
