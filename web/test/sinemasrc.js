// cinema.js birkaç modüle bölündü (Cinema sınıfı + çekim listesi, kamera düzenekleri, akış, kurgu, bindirmeler, alt yazılar, kalkış açılışı): kaynağı okuyan
// sözleşme testleri hepsini tek metin olarak görür. Yeni bir parça eklenince yalnız bu liste güncellenir.
import fs from 'fs';
export const SINEMA_PARTS = ['cinema.js', 'cinetick.js', 'cineplan.js', 'cineoverlay.js', 'cinecues.js', 'cineascent.js', 'cineshots.js', 'cinerig.js', 'cinemath.js'];
const oku = (parts) => parts.map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
export const sinemaSrc = () => oku(SINEMA_PARTS);
