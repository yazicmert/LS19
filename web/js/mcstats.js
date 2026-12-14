// Ay görevi Monte Carlo özetleri (saf; DOM yok, Node'da sınanır: test/test_aymc.js). runs: nominalrun.js › flyDispersed sonuçları.
import { fmt } from './format.js';

// Rastgele hata kaynağı yoksa her güdümün yalnız bir fiziksel sonucu vardır.
export function trialPlan({ count, tliSigma, nav, fault, landing, compare }) {
  const deterministic = !nav && tliSigma === 0;
  const landings = compare ? ['opt', 'free', 'zem'] : [landing];
  const N = deterministic ? 1 : count;
  return { N, landings, deterministic, total: N * landings.length, tliSigma, nav, fault: nav ? fault : 'none' };
}

// Dizi sıralıdır. Aynı dağılımın üç yüzdeliği yeniden sıralama gerektirmez.
function percentile(a, p) {
  if (!a.length) return null;
  const k = (a.length - 1) * p, i = Math.floor(k);
  return i + 1 < a.length ? a[i] + (k - i) * (a[i + 1] - a[i]) : a[i];
}
export function quantile(xs, p) {
  return percentile(xs.filter(Number.isFinite).sort((a, b) => a - b), p);
}
function triplet(a) {
  return a.length ? [percentile(a, 0.05), percentile(a, 0.5), percentile(a, 0.95)] : null;
}
// Panelde dağılım başına en fazla 100 değer var. Yalnız yeni örneği sıraya yerleştir.
function insert(a, v) {
  if (!Number.isFinite(v)) return;
  let lo = 0, hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (a[mid] < v) lo = mid + 1; else hi = mid;
  }
  a.splice(lo, 0, v);
}
// başarı oranının %95 güven aralığı (Wilson): küçük örneklemde "20/20" %100 değil, ≥ %84 demektir
export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 1];
  const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const fields = ['prop', 'miss', 'vh', 'vz', 'mcc', 'dvTotal'];
class FlightStats {
  n = 0;
  ok = 0;
  grades = {};
  fails = [];
  fallbacks = 0;
  samples = Object.fromEntries(fields.map((k) => [k, []]));

  add(run) {
    this.n++;
    if (run.ok) this.ok++;
    else {
      const why = run.reentry ? ['atmosfere girdi'] : run.why?.length ? run.why : ['inemedi'];
      this.fails.push({ seed: run.seed, why });
    }
    if (run.fallback) this.fallbacks++;
    this.grades[run.grade] = (this.grades[run.grade] || 0) + 1;
    for (const k of fields) insert(this.samples[k], run[k]);
  }
  summary(deterministic = false) {
    const { n, ok, samples: a } = this;
    return {
      n, ok, rate: n ? ok / n : 0, ci: deterministic ? null : wilson(ok, n),
      grades: { ...this.grades }, fails: this.fails.slice(), fallbacks: this.fallbacks,
      prop: triplet(a.prop), propMin: a.prop[0] ?? null, mcc: triplet(a.mcc),
      miss: triplet(a.miss), vz: triplet(a.vz), vh: triplet(a.vh), dv: triplet(a.dvTotal),
    };
  }
}
export function summarize(runs) {
  const stats = new FlightStats();
  for (const run of runs) stats.add(run);
  return stats.summary();
}
const pc = (x) => fmt(100 * x, 0);
// özet → düz dil: { kind, title, rows: [[etiket, değer]…] }
export function mcText(s, o = {}) {
  const title = s.ci ? `${s.ok}/${s.n} iniş başarılı (%${pc(s.rate)}; %95 güven aralığı %${pc(s.ci[0])}–${pc(s.ci[1])})`
    : s.ok ? 'Hatasız modelde iniş başarılı' : 'Hatasız modelde iniş başarısız';
  const kind = s.ci ? (s.ci[0] >= 0.9 ? 'good' : s.rate < 0.8 ? 'bad' : 'warn') : s.ok ? 'good' : 'bad';
  const r3 = (q, d, u) => {
    if (!q) return '—';
    const value = `${fmt(q[1], d)} ${u}`;
    return s.ci ? `${value} (%90 aralığı: ${fmt(q[0], d)} – ${fmt(q[2], d)})` : value;
  };
  const rows = [
    ['Kalan yakıt', s.prop && s.ci ? [r3(s.prop, 0, 'kg'), `en az ${fmt(s.propMin, 0)} kg`] : r3(s.prop, 0, 'kg')],
    ['Rota düzeltmeleri (MCC toplamı)', r3(s.mcc, 1, 'm/s')],
    ['İniş yerine uzaklık', r3(s.miss, 1, 'm')],
    ['Temas: dikey hız', s.vz ? r3(s.vz.map((x) => -x).reverse(), 2, 'm/s') : '—'],
    ['Temas: yatay hız', r3(s.vh, 2, 'm/s')],
    ['Toplam Δv', r3(s.dv, 0, 'm/s')],
  ];
  // değer bir dizi olabilir: arayüz parçaları " · " ile ayrı metin düğümleri olarak yazar (çeviri her parçayı ayrı eşler)
  if (o.tliSigma != null) rows.push(['Hata modeli', [`TLI kesme 1σ ${fmt(o.tliSigma, 1)} m/s`, o.nav ? 'seyrüsefer hatası (IMU, radar, TRN)' : 'seyrüsefer kusursuz', ...(o.faultLabel ? [o.faultLabel] : [])]]);
  return { kind, title, rows };
}

// İki uçuşun aynı tohumu kullanması her ölçümün mevcut olduğu anlamına gelmez.
// Örneğin atmosfere geri dönen bir aracın Ay'daki temas hızı ve yakıtı bilinmez.
class Pairs {
  n = 0;
  prop = [];
  miss = [];
  vh = [];
  add(run, ref) {
    this.n++;
    for (const k of ['prop', 'miss', 'vh']) {
      if (Number.isFinite(run[k]) && Number.isFinite(ref[k])) insert(this[k], run[k] - ref[k]);
    }
  }
  summary() {
    return { n: this.n, nProp: this.prop.length, nMiss: this.miss.length, nVh: this.vh.length,
      dProp: triplet(this.prop), dMiss: triplet(this.miss), dVh: triplet(this.vh) };
  }
}

// Bir (güdüm, tohum) tek bir örnektir. Hangi worker'ın önce döndüğü sonucu değiştirmez.
export class TrialSeries {
  constructor(order, ref = 'zem', deterministic = false) {
    this.ref = ref;
    this.deterministic = deterministic;
    this.groups = new Map(order.map((landing) => [landing, { seeds: new Map(), stats: new FlightStats(), pairs: new Pairs() }]));
  }
  add(run) {
    const group = this.groups.get(run.landing);
    if (!group || group.seeds.has(run.seed)) return false;
    group.seeds.set(run.seed, run);
    group.stats.add(run);
    if (run.landing === this.ref) {
      for (const [landing, g] of this.groups) {
        const other = g.seeds.get(run.seed);
        if (landing !== this.ref && other) g.pairs.add(other, run);
      }
    } else {
      const ref = this.groups.get(this.ref)?.seeds.get(run.seed);
      if (ref) group.pairs.add(run, ref);
    }
    return true;
  }
  snapshot() {
    const rows = [], paired = {};
    for (const [landing, g] of this.groups) {
      if (!g.stats.n) continue;
      rows.push({ landing, s: g.stats.summary(this.deterministic) });
      if (landing !== this.ref) paired[landing] = g.pairs.summary();
    }
    return { rows, paired, ref: this.ref };
  }
}

export function compareGuidance(runs, order = ['opt', 'free', 'zem'], ref = 'zem') {
  const series = new TrialSeries([...new Set([...order, ref])], ref);
  for (const run of runs) series.add(run);
  const result = series.snapshot();
  result.rows = result.rows.filter((r) => order.includes(r.landing));
  return result;
}
