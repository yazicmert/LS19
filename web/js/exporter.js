// Fragmanı video olarak dışa aktarma (4K / 1440p / 1080p, 24/30/60 kare/s, MP4): kare kare, gerçek saatten bağımsız.
//   · Sayfanın zaman kaynakları sanal saate bağlanır (vclock.js); fizik işçisi elle ilerler (worker.js 'clock' / 'step'): her kare için önce fizik tam
//     1/fps × zaman hızı kadar ilerler, sonra yönetmenin zamanlayıcıları ve çizim döngüsü o karenin zamanında çalışır. Bilgisayar yavaşsa dışa aktarım uzar,
//     video değişmez; kare atlanmaz, kalite kendiliğinden düşmez.
//   · Çizim tam çıktı boyunda yapılır: yerleşim 1920 × 1080 CSS pikseli, piksel oranı çıktı/1920 (4K'da 2); sahne ekranda küçültülmüş görünür.
//   · Yazı katmanı (kartlar, şerit, alt yazılar) DOM'dur: her kare hesaplanmış stilleriyle SVG foreignObject'e dökülür ve WebGL karesinin üstüne çizilir;
//     CSS geçişleri sanal saate göre konumlanır (Web Animations: duraklat + currentTime). Yazı tipleri veri adresi olarak gömülür.
//   · Kodlama tarayıcının WebCodecs'iyle (H.264, yoksa VP9 ya da AV1; ses AAC, yoksa Opus), MP4 yazımı mp4-muxer ile (lib/, MIT).
//     Dosya, tarayıcı izin verirse doğrudan diske yazılır (File System Access); yoksa parça parça bellekte toplanıp indirilir.
//   · Ses: fragman sırasında ses olayları kaydedilir (cineaudio.js AudioRecorder), video bitince OfflineAudioContext'te aynı zaman çizelgesiyle üretilir.
//     Konuşma sentezi (geri sayım, anonslar, anlatıcı) kaydedilemez: videoda yalnız yazı olarak bulunur.
// Saf yardımcılar (çözünürlükler, H.264 düzeyi, bit hızı, dosya boyu, dosya adı, bellek hedefi yamaları) test/test_exporter.js'te sınanır.
import { VirtualClock } from './vclock.js';
import { AudioRecorder, renderAudio } from './cineaudio.js';
import { FONTS, ACCENTS, loadFonts, normalize } from './producer.js';
import { isEn } from './i18n.js';

// gerçek zamanlayıcılar (sanal saat kurulmadan önce alınır)
const RT = typeof window !== 'undefined' ? { st: window.setTimeout.bind(window), ct: window.clearTimeout.bind(window) } : { st: setTimeout, ct: clearTimeout };
// Bekleme. Gizli sekmede sayfanın zamanlayıcıları saniyede bire, beş dakika sonra dakikada bire iner; dışa aktarım birkaç karede bir beklediğinden dururdu.
// Bu yüzden gizliyken süreyi küçük bir işçi tutar (işçilerin zamanlayıcısı kısılmaz), süresiz bekleme de ileti kanalından geçer
let saatci = null; const bekleyen = new Map(); let bekNo = 0;
export function realWait(ms) {
  if (typeof document === 'undefined' || !document.hidden) return new Promise((r) => RT.st(r, ms));
  if (!(ms > 0)) return new Promise((r) => { const k = new MessageChannel(); k.port1.onmessage = () => { k.port1.close(); r(); }; k.port2.postMessage(0); });
  try {
    if (!saatci) { saatci = new Worker(URL.createObjectURL(new Blob(['onmessage = (e) => setTimeout(() => postMessage(e.data[0]), e.data[1])'], { type: 'text/javascript' }))); saatci.onmessage = (e) => { const f = bekleyen.get(e.data); bekleyen.delete(e.data); if (f) f(); }; }
    return new Promise((r) => { const n = ++bekNo; bekleyen.set(n, r); saatci.postMessage([n, ms]); RT.st(() => { if (bekleyen.delete(n)) r(); }, ms + 1000); });
  } catch (e) { return new Promise((r) => RT.st(r, ms)); }
}

export const CSS_W = 1920, CSS_H = 1080;                                           // yazı katmanının yerleşim boyu (CSS px)
// cw × ch: yazı katmanının yerleşim boyu (CSS px); dikey (9:16, Reels/TikTok): 540 × 960, piksel oranı 2 — bindirmeler kap sorgusuyla
// dikey yerleşime geçer (css/cinema.css); 1080 px'lik yerleşimde yazılar telefonda ~3 px'e iniyordu
export const RES = {
  2160: { w: 3840, h: 2160, name: '4K', mbps: 45, level: 'ultra', cw: CSS_W, ch: CSS_H },
  1440: { w: 2560, h: 1440, name: '1440p', mbps: 24, level: 'high', cw: CSS_W, ch: CSS_H },
  1080: { w: 1920, h: 1080, name: '1080p', mbps: 12, level: 'high', cw: CSS_W, ch: CSS_H },
  dikey: { w: 1080, h: 1920, name: '1080x1920', mbps: 12, level: 'high', cw: 540, ch: 960 },
};
export const dikeyMi = (res) => { const R = RES[res]; return !!R && R.ch > R.cw; };
export const FPS = [24, 30, 60];
export const QUALITY = { std: 0.7, high: 1, max: 1.5 };
export const AUDIO_BPS = 192000;

// H.264 (AVC High) düzeyi: makroblok/kare ve makroblok/s sınırlarından (ITU-T H.264 Tablo A-1)
const AVC_LEVELS = [['28', 245760, 8192], ['29', 245760, 8192], ['2a', 522240, 8704], ['32', 589824, 22080], ['33', 983040, 36864], ['34', 2073600, 36864], ['3c', 4177920, 139264]];
export function avcCodec(w, h, fps) {
  const fs = Math.ceil(w / 16) * Math.ceil(h / 16), rate = fs * fps;
  const L = AVC_LEVELS.find(([, r, f]) => rate <= r && fs <= f) || AVC_LEVELS[AVC_LEVELS.length - 1];
  return 'avc1.6400' + L[0];
}
// video bit hızı (bit/s): çözünürlüğün temel değeri × kalite × kare hızı etkisi (60 kare/s ≈ 1,6×, 24 ≈ 0,85×)
export function videoBitrate(res, fps, quality = 'high') {
  const R = RES[res] || RES[2160], k = QUALITY[quality] ?? 1, f = fps >= 50 ? 1.6 : fps <= 25 ? 0.85 : 1;
  return Math.round(R.mbps * 1e6 * k * f);
}
// tahmini dosya boyu (bayt): süre × (video + ses) / 8, kap ek yükü %1
export const estimateBytes = (sec, vbps, abps = 0) => Math.round(sec * (vbps + abps) / 8 * 1.01);
// dosya adı: LS19-<fragman adı>-<çözünürlük>-<fps>fps.mp4 (Türkçe harfler sadeleşir, güvenli karakterler)
export function fileName(cut, res, fps) {
  const c = normalize(cut), ad = isEn ? 'trailer' : 'fragman', tr = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' };
  const base = (c.title || ad).replace(/[çğıöşüÇĞİÖŞÜ]/g, (x) => tr[x]).normalize('NFKD').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || ad;
  return `LS19-${base}-${(RES[res] || RES[2160]).name}-${fps}fps.mp4`;
}

// kodlayıcı seçimi: H.264 (donanım tercihli) → VP9 → AV1; VE: VideoEncoder (testte sahte)
export async function pickVideoConfig(w, h, fps, bitrate, VE = globalThis.VideoEncoder) {
  if (!VE || !VE.isConfigSupported) return null;
  const cands = [{ codec: avcCodec(w, h, fps), mux: 'avc', extra: { avc: { format: 'avc' } }, name: 'H.264' }, { codec: 'vp09.00.51.08', mux: 'vp9', name: 'VP9' }, { codec: 'av01.0.12M.08', mux: 'av1', name: 'AV1' }];
  for (const c of cands) for (const hw of ['prefer-hardware', 'no-preference']) {
    const config = { codec: c.codec, width: w, height: h, bitrate, framerate: fps, hardwareAcceleration: hw, latencyMode: 'quality', bitrateMode: 'variable', ...(c.extra || {}) };
    try { const r = await VE.isConfigSupported(config); if (r && r.supported) return { config: r.config || config, mux: c.mux, name: c.name, hw: hw === 'prefer-hardware' }; } catch (e) { /* bu kodlayıcı yok */ }
  }
  return null;
}
export async function pickAudioConfig(AE = globalThis.AudioEncoder) {
  if (!AE || !AE.isConfigSupported) return null;
  for (const c of [{ codec: 'mp4a.40.2', mux: 'aac', name: 'AAC' }, { codec: 'opus', mux: 'opus', name: 'Opus' }]) {
    const config = { codec: c.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: AUDIO_BPS };
    try { const r = await AE.isConfigSupported(config); if (r && r.supported) return { config, mux: c.mux, name: c.name }; } catch (e) { /* yok */ }
  }
  return null;
}

// bellek hedefi (dosya sistemine yazılamıyorsa): sıralı veri eklenir (her ~64 MB bir Blob parçası: tarayıcı büyük Blob'ları diske taşıyabilir);
// geri dönük yazımlar (MP4 başlığındaki mdat boyu) sonradan ilgili parçaya yama olarak uygulanır
export class BlobSink {
  constructor(part = 64 * 1024 * 1024, B = globalThis.Blob) { this.B = B; this.segs = []; this.pending = []; this.pendingBytes = 0; this.size = 0; this.patches = []; this.part = part; }
  write(data, pos) {
    if (pos === this.size) { const c = data.slice(); this.pending.push(c); this.pendingBytes += c.byteLength; this.size += c.byteLength; if (this.pendingBytes >= this.part) this.seal(); }
    else this.patches.push({ pos, data: data.slice() });
  }
  // biriken baytlar hemen Blob olur ve sayfanın belleğinden çıkar: uzun videoda sayfada en çok bir parça tutulur
  seal() { if (!this.pending.length) return; this.segs.push({ start: this.size - this.pendingBytes, len: this.pendingBytes, blob: new this.B(this.pending) }); this.pending = []; this.pendingBytes = 0; }
  // parçalar + yamalar → tek Blob (yamalı parça: öncesi, yama, sonrası; baytlar kopyalanmaz)
  build(type = 'video/mp4') {
    this.seal();
    for (const p of this.patches) {
      let rem = p.data, at = p.pos;
      for (const s of this.segs) {
        if (!rem.byteLength) break;
        if (at >= s.start + s.len || at < s.start) continue;
        const k = at - s.start, n = Math.min(rem.byteLength, s.len - k);
        s.blob = new this.B([s.blob.slice(0, k), rem.slice(0, n), s.blob.slice(k + n)]); rem = rem.subarray(n); at += n;
      }
      if (rem.byteLength) throw new Error('MP4 yaması dosyanın dışında');
    }
    this.patches = []; return new this.B(this.segs.map((s) => s.blob), { type });
  }
}

// yazı tiplerini veri adresi olarak göm (foreignObject içindeki metin dış yazı tipi yükleyemez); yalnız latin ve latin-ext alt kümeleri
// süre sınırı ve iptal: yazı tipi sunucusu yanıt vermezse (takılan ağ) dışa aktarım yerel yazı tipleriyle sürer
export async function embedFonts(families, fetchFn = globalThis.fetch, { ms = 6000, signal = null } = {}) {
  if (!families.length || !fetchFn) return '';
  const ac = new AbortController(), dur = () => ac.abort(), to = RT.st(dur, ms);
  if (signal) { if (signal.aborted) dur(); else signal.addEventListener('abort', dur, { once: true }); }
  const kesildi = new Promise((r) => { if (ac.signal.aborted) r(null); else ac.signal.addEventListener('abort', () => r(null), { once: true }); });
  try { return (await Promise.race([fontCssOf(families, (u) => fetchFn(u, { signal: ac.signal })), kesildi])) || ''; }
  catch (e) { return ''; }                                                         // çevrimdışı: yerel yedek yazı tipleri
  finally { RT.ct(to); if (signal) signal.removeEventListener('abort', dur); }
}
async function fontCssOf(families, get) {
  const css = await (await get('https://fonts.googleapis.com/css2?' + families.map((f) => 'family=' + f).join('&') + '&display=swap')).text();
  const blocks = css.split(/(?=\/\* )/).filter((b) => /^\/\* (latin|latin-ext) \*\//.test(b));
  const urls = [...new Set(blocks.join('').match(/url\((https:[^)]+)\)/g) || [])].map((u) => u.slice(4, -1));
  const data = {};
  await Promise.all(urls.map(async (u) => {
    const b = new Uint8Array(await (await get(u)).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    data[u] = 'data:font/woff2;base64,' + btoa(s);
  }));
  return blocks.join('').replace(/url\((https:[^)]+)\)/g, (m, u) => (data[u] ? `url(${data[u]})` : m));
}

// yazı katmanını (sinematik DOM) kareye dök: hesaplanmış stiller satır içi, sözde öğeler kural olarak, SVG içindeki değişkenler çözülmüş
const SKIP = ['.cine-exit', '.cine-mute', '.cine-edit', '.cine-hint', '.cine-pv'];
export class OverlayCapture {
  constructor(root, outW, outH, fontCss, cw = CSS_W, ch = CSS_H) { this.root = root; this.outW = outW; this.outH = outH; this.cw = cw; this.ch = ch; this.fontCss = fontCss; this.last = ''; this.img = null; this.anims = new Map(); }
  // CSS geçişleri ve animasyonları sanal saate göre (ms)
  sync(now) {
    if (!document.getAnimations) return;
    const live = new Set();
    for (const a of document.getAnimations()) {
      const t = a.effect && a.effect.target; if (!t || !this.root.contains(t)) continue;
      live.add(a);
      if (!this.anims.has(a)) { this.anims.set(a, now - (a.currentTime || 0)); a.pause(); }
      try { a.currentTime = Math.max(0, now - this.anims.get(a)); } catch (e) { /* bitmiş */ }
    }
    for (const a of this.anims.keys()) if (!live.has(a)) this.anims.delete(a);
  }
  serialize() {
    const root = this.root, clone = root.cloneNode(true), acc = getComputedStyle(root).getPropertyValue('--cine-accent').trim() || ACCENTS.amber;
    const walk = (o, c, out) => { out.push([o, c]); for (let i = 0; i < o.children.length; i++) walk(o.children[i], c.children[i], out); return out; };
    const pairs = walk(root, clone, []), drop = []; let css = '', n = 0;
    const text = (cs) => { let t = ''; for (let i = 0; i < cs.length; i++) { const p = cs[i]; t += `${p}:${cs.getPropertyValue(p)};`; } return t; };
    const svgIn = new Set();
    for (const [o, c] of pairs) {
      if (svgIn.has(o.parentElement) || (o.namespaceURI === 'http://www.w3.org/2000/svg' && o.tagName.toLowerCase() !== 'svg')) {
        svgIn.add(o);
        for (const at of [...c.attributes]) if (at.value.includes('var(')) c.setAttribute(at.name, at.value.replace(/var\(--cine-accent\)/g, acc).replace(/var\([^)]*\)/g, 'currentColor'));
        continue;
      }
      if (o !== root && SKIP.some((s) => o.matches(s))) { drop.push(c); continue; }
      const cs = getComputedStyle(o);
      if (cs.display === 'none') { drop.push(c); continue; }
      c.setAttribute('style', text(cs)); c.removeAttribute('class');
      if (o.tagName.toLowerCase() === 'svg') svgIn.add(o);
      for (const pe of ['::before', '::after']) {
        const ps = getComputedStyle(o, pe), ct = ps.getPropertyValue('content');
        if (ct && ct !== 'none' && ct !== 'normal') { const k = 'xp' + (++n); c.classList.add(k); css += `.${k}${pe}{${text(ps)}}`; }
      }
    }
    for (const c of drop) c.remove();
    clone.style.left = '0px'; clone.style.top = '0px'; clone.style.right = 'auto'; clone.style.bottom = 'auto'; clone.style.width = this.cw + 'px'; clone.style.height = this.ch + 'px'; clone.style.transform = 'none';
    return { html: new XMLSerializer().serializeToString(clone), css };
  }
  async image() {
    if (!this.root.classList.contains('live')) return null;
    const { html, css } = this.serialize();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${this.outW}" height="${this.outH}" viewBox="0 0 ${this.cw} ${this.ch}"><foreignObject x="0" y="0" width="${this.cw}" height="${this.ch}">`
      + `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:${this.cw}px;height:${this.ch}px;overflow:hidden"><style>${this.fontCss}${css}</style>${html}</div></foreignObject></svg>`;
    if (svg === this.last && this.img) return this.img;                           // değişmeyen katman: önceki resim
    const img = new Image(); img.decoding = 'sync'; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    try { await img.decode(); } catch (e) { return this.img; }
    this.last = svg; this.img = img; return img;
  }
}
// tarayıcı foreignObject resmini tuvale çizince tuval "kirlenir" mi (Safari): kirlenirse yazı katmanı dışa aktarılamaz
export async function overlaySupported() {
  try {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><foreignObject width="4" height="4"><div xmlns="http://www.w3.org/1999/xhtml" style="width:4px;height:4px;background:#f00"></div></foreignObject></svg>';
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(1, 1, 1, 1).data[0] > 200;
  } catch (e) { return false; }
}

export class ExportError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

// dosya hedefi: yazmalar tek zincirde sırayla; ret (disk doldu, izin geri alındı) hemen onHata'ya gider, sonraki yazmalar atlanır. bekleyen: henüz yazılmamış bayt
export class DiskSink {
  constructor(writable, onHata) { this.w = writable; this.onHata = onHata; this.zincir = Promise.resolve(); this.bekleyen = 0; this.hata = null; }
  write(data, position) {
    const d = data.slice(); this.bekleyen += d.byteLength;
    this.zincir = this.zincir.then(() => (this.hata ? null : this.w.write({ type: 'write', data: d, position })))
      .catch((e) => { if (!this.hata) { this.hata = e; this.onHata(e); } }).then(() => { this.bekleyen -= d.byteLength; });
  }
  bitti() { return this.zincir; }
}
const DISK_BEKLE = 96 * 1024 * 1024;                                               // bu kadar bayt sıradaysa kare döngüsü diski bekler

// sürücü. host: { world, cinema, appEl, resize(), send(msg), step(dt, n) → Promise<durum> }
export class Exporter {
  constructor(host) { this.h = host; this.busy = false; this.cancelled = false; this.ac = null; }
  cancel() { this.cancelled = true; if (this.ac) this.ac.abort(); }
  // olanaklar: kodlayıcı, ses, GPU boyu, yazı katmanı (masa seçenekleri gösterirken çağırır)
  async probe(res, fps, quality, audio) {
    const R = RES[res], maxPx = this.maxPx();
    const v = await pickVideoConfig(R.w, R.h, fps, videoBitrate(res, fps, quality)), a = audio ? await pickAudioConfig() : null;
    return { video: v, audio: a, gpuOk: Math.max(R.w, R.h) <= maxPx, maxPx, overlay: await overlaySupported(), webcodecs: typeof VideoEncoder === 'function', disk: typeof window.showSaveFilePicker === 'function' };
  }
  maxPx() { const gl = this.h.world.renderer.getContext(); return Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096, (gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096])[0], gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096); }

  // o: { cut, res, fps, quality, audio, handle (FileSystemFileHandle | null), maxSec, onProgress(p) } → { blob | null, bytes, frames, seconds, codec, overlay, audioFailed }
  // Aşamalar: hazırlık → sahne → kareler → ses → kapanış. Her beklemeden sonra denetle(): kodlayıcı/disk hatası ya da iptal hemen sonuçlanır. Fragman, bitişine varmadan
  // dışarıdan durdurulursa (geri tuşu, başka alan) bu bir iptaldir: yarım video hazır diye verilmez.
  async run(o) {
    if (this.busy) throw new ExportError('busy');
    this.busy = true; this.cancelled = false; this.ac = new AbortController(); this.h.world.kayitta = true;
    const J = { o, prog: o.onProgress || (() => {}), hata: null, venc: null, writable: null, disk: null, sink: null, clock: null, restore: null, overlay: null };
    try {
      await this.hazirla(J);
      await this.sahneKur(J);
      await this.kareler(J);
      const audioFailed = await this.sesEkle(J);
      return { ...(await this.kapat(J)), frames: J.kf, seconds: J.kf / J.fps, codec: J.vcfg.name + (J.acfg && !audioFailed ? ' + ' + J.acfg.name : ''), overlay: !!J.overlay, audioFailed };
    } finally { await this.topla(J); this.ac = null; this.busy = false; this.h.world.kayitta = false; }
  }
  denetle(J) { if (this.cancelled) throw new ExportError('cancel'); if (J.hata) throw J.hata; if (this.h.world.ctxLost) throw new ExportError('gpukayip'); }
  // iptalle yarışan bekleme: askıda kalan bir yükleme İptal'i bekletmez
  async iptalle(p) {
    const s = this.ac.signal; let birak;
    const iptal = new Promise((_, ret) => { birak = () => ret(new ExportError('cancel')); if (s.aborted) birak(); else s.addEventListener('abort', birak, { once: true }); });
    try { return await Promise.race([p, iptal]); } finally { s.removeEventListener('abort', birak); }
  }
  // kodlayıcı, yazı tipleri, dosya hedefi
  async hazirla(J) {
    const { o } = J, bitirse = async (p) => { const v = await p; this.denetle(J); return v; };
    // o.size: [w, h] (yalnız deneme: küçük çıktı, 16:9)
    const R = J.R = o.size ? { w: o.size[0], h: o.size[1], name: 'deneme', level: 'high', cw: CSS_W, ch: CSS_H } : RES[o.res] || RES[2160], fps = J.fps = o.fps || 30;
    const cut = J.cut = normalize(R.ch > R.cw ? { ...normalize(o.cut), aspect: 'full' } : o.cut);          // dikeyde sinema bandı yok: kadrajın tamamı resim
    const vbps = J.vbps = o.size ? 4e6 : videoBitrate(o.res, fps, o.quality);
    J.prog({ phase: 'prepare' });
    const vcfg = J.vcfg = await pickVideoConfig(R.w, R.h, fps, vbps); if (!vcfg) throw new ExportError('codec');
    const acfg = J.acfg = o.audio ? await pickAudioConfig() : null;
    if (Math.max(R.w, R.h) > this.maxPx()) throw new ExportError('gpu');
    J.ovOk = await bitirse(overlaySupported());
    await bitirse(loadFonts([cut.hFont, cut.tFont]));
    const fams = ['Exo:wght@400;500;600;700', 'Roboto+Mono:wght@400;500', ...new Set([FONTS[cut.hFont].g, FONTS[cut.tFont].g].filter(Boolean))];
    J.fontCss = J.ovOk ? await bitirse(embedFonts(fams, globalThis.fetch, { signal: this.ac.signal })) : '';
    const MM = await bitirse(import('../lib/mp4-muxer.esm.js'));
    if (o.handle) { J.writable = await o.handle.createWritable(); J.disk = new DiskSink(J.writable, (e) => { J.hata = J.hata || new ExportError('disk', String((e && e.message) || e)); }); }
    else J.sink = new BlobSink();
    const hedef = J.disk || J.sink, target = new MM.StreamTarget({ onData: (d, pos) => hedef.write(d, pos), chunked: true, chunkSize: 16 * 1024 * 1024 });
    J.muxer = new MM.Muxer({ target, video: { codec: vcfg.mux, width: R.w, height: R.h, frameRate: fps }, audio: acfg ? { codec: acfg.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined, fastStart: false, firstTimestampBehavior: 'offset' });
    J.venc = new VideoEncoder({ output: (chunk, meta) => { try { J.muxer.addVideoChunk(chunk, meta); } catch (e) { J.hata = J.hata || e; } }, error: (e) => { J.hata = J.hata || e; } });
    J.venc.configure(vcfg.config);
    this.denetle(J);
  }
  // sahne: yerleşim R.cw × R.ch CSS px (yatay 1920 × 1080, dikey 540 × 960), ekranda sığacak kadar küçültülmüş; çizim tam çıktı boyunda. Fizik elle, sayfa sanal saatle
  async sahneKur(J) {
    const H = this.h, W = H.world, { R, cut } = J;
    if (H.cinema.on) H.cinema.stop();
    const app = H.appEl, prevStyle = app.getAttribute('style'), k = Math.min(innerWidth / R.cw, innerHeight / R.ch);
    document.body.classList.add('exporting');
    app.style.cssText = (prevStyle || '') + `;position:fixed;left:0;top:0;right:auto;bottom:auto;width:${R.cw}px;height:${R.ch}px;transform-origin:0 0;transform:translate(${Math.round((innerWidth - R.cw * k) / 2)}px,${Math.round((innerHeight - R.ch * k) / 2)}px) scale(${k});`;
    W.cine.prOverride = R.w / R.cw;
    J.restore = () => { if (prevStyle == null) app.removeAttribute('style'); else app.setAttribute('style', prevStyle); document.body.classList.remove('exporting'); W.cine.prOverride = 0; H.resize(); };
    H.resize();
    H.send({ cmd: 'clock', manual: true });
    J.clock = new VirtualClock(window); J.clock.install();
    J.recorder = new AudioRecorder({ mood: cut.mood, sfx: cut.sfx });
    const ok = await this.iptalle(H.cinema.start({ cut, quality: R.level, export: { recorder: J.recorder } }));
    this.denetle(J);
    if (!ok) throw new ExportError('start');
    H.resize();
    if (W.renderer.domElement.width !== R.w || W.renderer.domElement.height !== R.h) throw new ExportError('size', `${W.renderer.domElement.width}×${W.renderer.domElement.height}`);
    J.comp = document.createElement('canvas'); J.comp.width = R.w; J.comp.height = R.h; J.cx = J.comp.getContext('2d', { alpha: false });
    J.overlay = J.ovOk ? new OverlayCapture(H.cinema.ui.root, R.w, R.h, J.fontCss, R.cw, R.ch) : null;
  }
  async kareler(J) {
    const H = this.h, W = H.world, { R, fps, clock, recorder, overlay, cx, venc } = J, dt = 1 / fps, maxFrames = Math.round((J.o.maxSec || 900) * fps), started = Date.now();
    let n = 0, capturing = false, tail = null; J.kf = 0;
    for (;;) {
      this.denetle(J);
      if (!H.cinema.on) throw new ExportError('cancel');                           // fragman bitmeden durduruldu (doğal bitişte 'ended' durumunda açık kalır)
      await this.adim(dt, ++n);
      clock.advance(dt * 1000);                                                    // yönetmen (30 ms denetim), kart zamanlayıcıları, çizim döngüsü (sahne çizilir)
      const st = H.cinema.state;
      if (!capturing && (st === 'intro' || st === 'ascent' || st === 'run')) { capturing = true; recorder.t0 = clock.now; }      // soğuk girişten itibaren
      if (!capturing) continue;
      if (W.tilesBusy) { for (let i = 0; i < 60 && W.tilesBusy; i++) await realWait(100); W.render(); }   // Ay yüzeyi parçaları yüklenirken bekle (kare eksik çizilmesin)
      cx.drawImage(W.renderer.domElement, 0, 0, R.w, R.h);                         // çizimden hemen sonra (aynı görevde): tampon geçerli
      if (overlay) { overlay.sync(clock.now); const img = await overlay.image(); if (img) cx.drawImage(img, 0, 0, R.w, R.h); }
      this.denetle(J);
      const vf = new VideoFrame(J.comp, { timestamp: Math.round(J.kf * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: J.kf % (fps * 2) === 0 }); vf.close(); const kf = ++J.kf;
      while (venc.encodeQueueSize > 3 && !J.hata && !this.cancelled) await new Promise((r) => { venc.addEventListener('dequeue', r, { once: true }); RT.st(r, 2000); });
      while (J.disk && J.disk.bekleyen > DISK_BEKLE && !J.hata && !this.cancelled) await realWait(50);
      if (st === 'ended' && tail == null) tail = kf + Math.round(fps * 6);         // kararma ve son kart (cinema.js finish) görünsün
      if ((tail != null && kf >= tail) || kf >= maxFrames) break;
      if (kf % 3 === 0) {
        const s = H.cinema.shot, el = (Date.now() - started) / 1000, est = H.cinema.estimate ? H.cinema.estimate(J.cut) : null;
        J.prog({ phase: 'video', frames: kf, seconds: kf / fps, total: est, grp: s && s.grp, elapsed: el, rate: kf / Math.max(0.001, el) / fps, bytes: estimateBytes(kf / fps, J.vbps) });
        await realWait(0);                                                          // arayüz (ilerleme, İptal) nefes alsın
      }
    }
    await venc.flush(); venc.close(); J.venc = null;
    this.denetle(J);
  }
  // fizik işçisinin bir kare adımı; 2 dakika yanıt gelmezse hata
  async adim(dt, n) {
    let to; const sure = new Promise((_, ret) => { to = RT.st(() => ret(new ExportError('worker')), 120000); });
    try { await Promise.race([this.h.step(dt, n), sure]); } finally { RT.ct(to); }
  }
  // ses: kayıttan çevrimdışı üretim, sonra kodlama → olmadı mı. Ses hatası bitmiş görüntüyü götürmez: video sessiz (ya da eldeki sesle) kapanır, panel söyler
  async sesEkle(J) {
    if (!J.acfg || !J.kf) return false;
    const seconds = J.kf / J.fps; let aenc = null, hata = null;
    J.prog({ phase: 'audio', seconds });
    try {
      const buf = await renderAudio(J.recorder, seconds); this.denetle(J);
      if (!buf) return true;
      aenc = new AudioEncoder({ output: (chunk, meta) => { try { J.muxer.addAudioChunk(chunk, meta); } catch (e) { hata = hata || e; } }, error: (e) => { hata = hata || e; } });
      aenc.configure(J.acfg.config);
      const L = buf.getChannelData(0), Rr = buf.getChannelData(1), STEP = 4800;
      for (let i = 0; i < buf.length && !hata; i += STEP) {
        const nfr = Math.min(STEP, buf.length - i), d = new Float32Array(nfr * 2); d.set(L.subarray(i, i + nfr), 0); d.set(Rr.subarray(i, i + nfr), nfr);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: nfr, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / 48000), data: d });
        aenc.encode(ad); ad.close();
      }
      if (!hata) await aenc.flush();
    } catch (e) { if (e instanceof ExportError) throw e; hata = hata || e; }
    finally { try { if (aenc && aenc.state !== 'closed') aenc.close(); } catch (e) { /* kapalı */ } }
    this.denetle(J);
    if (hata) console.error('Ses eklenemedi', hata);
    return !!hata;
  }
  async kapat(J) {
    J.prog({ phase: 'finish' });
    J.muxer.finalize();
    if (!J.disk) { const blob = J.sink.build('video/mp4'); return { blob, bytes: blob.size }; }
    await J.disk.bitti(); this.denetle(J);
    try { await J.writable.close(); } catch (e) { throw new ExportError('disk', String((e && e.message) || e)); }
    J.writable = null;
    return { blob: null, bytes: (await J.o.handle.getFile()).size };
  }
  // başarılı ya da değil: sahne, saat ve dosya eski hâline
  async topla(J) {
    const H = this.h;
    try { if (J.venc && J.venc.state !== 'closed') J.venc.close(); } catch (e) { /* kapalı */ }
    if (J.writable) { try { await J.writable.abort(); } catch (e) { /* yok */ } }
    try { if (J.clock && H.cinema.on) H.cinema.stop(); } catch (e) { console.error(e); }      // sanal saat kaldırılmadan: yönetmenin zamanlayıcısı sanal tabloda silinir
    if (J.clock) { J.clock.uninstall(); H.send({ cmd: 'clock', manual: false }); }
    if (J.overlay && document.getAnimations) for (const a of document.getAnimations()) { try { if (a.playState === 'paused') a.play(); } catch (e) { /* yok */ } }
    if (J.restore) J.restore();
  }
}
