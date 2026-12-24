// Mapbox Vector Tile (MVT 2.1) çözücüsü — bağımlılıksız, yalnız gereken kadar: katmanlar, özellikler, POLYGON geometrisi (dış/iç halkalar).
// Protobuf tel biçimi: varint, 64-bit, uzunluk ön ekli, 32-bit. Kaynak: https://github.com/mapbox/vector-tile-spec (2.1).
// Kullanım: decodeTile(Uint8Array) → { katmanAdı: { extent, features: [{ type, props, rings: [[[x, y], …], …] }] } } (x, y karo biriminde 0…extent).

// Kesik ya da bozuk karo hata verir (sessizce sonsuz döngüye ya da NaN köşelere dönüşmez): çağıran karoyu yok sayar.
class Reader {
  constructor(buf) { this.b = buf; this.p = 0; }
  // sıradaki n baytı geç; geçilen parçanın başını döndürür
  take(n) { const p = this.p; if (!(n >= 0 && p + n <= this.b.length)) throw new Error('MVT: karo kesik'); this.p = p + n; return p; }
  varint() {
    let r = 0;
    for (let s = 0; s < 70; s += 7) {
      const b = this.b[this.take(1)];
      if (s < 28) r |= (b & 0x7f) << s; else r += (b & 0x7f) * 2 ** s;
      if (b < 0x80) return r;
    }
    throw new Error('MVT: geçersiz varint');
  }
  // int64: eksi sayı 10 baytlık ikiye tümleyendir (varint onu 1,8·10¹⁹ okur: zeminin altından başlayan bina göğe çıkardı)
  int64() {
    const p = this.p, v = this.varint(); if (v < 2 ** 63) return v;
    let n = 0n; for (let i = p; i < this.p; i++) n |= BigInt(this.b[i] & 0x7f) << BigInt(7 * (i - p));
    return Number(BigInt.asIntN(64, n));
  }
  svarint() { return unzigzag(this.varint()); }
  skip(wt) {
    if (wt === 0) this.varint(); else if (wt === 1) this.take(8); else if (wt === 2) this.take(this.varint()); else if (wt === 5) this.take(4);
    else throw new Error('MVT: bilinmeyen tel türü ' + wt);
  }
  bytes() { const n = this.varint(), p = this.take(n); return this.b.subarray(p, p + n); }
  sub() { return new Reader(this.bytes()); }
  str() { return new TextDecoder().decode(this.bytes()); }
  packed() { const r = this.sub(), out = []; while (r.p < r.b.length) out.push(r.varint()); return out; }
  view(n) { return new DataView(this.b.buffer, this.b.byteOffset + this.take(n), n); }
}
const unzigzag = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);

function value(r) {
  let v = null;
  while (r.p < r.b.length) {
    const t = r.varint(), f = t >> 3, w = t & 7;
    if (f === 1) v = r.str();
    else if (f === 2) v = r.view(4).getFloat32(0, true);
    else if (f === 3) v = r.view(8).getFloat64(0, true);
    else if (f === 4) v = r.int64();
    else if (f === 5) v = r.varint();
    else if (f === 6) v = r.svarint();
    else if (f === 7) v = !!r.varint();
    else r.skip(w);
  }
  return v;
}
// geometri komutları → halkalar (yalnız MoveTo/LineTo/ClosePath; noktalar ve çizgiler de halka dizisi olarak döner).
// Komut sayısı kalan parametrelerle sınırlıdır: bozuk karodaki 2^29'luk bir sayı milyonlarca NaN köşe üretip sekmeyi kilitlerdi
export function geomRings(cmds) {
  const rings = []; let x = 0, y = 0, cur = null, i = 0;
  while (i < cmds.length) {
    const c = cmds[i++], id = c & 7, n = Math.floor(c / 8);
    if (id === 7) continue;                                                // ClosePath: halka kapanır, parametresi yok
    if (id !== 1 && id !== 2) throw new Error('MVT: bilinmeyen geometri komutu ' + id);
    if (n > (cmds.length - i) / 2) throw new Error('MVT: geometri kesik');
    if (id === 2 && n && !cur) throw new Error('MVT: başlangıç noktası yok');
    for (let k = 0; k < n; k++) {
      x += unzigzag(cmds[i++]); y += unzigzag(cmds[i++]);
      if (id === 1) { cur = [[x, y]]; rings.push(cur); } else cur.push([x, y]);
    }
  }
  return rings;
}
export function decodeTile(buf) {
  const r = new Reader(buf instanceof Uint8Array ? buf : new Uint8Array(buf)), layers = {};
  while (r.p < r.b.length) {
    const t = r.varint();
    if ((t >> 3) !== 3) { r.skip(t & 7); continue; }
    const L = r.sub(), keys = [], vals = [], feats = []; let name = '', extent = 4096;
    while (L.p < L.b.length) {
      const u = L.varint(), f = u >> 3, w = u & 7;
      if (f === 1) name = L.str();
      else if (f === 2) feats.push(L.sub());
      else if (f === 3) keys.push(L.str());
      else if (f === 4) vals.push(value(L.sub()));
      else if (f === 5) extent = L.varint();
      else L.skip(w);
    }
    layers[name] = { extent, features: feats.map((F) => {
      let type = 0, tags = [], geom = [];
      while (F.p < F.b.length) { const u = F.varint(), f = u >> 3, w = u & 7; if (f === 2) tags = F.packed(); else if (f === 3) type = F.varint(); else if (f === 4) geom = F.packed(); else F.skip(w); }
      const props = {}; for (let i = 0; i + 1 < tags.length; i += 2) props[keys[tags[i]]] = vals[tags[i + 1]];
      return { type, props, rings: geomRings(geom) };
    }) };
  }
  return layers;
}
