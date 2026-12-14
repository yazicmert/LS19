// Laboratuvarın tohumlu dağılımları. Sıfır da geçerli bir tohumdur.
export function uniform(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; // Mulberry32
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Box–Muller. Her çiftin ikinci değerini de kullan.
export function rng(seed, floor = 1e-300) {
  const u = uniform(seed);
  let spare = null;
  const normal = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    const r = Math.sqrt(-2 * Math.log(Math.max(floor, u()))), angle = 2 * Math.PI * u();
    spare = r * Math.sin(angle);
    return r * Math.cos(angle);
  };
  return { u, normal };
}

// Bir aygıtın örneği diğerlerinin kaç değer çektiğine bağlı olmamalı.
// Döngü ve kanalın 32 bitlik anahtarını MurmurHash3 fmix32 ile karıştır.
export function sampleSeed(seed, cycle, channel) {
  let x = (seed + Math.imul(4 * cycle + channel, 0x9e3779b9)) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}
