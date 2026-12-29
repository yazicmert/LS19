// Görev gününün gerçek bulutları: NASA GIBS, VIIRS (NOAA-20) günlük gerçek renk mozaiği (kamu malı; EPSG:4326, 250m matrisi, 512 px parçalar).
// Parçalar bir tuvalde birleştirilir; bulut maskesi gölgelendiricide çıkarılır (gezegen3b/bodyshaders.js FS_EARTH: parlak ve renksiz = bulut; veri boşluğu ve kar/buz durağan
// bulut dokusuna bırakılır). Tarih: görevin kalkış günü; gelecekteyse ya da henüz yayımlanmadıysa dün; dün de henüz yoksa önceki gün. Ağ yoksa ya da ?bulut=0 ise durağan doku kalır.
export const GIBS_KATMAN = 'VIIRS_NOAA20_CorrectedReflectance_TrueColor';
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/';
// seviye 3: 10 × 5 parça → 5120 × 2560 (0,07°/px); seviye 2: 5 × 3 parça → 2560 × 1280 (son satır yarım)
export const SEVIYE = { 2: { cols: 5, rows: 3, w: 2560, h: 1280 }, 3: { cols: 10, rows: 5, w: 5120, h: 2560 } };
const GUN = 864e5;

// mozaiğin günü (UTC, YYYY-MM-DD): kalkış günü; bugün ya da gelecekse dün (günlük mozaik ertesi gün tamamlanır)
export function bulutGunu(ms, now = Date.now()) {
  const dun = Math.floor(now / GUN) * GUN - GUN;
  const t = Number.isFinite(ms) ? Math.min(Math.floor(ms / GUN) * GUN, dun) : dun;
  return new Date(t).toISOString().slice(0, 10);
}
export const parcaAdresi = (gun, z, x, y) => `${GIBS}${GIBS_KATMAN}/default/${gun}/250m/${z}/${y}/${x}.jpg`;

export const ILK_GUN = '2018-01-05';                                      // katmanın ilk günü: öncesinde (tarihsel görevler) mozaik yok, istek yapılmaz
const SURE = 30000, YOKLA = 6;                                       // parça başına en uzun bekleme (ms); ilk YOKLA parçanın hiçbiri inmezse gün bırakılır
const oncekiGun = (gun) => new Date(Date.parse(gun) - GUN).toISOString().slice(0, 10);

// gün → tuval (satır 0 = 90° K, sütun 0 = 180° B). En çok 6 eşzamanlı istek; inmeyen parça siyah kalır (gölgelendirici o yerde durağan bulutu kullanır).
// En yeni gün henüz yayımlanmadıysa (sunucu yanıt verdi ama parçalar yok; gece yarısından sonraki saatler) bir önceki gün denenir. Sunucuya hiç
// ulaşılamıyorsa ilk YOKLA istekten sonra vazgeçilir. Kullanılan gün: tuval.gun
export async function bulutMozaigi(gun, seviye = 3, { signal, now = Date.now() } = {}) {
  if (gun < ILK_GUN) return null;
  const a = await gunMozaigi(gun, seviye, signal);
  if (a.cv || !a.yanit || gun !== bulutGunu(NaN, now)) return a.cv;
  return (await gunMozaigi(oncekiGun(gun), seviye, signal)).cv;
}
// GIBS parçası, süre sınırlı (yanıtsız sunucu işi sonsuza dek bekletmesin): { blob } (yoksa null); ağ hatası ve süre dolması fırlatır. yuzey3b/mevsim.js de kullanır
export async function parca(url, signal) {
  const c = new AbortController(), dur = () => c.abort(), z = setTimeout(dur, SURE);
  if (signal) { if (signal.aborted) dur(); else signal.addEventListener('abort', dur); }
  try { const r = await fetch(url, { signal: c.signal, mode: 'cors' }); return { blob: r.ok ? await r.blob() : null }; } finally { clearTimeout(z); if (signal) signal.removeEventListener('abort', dur); }
}
async function gunMozaigi(gun, seviye, signal) {
  const S = SEVIYE[seviye] || SEVIYE[3];
  const cv = document.createElement('canvas'); cv.width = S.w; cv.height = S.h; cv.gun = gun;
  const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S.w, S.h);
  const isler = []; for (let y = 0; y < S.rows; y++) for (let x = 0; x < S.cols; x++) isler.push([x, y]);
  let gelen = 0, inmeyen = 0, yanit = false;
  const calis = async () => {
    for (let it = isler.shift(); it; it = !gelen && inmeyen >= YOKLA ? null : isler.shift()) {
      const [x, y] = it;
      try {
        const { blob } = await parca(parcaAdresi(gun, seviye, x, y), signal); yanit = true; if (!blob) { inmeyen++; continue; }
        const bmp = await createImageBitmap(blob); g.drawImage(bmp, x * 512, y * 512); bmp.close(); gelen++;
      } catch (e) { if (signal && signal.aborted) throw e; inmeyen++; }
    }
  };
  await Promise.all(Array.from({ length: 6 }, calis));
  const tamam = gelen >= Math.ceil(S.cols * S.rows * 0.6);                           // çoğu inmediyse (ağ, kesinti) kullanılmaz
  if (!tamam) cv.width = cv.height = 0;
  return { cv: tamam ? cv : null, yanit };
}
