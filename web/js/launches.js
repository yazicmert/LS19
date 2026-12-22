// Fırlatma kataloğu (tarayıcı): yaklaşan ve son fırlatmalar (biçim: launchdata.js).
// Sıra: 1) sunucu vekili api/launches (yerel sunucu.py ya da bulut; LL2, yedek RocketLaunch.Live) · 2) vekil yoksa ya da yedeğe düştüyse
// Launch Library 2'ye tarayıcıdan doğrudan (CORS açık; anahtarsız IP başına saatte 15 istek: yanıt Cache Storage'da 30 dk tutulur).
// LL2'ye ulaşılamazsa eldekilerden en uygunu gösterilir (launchdata.js katalogSec): vekilin yedeği, önbellekteki kopya ya da ekrandaki katalog.
import { LL2_UPCOMING, LL2_PREVIOUS, LAUNCH_PERIOD_S, buildCatalog, katalogSec } from './launchdata.js';

const CACHE_NAME = 'ls19-launches';
const valid = (c) => !!(c && Array.isArray(c.yaklasan) && Array.isArray(c.gecmis) && c.kod);
async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).hata || ('HTTP ' + r.status));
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
async function ll2Iste() {
  const [u, p] = await Promise.all([getJson(LL2_UPCOMING), getJson(LL2_PREVIOUS).catch(() => ({ results: [] }))]);
  if (!Array.isArray(u.results)) throw new Error('beklenmeyen yanıt');
  const cat = buildCatalog('ll2', u.results, p.results || []); await sakla(cat); return cat;
}

export class Launches {
  constructor() { this.cat = null; this.err = null; this.loading = false; this.onChange = null; }
  // dönen değer false: güncel katalog alınamadı, updater.js sonraki denetimde yeniden dener
  async load(v) {
    this.loading = true;
    const errs = [], dene = async (ad, f) => { try { const c = await f(); if (!valid(c)) throw new Error('beklenmeyen yanıt'); return c; } catch (e) { errs.push(ad + ': ' + e.message); return null; } };
    const vekil = await dene('vekil', () => getJson('api/launches' + (v != null ? '?v=' + v : '')));
    let guncel = vekil, eski = null;
    if (!vekil || vekil.kod !== 'll2') {
      eski = await onbellek();
      const d = eski && Date.now() - eski.t < LAUNCH_PERIOD_S * 1000 ? eski.cat : await dene('LL2', ll2Iste);
      if (d) guncel = d;
    }
    const sec = guncel && guncel.kod === 'll2' ? guncel : katalogSec([vekil, eski && eski.cat, this.cat]);
    if (sec) { this.cat = sec; this.err = null; } else this.err = 'Fırlatma takvimi alınamadı (' + errs.join(' · ') + ')';
    this.loading = false;
    if (this.onChange) this.onChange();
    return !!guncel;
  }
}
