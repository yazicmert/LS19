// Ay görevinin bağlantısı (aytext.js): adresteki görev → yapılandırma, kurulu görev → adres.
import { S } from './appstate.js';
import { PROFILES, normalizeConfig } from './design.js';
import { siteOf as padSite, padAllowed } from './pads.js';
import { DEFAULT_SITE, validSite } from './moonsite.js';
import { ayStateFromLink, ayLinkFromState, AY_LINK_KEYS } from './aytext.js';
import { tamAdres, adresYaz } from './adres.js';
import { $ } from './uiutil.js';
import { ui } from './appfizik.js';
import { launch, compare, scanner } from './approket.js';
import { secimiYaz, syncLanding, goodDate, vehicleMode, landingMode } from './appsecim.js';
import { startDesign } from './apptasarim.js';
import { DEFAULT_DATE } from './appzaman.js';

// Ay görevi bağlantısı (ayStateFromLink) → yapılandırma, roket, rampa, araç ve güdüm (tasarlamaz: çağıran startDesign'ı çağırır).
// Yeni biçimde (L.full) yazılmayan iniş yeri, roket ve rampa varsayılandır; eski ?profile= bağlantısı yalnız profili uygular (eskisi gibi).
export async function applyAyLink(L) {
  if (!L) return;
  const base = L.profile ? PROFILES[L.profile].cfg : L.custom ? normalizeConfig(L.custom) : ui.getConfig();
  if (!L.full) { if (L.profile || L.custom) ui.setConfig(base); return; }
  const rocket = L.rocket || 'GENEL', site = L.pad ? await baglantiRampasi(rocket, L.pad) : null;
  ui.setConfig({ ...base, rocket, ...(L.ozel ? { ozel: L.ozel } : {}), lander: L.lander || null, site, moonSite: L.moonSite || DEFAULT_SITE });
  launch.syncRocket();
  secimiYaz(L);
}
async function baglantiRampasi(rocket, pad) {
  try { await launch.ready; } catch (e) { /* rampa listesi yok: varsayılan */ }
  const p = launch.pads.get(pad);
  return p && padAllowed(rocket, pad) ? padSite(p) : null;
}
// "Denemelerim" satırı: bağlantıdaki görevi kurup tasarlar (Görev adımı açılır)
export async function openAyLink(qs) {
  if (S.designing) return;
  const L = ayStateFromLink(new URLSearchParams(qs), { profiles: PROFILES, validSite }); if (!L) return;
  compare.cancel(); scanner.cancel();
  await applyAyLink(L); syncLanding();
  if (L.date) $('#dateInput').value = L.date;
  ui.setTab('gorev');
  startDesign(L.date || $('#dateInput').value || DEFAULT_DATE);
}
// şu anki görevin bağlantı anahtarları (görev hazır değilse null): tarih istenen tarihtir; yapılandırma tasarımın kendisinden
export function ayLinkNow(gudum = null) {
  if (!S.DESIGN || S.designing || !goodDate) return null;
  const cfg = S.DESIGN.cfg || ui.getConfig();
  return ayLinkFromState({ date: goodDate, cfg, profileKey: ui.profileKeyOf(cfg), vehicle: vehicleMode, landing: gudum || landingMode });
}
const anahtarlariYaz = (u, o) => { for (const [k, v] of Object.entries(o)) u.searchParams.set(k, v); };
export function ayLinkUrl(o) {
  const u = new URL(location.pathname, location.origin);
  u.searchParams.set('mode', 'lab'); u.searchParams.set('exp', 'ay'); anahtarlariYaz(u, o);
  return u.href;
}
// Ay görevinin anahtarları yalnız o deneyde adreste durur; görev hazır değilken (açılış) gelen bağlantı olduğu gibi kalır
export function writeAyUrl(u = tamAdres()) {
  const ay = document.body.dataset.exp === 'ay' && S.VIEW === 'lab', o = ay ? ayLinkNow() : null;
  if (ay && !o) return u;
  for (const k of AY_LINK_KEYS) u.searchParams.delete(k);
  if (o) anahtarlariYaz(u, o);
  return u;
}
export function syncAyUrl() { if (!window.history || !history.replaceState) return; const u = writeAyUrl(); if (u.href !== tamAdres().href) adresYaz(u); }
