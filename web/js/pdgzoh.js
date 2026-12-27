// Motorlu iniş güdümünün ayrık dinamiği (pdg.js): matris üstel ve ẋ = A x + B [u; σ] + G g denkleminin ZOH matrisleri.
// Matrisler n×n, satır öncelikli Float64Array.

// C'nin i. satırına a·(B'nin k. satırı) ekler
function satirEkle(C, i, a, B, k, n) {
  for (let j = 0; j < n; j++) C[i * n + j] += a * B[k * n + j];
}
function matMul(A, B, n) {
  const C = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const a = A[i * n + k];
      if (a !== 0) satirEkle(C, i, a, B, k, n);
    }
  }
  return C;
}
function birimMatris(n) {
  const I = new Float64Array(n * n);
  for (let i = 0; i < n; i++) I[i * n + i] = 1;
  return I;
}
// 1-normu: sütun mutlak toplamlarının en büyüğü
function sutunNormu(A, n) {
  let enBuyuk = 0;
  for (let j = 0; j < n; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.abs(A[i * n + j]);
    enBuyuk = Math.max(enBuyuk, s);
  }
  return enBuyuk;
}

// matris üstel: ölçekleme ve kare alma + 18 terimli Taylor
export function expm(A, n) {
  const kare = Math.max(0, Math.ceil(Math.log2(sutunNormu(A, n) / 0.5 + 1e-300)));
  const As = A.map((x) => x / 2 ** kare);
  let R = birimMatris(n), terim = birimMatris(n);
  for (let k = 1; k <= 18; k++) {
    terim = matMul(terim, As, n).map((x) => x / k);
    for (let i = 0; i < n * n; i++) R[i] += terim[i];
  }
  for (let s = 0; s < kare; s++) R = matMul(R, R, n);
  return R;
}

const skew = (w) => [[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]];
const BOY = 14;                                                             // genişletilmiş durum: x (7), u ve σ (4), g (3)

// sürekli model [A B G; 0]: x = [r, v, z]
function surekliModel(omega, alpha) {
  const n = BOY, M = new Float64Array(n * n), S = skew(omega);
  for (let i = 0; i < 3; i++) {
    M[i * n + 3 + i] = 1;                                                   // ṙ = v
    for (let j = 0; j < 3; j++) {
      let s2 = 0;
      for (let k = 0; k < 3; k++) s2 += S[i][k] * S[k][j];
      M[(3 + i) * n + j] = -s2;                                             // merkezkaç: −Ω×(Ω×r)
      M[(3 + i) * n + 3 + j] = -2 * S[i][j];                                // Coriolis: −2Ω×v
    }
    M[(3 + i) * n + 7 + i] = 1;                                             // u → v̇
    M[(3 + i) * n + 11 + i] = 1;                                            // g → v̇
  }
  M[6 * n + 10] = -alpha;                                                   // ż = −α σ
  return M;
}

// dt'lik ZOH matrisleri: A_d 7×7, B_d 7×4, G_d 7×3 (satır dizileri)
export function discretize(omega, alpha, dt) {
  const F = expm(surekliModel(omega, alpha).map((x) => x * dt), BOY);
  const blok = (ilk, en) => Array.from({ length: 7 }, (_, i) => Array.from({ length: en }, (_, j) => F[i * BOY + ilk + j]));
  return { Ad: blok(0, 7), Bd: blok(7, 4), Gd: blok(11, 3) };
}
