// Kalkış sahnesinin 3B çizimi: rampa ve yapıları, uydu görüntülü zemin, OSM binaları ve bitkileri, bulutlar, gökyüzü, kalkan roket, dumanı ve ayrılan parçaları.
// Uçuşun fiziği, oynatıcı ve kameralar dışarıdadır (ascentplay.js, ascentstep.js, ascentpose.js; docs/modeller.md).
//   const k = new Kalkis({ scene, camera, renderer, canvas, arac }); k.base = '…/';
//   await k.onYukle(spec); await k.kur(spec);                      // ön yükle; kur (arac3b'nin yerine roket)
//   k.durum({ cut, hidden, thr, h, …, debris }); k.yerlestir(rel);  // uçuş adımı; her kare, kameraya göre
//   k.hava(cloudState(saat)); await k.kur(null);                   // gerçek hava; bırak
// Zemin, bina, doğa ve bulut katmanları tek başına da kurulur (gozlemyeri.js). Karolar ve binalar iş parçacıklarında hazırlanır (zeminwork.js, osmwork.js).
export { Kalkis } from './kalkis.js';
export { PadGround, PUS_RENGI, zeminAgi } from './zemin.js';
export { OsmBuildings } from './bina.js';
export { OsmNature, inPolygon } from './doga.js';
export { CloudLayers, cloudState, hazeLength, sunDim, wxSummary } from './bulut.js';
export { padKey } from './rampa.js';
