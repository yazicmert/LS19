// roket motorunu geliştiren ya da yapan kurum. Kurum kodu GCAT motor tablosundan (engines.tsv Manufacturer → rockets.json eng.mk; soru işaretli kod
// yazılmaz). GCAT tesisin o günkü adını verir: burada okunur adı ve bugünkü sahibi. GCAT kimi motorda tasarım bürosunu, kiminde fabrikayı yazar;
// satırın adı bu yüzden "geliştiren ya da yapan". Listede olmayan kod (yalnız ülke ya da ordu yazan KP, IR, KPA; GCAT'in roket fabrikasına
// yazdığı TIANJ ve CALT motorları) gösterilmez. Kod: [en, tr | null (aynı), şirket sayfası | null]
const AK = ['Academy of Aerospace Liquid Propulsion Technology (CASC)', 'Sıvı Yakıtlı Uzay İtki Teknolojisi Akademisi (CASC)', 'casc'];
const NG = (en) => [`Northrop Grumman (formerly ${en})`, `Northrop Grumman (eskiden ${en})`, 'northrop-grumman'];
const KURUM = {
  SPX: ['SpaceX', null, 'spacex'], SPXTX: ['SpaceX', null, 'spacex'], RLABU: ['Rocket Lab', null, 'rocket-lab'], BLORTX: ['Blue Origin', null, 'blue-origin'], BLORH: ['Blue Origin', null, 'blue-origin'],
  FFLY: ['Firefly Aerospace', null, 'firefly'], RELSP: ['Relativity Space', null, 'relativity'], ASTRV: ['Astra', null, 'astra'], VORB: ['Virgin Orbit', null, 'virgin-orbit'], ABLSS: ['ABL Space Systems', null, 'abl'],
  ISAR: ['Isar Aerospace', null, 'isar'], GILM: ['Gilmour Space', null, 'gilmour'], INNOSP: ['Innospace', null, 'innospace'], SKYRT: ['Skyroot Aerospace', null, 'skyroot'], IAI: ['Israel Aerospace Industries', null, 'iai'],
  XIDO: ['Galactic Energy', null, 'galactic-energy'], LANDSP: ['LandSpace', null, 'landspace'], TIANB: ['Space Pioneer', null, 'space-pioneer'], JZYJ: ['Jiuzhou Yunjian', null, null], AVIO: ['Avio', null, 'avio'],
  EUROPK: ['Europropulsion', null, null], SEP: ['ArianeGroup (formerly SEP, Vernon)', 'ArianeGroup (eskiden SEP, Vernon)', 'arianegroup'], SNECMA: ['ArianeGroup (formerly Snecma)', 'ArianeGroup (eskiden Snecma)', 'arianegroup'],
  EMASH: ['NPO Energomash', null, null], KBKHA: ['KBKhA (Chemical Automatics Design Bureau)', 'KBKhA (Kimyasal Otomatik Tasarım Bürosu)', null], ISAEV: ['KB Khimmash (Isaev)', null, null], KHMM: ['KB Khimmash (Isaev)', null, null],
  VORO: ['Voronezh Mechanical Plant', 'Voronej Mekanik Fabrikası', null], NKE: ['Kuznetsov, Samara', null, null], YUZH: ['Yuzhnoye Design Office', 'Yujnoye Tasarım Bürosu', null],
  SLREC: AK, ARMT: ['Academy of Aerospace Solid Propulsion Technology (CASC)', 'Katı Yakıtlı Uzay İtki Teknolojisi Akademisi (CASC)', 'casc'], HEXI: ['CASIC 6th Academy', 'CASIC 6. Akademi', null],
  NISST: ['IHI Aerospace (formerly Nissan)', 'IHI Aerospace (eskiden Nissan)', null], MHIME: ['Mitsubishi Heavy Industries', null, null], JAXA: ['JAXA', null, null],
  VSSC: ['ISRO, Vikram Sarabhai Space Centre', 'ISRO, Vikram Sarabhai Uzay Merkezi', null], ISRO: ['ISRO', null, null], KARI: ['Korea Aerospace Research Institute', 'Kore Havacılık ve Uzay Araştırma Enstitüsü', null],
  ADD: ['Agency for Defense Development (South Korea)', 'Savunma Geliştirme Ajansı (Güney Kore)', null], NADA: ['National Aerospace Development Administration (North Korea)', 'Ulusal Uzay Geliştirme İdaresi (Kuzey Kore)', null],
  IRGC: ['Islamic Revolutionary Guard Corps', 'İslam Devrim Muhafızları', null], RAFL: ['Rafael', null, null],
  PWFL: ['Aerojet Rocketdyne (formerly Pratt & Whitney)', 'Aerojet Rocketdyne (eskiden Pratt & Whitney)', null], RDYNE: ['Aerojet Rocketdyne (formerly Rocketdyne)', 'Aerojet Rocketdyne (eskiden Rocketdyne)', null], AJSP: ['Aerojet Rocketdyne', null, null],
  ATKH: NG('Hercules, ATK'), OATKH: NG('Orbital ATK'), NGISH: ['Northrop Grumman', null, 'northrop-grumman'], NGISP: ['Northrop Grumman', null, 'northrop-grumman'], THKU: NG('Thiokol'), HERC: NG('Hercules'),
};
// GCAT'in fabrikaya ya da roketin sahibine yazdığı, başka kaynağın geliştireni açıkça söylediği motorlar: [ad, kurum, kaynak]
const W = (t) => [`Wikipedia, ${t.replace(/_/g, ' ')}`, `https://en.wikipedia.org/wiki/${t}`];
const AYRI = [[/^YF-100K?$/, AK, W('YF-100')], [/^YF-115$/, AK, W('YF-115')], [/^YF-102[RV]?$/, AK, W('YF-102_(rocket_engine)')], [/^YF-77$/, AK, W('YF-77')],
  [/^11D458$/, ['NIIMash, Nizhnyaya Salda', 'NIIMaş, Nijnyaya Salda', null], W('Research_and_Development_Institute_of_Mechanical_Engineering')],
  [/^Kairos Stage [123]$/, ['IHI Aerospace', null, null], ['NASASpaceflight, Space One Kairos', 'https://www.nasaspaceflight.com/2024/03/space-one-kairos/']]];
// GCAT kodunun motorun türüne uymadığı ya da kuşkulu olduğu motorlar: CZ-11-1 katı yakıtlı, kod sıvı yakıt akademisi; Kairos'un son kademesi
const YOK = /^(CZ-11-1|Kairos PBS)$/;
// → { ad: {en, tr}, co, src: null (GCAT) | [ad, adres] } | null
export function motorKurum(engine, code) {
  if (!engine || YOK.test(engine)) return null;
  const a = AYRI.find(([re]) => re.test(engine)), k = a ? a[1] : KURUM[code];
  return k ? { ad: { en: k[0], tr: k[1] || k[0] }, co: k[2], src: a ? a[2] : null } : null;
}
