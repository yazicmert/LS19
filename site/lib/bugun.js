// "Tarihte bugün": yılın her günü (AA-GG) için o gün fırlatılan görevler, öne çıkan görevlerin önemli olayları ve doğan astronotlar.
// Bu dosya saf yardımcılar (veri almaz; testler doğrudan yükler); gün dizini bugun-dizin.js'te.
const MD = /^(\d\d)-(\d\d)$/;
// geçerli "AA-GG" (29 Şubat dahil; artık yıl 2000 ile sınanır) ya da null
export function parseMd(v) {
  const m = MD.exec(String(v || '')); if (!m) return null;
  const d = new Date(Date.UTC(2000, +m[1] - 1, +m[2]));
  return d.getUTCMonth() === +m[1] - 1 && d.getUTCDate() === +m[2] ? v : null;
}
export const todayMd = (now = new Date()) => now.toISOString().slice(5, 10);
// bir gün öncesi / sonrası (yıl sınırında sarar)
export function shiftMd(md, n) {
  const d = new Date(Date.UTC(2000, +md.slice(0, 2) - 1, +md.slice(3) + n));
  return d.toISOString().slice(5, 10);
}
export const dayLabel = (lang, md) => new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, +md.slice(0, 2) - 1, +md.slice(3))));
// özetin ilk cümlesi
export const firstSentence = (s) => { const m = /^.+?[.!?](?=\s|$)/.exec(String(s || '')); return m ? m[0] : String(s || ''); };
