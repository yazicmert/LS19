// Dünya'nın ve Ay'ın yakından görünen yüzeyi: yakınlaştıkça gelen NASA parçaları, Ay'a iniş arazisi, Dünya'nın görev günündeki bulutları ve mevsimi.
// Küreler ve gölgelendiricileri gezegen3b'de; künye metinleri ve düğmesi dışarıdadır (surfacebadge.js; docs/modeller.md).
//   const y = new Yuzey({ dunya, ay, eu, mu, RE, RM, renderer, base, lowMem }); y.guncelle({ camera, H, secili });          // her kare; y.mesgul, y.durum
//   const a = new InisArazisi(scene, RM); a.kur({ site, mu, harita, katman, lowMem }); a.yerSec(site); a.yerlestir({ … });     // yer değişince; her kare
//   const c = new CanliDunya(renderer); c.eu = eu; c.setRealClouds(ms); c.setSeason(ms);                                       // görev kurulunca
// İş parçacıkları: araziwork.js (yama), mevsimwork.js (mevsim oranı).
export { Yuzey, EARTH_E2, ayKazanci } from './katmanlar.js';
export { InisArazisi } from './arazi.js';
export { CanliDunya } from './canlidunya.js';
