// İniş arazisine serilen gerçek görüntü (yuzey3b/arazigoruntu.js; Node 20+): cd web && node test/test_siteimage.js
// Eskiden yama ≈1,3 km/piksellik taban dokuyu ve uydurma büyük kraterleri gösteriyordu: çevresinden bulanık, renk lekeli bir daire.
import fs from 'fs';
import { register } from 'node:module';
register('./importmap_loader.mjs', import.meta.url);
const THREE = await import('three');
const { SiteImage, DUZEYLER, kapsam, araziGolgelendirici } = await import('../js/yuzey3b/arazigoruntu.js');
const { FS_MOON } = await import('../js/gezegen3b/bodyshaders.js');
const { LUNAR_SITES, siteOf } = await import('../js/moonsite.js');
const { craterField, PATCH_R } = await import('../js/yuzey3b/araziuret.js');

let fail = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ek ? ' — ' + ek : ''}`); if (!ok) fail++; };
const yerler = Object.keys(LUNAR_SITES).map(siteOf), uv = (lat, lon) => [(lon + 180) / 360, (lat + 90) / 180];
const uygula = ([a, b, c, d], [u, v]) => [u * a + c, v * b + d];

// ---------------------------------------------------------------- kapsam
{
  let icte = true, hiza = 0, enBuyuk = 0;
  for (const y of yerler) for (const d of DUZEYLER) {
    const k = kapsam(d, y.latDeg, y.lonDeg), dLat = d[1] / 30.323, dLon = dLat / Math.cos(y.lat), s = 180 / 2 ** d[0];
    for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) if (uygula(k.xf, uv(y.latDeg + a * dLat * 0.999, y.lonDeg + b * dLon * 0.999)).some((v) => v < 0 || v > 1)) icte = false;
    // ilk parçanın kuzeybatı köşesi görüntünün sol üstü, son parçanın güneydoğu köşesi sağ altı
    const sol = uygula(k.xf, uv(90 - k.y0 * s, k.x0 * s - 180)), sag = uygula(k.xf, uv(90 - (k.y0 + k.ny) * s, (k.x0 + k.nx) * s - 180));
    hiza = Math.max(hiza, Math.abs(sol[0]), Math.abs(sol[1] - 1), Math.abs(sag[0] - 1), Math.abs(sag[1])); enBuyuk = Math.max(enBuyuk, k.nx * 256, k.ny * 256);
  }
  check('altı iniş yerinde her düzey istenen uzaklığı kapsar', icte);
  check('görüntü köşeleri parça köşelerine oturur', hiza < 1e-9, hiza.toExponential(1));
  check('dokular 2048 pikseli geçmez (telefon sınırı)', enBuyuk <= 2048, `${enBuyuk}`);
  check('en kaba düzey yamanın tamamını örter', DUZEYLER[0][1] > PATCH_R);
}
// ---------------------------------------------------------------- gölgelendirici
{
  const kaynak = THREE.ShaderLib.standard.fragmentShader, s = araziGolgelendirici(kaynak);
  check('üç ekleme noktası da bulunur (three sürümü değişirse sessizce düşmesin)', ['void main() {', '#include <map_fragment>', '#include <lights_fragment_end>'].every((x) => kaynak.split(x).length === 2)
    && !s.includes('#include <map_fragment>') && s.includes('araziKat(aIsik') && s.includes('reflectedLight.directSpecular = vec3(0.0)'));
  const ayni = [['exp2(kz.b * 0.5 - 0.1)', 'exp2(aKz.b * 0.5 - 0.1)'], ['* 5.0 - 0.5)', 'exp2(aKz.g * 5.0 - 0.5)'], ['vec3(1.99 * km, 1.01 * (1.0 + km), 1.99) / (1.0 + km), kz.a)', 'vec3(1.99 * aKm, 1.01 * (1.0 + aKm), 1.99) / (1.0 + aKm), aKz.a)']];
  check('ton ve parlaklık bağıntısı Ay küresiyle aynı', ayni.every(([a, b]) => FS_MOON.includes(a) && s.includes(b)));
}
// ---------------------------------------------------------------- indirme
{
  const mu = { kazancMap: { value: null }, sunDir: { value: null } }, istek = [];
  let kapali = true;
  globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) }; globalThis.createImageBitmap = async () => ({ close() {} });
  const katman = { url: (z, x, y) => `${z}/${y}/${x}`, getBlob: async (u, { signal }) => { istek.push(u); if (kapali) throw new Error('ağ yok'); if (signal.aborted) throw new Error('bırakıldı'); return {}; } };
  const G = new SiteImage(katman, mu, false), V = G.uniforms.siteVar.value;
  G.update(yerler[0]); await G.is; G.update(yerler[0]);
  check('ağ yokken taban doku kalır', V.toArray().join() === '0,0,0' && G.uniforms.siteImg0.value === G.bos);
  kapali = false; istek.length = 0; G.birak(); G.update(yerler[0]); await G.is;
  const k = DUZEYLER.map((d) => kapsam(d, yerler[0].latDeg, yerler[0].lonDeg));
  check('her parça bir kez istenir, kaba düzey önce', istek.length === new Set(istek).size && istek.length === k.reduce((a, q) => a + q.nx * q.ny, 0) && istek[0].startsWith('8/') && istek.at(-1).startsWith('10/'), `${istek.length} parça`);
  G.update(yerler[0], performance.now() + 1000);
  check('gelen düzeyler belirir; doku tek kanallı', V.toArray().join() === '1,1,1' && G.uniforms.siteImg2.value.format === THREE.RedFormat);
  G.update(yerler[3]); G.birak(); await G.is;
  check('iniş yeri değişince eski görüntü yamada kalmaz', V.toArray().join() === '0,0,0' && [0, 1, 2].every((i) => G.uniforms['siteImg' + i].value === G.bos));
  check('düşük bellekte ara düzey atlanır', new SiteImage(katman, mu, true).duzeyler.map((d) => d[0]).join() === '8,10');
}
// ---------------------------------------------------------------- uydurma kraterler görüntüyle çelişmez
{
  let derin = 0; for (let i = 0; i < 40000; i++) derin = Math.min(derin, craterField((i % 200) * 0.021, Math.floor(i / 200) * 0.021)[0]);
  check('üretilen ayrıntı görüntünün seçemediği boyda kalır (çukur < 10 m)', derin > -0.01, `${(derin * 1000).toFixed(1)} m`);
  check('ızgaranın seçemediği yerde üretilen ayrıntı yok', craterField(20.3, 11.7, 0.3).every((v) => v === 0));
}
check('Kaguya parçaları tarayıcı önbelleğini paylaşır', /this\.katman\.getBlob\(this\.katman\.url\(/.test(fs.readFileSync(new URL('../js/yuzey3b/arazigoruntu.js', import.meta.url), 'utf8')));
process.exit(fail ? 1 : 0);
