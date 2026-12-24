// Ay görevinin fırlatma aracı (roket) seçimi: saf veri + park yörüngesindeki kullanılabilir yakıtın türetilmesi (DOM yok; Node'da sınanır: test/test_rockets.js).
//
// Simülasyon Dünya park yörüngesinde başlar: roketten kalan, TLI'ı (Ay'a aktarma yakışını) yapan ÜST KADEMEDİR. Her roket için:
//   stage: üst kademenin kuru kütlesi (kg), tank yakıtı (kg), vakum itkisi (kN), vakum Isp (s), motor sayısı; ölçüler (m) 3B çizim için
//   ref:   yayımlanmış başarım: TLI (C3 ≈ −2 km²/s²) ya da GTO yükü (kg). Park yörüngesindeki toplam kütle bundan roket denklemiyle türetilir:
//            M_park = (m_kuru + P_ref) · exp(Δv_ref / (Isp g0))          (Δv_ref: 200 km dairesel park yörüngesinden TLI ya da GTO'ya, dürtüsel)
//          Park yörüngesine konan kütle roketin alt kademelerince belirlenir; yük hafifse fark üst kademede yakıt olarak kalır (1:1 takas):
//            yakıt_park = min(tank, M_park − m_kuru − yük)
//          Denetim: Apollo 17 yüküyle S-IVB park yörüngesinde ~71 t yakıtla kalır ve TLI'da tükenir (gerçek: ~70 t, yakış 5,9 dk; burada ~4,8 dk).
//          SLS'te türetilmiş TLI kapasitesi 25,2 t'dur (yayımlanan 27 t: ICPS gerçekte 200 km dairesel değil, daha yüksek eliptik yörüngeden başlar).
// ascent.veh.stages: yanma evreleri (itici evresi de bir evredir); son: evre bitince yayın anonsu (yoksa "{sıra}. kademe motor kesme"; launchcam.js ascentCallouts)
// ascent.veh.m0: roketin kalkış kütlesi (t; yalnız kalkış canlandırmasının göstergesi için, kütle oranlarıyla ascentsim.js massState yaklaştırır; Genel kademede yok).
// Rampalar Florida'dadır (KSC / Cape Canaveral, birbirine ~10 km): görev tasarımı LC-39B koordinatlarını kullanır, 28,6°+ eğimli park yörüngesi hepsi için geçerlidir.
// Kaynaklar: NASA SLS bilgi notu (27 t TLI), Wikipedia (ICPS/DCSS, S-IVB, J-2, Centaur, Vulcan, Falcon 9) ve SpaceX Capabilities & Services.
// SpaceX ve ULA kademe kuru kütlelerini yayımlamaz: 'tahmin' işaretli değerler ikincil kaynaklardandır (sonuç yakıta ±%3 kadar yansır).

export const G0 = 9.80665;
import { MU_E } from './geo.js';
export { MU_E };                                          // km³/s² (geo.js)
const R_PARK_REF = 6378.137 + 200;                        // başarım tablolarının park yörüngesi (200 km dairesel)
const vc = Math.sqrt(MU_E / R_PARK_REF);
// TLI: C3 = −2 km²/s² (ULA/NASA tanımı); GTO: 200 × 35 786 km (eğim değişimi yok sayılır: Florida GTO'su ~27°, ikinci yakış eğimi değiştirmez)
export const DV_REF = {
  TLI: Math.sqrt(2 * MU_E / R_PARK_REF - 2) - vc,
  GTO: Math.sqrt(MU_E * (2 / R_PARK_REF - 2 / (R_PARK_REF + 6378.137 + 35786))) - vc,
};

export const ROCKETS = {
  GENEL: {
    name: 'Genel TLI kademesi', arac: 'Genel roket', short: 'Genel', year: '—', pad: 'KSC LC-39B', status: 'Örnek',
    note: 'Varsayılan: yakıtı göreve göre boyutlanan küçük hidrolox kademe (hazır tasarımlar bununla).',
    stage: { name: 'TLI kademesi', dry: 2300, T: 100, isp: 450, engines: 1, prop: 'LH2/LOX' },
    model: 'generic', sized: true,
    ascent: { tIns: 600, lv: 'generic', props: ['kerolox', 'kerolox'], veh: { hSep: 62, beta: 60000, tVert: 10, tPitch: 6, stages: [{ t0: 0, t1: 160, twr: 1.35, mr: 3.2, alt: 0.1 }, { t0: 165, t1: 590, twr: 0.72, mr: 4.0 }] }, events: [{ t: 160, cut: 30.5, name: '1. kademe ayrıldı' }, { t: 200, part: 'fairing', name: 'Burun kaportası atıldı' }], approx: true },
    stageNote: 'Temsilî TLI kademesi (gerçek bir rokete ait değil; yakıtı göreve göre boyutlanır)',
  },
  SATURN_V: {
    name: 'Saturn V', short: 'Saturn V', year: '1967–1973', pad: 'KSC LC-39A', status: 'Tarihî (Apollo)',
    note: 'Apollo görevlerinde TLI\'ı S-IVB yaptı (J-2 motoru yeniden ateşlendi). Kuru kütleye araç aygıt birimi (IU, 2.041 kg) dahil.',
    stage: { name: 'S-IVB + IU', dry: 13500 + 2041, tank: 106400, T: 1033.1, isp: 421, engines: 1, prop: 'LH2/LOX', engine: 'J-2' },
    ref: { kind: 'TLI', P: 46768, src: 'Apollo 17 TLI yükü: CSM 30.320 kg + LM 16.448 kg (NASA PDS)' },
    model: 'sivb',
    // Apollo 11 uçuş günlüğü: S-IC/S-II ayrılması T+2:42, kaçış kulesi T+3:18, S-II/S-IVB T+9:09, yörüngeye giriş T+11:49. S-II/S-IVB kesmesi S-IVB'nin silindirinin
    // dibinde (modelde y 72,97 m): konik ara kademe S-II'de kalır (Saturn V Flight Manual SA-504, S-II/S-IVB interstage)
    // veh (yaklaşık): kalkış 2.940 t, 5 × F-1 (deniz seviyesi 6.770 kN, vakum 7.770 kN) → itki/ağırlık 1,18; S-IC yakıtı 2.077 t (kütle oranı ~3,4);
    // S-II: 5 × J-2 (5.100 kN), ~680 t → 237 t; S-IVB 1. yakış: J-2 1.033 kN. β = m/(Cd·A), A = 80 m², Cd ≈ 0,5
    ascent: { tIns: 709, lv: 'saturnv', props: ['kerolox', 'hydrolox', 'hydrolox'], veh: { m0: 2940, hSep: 66.1, beta: 73500, tVert: 12, tPitch: 8, stages: [{ t0: 0, t1: 161.6, twr: 1.18, mr: 3.4, alt: 0.148 }, { t0: 164, t1: 548.2, twr: 0.77, mr: 2.87 }, { t0: 552, t1: 699, twr: 0.55, mr: 1.19 }] }, events: [{ t: 162, cut: 42.1, name: 'S-IC ayrıldı' }, { t: 198, part: 'las', name: 'Fırlatma iptal sistemi atıldı' }, { t: 549, cut: 72.9, name: 'S-II ayrıldı' }],
      src: { t: 'Apollo 11 Flight Journal — Day 1: Launch and Reaching Earth Orbit', u: 'https://www.nasa.gov/history/afj/ap11fj/01launch.html' } },
    stageNote: 'S-IVB + IU — Saturn V\'nin 3. kademesi (S-IC ve S-II kalkışta ayrıldı; yörüngeye yalnız bu kademe ulaşır)',
  },
  SLS1: {
    name: 'SLS Block 1', short: 'SLS', year: '2022–', pad: 'KSC LC-39B', status: 'Etkin (Artemis)',
    note: 'Artemis I\'de TLI\'ı ICPS (Delta IV 5 m ikinci kademesinden türetilmiş) yaptı, RL10B-2 motoru; Artemis II\'de Orion\'un kendi motoru yaptı.',
    stage: { name: 'ICPS', dry: 3800, tank: 32748 - 3800, T: 110.1, isp: 462, engines: 1, prop: 'LH2/LOX', engine: 'RL10B-2',
      dims: { D: 5.1, L: 13.7, bell: { exitD: 2.15, len: 4.15 } } },
    ref: { kind: 'TLI', P: 27000, src: 'NASA SLS bilgi notu: Block 1 mürettebatlı yapılandırma > 27 t TLI' },
    model: 'icps',
    // Artemis I: SRB ayrılması T+2:12, fırlatma iptal sistemi T+3:15, çekirdek kademe ayrılması T+8:16 (NASA basın kiti)
    // veh (yaklaşık): kalkış 2.610 t, 39.100 kN → 1,53; SRB'ler 128 s; çekirdek 4 × RS-25 (vakum 2.279 kN) 484 s'ye dek
    ascent: { tIns: 496, lv: 'sls', props: ['solid', 'hydrolox'], veh: { m0: 2610, hSep: 47, beta: 68000, tVert: 10, tPitch: 6, stages: [{ t0: 0, t1: 128, twr: 1.53, mr: 2.4, alt: 0.12, son: 'Katı yakıtlı iticilerin yanması bitti' }, { t0: 132, t1: 484, twr: 1.05, mr: 5.3, son: 'Çekirdek kademe motor kesme' }] }, events: [{ t: 132, part: 'booster', name: 'Katı yakıtlı iticiler ayrıldı' }, { t: 195, part: 'las', name: 'Fırlatma iptal sistemi atıldı' },
      { t: 496, cut: 74.6, name: 'Çekirdek kademe ayrıldı' }], src: { t: 'NASA — Artemis I Press Kit (görev zaman çizelgesi)', u: 'https://www.nasa.gov/artemis-i-press-kit/' } },
    stageNote: 'ICPS — SLS\'in üst kademesi (çekirdek kademe ve katı iticiler kalkışta ayrıldı)',
  },
  F9: {
    name: 'Falcon 9 Block 5', short: 'Falcon 9', year: '2018–', pad: 'CCSFS SLC-40', status: 'Etkin (CLPS: IM-1, IM-2, Blue Ghost)',
    note: 'Birinci kademe gemiye iner. TLI yayımlanmadığından park kütlesi GTO yükünden türetilir. Kademe kuru kütlesi tahmindir.',
    stage: { name: 'Falcon 9 ikinci kademe', dry: 4000, dryEst: true, tank: 107500, T: 981, isp: 348, engines: 1, prop: 'RP-1/LOX', engine: 'Merlin 1D Vakum',
      dims: { D: 3.66, L: 13.8, bell: { exitD: 3.3, len: 4.4 } } },
    ref: { kind: 'GTO', P: 5500, src: 'GTO 5,5 t (birinci kademe kurtarılır; SpaceX 8,3 t harcanabilir)' },
    model: 'f9s2',
    // tipik Falcon 9 zaman çizelgesi (SpaceX yayınları): MECO ~T+2:30, ayrılma ~T+2:33, kaporta ~T+3:30, SECO-1 ~T+8:40
    // veh (yaklaşık): kalkış 549 t, 7.607 kN → 1,41; 1. kademe ~150 s (kütle oranı ~3; iniş yakıtı ayrılır); 2. kademe MVac 981 kN
    ascent: { tIns: 520, lv: 'f9', props: ['kerolox', 'kerolox'], veh: { m0: 549, hSep: 68, beta: 104600, tVert: 10, tPitch: 6, stages: [{ t0: 0, t1: 150, twr: 1.41, mr: 3.0, alt: 0.08 }, { t0: 158, t1: 515, twr: 0.8, mr: 5.0 }] }, events: [{ t: 153, cut: 47.9, name: '1. kademe ayrıldı' }, { t: 210, part: 'fairing', name: 'Burun kaportası atıldı' }], approx: true,
      src: { t: 'SpaceX — Falcon 9', u: 'https://www.spacex.com/vehicles/falcon-9/' } },
    stageNote: 'Falcon 9 ikinci kademesi (birinci kademe kalkışta ayrılıp geri indi)',
  },
  FH: {
    name: 'Falcon Heavy', short: 'Falcon Heavy', year: '2018–', pad: 'KSC LC-39A', status: 'Etkin',
    note: 'Yan iticiler kurtarılır. İkinci kademe Falcon 9 ile aynı; park kütlesi GTO yükünden türetilir.',
    stage: { name: 'Falcon ikinci kademe', dry: 4000, dryEst: true, tank: 107500, T: 981, isp: 348, engines: 1, prop: 'RP-1/LOX', engine: 'Merlin 1D Vakum',
      dims: { D: 3.66, L: 13.8, bell: { exitD: 3.3, len: 4.4 } } },
    ref: { kind: 'GTO', P: 8000, src: 'GTO ~8 t (yan iticiler kurtarılır; 26,7 t tümü harcanabilir)' },
    model: 'f9s2',
    // tipik Falcon Heavy zaman çizelgesi: yan iticiler ~T+2:33, merkez çekirdek ~T+3:07, kaporta ~T+3:35, SECO-1 ~T+8:30
    // veh (yaklaşık): kalkış 1.420 t, 22.819 kN → 1,64; yan iticiler ~150 s, merkez çekirdek ~185 s, 2. kademe
    ascent: { tIns: 510, lv: 'fh', props: ['kerolox', 'kerolox', 'kerolox'], veh: { m0: 1420, hSep: 62, beta: 90000, tVert: 10, tPitch: 6, stages: [{ t0: 0, t1: 150, twr: 1.64, mr: 2.6, alt: 0.08, son: 'Yan iticiler motor kesme' }, { t0: 153, t1: 185, twr: 1.0, mr: 1.5, son: 'Merkez çekirdek motor kesme' }, { t0: 192, t1: 505, twr: 0.75, mr: 4.0, son: '2. kademe motor kesme' }] }, events: [{ t: 153, part: 'booster', name: 'Yan iticiler ayrıldı' }, { t: 187, cut: 47.9, name: 'Merkez çekirdek ayrıldı' }, { t: 215, part: 'fairing', name: 'Burun kaportası atıldı' }], approx: true,
      src: { t: 'SpaceX — Falcon Heavy', u: 'https://www.spacex.com/vehicles/falcon-heavy/' } },
    stageNote: 'Falcon Heavy ikinci kademesi (yan iticiler ve merkez çekirdek kalkışta ayrıldı)',
  },
  VULCAN: {
    name: 'Vulcan Centaur VC2S', short: 'Vulcan', year: '2024–', pad: 'CCSFS SLC-41', status: 'Etkin (Peregrine)',
    note: 'Centaur V: iki RL10C motoru, 5,4 m çaplı paslanmaz çelik balon tanklar. Kuru kütle ikincil kaynaktan.',
    stage: { name: 'Centaur V', dry: 7100, dryEst: true, tank: 53600 - 7100, T: 2 * 101.8, isp: 453.8, engines: 2, prop: 'LH2/LOX', engine: '2 × RL10C-1-1',
      dims: { D: 5.4, L: 11.7, bell: { exitD: 1.45, len: 2.2 } } },
    ref: { kind: 'TLI', P: 6200, src: 'VC2 TLI 6,2 t (ULA başarım tablosu, ikincil)' },
    model: 'centaur',
    // Vulcan VC2S zaman çizelgesi (ULA, Cert-1): katı iticiler T+1:50, 1. kademe ayrılması T+5:05, kaporta Centaur V ateşlendikten sonra T+5:23
    // veh (yaklaşık): kalkış ~547 t (VC2S), 2 × BE-4 (2.447 kN) + 2 × GEM 63XL; katı iticiler ~100 s, 1. kademe ~300 s, Centaur V
    ascent: { tIns: 690, lv: 'vulcan', props: ['solid', 'methalox', 'hydrolox'], veh: { m0: 547, hSep: 38, beta: 80000, tVert: 10, tPitch: 6, stages: [{ t0: 0, t1: 100, twr: 1.5, mr: 1.7, alt: 0.1, son: 'Katı yakıtlı iticilerin yanması bitti' }, { t0: 101, t1: 300, twr: 1.1, mr: 2.6, son: '1. kademe motor kesme' }, { t0: 310, t1: 680, twr: 0.45, mr: 1.9, son: '2. kademe motor kesme' }] }, events: [{ t: 110, part: 'booster', name: 'Katı yakıtlı iticiler ayrıldı' }, { t: 305, cut: 38.5, name: '1. kademe ayrıldı' }, { t: 323, part: 'fairing', name: 'Burun kaportası atıldı' }], approx: true,
      src: { t: 'ULA — Vulcan', u: 'https://www.ulalaunch.com/rockets/vulcan-centaur' } },
    stageNote: 'Centaur V — Vulcan\'ın üst kademesi (birinci kademe ve katı iticiler kalkışta ayrıldı)',
  },
};
export const ROCKET_IDS = Object.keys(ROCKETS);
export const DEFAULT_ROCKET = 'GENEL';

// ---------------------------------------------------------------- kullanıcının roketi ("Kendi roketim", kimlik OZEL)
// Üst kademe sayılarla tanımlanır: kuru kütle (kg), tank (kg), vakum itkisi (kN), vakum Isp (s) ve roketin yayımlanmış Ay'a (TLI, C3 ≈ −2) yük kapasitesi (kg).
// Park yörüngesindeki kütle öteki roketlerdeki gibi bu kapasiteden türetilir (parkMass). Kayıt modül düzeyinde tutulur: görev yapılandırması tanımı taşır
// (cfg.ozel; önbellek anahtarına ve bağlantıya girer), tasarım onu setCustomRocket ile kurar (ana iş parçacığında ve tasarım worker'ında ayrı ayrı).
// Kalkış canlandırması ve 3B model genel kademeninkidir; her rampadan fırlatılabilir (pads.js ROCKET_PADS'te yok).
export const CUSTOM_ID = 'OZEL';
export const CUSTOM_LIMITS = { dry: [100, 200000], tank: [100, 2e6], T: [1, 20000], isp: [200, 480], P: [100, 200000] };
let CUSTOM = null;
// tanımı doğrula ve yuvarla (önbellek anahtarı kararlı kalsın); geçersizse null
export function validCustom(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  for (const [k, [a, b]] of Object.entries(CUSTOM_LIMITS)) { const v = +o[k]; if (!Number.isFinite(v) || v < a || v > b) return null; out[k] = k === 'isp' || k === 'T' ? Math.round(v * 10) / 10 : Math.round(v); }
  return out;
}
export function customRocket(spec) {
  const g = ROCKETS.GENEL;
  return { name: 'Kendi roketim', short: 'Özel', year: '—', pad: g.pad, status: 'Kullanıcı tanımı', note: 'Üst kademesini ve Ay\'a yük kapasitesini kullanıcı verdi.',
    stage: { name: 'Üst kademe', dry: spec.dry, tank: spec.tank, T: spec.T, isp: spec.isp, engines: 1, prop: '—', engine: '—' },
    ref: { kind: 'TLI', P: spec.P, src: 'kullanıcı tanımı' }, model: 'generic', ascent: g.ascent, stageNote: 'Kullanıcının tanımladığı üst kademe', custom: true };
}
export function setCustomRocket(spec) { const v = validCustom(spec); CUSTOM = v ? customRocket(v) : null; return CUSTOM; }
export const customSpec = () => (CUSTOM ? { dry: CUSTOM.stage.dry, tank: CUSTOM.stage.tank, T: CUSTOM.stage.T, isp: CUSTOM.stage.isp, P: CUSTOM.ref.P } : null);
export const isRocket = (id) => !!ROCKETS[id] || (id === CUSTOM_ID && !!CUSTOM);
export const rocketOf = (id) => ROCKETS[id] || (id === CUSTOM_ID && CUSTOM) || ROCKETS[DEFAULT_ROCKET];

// park yörüngesindeki toplam kütle (kademe + yakıt + yük), kg — yayımlanmış başarımdan
export function parkMass(id) {
  const r = rocketOf(id), s = r.stage;
  if (!r.ref) return null;
  return (s.dry + r.ref.P) * Math.exp(DV_REF[r.ref.kind] * 1000 / (s.isp * G0));
}
// türetilmiş TLI kapasitesi (kg): park kütlesiyle C3 = −2'ye çıkabilen en büyük yük (tank sınırıyla)
export function tliCapacity(id) {
  const r = rocketOf(id), s = r.stage, M = parkMass(id);
  if (M == null) return null;
  const k = Math.exp(DV_REF.TLI * 1000 / (s.isp * G0));
  // M sabit; yük P için yakıt = min(tank, M − kuru − P). TLI koşulu: (kuru + P + yakıt)/(kuru + P) ≥ k
  let P = M / k - s.dry;                                   // tank sınırı yoksa
  if (M - s.dry - P > s.tank) P = s.tank / (k - 1) - s.dry; // tank doluyken
  return P;
}
// herhangi bir kaçış enerjisi C3 (km²/s²) için türetilmiş yük kapasitesi (kg): tliCapacity'nin genel biçimi (200 km park yörüngesinden tek dürtüsel yakış).
// Gezegenlerarası fırlatma (saptırma deneyinin önleme görevi) için. Yayımlanmış başarım eğrileri değil; üst kademenin roket denkleminden kaba kestirim. null: başarımı yok (GENEL).
export function c3Capacity(id, C3) {
  const r = rocketOf(id), s = r.stage, M = parkMass(id);
  if (M == null || !Number.isFinite(C3)) return null;
  const k = Math.exp((Math.sqrt(2 * MU_E / R_PARK_REF + C3) - vc) * 1000 / (s.isp * G0));
  let P = M / k - s.dry;
  if (M - s.dry - P > s.tank) P = s.tank / (k - 1) - s.dry;
  return Math.max(0, P);
}
// yük (kg) için park yörüngesinde üst kademede kalan yakıt (kg); null: roketin yakıtı göreve göre boyutlanır (GENEL)
// yük (kg) için park yörüngesinde üst kademede kalan yakıt (kg); null: roketin yakıtı göreve göre boyutlanır (GENEL).
// dvPen (km/s): başvuru eğiminden farklı park eğiminin ek Δv'si (pads.js incPenalty); üst kademe karşılar → park kütlesi exp(−dvPen/c) ile azalır
export function parkPropellant(id, payload, dvPen = 0) {
  const r = rocketOf(id);
  if (r.sized || !r.ref) return null;
  const M = parkMass(id) * Math.exp(-dvPen * 1000 / (r.stage.isp * G0));
  return Math.max(0, Math.min(r.stage.tank, M - r.stage.dry - payload));
}
// görev tasarımının kademe kaydı (mission.js STAGES[0] biçimi); prop tasarımda belirlenir
export function stageRecord(id) {
  const r = rocketOf(id), s = r.stage;
  return { name: s.name, dry: s.dry, prop: 0, T: s.T, isp: s.isp, thr_min: 1.0, rocket: isRocket(id) ? id : DEFAULT_ROCKET };
}
