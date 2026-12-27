// app.js parçalara bölündü (app*.js: sahne, fizik, film, çalışma alanları, tasarım, kare döngüsü, kontroller…): kaynağı okuyan sözleşme testleri hepsini tek metin olarak
// görür. Sıra açılış sırasıdır, app.js (başlatma) sondadır. Yeni bir parça eklenince yalnız bu liste güncellenir.
import fs from 'fs';
export const APP_PARTS = ['appzaman.js', 'app.js', 'appfilm.js', 'appkamera.js', 'appkumanda.js', 'appklavye.js', 'appyaprak.js', 'apptelefon.js'];
export const appSrc = () => APP_PARTS.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
