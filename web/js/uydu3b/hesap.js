// Uydu modellerinin kare başına hesabının çekirdeği: konum, görünürlük, en yakınların seçimi, yönelim. Binlerce kez çağrılır: nesne ve dizi kurulmaz.

// j / 3. uydunun P ve V'deki konumunu dt (s) sonrasına ilerlet (nokta gölgelendiricisiyle aynı: hız ve yerçekimi ivmesi) → o; dönen: −μ/r³. Çökmüş kayıtta sonuç NaN
export function ilerlet(P, V, j, dt, mu, o) {
  const x = P[j], y = P[j + 1], z = P[j + 2], rr = x * x + y * y + z * z, q = -mu / (rr * Math.sqrt(rr)), k = 1 + 0.5 * dt * dt * q;
  o[0] = x * k + V[j] * dt; o[1] = y * k + V[j + 1] * dt; o[2] = z * k + V[j + 2] * dt;
  return q;
}

// Uydu ekranda görünebilir mi: (x, y, z) kameraya göre konum (km), rad: model yarıçapı payı (km), pl: görüş alanı düzlemleri,
// (ex, ey, ez): Dünya merkezinin kameraya göre konumu, R2: örten kürenin yarıçapının karesi. Göz → uydu doğru parçası küreyi keserse uydu Dünya'nın arkasında.
export function seen(pl, x, y, z, rad, ex, ey, ez, R2) {
  for (let j = 0; j < 6; j++) {
    const p = pl[j], nn = p.normal;
    if (nn.x * x + nn.y * y + nn.z * z + p.constant < -rad) return false;
  }
  const qq = x * x + y * y + z * z, tc = (ex * x + ey * y + ez * z) / qq;
  if (!(tc > 0 && tc < 1)) return true;
  const cx = ex - tc * x, cy = ey - tc * y, cz = ez - tc * z;
  return !(cx * cx + cy * cy + cz * cz < R2);
}

// a[0..m) içindeki en küçük k değeri a[0..k)'ya getir (hızlı seçim; sıraları belirsiz)
export function enKucukler(a, m, k) {
  let lo = 0, hi = m - 1;
  while (lo < hi) {
    const x = a[(lo + hi) >> 1];
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < x) i++;
      while (a[j] > x) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k - 1 <= j) hi = j; else if (k - 1 >= i) lo = i; else return;
  }
}

// Uydunun dönüşümü doğrudan diziye (sütun sırası): konum (e'ye göre), ölçek s ve yönelim: Y = başucu, Z = hız yönü (yatay bileşen), X = yörünge normali
export function yonMatrisi(a, o, px, py, pz, vx, vy, vz, s, e0, e1, e2) {
  const r = 1 / (Math.sqrt(px * px + py * py + pz * pz) || 1), ux = px * r, uy = py * r, uz = pz * r, h = vx * ux + vy * uy + vz * uz;
  let wx = vx - ux * h, wy = vy - uy * h, wz = vz - uz * h;
  const w = 1 / (Math.sqrt(wx * wx + wy * wy + wz * wz) || 1);
  wx *= w; wy *= w; wz *= w;
  a[o] = (uy * wz - uz * wy) * s; a[o + 1] = (uz * wx - ux * wz) * s; a[o + 2] = (ux * wy - uy * wx) * s; a[o + 3] = 0;
  a[o + 4] = ux * s; a[o + 5] = uy * s; a[o + 6] = uz * s; a[o + 7] = 0;
  a[o + 8] = wx * s; a[o + 9] = wy * s; a[o + 10] = wz * s; a[o + 11] = 0;
  a[o + 12] = px - e0; a[o + 13] = py - e1; a[o + 14] = pz - e2; a[o + 15] = 1;
}
