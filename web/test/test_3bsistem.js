// 3B sistemin kuralı (docs/modeller.md): sitedeki her 3B nesneyi web/js/*3b/ kütüphaneleri kurar. Bu test kaynakları okur:
//   1) kütüphane dışında 3B nesne kurulmaz (yalnız matematik: vektör, dördey, matris, renk);
//   2) kütüphaneye dışarıdan yalnız girişinden (index.js ve gerekince inen parçalar) ulaşılır;
//   3) kütüphane arayüzü, dili ve uygulama durumunu tanımaz; kütüphaneler arası bağımlılık tek yönlüdür.
import fs from 'node:fs';

let fail = 0;
const check = (ad, L) => { console.log(`${L.length ? 'HATA ' : 'TAMAM'} ${ad}${L.length ? '\n   ' + L.join('\n   ') : ''}`); if (L.length) fail++; };
const JS = new URL('../js/', import.meta.url), oku = (f) => fs.readFileSync(new URL(f, JS), 'utf8');
// alttan üste: her kütüphane yalnız kendinden öncekilere dayanır
const KUTUPHANELER = ['model3b', 'temel3b', 'etki3b', 'gezegen3b', 'asteroit3b', 'uydu3b', 'arac3b', 'yuzey3b', 'kalkis3b'];
// index.js dışındaki girişler: ancak kullanılınca inen parçalar; three.js'siz saf veri (tur.js: iş parçacıkları da okur); model3b'nin iki dosyası (site/ ile ortak)
const EK_GIRIS = { model3b: ['yukle.js', 'uc.js'], uydu3b: ['tur.js'], etki3b: ['film.js'], arac3b: ['roketkutusu.js', 'kullanici.js'] };
const MATEMATIK = /^(Vector[234]|Quaternion|Euler|Matrix[34]|Color|Spherical|Box3|Sphere|Plane|Ray)$/;
const DISARIDAN = /^(vec3|engine|geo|mixin|israr|iscisoru|karehizi|karobellek|rastgele|rockets|usersat|usersart|veriindir)\.js$/;

const klasor = (k) => fs.readdirSync(new URL(k + '/', JS)).filter((f) => f.endsWith('.js')).map((f) => `${k}/${f}`);
const DIS = fs.readdirSync(JS).filter((f) => f.endsWith('.js')), KUT = KUTUPHANELER.flatMap(klasor);
// yorumlar atılır: yalnız kod sayılır
const kod = (f) => oku(f).replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const yollar = (s) => [...s.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\()\s*'(\.{1,2}\/[^']+\.js)'/g)].map((m) => m[1]);

check('bütün *3b klasörleri burada kayıtlı', fs.readdirSync(JS).filter((d) => /3b$/.test(d) && !KUTUPHANELER.includes(d)));
check('kütüphane dışında 3B nesne kurulmaz', DIS.flatMap((f) => [...kod(f).matchAll(/new THREE\.(\w+)/g)].filter((m) => !MATEMATIK.test(m[1])).map((m) => `${f}: new THREE.${m[1]}`)));
check('kütüphane dışında three/addons kullanılmaz', DIS.filter((f) => /'three\/addons/.test(kod(f))));
check('dışarıdan yalnız kütüphanenin girişi içe aktarılır', DIS.flatMap((f) => yollar(kod(f)).flatMap((y) => {
  const m = /^\.\/(\w+3b)\/(.+)$/.exec(y); return !m || m[2] === 'index.js' || (EK_GIRIS[m[1]] || []).includes(m[2]) ? [] : [`${f}: ${y}`]; })));
check('kütüphaneler birbirine yalnız girişten ve tek yönde bağlanır', KUT.flatMap((f) => { const k = f.split('/')[0], sira = KUTUPHANELER.indexOf(k);
  return yollar(kod(f)).flatMap((y) => { const m = /^\.\.\/(\w+3b)\/(.+)$/.exec(y); return !m || ((m[2] === 'index.js' || (EK_GIRIS[m[1]] || []).includes(m[2])) && KUTUPHANELER.indexOf(m[1]) < sira) ? [] : [`${f}: ${y}`]; }); }));
check('kütüphane arayüzü, dili ve uygulama durumunu tanımaz', KUT.flatMap((f) => yollar(kod(f)).flatMap((y) => {
  const m = /^\.\.\/([^/]+)$/.exec(y); return !m || DISARIDAN.test(m[1]) ? [] : [`${f}: ${y}`]; })));
check('her kütüphanenin girişi var ve belgede anlatılır', KUTUPHANELER.filter((k) => ['index.js', ...(EK_GIRIS[k] || [])].every((g) => !fs.existsSync(new URL(`${k}/${g}`, JS))) || !fs.readFileSync(new URL('../../docs/modeller.md', import.meta.url), 'utf8').includes(k + '/')));

console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti');
process.exit(fail ? 1 : 0);
