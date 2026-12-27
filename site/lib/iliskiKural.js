// Launch Library 2'nin fırlatma yeri → sitenin üs kimliği (data/sites.json slug). Saf tablo: sayfalar (lib/iliski.js) ve scripts/gorevler.mjs kullanır.
// Yalnız adı açıkça aynı olan yerler yazılıdır; olmayan yer null döner ve sayfada düz metin kalır.
const YER = [
  ['kennedy', /^Kennedy Space Center/], ['canaveral', /^Cape Canaveral/], ['vandenberg', /^Vandenberg/], ['starbase', /^SpaceX Starbase/], ['wallops', /^Wallops/],
  ['kodiak', /^Pacific Spaceport Complex/], ['kauai', /^Pacific Missile Range Facility/], ['edwards-afb', /^Edwards Air Force Base/], ['kwajalein', /^Ronald Reagan .*Kwajalein/],
  ['kourou', /^Guiana Space Centre/], ['alcantara', /^Alcântara/], ['mahia', /^Rocket Lab Launch Complex 1/], ['andoya', /^Andøya/], ['san-marco', /^Broglio/], ['hammaguir', /^Interarmy .*French Algeria/],
  ['baykonur', /^Baikonur/], ['plesetsk', /^Plesetsk/], ['vostochniy', /^Vostochny/], ['svobodniy', /^Svobodny/], ['kapustin-yar', /^Kapustin Yar/], ['yasniy', /^Dombarovskiy/],
  ['jiuquan', /^Jiuquan/], ['xichang', /^Xichang/], ['taiyuan', /^Taiyuan/], ['wenchang', /^Wenchang/], ['sriharikota', /^Satish Dhawan/],
  ['tanegashima', /^Tanegashima/], ['uchinoura', /^Uchinoura/], ['kii', /^Spaceport Kii/], ['naro', /^Naro/], ['sohae', /^Sohae/], ['tonghae', /^Tonghae/],
  ['palmachim', /^Palmachim/], ['semnan', /^Semnan/], ['shahroud', /^Shahrud/], ['bowen', /^Bowen/], ['woomera', /Woomera/],
];
// Hainan'ın ticari rampaları LL2'de Wenchang'ın altındadır, GCAT'te ve sitede ayrı üstür: rampa adından ayrılır
export function ll2Site(location, pad = null) {
  const slug = YER.find(([, re]) => re.test(location || ''))?.[0] || null;
  return slug === 'wenchang' && /commercial/i.test(pad || '') ? 'hainan-cls' : slug;
}
