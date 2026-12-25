// Tek tek çizilen tasarımlar (modeli tools/uydu/<grup>.py üretir). Girdi:
//   { key, en, tr, bus: ['GCAT gövde adı', …], name: /AD/ (BÜYÜK harfli katalog adı; isteğe bağlı), ids: [NORAD, …] (isteğe bağlı),
//     ref: ['Kaynak', 'https://…'] ölçü belgesi | yok, img: ['Kaynak', 'https://…'] çizerken bakılan resim | yok, approx: true → yalnız biçim biliniyor }
import geo1 from './geo1.js';
import geo2 from './geo2.js';
import cin1 from './cin1.js';
import cin2 from './cin2.js';
import rus from './rus.js';
import kucuk1 from './kucuk1.js';
import kucuk2 from './kucuk2.js';
import kucuk3 from './kucuk3.js';
import buyuk from './buyuk.js';
import kup from './kup.js';

export const DESIGNS = [...geo1, ...geo2, ...cin1, ...cin2, ...rus, ...kucuk1, ...kucuk2, ...kucuk3, ...buyuk, ...kup];
