// görev yollarının cisimleri (yollar.mjs kullanır): Horizons kodları, yarıçap ve GM, dönme hızları. Ağ yok
const G = 6.6743e-20;                                                          // km³/(kg·s²)
// Horizons cisim kodları (yer: gezegen ya da "gezegen/uydu")
const MAJOR = { mercury: 199, venus: 299, moon: 301, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999,
  'mars/phobos': 401, 'mars/deimos': 402, 'jupiter/io': 501, 'jupiter/europa': 502, 'jupiter/ganymede': 503, 'jupiter/callisto': 504,
  'saturn/mimas': 601, 'saturn/enceladus': 602, 'saturn/tethys': 603, 'saturn/dione': 604, 'saturn/rhea': 605, 'saturn/titan': 606, 'saturn/hyperion': 607,
  'saturn/iapetus': 608, 'uranus/ariel': 701, 'uranus/umbriel': 702, 'uranus/titania': 703, 'uranus/oberon': 704, 'uranus/miranda': 705,
  'neptune/triton': 801, 'neptune/proteus': 808, 'pluto/charon': 901 };
// Horizons merkezi 7 haneli biçim ister (SBDB 20101955 → 2101955); Didymos'ta sistemin kütle merkezi. Merkez olarak tanımlı olmayan cisimlerde
// yakın geçişler Güneş merkezli iki vektörün farkından (araç − cisim; binlerce km'lik geçişlerde yörünge hataları önemsiz); yakın çalışma
// (Ryugu, Itokawa) şematik kalır: cismin yörünge hatası onun boyutunu aşabilir
const SMALL_CENTER = { didymos: 920065803 };
// dönme hızı, IAU WGCCRE 2015'ten (Archinal ve ark. 2018; derece/gün). Hyperion kaotik döner: yok
export const SPIN = { mercury: 6.1385108, venus: -1.4813688, moon: 13.17635815, mars: 350.89198226, jupiter: 870.536, saturn: 810.7939024, uranus: -501.1600928,
  neptune: 541.1397757, pluto: 56.3625225, 'mars/phobos': 1128.844585, 'mars/deimos': 285.161897, 'jupiter/io': 203.4889538, 'jupiter/europa': 101.3747235,
  'jupiter/ganymede': 50.3176081, 'jupiter/callisto': 21.5710715, 'saturn/mimas': 381.994555, 'saturn/enceladus': 262.7318996, 'saturn/tethys': 190.6979085,
  'saturn/dione': 131.5349316, 'saturn/rhea': 79.6900478, 'saturn/titan': 22.5769768, 'saturn/iapetus': 4.5379572, 'uranus/ariel': -142.8356681,
  'uranus/umbriel': -86.8688923, 'uranus/titania': -41.3514316, 'uranus/oberon': -26.7394932, 'uranus/miranda': -254.6906892, 'neptune/triton': -61.2572637,
  'neptune/proteus': 320.7654228, 'pluto/charon': 56.3625225 };

// Horizons'ta cismin ekvator düzlemi (BODY EQUATOR), boşluksuz kısaltmasıyla: sunucu zaman zaman tırnağı düşürüp boşluklu adı reddediyor
// (30 Aralık 2026; astroquery #3370)
export const EQUATOR = "'BODY'";

// planets.json → cisim tablosu. Küçük cisimler (gezegenler.mjs, JPL SBDB): yer "sb/<ad>", Horizons kimliği SPK numarası; ekvator çerçevesi
// tanımlı değil, yolları ekliptikte
export function bodyTable({ bodies, small = [] }) {
  const CODE = { ...MAJOR };
  for (const { slug, spk } of small) if (spk) CODE[`sb/${slug}`] = SMALL_CENTER[slug] || (spk >= 20000000 ? spk - 18000000 : spk);
  const smallOf = (place) => small.find((x) => `sb/${x.slug}` === place) || null;
  const moonOf = (place) => { const [p, m] = place.split('/'); return (bodies.find((x) => x.slug === p).moonList || []).find((x) => x.slug === m); };
  // yarıçap (km) ve GM (km³/s²); küçük cisimde GM yoksa 2 g/cm³ yoğunlukla
  function sizeOf(place) {
    const sb = smallOf(place);
    if (sb) { const R = (sb.D || 1) / 2; return { R, GM: sb.gm ?? G * (4 / 3) * Math.PI * (R * 1e3) ** 3 * 2000 }; }
    if (place.includes('/')) { const m = moonOf(place); return { R: m.r, GM: m.gm }; }
    const { phys } = bodies.find((x) => x.slug === place);
    return { R: phys.r, GM: G * phys.mass };
  }
  return {
    CODE, smallOf, moonOf, sizeOf,
    isSmall: (place) => place.startsWith('sb/'),
    planeOf: (place) => (place.startsWith('sb/') ? "'ECLIPTIC'" : EQUATOR),
    // küçük cismin Horizons hedef komutu (merkez olarak tanımlı olmayabilir)
    smallCmd(place) { const sb = smallOf(place); return sb.kind === 'comet' ? `DES=${sb.des}; CAP;` : `${sb.des};`; },
  };
}
