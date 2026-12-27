// site aramasının sunucu uçları: büyük kataloglar istemciye inmez, sorgu başına birkaç satır gelir (en az iki harf)
import { surumlu } from './config.js';

export const EN_AZ = 2;
// surumlu: derlemeyle gelen veride CDN kopyası sürümle yenilenir
export const UCLAR = {
  sb: (s) => `/api/sb?find=${s}`,                                          // JPL kataloğu (1,6 milyon): ön ekle
  sat: (s) => `/api/sat?find=${s}`,                                        // bütün etkin uydular (CelesTrak)
  missions: (s, lang) => surumlu(`/api/missions?find=${s}&lang=${lang}`),                    // 1957'den bu yana her fırlatma
  instruments: (s, lang) => surumlu(`/api/instruments?find=${s}&lang=${lang}`),              // uydu, teleskop ve gezegen araçlarının aletleri
  launches: (s, lang) => `/api/launches?find=${s}&lang=${lang}`,           // yaklaşan fırlatmalar (Launch Library 2)
};
const durumlar = (live) => Object.keys(UCLAR).map((uc) => live[uc] || {});
export const bekliyor = (live, q) => q.length >= EN_AZ && durumlar(live).some((x) => x.q !== q);
export const yanitsiz = (live, q) => durumlar(live).some((x) => x.failed && x.q === q);
