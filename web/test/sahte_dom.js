// Arayüz sınıflarını Node'da koşturmak için küçük sahte sayfa: seçiciyle istenen öğe ilk istekte oluşur ve hep aynı öğedir (belge yapısı denetlenmez).
// Olaylar, sınıflar, çocuklar, odak ve öznitelikler çalışır; yerleşim ve çizim yoktur (tuval bağlamı her çağrıyı yutar).
// dataset ve type, gerçek sayfadaki gibi öznitelik seçicisiyle de bulunur
const deve = (k) => k.slice(5).replace(/-(.)/g, (_, c) => c.toUpperCase());
const oku = (e, k) => e.getAttribute(k) ?? (k.startsWith('data-') ? e.dataset[deve(k)] ?? null : k === 'type' ? e.type ?? null : null);
const TEK = new Set(['input', 'br', 'hr', 'img', 'path', 'circle']);
// innerHTML çözümü (yalnız sahteSayfa({ html: true })): modüllerin kendi yazdığı düzgün işaretleme için yeter
function coz(ust, html) {
  const yig = [ust], ac = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const m of html.matchAll(/<\/([\w-]+)>|<([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g)) {
    const son = yig[yig.length - 1];
    if (m[1]) { if (yig.length > 1) yig.pop(); continue; }
    if (m[5] != null) { if (m[5].trim()) { const n = new El('#text'); n.metin = ac(m[5]); n.parentNode = son; son.children.push(n); } continue; }
    const e = new El(m[2]); e.parentNode = son; son.children.push(e);
    for (const [, k, v = ''] of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      const d = ac(v); e.setAttribute(k, d);
      if (k === 'class') e.className = d; else if (k.startsWith('data-')) e.dataset[deve(k)] = d; else if (k === 'hidden' || k === 'disabled') e[k] = true; else if (['id', 'value', 'type', 'min', 'max'].includes(k)) e[k] = d;
    }
    if (!m[4] && !TEK.has(m[2])) yig.push(e);
  }
}
const kosul = (e, s) => s.split(',').some((q) => {
  q = q.trim(); const deg = [...q.matchAll(/:not\(\[([\w-]+)\]\)/g)].map((m) => m[1]); q = q.replace(/:not\([^)]*\)/g, '');
  const oz = [...q.matchAll(/\[([\w-]+)(?:="?([^\]"]*)"?)?\]/g)]; q = q.replace(/\[[^\]]*\]/g, '');
  const et = (/^[a-z][\w]*/.exec(q) || [])[0], sn = [...q.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  return (!et || e.tagName === et.toUpperCase()) && sn.every((c) => e.classList.contains(c)) && oz.every(([, k, v]) => (v === undefined ? oku(e, k) != null : oku(e, k) === v)) && deg.every((k) => e.getAttribute(k) == null);
});
export class El {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null; this.oz = new Map(); this.din = new Map(); this.sec = new Map(); this.dataset = {}; this.hidden = false; this.disabled = false;
    this.style = { setProperty() {} }; this.value = ''; this.checked = false; this.metin = ''; this.tabIndex = -1; this.offsetParent = {}; this.clientWidth = 0; this.clientHeight = 0; this.className = '';
    const e = this; this.classList = {
      kume: () => new Set(e.className.split(/\s+/).filter(Boolean)), yaz(s) { e.className = [...s].join(' '); },
      add(...c) { const s = this.kume(); c.forEach((x) => s.add(x)); this.yaz(s); }, remove(...c) { const s = this.kume(); c.forEach((x) => s.delete(x)); this.yaz(s); },
      toggle(c, on) { const s = this.kume(), v = on === undefined ? !s.has(c) : !!on; if (v) s.add(c); else s.delete(c); this.yaz(s); return v; }, contains(c) { return this.kume().has(c); },
    };
  }
  get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join('') : this.metin; }
  set textContent(t) { this.children = []; this.metin = String(t ?? ''); }
  get value() { return this.deger ?? ''; } set value(v) { this.deger = v == null ? '' : String(v); }                   // gerçek alanlar gibi hep metin
  get innerHTML() { return this.metin; } set innerHTML(t) { this.children = []; this.metin = ''; if (El.html) coz(this, String(t)); else this.metin = String(t); }
  get parentElement() { return this.parentNode; }
  get lastChild() { return this.children[this.children.length - 1] || null; } get firstChild() { return this.children[0] || null; }
  setAttribute(k, v) { this.oz.set(k, String(v)); } getAttribute(k) { return this.oz.has(k) ? this.oz.get(k) : null; } removeAttribute(k) { this.oz.delete(k); } hasAttribute(k) { return this.oz.has(k); }
  ekle(c) { const n = c instanceof El ? c : Object.assign(new El('#text'), { metin: String(c) }); if (n.parentNode) n.parentNode.children = n.parentNode.children.filter((x) => x !== n); n.parentNode = this; return n; }
  append(...c) { this.kok(); this.children.push(...c.map((x) => this.ekle(x))); } appendChild(c) { this.append(c); return c; } prepend(...c) { this.kok(); this.children.unshift(...c.map((x) => this.ekle(x))); }
  kok() { if (this.metin && !this.children.length) { const m = this.metin; this.metin = ''; this.children = [Object.assign(new El('#text'), { metin: m, parentNode: this })]; } }
  replaceChildren(...c) { for (const x of this.children) x.parentNode = null; this.children = []; this.metin = ''; this.append(...c); }
  replaceWith(n) { if (this.parentNode) { const L = this.parentNode.children; L[L.indexOf(this)] = n; n.parentNode = this.parentNode; this.parentNode = null; } }
  insertBefore(n, r) { this.kok(); this.ekle(n); const i = this.children.indexOf(r); this.children.splice(i < 0 ? this.children.length : i, 0, n); return n; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; }
  contains(n) { for (let q = n; q; q = q.parentNode) if (q === this) return true; return false; }
  *hepsi() { for (const c of this.children) { yield c; yield* c.hepsi(); } }
  querySelectorAll(s) { return [...this.hepsi()].filter((e) => kosul(e, s)); }
  querySelector(s) { const e = this.querySelectorAll(s)[0]; if (e) return e; if (this.bos || El.html) return null; if (!this.sec.has(s)) this.sec.set(s, Object.assign(new El(), { parentNode: this })); return this.sec.get(s); }
  closest(s) { for (let q = this; q; q = q.parentNode) if (kosul(q, s)) return q; return this.yakin || (this.yakin = new El()); }
  addEventListener(t, f) { if (!this.din.has(t)) this.din.set(t, []); this.din.get(t).push(f); } removeEventListener(t, f) { if (this.din.has(t)) this.din.set(t, this.din.get(t).filter((x) => x !== f)); }
  olay(t, o = {}) {
    let dur = false; const e = { type: t, target: this, key: o.key, preventDefault() { e.onlendi = true; }, stopPropagation() { dur = true; }, ...o };
    for (let q = this; q && !dur; q = q.parentNode) { if (typeof q['on' + t] === 'function') q['on' + t](e); for (const f of q.din ? q.din.get(t) || [] : []) f(e); }
    return e;
  }
  click() { if (!this.disabled) this.olay('click'); }
  focus() { globalThis.document.activeElement = this; } blur() { if (globalThis.document.activeElement === this) globalThis.document.activeElement = globalThis.document.body; }
  scrollIntoView() {} animate() { return {}; } cloneNode() { return new El(this.tagName); } getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  showModal() { this.open = true; } close() { this.open = false; this.olay('close'); }
  getContext() { return new Proxy({}, { get: (_, k) => ({ measureText: () => ({ width: 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) }[k] || (() => {})), set: () => true }); }
}
export function sahteSayfa({ search = '?lang=tr', html = false } = {}) {
  El.html = html;
  const tek = new Map(), liste = new Map(), body = new El('body'), din = new El();
  const document = { body, documentElement: new El('html'), head: new El('head'), activeElement: body, hidden: false,
    querySelector: (s) => { if (!tek.has(s)) tek.set(s, new El(/canvas|Bplane|Sweep|Pork/.test(s) ? 'canvas' : 'div')); return tek.get(s); },
    querySelectorAll: (s) => liste.get(s) || [], createElement: (t) => new El(t), createTextNode: (t) => Object.assign(new El('#text'), { metin: String(t) }),
    addEventListener: (t, f) => din.addEventListener(t, f), removeEventListener: (t, f) => din.removeEventListener(t, f), olay: (t, o) => din.olay(t, o) };
  const sakla = new Map();
  Object.assign(globalThis, { document, window: globalThis, history: { state: null, replaceState() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    localStorage: { getItem: (k) => sakla.get(k) ?? null, setItem: (k, v) => sakla.set(k, String(v)), removeItem: (k) => sakla.delete(k) }, location: new URL('http://localhost/' + search), addEventListener() {}, removeEventListener() {}, MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } } });
  return { $: document.querySelector, liste, document };
}
