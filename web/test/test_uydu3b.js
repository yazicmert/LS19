// Uydu çizimi kitaplığı (js/uydu3b) — cd web && node test/test_uydu3b.js
//  1) sınır: yalnız çizim (arayüz, dil, uygulama durumu, yörünge hesabı içe aktarılmaz); dışarıdan yalnız index.js ve tur.js; tur.js Three.js istemez
//  2) yakın/uzak kararı: asıl ve uzak sürüm, gerçek modele geçiş, noktaların gizlenme uzaklığı  3) aile ve gerçek model aynı yönde durur  4) bırakılan ekran kartı belleği
// Uzak sürümün üçgenleri, görünürlük ve inmeyen aile: test_satinstancer.js · inmeyen gerçek model: test_cizim.js
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
let fail = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek !== '' ? ' — ' + ek : ''}`); if (!ok) fail++; };
const JS = new URL('../js/', import.meta.url).pathname, oku = (f) => fs.readFileSync(JS + f, 'utf8'), bekle = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- 1) sınır
{ const ice = (f) => [...oku(f).matchAll(/^\s*(?:import|export)[^'"\n]*from\s*'([^']+)'/gm)].map((m) => (m[1][0] === '.' ? path.posix.join(path.posix.dirname(f), m[1]) : m[1]));
  const kapsam = (f, S = new Set()) => { if (S.has(f)) return S; S.add(f); if (fs.existsSync(JS + f)) ice(f).forEach((x) => kapsam(x, S)); return S; };
  const hepsi = fs.readdirSync(JS, { recursive: true }).filter((f) => f.endsWith('.js')), kendi = hepsi.filter((f) => f.startsWith('uydu3b/'));
  const IZINLI = /^(three(\/.*)?|uydu3b\/\w+\.js|modeldoku\.js|model3b\/\w+\.js|texload\.js|texplan\.js|veriindir\.js|israr\.js)$/, disari = [...kapsam('uydu3b/index.js')].filter((f) => !IZINLI.test(f));
  check('kitaplık arayüz, dil, uygulama durumu ve yörünge hesabı içe aktarmaz (dolaylı olarak da)', disari.length === 0, disari.join());
  check('tur.js yalnız kataloğu içe aktarır: Three.js\'siz iş parçacığında (sats.js) ve Node\'da açılır', [...kapsam('uydu3b/tur.js')].sort().join() === 'uydu3b/katalog.js,uydu3b/katalog_oto.js,uydu3b/tur.js' && !kapsam('sats.js').has('three'));
  const kacak = hepsi.filter((f) => !f.startsWith('uydu3b/')).flatMap((f) => ice(f).filter((x) => x.startsWith('uydu3b/') && !/\/(index|tur)\.js$/.test(x)).map((x) => `${f} → ${x}`));
  check('simülatör yalnız index.js ve tur.js\'i içe aktarır', kacak.length === 0, kacak.join());
  check('klasördeki her dosya kullanılır', kendi.every((f) => f === 'uydu3b/index.js' || kapsam('uydu3b/index.js').has(f)));
  const kotu = kendi.filter((f) => /GLTFLoader|modelYukle\(|\bfetch\(|document\.|new THREE\.Line\(/.test(oku(f))); check('modeller ortak yükleyiciden iner; sayfa öğesine dokunulmaz', kotu.length === 0, kotu.join()); }

const THREE = await import('three'), U = await import('../js/uydu3b/index.js'), T = await import('../js/uydu3b/tur.js'), { modelci } = await import('../js/modeldoku.js'), { showDist } = await import('../js/uydu3b/katalog.js');
check('açık yüz: UyduCizimi ve noktaAyari', Object.keys(U).sort().join() === 'UyduCizimi,noktaAyari');
{ const a = U.noktaAyari(), b = U.noktaAyari(), glsl = Object.values(a.glsl).join(' ');
  check('nokta ayarı: her uniform bildirilmiş ve kullanılıyor, katmanlar değer paylaşmaz, grup numaraları listede', Object.keys(a.uniforms).every((k) => a.glsl.ek.includes(k) && glsl.split(k).length > 2) && a.uniforms.nearHide !== b.uniforms.nearHide && a.uniforms.sunDir.value !== b.uniforms.sunDir.value
    && ['ISS (ZARYA)', 'STARLINK-1', 'ONEWEB-1', 'NAVSTAR 1', 'X'].every((n) => a.gruplar[T.grupOf({ OBJECT_NAME: n })])); }

// ---------------------------------------------------------------- 2) yakın / uzak
const MU = 398600.4418, istek = [], atilan = [];
const izle = (ad, o) => { o.addEventListener('dispose', () => atilan.push(ad)); return o; };
modelci.ac = async (yol) => { const ad = path.basename(yol).split('.')[0], g = new THREE.BoxGeometry(4, 2, 2).toNonIndexed(), s = new THREE.Scene(); istek.push(ad); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(108).fill(0.5), 3));
  s.add(new THREE.Mesh(izle(ad + ':ağ', g), izle(ad + ':malzeme', new THREE.MeshStandardMaterial({ map: izle(ad + ':doku', new THREE.Texture({ close: () => atilan.push(ad + ':resim') })) })))); return s; };
const P = new Float32Array([7000, 0, 0]), V = new Float32Array([0, 5, 5]), eye = (km) => [7000 + km, 0, 0], kam = () => { const c = new THREE.PerspectiveCamera(50, 1.6, 1e-5, 1e9); c.lookAt(-1, 0, 0); c.updateMatrixWorld(true); return c; };
const kare = (u, km, ek = {}) => u.guncelle({ t: 0, eye: eye(km), camera: kam(), h: 800, gunes: [1, 0, 0], P, V, dt: 0, mask: [1], groups: [0], mu: MU, kesin: () => null, yer: (e, t) => [7000, 5 * t, 5 * t], ekler: [], aileler: true, modeller: true, ...ek });
const tara = async (u, km, ek) => { u.models.lastScan = -1e9; kare(u, km, ek); await bekle(5); return kare(u, km, ek); };
{ const u = new U.UyduCizimi(new THREE.Scene()); check('aileler inmeden: hiç model yok, hiçbir nokta gizlenmez', kare(u, 1) === 0);
  await u.inst.loadAll([]); u.listeKur(['oneweb'], new Map()); const f = u.inst.fam.get('oneweb'), sayi = () => `${f.im.count},${f.lo.count}`;
  const sinir = 0.004 * 800 / (13 * 2 * Math.tan(25 * Math.PI / 180));                   // 4 m'lik uydu ekranda 13 piksel
  kare(u, sinir * 0.99); const y = sayi(); kare(u, sinir * 1.01); const z = sayi(), M = new THREE.Matrix4(), boy = (im) => { im.getMatrixAt(0, M); return new THREE.Vector3().setFromMatrixScale(M).x; }, s1 = boy(f.lo); kare(u, sinir * 10);
  check('gerçek boyu 13 pikselin altına inen uydu uzak sürümle, 13 pikselde kalacak kadar büyütülerek çizilir', y === '1,0' && z === '0,1' && Math.abs(s1 / 0.00101 - 1) < 1e-6 && Math.abs(boy(f.lo) / 0.01 - 1) < 1e-6, `sınır ${sinir.toFixed(2)} km`);
  check('noktalar 60.000 km\'ye dek gizli; aileler kapalıyken (yerden bakış) hiçbiri', kare(u, 1) === 60000 && kare(u, 1, { aileler: false }) === 0 && !u.inst.group.visible); }
{ const u = new U.UyduCizimi(new THREE.Scene()), sd = showDist('hubble'), kayit = { uid: 'e1', key: 'hubble', name: 'HST' }; await u.inst.loadAll([]); u.listeKur(['bus'], new Map([[0, kayit]])); const f = u.inst.fam.get('bus'), var_ = () => f.im.count + f.lo.count;
  istek.length = 0; await tara(u, sd * 1.2); const once = istek.length, on = u.inst.realNear.length; await tara(u, sd * 1.4);
  check('gerçek model görünme uzaklığına girmeden istenmez; aday listesine %30 önce girer', once === 0 && on === 1 && u.inst.realNear.length === 0 && var_() === 1);
  const g = await tara(u, sd * 0.5); check('yaklaşınca gerçek model iner ve ailesinin modeli aynı karede kalkar (iki model üst üste çizilmez)', istek.join() === 'hubble' && u.models.active('e1') && var_() === 0 && g === 60000);
  // 3) yön: aile modeli ile gerçek model
  const n = u.models.on.get('e1').obj; u.models.on.clear(); kare(u, sd * 0.5); const M = new THREE.Matrix4(), q = new THREE.Quaternion(); (f.im.count ? f.im : f.lo).getMatrixAt(0, M); M.decompose(new THREE.Vector3(), q, new THREE.Vector3());
  check('gerçek model ile ailesinin modeli aynı yönde durur (başucu Y, uçuş Z)', 1 - Math.abs(q.dot(n.quaternion)) < 1e-6 && new THREE.Vector3(0, 1, 0).applyQuaternion(n.quaternion).distanceTo(new THREE.Vector3(1, 0, 0)) < 1e-6);
  await tara(u, sd * 0.5); const k = await tara(u, sd * 0.5, { aileler: false }); check('yerden bakışta gerçek model de çizilmez, noktası görünür', k === 0 && !u.models.active('e1')); }
{ const u = new U.UyduCizimi(new THREE.Scene()), mer = [3e5, 0, 0], e = { uid: 'mLRO', key: 'lro', name: 'LRO', m: {}, center: () => mer }, ek = { eye: [300000, 0, 1837.01], P: undefined, V: undefined, aileler: false, ekler: [e], yer: (x, t) => [3e5 + 1.6 * t, 0, 1837] };
  const g = await tara(u, 0, ek), o = u.models.on.get('mLRO'); check('uydu listesi yokken de Ay uydusunun modeli çizilir; başucu Ay\'a göre', g > 0 && !!o.obj && new THREE.Vector3(0, 1, 0).applyQuaternion(o.obj.quaternion).z > 0.999999); }
{ const u = new U.UyduCizimi(new THREE.Scene()), ay = (t) => [3e5 + 0.4 * t, 0.9 * t, 0], e = { uid: 'mLRO', key: 'lro', name: 'LRO', m: {}, center: ay };                    // Ay da ilerliyor (~1 km/s), uydu ona göre +X'e uçuyor
  await tara(u, 0, { eye: [300000, 0, 1837.01], P: undefined, V: undefined, aileler: false, ekler: [e], yer: (x, t) => { const m = ay(t); return [m[0] + 1.6 * t, m[1], 1837]; } });
  const o = u.models.on.get('mLRO'), z = o.obj && new THREE.Vector3(0, 0, 1).applyQuaternion(o.obj.quaternion); check('Ay uydusunun uçuş yönü Ay\'a göredir (Ay\'ın kendi hızı karışmaz)', !!z && z.x > 0.999999, z && z.toArray().map((v) => v.toFixed(3)).join()); }

// uzak sürümün kutuları: üçgenler dışa sarılı ve normalleriyle uyumlu (malzeme iki yüzlü: ters sarılan yüzün normali çevrilir, güneşli yüz karanlık çizilirdi)
{ const { farGeometry } = await import('../js/uydu3b/uzakbicim.js'), src = new THREE.SphereGeometry(1, 24, 16); src.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(3 * src.attributes.position.count).fill(0.7), 3));
  const { position: K, normal: N } = farGeometry(src).attributes, v = (A, i) => new THREE.Vector3().fromBufferAttribute(A, i); let n = 0;
  for (let t = 0; t < K.count; t += 3) { const y = v(K, t + 1).sub(v(K, t)).cross(v(K, t + 2).sub(v(K, t))); if (y.dot(v(K, t)) > 0 && y.normalize().distanceTo(v(N, t)) < 1e-6) n++; }
  check('uzak sürümün kutu yüzleri dışa bakar, ışığı doğru yönden alır', K.count === 36 && n === 12, `${n}/12`); }

// ---------------------------------------------------------------- 4) bellek
{ const u = new U.UyduCizimi(new THREE.Scene()), anahtar = Object.keys(T.MODELS).slice(0, 11); await u.inst.loadAll([]); atilan.length = 0;
  for (const [i, key] of anahtar.entries()) { u.listeKur(['bus'], new Map([[0, { uid: 'e' + i, key, name: key }]])); await tara(u, 0.01); }
  const kalan = u.models.cache.size, ilk = anahtar[0]; check('en çok sekiz model elde tutulur; bırakılanın ağı, malzemesi, dokusu ve resmi ekran kartından atılır', kalan === 8 && ['ağ', 'malzeme', 'doku', 'resim'].every((x) => atilan.includes(`${ilk}:${x}`)) && !atilan.some((x) => x.startsWith(anahtar[10])), `${kalan} model, ${atilan.length} bırakma`);
  check('sahnede yalnız çizilen model kalır', u.models.on.size === 1 && u.models.scene.children.filter((o) => o.type === 'Group' && o !== u.inst.group).length === 1); }
{ const u = new U.UyduCizimi(new THREE.Scene()), asil = modelci.ac; modelci.ac = (y) => (/\/bus\./.test(y) ? Promise.reject(new Error('ağ')) : asil(y)); await u.inst.loadAll([]);
  const { im, lo } = u.inst.fam.get('bus'); let n = 0; for (const o of [im, lo, im.geometry]) o.addEventListener('dispose', () => { n++; }); modelci.ac = asil; await u.inst.loadAll([]);
  check('yedek kutunun yerine asıl gövde gelince kutunun geometrisi ve örnek tamponları bırakılır', n === 4 && !u.inst.group.children.includes(im), n); }

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
