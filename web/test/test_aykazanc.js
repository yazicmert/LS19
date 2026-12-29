// Ay'ın yakın plan parçaları komşularıyla kesintisiz (Node 20+): cd web && node test/test_aykazanc.js
// Eskiden parlaklık oranı her parçanın kendi mip ortalamasına bölünerek bulunuyordu; mip parça kenarında kesildiği için her kenarda basamak kalıyordu.
import fs from 'fs';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { FS_MOON } = await import('../js/gezegen3b/bodyshaders.js');
const { Yuzey, KAZANC_YOK } = await import('../js/yuzey3b/katmanlar.js');

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const oku = (f) => fs.readFileSync(new URL(f, import.meta.url));

// ---------------------------------------------------------------- gölgelendirici
const ornek = [...FS_MOON.matchAll(/texture(?:2D|Lod)\((tileMap|parentMap), ([^)]+)\)/g)].map((m) => m[0]);
check('parça dokusu yalnız kendi ayrıntısı için okunur (parçaya özgü ortalama yok)', ornek.length === 2 && !/textureLod\(tileMap/.test(FS_MOON), ornek.join(' · '));
check('parlaklık çarpanı bütün Ay için tek haritadan, küre uv\'siyle', /kz = texture2D\(kazancMap, vUv\)/.test(FS_MOON) && /kazanc = exp2\(dot\(kz\.rg, kazancKanal\) \* 5\.0 - 0\.5\)/.test(FS_MOON));
check('parça ve ata aynı çarpanla (geçişte parlaklık atlamaz)', /tl = tt\.r [^;]*\* kazanc;/.test(FS_MOON) && /pq\.r [^;]*\* kazanc, tl, tileFade/.test(FS_MOON));
check('parça bittiği uzaklıkta alttakine karışır', /yakin = 1\.0 - smoothstep\(0\.7, 0\.98, length\(vPos\) \* pikselAci \/ parcaKm\)/.test(FS_MOON));

// ---------------------------------------------------------------- katmanlar
const dunya = Object.assign(Object.create(Yuzey.prototype), { ay: new THREE.Group(), RM: 1737.4 });
const mu = { kazancMap: { value: null }, pikselAci: { value: 0 } };
dunya.buildMoonTiles(mu, (n) => n);
const uni = (L, z, x, y) => L.material(null, L.node(z, x, y)).uniforms;
const farkli = (a, b) => Object.keys(a).filter((k) => JSON.stringify(a[k].value) !== JSON.stringify(b[k].value));
for (const [ad, L, kanal] of [['WAC', dunya.moonTiles, '1,0'], ['Kaguya', dunya.moonTiles2, '0,1']]) {
  const a = uni(L, 8, 290, 105), b = uni(L, 8, 291, 105), ince = uni(L, 7, 145, 52);
  check(`${ad}: komşu ve farklı düzeydeki parçaların bütün değişkenleri aynı`, !farkli(a, b).length && !farkli(a, ince).length);
  check(`${ad}: harita ortak nesne, kanal ${kanal}`, a.kazancMap === mu.kazancMap && a.kazancKanal.value.toArray().join() === kanal);
  // parça en yakın noktası bu piksel boyunu geçince bırakılır (yuzey3b/karosec.js gez): karışma ondan önce bitmeli
  check(`${ad}: karışma sınırı katmanın bırakılma sınırı`, Math.abs(a.parcaKm.value * 0.9 / L.baseTexelKm - 1) < 1e-9);
}
check('Kaguya saydam çizilir, sahnenin öteki saydamlarından önce', dunya.moonTiles2.blend && dunya.moonTiles2.group.renderOrder < 0);

// ---------------------------------------------------------------- harita dosyası ve üreticisi
const b = oku('../data/moon_gain.webp'), v = b.readUInt32LE(21);
check('harita 1024×512, kayıpsız WebP', b.toString('latin1', 12, 16) === 'VP8L' && (v & 0x3fff) + 1 === 1024 && ((v >> 14) & 0x3fff) + 1 === 512, `${b.length >> 10} KB`);
const py = oku('../../tools/ay_kazanc.py').toString();
check('üretici ile gölgelendirici aynı kodlamayı kullanır', py.split('+ 0.5) / 5').length === 3 && py.includes('2 * np.log2(renk[..., 0] / renk[..., 2]) + 0.2') && FS_MOON.includes('exp2(kz.b * 0.5 - 0.1)'));
check('harita gelmeden: oran ortanca, ton taban dokudan (alfa 0)', KAZANC_YOK[3] === 0 && KAZANC_YOK[0] === 110 && KAZANC_YOK[1] === 130);
process.exit(fail ? 1 : 0);
