// Launch Library 2'nin bilinmeyeni yazma biçimleri: yer tutucular ("Unknown", "TBD", "N/A") ve görev adının içindeki işaretler.
// Kaynak kesin olmayan parçanın yanına "?" koyar ("Kosmos 2626?"), bilmediği parçanın yerine "TBD" yazar ("SatNet LEO Group TBD?").
// Site adı işaretsiz gösterir, neyin kesin olmadığını yanında sözle söyler; kaynağın yazdığı ad da (source) saklanır.
export const str = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const PLACEHOLDER = /^(unknown( (payload|pad|launch vehicle|launch location))?|tb[adc]\??|\?+|n\/a|none|details tb[adc]\.?)$/i;
export const known = (x) => { const v = str(x); return v && !PLACEHOLDER.test(v) ? v : null; };

// faydalı yük durumu: 'unknown' (yük açıklanmadı, ad gösterilmez), 'partial' (adın bir parçası kesin değil), 'known'
export function payloadState(name) {
  const v = known(name);
  if (!v || /^(unknown|tbd|tba)\b.*payload/i.test(v)) return 'unknown';
  return /\bTB[ADC]\b|\?/i.test(v) ? 'partial' : 'known';
}

// işaretin yeri → kesin olmayan parça; ilk uyan geçerli. Yakalanan metin etikette alıntılanır
const RULES = [
  ['groupMissing', /\bGroup\s+(?:TB[ADC]\b|\?)/i],                          // "SatNet LEO Group TBD?"
  ['group', /\bGroup\s+[^\s()?]*\d[^\s()?]*\?/i],                           // "Geely Constellation Group 07?"
  ['flightMissing', /\sL\?/],                                               // "OneWeb L?": L + fırlatma sırası
  ['part', /((?:[^\s()?]+\s+)?(?:No\.\s*)?[^\s()?]*\d[^\s()?]*)\?/i],       // "Glonass-K1 No. 21 (Kosmos 2621?)" → Kosmos 2621
  ['missing', /\bTB[AD]\b/i],
];
export function doubtOf(name) {
  for (const [kind, re] of RULES) { const m = re.exec(name); if (m) return { kind, text: m[1] || null }; }
  return { kind: 'whole', text: null };                                     // "KT-1 satellite?", "Mofang-01A (?)": parça okunamıyor
}
const unmarked = (name) => name.replace(/\sL\?|\(\s*(?:TB[ADC]\b)?\s*\??\s*\)|\bTB[ADC]\b\??|\?/gi, ' ')
  .replace(/\s+/g, ' ').replace(/\s+\)/g, ')').replace(/[\s\-–,:#]+$/, '').trim();

// { payload, name, doubt: { kind, text } | null, source: kaynağın yazdığı ad (yalnız gösterilenden farklıysa) }
export function missionName(raw) {
  const payload = payloadState(raw), source = str(raw);
  if (payload === 'known') return { payload, name: source, doubt: null, source: null };
  const name = payload === 'partial' ? unmarked(source) : '';
  return name ? { payload, name, doubt: doubtOf(source), source } : { payload: 'unknown', name: null, doubt: null, source: null };
}

// ekrana yazılan ad ve belirsizlik etiketi (L: sözlüğün launch bölümü); liste, kart, şirket sayfası, arama aynı ikisini kullanır
export const missionTitle = (L, mission) => mission.name || L.unknownPayload;
export const doubtText = (L, mission) => (mission.doubt ? L.doubt[mission.doubt.kind](mission.doubt.text) : null);
export const launchTitle = (L, launch) => [launch.vehicle, missionTitle(L, launch.mission)].filter(Boolean).join(' | ');
