// Fırlatma veritabanının (firlatma_db.mjs) GCAT okuyucusu: tablolar (planet4589.org/space/gcat), TSV ayrıştırma, tarih ve sayı alanları.
import fs from 'fs';
import path from 'path';

const BASE = 'https://planet4589.org/space/gcat/tsv/';
const FILES = { launch: 'launch/launch.tsv', orgs: 'tables/orgs.tsv', sites: 'tables/sites.tsv',
  // yükler: nesne katalogları (standart, yardımcı, yörüngeye ulaşamayanlar), yük katalogları (amaç, sınıf, program), güncel durum, etkin uydular
  // satcat100k: 100.000 üstü NORAD numaralı (son aylarda kataloglanan) nesneler; ana katalog bunları içermez
  satcat: 'cat/satcat.tsv', satcat100k: 'cat/satcat100k.tsv', auxcat: 'cat/auxcat.tsv', ftocat: 'cat/ftocat.tsv',
  psatcat: 'cat/psatcat.tsv', psatcat100k: 'cat/psatcat100k.tsv', pauxcat: 'cat/pauxcat.tsv', pftocat: 'cat/pftocat.tsv',
  currentcat: 'derived/currentcat.tsv', active: 'derived/active.tsv' };
export const UA = { 'User-Agent': 'LS19/1.1 (Look Star 19 egitim simulasyonu; +https://github.com/yazicmert/LS19)' };

// Tablo adı (FILES anahtarı) → metin. dir verilirse önceden indirilmiş dosyalardan, yoksa GCAT'ten
export const gcatOkuyucu = (dir) => async (key) => {
  if (dir) return fs.readFileSync(path.join(dir, path.basename(FILES[key])), 'utf8');
  const r = await fetch(BASE + FILES[key], { headers: UA });
  if (!r.ok) throw new Error(`GCAT ${FILES[key]}: HTTP ${r.status}`);
  return r.text();
};

// TSV: ilk satır "#" ile başlayan başlık; "#" ile başlayan öteki satırlar açıklama
const bol = (s) => s.split('\t').map((x) => x.trim());
export function tsv(src) {
  const [baslik, ...lines] = src.split('\n'), ix = Object.fromEntries(bol(baslik.replace(/^#/, '')).map((k, i) => [k, i]));
  return { rows: lines.filter((l) => l && !l.startsWith('#')).map(bol), get: (r, k) => (r[ix[k]] ?? '').trim() };
}
// satırları bir sütunun değeriyle dizinler (yinelenirse son satır)
export const dizin = (tablo, k) => new Map(tablo.rows.map((r) => [tablo.get(r, k), r]));

const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
// GCAT tarihi ("2026 Oct 31 0404:34", "1963 Jan  4 0849", belirsiz tarihlerde saat ya da gün eksik/soru işaretli) -> UTC saniye
export function gcatTime(s) {
  const m = /^(\d{4})\s+([A-Z][a-z]{2})(?:\s+(\d{1,2}))?(?:\s+(\d{2})(\d{2})(?::(\d{2}))?)?/.exec(s || '');
  if (!m || !(m[2] in MON)) return null;
  const [, yil, ay, gun = 1, saat = 0, dk = 0, sn = 0] = m;
  return Math.round(Date.UTC(+yil, MON[ay], +gun, +saat, +dk, +sn) / 1000);
}
// tarihin kesinliği: 0 saati kesin, 1 saati belirsiz ("0956?"), 2 yalnız gün ("1963 Jan  4")
export function zamanKesinligi(s) {
  if (!/^\d{4}\s+[A-Z][a-z]{2}\s+\d{1,2}\s+\d{4}/.test(s)) return 2;
  return s.includes('?') ? 1 : 0;
}
// GCAT belirsiz tarihi -> "1958-01-04" (yalnız bilinen kısım; sonda "?" belirsiz)
export function vdate(s) {
  const m = /^(\d{4})(?:\s+([A-Z][a-z]{2}))?(?:\s+(\d{1,2}))?/.exec(s || '');
  if (!m) return '';
  const parca = [m[1]];
  if (m[2] in MON) {
    parca.push(String(MON[m[2]] + 1).padStart(2, '0'));
    if (m[3]) parca.push(m[3].padStart(2, '0'));
  }
  return parca.join('-') + (s.includes('?') ? '?' : '');
}

// sayı alanı × k, tam sayıya yuvarlanır; boş ya da "-" ise null
export function num(s, k = 1) {
  const v = Number(String(s).replace(/[^0-9.+-]/g, ''));
  return s && s !== '-' && Number.isFinite(v) ? Math.round(v * k) : null;
}
export const dash = (s) => (!s || s === '-' ? '' : s);
export const deg = (s) => { const v = num(s, 1e3); return v === null ? null : v / 1e3; };
export const ondaBir = (x) => Math.round(x * 10) / 10;
