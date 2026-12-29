// Gezegen çizim kitaplığı (js/gezegen3b): sınır (arayüz, efemeris ve sahne durumu içeri girmez; dışarısı yalnız index.js'i kullanır), site ile ortak yarıçaplar,
// gövdenin davranışı (yer, yönelim, düzey, görünürlük, doku). Çalıştır: cd web && node test/test_gezegen3b.js
import fs from 'node:fs';
import { register } from 'node:module';
import { check, bitir } from './denetim.js';
register('./importmap_loader.mjs', import.meta.url);
const ctx = { fillRect() {}, set fillStyle(_) {} }; globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const THREE = await import('three'), M = await import('../js/gezegen3b/index.js'), { planetQuaternion } = await import('../js/gezegen3b/veri.js'), KOK = new URL('../js/', import.meta.url), oku = (f) => fs.readFileSync(new URL(f, KOK), 'utf8');

// 1) sınır
const ic = fs.readdirSync(new URL('gezegen3b/', KOK)), alir = (f) => [...oku(f).matchAll(/(?:from|import\(|new URL\()\s*'([^']+)'/g)].map((m) => m[1]);
const dis = ic.flatMap((f) => alir('gezegen3b/' + f).filter((y) => !y.startsWith('./')).map((y) => `${f}: ${y}`)).filter((x) => !/: (three|\.\.\/israr\.js|\.\.\/temel3b\/index\.js)$/.test(x));
check('kitaplık three, israr.js ve temel3b dışında bir şey almaz (arayüz, efemeris, sahne yok)', ic.length === 11 && !dis.length, dis.join());
const disari = fs.readdirSync(KOK, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('gezegen3b')).flatMap((f) => alir(f).filter((y) => y.includes('gezegen3b/')).map((y) => `${f} ← ${y}`)), kacak = disari.filter((x) => !/gezegen3b\/index\.js$/.test(x));
check('dışarısı yalnız index.js’i kullanır', disari.length >= 5 && !kacak.length, kacak.join());
check('genel yüz', Object.keys(M).sort().join() === 'EARTHSHINE,EARTH_SEG,FS_ATM,FS_EARTH,FS_MOON,Gezegen,Gunes,Kure,PLANETS,PLANET_VIS,VS_ATM,VS_BODY,ayHatasi,cisimAglari,earthshine,inceAglar,kirisHatasi,releaseAfterUpload,sphereGeometry', Object.keys(M).sort().join());
const kullanan = fs.readdirSync(KOK, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('gezegen3b')).map(oku).join('\n');
check('dışarı verilen her ad kullanılıyor', Object.keys(M).every((k) => new RegExp(`\\b${k}\\b`).test(kullanan)), Object.keys(M).filter((k) => !new RegExp(`\\b${k}\\b`).test(kullanan)).join());
check('eski dosyalar kalmadı', ['planets.js', 'planetbuild.js', 'bodylod.js', 'bodyband.js', 'bodyshaders.js', 'kureag.js', 'kurework.js', 'gunes.js'].every((f) => !fs.existsSync(new URL(f, KOK))));
check('sayfanın önceden istediği dosyalar yerinde; kitaplığın hepsi listede', (() => { const H = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), L = [...H.matchAll(/modulepreload" href="(js\/gezegen3b\/[^"]+)"/g)].map((m) => m[1].slice(13)); return L.sort().join() === ic.filter((f) => f !== 'kurework.js').sort().join(); })());

// 2) site ile ortak
const { YARICAP } = await import('../js/gezegen3b/olcu.js');
check('yarıçap dosyası site ile birebir aynı', fs.readFileSync(new URL('gezegen3b/olcu.js', KOK)).equals(fs.readFileSync(new URL('../../site/lib/gezegen3b/olcu.js', import.meta.url))));
check('ortalama yarıçaplar değişmedi', [[1, 2439.7], [2, 6051.8], [5, 3389.5], [6, 69911], [7, 58232], [8, 25362], [9, 24622], [10, 1188.3]].every(([i, r]) => M.PLANETS[i].R === r));
check('ortalama = aynı hacimli küre', Object.values(YARICAP).every(([o, e, k]) => Math.abs(Math.cbrt(e * e * k) / o - 1) < 5e-4));

// 3) gövde: Satürn
{
  const sahne = new THREE.Scene(), G = new M.Gezegen(sahne, 7), R = M.PLANETS[7].R, bakis = { fov: 50, aspect: 1.6, height: 800 }, gunes = new THREE.Vector3(0, 1, 0), gecici = G.u.ringMap.value;
  const ciz = (d, ek) => G.ciz({ yer: new THREE.Vector3(0, 0, -d), gunes, et: 1e8, bakis, px: 1, base: null, ...ek }); let atilan = 0; gecici.addEventListener('dispose', () => atilan++);
  check('kurulunca gizli: küre, atmosfer, halka', sahne.children.length === 3 && sahne.children.every((o) => !o.visible && !o.frustumCulled));
  ciz(1e8); const kaba = G.mesh.geometry.userData.grid; ciz(1.2 * R);
  check('uzakta 32×16, yakında 256×128', kaba === '32x16' && G.mesh.geometry.userData.grid === '256x128');
  check('yer, dönme ve Güneş yönü küre, atmosfer ve halkada aynı', sahne.children.every((o) => o.position.z === -1.2 * R) && G.mesh.quaternion.equals(planetQuaternion(M.PLANETS[7], M.PLANET_VIS[7], 1e8)) && G.halka.material.uniforms.sunDir === G.u.sunDir && G.atm.material.uniforms.sunDir === G.u.sunDir && G.u.sunDir.value.y === 1 && G.halka.material.uniforms.pc.value === G.mesh.position);
  G.goster(true, 2); const a = G.atm.visible; G.goster(true, 3); const b = G.atm.visible; G.goster(false, 100);
  check('atmosfer 3 pikselden sonra; gizlenince üçü de gizli', !a && b && sahne.children.every((o) => !o.visible));
  const doku = () => ({ dispose() { throw new Error('atılmamalı'); } }), halka = doku(), harita = doku();
  check('halka dokusu inmezse yeniden denenir, geçici doku kalır', G.dokuTak({ map: harita, ring: null, tam: false }) === false && G.u.ringMap.value === gecici && atilan === 0 && G.u.hasMap.value === 1);
  G.dokuTak({ map: harita, ring: halka, tam: true }); G.dokuTak({ map: harita, ring: halka, tam: true });
  check('gerçek halka inince geçici doku GPU’dan silinir; küre ve halka aynı dokuyu görür', atilan === 1 && G.u.ringMap.value === halka && G.halka.material.uniforms.ringMap === G.u.ringMap);
  const E = M.sphereGeometry(6378, 256, 128), P = new M.Gezegen(new THREE.Scene(), 5, E); P.ciz({ yer: new THREE.Vector3(0, 0, -4000), gunes, et: 0, bakis, px: 1, base: null });
  check('ince ağ Dünya ızgarasını paylaşır; halkası ve atmosferi olmayan gezegende yok', P.mesh.geometry.index === E.index && P.mesh.geometry.attributes.uv === E.attributes.uv && !P.halka && !new M.Gezegen(new THREE.Scene(), 1).atm);
}
// 4) Güneş
{
  const s = new THREE.Scene(), G = new M.Gunes(s), o = { yer: [0, 0, -1.5e8], fov: 50, h: 800, film: false, oran: 2, et: 0 }, u = G.mesh.material.uniforms, r = G.ciz({ ...o, acik: 1 }), tam = u.guc.value; G.ciz({ ...o, acik: 0 });
  check('Güneş: disk yarıçapı piksel olarak döner; örtülünce ışıma dörtte bire iner', r > 3 && r < 5 && tam === 1 && u.guc.value === 0.25 && G.mesh.position.z === -1.5e8 && s.children[0] === G.mesh);
}
bitir('test_gezegen3b', 17);
