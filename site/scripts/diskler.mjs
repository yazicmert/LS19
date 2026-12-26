// küçük diskler (gezegenler dizinindeki ve uydu bölümündeki 72 piksellik toplar, ölçek şeridi): tam dokunun yalnız görünen yarıküresi, gösterildiği
// boyda kare WebP → public/disk/. Derlemede public/tex ve public/gok/tex'ten üretilir (modeller.mjs): doku değişirse disk de değişir, git'e girmez.
// Hangi doku, hangi boylam: lib/planets.js META ve MOON_META'dan okunur (düz Node'dan içe aktarılamaz: JSON içe aktarması)
import fs from 'node:fs';
import path from 'node:path';

export const PX = 216, BUYUK = { jupiter: 512, saturn: 512 };                 // 72 px'in 3 katı; şeritte 254 ve 212 px görünen ikisi 2 kat
// kaydın kendi dokusu (layers içindekiler değil); orta boylam: face, yoksa kürenin açılış yüzü (view). [{ ad, tex, face, px }]; ad: dokunun uzantısız adı (diskTex ile aynı)
export function diskListesi(kaynak) {
  return [...kaynak.matchAll(/\b\w+: \{ (?:cls: '\w+', )?tex: '([\w-]+)\.(\w+)'[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g)].map(([kayit, ad, uz]) => ({ ad, tex: `${ad}.${uz}`, face: Number((/\bface: (-?\d+)/.exec(kayit) || /\bview: (-?\d+)/.exec(kayit) || [])[1] || 0), px: BUYUK[ad] || PX }));
}
// eşdikdörtgen dokudan ortası `face` boylamında olan 180°'lik kare; 180° sınırında sarar. u = (boylam + 180) / 360
export async function diskYap(sharp, dosya, { face = 0, px = PX } = {}) {
  const w = 2 * px, { data, info } = await sharp(dosya).resize(w, px, { fit: 'fill', kernel: 'lanczos3' }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const c = info.channels, x0 = Math.round(((face + 180) / 360) * w - px / 2), out = Buffer.alloc(px * px * c);
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const s = (y * w + ((x0 + x + w) % w)) * c; data.copy(out, (y * px + x) * c, s, s + c); }
  return sharp(out, { raw: { width: px, height: px, channels: c } }).webp({ quality: 80, effort: 6 }).toBuffer();
}
export async function diskler(site) {
  const { default: sharp } = await import('sharp');                          // Next'in kendi görüntü kitaplığı (package-lock)
  const liste = diskListesi(fs.readFileSync(path.join(site, 'lib/planets.js'), 'utf8')), OUT = path.join(site, 'public/disk');
  if (!liste.length) throw new Error('lib/planets.js içinde doku bulunamadı');
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  let bayt = 0;
  for (const d of liste) {
    const src = ['public/tex', 'public/gok/tex'].map((k) => path.join(site, k, d.tex)).find((p) => fs.existsSync(p));
    if (!src) throw new Error(`${d.tex}: public/tex ve public/gok/tex içinde yok`);
    const buf = await diskYap(sharp, src, d); fs.writeFileSync(path.join(OUT, `${d.ad}.webp`), buf); bayt += buf.length;
  }
  return { n: liste.length, bayt };
}
