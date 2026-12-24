// LL2 kataloğu bayatken sunulan karma takvim (uclar.js launches; saf). Workers LL2'yi sormaz: sonraki fırlatmaların güncel saati RocketLaunch.Live'dan
// (yalnız 5 kayıt), daha sonrakiler ve son fırlatmalar eldeki LL2 kataloğundan gelir. Aynı fırlatma iki kez görünmesin: LL2'den yalnız yedeğin son
// kaydından sonrakiler ve adı/COSPAR kodu yedekte geçmeyenler alınır. ll2T: LL2 bölümünün alındığı an (panel her kaynağın yaşını ayrı yazar).
import { CREDITS } from '../../../web/js/launchdata.js';

export const KARMA_MS = 3 * 86400e3;            // bundan eski LL2 kataloğunun tarihleri artık güvenilir değil: yalnız yedek
// "Starlink Group 15-21" ve "Starlink-15-21" aynı görev
const adi = (s) => String(s || '').toLowerCase().replace(/\bgroup\b/g, '').replace(/[^a-z0-9]/g, '');
export function karmaKatalog(rll, ll2) {
  if (!ll2 || ll2.kod !== 'll2' || !Array.isArray(ll2.yaklasan)) return rll;
  const son = Math.max(...rll.yaklasan.map((l) => l.net)), adlar = new Set(rll.yaklasan.map((l) => adi(l.gorev))), kodlar = new Set(rll.yaklasan.map((l) => l.cospar).filter(Boolean));
  const sonra = ll2.yaklasan.filter((l) => l.net > son && !adlar.has(adi(l.gorev)) && !kodlar.has(l.cospar));
  return { ...rll, kaynak: `${CREDITS.rll.t} · ${CREDITS.ll2.t}`, ll2T: ll2.t, ...(ll2.gecmisT ? { gecmisT: ll2.gecmisT } : {}), yaklasan: [...rll.yaklasan, ...sonra], gecmis: ll2.gecmis || [] };
}
