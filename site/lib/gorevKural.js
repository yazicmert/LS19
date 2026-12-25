// görev kaydının kuralları (saf; scripts/gorevler.mjs kullanır, test/test_gorev.mjs dener): GCAT kodlarının anlamı, ad temizliği ve
// kaynaklardaki bilinen yanlışların elle düzeltmeleri. Düzeltmeler veri yeniden üretilince kaybolmasın diye burada durur.

// GCAT LaunchCode'un ikinci harfi: S başarılı, F başarısız, E rampada patlama, A motor ateşlendikten sonra iptal (E ve A'da kalkış yoktur).
// Ardındaki sayı başarı yüzdesi ("OS75"): kısmi başarı. 75'in altı GCAT'te F harfi alır.
export function outcomeOf(code) {
  const [, h, pct] = /^\S([A-Z])(\d*)/.exec(String(code || '').trim()) || [];
  if (h === 'E' || h === 'A') return { ok: 'F', nl: h };                    // nl: kalkış olmadı (lib/gorevler.js sonucu "N" yapar)
  if (h === 'S') return { ok: pct ? 'P' : 'S' };
  return { ok: h === 'F' ? 'F' : 'P' };
}
// uçuş adındaki GCAT iç notu ("Luna-5    [8K78/E6?]", "-  [NOSS4]") atılır, boşluklar teklenir; geriye ad kalmazsa null
export function cleanName(s) {
  const x = String(s || '').replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\s+/g, ' ').replace(/ \?$/, '?').trim();
  return x && x !== '-' ? x : null;
}
// GCAT adındaki yazım yanlışları
export const NAMES = { '2008-052': 'Chandrayaan-1' };

// tür: fırlatmanın amacı. Üst kademesi kaçan uydular GCAT'te "derin uzay" kodlu; uzaya giderken Ay'ın ya da Venüs'ün yanından geçen
// gözlemevleri o cisme gitmiş görünüyor; başarısız ya da henüz varmamış sondaların hedefi kayıtta yok
const KIND_TAGS = {
  sat: ['2009-057', '2010-015', '2013-008', '2014-015', '2014-048', '2016-067', '2023-154', '1997-086'],                      // DMSP F18/F19, X-37B, Landsat 8, WorldView-3/4, Kuiper; Asiasat 3
  deep: ['1978-079', '1992-044', '1994-071', '2001-027', '2006-047', '2018-038', '2018-065', '2020-010'],                    // ISEE-3, Geotail, Wind, WMAP, STEREO, TESS, Parker, Solar Orbiter
  moon: ['1958-F09', '1958 ETA', '1958-F19', '1959-E02', '1959-F09', '1960-F11', '1960-F18',                                  // Able/Pioneer Ay sondaları
    '1960-U01', '1960-F06', '1966-017', '1968-F01', '1970-F02',                                                               // E-3, E-6S/LS, E-8-5
    '1967-021', '1967-032', '1967-F11', '1967-F12', '1968-013', '1968-F03', '1968-E01', '1969-F01', '1969-F14'],              // L-1 (Zond)
  planet: ['1960-F12', '1960-F14', '1961 BET', '1962-F07', '1962 A PHI', '1962 B IOT', '1963-044', '1964-F01', '1964-073', '1965-094',
    '1969-F06', '1969-F07', '1971-F04', '1971-042',                                                                           // 1M, 1VA, 2MV, 3MV, 2M, 3MS; Mariner 1, 3, 8
    '1985-001', '1985-056', '1985-073', '2002-034',                                                                           // Sakigake, Giotto, Suisei, CONTOUR (kuyrukluyıldız)
    '2021-093', '2023-157', '2024-180', '2024-182', '2025-114', '2025-260', '2026-236'],                                      // Lucy, Psyche, Hera, Europa Clipper, Tianwen-2, ESCAPADE, MMX
};
export const KIND_OF = new Map(Object.entries(KIND_TAGS).flatMap(([k, tags]) => tags.map((t) => [t, k])));
// insanlı araç kodlu (PH) ama ekipsiz kalkan fırlatma: Shenzhou 22, Shenzhou 21 ekibinin dönüş aracı olarak boş gönderildi
export const UNCREWED = new Set(['2025-272']);

// SpaceShipTwo'nun atmosfer içi denemeleri (GF süzülüş, CF soğuk akış, PF motorlu, CC taşıyıcıda; VF-02 motor ateşlenmeden döndü): LL2 bunları
// alt yörünge uçuşu sayar, ama uzaya çıkmadılar. Uzaya (80 km üstü) ilk çıkış VP-03. Unity 24 (26 Nisan 2023) motorsuz süzülüştü
export const atmospheric = (f) => /SpaceShipTwo/.test(f.lv || '') && /\b(?:GF|CF|PF|CC)\d+\b|\bVF-02\b|\bUnity 24\b/.test(f.name || '');
// uçuş uzaya çıktı mı (80 km üstü). Çıkmayanlar: atmosfer içi denemeler, Apollo 1 (rampada yangın), Soyuz T-10-1 (rampada kurtarma kulesiyle
// kaçış) ve STS-51-L (kalkıştan 73 saniye sonra parçalandı). Kişi ve uçuş sayıları, uzayda geçen süre hep bu kurala bakar
export const reachedSpace = (f) => !atmospheric(f) && !/^Apollo 1 \(|T-10-1|^STS-51-L$/.test(f.name || '');
// 80 km'yi geçip 100 km'nin (Kármán çizgisi) altında kalan uçuşlar: SpaceShipTwo'nun hepsi; X-15'in Flight 90 (106 km) ve 91 (108 km) dışındakileri
export const below100 = (f) => /SpaceShipTwo/.test(f.lv || '') || (/X-15/.test(f.lv || '') && !/^Flight 9[01]$/.test(f.name || ''));

// Launch Library 2'nin eksik ya da yanlış dönüş anları (UTC). Kaynak: GCAT DDate; Apollo: NASA SP-4029 (suya iniş)
const END = {
  '1965-024': '1965-03-23T19:16:31Z', '1965-043': '1965-06-07T17:12:11Z', '1969-099': '1969-11-24T20:58:24Z', '1971-063': '1971-08-07T20:45:53Z',
  '1972-031': '1972-04-27T19:45:05Z', '1972-096': '1972-12-19T19:24:59Z', '1982-022': '1982-03-30T16:04:45Z', '1983-116': '1983-12-08T23:47:24Z',
  '1991-080': '1991-12-01T22:34:42Z', '1992-026': '1992-05-16T20:57:38Z', '1993-037': '1993-07-01T12:52:16Z', '2000-070': '2001-05-06T05:41:28Z',
  '2001-010': '2001-03-21T07:31:42Z', '2009-053': '2010-03-17T11:24:04Z', '2018-098': '2019-06-25T02:48:54Z', '2021-084': '2021-09-18T23:06:49Z',
  '2026-113': '2026-11-29T21:21:00Z',                                       // LL2'nin dönüş anı doğru, süresi 6 saat eksik
};
// kalkış anı yanlış uçuş: X-15 Flight 77 LL2'de iki saat erken (süresi 2 sa 10 dk görünüyordu); J. McDowell, insanlı uçuş veritabanı
const FLIGHT = { 'Flight 77': { t: '18:59', dur: 584, end: '1963-01-17T19:09:21Z' } };
export const fixFlight = (f) => (FLIGHT[f.name] ? { ...f, ...FLIGHT[f.name] } : f);
// uçuşun süresi ve dönüşü: { dur, end }. Dönmemiş uçuşun süresi verinin alındığı gündeki değerdir, yazılmaz
export function flightTime(f) {
  const end = END[f.tag] || f.end || null;
  if (END[f.tag]) return { dur: Math.round((Date.parse(end) - Date.parse(`${f.d}T${f.t || '00:00'}Z`)) / 1000), end };
  if (!end || !f.dur) return end && f.dur == null && end.slice(0, 16) !== `${f.d}T${f.t}` ? { end } : {};
  return { dur: f.dur, end };
}

// LL2 açıklamalarındaki yanlışlar (fırlatma etiketi → [aranan, yerine]): "communications" sözcüğü kaynakta "10"a dönüşmüş, birkaç ad ve sayı yanlış
const COMM = [/\b10( and Weather)? (satellites?)\b/, (_, w, s) => (w ? `communications and weather ${s}` : `communications ${s}`)];
const DESC = {
  '1983-089': [COMM], '1984-093': [COMM], '1984-113': [COMM], '1985-028': [COMM], '1985-048': [COMM], '1985-076': [COMM], '1985-092': [COMM], '1989-021': [COMM], '1990-002': [COMM],
  '1993-058': [[/Advanced 10 Technology/, 'Advanced Communications Technology']], '1996-001': [[/Japanese 16 spacecraft/, 'Japanese spacecraft']],
  '1961 TAU': [[/youngest person to reach space/, 'youngest person to orbit the Earth']],
  '1962 B DEL': [[/^Mercury-Atlas 6 /, 'Mercury-Atlas 8 ']],
  '1968-118': [[/the first flight of the mighty/, 'the first crewed flight of the mighty']],
  '1969-005': [[/Vladislav Volkov/, 'Aleksei Yeliseyev'], [/Pyotr Kolodin/, 'Yevgeny Khrunov']],
  '1976-093': [[/Yuri Malyshev/, 'Valery Bykovsky'], [/Gennady Strekalov/, 'Vladimir Aksyonov']],
};
export const fixDesc = (tag, s) => (s ? (DESC[tag] || []).reduce((x, [a, b]) => x.replace(a, b), s) : s);

// fırlatma bir yörüngeye (ya da kaçış yoluna) ulaştı mı: GCAT etiketi "-F" ise hayır, "-U" (yörünge kaydı yok) ise yalnız başarılı ve yakın
// noktası 100 km'nin üstündeyse evet. Ulaşmadıysa sayfa yörünge değil, varsa çıkılan en yüksek noktayı gösterir
export function reachedOrbit(m) {
  if (!m.tag || m.sub || m.nl || /-F/i.test(m.tag)) return false;
  return !/-U/i.test(m.tag) || (m.ok === 'S' && m.hp != null && m.hp >= 100);
}
export const HA_MAX = 150000;                                               // GCAT'te "150 000 km ve ötesi" için yazılan değer, ölçüm değil
