// Fırlatma kataloğu (tarayıcı): yaklaşan ve son fırlatmalar (biçim: launchdata.js).
// Sıra: 1) sunucu vekili api/launches (yerel sunucu.py ya da bulut; LL2, yedek RocketLaunch.Live) · 2) vekil yoksa, yedeğe düştüyse ya da
// LL2 kataloğu saatlerdir yenilenmediyse (yayımlayıcı durmuş) Launch Library 2'ye tarayıcıdan doğrudan (CORS açık; anahtarsız IP başına saatte 15 istek: yanıt Cache Storage'da 30 dk tutulur).
// LL2'ye ulaşılamazsa eldekilerden en uygunu gösterilir (launchdata.js katalogSec): vekilin yedeği, önbellekteki kopya ya da ekrandaki katalog.
import { LL2_UPCOMING, LL2_PREVIOUS, LL2_TAZE_MS, LAUNCH_PERIOD_S, buildCatalog, katalogSec, gecmisAl } from './launchdata.js';

const CACHE_NAME = 'ls19-launches';
const valid = (c) => !!(c && Array.isArray(c.yaklasan) && Array.isArray(c.gecmis) && c.kod);
async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error([j.hata, j.ayrinti].filter(Boolean).join(': ') || 'HTTP ' + r.status); }
  return r.json();
}
// önbellekteki LL2 kataloğu: { cat, t } ya da null
async function onbellek() {
  try {
    const c = await caches.open(CACHE_NAME), r = await c.match(LL2_UPCOMING); if (!r) return null;
    const cat = await r.json(), t = +r.headers.get('X-LS19-T') || 0; return valid(cat) ? { cat: { ...cat, t: cat.t || t }, t } : null;
  } catch (e) { return null; }
}
async function sakla(cat) {
  try { await (await caches.open(CACHE_NAME)).put(LL2_UPCOMING, new Response(JSON.stringify(cat), { headers: { 'Content-Type': 'application/json', 'X-LS19-T': String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
}
// son: elde tutulan LL2 kataloğu; yalnız geçmiş listesi alınamazsa o bölüm ondan gelir (boş liste 30 dk önbellekte kalmasın)
async function ll2Iste(son) {
  const [u, p] = await Promise.all([getJson(LL2_UPCOMING), getJson(LL2_PREVIOUS).catch(() => null)]);
  if (!Array.isArray(u.results)) throw new Error('beklenmeyen yanıt');
  const tam = !!p && Array.isArray(p.results), cat = buildCatalog('ll2', u.results, tam ? p.results : []);
  if (!tam && son) gecmisAl(cat, son);
  await sakla(cat); return cat;
}

export class Launches {
  constructor() { this.cat = null; this.err = null; this.loading = false; this.onChange = null; }
  // dönen değer false: güncel katalog alınamadı, updater.js sonraki denetimde yeniden dener
  async load(v) {
    this.loading = true;
    const errs = [], dene = async (ad, f) => { try { const c = await f(); if (!valid(c)) throw new Error('beklenmeyen yanıt'); return c; } catch (e) { errs.push(ad + ': ' + e.message); return null; } };
    const vekil = await dene('sunucu', () => getJson('api/launches' + (v != null ? '?v=' + v : '')));
    const taze = (c) => !!c && c.kod === 'll2' && Date.now() - (c.t || 0) < LL2_TAZE_MS;
    let guncel = vekil, eski = null;
    if (!taze(vekil)) {
      eski = await onbellek();
      const d = eski && Date.now() - eski.t < LAUNCH_PERIOD_S * 1000 ? eski.cat : await dene('LL2', () => ll2Iste([vekil, eski && eski.cat, this.cat].find((c) => c && c.kod === 'll2')));
      if (d) guncel = d;
    }
    const sec = taze(guncel) ? guncel : katalogSec([vekil, eski && eski.cat, this.cat]);
    if (sec) { this.cat = sec; this.err = null; } else { this.err = 'Fırlatma takvimi alınamadı; 10 dakikada bir yeniden denenir.'; console.warn('LS19 fırlatma takvimi:', errs.join(' · ')); }
    this.loading = false;
    if (this.onChange) this.onChange();
    return !!guncel;
  }
}
