// hata sayfasının bölümü: yolun ilk parçasından hangi veri kaynağının yanıt vermediği ve nereye dönüleceği (saf). text: sözlükten { errTitle, errBody, retry, back }
const JPL = { href: '/asteroids', text: (L) => L.cat }, GP = { href: '/satellites', text: (L) => L.satcat }, LL = { href: '/launches', text: (L) => L.err.launches }, ANY = { href: '', text: (L) => L.err.any };
const BY = { sb: JPL, asteroids: JPL, sat: GP, satellites: GP, launches: LL };
export const errorSection = (seg) => (Object.hasOwn(BY, seg) ? BY[seg] : ANY);
