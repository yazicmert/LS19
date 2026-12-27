// Ay görevinin ekrandaki adları (ui.js'ten ayrıldı): evreler, iletişim ve gölge olayları (groundnet.js; gösterim, fizik değil), geri sayım. Saf metin: DOM yok.
import { fmt, fmtDur } from './format.js';
import { t as tr } from './i18n.js';
import { stationById, NET_NAME, HANDOVER_KM } from './groundnet.js';

const PHASE_TR = { KALKIS: 'Kalkış (canlandırma; fizik yörüngeye girişte başlar)', PARK: 'Park yörüngesi', YUKSELTME: 'Yörünge yükseltme: eliptik park yörüngesi',
  TLI: "Ay'a transfer yakışı (TLI)", SUZULME: 'Serbest süzülme', 'MCC-1': 'Orta rota düzeltmesi 1',
  'MCC-2': 'Orta rota düzeltmesi 2', 'MCC-3': 'Orta rota düzeltmesi 3', LOI: 'Ay yörüngesine giriş (LOI)', AY_YORUNGESI: 'Ay yörüngesi',
  DOI: 'İniş yörüngesine geçiş (DOI)', INIS_SUZULME: "15 km'ye alçalış", PDI: 'Motorlu iniş: frenleme', YAKLASMA: 'Motorlu iniş: yaklaşma',
  SON_INIS: 'Son iniş', INDI: 'Yüzeyde', NRI: 'Halo yörüngesine giriş (NRI)', HALO: 'Halo yörüngesinde', DEP: "Halo'dan ayrılış yakışı",
  TRANSFER: "LLO'ya iniş transferi" };
export function phaseName(p) {
  if (PHASE_TR[p]) return PHASE_TR[p];
  if (/^SK-\d+$/.test(p)) return `İstasyon tutma yakışı (${p})`;
  return /^RAISE-\d+$/.test(p) ? `Yörünge yükseltme yakışı ${p.slice(6)}` : p;
}
export function stName(id) {
  const s = stationById(id);
  if (!s) return id || '—';
  return s.net === 'DSN' ? `${s.name} (${s.id})` : s.name;
}
// HUD'daki kısa ad ve günlük metni
export const DISP_SHORT = { LOS: 'LOS', AOS: 'AOS', ECL_IN: 'Gölgeye giriş', ECL_OUT: 'Gölgeden çıkış', HANDOVER: 'İstasyon devri', NET: 'Ağ devri' };
const shadowOf = (by) => (by === 'Ay' ? "Ay'ın gölgesi" : "Dünya'nın gölgesi");
const DISP_TEXT = {
  LOS: (e) => (e.cause === 'moon' ? `LOS: ${stName(e.from)} ile bağlantı kesildi — Ay araç ile Dünya arasında` : `LOS: ${stName(e.from)} ile bağlantı kesildi — ufkun üstünde istasyon yok`),
  AOS: (e) => (e.dur != null ? `AOS: ${stName(e.to)} bağlantıyı aldı (LOS süresi ${fmtDur(e.dur)})` : `AOS: ${stName(e.to)} bağlantıyı aldı`),
  HANDOVER: (e) => `İstasyon devri: ${stName(e.from)} → ${stName(e.to)}`,
  NET: (e) => `Ağ devri: ${NET_NAME.NSN} → ${NET_NAME.DSN} (Dünya'dan ~${fmt(HANDOVER_KM, 0)} km; Artemis I'de olduğu gibi) · ${stName(e.to)}`,
  ECL_IN: (e) => `Gölgeye giriş: ${shadowOf(e.by)}`,
  ECL_OUT: (e) => (e.dur != null ? `Gölgeden çıkış: ${shadowOf(e.by)} (gölgede ${fmtDur(e.dur)})` : `Gölgeden çıkış: ${shadowOf(e.by)}`),
};
export const dispText = (e) => (DISP_TEXT[e.key] ? DISP_TEXT[e.key](e) : e.key);
// bağlantının ya da ışığın kesildiği olaylar (listede koyu)
export const isDark = (e) => e.key === 'LOS' || e.key === 'ECL_IN';
// sayaç öneki: yakışlar ateşlemeye kalan süre (TIG−, time of ignition), diğer olaylar "kalan"; görev saati (T±) ile karışmasın
const BURN_KEYS = /^(TLI|MCC-\d|LOI|NRI|DEP|DOI|PDI|SK-\d+|RAISE-\d+)$/;
export function countdown(key, dt) {
  const sure = fmtDur(Math.max(0, dt));
  return BURN_KEYS.test(key || '') ? 'TIG−' + sure : tr('kalan {0}', sure);
}
