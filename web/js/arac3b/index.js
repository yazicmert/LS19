// Görev aracının 3B çizimi: iniş aracı, kademeler, motor alevleri, RCS iticileri, ayrılan kademeler, Ay tozu. Fizik, kamera ve etiketler dışarıdadır (docs/modeller.md).
//   const a = new Arac(scene, { isit, gunesI }); await a.yukle(base); a.kur();        // kur
//   a.tasarim(kademeSayisi, 'sivb'); a.guncelle(kare); a.efektGuncelle(kare, { h, fov, pr });  // tasarım değişince; her kare
//   a.sifirla(); a.gizle();                                                            // yeni görev; araç görünmezken
// Roketler (kalkış sahnesi, roket kartı): makeLaunchVehicle, splitAbove, LAS_Y. Kendi girişi olan iki parça ancak gerekince iner: roketkutusu.js (roket kartındaki
// 3B kutu), kullanici.js (kullanıcının kendi modeli; dosyayı agwork.js iş parçacığında agcoz.js çözer).
export { Arac } from './arac.js';
export { MODEL_PLACE } from './modeller.js';
export { makeLaunchVehicle, splitAbove, LAS_Y } from './roket.js';
