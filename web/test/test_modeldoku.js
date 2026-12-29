// Yüklenen 3B modellerde ve gök cisimlerinde doku kaybı olmaması (Node 20+): cd web && node test/test_modeldoku.js
//  1) modelDoku: her malzemenin her dokusu anizotropi 8, metal tavanı; bütün model yolları bu işlevden geçer
//  2) gezegen dokusu: inmeyen dosya önbellekte kalmaz, yeniden deneme yalnız eksik olanı ister
//  3) KTX2 çeviricisi yanıt vermezse (WASM kurulamadı) yükleme asılı kalmaz: bekleyenlerin hepsi ve sonrakiler WebP yoluna düşer
//  4) opak gök cismi gölgelendiricileri ton eşleme ve renk uzayı çevrimi yapar (dokusuz asteroit doğrusal değer yazıyordu: koyu)
//  5) köşe renkli OBJ rengini korur, renksiz OBJ boyanır
import { register } from 'node:module';
import fs from 'fs';
import { viewSrc } from './scenesrc.js';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { modelDoku, yonDuzelt, ANIZOTROPI } = await import('../js/temel3b/model.js');
const { loadPlanetTextures } = await import('../js/gezegen3b/yuzey.js');

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const rd = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

{
  const t = () => new THREE.Texture(), a = new THREE.MeshStandardMaterial({ map: t(), normalMap: t(), metalnessMap: t(), metalness: 1 }), b = new THREE.MeshStandardMaterial({ emissiveMap: t(), metalness: 0.2 });
  b.emissiveMap.anisotropy = 16;
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BufferGeometry(), [a, b]));
  modelDoku(g);
  check('modelDoku: renk, normal ve metal haritası anizotropi 8, daha yükseği düşürülmez', [a.map, a.normalMap, a.metalnessMap].every((x) => x.anisotropy === ANIZOTROPI) && b.emissiveMap.anisotropy === 16);
  check('modelDoku: metal tavanı yalnız istenince', a.metalness === 1 && (modelDoku(g, { metalTavan: 0.4 }), a.metalness === 0.4 && b.metalness === 0.2));
  const p = () => { const g2 = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ transmission: 1 }); g2.add(new THREE.Mesh(new THREE.BufferGeometry(), m)); return [g2, m]; }, [g3, cam] = p(), [g4, cam2] = p();
  modelDoku(g3); modelDoku(g4, { gecirgen: true });
  check('modelDoku: dışa aktarıcı artığı geçirgenlik kapanır (VAB cam çizilmez), kullanıcı modelinde kalır', cam.transmission === 0 && cam2.transmission === 1 && /gecirgen: true/.test(rd('../js/arac3b/kullanici.js')));
  check('Mobile Launcher ortam yansıması olmadan mat çizilir', /metalTavan: k === 'ml' \? 0 : null/.test(viewSrc()));
  // köşe sırası ters küp (kaynak Hinode/SDO/Swift gibi): sıra düzelir, normal ve konum değişmez; sağlam küpün dizinine dokunulmaz
  const kutu = new THREE.BoxGeometry(), eski = kutu.index, bozuk = new THREE.BoxGeometry(); for (let i = 0; i < 36; i += 3) { const x = bozuk.index.getX(i + 1); bozuk.index.setX(i + 1, bozuk.index.getX(i + 2)); bozuk.index.setX(i + 2, x); }
  const sayi = [yonDuzelt(kutu), yonDuzelt(bozuk)], duz = bozuk.clone().toNonIndexed(); duz.deleteAttribute('normal'); duz.computeVertexNormals(); const b0 = bozuk.toNonIndexed().attributes.normal.array;
  check('yonDuzelt: köşe sırası normale uyar, sağlam ağ değişmez', sayi[0] === 0 && kutu.index === eski && sayi[1] === 12 && duz.attributes.normal.array.every((x, i) => Math.abs(x - b0[i]) < 1e-6), sayi.join('/'));
  const yollar = ['uydu3b/yakin', 'arac3b/modeller', 'kalkis3b/yukle', 'arac3b/roketkutusu', 'asteroit3b/index', 'arac3b/kullanici'].filter((f) => !/modelDoku\(|modelIndir\(/.test(rd(`../js/${f}.js`)));
  check('dokulu GLB yükleyen her modül modelDoku çağırır', !yollar.length, yollar.join(', '));
  const kuran = fs.readdirSync(new URL('../js/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && /new GLTFLoader\(/.test(rd('../js/' + f))).sort();
  check('modeller tek yükleyiciden gelir (model3b); GLTFLoader yalnız kullanıcının kendi modelinde', kuran.join() === 'arac3b/kullanici.js' && fs.readdirSync(new URL('../js/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('model3b/') && /modelYukle\(/.test(rd('../js/' + f))).join() === 'temel3b/model.js' && /modelIndir = async [^\n]*modelDoku\(/.test(rd('../js/temel3b/model.js')), kuran.join());
}
{
  const istek = [], eski = THREE.TextureLoader.prototype.load; let bozuk = new Set(['h.webp']);
  THREE.TextureLoader.prototype.load = function (u, ok, _, no) { const f = u.split('/').pop(); istek.push(f); queueMicrotask(() => (bozuk.has(f) ? no(new Error('ağ')) : ok(new THREE.Texture()))); };
  const vis = { tex: 's.webp', ringTex: 'h.webp' }, r1 = await loadPlanetTextures('', vis);
  bozuk = new Set(); const r2 = await loadPlanetTextures('', vis), r3 = await loadPlanetTextures('', vis);
  THREE.TextureLoader.prototype.load = eski;
  check('gezegen: halka inmedi → tam değil, gövde dokusu yine de gelir', r1.tam === false && !!r1.map && !r1.ring);
  check('gezegen: yeniden denemede yalnız halka istenir, sonra önbellekten', r2.tam && !!r2.ring && r2.map === r1.map && r3.ring === r2.ring && istek.join() === 's.webp,h.webp,h.webp', istek.join());
  check('gezegen dokusu israrla ile yeniden denenir', /israrla\(\(\) => loadPlanetTextures\(/.test(fs.readFileSync(new URL('../js/gezegen3b/gezegen.js', import.meta.url), 'utf8')));
}
{
  const { ktxCevir } = await import('../js/temel3b/doku.js'), kod = (p) => p.then(() => 'çözüldü', (e) => e.message);
  const l = { n: 0, parse() { this.n++; } }, t0 = Date.now(), son = await Promise.all([ktxCevir(l, null, 60), ktxCevir(l, null, 5000)].map(kod));
  check('KTX2: yanıt vermeyen çevirici süre dolunca bırakılır, bekleyen öteki doku da', son.every((x) => x === 'ktx-yanit-yok') && Date.now() - t0 < 2000);
  check('KTX2: bozuk çeviriciye yeni doku verilmez', await kod(ktxCevir(l, null, 5000)) === 'ktx-yanit-yok' && l.n === 2);
  check('KTX2: sağlam çevirici sonucu değişmeden döner', await ktxCevir({ parse: (b, ok) => ok(b) }, 7, 50) === 7);
  check('KTX2: çevirici WASM dosyası geçerli', WebAssembly.validate(fs.readFileSync(new URL('../lib/addons/libs/basis/basis_transcoder.wasm', import.meta.url))));
}
{
  const s = rd('../js/asteroit3b/yuzey.js'), fs2 = [...s.matchAll(/const (FS_\w+) = `([^`]*)`/g)].filter((m) => !/tonemapping_fragment[\s\S]*colorspace_fragment/.test(m[2])).map((m) => m[1]);
  check('asteroit yüzeyi gölgelendiricileri ton eşleme ve renk uzayı çevrimi yapar', !fs2.length && /const FS_ASTEROIT/.test(s), fs2.join(', '));
}
{
  const { modelCoz } = await import('../js/arac3b/kullanici.js'), oku = async (v) => { const g = await modelCoz(new TextEncoder().encode(v.map((x) => `v ${x}`).join('\n') + '\nf 1 2 3\n').buffer, 'obj'); let m; g.traverse((o) => { if (o.isMesh) m = o; }); return { g, m }; };
  const r = await oku(['0 0 0 1 0 0', '1 0 0 0 1 0', '0 1 0 0 0 1']), d = await oku(['0 0 0', '1 0 0', '0 1 0']), k = await oku(['0 0 0 1 0 0', '1 0 0', '0 1 0']);
  check('OBJ köşe rengi: malzeme dosyadaki rengi gösterir, boyanmaz', r.m.material.vertexColors && r.m.material.color.getHex() === 0xffffff && !r.g.userData.boyanir && r.m.geometry.attributes.color.getX(0) === 1);
  check('OBJ renksiz: seçilen renge boyanır', !d.m.material.vertexColors && d.g.userData.boyanir);
  check('OBJ yarısı renkli: renksiz köşe beyaz (NaN değil)', [...k.m.geometry.attributes.color.array].every(Number.isFinite));
}
console.log(fail ? `\n${fail} HATA` : '\nTümü geçti'); process.exit(fail ? 1 : 0);
