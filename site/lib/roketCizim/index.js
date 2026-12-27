// kaynaklı roket çizimleri: biçimi ve boyası yayımlanmış belge ve resimlerden okunan roketler. Kayıt: slugs (roket sayfaları), kaynak
// ([ad, adres]: bakılan belge ve resimler), alt (motor çanlarının altındaki boşluk, m), govde (alttan üste parçalar), yan (yan iticiler).
// Parça: no ('1'…, 'F' kaporta), l boy, p kesit, zemin renk, yz yüzey, boya katmanlar (lib/roketBoya.js), ek dış parçalar (lib/roketEk.js),
// can motor çanları, ic iç parçaların sığdığı silindir, sar alttakini sarma boyu. Listede olmayan roket boyasız, ölçülerden çizilir.
// Yalnız sunucuda okunur: sayfa tarayıcıya kendi roketinin kaydını yollar, hepsini değil.
import abd from './abd.js';
import avrupa from './avrupa.js';
import cin from './cin.js';
import japonya from './japonya.js';
import hindistan from './hindistan.js';
import rusya from './rusya.js';

export const CIZIMLER = [...abd, ...avrupa, ...japonya, ...cin, ...hindistan, ...rusya];
const BUL = new Map(CIZIMLER.flatMap((c) => c.slugs.map((s) => [s, c])));
export const cizimOf = (slug) => BUL.get(slug) || null;
