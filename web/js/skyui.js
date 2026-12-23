// Canlı Gökyüzü çalışma alanının arayüzü: gerçek saat, üst bilgi kartı, zaman denetimleri, Takip sekmesi (izleme listesi,
// gözlemci, yaklaşan geçişler, gökyüzü çizimi, bildirimler). Ay görevinin fizik motorundan tamamen bağımsızdır.
import * as P from './passes.js';
import { CITIES, gozlemciOku } from './tracker.js';
import { fmt } from './format.js';
import { yazYer } from './linechart.js';
import { $, mk, listeKur, aramaKutusu } from './uiutil.js';
import { applyIcons, icon } from './icons.js';
import { ns, ew, compass16, LOC, t, UNIT } from './i18n.js';

const hm = (ms, sec = false) => new Date(ms).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}) });
const day = (ms) => { const d = new Date(ms), n = new Date(); const dd = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / 86400000);
  return dd === 0 ? t('Bugün') : dd === 1 ? t('Yarın') : d.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' }); };
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// takip listesi boşken tek dokunuşla eklenebilen uydular (NORAD, ad)
const SUGGEST = [[25544, 'ISS'], [48274, 'Tiangong'], [20580, 'Hubble']];
const REDUCED = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- gerçek saat (hızlandırılabilir)
export class SkyClock {
  constructor() { this.live(); }
  nowMs() { return this.paused ? this.baseMs : this.baseMs + (performance.now() - this.baseReal) * this.rate; }
  rebase() { this.baseMs = this.nowMs(); this.baseReal = performance.now(); }
  setRate(r) { this.rebase(); this.rate = r; this.paused = false; }
  pause(on) { this.rebase(); this.paused = on; }
  live() { this.baseMs = Date.now(); this.baseReal = performance.now(); this.rate = 1; this.paused = false; }
  shift(ms) { this.rebase(); this.baseMs += ms; }
  jump(ms) { this.baseMs = ms; this.baseReal = performance.now(); }
  isLive() { return !this.paused && this.rate === 1 && Math.abs(this.nowMs() - Date.now()) < 3000; }
}

const KONUM = ['#obsLat', '#obsLon', '#obsH'];
// görünür geçiş yokken üst karttaki metin (Tracker.passState)
const UST_DURUM = { bos: 'takip listesi boş', veri: 'uydu verisi bekleniyor…', hesap: 'hesaplanıyor…', yok: '3 gün içinde geçiş yok', gorunmez: '3 gün içinde çıplak gözle görünen geçiş yok', var: '3 gün içinde çıplak gözle görünen geçiş yok' };

export class SkyUI {
  constructor({ clock, tracker, sats, asts, setSkyCam, lookAt, follow }) {
    Object.assign(this, { clock, tracker, sats, asts, setSkyCam, lookAt, follow });
    this.selPass = null; this.lastList = 0;
    // Canlı Gökyüzü hep gerçek zamanda akar: zaman denetimi yok (saat yalnız SkyClock.live ile kurulur). Kamera: yuvarlak düğme (#skyControls.camdial)
    document.querySelectorAll('[data-skycam]').forEach((b) => b.addEventListener('click', () => this.setSkyCam(b.dataset.skycam)));
    // gözlemci: şehir adının kendisi seçim kutusu; "Özel konum…" seçilince enlem/boylam/yükseklik alanları açılır
    const sel = $('#obsCity');
    for (const c of CITIES) { const o = mk('option', null, c.name); o.value = c.name; sel.appendChild(o); }
    const oc = mk('option', null, 'Özel konum…'); oc.value = '_'; sel.appendChild(oc);
    this.customOpen = false;
    sel.addEventListener('change', () => {
      if (sel.value === '_') { this.customOpen = true; $('#obsCustom').hidden = false; $('#obsLat').focus(); return; }
      const c = CITIES.find((x) => x.name === sel.value);
      if (c) { this.customOpen = false; tracker.setObserver(c); }
    });
    for (const id of KONUM) {
      $(id).addEventListener('change', () => this.konumOku());
      $(id).addEventListener('keydown', (e) => e.stopPropagation());
    }
    $('#obsGeo').addEventListener('click', () => {
      if (!navigator.geolocation) { this.toast('Tarayıcı konum bilgisini desteklemiyor.'); return; }
      $('#obsGeo').disabled = true;
      navigator.geolocation.getCurrentPosition((p) => {
        $('#obsGeo').disabled = false; this.customOpen = false;
        tracker.setObserver({ name: 'Konumum', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), h: Math.max(0, (p.coords.altitude || 0) / 1000) });
      }, (e) => { $('#obsGeo').disabled = false; this.toast('Konum alınamadı: ' + e.message); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
    // izleme listesine ekle: yazdıkça öneriler; Enter yazılanın ilk önerisini ekler, Esc temizler
    this.kutu = aramaKutusu($('#watchAdd'), $('#watchResults'), (q) => this.searchAdd(q));
    // geçiş süzgeci (Görünür | Tümü) ve bildirim
    this.visOnly = true;
    document.querySelectorAll('#passFilter [data-vis]').forEach((b) => b.addEventListener('click', () => { this.visOnly = b.dataset.vis === '1'; this.syncPassControls(); this.renderPasses(); }));
    $('#passNotify').addEventListener('click', async () => {
      const on = !tracker.notify;
      if (on && 'Notification' in window && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch (err) { /* eski tarayıcı */ }
      }
      if (on && 'Notification' in window && Notification.permission === 'denied') this.toast('Tarayıcı bildirimleri engelli; hatırlatmalar yalnız sayfa içinde görünecek.');
      else if (on) this.toast('Görünür geçişlerden 5 dakika önce haber verilecek (sayfa açıkken).');
      tracker.setNotify(on); this.syncPassControls();
    });
    this.syncPassControls();
    tracker.onChange = (ne) => this.render(ne);
    tracker.onToast = (m) => this.toast(m);
    this.render();
  }
  toast(msg) {
    const box = $('#toasts'), d = mk('div', 'toast', msg); box.appendChild(d);
    setTimeout(() => d.classList.add('out'), 7000); setTimeout(() => d.remove(), 7600);
  }
  searchAdd(q) {
    const L = this.sats, T = this.tracker, ul = $('#watchResults');
    listeKur(ul, (q && L.search ? L.search(q) : []).map((i) => {
      const id = +L.ids[i], have = T.has(id), li = mk('li', have ? 'dim' : ''), nm = mk('span', 'tk-rname', L.names[i]); nm.setAttribute('translate', 'no');
      li.append(nm, mk('span', 'k', have ? 'listede' : `#${id}`));
      return { li, sec: have ? null : () => { if (T.add(id)) { this.kutu.bitti(); T.computePasses(true); } } };
    }));
  }
  // özel konum formu tek yerde okunur ve doğrulanır; geçersizken eski konum geçerli kalır, neden yazılır
  konumOku() {
    const v = KONUM.map((id) => $(id).value.trim()), h = v[2] === '' ? 0 : +v[2] / 1000, o = { name: 'Özel konum', lat: v[0], lon: v[1], h };
    const bozuk = [!gozlemciOku({ ...o, lon: 0, h: 0 }), !gozlemciOku({ ...o, lat: 0, h: 0 }), !gozlemciOku({ lat: 0, lon: 0, h })];
    KONUM.forEach((id, k) => { if (bozuk[k]) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid'); });
    if (bozuk.some(Boolean)) { $('#obsInfo').textContent = t(['Enlem −90 ile 90 arasında olmalı.', 'Boylam −180 ile 180 arasında olmalı.', 'Yükseklik −500 ile 9000 m arasında olmalı.'][bozuk.indexOf(true)]); return; }
    this.tracker.setObserver(o);
  }
  syncPassControls() {
    document.querySelectorAll('#passFilter [data-vis]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.vis === '1') === this.visOnly ? 'true' : 'false'));
    $('#passNotify').setAttribute('aria-pressed', this.tracker.notify ? 'true' : 'false');
  }
  // kamera düğmeleri; yuvarlak kamera düğmesi o anki görünümün simgesini taşır (uydu/asteroit odağında kamera simgesi)
  setCamButtons(mode) {
    let ic = 'camera';
    document.querySelectorAll('[data-skycam]').forEach((b) => { const on = b.dataset.skycam === mode; b.classList.toggle('on', on); if (on && b.dataset.ic) ic = b.dataset.ic; });
    const btn = document.querySelector('#skyControls .camdial-btn'), svg = btn && btn.querySelector('svg.camdial-ic');
    if (svg && btn.dataset.ic !== ic) { btn.dataset.ic = ic; svg.outerHTML = icon(ic, 'camdial-ic'); }
    btn && btn.classList.toggle('focus', ic === 'camera');
  }

  // ---------------------------------------------------------------- her kare (sık) : üst kart ve liste değerleri
  hud(t, ms) {
    const c = this.clock, live = c.isLive();
    $('#liveBadge').classList.toggle('off', !live);
    $('#liveBadge').lastChild.textContent = live ? 'CANLI' : c.paused ? 'DURAKLATILDI' : c.rate !== 1 ? `×${fmt(c.rate, 0)} HIZLI` : 'GEÇMİŞ/GELECEK';
    const d = new Date(ms);
    $('#skyLocal').textContent = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    $('#skyDate').textContent = d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#skyUtc').textContent = 'UTC ' + d.toISOString().slice(0, 19).replace('T', ' ');
    const off = ms - Date.now();
    $('#skyOffset').textContent = Math.abs(off) < 3000 ? '' : `gerçek zamandan ${off > 0 ? 'ileri' : 'geri'}: ${fmtDelta(Math.abs(off))}`;
    const o = this.tracker.observer, sunEl = P.lookAngles(o, P.eciToEcf(P.sunEci(ms), P.gmst(ms))).el;
    $('#skyObs').textContent = `${o.name} · ${fmt(o.lat, 3)}°, ${fmt(o.lon, 3)}°`;
    $('#skySun').textContent = `Güneş ${fmt(sunEl, 1)}° · ${sunEl > 0 ? 'gündüz' : sunEl > -6 ? 'sivil alacakaranlık' : sunEl > -12 ? 'denizci alacakaranlığı' : sunEl > -18 ? 'astronomik alacakaranlık' : 'gece'}`;
    const np = this.tracker.nextPass(true), el = $('#skyNext');
    if (np) {
      const tl = np.visFrom || np.rise.ms, dt = tl - Date.now();
      el.replaceChildren(mk('div', 'k', 'Sonraki görünür geçiş'), mk('b', null, np.name),
        mk('div', null, dt > 0 ? `${day(tl)} ${hm(tl)} · ${fmtDelta(dt)} sonra · en yüksek ${fmt(np.max.el, 0)}° ${P.compass(np.max.az)}` : `ŞİMDİ gökte · en yüksek ${fmt(np.max.el, 0)}° ${P.compass(np.max.az)}`));
    } else el.replaceChildren(mk('div', 'k', 'Sonraki görünür geçiş'), mk('div', null, UST_DURUM[this.tracker.passState()]));
    $('#skyCounts').textContent = `${fmt(this.sats.n || 0, 0)} uydu · ${fmt(this.asts.n || 0, 0)} asteroit`;
    if (performance.now() - this.lastList > 1000) { this.lastList = performance.now(); this.renderWatchValues(ms); }
  }

  // ---------------------------------------------------------------- Takip sekmesi
  // Sade düzen: konum kartı · takip listesi (boşken tek dokunuşla öneriler) · geçiş kartları (seçilen geçişin ayrıntısı ve gökyüzü
  // çizimi yalnız o kartın altında açılır). Hareket: basınca hafif küçülme (CSS), ayrıntı 200 ms ease-out ile açılır; azaltılmış
  // hareket tercihinde yalnız saydamlık.
  // ne: değişen bölüm (Tracker.changed); boşsa hepsi. Konum formu yalnız konum değişince yazılır: kullanıcı yazarken biten geçiş hesabı alanları ezmez
  render(ne = '') {
    if (!ne || ne === 'konum') this.renderObserver();
    if (ne !== 'gecis' && ne !== 'konum') this.renderWatch();
    if (ne === 'konum') this.renderWatchValues(this.clock.nowMs());
    if (ne !== 'iz') this.renderPasses();
  }
  renderObserver() {
    const o = this.tracker.observer, sel = $('#obsCity'), isCity = CITIES.some((c) => c.name === o.name);
    let cur = sel.querySelector('option[value="__cur"]');
    if (isCity) { if (cur) cur.remove(); sel.value = o.name; }
    else { if (!cur) { cur = mk('option'); cur.value = '__cur'; sel.prepend(cur); } cur.textContent = o.name; sel.value = '__cur'; }
    $('#obsCustom').hidden = !(this.customOpen || o.name === 'Özel konum');
    [o.lat, o.lon, Math.round((o.h || 0) * 1000)].forEach((v, k) => { const e = $(KONUM[k]); e.value = v; e.removeAttribute('aria-invalid'); });
    $('#obsInfo').textContent = `${fmt(Math.abs(o.lat), 3)}° ${ns(o.lat)} · ${fmt(Math.abs(o.lon), 3)}° ${ew(o.lon)} · ${fmt((o.h || 0) * 1000, 0)} m`;
  }
  renderWatch() {
    const T = this.tracker;
    // takip listesi
    const ul = $('#watchList'); ul.replaceChildren();
    $('#watchCount').textContent = T.watch.length ? String(T.watch.length) : '';
    if (!T.watch.length) {
      const li = mk('li', 'tk-empty');
      li.appendChild(mk('p', null, 'Henüz takip ettiğin uydu yok. Ara ya da bir uydunun kartındaki “Takibe al” ile ekle.'));
      const chips = mk('div', 'tk-chips');
      for (const [id, nm] of SUGGEST) {
        const b = mk('button', 'tk-chip'); b.type = 'button'; b.title = `${nm} (#${id}) takip listesine ekle`;
        b.innerHTML = '<i data-icon="plus"></i>'; const sp = mk('span', null, nm); sp.setAttribute('translate', 'no'); b.appendChild(sp);
        b.addEventListener('click', () => { if (T.add(id)) T.computePasses(true); });
        chips.appendChild(b);
      }
      li.appendChild(chips); applyIcons(li); ul.appendChild(li);
    }
    for (const id of T.watch) {
      const li = mk('li', 'witem'); li.dataset.id = id;
      const top = mk('div', 'wtop'), dot = mk('span', 'wdot'); dot.style.background = hex(T.colorOf(id));
      const nm = mk('b', 'wname', T.name(id)); nm.setAttribute('translate', 'no');
      const rm = mk('button', 'tk-x'); rm.type = 'button'; rm.title = 'Takip listesinden çıkar'; rm.setAttribute('aria-label', 'Takip listesinden çıkar');
      rm.innerHTML = '<i data-icon="x"></i>'; rm.addEventListener('click', () => T.remove(id));
      top.append(dot, nm, mk('span', 'k', `#${id}`), rm);
      const vals = mk('div', 'wvals'); vals.textContent = '…';
      const acts = mk('div', 'wacts');
      const btn = (label, title, fn, on) => { const b = mk('button', 'xs' + (on ? ' on' : ''), label); b.type = 'button'; b.title = title; b.addEventListener('click', fn); acts.appendChild(b); return b; };
      btn('İzle', 'Kamerayı uyduya kilitle', () => this.follow(id));
      btn('Gökte', 'Gözlemci kamerasıyla gökyüzünde uyduya bak', () => this.lookAt(id));
      btn('Yer izi', 'Yer izi ve kapsama dairesini aç/kapa', () => T.toggleTrack(id), T.trackOn.has(id)).setAttribute('aria-pressed', T.trackOn.has(id) ? 'true' : 'false');
      li.append(top, vals, acts); applyIcons(li); ul.appendChild(li);
    }
    this.renderWatchValues(this.clock.nowMs());
  }
  renderWatchValues(ms) {
    const T = this.tracker;
    document.querySelectorAll('#watchList .witem').forEach((li) => {
      const id = +li.dataset.id, s = T.state(id, ms), v = li.querySelector('.wvals'); if (!v) return;
      li.querySelector('.wname').textContent = T.name(id);                // liste veriden önce kurulmuş olabilir: ad katalog gelince yerleşir
      v.classList.toggle('msg', !s);                                      // açıklama metni sayı yazı tipiyle değil
      if (!s) { v.textContent = this.sats.byId ? 'Yörünge verisi yok (liste güncel değil ya da uydu artık aktif değil)' : 'veri bekleniyor…'; return; }
      const up = s.el > 0;
      v.replaceChildren(
        mk('span', 'tk-num', `${fmt(s.alt, 0)} km · ${fmt(s.speed, 2)} km/s`),
        mk('span', 'tag ' + (up ? 'up' : 'down'), up ? `Gökte ${fmt(s.el, 0)}° ${P.compass(s.az)}` : 'Ufkun altında'),
        mk('span', 'tag ' + (s.sunlit ? 'sun' : 'shadow'), s.sunlit ? 'Güneşte' : 'Gölgede'));
      v.title = `${fmt(Math.abs(s.lat), 1)}°${ns(s.lat)} ${fmt(Math.abs(s.lon), 1)}°${ew(s.lon)}`;
    });
  }
  renderPasses(animateKey = null) {
    const T = this.tracker, ul = $('#passList'), now = Date.now(); ul.replaceChildren();
    const all = T.passes.filter((p) => p.kind === 'sabit' || p.set.ms > now);
    const list = all.filter((p) => p.kind === 'sabit' || !this.visOnly || p.visible).slice(0, 40);
    if (!list.length) {
      const li = mk('li', 'tk-empty');
      const st = T.passState();
      if (st === 'bos') li.appendChild(mk('p', null, 'Geçişleri görmek için takip listesine uydu ekle.'));
      else if (st === 'veri') li.appendChild(mk('p', null, 'Uydu verisi bekleniyor…'));
      else if (st === 'hesap') li.appendChild(mk('p', null, 'Geçişler hesaplanıyor…'));
      else if (this.visOnly && all.length) {
        li.appendChild(mk('p', null, '3 gün içinde çıplak gözle görünen geçiş yok.'));
        const b = mk('button', 'xs', 'Tüm geçişleri göster'); b.type = 'button';
        b.addEventListener('click', () => { this.visOnly = false; this.syncPassControls(); this.renderPasses(); });
        li.appendChild(b);
      } else li.appendChild(mk('p', null, '3 gün içinde geçiş yok.'));
      ul.appendChild(li);
    }
    for (const p of list) {
      const li = mk('li', 'tk-pass'), dot = mk('span', 'wdot'); dot.style.background = hex(T.colorOf(p.id));
      const main = mk('span', 'tk-pmain'), nm = mk('b', null, p.name); nm.setAttribute('translate', 'no');
      if (p.kind === 'sabit') {                                          // yer sabit: geçiş yok, sürekli aynı yerde (ya da hiç görünmez)
        const row = mk('div', 'tk-prow static');
        main.append(nm, mk('span', 'tk-pmeta', p.always ? `sürekli gökte · ${fmt(p.el, 1)}° ${P.compass(p.az)}` : 'bu konumdan görünmez (yer sabit)'));
        row.append(dot, main); li.appendChild(row); ul.appendChild(li); continue;
      }
      const key = p.id + ':' + p.rise.ms, on = this.selPass === key;
      const row = mk('button', 'tk-prow'); row.type = 'button'; row.setAttribute('aria-expanded', on ? 'true' : 'false');
      main.append(nm, mk('span', 'tk-pmeta', `${day(p.rise.ms)} ${hm(p.rise.ms)} · en yüksek ${fmt(p.max.el, 0)}° · ${P.compass(p.rise.az)} → ${P.compass(p.set.az)}`));
      const badge = mk('span', 'tag ' + (p.visible ? 'vis' : p.kind === 'gölgede' ? 'shadow' : 'day'), p.visible ? 'Görünür' : p.kind === 'gölgede' ? 'Gölgede' : 'Gündüz');
      row.append(dot, main, badge);
      row.addEventListener('click', () => { this.selPass = on ? null : key; this.renderPasses(on ? null : key); });
      li.appendChild(row);
      if (on) {
        li.classList.add('on');
        const det = this.passDetail(p); li.appendChild(det);
        if (animateKey === key && !REDUCED()) det.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
      ul.appendChild(li);
    }
  }
  // seçilen geçişin ayrıntısı: zamanlar, görünürlük, gökyüzü çizimi ve "Geçişe git"
  passDetail(p) {
    const box = mk('div', 'tk-pdet'), dl = mk('dl', 'tk-dl');
    const row = (k, v) => dl.append(mk('dt', null, k), mk('dd', null, v));
    row('Doğuş', `${hm(p.rise.ms, true)} · ${P.compass(p.rise.az)} (${fmt(p.rise.az, 0)}°)`);
    row('En yüksek', `${hm(p.max.ms, true)} · ${fmt(p.max.el, 1)}° · ${P.compass(p.max.az)} · uzaklık ${fmt(p.max.range, 0)} km`);
    row('Batış', `${hm(p.set.ms, true)} · ${P.compass(p.set.az)} (${fmt(p.set.az, 0)}°)`);
    const sn = Math.round(p.duration); row('Süre', `${Math.floor(sn / 60)} ${UNIT.min} ${sn % 60} s`);
    const vis = mk('p', 'tk-vis' + (p.visible ? ' yes' : ''), p.visible ? `çıplak gözle görünür: ${hm(p.visFrom)}–${hm(p.visTo)} (uydu Güneş'te, gökyüzü karanlık)` : p.kind === 'gölgede' ? "uydu Dünya'nın gölgesinde (görünmez)" : 'gökyüzü aydınlık (gündüz ya da alacakaranlık)');
    const cv = mk('canvas', 'tk-sky'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Geçişin gökyüzündeki yolu');
    const go = mk('button', 'primary tk-go'); go.type = 'button'; go.innerHTML = '<i data-icon="telescope"></i>'; go.appendChild(mk('span', null, 'Gökte izle'));
    go.addEventListener('click', () => this.lookAt(p.id));                  // saat atlatılmaz (Canlı Gökyüzü hep gerçek zaman): ufkun altındaysa sonraki geçiş bildirilir
    const acik = mk('p', 'tk-acik', 'Orta: başucu, kenar: ufuk. Mavi: görünür, gri: gökyüzü aydınlık, noktalı: Dünya\'nın gölgesinde.');
    box.append(dl, vis, cv, acik, go); applyIcons(box);
    requestAnimationFrame(() => this.drawSky(p, cv));                  // boyut yerleşimden sonra belli olur
    return box;
  }
  // gökyüzü (kutup) çizimi: merkez başucu, kenar ufuk; K yukarıda, D sağda (harita gibi)
  drawSky(p, c) {
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h || !p) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 18;
    const XY = (az, el) => { const r = R * (90 - el) / 90, a = az * Math.PI / 180; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; };
    g.fillStyle = 'rgba(94, 231, 255, 0.035)'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.lineWidth = 1;
    for (const e of [0, 30, 60]) { g.strokeStyle = e ? '#1d2636' : '#2a3547'; g.beginPath(); g.arc(cx, cy, R * (90 - e) / 90, 0, 7); g.stroke(); }
    g.strokeStyle = '#1d2636';
    for (let a = 0; a < 360; a += 90) { const q = XY(a, 0); g.beginPath(); g.moveTo(cx, cy); g.lineTo(q[0], q[1]); g.stroke(); }
    g.fillStyle = '#8591a3'; g.font = '10.5px "Roboto Mono", ui-monospace, monospace'; const dolu = [];
    const yon = (az) => { const q = XY(az, -8), y = q[1] + 4, s = compass16(az), k = g.measureText(s).width / 2; g.fillText(s, q[0] - k, y); dolu.push([q[0] - k, y - 9, q[0] + k, y + 2]); };
    g.textAlign = 'left'; for (const az of [0, 90, 180, 270]) yon(az);
    // yol: görünür kısım parlak ve kalın, aydınlık gökyüzündeki kısım gri, gölgedeki kısım noktalı (yalnız renkle ayrılmaz; açıklaması çizimin altında)
    g.lineCap = 'round'; g.lineJoin = 'round';
    const tur = (q) => (q.vis ? 0 : q.sunlit ? 1 : 2), BIC = [['#5ee7ff', 2.5, []], ['#94a3b8', 1.75, []], ['#7c8aa0', 1.75, [0.5, 5]]];
    for (let k = 1; k < p.path.length;) {
      const u = tur(p.path[k]), [r, kal, kesik] = BIC[u]; g.strokeStyle = r; g.lineWidth = kal; g.setLineDash(kesik); g.beginPath(); g.moveTo(...XY(p.path[k - 1].az, Math.max(0, p.path[k - 1].el)));
      for (; k < p.path.length && tur(p.path[k]) === u; k++) g.lineTo(...XY(p.path[k].az, Math.max(0, p.path[k].el)));
      g.stroke();
    }
    g.setLineDash([]); g.lineWidth = 1;
    // noktalar yolun kendi örneğinde; yazılar birbirini, yön harflerini ve tuvalin kenarını örtmeyecek yere
    const dotAt = (ms, lbl, col, r) => { const q = p.path.reduce((best, x) => (Math.abs(x.ms - ms) < Math.abs(best.ms - ms) ? x : best), p.path[0]), [x, y] = XY(q.az, Math.max(0, q.el)), sag = [[x + 7, y - 6], [x + 7, y + 13]], sol = [[x - 7, y - 6, 1], [x - 7, y + 13, 1]];
      g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); dolu.push([x - r, y - r, x + r, y + r]); return () => { g.fillStyle = '#e2e8f0'; yazYer(g, lbl, [...(x > cx + R * 0.45 ? [...sol, ...sag] : [...sag, ...sol]), [x - 20, y - 18], [x - 20, y + 24]], dolu, w, h); }; };
    const yaz = [dotAt(p.max.ms, `${hm(p.max.ms)} · ${Math.round(p.max.el)}°`, '#5ee7ff', 4), dotAt(p.rise.ms, hm(p.rise.ms), '#8591a3', 3), dotAt(p.set.ms, hm(p.set.ms), '#8591a3', 3)]; yaz.forEach((f) => f());
    g.fillStyle = '#8591a3'; for (const e of [30, 60]) yazYer(g, `${e}°`, [0, 180, 90, 270].map((a) => { const q = XY(a, e); return [q[0] + 3, q[1] - 3]; }), dolu, w, h);
  }
}
function fmtDelta(ms) {
  const s = Math.round(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} ${UNIT.d} ${h} ${UNIT.h}` : h ? `${h} ${UNIT.h} ${m} ${UNIT.min}` : m ? `${m} ${UNIT.min}` : `${s % 60} s`;
}
