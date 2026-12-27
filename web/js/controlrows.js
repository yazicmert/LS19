// Kontrol panelinin satırları (controlpanel.js'ten ayrıldı): bölümler, her satırın başlığı, değeri ve açıklaması; en alttaki fizik notları.
// Satır: [başlık, değer(tel, bağlam) → metin | [metin, sınıf] | null (satır gizli), açıklama]. tel: telemetry.js computeTelemetry; bağlam: controlpanel.js satirBaglami.
// Açıklama fare ile üzerine gelince görünür ve değerin neye dayandığını (tanım/formül) yazar.
import { R_E } from './engine.js';
import { LANDING_MODES } from './mission.js';
import { fmtEksi as fmt, fmtUs, yuzde } from './format.js';
import { UNIT } from './i18n.js';
import { NET_NAME, DSN } from './groundnet.js';
import { D, km, spd, ang, dur, latlon, sg } from './controlformat.js';

const AU = 149597870.7;
const varsa = (x, f) => (x != null ? f(x) : '—');
// bölümün alt nesnesiyle çalışan satırlar: iniş (Ay'ın yakınında değilse "—"), yönelim (6-DOF yoksa satır gizli), yörünge
const inis = (f) => (t, c) => (t.land ? f(t.land, t, c) : '—');
const yon = (f) => (t) => (t.att ? f(t.att) : null);
const yor = (f) => (t) => f(t.orbit, t);

// ---------------------------------------------------------------- iniş
function askidaKalma(t) {
  if (t.hoverThr == null) return '—';
  const L = t.land;
  return [`%${fmt(100 * t.hoverThr, 0)}${L && L.hoverOk ? '' : ' (olanaksız)'}`, L && L.hoverOk === false ? 'bad' : null];
}
function optimalPlan(t, c) {
  const P = c.opt;
  if (!P) return null;
  return `${fmt(P.tf, 0)} s · ~${fmt(P.fuel, 0)} kg · ${P.replans} yeniden çözüm${P.fails ? ` (${P.fails} başarısız)` : ''}`;
}
const INIS = [
  ['İrtifa (iniş yeri)', inis((L) => km(L.h))],
  ['Dikey · yatay hız', inis((L, t, c) => [`${sg(L.vz, spd)} · ${spd(L.vh)}`, c.touchCls]),
    'yüzeye göre; temas sınırı: yatay ≤ 1,22 m/s, dikey ≤ 3,05 m/s (yatay hız 1,22 m/s\'ye çıktıkça 2,13 m/s\'ye iner; Apollo LM iniş takımı; görev başarı ölçütü)'],
  ['Menzil (yer yüzü)', inis((L) => varsa(L.groundRange, km)), 'iniş yeri ile aracın alt noktası arasındaki büyük daire yayı'],
  ['Menzil · yan sapma', inis((L) => varsa(L.down, () => `${km(L.down)} · ${km(L.cross)}`)), 'iniş yerine göre yerel çerçeve: x yaklaşma yönü, y yan'],
  ['Yerçekimi', (t) => `${fmt(t.g * 1000, 3)} m/s²`, 'g = μ/r²'],
  ['Azami · net ivme', inis((L, t) => `${fmt(t.aMax * 1000, 2)} · ${fmt(L.aNet * 1000, 2)} m/s²`), 'azami = T/m; net = T/m − g (düşey, tam gaz)'],
  ['Askıda kalma gazı', askidaKalma, 'm·g/T; en düşük gazdan küçükse askıda kalınamaz'],
  ['Motor kesilirse çarpma', (t) => (t.tImpact != null ? dur(t.tImpact) : 'çarpmaz'), 'oskülatör konikte r = iniş yeri yarıçapı olana dek süre (Kepler)'],
  ['Durma yüksekliği', inis((L, t, c) => [`${km(L.stopH)} (pay ${km(L.stopMargin)})`, L.stopMargin < 0 && !c.temas ? 'bad' : null]),
    'tam gazla dikey hızı sıfırlamak için gereken irtifa: v²/(2(a_azami − g)); pay = irtifa − durma yüksekliği'],
  ['Hız sıfırlama Δv ≥', inis((L, t) => `${fmt(L.vRel * 1000, 0)} m/s (kalan ${fmt(t.dvStage * 1000, 0)})`),
    'yüzeye göre hızı sıfırlamak için en az |v| Δv gerekir (yerçekimi kaybı ayrıca eklenir)'],
  ['Güneş yüksekliği', inis((L) => varsa(L.sunElev, (x) => ang(x, 1)))],
  ['İniş güdümü', (t, c) => (c.landing ? LANDING_MODES[c.landing] || c.landing : null),
    'ZEM/ZEV: sıfır-çaba-ıskası güdümü (Apollo benzeri). Optimal: kayıpsız dışbükeyleştirilmiş yakıt-optimal güdüm (SOCP), kapalı döngüde yeniden çözülür'],
  ['Optimal plan', optimalPlan, 'PDI anındaki ilk plan: iniş süresi ve yakıt tahmini (kapıya kadar); yeniden çözüm sayısı'],
];
const INIS_NOTLARI = [
  'Faz düzlemi: yatay eksen dikey hız, düşey eksen √irtifa. Tam gazla durdurabilme sınırı (v² = 2(a−g)h) bu eksenlerde doğrudur; sınırın solundaki kırmızı bölgede dikey hız artık sıfırlanamaz. Yeşil kesikli kutu: son 10 m\'de o anki yatay hızda izin verilen dikey hız (en çok 3,05 m/s).',
  'Dengeli güdüm son dakikalarda aracı dike yakın tutar: motor yatay hızı keserken aracı yukarı da ittiği için alçalış iki kez neredeyse durup yeniden hızlanır. Bu, planın parçasıdır. Serbest güdüm daha yatık uçar, düzgün alçalır ve 30–45 kg daha az yakıt harcar.',
];

// ---------------------------------------------------------------- motor ve yakıt
function itkiAgirlik(t) {
  if (!t.near.grav || t.twrMax == null) return '— (cisimden uzak)';
  return `azami ${fmt(t.twrMax, 2)}${t.F > 0 ? ` · anlık ${fmt(t.twr, 2)}` : ''}`;
}
function kalanYanma(t) {
  if (t.tBurn != null) return `${dur(t.tBurn)} (şimdiki gazla)`;
  return varsa(t.tBurnFull, (x) => `${dur(x)} (tam gazla)`);
}
const MOTOR = [
  ['Kademe', (t) => (t.stage ? t.stage.name : '—')],
  ['Motor', (t) => (t.F > 0 ? [`açık · gaz %${fmt(100 * t.thr, 0)}`, 'on'] : 'kapalı')],
  ['İtki', (t) => `${fmt(t.F, 1)} kN`, 'F = gaz × azami itki'],
  ['Özgül itki', (t) => (t.stage ? `${fmt(t.stage.isp, 0)} s · egzoz hızı ${fmt(t.stage.c * 1000, 0)} m/s` : '—'), 'Isp; egzoz hızı c = Isp·g₀ (g₀ = 9,80665 m/s²)'],
  ['Kütle akışı', (t) => `${fmt(t.mdot, 2)} kg/s`, 'ṁ = F / (Isp·g₀) = F / c'],
  ['Kütle', (t) => `${fmt(t.m, 0)} kg`, 'aracın toplam kütlesi (sonraki kademeler dahil)'],
  ['Yakıt (kademe)', (t) => varsa(t.propFrac, (x) => `${fmt(t.prop, 0)} kg · %${fmt(100 * x, 1)}`)],
  ['İvme (özgül kuvvet)', (t) => `${fmt(t.aT * 1000, 2)} m/s² · ${fmt(t.gLoad, 2)} g`, 'a = F/m: yerçekimi dışı ivme (mürettebatın hissedeceği). Serbest düşüşte 0.'],
  ['İtki/ağırlık', itkiAgirlik, 'azami itki ÷ (kütle × μ/r²); baskın cismin o yarıçaptaki çekimine göre. Yalnız cisme yakınken anlamlı.'],
  ['Kalan yanma süresi', kalanYanma, 'yakıt ÷ kütle akışı'],
  ['Kalan Δv (kademe)', (t) => `${fmt(t.dvStage * 1000, 1)} m/s`, 'Tsiolkovsky: Δv = Isp·g₀·ln(m₀/m₁); m₁ = m₀ − yakıt'],
  ['Kalan Δv (toplam)', (t) => `${fmt(t.dvTotal * 1000, 1)} m/s`, 'kademeler sırayla yanar, biten kademenin kuru kütlesi atılır'],
  ['Kullanılan Δv', (t) => `${fmt(t.dvUsed * 1000, 1)} m/s`, 'motorun toplayıp saydığı Σ Isp·g₀·ln(m/(m−dm))'],
  ['İtki yönü', (t) => (t.thrustDir ? `hıza ${ang(t.thrustDir.vsVel, 1)} · ufka ${ang(t.thrustDir.pitch, 1)}` : '—'),
    'hıza göre 0° = ileri (prograde), 180° = geri (retrograde); ufuk açısı yerel yataya göre'],
];

// ---------------------------------------------------------------- yönelim (a: tel.att)
const KIP = { free: ['denetimsiz: serbest dönme', 'bad'], dyn: 'dinamik (RCS / TVC çalışıyor)' };
const uclu = (v, bicim) => v.map(bicim).join(' · ');
function gimbal(a) {
  if (!a.tvcOn) return 'motor kapalı';
  return [`${fmt(a.g[0] * D, 2)}° · ${fmt(a.g[1] * D, 2)}° (sınır ${fmt(Math.atan(a.gMax) * D, 0)}°)${a.sat ? ' · doymuş' : ''}`, a.sat ? 'warn' : null];
}
const YONELIM = [
  ['Kip', yon((a) => KIP[a.mode] || 'tutma (komuta oturmuş)'),
    'tutma: itkisiz süzülürken komut ölü bant (0,5°) içinde ve yavaşsa dönme dinamiği benzetilmez, yönelim komuta oturur. Dinamik: dönme, yakış ya da manevra sırasında Euler denklemleriyle her 0,05–0,1 s ilerler. Denetimsiz: RCS yakıtı bitti.'],
  ['İtki ekseni hatası', yon((a) => [ang(a.err, 2), a.err > 5 / D ? 'warn' : null]),
    'gövde itki ekseni (+z) ile otopilotun istediği itki yönü arasındaki açı; itki gerçek eksen (ve gimbal) boyunca uygulanır'],
  ['Açısal hız (p · q · r)', yon((a) => uclu(a.w, (x) => fmt(x * D, 2)) + ' °/s'),
    'gövde eksenlerinde ω (x, y: yunuslama/sapma, z: itki ekseni etrafında yuvarlanma); Euler: I·ω̇ = τ − ω×Iω'],
  ['Toplam açısal hız', yon((a) => `${fmt(a.wMag * D, 2)} °/s (sınır ${fmt(a.wLimit * D, 0)} °/s)`),
    'otopilot, iniş ve elle uçuşta bu hıza dek döner; seyirde (hizalama) daha yavaş döner (RCS yakıtı ∝ I·ω)'],
  ['Gimbal (TVC)', yon(gimbal),
    'ana motorun gövdeye göre sapması (x, y teğet açıları): yunuslama/sapma torku ve kırpma (kütle merkezi ofseti, itki sapması) için; açı/hız sınırlı, birinci derece gecikmeli'],
  ['Tork (x · y · z)', yon((a) => uclu(a.tq, (x) => fmt(x, 0)) + ' N·m'), 'kütle merkezi etrafında toplam tork: RCS + gimbal (r×F) + gravite gradyanı'],
  ['RCS (görev oranı x · y · z)', yon((a) => uclu(a.duty, (x) => sg(x, (m) => yuzde(m * 100)))),
    'tork çiftlerinin açık kalma oranı (darbe sıklığı modülasyonu, en küçük darbe 14–20 ms)'],
  ['RCS yakıtı', yon((a) => [`${fmt(a.rcsLeft, 1)} / ${fmt(a.rcsCap, 0)} kg`, a.rcsFrac != null && a.rcsFrac < 0.2 ? 'warn' : null]),
    'etkin kademenin RCS yakıtı (kuru kütlenin parçası; kullanıldıkça araç hafifler). Tüketim ṁ = |τ|/(kol·Isp·g₀)'],
  ['Eylemsizlik (Ix · Iy · Iz)', yon((a) => uclu(a.I, (x) => fmt(x, 0)) + ' kg·m²'),
    'yığının kütle merkezinde: kademeler ve yakıt sütunu bileşen olarak (paralel eksen teoremi); yakıt azaldıkça değişir'],
  ['Açısal ivme yetkisi', yon((a) => `RCS ${fmt(a.alphaRcs[0] * D, 1)} °/s²${a.tvcOn ? ` · gimbal ${fmt(a.alphaTvc * D, 1)} °/s²` : ''}`),
    'azami tork / eylemsizlik (yunuslama). Gimbal yetkisi itkiyle orantılıdır: T·ℓ·tan δmaks'],
  ['Kütle merkezi–gimbal kolu', yon((a) => `${fmt(a.ell, 2)} m`), 'ℓ: gimbal torkunun kolu (gimbal torku = T·ℓ·sin δ)'],
];

// ---------------------------------------------------------------- konum ve hız
const KONUM = [
  ['Baskın cisim', (t) => t.body, 'Ay\'ın gösterim bölgesindeyse Ay, değilse Dünya; tüm büyüklükler o cisme göre, dönmeyen (ICRF eksenli) çerçevede'],
  [(t) => (t.isMoon ? 'İrtifa (ort. yarıçap)' : 'İrtifa (WGS-84)'), (t) => km(t.alt), 'Dünya: elipsoide dik jeodezik yükseklik. Ay: merkez uzaklığı − ortalama yarıçap (1737,4 km).'],
  ['İrtifa (iniş yeri)', (t) => (t.isMoon && t.altSite != null && t.alt < 300 ? km(t.altSite) : null),
    (c) => `merkez uzaklığı − iniş yeri yarıçapı (${fmt(c.rSite, 2)} km): görev motorunun temas ölçütü`],
  ['Merkeze uzaklık', (t) => km(t.r)],
  ['Enlem / boylam', (t) => latlon(t.lat, t.lon), 'Dünya: jeodezik enlem, ITRS boylamı. Ay: selenografik (ME eksenleri, doğu +).'],
  ['Hız (eylemsiz)', (t) => spd(t.v), 'merkez cisme göre, dönmeyen (ICRF eksenli) çerçevede'],
  ['Hız (yüzeye göre)', (t) => (t.near.surf ? spd(t.vRel) : '— (cisimden uzak)'), 'v − ω×r: cisimle birlikte dönen yüzeye göre. Uzakta ω×r sanal bir hızdır, gösterilmez.'],
  ['Dikey (radyal) hız', (t) => sg(t.vr, spd), 'v·r̂: yükselme +, alçalma −; dönen çerçevede de aynıdır'],
  ['Yatay hız', (t) => (t.near.surf ? `${spd(t.vRelH)} (yüzeye göre) · ${spd(t.vt)} (eylemsiz)` : spd(t.vt)), 'radyal olmayan bileşen'],
  ['Uçuş yolu açısı γ', (t) => (t.near.surf ? `${ang(t.gammaRel, 1)} (yüzeye göre) · ${ang(t.gamma, 1)} (eylemsiz)` : ang(t.gamma, 1)),
    'γ = atan(v_radyal / v_yatay): hız vektörünün yerel ufuktan açısı'],
  ['Yön (azimut)', (t) => (t.near.surf && t.azRel != null ? `${ang(t.azRel, 1)} (kuzeyden saat yönünde)` : '—'), 'yüzeye göre yatay hızın kuzeyden doğuya doğru açısı'],
];

// ---------------------------------------------------------------- yörünge (o: tel.orbit)
function yorungeTuru(o) {
  if (!o.bound) return 'hiperbol';
  return o.e < 0.01 ? 'elips (≈ dairesel)' : 'elips';
}
const apsisSureleri = (o) => (o.tPeri != null ? `${dur(o.tPeri)} · ${varsa(o.tApo, dur)}` : '— (dairesel)');
function konikGecerliligi(o, t) {
  const r = fmtUs(t.pertRatio);
  if (t.pertRatio < 1e-3) return [`iyi (bozucu/merkezi ${r})`, 'good'];
  if (t.pertRatio < 1e-2) return [`yaklaşık (${r})`, 'warn'];
  return [`kaba: periapsis/apoapsis güvenilmez (${r})`, 'bad'];
}
const YORUNGE = [
  ['Tür', yor(yorungeTuru)],
  ['Yarı büyük eksen · e', yor((o) => `${Number.isFinite(o.a) ? fmt(o.a, 0) : '∞'} km · ${fmt(o.e, o.e < 0.1 ? 5 : 4)}`)],
  ['Eğim', yor((o) => ang(o.inc)), 'cos i = ĥ·ẑ; Dünya gerçek kutba, Ay ortalama dönme eksenine göre'],
  ['Ω · ω', yor((o) => `${varsa(o.raan, (x) => ang(x, 1))} · ${varsa(o.argp, (x) => ang(x, 1))}`),
    'Ω: çıkış düğümü, tarihin gerçek ekinoksundan (yalnız Dünya); ω: düğümden periapsise açı'],
  ['Gerçek anomali ν', yor((o) => ang(o.nu, 1)), 'periapsisten itibaren açı; dairesel yörüngede enlem argümanı'],
  ['Periapsis · apoapsis irtifa', yor((o) => `${km(o.altPeri)} · ${o.altApo != null ? km(o.altApo) : '∞'}`), 'rp = a(1−e), ra = a(1+e); irtifa = yarıçap − cisim yarıçapı'],
  ['Periyot', yor((o) => dur(o.period)), 'T = 2π√(a³/μ)'],
  ['Periapsise · apoapsise kalan', yor(apsisSureleri), 'Kepler denklemi: M = E − e·sinE (hiperbolde M = e·sinhF − F)'],
  ['Özgül enerji', yor((o) => `${fmt(o.energy, 4)} km²/s²${o.vInf != null ? ` · v∞ ${fmt(o.vInf, 3)} km/s` : ''}`),
    'ε = v²/2 − μ/r; ε > 0 ise kaçış yörüngesi, v∞ = √(2ε)'],
  ['Dairesel · kaçış hızı', yor((o, t) => `${fmt(o.vCirc, 3)} · ${fmt(o.vEsc, 3)} km/s (v/v_k ${fmt(t.v / o.vEsc, 3)})`),
    'bu yarıçapta v_c = √(μ/r), v_kaçış = √(2μ/r); v_k: kaçış hızı'],
  ['Koniğin geçerliliği', yor(konikGecerliligi),
    'Üçüncü cisimlerin (Ay/Dünya, Güneş) bozucu ivmesi ÷ merkezi çekim. Küçükse konik gelecek hareketi iyi tarif eder; büyükse periapsis/apoapsis yaklaşıktır.'],
];
const YORUNGE_NOTLARI = ['Yörünge düzlemi, açısal momentum yönünden bakışla; periapsis sağda. Mavi elips, turuncu hiperbol, mor Ay merkezli.'];

// ---------------------------------------------------------------- ortam ve haberleşme (c.link: groundnet.js linkState)
const linkName = (q) => (q.net === 'DSN' ? `${q.name} (${q.id})` : q.name);
function istasyonDurumu(q) {
  if (q.moon && q.above) return ' · Ay engelliyor';
  if (q.above) return '';
  return q.el > 0 ? ' · alma maskesinin (6°) altında' : ' · ufuk altı';
}
// DSN kompleksi satırı: yükseklik · azimut · menzil; durum (bağlantı, ufuk altı, Ay engeli)
const istasyonSatiri = (q) => [`${ang(q.el, 1)} · ${ang(q.az, 0)} · ${km(q.range)}${istasyonDurumu(q)}`, q.ok ? 'good' : null];
function etkinIstasyon(t, c) {
  if (!c.link) return null;
  const A = c.link.active;
  if (!A) return [`LOS — ${c.link.cause === 'moon' ? 'Ay engelliyor' : 'ufkun üstünde istasyon yok'}`, 'warn'];
  return [`${linkName(A)}${A.el != null ? ` · yükseklik ${ang(A.el, 1)}` : ''}${A.up ? '' : ' · yalnız alma'}`, 'good'];
}
function isikSuresi(t, c) {
  if (!c.link || !c.link.active) return `${fmt(t.lightTime, 3)} s tek yön (Dünya merkezinden)`;
  return `${fmt(c.link.oneWay, 3)} s tek yön · ${fmt(c.link.rtlt, 3)} s gidiş-dönüş`;
}
const ORTAM = [
  ['Dünya\'ya uzaklık', (t) => `${km(t.dEarth)} (yüzeyden ${km(t.dEarth - R_E)})`, 'Dünya merkezine; parantez içinde yüzeyden'],
  ['Görevli ağ', (t, c) => (c.link ? NET_NAME[c.link.net] : null),
    'Dünya\'dan 35.406 km\'ye (22.000 mil) dek Yakın Uzay Ağı (TDRS röle uyduları), ötesinde Derin Uzay Ağı (DSN). Artemis I bu uzaklıkta DSN\'e devredildi (NASA).'],
  ['Etkin istasyon', etkinIstasyon,
    'DSN: bağlantısı olan komplekslerden aracı en yüksekte göreni; alma maskesi 6° (anten mekanik sınırı), gönderme 10,2–10,4° (DSN 810-005 301). TDRS: en yakın, hattı Dünya\'ya (+100 km) ve Ay\'a değmeyen röle.'],
  ['Işık süresi (istasyondan)', isikSuresi,
    'menzil/c (c = 299.792,458 km/s); TDRS\'te araç → röle → yer terminali (White Sands / Guam). Gidiş-dönüş ≈ 2 × tek yön (ışık yolculuğundaki hareket ihmal: ~10⁻⁵).'],
  ...DSN.map((S, i) => [`DSN ${S.name}`, (t, c) => (c.link ? istasyonSatiri(c.link.stations[i]) : null),
    'DSN kompleksi (70 m anten, WGS-84: DSN 810-005 301 Tablo 5): yükseklik · azimut (kuzeyden) · menzil; Ay engeli istasyon–araç doğrusuyla']),
  ['Dünya ile görüş hattı', (t) => (t.earthVisible ? ['açık', 'good'] : ['Ay engelliyor', 'warn']), 'araç–Dünya merkezi doğrusunu Ay küresi kesiyor mu'],
  ['Dünya\'nın ufuk yüksekliği', (t) => varsa(t.earthElev, (x) => ang(x, 1)), 'Ay çevresinde yerel ufka göre; negatifse ufkun altında'],
  ['Ay\'a uzaklık · hız', (t) => `${km(t.dMoon)} · ${sg(t.rangeRateMoon, spd)}`, 'eksi: Ay\'a yaklaşıyor; d(|r−r_ay|)/dt'],
  ['Güneş\'e uzaklık', (t) => `${fmt(t.dSun / AU, 4)} ${UNIT.au}`],
  ['Güneş ışığı', (t) => (t.eclipseBy ? [`%${fmt(100 * t.sunFrac, 0)} (${t.eclipseBy} gölgesi)`, 'warn'] : ['%100 (tam ışık)', 'good']),
    'Güneş diskinin Dünya ve Ay diskleriyle örtülmeyen oranı (iki disk kesişimi)'],
];

// canvas: bölümün grafiği (controldraw.js; tuval this[canvas + 'Cv']); ustte: grafik ve notlar tablonun üstünde
export const SECTIONS = [
  { id: 'inis', title: 'İniş', open: true, rows: INIS, canvas: 'phase', notlar: INIS_NOTLARI, ustte: true },
  { id: 'motor', title: 'Motor ve yakıt', open: true, rows: MOTOR },
  { id: 'yonelim', title: 'Yönelim ve kontrol (6-DOF)', open: false, rows: YONELIM },
  { id: 'konum', title: 'Konum ve hız', open: true, rows: KONUM },
  { id: 'yorunge', title: 'Yörünge (oskülatör)', open: true, rows: YORUNGE, canvas: 'orbit', notlar: YORUNGE_NOTLARI },
  { id: 'ortam', title: 'Ortam ve haberleşme', open: true, rows: ORTAM },
];

export const NOTES = [
  'Baskın cisim: araç Ay\'ın gösterim bölgesindeyse (varsayılan 66.100 km) Ay, değilse Dünya; tüm büyüklükler o cisme göre.',
  'Dünya\'da irtifa WGS-84 elipsoidine göre jeodeziktir; Ay\'da ortalama yarıçapa (1737,4 km) ve seçili iniş yerinin yerel yüzeyine göre ayrı verilir.',
  'Yüzeye göre hız, cismin gerçek dönme vektörüyle v − ω×r olarak bulunur (Dünya: IERS dönme hızı × gerçek kutup; Ay: yönelim matrisinin türevi).',
  'Yörünge öğeleri oskülatör koniktir: yalnız merkez cismin çekimi; J2, üçüncü cisimler ve itki dışarıda. "Koniğin geçerliliği" bunun ne kadar yaklaşık olduğunu gösterir.',
  'Δv Tsiolkovsky denklemiyledir ve motorun saydığı Δv ile aynı büyüklüktür. Δv payı = kademenin kalan Δv\'si − o kademenin yapacağı planlı manevraların kalanı; bozulmasız uçuşta sabit kalır, plan dışı harcama onu azaltır.',
  'Çarpma süresi ve durma yüksekliği motor kesilirse / tam gazla düşeydeki en iyi durum içindir; ikincisi yatay hızı hesaba katmaz.',
  'Model: ötelemede nokta kütle (N-cisim), atmosfer yok (Dünya\'da yalnız yörünge). Yönelim 6-DOF rijit cisimdir: Euler denklemleri, değişken kütle özellikleri, RCS (PWM/darbe sıklığı) ve TVC gimbal; itki gerçek eksen boyunca uygulanır. Sensör, çalkantı ve esneklik modellenmez.',
];
