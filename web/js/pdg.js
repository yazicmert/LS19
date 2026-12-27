// LS19 motorlu iniş güdümü: yakıt-optimal iniş, kayıpsız dışbükeyleştirme (lossless convexification) ve ikinci derece koni programı (SOCP).
// Kaynaklar: Açıkmeşe & Ploen, JGCD 30(5), 2007 (z = ln m, u = T/m, σ = Γ/m; itki alt sınırının gevşetilmesi) · Açıkmeşe, Carson & Blackmore, IEEE TCST 21(6), 2013
// (işaretleme açısı, ‖u‖ ≤ σ gevşetmesinin kayıpsızlığı) · Blackmore, Açıkmeşe & Scharf, JGCD 33(4), 2010 (en küçük iniş hatası) · Malyuta vd., IEEE CSM 42(5), 2022 (eğitim: ZOH,
// log-kütle değişkeni, ikinci derece Taylor sınırları, son zaman araması). Formüller bu yayınlardan yazıldı; başka bir uygulamanın kodu kopyalanmadı.
//
// Problem (SI: m, s, kg, N; çerçeve dönüyorsa Ω ile): x = [r, v, z], z = ln m
//   ṙ = v,  v̇ = g + u − Ω×(Ω×r) − 2Ω×v,  ż = −α σ,  ‖u‖ ≤ σ,  ρ1 e^{−z} ≤ σ ≤ ρ2 e^{−z}  (ρ = itki sınırı, α = 1/(Isp g0))
//   n̂·u ≥ cosθ σ (işaretleme), ‖(r−rf)⊥‖ ≤ tanγ n̂·(r−rf) (süzülme konisi), n_k·r_k ≥ h_k (yüzey), ‖v‖ ≤ vmax, z_N ≥ ln m_kuru
//   min Σσ Δt  (yakıt)  ya da  min ‖(r_N − rf)⊥‖  (en küçük iniş hatası)
// Ayrıklaştırma: u, σ ve g aralıklarda sabit (ZOH), tam (matris üstelli) tümleme; böylece sonuç sürekli zamanlı modelle uyuşur.
// Sabit tf için dışbükeydir; tf için tek boyutlu arama yapılır (yakıt tf'nin tek tepeli işlevidir).
// Parçalar: pdgzoh.js (ayrık dinamik), pdgvars.js (değişken düzeni), pdgconstraint.js (kısıtlar, amaç), pdgfixed.js (sabit tf çözümü),
// pdgref.js (referans yol, maliyet, altın oran), pdgreplan.js (kapalı döngü); burada son zaman araması ve planın uçuşta okunması.
import { solveFixed } from './pdgfixed.js';
import { altinOran, converge, costOf, makeForTf, posAt, slerpRef, yolaBagli, zRefOf } from './pdgref.js';
import { norm, sub } from './vec3.js';

export { expm } from './pdgzoh.js';
export { solveFixed };
export { replanPDG } from './pdgreplan.js';

// Son zaman aramasının durumu: her çözümle iyileşen referans yol (ref), yapılan çözüm sayısı, denenen süreler ve en iyi çözüm
class SonZaman {
  constructor(P, opts) {
    this.P = P; this.opts = opts;
    this.hedef = P.target ? P.target(opts.tfGuess || 100) : P;              // başvuru hedefi: { rf, vf }
    this.Nson = opts.Nfinal || opts.N || 40;
    this.Nara = opts.Nsearch || Math.min(this.Nson, 40);
    this.forTf = makeForTf(P); this.merkezi = yolaBagli(P);
    this.ref = slerpRef(P.r0, this.hedef.rf);
    this.calls = 0; this.search = []; this.best = null;
  }
  coz(tf, N, r, zRef) {
    this.calls++;
    return solveFixed({ ...this.forTf(tf, r, N), ...(zRef ? { zRef } : {}) }, tf, N);
  }
  izle(sol) { if (sol.ok && this.merkezi) this.ref = (tau) => posAt(sol, tau); }

  // aşama 1 maliyeti: standart sınırlar, tek çekim geçişi (referans her çözümle iyileşir)
  kaba(tf) {
    const q = this.coz(tf, this.Nara, this.ref);
    this.izle(q);
    const J = q.ok ? costOf(q) : Infinity;
    this.search.push([tf, J, 1]);
    return J;
  }
  // aşama 2 maliyeti: Taylor noktası ilk çözümün kendi kütle yolu; en iyi çözüm tutulur
  ince(tf) {
    const ilk = this.coz(tf, this.Nara, this.ref);
    if (!ilk.ok) { this.search.push([tf, Infinity, 2]); return Infinity; }
    this.izle(ilk);
    const q = this.coz(tf, this.Nara, this.ref, ilk.zeta.slice(0, this.Nara)), secilen = q.ok && costOf(q) <= costOf(ilk) + 1e-9 ? q : ilk, J = costOf(secilen);
    this.search.push([tf, J, 2]);
    if (!this.best || J < costOf(this.best)) { this.best = secilen; this.izle(secilen); }
    return J;
  }

  // fiziksel süre sınırları: en büyük itkıyla göreli hızı sıfırlama … en küçük itkıyla bütün yakıtı bitirme
  sinirlar() {
    const { P, opts } = this, vRel = norm(sub(P.v0, this.hedef.vf));
    return [opts.tfMin ?? Math.max(2, 0.9 * P.mDry * vRel / P.rho2), opts.tfMax ?? (P.m0 - P.mDry) / (P.alpha * Math.max(P.rho1, 1e-9))];
  }
  // aşama 1: oranlı adımlarla tarama, en iyi noktanın çevresinde altın oran. Döner: tf ya da null (uygun süre yok)
  kabaArama(lo, hi) {
    const { tfGuess } = this.opts, tfSpan = this.opts.tfSpan ?? 0.25, M = this.opts.scan ?? 14;
    const a = tfGuess ? Math.max(lo, tfGuess * (1 - tfSpan)) : lo, b = tfGuess ? Math.min(hi, tfGuess * (1 + 0.6 * tfSpan)) : hi;
    const T = Array.from({ length: M }, (_, i) => a * (b / a) ** (i / (M - 1))), J = T.map((tf) => this.kaba(tf));
    const enAz = J.reduce((m, x) => (x < m ? x : m), Infinity), i = J.indexOf(enAz);
    if (enAz === Infinity) return null;
    return altinOran((tf) => this.kaba(tf), T[Math.max(0, i - 1)], T[Math.min(M - 1, i + 1)], Math.max(0.3, 0.004 * T[i]), 12);
  }
  // Aşama 2: ardışık yaklaşımla yerel arama. Aşama 1'in tek geçişli çekimi en iyi süreyi %5–10 şaşırtabilir (uzak referanstan gelen ilk nokta yanlış düşük çıkar). En iyi, pencerenin
  // ucuna dayanırsa gerçek en iyi dışarıdadır: pencere o yöne kaydırılıp arama sürdürülür (yoksa uç değer en iyi sanılır: 16° menzilli denemede 2,2 kg fazla yakıt). Yakıt son zamanda
  // çok düzdür: kazanç %0,1'den azsa ilk pencerenin süresi kalır (0,3 kg için 4 s kısa plan, serbest güdümde seyrüsefer hatasını düzeltecek payı bitiriyordu)
  inceArama(tf, lo, hi) {
    let x1 = tf * 0.96, x2 = tf * 1.04, ilk = null;
    for (let k = 0; k < 4; k++) {
      const tol = Math.max(0.25, 0.003 * tf);
      tf = altinOran((t) => this.ince(t), x1, x2, tol, 8); this.ince(tf);
      if (!this.best) return;
      ilk ||= this.best;
      const tb = this.best.tf;
      if (tb - x1 < 2 * tol && x1 > lo) { x2 = Math.min(hi, tb + 2 * tol); x1 = Math.max(lo, tb * 0.92); }
      else if (x2 - tb < 2 * tol && x2 < hi) { x1 = Math.max(lo, tb - 2 * tol); x2 = Math.min(hi, tb * 1.08); }
      else break;
    }
    if (costOf(this.best) > costOf(ilk) - 1e-3 * ilk.fuel) this.best = ilk;
  }
  // son çözüm: istenen düğüm sayısında, çekim sabit noktasına kadar
  sonCozum() {
    const b = this.best, q = this.coz(b.tf, this.Nson, (tau) => posAt(b, tau), zRefOf(b, this.Nson));
    return converge(this.P, q.ok ? q : b, this.opts.convPasses ?? 2, () => this.calls++);
  }
}

// P: solveFixed girdisi + { gfun?: (r) => g (merkezi çekim; yoksa P.g sabit), target?: (tf) => { rf, vf, up, vsite }, surfaceR?, floorMargin? }
// opts: { N (son çözüm düğüm sayısı), Nsearch (arama düğümü, vars. ≤ 40), tfMin, tfMax, tfGuess, tfSpan, scan, passes, refine, convPasses }
// Arama iki aşamalıdır: (1) standart sınırlarla (en büyük itkı referanslı Taylor) kaba tarama + altın oran, (2) ardışık yaklaşımla (Taylor noktası = çözümün kendi kütle yolu)
// tf çevresinde yerel altın oran: standart sınırlar üst itki sınırını tf'ye bağlı olarak gereğinden sıkar, bu yüzden iki aşamanın en iyi tf'si birkaç yüzde ayrışabilir.
// Son çözüm daha sık ağda, çekim sabit noktasına kadar yinelenir.  Döner: { ok, sol, tf, fuel, search, calls, ms } ya da { ok:false, why }
export function solvePDG(P, opts = {}) {
  const t0 = Date.now(), A = new SonZaman(P, opts), [lo, hi] = A.sinirlar();
  const sayac = () => ({ search: A.search, calls: A.calls, ms: Date.now() - t0 });
  const tf = A.kabaArama(lo, hi);
  if (tf === null) return { ok: false, why: 'uygun son zaman bulunamadı', ...sayac() };
  if ((opts.refine ?? 1) > 0) A.inceArama(tf, lo, hi);
  else {
    const q = A.coz(tf, A.Nara, A.ref);
    if (q.ok) A.best = q;
  }
  if (!A.best) return { ok: false, why: 'son çözüm başarısız', ...sayac() };
  const sol = A.sonCozum();
  return { ok: true, sol, tf: sol.tf, fuel: sol.fuel, ...sayac() };
}

// düğüm aralığındaki sabit (ZOH) kumanda: t, planın başlangıcından geçen süre (s)
export function controlAt(sol, t) {
  const k = Math.min(sol.N - 1, Math.max(0, Math.floor(t / sol.dt + 1e-9)));
  return { k, u: sol.u[k], sigma: sol.sigma[k], thrust: sol.thrust[k] };
}
// Uçuşta kullanılan kumanda: düğüm değerleri aralık ORTASINDA geçerli sayılıp aralarında doğrusal ara değer alınır (ZOH basamakları yerine sürekli itki vektörü).
// Aralık başına ortalama ivme korunur (ikinci farkın sekizde biri kadar sapma, komşu aralıklarda ters işaretli); ZOH'a göre yalnız itki yönü ve gazın basamakları yumuşar.
// from: bu indeksten önceki düğümler komşu olarak kullanılmaz (from = 1: ilk düğüm atlanır; kapalı döngüde yeni planın ilk düğümü önceki komuttan kesintisiz bağlanan ayrı bir eğriyle değiştirilir,
// ikinci aralığın ilk yarısı onu karıştırmadan düğüm 1'in değerinde kalır).
export function controlAtSmooth(sol, t, from = 0) {
  const N = sol.N, x = t / sol.dt, k = Math.min(N - 1, Math.max(0, Math.floor(x + 1e-9))), s = Math.min(1, Math.max(0, x - k));
  const j = s < 0.5 ? Math.max(from, k - 1) : Math.min(N - 1, k + 1), w = s < 0.5 ? (j >= k ? 0 : 0.5 - s) : (j === k ? 0 : s - 0.5);        // u_k'dan komşu aralık ortasına doğru
  const a = sol.u[k], b = sol.u[j], u = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
  return { k, u, sigma: sol.sigma[k], thrust: sol.thrust[k] };
}
