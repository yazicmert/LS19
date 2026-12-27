// CelesTrak GP (OMM) kaydını okuma: çağ, fırlatma yılı, yaş ve cisim sınıfı (yeniden giriş tahmini, impact.js).

// assessSat'ın (objClass, ageYears ile) ve decayOf'un okuduğu GP alanları: iş parçacığına yalnız bunlar aktarılır (decaywork.js; test_decaywork.js denetler)
export const SAT_FIELDS = ['NORAD_CAT_ID', 'OBJECT_TYPE', 'OBJECT_NAME', 'OBJECT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'BSTAR', 'MEAN_MOTION_DOT'];

// GP çağı: CelesTrak saat dilimi yazmaz (UTC); 'Z' ya da ±ss:dd taşıyan değer olduğu gibi okunur. Okunamazsa NaN.
export function parseEpoch(s) {
  const x = String(s || '').trim();
  if (!x) return NaN;
  return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(x) ? x : x + 'Z');
}

// fırlatma yılı uluslararası tanımdan; bilinmiyorsa null
export function launchYear(o) {
  const id = String(o.OBJECT_ID || ''), y = +id.slice(0, 4);
  if (/^1998-067/.test(id) && !/^1998-067A$/.test(id.trim())) return null;                  // ISS'ten sonradan bırakılan nesneler ISS'in uluslararası tanımını (1998-067) taşır: gerçek fırlatma yılı bilinmiyor
  return y >= 1957 && y < 2100 ? y : null;
}
export function ageYears(o, nowMs = Date.now()) {
  const y = launchYear(o);
  return y == null ? null : Math.max(0, (nowMs - Date.UTC(y, 6, 1)) / (365.25 * 864e5));
}

// sınıf: R roket gövdesi, D enkaz/parça, P yük (varsayılan)
export function objClass(o) {
  const t = String(o.OBJECT_TYPE || '').toUpperCase(), n = String(o.OBJECT_NAME || '').toUpperCase();
  if (/ROCKET|R\/B/.test(t) || /\bR\/B\b|ROCKET BODY|\b(AKM|PKM|CENTAUR|BREEZE|FREGAT|AGENA)\b/.test(n)) return 'R';
  if (/DEB|DEBRIS/.test(t) || /\bDEB\b|DEBRIS|\bFRAG|COOLANT/.test(n)) return 'D';
  return 'P';
}
