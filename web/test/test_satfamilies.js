// Uydu aileleri: ad/yörünge -> aile eşleşmeleri, model dosyaları (tek COLOR_0, makul boyut), gerçek model önceliği
import { FAMILIES, FAMILY_KEYS, familyOf, grupOf } from '../js/uydu3b/tur.js';
import { modelFor } from '../js/uydu3b/katalog.js';
import { standartKadir, kadir, boyuttanKadir, GOZ_SINIRI } from '../js/parlaklik.js';
import fs from 'fs';
let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('HATA', m); } else console.log('tamam', m); };
const f = (name, mm = 15, ecc = 0.001) => familyOf({ OBJECT_NAME: name, MEAN_MOTION: mm, ECCENTRICITY: ecc });
for (const k of FAMILY_KEYS) {
  if (FAMILIES[k].kod || FAMILIES[k].cizilmez) continue;          // dosyası yok: kodla kurulur ya da istasyonla birlikte çizilir
  const p = new URL(`../models/fam/${k}.glb`, import.meta.url), b = fs.readFileSync(p), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString());
  const at = j.meshes[0].primitives[0].attributes, acc = j.accessors[at.POSITION], ext = Math.max(...acc.max.map((m, i) => m - acc.min[i]));
  ok(j.meshes.length === 1 && at.COLOR_0 !== undefined && at.COLOR_1 === undefined, `${k}.glb: tek ağ, tek renk özniteliği`);
  ok(ext > 0.1 && ext < 40, `${k}.glb: boyut ${ext.toFixed(1)} m makul`);
}
ok(f('STARLINK-1008') === 'starlink_v1' && f('STARLINK-30107') === 'starlink_v2' && f('STARLINK-DTC 1') === 'starlink_v2', 'Starlink v1/v2');
ok(f('ONEWEB-0012') === 'oneweb' && f('KUIPER-00008') === 'kuiper' && f('QIANFAN-1') === 'flatsat' && f('GUOWANG 3') === 'flatsat', 'OneWeb, Kuiper, düz panelli');
ok(f('IRIDIUM 106') === 'iridium' && f('GLOBALSTAR M069') === 'globalstar', 'Iridium, Globalstar');
ok(f('NAVSTAR 43 (USA 132)', 2) === 'gnss' && f('BEIDOU-3 M1', 1.86) === 'gnss' && f('GSAT0201 (GALILEO 5)', 1.7) === 'gnss', 'seyrüsefer');
ok(f('FLOCK 4Q-16') === 'cubesat' && f('ICEYE-X5') === 'microsat', 'küçük uydular');
ok(f('SOMESAT-1', 1.0027, 0.0002) === 'geo' && f('YAOGAN-2') === 'bus', 'yörüngeden GEO, varsayılan gövde');
ok(FAMILY_KEYS.every((k) => FAMILIES[k].title && FAMILIES[k].note), 'aile başlık ve açıklamaları');
// gerçek (NASA) model önceliği: aile modeli yalnız gerçek modeli olmayanlara
ok(modelFor(26900, 'INTELSAT 902 (IS-902)').key === 'ssl1300' && /SSL-1300/.test(modelFor(26900, 'INTELSAT 902').note), 'ticari GEO -> SSL-1300 (açıklamalı)');
ok(modelFor(25560, 'SWAS').key === 'swas' && modelFor(27651, 'SORCE').key === 'sorce', 'SWAS, SORCE');
ok(modelFor(44714, 'STARLINK-1008') === null, 'Starlink gerçek modelsiz -> aile');
// istasyonlar: yalnız modüller; bırakılan küp uydular ve parçalar değil. Tiangong tek model, modülleri ayrıca çizilmez
const g = (name, mm = 15.5, ecc = 0.001) => grupOf({ OBJECT_NAME: name, MEAN_MOTION: mm, ECCENTRICITY: ecc });
ok(g('ISS (ZARYA)') === 0 && g('CSS (WENTIAN)') === 0 && g('ISS OBJECT YM') === 5 && g('ISS DEB') === 5, 'ISS OBJECT ve ISS DEB istasyon sayılmaz');
ok(g('COSMOS 1989 (ETALON 1)', 2.13) === 5 && g('ZHIHUI TIANWANG-1 01A', 1.86) === 5 && g('GSAT0201 (GALILEO 5)', 1.7) === 3 && g('NAVSTAR 43 (USA 132)', 2) === 3, 'seyrüsefer yalnız adla seçilir');
ok(f('CSS (TIANHE)') === 'tiangong' && f('CSS (WENTIAN)') === 'modul' && f('ISS (NAUKA)') === 'modul' && FAMILIES.modul.cizilmez, 'Tiangong kendi modeliyle, modüller istasyonla birlikte');
ok(modelFor(1, 'SIRIUS-A', 14.93) === null && modelFor(2, 'ASTRANIS UTILITYSAT', 1) === null && modelFor(3, 'ASTRA 1N', 1).key === 'ssl1300', 'SSL-1300 yalnız yer eşzamanlı uydulara; ASTRANIS, ASTRA değildir');
// parlaklık kestirimi: bilinmeyen boyut null, bir metrelik uydu çıplak gözle görünmez, istasyonlar görünür
const std = (n, id = 99999) => standartKadir({ OBJECT_NAME: n, NORAD_CAT_ID: id, MEAN_MOTION: 15, ECCENTRICITY: 0.001 });
ok(std('CUTE-1') === null && std('POLAR', 23802) === null && std('SPACEMOBILE-001') === null, 'boyutu bilinmeyen (ya da ölçüsü tel açıklığı olan) uyduya kadir uydurulmaz');
ok(std('ISS (ZARYA)', 25544) < 0 && std('CSS (TIANHE)', 48274) < 2 && std('HST', 20580) < 4.5 && std('FLOCK 4Q-16') > 9 && std('STARLINK-1008') === 7.2, `standart kadir: ISS ${std('ISS (ZARYA)', 25544).toFixed(1)}, Tiangong ${std('CSS (TIANHE)', 48274).toFixed(1)}, Hubble ${std('HST', 20580).toFixed(1)}, 3U ${std('FLOCK 4Q-16').toFixed(1)}`);
{ const AU = 1.496e8, yarim = kadir(5, [0, 0, 1000], [0, 0, 0], [AU, 0, 1000]), uzak = kadir(5, [0, 0, 2000], [0, 0, 0], [AU, 0, 2000]), dolu = kadir(5, [0, 0, 1000], [0, 0, 0], [0, 0, -AU]);
  ok(Math.abs(yarim - 5) < 1e-6 && Math.abs(uzak - 5 - 5 * Math.log10(2)) < 1e-6 && Math.abs(dolu - 5 + 2.5 * Math.log10(Math.PI)) < 1e-6, 'kadir: 1000 km ve 90°de standart; uzaklık 5·log, tam evrede 1,24 kadir daha parlak'); }
ok(Math.abs(boyuttanKadir(10) - boyuttanKadir(100) - 5) < 1e-9 && GOZ_SINIRI === 6, 'boyut on katına çıkınca 5 kadir parlak');
if (fail) process.exit(1);
console.log('TAMAM: test_satfamilies');
