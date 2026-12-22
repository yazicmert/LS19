// Birlikte değişmesi gereken veri dosyalarını yazar: hepsi önce hedefin yanındaki geçici bir klasöre yazılır, sonra yerlerine taşınır; yazma
// yarıda kalırsa (disk dolu, süreç öldürüldü) eski dosyalar olduğu gibi durur. Taşımadan sonra, yeni kümede olmayan eski dosyalar silinir.
import fs from 'fs';
import path from 'path';

// kok: hedef klasör · dosyalar: { göreli yol: metin } · eskisi: silinebilecek eski dosyalar için desen (göreli yola uygulanır)
export function kumeYaz(kok, dosyalar, { eskisi = null } = {}) {
  fs.mkdirSync(kok, { recursive: true });
  const gecici = fs.mkdtempSync(path.join(kok, '.yeni-'));
  try {
    for (const [p, metin] of Object.entries(dosyalar)) { const f = path.join(gecici, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, metin); }
    for (const p of Object.keys(dosyalar)) { const f = path.join(kok, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.renameSync(path.join(gecici, p), f); }
  } finally { fs.rmSync(gecici, { recursive: true, force: true }); }
  if (!eskisi) return;
  for (const d of new Set(Object.keys(dosyalar).map((p) => path.dirname(p)))) {
    for (const f of fs.readdirSync(path.join(kok, d))) { const p = path.posix.join(d, f); if (eskisi.test(p) && !(p in dosyalar)) fs.unlinkSync(path.join(kok, p)); }
  }
}

// Fırlatma veritabanı (firlatma_db.mjs) yazılmadan önceki denetim; sorunların listesi. onceki: { firlatma, yuk } (yoksa null)
export const FIRLATMA_ENAZ = { firlatma: 7000, yuk: 15000, oran: 0.95 };
export function firlatmaSorunlari(yeni, onceki) {
  const out = [];
  for (const [k, ad] of [['firlatma', 'fırlatma'], ['yuk', 'yük']]) {
    const alt = Math.max(FIRLATMA_ENAZ[k], onceki ? Math.floor(FIRLATMA_ENAZ.oran * onceki[k]) : 0);
    if (!(yeni[k] >= alt)) out.push(`${ad} ${yeni[k]} (en az ${alt})`);
  }
  if (yeni.yuksuz > 0.1 * yeni.firlatma) out.push(`${yeni.yuksuz} fırlatmada yük yok (fırlatma ve yük tabloları uyuşmuyor)`);
  return out;
}
