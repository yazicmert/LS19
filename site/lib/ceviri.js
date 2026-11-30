// Launch Library 2 metinlerinin Türkçe makine çevirisi (data/ceviri-tr.json; scripts/ceviri.mjs, NVIDIA API). Yalnız sunucuda.
// Çeviri, özgün İngilizce metin değişmediyse (sha1 özeti tutuyorsa) kullanılır; yoksa sayfada İngilizce kalır.
import crypto from 'node:crypto';
import DATA from '../data/ceviri-tr.json';

const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
export const MT_MODEL = DATA.model || null;
// key: "as:<astronot adresi>" ya da "ms:<görev kimliği>"; src: özgün İngilizce metin
export function trOf(key, src) {
  if (!src) return null;
  const x = (DATA.items || {})[key];
  return x && x.h === sha(src) ? x.tr : null;
}
