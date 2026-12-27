// app.js parçalara bölündü (app*.js: sahne, fizik, film, çalışma alanları, tasarım, kare döngüsü, kontroller…): kaynağı okuyan sözleşme testleri hepsini tek metin olarak
// görür. Sıra açılış sırasıdır, app.js (başlatma) sondadır. Yeni bir parça eklenince yalnız bu liste güncellenir.
import fs from 'fs';
export const APP_PARTS = ['appekran.js', 'appzaman.js', 'appfizik.js', 'appfilm.js', 'apparac.js', 'appbrif.js', 'appaybrif.js', 'appkalkis.js', 'appaylink.js', 'apptasarim.js',
  'appsecim.js', 'appnominal.js', 'approket.js', 'appgok.js', 'appkamera.js', 'appalan.js', 'appadres.js', 'appmotor.js', 'appileti.js', 'appkare.js', 'appkumanda.js', 'appklavye.js',
  'appyaprak.js', 'apptelefon.js', 'app.js'];
export const appSrc = () => APP_PARTS.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
