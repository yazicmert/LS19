// ülke bilgisi (uydular, roketler, gezegen görevleri): GCAT devlet kodu → ortak anahtar ve dile göre ad. Saf (sunucu, istemci, betik ve test).
// Kaynak kodlar GCAT'in: uydularda satcat "State" (yükün sahibi olan devlet, fırlatıldığı zamanki haliyle), gezegen görevlerinde lprcat ve
// landercat "State" (görevin her parçası; Cassini ABD, Huygens ESA), roketlerde üreticinin orgs "StateCode"u (data/rockets.json state).
// Anahtar: ISO 3166 karşılığı olan ülkelerde ISO kodu (GCAT'in tek harfli uluslararası taşıt kodları çevrilir: J → JP, F → FR, UK → GB),
// tarihsel devletlerde ve uluslararası kuruluşlarda GCAT kodu (SU Sovyetler Birliği, I-ESA Avrupa Uzay Ajansı). Böylece fırlatma üslerinin
// ISO kodlarıyla (data/sites.json cc) aynı dili konuşur ve adres süzgeci (?country=JP) okunur kalır.
// Çok uluslu kuruluşlar tek bir ülkeye yazılmaz: "Avrupa (ESA)", "Avrupa (EUMETSAT)" gibi grup adıyla görünür.
export const ISO_OF = { J: 'JP', F: 'FR', D: 'DE', I: 'IT', UK: 'GB', L: 'LU', E: 'ES', N: 'NO', S: 'SE', T: 'TH', P: 'PT', B: 'BE', UAE: 'AE', MYM: 'MM' };
const NOT_ISO = new Set(['SU']);                                         // ISO'da "SU" ayrılmış; Intl onu Rusya diye adlandırır
// ISO'da olmayanlar: [İngilizce, Türkçe]
export const NAMES = {
  SU: ['Soviet Union', 'Sovyetler Birliği'], BGN: ['Bulgaria (People’s Republic)', 'Bulgaristan Halk Cumhuriyeti'],
  CSSR: ['Czechoslovakia', 'Çekoslovakya'], CSFR: ['Czechoslovakia (CSFR)', 'Çekoslovakya (ÇSFC)'], HKUK: ['Hong Kong (British)', 'Hong Kong (İngiliz yönetimi)'],
  'I-ELDO': ['Europe (ELDO)', 'Avrupa (ELDO)'], CYM: ['Cayman Islands', 'Cayman Adaları'], HK: ['Hong Kong', 'Hong Kong'],
  ESIB: ['Balearic Islands', 'Balear Adaları'],
  'I-ESA': ['Europe (ESA)', 'Avrupa (ESA)'], 'I-ESRO': ['Europe (ESRO)', 'Avrupa (ESRO)'], 'I-EUM': ['Europe (EUMETSAT)', 'Avrupa (EUMETSAT)'],
  'I-EUT': ['Europe (Eutelsat)', 'Avrupa (Eutelsat)'], 'I-EU': ['European Union', 'Avrupa Birliği'],
  'I-INT': ['International (Intelsat)', 'Uluslararası (Intelsat)'], 'I-INM': ['International (Inmarsat)', 'Uluslararası (Inmarsat)'],
  'I-ARAB': ['Arab League (Arabsat)', 'Arap Birliği (Arabsat)'], 'I-RASC': ['Africa (RASCOM)', 'Afrika (RASCOM)'], 'I-NATO': ['NATO', 'NATO'],
};
// GCAT kodundaki kuşku ve gizlilik işaretleri atılır ("US?" → US)
const clean = (c) => String(c ?? '').replace(/[?*\s]/g, '');
// GCAT kodu → ortak anahtar (boşsa null)
export function ccKey(code) {
  const c = clean(code); if (!c || c === '-') return null;
  if (ISO_OF[c]) return ISO_OF[c];
  return c;
}
// ISO kodundan ülke adı: tarayıcı/Node'un kendi listesinden (ISO 3166), dile göre; bilinmiyorsa kodun kendisi
export function countryName(lang, cc) {
  if (!cc) return '';
  try { return new Intl.DisplayNames([lang === 'tr' ? 'tr' : 'en'], { type: 'region' }).of(cc) || cc; } catch { return cc; }
}
// ortak anahtarın adı: ISO'da olmayanlar yukarıdaki listeden, ötekiler Intl'den (dil ve anahtar başına bir kez; katalog 17 000 satır)
const LABELS = new Map();
export function countryLabel(lang, key) {
  if (!key) return '';
  const id = `${lang === 'tr' ? 'tr' : 'en'}|${key}`; let v = LABELS.get(id);
  if (v == null) {
    const n = NAMES[key];
    v = n ? n[lang === 'tr' ? 1 : 0] : /^[A-Z]{2}$/.test(key) && !NOT_ISO.has(key) ? countryName(lang, key) : key;
    LABELS.set(id, v);
  }
  return v;
}
// aramada tanınan öteki adlar (yaygın kısaltma ve eski adlar); ülke her iki dildeki adıyla da bulunur
const AKA = {
  US: ['ABD', 'USA', 'Amerika', 'America'], GB: ['İngiltere', 'UK', 'England', 'Britanya', 'Britain'], AE: ['BAE', 'UAE'], TR: ['Turkey'], SU: ['SSCB', 'USSR', 'Sovyet'],
  CZ: ['Çek Cumhuriyeti', 'Czech Republic'], NL: ['Holland'], CN: ['ÇHC', 'PRC'], 'I-ESA': ['ESA', 'AUA'], ZA: ['Güney Afrika Cumhuriyeti'],
};
export const countryNames = (key) => [...new Set([countryLabel('en', key), countryLabel('tr', key), ...(AKA[key] || [])])].filter(Boolean);
// bir kaydın bütün ülke anahtarları (sırası korunur, tekrarsız)
export const ccKeys = (codes) => [...new Set([].concat(codes || []).map(ccKey).filter(Boolean))];
// süzgeç seçenekleri: [anahtar, ad, sayı]; çoktan aza, eşitlikte ada göre. list: her kaydın anahtar dizisi
export function countryCounts(lang, list) {
  const m = new Map();
  for (const ks of list) for (const k of ks) m.set(k, (m.get(k) || 0) + 1);
  const coll = new Intl.Collator(lang === 'tr' ? 'tr' : 'en');
  return [...m.entries()].map(([k, n]) => [k, countryLabel(lang, k), n]).sort((a, b) => b[2] - a[2] || coll.compare(a[1], b[1]));
}
// adres parametresi: yalnız anahtar biçimi (ISO ya da GCAT kodu)
export const validCc = (s) => /^[A-Z][A-Z0-9-]{0,7}$/.test(String(s || ''));
// roketin ülkeleri: üreticinin devleti (GCAT orgs StateCode, data/rockets.json state). Ariane ve Vega ESA'nın programıdır (Arianespace işletir):
// önce "Avrupa (ESA)", ardından üreticinin ülkesi (ArianeGroup Fransa, Avio İtalya); iki süzgeçte de görünür
const ESA_LV = /^(Ariane|Vega)\b/;
export const rocketCountries = (v) => ccKeys([...(ESA_LV.test(v.name) ? ['I-ESA'] : []), ...(v.state || [])]);
