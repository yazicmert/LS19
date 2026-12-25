// haftalık veri betiklerinin ortak GCAT okuyucusu (J. McDowell, planet4589.org, CC BY 4.0): tablo indirilir (ya da --yerel klasörden okunur)
// ve TAM olduğu denetlenir. Kaynak HTTP 200 ile yarım dosya verebilir (yükleme sürerken, bağlantı koparken); yarım tablodan üretilen veri
// geçerli görünür ama fırlatma ve yük yitirir. Tablo tam sayılır: başlık satırı var, dosya satır sonuyla biter, son satırın sütunları eksiksiz,
// satır sayısı TABAN'dan ve önceki çalıştırmada görülenden (çıktı dosyasındaki gcatRows) az değil. Tutmazsa yeniden denenir, sonra hata atılır:
// betik yazmadan durur, eski veri kalır. GCAT tabloyu gerçekten küçültürse: TABAN güncellenir ve betik bir kez --azaldi ile çalıştırılır.
import fs from 'node:fs';
import path from 'node:path';
import { parseTsv } from '../lib/sat.js';

const GCAT = 'https://planet4589.org/space/gcat/tsv', UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; +https://github.com/yazicmert/LS19)' };
// satır sayısı alt sınırı: 24 Aralık 2026'daki sayının ~%1 altı (tablolar yalnız büyür)
export const TABAN = {
  'launch.tsv': 75300, 'satcat.tsv': 69300, 'satcat100k.tsv': 1760, 'psatcat.tsv': 27600, 'psatcat100k.tsv': 1540, 'orgs.tsv': 4110, 'sites.tsv': 705,
  'lp.tsv': 2780, 'lv.tsv': 1825, 'lvs.tsv': 4710, 'stages.tsv': 1615, 'engines.tsv': 1475, 'lprcat.tsv': 2650, 'landercat.tsv': 460,
};
const PAY = 0.998;                                                           // önceki sayıya göre pay: GCAT tek tük satırı birleştirebilir

// eksikse nedeni, tamsa null
export function eksik(ad, text, rows, onceki = null) {
  const s = String(text || '');
  if (s[0] !== '#') return 'başlık satırı yok';
  if (!s.endsWith('\n')) return 'dosya satır ortasında bitiyor';
  const L = s.trimEnd().split('\n'), n = L[0].split('\t').length;
  if (L[L.length - 1][0] !== '#' && L[L.length - 1].split('\t').length < n) return 'son satırın sütunları eksik';
  const alt = Math.max(TABAN[ad] || 1, onceki ? Math.floor(onceki * PAY) : 0);
  return rows.length < alt ? `${rows.length} satır, en az ${alt} bekleniyordu` : null;
}
// önceki çıktının tablo sayıları ({ 'launch.tsv': 76080, … }); dosya yoksa ya da --azaldi verildiyse boş
export function oncekiSatir(dosya, argv = process.argv) {
  if (argv.includes('--azaldi')) return {};
  try { return JSON.parse(fs.readFileSync(dosya, 'utf8')).gcatRows || {}; } catch { return {}; }
}
// files: ['launch/launch.tsv', …] → { text: { 'launch.tsv': … }, rows: { 'launch.tsv': [ … ] }, gcatRows: { 'launch.tsv': sayı } }
export async function gcatOku(files, { yerel = null, onceki = {}, fetchImpl = fetch, bekle = 3000 } = {}) {
  const text = {}, rows = {}, gcatRows = {};
  await Promise.all(files.map(async (f) => {
    const ad = path.basename(f);
    for (let k = 1; ; k++) {
      try {
        let s;
        if (yerel) s = fs.readFileSync(path.join(yerel, ad), 'utf8');
        else { const r = await fetchImpl(`${GCAT}/${f}`, { headers: UA, signal: AbortSignal.timeout(180_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); s = await r.text(); }
        const R = parseTsv(s), e = eksik(ad, s, R, onceki[ad]); if (e) throw new Error(`tablo eksik: ${e}`);
        text[ad] = s; rows[ad] = R; gcatRows[ad] = R.length; return;
      } catch (e) { if (k >= 3 || yerel) throw new Error(`GCAT ${f}: ${e.message}`); await new Promise((res) => setTimeout(res, bekle * k)); }
    }
  }));
  // sıra dosya adına göre: aynı veri aynı çıktıyı versin
  return { text, rows, gcatRows: Object.fromEntries(Object.keys(gcatRows).sort().map((k) => [k, gcatRows[k]])) };
}
export const gcatGuncel = (text) => (/# Updated (\d{4} \w{3} +\d{1,2})/.exec(text) || [])[1] || null;
