// Laboratuvar arayüzünün saf yardımcıları (DOM ve THREE yok; Node'da sınanır): düz dille biçimleme, itki zamanı seçenekleri, sonuç yargısı.
import { fmt } from './format.js';
import { AU, etFromJd, jdFromEt, kineticDv, G_SI, impactQ, qStarD } from './deflect.js';
import { MONTHS, UNIT, translateText, t, isEn } from './i18n.js';
import { ellipse } from './uncert.js';

export const LD = 384399;                                    // Ay uzaklığı, km
const AYLAR = MONTHS;

// n anlamlı basamağa yuvarlanmış sayı (53.506 → 53.500; 7'den çok ondalık isteyen küçük değer üslü yazılır, "0,000000000" olmaz)
export const sig = (x, n = 3) => {
  if (!Number.isFinite(x)) return '—'; if (x === 0) return '0';
  const d = n - 1 - Math.floor(Math.log10(Math.abs(x))); if (d > 7) return sci(x, n);
  if (d < 0) { const b = 10 ** -d; return fmt(Math.round(x / b) * b, 0); }
  return fmt(x, d);
};
// kütle (yalnız sayı): on milyondan büyükse üslü; asteroit kütlesi en çok iki basamak bilinir
export const kgSayi = (x, n = 2) => (Number.isFinite(x) && x >= 1e7 ? sci(x, n) : sig(x, n));
export const kmText = (v) => (Math.abs(v) >= 1e6 ? `${sig(v / 1e6, 3)} ${UNIT.mkm}` : `${fmt(v, Math.abs(v) >= 100 ? 0 : 1)} km`);
export const kmEksen = (v) => (v >= 1e6 ? `${fmt(v / 1e6, 0)} ${UNIT.mkm}` : `${v < 1 ? sig(v, 1) : fmt(v, 0)} km`);      // eksen değeri: 10'un kuvveti, gereksiz ondalık yok
export const distText = (v) => (v > 0.02 * AU ? `${sig(v / AU, 4)} ${UNIT.au}` : `${kmText(v)} (${sig(v / LD, 3)} ${UNIT.ld})`);
// yakın geçiş kartı için: ana değer + sezgisel karşılaştırma
export const caDist = (v) => ({ main: kmText(v), sub: v > 0.02 * AU ? `${sig(v / AU, 3)} ${UNIT.au}` : `Ay uzaklığının ${sig(v / LD, 2)} katı` });
export const sizeText = (Dkm) => (!(Dkm > 0) ? '' : Dkm < 1 ? `${fmt(Dkm * 1000, Dkm < 0.01 ? 1 : 0)} m` : `${sig(Dkm, 2)} km`);

// TDB saniyesi (J2000'den) ↔ "YYYY-MM-DD[ HH:MM]" (UTC; TDB−UTC ≈ 69,184 s)
export const etFromISO = (s) => etFromJd(Date.parse(s + 'T00:00:00Z') / 86400000 + 2440587.5) + 69.184;
export const etToISO = (et, withTime = true) => { const ms = (jdFromEt(et) - 2440587.5) * 86400000 - 69184; const s = new Date(ms).toISOString(); return withTime ? s.slice(0, 16).replace('T', ' ') : s.slice(0, 10); };
export const dateLong = (et) => { const [y, m, d] = etToISO(et, false).split('-'); return `${+d} ${AYLAR[+m - 1]} ${y}`; };

// kütleçekimsel olmayan model (deflect.js ngFromSbdb) → kısa açıklama: "Yarkovsky A2 = −2,90×10⁻¹⁴ AB/gün²"
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
export const sci = (x, n = 3) => { if (!(x !== 0 && Number.isFinite(x))) return fmt(x || 0, 0); const [m, e] = x.toExponential(n - 1).split('e'); return `${fmt(+m, n - 1)}×10${String(+e).replace(/./g, (c) => SUP[c] || c)}`; };
export const ngText = (ng) => (ng && ng.A2 ? `Yarkovsky A2 = ${sci(ng.A2)} AB/gün²` : ng ? 'kütleçekimsel olmayan ivme (JPL)' : '');

// tayf türüne göre yoğunluk tahmini (kg/m³)
export const RHO = (spec) => (/^[CBFGD]/.test(spec || '') ? 1400 : /^[SQVAKLR]/.test(spec || '') ? 2600 : /^[MXE]/.test(spec || '') ? 3500 : 2000);

// hızlı hedefler: katalogdaki geçici tanım → görünen ad + tek satırlık neden
export const QUICK_TARGETS = [
  { des: '99942', name: 'Apophis', why: '2029\'da Dünya\'dan ~38.000 km: GEO uydularından da yakın' },
  { des: '101955', name: 'Bennu', why: 'OSIRIS-REx örnek getirdi; 2182 çarpma olasılığı listede' },
  { des: '65803', name: 'Didymos', why: 'DART ona (Dimorphos\'a) çarptı' },
  { des: '2024 YR4', name: '2024 YR4', why: '2032 için çarpma olasılığı yakından izlendi' },
];

// ---------------------------------------------------------------- itki zamanı: "yakın geçişten ne kadar önce?"
const LEADS = [['10y', '10 yıl', 3652.5], ['5y', '5 yıl', 1826.25], ['2y', '2 yıl', 730.5], ['1y', '1 yıl', 365.25], ['3m', '3 ay', 91.3125]];
// caEt: yakın geçiş (TDB s), minEt: izin verilen en erken itki anı (tarama başlangıcı). ok: tarih aralıkta
export function leadChoices(caEt, minEt) {
  return LEADS.map(([id, label, days]) => { const et = caEt - days * 86400; return { id, label, days, et, ok: et >= minEt && et < caEt - 3600 }; });
}
// varsayılan: 5 yıl, olmazsa 2 yıl, 1 yıl, 3 ay (aralığa sığan en uzun, ama 5 yıldan uzun değil)
export function defaultLead(choices) { return choices.find((c) => c.ok && c.days <= 1826.25) || null; }
const birim = (n, bir, cok) => (n === '1' ? bir : `${n} ${cok}`);       // tekil biçim ayrı anahtar: İngilizcede "1 day", "2 days"
export const leadText = (days) => { const y = days / 365.25; return days >= 350 ? `${fmt(y, Math.abs(y - Math.round(y)) < 0.05 ? 0 : 1)} yıl` : days >= 60 ? birim(fmt(days / 30.4375, 0), '1 ay', 'ay') : birim(fmt(days, 0), '1 gün', 'gün'); };
export const onceText = (s) => t('{0} önce', t(s));

// ---------------------------------------------------------------- sonuç yargısı
// r: deflectwork 'deflect' sonucu, p: gönderilen parametreler. kind: good | bad | info
export function verdictOf(r, p) {
  const dB = Math.hypot(r.dXi, r.dZeta), bE = r.b0.bE, hypo = !!p.hypo, base = { dB, bE, hypo };
  // çarpma asteroidi parçalıyorsa itki modeli geçersizdir: kayma ne çıkarsa çıksın "kurtulur" denmez
  const kir = p.method === 'kinetic' && p.D > 0 ? disruptionOf(p.m, p.U, r.M, p.D, p.rho) : null;
  if (kir && kir.kind === 'bad') {
    return { ...base, kind: 'bad', ratio: dB / bE, parcalanir: kir.ratio, title: 'Asteroit parçalanır', detail: `Çarpma enerjisi parçalanma eşiğinin ${sig(kir.ratio, 2)} katı: asteroit bütün hâlde itilmez, dağılır. Hesaplanan kayma bu itki için geçersizdir; parçalar Dünya'ya doğru sürebilir. Daha hafif ya da birden çok çarpıcı ya da asteroide dokunmayan bir yöntem dene.` };
  }
  if (hypo) {
    const ratio = dB / bE;
    return dB >= bE
      ? { ...base, kind: 'good', ratio, title: 'Dünya kurtulur', detail: `Çarpma rotasındaki asteroit Dünya'yı ${kmText(dB - bE)} farkla ıskalar.` }
      : { ...base, kind: 'bad', ratio, title: 'Bu itki yetmez', detail: `Çarpma noktası yalnızca ${kmText(dB)} kayar; Dünya'yı ıskalatmak için en az ${kmText(bE)} gerekir (%${fmt(100 * ratio, 0)} sağlandı). Daha erken ya da daha güçlü bir itki dene.` };
  }
  const rp0 = r.b0.rp, imp0 = !!r.b0.impact, rp1 = r.after ? r.after.rp : null, imp1 = !!(r.after && r.after.impact);
  const move = rp1 == null ? 'Nominal geçişin 40 günü içinde Dünya\'ya 0,2 AB\'den yakın geçiş kalmadı.' : `En yakın geçiş ${distText(rp0)} → ${distText(rp1)}.`;
  // sonraki geçişler (deflectwork 'later'): itki bu geçişi kurtarıp asteroidi yıllar sonraki bir çarpmaya götürebilir (anahtar deliği)
  const lt = r.later, fD = lt && lt.D ? lt.D.find((x) => x.impact) : null, fN = lt && lt.N ? lt.N.find((x) => x.impact) : null;
  if (!imp1 && fD && !(fN && Math.abs(fN.et - fD.et) < 0.5 * 365.25 * 86400)) {
    return { ...base, kind: 'bad', title: 'Saptırma ileride çarpmaya yol açar', laterImpact: fD, detail: `${move} Ama ${dateLong(fD.et)} geçişinde Dünya'ya çarpar: itki asteroidi bir anahtar deliğine soktu. İtkinin büyüklüğünü, yönünü ya da zamanını biraz değiştir.` };
  }
  if (!imp1 && fN && !fD) return { ...base, kind: 'good', title: imp0 ? 'Çarpma önlendi' : 'İleriki çarpma önlendi', detail: `${move} Nominal yörüngedeki ${dateLong(fN.et)} çarpması da ortadan kalkar.` };
  if (imp0 && !imp1) return { ...base, kind: 'good', title: 'Çarpma önlendi', detail: move };
  if (!imp0 && imp1) return { ...base, kind: 'bad', title: 'Saptırma çarpmaya yol açtı', detail: move };
  if (imp0 && imp1) return { ...base, kind: 'bad', title: 'Yine çarpar', detail: `${move} İtkiyi büyüt ya da daha erken uygula.` };
  return { ...base, kind: 'info', title: 'Dünya\'yı ıskalamaya devam eder', detail: rp1 == null ? `${move} Doğrusal tahmine göre geçiş noktası ${kmText(dB)} kayar.` : `${move} Geçiş noktası ${kmText(dB)} kaydı.` };
}
// "ne kadar gerekir?" cümlesi (bir yakalama yarıçapı kadar kaydırmak için)
export function needText(r, p) {
  const req = r.dvReqMps;
  if (!(req > 0)) return '';
  // çok uzak geçişte Güneş'in çekimi hiperbolü geçiş boyunca bozar: B-düzlemindeki nokta okunduğu ana bağlıdır (Didymos 2123, 0,039 AB: tam 11,6 km, doğrusal 4,7 km)
  const uzak = r.ca && r.ca.dist > 0.02 * AU ? t('Bu geçiş Dünya\'dan çok uzak: B-düzlemindeki kayma ve gereken Δv yaklaşıktır, birkaç kat yanılabilir.') : '';
  const birles = (...x) => x.filter(Boolean).join(' ');
  if (p.method === 'tractor') {
    const d = p.gk * p.R, mReq = r.FreqN * d * d / (G_SI * r.M);
    return birles(t(`Bir yakalama yarıçapı (${kmText(r.b0.bE)}) kadar kaydırmak için bu zamanlamayla Δv ≈ ${sig(req * 1000, 3)} mm/s gerekir: ${fmt(p.gk, 1)} yarıçap uzaklıkta ${fmt(p.days, 0)} gün duran ≈ ${kgSayi(mReq, 2)} kg'lık bir araç.`), uzak);
  }
  const mk = p.method === 'kinetic' ? gerekenKutle(req, r.M, p.beta, p.U) : null;
  const kirar = mk && p.D > 0 && disruptionOf(mk, p.U, r.M, p.D, p.rho).kind === 'bad' ? t('Bu kütle de asteroidi parçalar: tek çarpıcı yetmez.') : '';
  return birles(t(p.method === 'kinetic'
    ? `Bir yakalama yarıçapı (${kmText(r.b0.bE)}) kadar kaydırmak için bu zamanlamayla Δv ≈ ${sig(req * 1000, 3)} mm/s gerekir: aynı hız ve β ile ≈ ${kgSayi(mk ?? Infinity, 2)} kg'lık bir çarpıcı.`
    : `Bir yakalama yarıçapı (${kmText(r.b0.bE)}) kadar kaydırmak için bu zamanlamayla Δv ≈ ${sig(req * 1000, 3)} mm/s gerekir: ≈ ${sig(r.FreqN, 3)} N × ${fmt(p.days, 0)} gün itki.`), kirar, uzak);
}

// Δv (m/s) için gereken çarpıcı kütlesi: Δv = β·m·U/(M + m) ⇒ m = M·Δv/(β·U − Δv); çarpma hızı yetmiyorsa null
export const gerekenKutle = (dvMps, M, beta, Ukms) => { const q = beta * Ukms * 1000 - dvMps; return q > 0 ? M * dvMps / q : null; };

// ---------------------------------------------------------------- adım özetleri (başlık satırı)
export const targetSummary = (t) => (t ? `${t.name}${t.Dkm ? ' · Ø ' + sizeText(t.Dkm) : ''}` : 'Asteroit seç');
export const caSummary = (c) => (c ? `${dateLong(c.et)} · ${kmText(c.dist)}` : 'Önce bir hedef seç');
export function pushSummary(p, leadLabel) {
  if (!p) return 'Önce bir yakın geçiş seç';
  const how = p.method === 'kinetic' ? `Kinetik · ${fmt(p.m, 0)} kg × ${fmt(p.U, 1)} km/s` : p.method === 'tractor' ? `Çekim traktörü · ${fmt(p.gm, 0)} kg × ${fmt(p.days, 0)} gün` : `Sürekli · ${sig(p.F, 2)} N × ${fmt(p.days, 0)} gün`;
  return `${t(how)} · ${t(leadLabel)}`;
}
export const DIRS = { along: 'yörünge boyunca (ileri)', anti: 'yörünge boyunca (geri)', best: 'en etkili yön (STM)', radial: 'radyal (Güneş\'ten dışa)', normal: 'yörünge normali', vec: 'önleme yörüngesinden (çarpma hızı yönü)' };

// doğrulama notu (DART/Dimorphos ölçümü ile motorun uyumu)
export function dartNote() {
  const M = 4.3e9, dv = kineticDv(579.4, 6.1449, 3.61, M), a = 1206, P = 11.921 * 3600, v = 2 * Math.PI * a / P;
  return `Doğrulama — DART/Dimorphos (2022): 579 kg, 6,14 km/s, β = 3,61, M = 4,3×10⁹ kg → kafa kafaya Δv = ${fmt(dv * 1000, 2)} mm/s. `
    + `Ölçülen yörünge boyu bileşen 2,70 mm/s, ikili yörünge periyodunda ${fmt(3 * P * 2.7e-3 / v / 60, 1)} dk kısalma verir (gözlenen 33,0 ± 1,0 dk). `
    + 'Apophis 2029 yakın geçişi bu motorla JPL CAD değerinden 1 km içinde bulunur.';
}

// ---------------------------------------------------------------- paylaşılabilir bağlantı ve deneme geçmişi
// Saptırma deneyinin tüm ayarları adres parametrelerine yazılır: bağlantıyı açan aynı hedefi tarar, aynı geçişi seçer ve aynı itkiyi hesaplar.
//   hedef (SBDB tanımı), bas (tarama başlangıcı), yil (tarama süresi), gecis (yakın geçiş günü), yontem (kin | sur), m, U, beta | F, gun,
//   itki (itki günü), yon, yv (yon = vec: çarpma yönü "x,y,z"), senaryo (gercek | varsayim), D, rho (yalnız kullanıcı değiştirdiyse)
export const LINK_KEYS = ['hedef', 'bas', 'yil', 'gecis', 'yontem', 'm', 'U', 'beta', 'F', 'gun', 'k', 'itki', 'yon', 'yv', 'senaryo', 'D', 'rho'];
const ISO_DAY = /^\d{4}-\d\d-\d\d$/;
const num = (s) => (s != null && s !== '' && Number.isFinite(+s) ? +s : null);
// s: { des, start, years, caDay, method, m, U, beta, F, days, applyDay, dir, hypo, D?, rho? } → { anahtar: metin }
export function linkFromState(s) {
  const o = { hedef: s.des, bas: s.start, yil: String(s.years), gecis: s.caDay, yontem: s.method === 'thrust' ? 'sur' : s.method === 'tractor' ? 'cek' : 'kin' };
  if (s.method === 'thrust') Object.assign(o, { F: String(s.F), gun: String(s.days) });
  else if (s.method === 'tractor') Object.assign(o, { m: String(s.gm), k: String(s.gk), gun: String(s.days) });
  else Object.assign(o, { m: String(s.m), U: String(s.U), beta: String(s.beta) });
  Object.assign(o, { itki: s.applyDay, yon: s.dir, senaryo: s.hypo ? 'varsayim' : 'gercek' });
  if (s.dir === 'vec' && Array.isArray(s.dirVec)) o.yv = s.dirVec.map((x) => x.toFixed(6)).join(',');       // önleme görevinin çarpma yönü (ICRF birim vektör)
  if (s.D > 0 && s.rho > 0) Object.assign(o, { D: String(s.D), rho: String(s.rho) });
  return o;
}
// adres parametreleri (URLSearchParams ya da düz nesne) → durum ya da null (hedef yoksa). Geçersiz alanlar atılır, eksikler varsayılana kalır.
export function stateFromLink(q) {
  const get = (k) => (typeof q.get === 'function' ? q.get(k) : q[k]);
  const des = (get('hedef') || '').trim().slice(0, 40); if (!des) return null;
  const day = (k) => { const v = get(k); return v && ISO_DAY.test(v) ? v : null; };
  const yontem = get('yontem'), yon = get('yon'), sc = get('senaryo');
  const s = { des, start: day('bas'), years: num(get('yil')), caDay: day('gecis'), method: yontem === 'sur' ? 'thrust' : yontem === 'cek' ? 'tractor' : 'kinetic', applyDay: day('itki'),
    dir: Object.hasOwn(DIRS, yon || '') ? yon : null, hypo: sc === 'varsayim' ? true : sc === 'gercek' ? false : null };
  for (const k of ['m', 'U', 'beta', 'F', 'D', 'rho']) { const v = num(get(k)); s[k] = v != null && v > 0 ? v : null; }
  const g = num(get('gun')); s.days = g != null && g > 0 ? g : null;
  const kk = num(get('k')); s.gk = kk != null && kk >= 1 ? kk : null;
  if (s.method === 'tractor') { s.gm = s.m; s.m = null; }
  const yv = (get('yv') || '').split(',').map(Number), yn = Math.hypot(...yv);
  s.dirVec = yv.length === 3 && yv.every(Number.isFinite) && yn > 0.5 ? yv.map((x) => x / yn) : null;
  if (s.dir === 'vec' && !s.dirVec) s.dir = null;
  if (s.years != null) s.years = Math.max(1, Math.min(120, Math.round(s.years)));
  return s;
}
// bir hesabın geçmiş satırı (deflectwork sonucu r, gönderilen parametreler p, hedef t, bağlantı link)
export function historyRow(r, p, t, link) {
  const v = verdictOf(r, p), dB = Math.hypot(r.dXi, r.dZeta);
  return { at: Date.now(), name: t.name, des: t.des, caEt: r.ca.et, caDist: r.ca.dist, method: p.method,
    leadDays: r.leadDays, dvMps: r.dvMps, shiftKm: dB, bEKm: r.b0.bE, hypo: !!p.hypo, kind: v.kind, title: v.title, link };
}
// satırın itkisi: bağlantıdaki sayılardan, çizildiği anda biçimlenir (saklanan metin başka dilde "3.543 kg" diye kalırdı); eski kayıtlarda saklı metin
export function howText(h) {
  const p = stateFromLink(new URLSearchParams(h.link || ''));
  if (p && h.method === 'kinetic' && p.m && p.U) return `${fmt(p.m, 0)} kg × ${fmt(p.U, 1)} km/s`;
  if (p && h.method === 'tractor' && p.gm && p.days) return t(`çekim traktörü ${fmt(p.gm, 0)} kg × ${fmt(p.days, 0)} gün`);
  if (p && h.method === 'thrust' && p.F && p.days) return t(`${sig(p.F, 2)} N × ${fmt(p.days, 0)} gün`);
  return h.how || '';
}
// geçmiş → CSV (virgülle ayrılmış, RFC 4180 tırnaklama; sayılar nokta ondalıklı ki tablolama programları okusun)
export function historyCsv(rows) {
  const q = (x) => { const s = String(x ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['tarih', 'hedef', 'tanim', 'yakin_gecis_utc', 'gecis_km', 'yontem', 'itki', 'once_gun', 'dv_mm_s', 'kayma_km', 'yakalama_yaricapi_km', 'senaryo', 'sonuc', 'baglanti'].map((x) => translateText(x));
  const lines = rows.map((h) => [new Date(h.at).toISOString(), h.name, h.des, etToISO(h.caEt), h.caDist.toFixed(1), h.method, howText(h), h.leadDays.toFixed(1), (h.dvMps * 1000).toPrecision(4),
    h.shiftKm.toFixed(1), h.bEKm.toFixed(1), translateText(h.hypo ? 'carpacak_olsaydi' : 'gercek'), translateText(h.title), h.link].map(q).join(','));
  return [head.join(','), ...lines].join('\n') + '\n';
}

// ---------------------------------------------------------------- belirsizlik (uncert.js carpmaOlasiligi sonucu → düz dil)
// olasılık → yüzde sayısı ("%" şablondadır: çeviride "{0}%" olur); küçük olasılık iki anlamlı basamakla yazılır (0,0010), 10⁻¹⁰'un altı 0
const P_SIFIR = 1e-10, pct = (p) => (p < P_SIFIR ? '0' : 1 - p < P_SIFIR ? '100' : p < 0.01 ? sig(100 * p, 2) : p > 0.99 ? fmt(100 * p, Math.min(9, 1 - Math.floor(Math.log10(100 * (1 - p))))) : fmt(100 * p, p < 0.1 || p > 0.9 ? 1 : 0));
export const sigPct = (s) => fmt(100 * (Math.exp(s) - 1), 0);                         // ln-σ → yüzde (çarpımsal 1σ)
// mc: carpmaOlasiligi sonucu; o: { hypo, sM, sBeta, sDv, method, SB (2×2 ya da null), dvReqMps, M, p (parametreler) }
// Dönüş: { kind, title, detail: [cümle…] } (cümleler arayüzde ayrı metin düğümleri: çeviri her cümleyi ayrı eşler)
export function uncertText(mc, o) {
  const src = o.method === 'kinetic' ? `Hız değişiminde kütle (1σ %${sigPct(o.sM)}) ve β (1σ %${sigPct(o.sBeta)}) belirsiz.`
    : o.method === 'tractor' ? `Çekim traktörü asteroidin kütlesinden bağımsızdır; hız değişiminde yalnız çap (aracın uzaklığı, 1σ %${sigPct(o.sDv / 2)}) belirsiz.`
      : `Hız değişiminde kütle (1σ %${sigPct(o.sM)}) belirsiz.`;
  const range = `Kayma %90 olasılıkla ${kmText(mc.shiftQ[0])} – ${kmText(mc.shiftQ[2])}.`;
  if (o.parcalanir) return { kind: 'bad', title: 'Iskalama olasılığı verilemez', detail: ['Çarpma asteroidi parçalıyor: tek parça hâlinde itildiğini varsayan belirsizlik hesabı burada geçersiz.'] };
  if (o.hypo) {
    const pm = 1 - mc.pImpact, kind = pm >= 0.95 ? 'good' : pm < 0.5 ? 'bad' : 'warn';
    const dv95 = o.dvReqMps * Math.exp(1.6449 * o.sDv);
    const need = o.method === 'kinetic' ? `%95 güvenle kurtarmak için Δv ≈ ${sig(dv95 * 1000, 3)} mm/s: ≈ ${kgSayi(gerekenKutle(dv95, o.M, o.p.beta, o.p.U) ?? Infinity, 2)} kg'lık çarpıcı.`
      : `%95 güvenle kurtarmak için Δv ≈ ${sig(dv95 * 1000, 3)} mm/s.`;
    // kütle ve β dağılımı varsayımdır: binde birden ince olasılık yazılmaz
    const title = pm > 0.999 ? 'Belirsizlikle: %99,9\'un üstünde olasılıkla ıskalar' : pm < 0.001 ? 'Belirsizlikle: ıskalama olasılığı %0,1\'in altında' : `Belirsizlikle: %${fmt(100 * pm, pm < 0.1 || pm > 0.9 ? 1 : 0)} olasılıkla ıskalar`;
    return { kind, title, detail: [src, range, need] };
  }
  const orbit = o.SB ? `Geçiş noktasının yörünge belirsizliği (1σ) ≈ ${kmText(ellipse(o.SB).s1)} (JPL kovaryansı).` : 'Yörünge kovaryansı yok: yalnız itkinin belirsizliği hesaba katıldı.';
  const p0 = mc.pImpact0, p1 = mc.pImpact, kind = Math.max(p0, p1) < P_SIFIR || Math.abs(p1 - p0) < 0.01 * p0 ? 'info' : p1 < p0 ? 'good' : 'bad';
  if (!o.SB && Math.max(p0, p1) < P_SIFIR) return { kind, title: 'Çarpma olasılığı bilinmiyor', detail: [orbit, src, range] };          // nominal yörünge ıskalıyor, ne kadar belirsiz olduğu bilinmiyor: "%0" denemez
  return { kind, title: `Çarpma olasılığı: itkisiz %${pct(mc.pImpact0)} → itkili %${pct(mc.pImpact)}`, detail: [orbit, src, range] };
}

// ---------------------------------------------------------------- önleme görevi (intercept.js en iyi çözüm → düz dil)
// b: porkchop en iyi hücresi, bE: yakalama yarıçapı (km), rocket: roket adı
export function interceptRows(b, bE, rocket) {
  return [
    ['Fırlatma günü', `${dateLong(b.etL)} · ${rocket}`],
    ['Uçuş süresi', `${fmt(b.tofDays, 0)} gün → çarpma ${dateLong(b.etA)}`],
    ['Kalkış enerjisi C3', `${fmt(b.C3, 1)} km²/s² (v∞ ${fmt(b.vinf, 2)} km/s)`],
    ['Çarpıcı kütlesi', `${fmt(b.m, 0)} kg (roketin bu C3'te taşıyabildiği)`],
    ['Çarpma hızı', `${fmt(b.U, 2)} km/s`],
    ['Δv', `${sig(b.dvMps * 1000, 3)} mm/s`],
    ['Kayma / yakalama yarıçapı', `${kmText(b.shift)} / ${kmText(bE)} (%${fmt(100 * b.shift / bE, 0)})`],
  ];
}

// ---------------------------------------------------------------- parçalanma (kinetik çarpma)
// m (kg), U (km/s), M (kg), D (km), rho (kg/m³) → { Q, Qs, ratio, kind: ok | warn | bad, text }
export function disruptionOf(m, U, M, D, rho) {
  const Q = impactQ(m, U, M), Qs = qStarD(D * 500, rho || 2000), ratio = Q / Qs;
  const base = `Çarpmanın özgül enerjisi ${sig(Q, 2)} J/kg; parçalanma eşiği Q*_D ≈ ${sig(Qs, 2)} J/kg (Benz ve Asphaug 1999)`;
  if (ratio >= 1) return { Q, Qs, ratio, kind: 'bad', olcu: `${base}.`, text: `${base}. Asteroit itilmez, parçalanır: parçalar aynı yörüngede kalabilir; saptırma modeli burada geçersizdir. Daha hafif ya da birden çok çarpıcı dene.` };
  if (ratio >= 0.1) return { Q, Qs, ratio, kind: 'warn', text: `${base}. Eşiğe oranı %${fmt(100 * ratio, 0)}: moloz yığını bir asteroit dağılabilir.` };
  return { Q, Qs, ratio, kind: 'ok', text: `${base}: eşiğin çok altında, asteroit bütün kalır.` };
}

// sonraki geçişler tablosu: nominal ve saptırılmış geçişler zamana göre eşlenir (±120 gün); { et, n, d } (n/d: { dist, impact } ya da null)
export function laterRows(lt, max = 12) {
  if (!lt) return [];
  const W = 120 * 86400, N = lt.N || [], Dd = (lt.D || []).map((x) => ({ ...x, used: false })), rows = [];
  for (const n of N) {
    const d = Dd.filter((x) => !x.used && Math.abs(x.et - n.et) < W).sort((a, b) => Math.abs(a.et - n.et) - Math.abs(b.et - n.et))[0];
    if (d) d.used = true; rows.push({ et: n.et, n, d: d || null });
  }
  for (const d of Dd) if (!d.used) rows.push({ et: d.et, n: null, d });
  rows.sort((a, b) => a.et - b.et);
  if (rows.length <= max) return rows;
  const carpan = rows.filter((x) => (x.n && x.n.impact) || (x.d && x.d.impact)), al = new Set([...carpan, ...rows].slice(0, max));       // kısaltılınca çarpma satırı düşmesin
  return rows.filter((x) => al.has(x));
}
export const passText = (x) => (!x ? '—' : x.impact ? 'ÇARPMA' : distText(x.dist));

// ---------------------------------------------------------------- yakın geçiş kartı: JPL kaydı (j: SBDB ca_data satırı, AB) ve yörünge belirsizliği (cc: durum kodu 0–9)
// "uyumlu" yalnız uzaklık JPL'in 3σ aralığındaysa (binde bir payla) denir; aralık belirgin genişse o da yazılır
export function jplText(dist, j, cc = null) {
  if (!j || !(+j.dist > 0)) return cc >= 3 && cc <= 9 ? `yörünge belirsizliği ${cc}/9: uzaklık yaklaşık` : '';
  const d = +j.dist * AU, lo = +j.dist_min > 0 ? +j.dist_min * AU : d, hi = +j.dist_max > 0 ? +j.dist_max * AU : d, pay = 1e-3 * d, yari = (hi - lo) / 2;
  const v = `${kmText(d)}${yari > 0.01 * d ? `, 3σ ±${kmText(yari)}` : ''}`;
  return dist >= lo - pay && dist <= hi + pay ? `JPL ile uyumlu (${v})` : `JPL: ${v}`;
}
// 3B görünümün notu: çizilen yollar gerçek yörüngedir; "çarpacak olsaydı" sonucuyla karışmasın, görünüm dışında kalan saptırılmış yol söylensin
export function not3b(r, hypo) {
  const a = hypo ? `3B görünüm gerçek yörüngeyi çizer: asteroit gerçekte Dünya'yı ${kmText(r.b0.rp)} uzaktan geçer; sonuç aynı itkinin çarpma rotasındaki etkisidir.` : '';
  const b = r.after && r.after.dist > 2.5 * r.ca.dist ? `Saptırılmış yol görünümün dışında kalır (${kmText(r.after.dist)}).` : '';
  return [a, b].filter(Boolean).map((x) => t(x)).join(' ');
}

// ---------------------------------------------------------------- grafik etiketleri
// (x, y) noktasının çevresinde, dolu kutulara ([x0, y0, x1, y1]) ve kenarlara değmeyen ilk yer; bulununca kutu listeye eklenir. tw: yazı genişliği
// zorunlu değilse yer yoksa null (etiket yazılmaz); zorunluysa sol kenarda boş satır aranır
export function etiketYeri(dolu, x, y, tw, w, h, zorunlu = false) {
  const H = 12, bos = (q) => q[0] >= 2 && q[2] <= w - 2 && q[1] >= 2 && q[3] <= h - 2 && !dolu.some((d) => q[0] < d[2] && q[2] > d[0] && q[1] < d[3] && q[3] > d[1]);
  const ad = []; for (const r of [7, 16, 28, 42]) ad.push([x + r, y - r + 4], [x + r, y + r + 6], [x - r - tw, y - r + 4], [x - r - tw, y + r + 6], [x - tw / 2, y - r - 2], [x - tw / 2, y + r + 10]);
  if (zorunlu) for (let k = h - 6; k > 14; k -= 13) ad.push([6, k]);
  for (const [bx, by] of ad) { const q = [bx - 1, by - H + 2, bx + tw + 1, by + 3]; if (bos(q)) { dolu.push(q); return { x: bx, y: by }; } }
  return null;
}

// şekil modellerinin künyesi katalogda Türkçedir (models/ast/katalog.json): yazar adları kalır, "vd.", "radar modeli" ve açıklamalar çevrilir
const KUNYE = [[/ vd\./g, ' et al.'], [/ radar modeli/g, ' radar model'], [/^Radar modeli/, 'Radar model'], [/ modeli$/, ' model'], [/\(geri yönlü\)/, '(retrograde)'], [/\(ana gövde\)/, '(primary body)'],
  [/radar \+ uyarlamalı optik şekli; yüzey dokusu temsilî/, 'radar + adaptive-optics shape; illustrative surface texture']];
export const kaynakAdi = (s, en = isEn) => (en ? KUNYE.reduce((a, [k, v]) => a.replace(k, v), String(s)) : s);
