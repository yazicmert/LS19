// Model kutularının küçük WebGL2 çizicisi: tek bağlam, üç program (sade, tam, desenli; cizim.js). modelKur: yüklenmiş modeli (glb.js) GPU'ya koyar; ciz: bir kutuyu ortak tuvale
// çizer. Bir sayfada kaç kutu olursa olsun bağlam birdir (tarayıcılar telefonda 8 bağlamdan sonra en eskisini kapatıyor). Kullanan: izleyici.js.
import { KOSE, PARCA, YANSIT } from './cizim.js';
import { dizi, dokuKaynagi, dokulu, dokuMB } from './glb.js';
import { carp, parcalar, sinir } from './sahne.js';

const dikMatris = (m) => {                                                     // sol üst 3×3'ün ters devriği; belirtkesinin işareti (aynalanmış parça) ile
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C || 1e-30;
  return { N: [A, B, C, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d].map((v) => v / det), ayna: det < 0 };
};
const dogrusal = (s) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4), onalti = (h, k = 1) => [16, 8, 0].map((b) => dogrusal(((h >> b) & 255) / 255) * k);
export const ISIK = { gunesYon: [3.2, 1.6, 2.4].map((v) => v / Math.hypot(3.2, 1.6, 2.4)), gunes: onalti(0xfff4e6, 3.1), az: [onalti(0xc9d3ff, 0.35), onalti(0x0b1660, 0.35)], cok: [onalti(0xe4e9ff, 1.25), onalti(0x5a6690, 1.25)] };

// kırılma, yansıma rengi ve vernik (glTF uzantıları): f0 dik bakışta yansıyan pay, f90 yatık bakışta
function parlaklik({ KHR_materials_specular: s = {}, KHR_materials_ior: k = {}, KHR_materials_clearcoat: v = {} }) {
  const n = k.ior ?? 1.5, f90 = s.specularFactor ?? 1, r = ((n - 1) / (n + 1)) ** 2;
  return { f0: (s.specularColorFactor || [1, 1, 1]).map((c) => Math.min(1, r * c) * f90), f90, cila: [v.clearcoatFactor || 0, v.clearcoatRoughnessFactor || 0] };
}
const dokuYeri = ({ offset: [x, y] = [0, 0], scale: [a, b] = [1, 1] }) => [a, 0, 0, 0, b, 0, x, y, 1];
// glTF malzemesi → çizim değerleri. kaya (asteroit3b KAYA): dokusuz yüzey kaya grisi, dokulu yüzey mat ve ametal
function malzeme(J, i, kaya) {
  const m = (J.materials || [])[i] || {}, p = m.pbrMetallicRoughness || {}, D = [p.baseColorTexture, p.metallicRoughnessTexture, m.normalTexture], t = D.find(Boolean);
  if (kaya && !D[0]) return { renk: kaya.renk, yuzey: [kaya.puruz, 0], isima: [0, 0, 0], doku: dokuYeri({}), D: [], ...parlaklik({}) };
  return { renk: p.baseColorFactor || [1, 1, 1, 1], yuzey: kaya ? [kaya.dokuPuruz, 0] : [p.roughnessFactor ?? 1, p.metallicFactor ?? 1], isima: m.emissiveFactor || [0, 0, 0], doku: dokuYeri(t?.extensions?.KHR_texture_transform || {}), D,
    cift: !!m.doubleSided, saydam: m.alphaMode === 'BLEND', olcek: m.normalTexture?.scale ?? 1, ...parlaklik(m.extensions || {}) };
}

const YER = { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3, TANGENT: 4 };
export class Cizer {
  constructor() {
    const t = this.tuval = document.createElement('canvas'); t.width = t.height = 1;
    const g = this.g = t.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' }); if (!g) throw new Error('WebGL2 yok');
    this.paralel = g.getExtension('KHR_parallel_shader_compile'); this.azami = g.getParameter(g.MAX_TEXTURE_SIZE); this.egik = g.getExtension('EXT_texture_filter_anisotropic'); this.prog = ['', '#define TAM\n'].map((t) => this._derle(t)); this.karolar = null;
    g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.enable(g.SCISSOR_TEST);
    this.beyaz = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.beyaz); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RG16F, 16, 16, 0, g.RG, g.HALF_FLOAT, new Uint16Array(Uint8Array.from(atob(YANSIT), (c) => c.charCodeAt(0)).buffer));
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    g.activeTexture(g.TEXTURE0);
  }
  _derle(tanim, kose = KOSE, parca = PARCA) {
    const { g, paralel } = this, P = g.createProgram(); for (const [tur, k] of [[g.VERTEX_SHADER, kose], [g.FRAGMENT_SHADER, parca]]) { const s = g.createShader(tur); g.shaderSource(s, `#version 300 es\n${tanim}${k}`); g.compileShader(s); g.attachShader(P, s); g.deleteShader(s); }
    g.linkProgram(P); return { P, u: null, bitti: () => !paralel || g.isContextLost() || g.getProgramParameter(P, paralel.COMPLETION_STATUS_KHR) };
  }
  // sade (0: dokusuz, verniksiz), tam (1) ya da desenli (2, yalnız alet açılınca derlenir) program; sürücünün kendi iş parçacığında derlenir, bitene dek sayfa beklemez.
  // kaynak: başka bir kitaplığın adıyla verdiği program ([tanım, köşe, parça]; gezegen3b)
  async program(k, kare, kaynak = ['#define DESEN\n']) {
    const { g } = this, p = this.prog[k] ||= this._derle(...kaynak), { P } = p; while (!p.bitti()) await kare(); if (p.u) return p;
    if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error(`gölgelendirici: ${g.getProgramInfoLog(P)}`);
    const u = {}, n = g.getProgramParameter(P, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = g.getActiveUniform(P, i).name; u[a] = g.getUniformLocation(P, a); }
    g.useProgram(P); ['uRenkD', 'uYuzeyD', 'uDikD', 'uYansit', 'uDesen'].forEach((a, i) => g.uniform1i(u[a] || null, i)); p.u = u; return p;
  }
  // yüzey desenlerinin ortak doku dizisi (4. birim); karo yalnız ilk kullanılışında üretilir. desen: { ADLAR, BOY, karo } (alet3b/desen.js)
  async _karo({ ADLAR, BOY, karo }, istenen, ara) {
    const { g } = this, yeni = istenen.filter((a) => !this.karolar?.has(a)), K = yeni.map((a) => [a, null]); for (const k of K) { k[1] = karo(k[0]); await ara(); } if (!K.length) return;
    g.activeTexture(g.TEXTURE4);
    if (!this.karolar) { this.karolar = new Set(); g.bindTexture(g.TEXTURE_2D_ARRAY, g.createTexture()); g.texStorage3D(g.TEXTURE_2D_ARRAY, Math.log2(BOY) + 1, g.RGBA8, BOY, BOY, ADLAR.length); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); }
    for (const [a, veri] of K) { g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, ADLAR.indexOf(a), BOY, BOY, 1, g.RGBA, g.UNSIGNED_BYTE, veri); this.karolar.add(a); }
    g.generateMipmap(g.TEXTURE_2D_ARRAY); g.activeTexture(g.TEXTURE0);
  }
  // modeli GPU'ya koyar; kare(): sonraki kareyi bekler. yuzey: aletin yüzey desenleri (alet3b/malzeme.js). Doku yüklemesi karelere yayılır, sayfa takılmaz. Dönen: { L: parçalar, orta, boy, MB, birak }
  async modelKur(m, { kaya = null, yuzey = null } = {}, kare) {
    const { g } = this, { J } = m, tampon = [], doku = new Map(), L = parcalar(m), VAO = []; let MB = 0, t0 = performance.now();
    const ara = async () => { if (performance.now() - t0 > 5) { await kare(); t0 = performance.now(); } };
    const birak = () => { VAO.forEach((v) => g.deleteVertexArray(v)); tampon.forEach((b) => b && g.deleteBuffer(b)); doku.forEach((d) => g.deleteTexture(d)); };
    const koy = (tur, veri) => { const b = g.createBuffer(); g.bindBuffer(tur, b); g.bufferData(tur, veri, g.STATIC_DRAW); MB += veri.byteLength / 1048576; return b; };
    const nitelik = (yer, a, b) => { g.bindBuffer(g.ARRAY_BUFFER, b); g.enableVertexAttribArray(yer); g.vertexAttribPointer(yer, a.boyut, a.tur, a.normal, a.adim * a.dizi.BYTES_PER_ELEMENT, a.ofset * a.dizi.BYTES_PER_ELEMENT); };
    const parca = new Map(), agKur = (p, kemik) => {
      if (!kemik && parca.has(p)) return parca.get(p); const v = g.createVertexArray(); VAO.push(v); g.bindVertexArray(v);
      for (const [ad, yer] of Object.entries(YER)) {
        const i = p.attributes[ad]; if (i === undefined) continue; const a = dizi(m, i), s = J.accessors[i].bufferView, d = kemik && [kemik.yer, kemik.dik][yer];
        if (d) { tampon.push(koy(g.ARRAY_BUFFER, d)); nitelik(yer, { dizi: d, boyut: 3, tur: g.FLOAT, normal: false, adim: 3, ofset: 0 }, tampon.at(-1)); } else nitelik(yer, a, (tampon[s] ??= koy(g.ARRAY_BUFFER, m.B[s])));
      }
      const x = dizi(m, p.indices), s = J.accessors[p.indices].bufferView; if (tampon[s]) g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, tampon[s]); else tampon[s] = koy(g.ELEMENT_ARRAY_BUFFER, m.B[s]);
      const o = { v, adet: x.adet, tur: x.tur, ofset: x.ofset * x.dizi.BYTES_PER_ELEMENT, teget: p.attributes.TANGENT !== undefined }; if (!kemik) parca.set(p, o); return o;
    };
    const dokuKur = async (t, renk) => {
      if (!t) return null; const i = dokuKaynagi(J, t), b = m.G[i], ad = `${i}${renk}`; if (!b) return null; if (doku.has(ad)) return doku.get(ad);
      const d = g.createTexture(); doku.set(ad, d); g.bindTexture(g.TEXTURE_2D, d); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
      g.texImage2D(g.TEXTURE_2D, 0, renk ? g.SRGB8_ALPHA8 : g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, b); g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); if (this.egik) g.texParameterf(g.TEXTURE_2D, this.egik.TEXTURE_MAX_ANISOTROPY_EXT, 4);      // eğik panelde çizgiler bulanmaz
      MB += dokuMB(b.width, b.height); await ara(); return d;
    };
    const Z = new Map(), S = sinir(m, L), en = Math.max(...S.boy); let sira = 0;
    try {
      for (const x of L) {
        const i = x.p.material; if (!Z.has(i)) { const z = malzeme(J, i, kaya); if (yuzey) { const y = yuzey.of(J.materials[i].name); z.desen = [yuzey.desen.ADLAR.indexOf(y.desen), y.sik / en, y.kabarti, y.fark]; z.yuzey = [y.puruz ?? z.yuzey[0], y.metal ?? z.yuzey[1]]; await this._karo(yuzey.desen, [y.desen], ara); } z.sira = sira++ + 1e6 * dokulu(J, i); for (const [k, t] of z.D.entries()) z.D[k] = await dokuKur(t, k === 0); Z.set(i, z); }
        x.z = Z.get(i); x.a = agKur(x.p, x.kemik); await ara();
      }
      g.bindVertexArray(null); const e = g.getError(); if (e || g.isContextLost()) throw Object.assign(new Error(`GPU ${e}`), { gpu: true });
    } catch (e) { birak(); throw e; }
    L.sort((a, b) => !!a.z.saydam - !!b.z.saydam || a.z.sira - b.z.sira);
    return { L, prog: await this.program(yuzey ? 2 : +[...Z.values()].some((z) => z.cila[0] || z.D.some(Boolean)), kare), ...S, MB, birak };
  }
  // ortak tuvalin sol alt köşesinde w×h temiz alan
  alan(w, h) {
    const { g, tuval } = this; if (tuval.width < w || tuval.height < h) { tuval.width = Math.max(tuval.width, w); tuval.height = Math.max(tuval.height, h); }
    g.viewport(0, 0, w, h); g.scissor(0, 0, w, h); g.depthMask(true); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.disable(g.BLEND);
  }
  // modeli o alana çizer: P izdüşüm, V modelin kameraya göre yeri; dolgu: gölgeli yüzler de okunur kalsın
  ciz(K, w, h, P, V, dolgu) {
    const { g } = this, { P: prog, u } = K.prog; this.alan(w, h); g.useProgram(prog);
    g.uniformMatrix4fv(u.uP, false, P); g.uniform3fv(u.uGunesYon, ISIK.gunesYon); g.uniform3fv(u.uGunes, ISIK.gunes); const [gok, zemin] = dolgu ? ISIK.cok : ISIK.az; g.uniform3fv(u.uGok, gok); g.uniform3fv(u.uZemin, zemin); if (u.uV) g.uniformMatrix4fv(u.uV, false, V);
    g.vertexAttrib4f(YER.COLOR_0, 1, 1, 1, 1); g.vertexAttrib4f(YER.TEXCOORD_0, 0, 0, 0, 0); let z = null, teget = null;
    const bas = (x, yuz) => {
      const M = carp(V, x.M), { N, ayna } = dikMatris(M); g.uniformMatrix4fv(u.uMV, false, M); g.uniformMatrix3fv(u.uN, false, N); g.frontFace(ayna ? g.CW : g.CCW);
      if (x.z !== z || x.a.teget !== teget) this._malzeme(u, (z = x.z), (teget = x.a.teget));
      if (yuz || !z.cift) { g.enable(g.CULL_FACE); g.cullFace(yuz || g.BACK); } else g.disable(g.CULL_FACE);
      g.bindVertexArray(x.a.v); g.drawElements(g.TRIANGLES, x.a.adet, x.a.tur, x.a.ofset);
    };
    const saydam = []; for (const x of K.L) if (x.z.saydam) saydam.push(x); else bas(x);
    if (saydam.length) {                                                       // saydam parçalar arkadan öne; iki yüzlü parçanın önce arka yüzü
      const uzak = (x) => { const [a, b, c] = x.M.subarray(12, 15); return V[2] * a + V[6] * b + V[10] * c + V[14]; };
      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(false);
      for (const x of saydam.sort((a, b) => uzak(a) - uzak(b))) { if (x.z.cift) bas(x, g.FRONT); bas(x, g.BACK); }
    }
    g.bindVertexArray(null);
  }
  _malzeme(u, z, teget) {
    const { g } = this; g.uniform4fv(u.uRenk, z.renk); g.uniform2fv(u.uYuzey, z.yuzey); g.uniform3fv(u.uF0, z.f0); g.uniform1f(u.uF90, z.f90); g.uniform3fv(u.uIsima, z.isima); g.uniform2fv(u.uCila, z.cila); g.uniformMatrix3fv(u.uDoku, false, z.doku);
    g.uniform1i(u.uCift, z.cift ? 1 : 0); g.uniform1i(u.uSaydam, z.saydam ? 1 : 0); g.uniform1i(u.uTeget, teget ? 1 : 0); g.uniform1i(u.uKabartma, z.D[2] ? 1 : 0); g.uniform2f(u.uDikOlcek, z.olcek || 1, (teget ? 1 : -1) * (z.olcek || 1));
    if (z.desen) { g.uniform4fv(u.uDesenO, z.desen); return; }
    for (let k = 0; k < 3; k++) { g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, z.D[k] || this.beyaz); }
  }
}
