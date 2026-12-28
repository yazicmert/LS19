// DAMIT şekil modellerinin (ışık eğrilerinden; Ďurech, Sidorin, Kaasalainen 2010, CC BY 4.0) doğrulanması ve kaynakları. Yalnız derlemede ve sunucuda; sayfada çizilmesi lib/asteroit3b.
// doğrulama (scripts/sekiller.mjs ve sınama): hacim eşdeğeri yarıçap, ağırlık merkezi, dönme ekseni çevresindeki eylemsizliğin en büyüğe oranı, boyutlar
export function measure(v, f) {                                              // v: [x, y, z, …] yarıçap 1, dönme ekseni z; f: köşe sıraları
  let V = 0; const c = [0, 0, 0], S = [0, 0, 0, 0, 0, 0], IJ = [[0, 0], [1, 1], [2, 2], [0, 1], [0, 2], [1, 2]], nv = v.length / 3;
  for (let k = 0; k < f.length; k += 3) {
    if (f[k] >= nv || f[k + 1] >= nv || f[k + 2] >= nv) return null;
    const P = [0, 1, 2].map((j) => [v[3 * f[k + j]], v[3 * f[k + j] + 1], v[3 * f[k + j] + 2]]), [A, B, C] = P;
    const w = (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6, s = [0, 1, 2].map((i) => A[i] + B[i] + C[i]);
    V += w; for (let i = 0; i < 3; i++) c[i] += w * s[i] / 4;
    IJ.forEach(([i, j], q) => { S[q] += w * (s[i] * s[j] + A[i] * A[j] + B[i] * B[j] + C[i] * C[j]) / 20; });
  }
  if (!(V > 0)) return null;
  const m = c.map((x) => x / V), M = IJ.map(([i, j], q) => S[q] - V * m[i] * m[j]), T = M[0] + M[1] + M[2];
  // simetrik 3×3 matrisin en küçük özdeğeri (en kısa eksen; en büyük eylemsizlik T − λmin)
  const q = T / 3, p2 = ((M[0] - q) ** 2 + (M[1] - q) ** 2 + (M[2] - q) ** 2 + 2 * (M[3] ** 2 + M[4] ** 2 + M[5] ** 2)) / 6, p = Math.sqrt(p2) || 1e-12;
  const [a, b, d, e, g, h] = [(M[0] - q) / p, (M[1] - q) / p, (M[2] - q) / p, M[3] / p, M[4] / p, M[5] / p];
  const r = Math.max(-1, Math.min(1, (a * (b * d - h * h) - e * (e * d - h * g) + g * (e * h - b * g)) / 2)), min = q + 2 * p * Math.cos(Math.acos(r) / 3 + 2 * Math.PI / 3);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < v.length; k++) { lo[k % 3] = Math.min(lo[k % 3], v[k]); hi[k % 3] = Math.max(hi[k % 3], v[k]); }
  return { req: Math.cbrt(3 * V / (4 * Math.PI)), off: Math.hypot(...m), spin: (T - M[2]) / (T - min), ext: hi.map((x, i) => x - lo[i]) };
}
export const MAX_PERIOD_DIFF = 0.05, MIN_SPIN = 0.9;
// modeli elemek için neden (yoksa null). period: JPL'nin dönme süresi modelinkinden %5'ten çok ayrı (yarı ve iki kat dahil): iki çözümden biri yanlış,
// şekil o süreye göre kurulduğu için güvenilmez. spin: cisim en kısa eksenine yakın dönmüyor (kararlı dönmeyle bağdaşmaz)
export function reject(g, P, jplP) {
  if (!g || Math.abs(g.req - 1) > 0.03 || g.off > 0.2 || Math.max(...g.ext) > 8) return 'geometry';
  if (jplP != null && Math.abs(jplP / P - 1) > MAX_PERIOD_DIFF) return 'period';
  if (g.spin < MIN_SPIN) return 'spin';
  return null;
}
// asteroide özgü bilgi yeterli mi? DAMIT'in kendi güvenilirlik notu (quality flag, 0–5): 1 = "yalnız seyrek veriden kaba biçim; hem biçimde hem eksende
// büyük hata". Birbirine çok benzeyen biçimlerin neredeyse hepsi bunlardır; gösterilmez. Notu boş olanlardan tek kaynağı Lowell seyrek veri kataloğu
// (Ďurech ve ark. 2016) olanlar da aynı türdendir. not === undefined: not henüz okunmadı, model gösterilmez
export const MIN_QUALITY = 1.5, SPARSE_ONLY = 'https://ui.adsabs.harvard.edu/abs/2016A%26A...587A..48D';
export const coarse = (not, urls) => (not === undefined ? true : not === null ? urls.length === 1 && urls[0] === SPARSE_ONLY : not < MIN_QUALITY);
// model sayfasındaki not: sayı, boşsa null; sayfada alan yoksa undefined
export function qualityOf(html) { const g = /Quality Flag\s*<\/span>\s*<\/th>\s*<td[^>]*>([^<]*)<\/td>/.exec(html); if (!g) return undefined; const t = g[1].replace(/&nbsp;/g, ' ').trim(); return t === '' || !Number.isFinite(+t) ? null : +t; }
// data/damit-kaynak.json: { refs: [[yayın, adres]], m: { des: [DAMIT model numarası, [refs sırası], güvenilirlik notu ya da null] } } (yalnız [numara]: yeni, henüz okunmadı); satır satır yazılır ki git farkı okunur kalsın
export const kaynakYaz = (K) => `{"refs":[\n${K.refs.map((r) => JSON.stringify(r)).join(',\n')}\n],"m":{\n${Object.entries(K.m).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}}\n`;
export const modelUrl = (id) => `https://damit.cuni.cz/projects/damit/asteroid_models/view/${id}`;
// yayının ADS adresi, DAMIT'in kendi bağlantısındaki bibcode ile (yoksa null: adres tahmin edilmez)
export function adsUrl(u) { let s = String(u || ''); try { s = decodeURIComponent(s); } catch { return null; } const g = /adsabs/.test(s) && /(\d{4}[A-Za-z][^/\s?]{13}[A-Za-z.])/.exec(s); return g ? `https://ui.adsabs.harvard.edu/abs/${g[1].replace(/&/g, '%26')}` : null; }
