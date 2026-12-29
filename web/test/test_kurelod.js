// Dünya, atmosfer ve Ay kürelerinin ayrıntı düzeyi (gezegen3b/kure.js) — Node 20+: cd web && node test/test_kurelod.js
//  pickLod: eşiğin altındaki en kaba düzey, histerezis; kiriş hatası formülü gerçek ağda üst sınır (32×16 … 256×128); Kure sınıfı ve sahne sözleşmesi;
//  Ay kabartma payları (tools/ay_lod.py ölçümünün üstünde); örnek uzaklıklarda seçilen düzey.
import { sceneSrc } from './scenesrc.js';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const { pickLod, sphereGeometry, chordSag: sag, screenErr, Kure, cisimAglari, kirisHatasi, ayHatasi, EARTH_SEG } = await import('../js/gezegen3b/kure.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };

// 1) pickLod
{
  const errs = (a) => (k) => a[k];
  check('pickLod: eşiğin altındaki en kaba düzey', pickLod(0, 4, errs([0, 0.05, 0.15, 0.6]), 0.2, 0.3) === 2 && pickLod(0, 4, errs([0, 0.01, 0.05, 0.1]), 0.2, 0.3) === 3);
  check('pickLod: hiçbiri uymazsa (ya da hata sonsuz/NaN) ince ağ', pickLod(2, 4, errs([0, 0.5, 2, 8]), 0.2, 0.3) === 0 && pickLod(3, 4, () => Infinity, 0.2, 0.3) === 0 && pickLod(1, 4, () => NaN, 0.2, 0.3) === 0);
  check('pickLod: histerezis — kabaya geçmek için 0,2, kalmak için 0,3 yeter', pickLod(1, 4, errs([0, 0.1, 0.25, 1]), 0.2, 0.3) === 1 && pickLod(2, 4, errs([0, 0.1, 0.25, 1]), 0.2, 0.3) === 2 && pickLod(2, 4, errs([0, 0.1, 0.35, 1]), 0.2, 0.3) === 1);
}

// 2) kiriş hatası: ağın üçgenleri ile küre arasındaki en büyük uzaklık sag(R, n)'yi aşmaz (ve ona yakındır: sınır gevşek değil)
for (const [n, m] of [[32, 16], [64, 32], [256, 128]]) {
  const R = 6378.137, g = sphereGeometry(R, n, m), P = g.getAttribute('position').array, I = g.index.array;
  let worst = 0;
  const W = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.25, 0.25, 0.5], [0.25, 0.5, 0.25], [0.5, 0.25, 0.25]];
  for (let t = 0; t < I.length; t += 3) for (const w of W) {
    let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { x += w[k] * P[3 * I[t + k]]; y += w[k] * P[3 * I[t + k] + 1]; z += w[k] * P[3 * I[t + k] + 2]; }
    worst = Math.max(worst, R - Math.hypot(x, y, z));
  }
  check(`${n}×${m}: ağ ile küre arası en büyük uzaklık ≤ sag (${worst.toFixed(4)} ≤ ${sag(R, n).toFixed(4)} km; konumlar Float32: ±0,005 km)`, worst <= sag(R, n) + 0.005 && worst >= 0.4 * sag(R, n));
}

// 2b) ufuk yamalı ince ağ: Ay, Dünya'nın yamalı dizinini ve yama tablosunu paylaşır; yamasız ağla paylaşılmaz (dizin sırası farklı)
{
  const e = sphereGeometry(6378.137, 64, 32, null, [8, 8]), m = sphereGeometry(1737.4, 64, 32, e, [8, 8]), plain = sphereGeometry(1737.4, 64, 32, e);
  check('yamalı ağ: Ay Dünya\'nın dizinini ve yama tablosunu paylaşır; yamasız ağ paylaşmaz', !!e.userData.patches && m.index === e.index && m.userData.patches === e.userData.patches && plain.index !== e.index && !plain.userData.patches
    && e.userData.patches.total === e.index.count);
}

// 2c) iş parçacığı (kurework.js): sahnenin kurduğu ince ağlarla bit bit aynı; hazır diziler kopyalanmadan kullanılır; sınır küresi three'ninkiyle aynı
{
  const THREE = await import('three'), Re = 6378.137, Rm = 1737.4, seg = [1024, 512], patch = [32, 32]; let m = null, akt = 0;
  globalThis.self = globalThis; globalThis.postMessage = (d, t) => { m = d; akt = t.length; }; await import('../js/gezegen3b/kurework.js'); globalThis.onmessage({ data: { Re, Rm, seg, patch } });
  const ayni = (a, b) => a.constructor === b.constructor && a.length === b.length && Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer)) === 0;
  const e0 = sphereGeometry(Re, ...seg, null, patch), a0 = sphereGeometry(Rm, ...seg, e0, patch), e1 = sphereGeometry(Re, ...seg, null, patch, m.dunya), a1 = sphereGeometry(Rm, ...seg, e1, patch, m.ay);
  const p = (g) => g.getAttribute('position').array, T = (g) => JSON.stringify(Object.entries(g.userData.patches).map(([k, v]) => [k, v.length ? [...v] : v]));
  check('iş parçacığının ağları ana iş parçacığınınkiyle bit bit aynı (konum, uv, dizin, yama tablosu, sınır küresi); diziler doğrudan kullanılır, dizin Ay ile ortak',
    ayni(p(e0), p(e1)) && ayni(p(a0), p(a1)) && ayni(e0.getAttribute('uv').array, e1.getAttribute('uv').array) && ayni(e0.index.array, e1.index.array) && T(e0) === T(e1) && e0.boundingSphere.equals(e1.boundingSphere) && a0.boundingSphere.equals(a1.boundingSphere)
    && p(e1) === m.dunya.pos && p(a1) === m.ay.pos && a1.index === e1.index && a1.userData.patches === e1.userData.patches && akt === 4);
  const s = a1.boundingSphere.clone(); a1.computeBoundingSphere(); check("sınır küresi three'nin hesabıyla aynı", s.equals(a1.boundingSphere) && s instanceof THREE.Sphere);
  // iş parçacığı yoksa, hata verirse ya da yetişmezse sahne ağları kendisi kurar
  const { inceAglar } = await import('../js/gezegen3b/index.js'), dene = async (W, ms) => { globalThis.Worker = W; try { return await inceAglar(6378.1363, 1737.4, ms); } finally { delete globalThis.Worker; } }; let kapandi = 0;
  const isci = (f) => class { constructor() { this.postMessage = (d) => f(this, d); } terminate() { kapandi++; } };
  const iyi = await dene(isci((w, d) => { setTimeout(() => w.onmessage({ data: { dunya: d.Re, ay: d.Rm, seg: d.seg } }), 0); }), 500), hata = await dene(isci((w) => setTimeout(() => w.onerror({}), 0)), 500), gec = await dene(isci(() => {}), 20), yok = await dene(class { constructor() { throw new Error('yok'); } }, 20);
  check('ağ iş parçacığı: sonuç gelir ve kapatılır; hata, gecikme ya da iş parçacığı yokluğunda null (sahne kendisi kurar)', iyi.seg.join() === '1024,512' && iyi.dunya > 6378 && hata === null && gec === null && yok === null && kapandi === 3, `${kapandi} kapandı`);
}

// 3) Kure sınıfı: Dünya, Ay, atmosfer ve gezegenler aynı seçimi kullanır (küçük ağlarla; düzey hatası gerçek ağlarınki)
const sc = sceneSrc();
{
  const THREE = await import('three'), bakis = { fov: 50, aspect: 1.6, height: 800 }, Re = 6378.137, malzeme = [new THREE.MeshBasicMaterial()];
  check('dört düzey: 1024×512, 256×128, 64×32, 32×16', JSON.stringify(EARTH_SEG) === '[[1024,512],[256,128],[64,32],[32,16]]');
  const G = cisimAglari(Re), A = cisimAglari(1737.4, G);
  check('ince ağ ufuk yamalı, kaba ağlar yamasız; her ağ tek grup (malzeme dizisi grupsuz ağı çizmez); Ay Dünya ızgarasını paylaşır', !!G[0].userData.patches && G.slice(1).every((g) => !g.userData.patches) && [...G, ...A].every((g) => g.groups.length === 1 && g.groups[0].materialIndex === 0) && A.every((g, i) => g.index === G[i].index));
  const K = new Kure({ aglar: G, sapma: kirisHatasi(Re), R: Re, yama: [Re - 0.07, Re], malzeme }), git = (k, d) => { k.mesh.position.set(0, 0, -d); k.duzeyle(bakis); return k.duzey; };
  // elle yürütülen seçimle aynı: gidiş ve dönüşte (histerezis) her adımda pickLod'un sonucu
  let duzey = 0, ayni = true, gorulen = new Set(); for (const h of [...Array(60)].map((_, i) => 100 * 1.2 ** i).flatMap((h, i, L) => [h, L[59 - i]]).concat([...Array(80)].map((_, i) => 3e5 / 1.1 ** i))) {
    duzey = pickLod(duzey, 4, (k) => screenErr(h, sag(Re, [1024, 256, 64, 32][k]), bakis), 0.2, 0.3); gorulen.add(duzey); ayni = ayni && git(K, Re + h) === duzey && K.mesh.geometry === G[duzey]; }
  check('Kure: her uzaklıkta pickLod (0,2 / 0,3 piksel) düzeyi ve o düzeyin ağı', ayni && gorulen.size === 4);
  git(K, Re + 200); const n = G[0].groups.reduce((t, g) => t + g.count, 0);
  check('Kure: ince ağda yalnız ufkun berisindeki yamalar çizilir; yüzeyde ve içeride ağın tamamı, en ince düzey', n > 0 && n < 0.2 * G[0].index.count && git(K, Re - 100) === 0 && G[0].groups[0].count === G[0].index.count);
  const H = new Kure({ aglar: [null, ...G.slice(1)], sapma: kirisHatasi(Re), R: Re, enInce: 1, malzeme: malzeme[0] });
  check('atmosfer en ince 256×128 (içeriden ve yakından)', H.mesh.geometry === G[1] && git(H, Re - 100) === 1 && git(H, Re + 10) === 1 && git(H, 1.4e6) === 3);
  let kurulan = []; const P = new Kure({ aglar: (k) => { kurulan.push(k); return G[k + 1] || G[1]; }, sapma: kirisHatasi(Re, [256, 64, 32]), R: Re, malzeme: malzeme[0], duzey: 2 }); git(P, 1.4e6); git(P, 1.3e6); const ilk = kurulan.join(); git(P, Re + 100); git(P, 1.4e6);
  check('işlevle verilen ağ ilk gerekince ve bir kez kurulur (gezegenler)', ilk === '2' && kurulan.join() === '2,0', kurulan.join());
}
check('sahne: Dünya, Ay ve atmosfer Kure ile; Dünya ve Ay tek elemanlı malzeme dizisiyle; atmosfer kaba düzeyleri Dünya ızgarasını paylaşır; her kare düzeylenir', /this\.kure = new Kure\(\{ aglar: cisimAglari\(R, null[^\n]*yama: \[R - 0\.07, R\],\s+malzeme: \[new THREE\.ShaderMaterial/.test(sc)
  && /this\.dunya = D\.kure;[^\n]*this\.hava = D\.hava;[^\n]*this\.ay = L\.kure;/.test(sc) && /this\.kure = new Kure\([^\n]*R: R \+ 11\.05, yama: \[R - 10\.1, R \+ 11\.05\], malzeme: \[new THREE\.ShaderMaterial/.test(sc) && /sphereGeometry\(atmR, a, b, this\.kure\.aglar\[i\]\)/.test(sc) && /this\.hava = new Kure\([^\n]*enInce: 1/.test(sc)
  && /this\.ay\.duzeyle\(/.test(sc) && /this\.dunya\.duzeyle\(b\); this\.hava\.duzeyle\(b\)/.test(sc));
const rel = sc.match(/const MOON_RELIEF = \[([0-9., ]+)\]/), R = rel ? rel[1].split(',').map(Number) : [];
check('Ay kabartma payı düzey başına, tools/ay_lod.py ölçümünün (8,93 / 12,39 / 14,20 km) üstünde', R.length === 4 && R[1] >= 8.93 && R[2] >= 12.39 && R[3] >= 14.21, JSON.stringify(R));

// 4) örnek: 1280×800, fov 50°: hangi uzaklıkta hangi düzey (scene.js'in kullandığı chordSag ve screenErr)
{
  // elle hesap: tan 25° = 0,466308; 400/0,466308 = 857,80 px; köşe çarpanı 1 + 0,217443·3,56 = 1,774097 → 1.521,82 px/rad
  const cam = { fov: 50, aspect: 1.6, height: 800 };
  check('ekran hatası elle hesapla aynı: 1 km, 1.000 km uzakta 1,5218 px; 256 dilimli Dünya ağının kiriş hatası 0,960 km; yüzeyde sonsuz', Math.abs(screenErr(1000, 1, cam) - 1.52182) < 1e-4 && Math.abs(sag(6378.137, 256) - 0.9605) < 1e-3 && screenErr(0, 1, cam) === Infinity && screenErr(NaN, 1, cam) === Infinity
    && /bakis\(\) \{ return \{ fov: this\.camera\.fov, aspect: this\.camera\.aspect, height: this\.renderer\.domElement\.height \}; \}/.test(sc), `${screenErr(1000, 1, cam).toFixed(5)} px, ${sag(6378.137, 256).toFixed(4)} km`);
  const lodAt = (d, Rb, rel4) => pickLod(0, 4, (k) => { const h = d - Rb - (rel4 ? 11.05 : 0); return screenErr(h, sag(Rb, [1024, 256, 64, 32][k]) + (rel4 ? rel4[k] : 0), cam); }, 0.2, 0.3);
  const e = [400, 3e4, 2e5, 1.3e6].map((d) => lodAt(6378 + d, 6378.137)), m = [3e3, 1e5, 3.8e5, 1.3e6].map((d) => lodAt(1737 + d, 1737.4, R));
  check('Dünya: alçak yörüngede ince, uzaklaştıkça kabalaşır (400 km, 30.000 km, 200.000 km, 1,3 milyon km)', e[0] === 0 && e[1] >= 1 && e[2] >= 2 && e[3] === 3, JSON.stringify(e));
  check('Ay: yakında ince, Dünya–Ay uzaklığında ve ötesinde kaba', m[0] === 0 && m[2] >= 2 && m[3] === 3, JSON.stringify(m));
}

if (fail) { console.log(`\n${fail} hata`); process.exit(1); }
const _ay = ayHatasi(1737.4).every((x, i) => Math.abs(x - sag(1737.4, EARTH_SEG[i][0]) - R[i]) < 1e-9); check('Ay düzey hatası: kiriş + kabartma payı', _ay); if (fail) process.exit(1);
console.log('\nTüm küre ayrıntı düzeyi denetimleri geçti');
