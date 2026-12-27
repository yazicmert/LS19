// Uçuş telemetrisinin uyarıları (telemetry.js). Fiziksel eşiklere dayanır; seviye: bad kırmızı, warn sarı, info mavi.
import { fmt, fmtInt } from './format.js';
import { velEnvelope } from './touchdown.js';

export const LIMITS = { vz: 10 * 0.3048, vh: 4 * 0.3048 };        // temas sınırları, m/s: iniş takımının hız zarfı (NASA TN D-6850: dikey 10 ft/s, yatay 4 ft/s; touchdown.js TOUCH ile aynı, görev başarı ölçütü mission.js touchdown)
export const LANDING_PHASES = new Set(['PDI', 'YAKLASMA', 'SON_INIS', 'INDI']);
const f0 = fmtInt, f1 = (x) => fmt(x, 1), f2 = (x) => fmt(x, 2);                          // önbellekli biçimleyiciler (format.js)
const indi = (tel) => tel.phase === 'INDI';                                             // temas sonrası iniş uyarıları anlamsız (sonuç ayrıca bildirilir)

// Sert temas riski: temasa 10 m kala hız, inişin başarısını belirleyen zarfın (touchdown.js velEnvelope: dikey sınır yatay hızla azalır) dışındaysa. Nominal iniş profili burada dikey ≲ 0,7 m/s'dir (vz_ref = −0,001 − 0,07·h km/s),
// bu yüzden daha yüksekteki hızlar uyarı sayılmaz; yüksekte sorun, durma yüksekliği uyarısıyla (stopMargin) yakalanır.
export function touchRisk(tel) {
  const L = tel.land;
  return !!L && !indi(tel) && L.h * 1000 < 10 && !velEnvelope(L.vz * 1000, L.vh * 1000).ok;
}

// kademe Δv payı ve yakıt. margins: dvMargins çıktısı
function kademeUyarilari(push, tel, margins, stages) {
  for (const q of margins) {
    if (!(q.req > 0)) continue;
    const nm = stages[q.stage] ? stages[q.stage].name : 'Kademe ' + q.stage;
    if (q.margin < 0) push('dv' + q.stage, 'bad', `${nm}: Δv yetersiz — kalan plan ${f0(q.req)} m/s, roket denklemiyle kalan ${f0(q.avail)} m/s (eksik ${f0(-q.margin)} m/s)`);
    else if (q.base > 0 && q.unplanned > Math.max(5, 0.5 * q.base)) push('dv' + q.stage, 'warn', `${nm}: plan dışı ${f0(q.unplanned)} m/s harcandı; tasarım payının (${f0(q.base)} m/s) yarısından fazlası gitti`);
  }
  const st = tel.stage;
  if (st && st.k >= 1 && tel.prop <= 0 && !indi(tel)) push('burnout', 'bad', `${st.name}: yakıt bitti, itki yok`);
}

// Osküle konik yalnız merkez cismin çekimini bilir. Uyarı, çarpmaya kalan sürede üçüncü cisimlerin yaratacağı konum hatası (½·a_bozucu·t²) delme derinliğinin
// (iniş yeri yarıçapı − periselen) yarısından küçükse verilir; halo yörüngelerinde ve uzak transferde koniğin periseleni yanıltıcıdır, uyarı verilmez.
function yuzeyiKesiyor(tel, rSite) {
  if (!tel.isMoon || !rSite || !(tel.orbit.rp < rSite) || LANDING_PHASES.has(tel.phase) || tel.tImpact == null) return false;
  return 0.5 * tel.pertRatio * tel.g * tel.tImpact * tel.tImpact < 0.5 * (rSite - tel.orbit.rp);
}
function yorungeUyarilari(push, tel, rSite) {
  const { rp, ra, bound, altPeri } = tel.orbit;
  if (yuzeyiKesiyor(tel, rSite)) push('surf', 'bad', `Yörünge Ay yüzeyini kesiyor: periselen irtifası ${f1(rp - rSite)} km, motor kesilirse ${f0(tel.tImpact)} s sonra çarpma`);
  // Dünya'ya yakın, Dünya'nın baskın olduğu bağlı yörüngeler (apoje < 100.000 km: Ay gelgiti perijeyi ~10⁻³ oranında oynatır); görev motoru 80 km'de görevi sonlandırır
  if (!tel.isMoon && bound && ra < 100000 && altPeri < 80) push('reentry', 'bad', `Dünya atmosferine giriş yörüngesi: perije irtifası ${f1(altPeri)} km`);
}

function inisUyarilari(push, tel) {
  const L = tel.land, st = tel.stage;
  if (!L || !LANDING_PHASES.has(tel.phase) || indi(tel)) return;
  if (tel.twrMax != null && st && st.k >= 1 && tel.twrMax < 1) push('twr', 'bad', `İtki/ağırlık ${fmt(tel.twrMax, 2)} < 1: azami itkiyle bile askıda kalınamaz`);
  else if (L.hoverOk === false && L.h < 1) push('hover', 'warn', 'En düşük itki ağırlıktan büyük (ya da azami itki yetmiyor): askıda kalınamaz');
  if (L.h > 0 && L.stopMargin < 0 && L.vz < 0 && L.h < 20) push('stop', 'bad', `Durma yüksekliğinin altında: ${f0(L.h * 1000)} m irtifada ${f1(-L.vz * 1000)} m/s alçalışı azami itki ${f0(L.stopH * 1000)} m'de durdurabilir`);
  if (touchRisk(tel)) push('touch', 'warn', `Temas hızı sınırın üstünde: dikey ${f2(Math.abs(L.vz) * 1000)} m/s (sınır ${f2(velEnvelope(L.vz * 1000, L.vh * 1000).vzMax)}), yatay ${f2(L.vh * 1000)} m/s (sınır ${f2(LIMITS.vh)})`);
}

function yonelimUyarilari(push, tel) {
  const A = tel.att;
  if (!A) return;
  if (A.mode === 'free') push('attfree', 'bad', 'Yönelim denetimsiz: RCS yakıtı bitti, gimbal yok — araç torksuz serbest dönüyor');
  else if (A.rcsLeft != null && A.rcsLeft <= 0) push('rcsout', 'bad', 'RCS yakıtı bitti: araç yalnız motor çalışırken (gimballe) yönelebilir');
  else if (A.rcsFrac != null && A.rcsFrac < 0.2) push('rcslow', 'warn', `RCS yakıtı azaldı: ${f1(A.rcsLeft)} kg kaldı (bütçe ${f0(A.rcsCap)} kg)`);
  if (tel.F > 0 && A.errT >= 8 && !indi(tel)) push('atterr', 'warn', `İtki ekseni komuttan ${f1(A.err * 180 / Math.PI)}° saptı ve ${f0(A.errT)} s'dir düzelmiyor (itki gerçek eksen boyunca uygulanıyor)`);
}

const GOLGE = { Ay: "Ay'ın", 'Dünya': "Dünya'nın" };
function ortamUyarilari(push, tel) {
  if (!tel.earthVisible) push('los', 'info', 'Dünya ile görüş hattı yok: Ay engelliyor (haberleşme kesik)');
  if (tel.eclipseBy) push('ecl', 'info', `${GOLGE[tel.eclipseBy] || tel.eclipseBy} gölgesinde: Güneş ışığı %${f0(100 * tel.sunFrac)}`);
}

// o: { stages, rSite }. Döner: [{ id, level, text }]
export function alerts(tel, margins = [], o = {}) {
  const out = [], push = (id, level, text) => out.push({ id, level, text });
  kademeUyarilari(push, tel, margins, o.stages || []);
  yorungeUyarilari(push, tel, o.rSite);
  inisUyarilari(push, tel);
  yonelimUyarilari(push, tel);
  ortamUyarilari(push, tel);
  return out;
}
