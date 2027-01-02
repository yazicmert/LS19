// Canlı Gökyüzü çalışma alanının arayüzü: gerçek saat, üst bilgi kartı, zaman denetimleri, Takip sekmesi (izleme listesi,
// gözlemci, yaklaşan geçişler, gökyüzü çizimi, bildirimler). Ay görevinin fizik motorundan tamamen bağımsızdır.
import * as P from './passes.js';
import { CITIES, gozlemciOku } from './tracker.js';
import { fmt, fmtEksi, yasMetni, ESKI_MS } from './format.js';
import { saat, gun, fark, tarih, dilimAdi } from './gecissaati.js';
import { $, mk, listeKur, aramaKutusu, odakKoru } from './uiutil.js';
import { applyIcons, icon } from './icons.js';
import { ns, ew, compass16, t, UNIT } from './i18n.js';
import { yerBul, koordinatOku } from './yerara.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
// takip listesi boşken tek dokunuşla eklenebilen uydular (NORAD, ad)
const SUGGEST = [[25544, 'ISS'], [48274, 'Tiangong'], [20580, 'Hubble']];
const REDUCED = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Canlı Gökyüzü'nün saati: gerçek zaman. performance.now() bilgisayar uyurken durabildiği için saat ondan sayılmaz (uyanınca gökyüzü geride kalıyordu)
export class SkyClock { nowMs() { return Date.now(); } }

// yerden çıplak gözle görülen gök cisimleri: efemeristeki sırası (ephem.js BODIES), ad, yarıçap (km; gezegenlerin diski ufukta önemsiz), renk
const GOK = [[0, 'Güneş', 695700, '#ffd166'], [4, 'Ay', 1737.4, '#d5dae3'], [1, 'Merkür', 0, '#9a9591'], [2, 'Venüs', 0, '#e8d8a8'], [5, 'Mars', 0, '#c1623f'], [6, 'Jüpiter', 0, '#d9b98a'], [7, 'Satürn', 0, '#e3cf9b']];
const KONUM = ['#obsLat', '#obsLon', '#obsH'], EN_YUKSEK_M = 9000;             // tracker.js gozlemciOku sınırı
// görünür geçiş yokken üst karttaki metin (Tracker.passState)
const UST_DURUM = { bos: 'takip listesi boş', veri: 'uydu verisi bekleniyor…', verihata: 'uydu verisi alınamadı; 10 dakikada bir yeniden denenir', hesap: 'hesaplanıyor…', yok: '3 gün içinde geçiş yok', gorunmez: '3 gün içinde çıplak gözle görünen geçiş yok', var: '3 gün içinde çıplak gözle görünen geçiş yok' };

export class SkyUI {
  // gokAni(ms): { M: ICRF -> ITRF, konum: (sıra) => (ms) => yer merkezli konum (ICRF, km) }; efemeris inmediyse null. gokBak(sıra): gökyüzünde o cisme bak
  constructor({ clock, tracker, sats, asts, setSkyCam, lookAt, follow, gokAni = () => null, gokBak, yereGit, yerSec }) {
    Object.assign(this, { clock, tracker, sats, asts, setSkyCam, lookAt, follow, gokAni, gokBak, yereGit });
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
        const m = p.coords.altitude, yuksek = m > EN_YUKSEK_M;                                       // uçakta: gözlemci yerde sayılır
        tracker.setObserver({ name: 'Konumum', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4), h: m == null || yuksek ? null : Math.max(0, m / 1000) });
        if (yuksek) this.toast(t('Konum alındı. Bildirilen yükseklik ({0} m) {1} m sınırının üstünde olduğu için kullanılmadı.', fmt(m, 0), fmt(EN_YUKSEK_M, 0)));
      }, (e) => { $('#obsGeo').disabled = false; this.toast('Konum alınamadı: ' + e.message); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
    });
    // başka bir yer: adıyla ara ya da Dünya'ya dokun
    this.yerKutu = aramaKutusu($('#obsAra'), $('#obsSonuc'), (q) => this.yerAra(q), 350);
    $('#obsHarita').addEventListener('click', () => yerSec(true));
    // yerden bakış: aynı düğme açar ve Dünya'ya döner
    $('#obsBak').addEventListener('click', () => { const ac = $('#obsBak').getAttribute('aria-pressed') !== 'true'; if (ac) this.paneliCek(); this.setSkyCam(ac ? 'OBS' : 'EARTH'); });
    this.gok = GOK.map(([i, ad, R, renk]) => {
      const li = mk('li', 'tk-pass'), b = mk('button', 'tk-prow'), dot = mk('span', 'wdot'), main = mk('span', 'tk-pmain'), meta = mk('span', 'tk-pmeta'); b.type = 'button'; dot.style.background = renk;
      main.append(mk('b', null, ad), meta); b.append(dot, main); li.appendChild(b); b.addEventListener('click', () => { this.paneliCek(); this.gokBak(i); });
      return { i, ad, R, li, b, meta, ufuk: null };
    });
    $('#gokList ul').append(...this.gok.map((g) => g.li));
    $('#gokList').addEventListener('toggle', () => this.renderGok(this.clock.nowMs()));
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
    const R = q && L.search ? L.search(q) : [];
    if (q && !R.length) { listeKur(ul, [{ li: mk('li', 'dim', L.aramaNotu()) }]); return; }
    listeKur(ul, R.map((i) => {
      const id = +L.ids[i], have = T.has(id), li = mk('li', have ? 'dim' : ''), nm = mk('span', 'tk-rname', L.names[i]); nm.setAttribute('translate', 'no');
      li.append(nm, mk('span', 'k', have ? 'listede' : `#${id}`));
      return { li, sec: have ? null : () => { if (T.add(id)) { this.kutu.bitti(); T.computePasses(true); } } };
    }));
  }
  // yer adı ya da "41,01 28,97" gibi koordinat; seçilince görünüm oraya geçer
  async yerAra(q) {
    const ul = $('#obsSonuc'), no = this.yerNo = (this.yerNo || 0) + 1, bilgi = (m) => listeKur(ul, [{ li: mk('li', 'dim', m) }]);
    q = q.trim(); if (q.length < 2) { ul.replaceChildren(); return; }
    if (!koordinatOku(q)) bilgi('Aranıyor…');
    let L; try { L = await yerBul(q); } catch (e) { if (no === this.yerNo) bilgi('Yer araması şu an yapılamıyor; haritadan seçebilirsin.'); return; }
    if (no !== this.yerNo) return;
    if (!L.length) { bilgi('Bu adla bir yer bulunamadı.'); return; }
    listeKur(ul, L.map((y) => {
      const li = mk('li'), ad = mk('span', 'tk-rname', y.name); ad.setAttribute('translate', 'no');
      const ek = mk('span', 'k', y.ek || `${fmt(y.lat, 2)}°, ${fmt(y.lon, 2)}°`); ek.setAttribute('translate', 'no'); li.append(ad, ek);
      return { li, sec: () => { this.yerNo++; this.yerKutu.bitti(); this.customOpen = false; this.paneliCek(); this.yereGit(y); } };
    }));
  }
  // özel konum formu tek yerde okunur ve doğrulanır; geçersizken eski konum geçerli kalır, neden yazılır
  konumOku() {
    const v = KONUM.map((id) => $(id).value.trim()), h = v[2] === '' ? null : +v[2] / 1000, o = { name: 'Özel konum', lat: v[0], lon: v[1], h };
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
    $('#obsBak').setAttribute('aria-pressed', mode === 'OBS' ? 'true' : 'false');
  }

  // ---------------------------------------------------------------- her kare (sık) : üst kart ve liste değerleri
  hud(ms) {
    const d = new Date(ms), o = this.tracker.observer;                       // saat gözlemcinin diliminde: altındaki gündüz/gece ve geçiş saatleriyle aynı
    $('#skyLocal').textContent = saat(ms, o, true);
    $('#skyDate').textContent = `${tarih(ms, o, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${fark(ms, o)}`; $('#skyDate').title = dilimAdi(o, ms);
    $('#skyUtc').textContent = 'UTC ' + d.toISOString().slice(0, 19).replace('T', ' ');
    const sunEl = P.lookAngles(o, P.eciToEcf(P.sunEci(ms), P.gmst(ms))).el;
    $('#skyObs').textContent = `${o.name} · ${fmt(o.lat, 3)}°, ${fmt(o.lon, 3)}°`;
    $('#skySun').textContent = `Güneş ${fmtEksi(sunEl, 1)}° · ${sunEl > -0.833 ? 'gündüz' : sunEl > -6 ? 'sivil alacakaranlık' : sunEl > -12 ? 'denizci alacakaranlığı' : sunEl > -18 ? 'astronomik alacakaranlık' : 'gece'}`;
    const np = this.tracker.nextPass(true), el = $('#skyNext');
    if (np) {
      const tl = np.visFrom || np.rise.ms, dt = tl - Date.now();
      el.replaceChildren(mk('div', 'k', 'Sonraki görünür geçiş'), mk('b', null, np.name),
        mk('div', null, dt > 0 ? t('{0} {1} ({2}) · {3} sonra · en yüksek {4}° {5}', gun(tl, o), saat(tl, o), fark(tl, o), fmtDelta(dt), fmt(np.max.el, 0), P.compass(np.max.az)) : t('ŞİMDİ görünür · bitiş {0} ({1}) · en yüksek {2}° {3}', saat(np.visTo, o), fark(tl, o), fmt(np.max.el, 0), P.compass(np.max.az))),
        ...(this.sats.yasMs() > ESKI_MS ? [mk('div', 'veri-eski', `Yörünge verisi ${yasMetni(this.sats.yasMs())} önce alındı; geçiş saatleri kayabilir.`)] : []));
    } else el.replaceChildren(mk('div', 'k', 'Sonraki görünür geçiş'), mk('div', null, UST_DURUM[this.gecisDurumu()]));
    const nu = this.sats.n ? fmt(this.sats.n, 0) : '—', na = this.asts.n ? fmt(this.asts.n, 0) : '—';                       // inmeyen katman 0 değil —
    $('#skyCounts').textContent = (this.asts.n && this.asts.kumeHatasi() ? `${nu} uydu · ${na} asteroit (eksik)` : `${nu} uydu · ${na} asteroit`) + (this.sats.eski ? ' · ' + t('uydu listesi {0} önce alındı', yasMetni(this.sats.yasMs())) : '');
    if (performance.now() - this.lastList > 1000) { this.lastList = performance.now(); this.renderWatchValues(ms); this.renderGok(ms); }
  }
  // telefonda açık panel gökyüzünü örter: bakınca kapanır
  paneliCek() { if (matchMedia('(max-width: 760px)').matches) $('#skyPanel').classList.remove('open'); }
  // Güneş, Ay ve gezegenler: ufkun üstündekiler özet satırında; liste açıkken yönleri ve sonraki doğuş ya da batış
  renderGok(ms) {
    const kok = $('#gokList'), o = this.tracker.observer, an = this.gokAni(ms); if (!an) return;
    if (this.gokO !== o) { this.gokO = o; for (const g of this.gok) g.ufuk = null; }
    const ust = [];
    for (const g of this.gok) {
      const yon = P.gokYonu(an.konum(g.i), an.M, ms, o);
      if (!g.ufuk || ms >= (g.ufuk.ms ?? g.ufuk.son)) g.ufuk = { ...P.sonrakiUfuk(yon, g.R, ms), son: ms + 3600e3 };        // olay anı bir kez hesaplanır, geçince yenilenir
      const { ustte, ms: olay } = g.ufuk; if (ustte) ust.push(t(g.ad));
      if (!kok.open) continue;
      const y = yon(ms), ne = olay == null ? (ustte ? t('batmıyor') : t('doğmuyor')) : t(ustte ? 'batış {0}' : 'doğuş {0}', saat(olay, o));
      const m = `${ustte ? `${fmt(Math.max(0, y.el), 0)}° ${P.compass(y.az)}` : t('ufkun altında')} · ${ne}`; if (g.m !== m) g.meta.textContent = g.m = m;
      g.b.disabled = !ustte;
    }
    const s = ust.length ? t('Ufkun üstünde: {0}', ust.join(', ')) : t('Güneş, Ay ve gezegenler ufkun altında'), oz = kok.querySelector('summary');
    if (oz.textContent !== s) oz.textContent = s; kok.hidden = false;
  }

  // Tracker.passState; uydu listesi alınamadıysa 'veri' (bekleniyor) yerine 'verihata'
  gecisDurumu() { const s = this.tracker.passState(); return s === 'veri' && this.sats.hata ? 'verihata' : s; }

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
    $('#obsInfo').textContent = `${fmt(Math.abs(o.lat), 2)}° ${ns(o.lat)} · ${fmt(Math.abs(o.lon), 2)}° ${ew(o.lon)} · ${fmt((o.h || 0) * 1000, 0)} m`;
  }
  renderWatch() { odakKoru($('#watchList'), () => this.takipYaz()); }
  takipYaz() {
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
      btn('Gökte', 'Gözlemci kamerasıyla gökyüzünde uyduya bak', () => { this.paneliCek(); this.lookAt(id); });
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
  renderPasses(animateKey = null) { odakKoru($('#passList'), () => this.gecisYaz(animateKey)); }
  gecisYaz(animateKey) {
    const T = this.tracker, ul = $('#passList'), now = Date.now(); ul.replaceChildren();
    $('#passZone').textContent = t('Saatler: {0}', dilimAdi(T.observer));
    const all = T.passes.filter((p) => p.kind === 'sabit' || p.set.ms > now);
    const list = all.filter((p) => p.kind === 'sabit' || !this.visOnly || p.visible).slice(0, 40);
    if (!list.length) ul.appendChild(this.gecisYok(all));
    for (const p of list) ul.appendChild(this.gecisSatiri(p, animateKey));
  }
  // listede geçiş yokken nedeni
  gecisYok(all) {
    const li = mk('li', 'tk-empty');
    const st = this.gecisDurumu();
    if (st === 'bos') li.appendChild(mk('p', null, 'Geçişleri görmek için takip listesine uydu ekle.'));
    else if (st === 'veri') li.appendChild(mk('p', null, 'Uydu verisi bekleniyor…'));
    else if (st === 'verihata') li.appendChild(mk('p', null, this.sats.aramaNotu()));
    else if (st === 'hesap') li.appendChild(mk('p', null, 'Geçişler hesaplanıyor…'));
    else if (this.visOnly && all.length) {
      li.appendChild(mk('p', null, '3 gün içinde çıplak gözle görünen geçiş yok.'));
      const b = mk('button', 'xs', 'Tüm geçişleri göster'); b.type = 'button';
      b.addEventListener('click', () => { this.visOnly = false; this.syncPassControls(); this.renderPasses(); });
      li.appendChild(b);
    } else li.appendChild(mk('p', null, '3 gün içinde geçiş yok.'));
    return li;
  }
  // listenin bir satırı; seçiliyse ayrıntısıyla
  gecisSatiri(p, animateKey) {
    const T = this.tracker, hm = (ms) => saat(ms, T.observer);
    const li = mk('li', 'tk-pass'), dot = mk('span', 'wdot'); dot.style.background = hex(T.colorOf(p.id)); li.dataset.id = p.id + (p.set ? '-' + Math.round(p.set.ms / 60000) : '');
    const main = mk('span', 'tk-pmain'), nm = mk('b', null, p.name); nm.setAttribute('translate', 'no');
    if (p.kind === 'sabit') {                                          // yer sabit: geçiş yok, sürekli aynı yerde (ya da hiç görünmez)
      const row = mk('div', 'tk-prow static');
      main.append(nm, mk('span', 'tk-pmeta', p.always ? `sürekli gökte · ${fmt(p.el, 1)}° ${P.compass(p.az)}` : 'bu konumdan görünmez (yer sabit)'));
      row.append(dot, main); li.appendChild(row); return li;
    }
    const key = { id: p.id, ms: p.set.ms }, on = !!this.selPass && this.selPass.id === p.id && Math.abs(this.selPass.ms - p.set.ms) < 5000;       // batış her hesapta saniyenin altında oynar
    const row = mk('button', 'tk-prow'); row.type = 'button'; row.setAttribute('aria-expanded', on ? 'true' : 'false');
    main.append(nm, mk('span', 'tk-pmeta', p.onceden ? t('önceden beri gökte · batış {0} {1} · en yüksek {2}° · {3}', gun(p.set.ms, T.observer), hm(p.set.ms), fmt(p.max.el, 0), P.compass(p.set.az))
      : `${gun(p.rise.ms, T.observer)} ${hm(p.rise.ms)} · en yüksek ${fmt(p.max.el, 0)}° · ${P.compass(p.rise.az)} → ${P.compass(p.set.az)}`));
    const badge = mk('span', 'tag ' + (p.visible ? 'vis' : p.kind === 'gölgede' ? 'shadow' : 'day'), p.visible ? 'Görünür' : p.kind === 'gölgede' ? 'Gölgede' : p.kind === 'uzak' ? 'Sönük' : p.kind === 'belirsiz' ? 'Bilinmiyor' : 'Gündüz');
    row.append(dot, main, badge);
    row.addEventListener('click', () => { this.selPass = on ? null : key; this.renderPasses(on ? null : key); });
    li.appendChild(row);
    if (on) {
      li.classList.add('on');
      const det = this.passDetail(p); li.appendChild(det);
      if (animateKey && !REDUCED()) det.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
    return li;
  }
  // seçilen geçişin ayrıntısı: zamanlar, görünürlük, gökyüzü çizimi ve "Geçişe git"
  passDetail(p) {
    const o = this.tracker.observer, hm = (ms, sn) => saat(ms, o, sn), box = mk('div', 'tk-pdet'), dl = mk('dl', 'tk-dl');
    const row = (k, v) => dl.append(mk('dt', null, k), mk('dd', null, v));
    row('Doğuş', p.onceden ? 'önceden beri gökte' : `${hm(p.rise.ms, true)} · ${P.compass(p.rise.az)} (${fmt(p.rise.az, 0)}°)`);
    row('En yüksek', `${hm(p.max.ms, true)} · ${fmt(p.max.el, 1)}° · ${P.compass(p.max.az)} · uzaklık ${fmt(p.max.range, 0)} km`);
    row('Batış', `${hm(p.set.ms, true)} · ${P.compass(p.set.az)} (${fmt(p.set.az, 0)}°)`);
    const sn = Math.round(p.duration);
    if (!p.onceden) row('Süre', `${Math.floor(sn / 60)} ${UNIT.min} ${sn % 60} s`);
    const ust = !p.visFrom ? '' : `${hm(p.visFrom)}–${hm(p.visTo)}`, kd = p.kadir == null ? '' : fmtEksi(p.kadir, 0);
    const vis = mk('p', 'tk-vis' + (p.visible ? ' yes' : ''), p.visible ? (kd ? t("çıplak gözle görünür: {0} (uydu Güneş'te, gökyüzü karanlık). Tahmini en yüksek parlaklık yaklaşık {1} kadir", ust, kd) : t("çıplak gözle görünür: {0} (uydu Güneş'te, gökyüzü karanlık)", ust))
      : p.kind === 'belirsiz' ? t("Güneş'te ve gökyüzü karanlık: {0}. Boyutu kayıtlı olmadığı için çıplak gözle görünüp görünmeyeceği bilinmiyor", ust)
      : p.kind === 'gölgede' ? "uydu Dünya'nın gölgesinde (görünmez)" : p.kind === 'uzak' ? (kd ? t('çıplak göz için sönük: tahmini en yüksek parlaklık yaklaşık {0} kadir (sınır 6)', kd) : 'uydu çıplak gözle seçilemeyecek kadar uzakta') : 'gökyüzü aydınlık (gündüz ya da alacakaranlık)');
    if (p.visible) vis.title = 'Parlaklık bir kestirimdir: uydunun yayımlanmış ortalamasından ya da boyutundan, uzaklık ve Güneş açısıyla hesaplanır; 1–2 kadir yanılabilir.';
    const cv = mk('canvas', 'tk-sky'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Geçişin gökyüzündeki yolu');
    const go = mk('button', 'primary tk-go'); go.type = 'button'; go.innerHTML = '<i data-icon="telescope"></i>'; go.appendChild(mk('span', null, 'Gökte izle'));
    go.addEventListener('click', () => { this.paneliCek(); this.lookAt(p.id); });                  // saat atlatılmaz (Canlı Gökyüzü hep gerçek zaman): ufkun altındaysa sonraki geçiş bildirilir
    const acik = mk('p', 'tk-key'); for (const [c, ad] of [['#5ee7ff', 'görünür'], ['#94a3b8', "Güneş'te"], ['', 'gölgede']]) { const s = mk('span', null, ad), i = mk('i', c ? '' : 'nokta'); i.style.background = c; s.prepend(i); acik.append(s); }
    acik.append(mk('span', null, 'kuzey yukarıda, doğu sağda'), mk('span', null, t('saatler: {0}', dilimAdi(o, p.rise.ms))));
    box.append(dl, vis, cv, acik, go); applyIcons(box);
    new ResizeObserver(() => this.drawSky(p, cv)).observe(cv);              // boyut yerleşimden sonra belli olur; gizli sekmede kurulan tuval görününce çizilir
    return box;
  }
  // gökyüzü (kutup) çizimi: merkez başucu, kenar ufuk; K yukarıda, D sağda (harita gibi)
  drawSky(p, c) {
    const hm = (ms) => saat(ms, this.tracker.observer);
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
    g.fillStyle = '#8591a3'; g.font = '10.5px "Roboto Mono", ui-monospace, monospace'; g.textAlign = 'center';
    for (const az of [0, 90, 180, 270]) { const q = XY(az, -8); g.fillText(compass16(az), q[0], q[1] + 4); }
    g.textAlign = 'left'; g.fillText('30°', cx + 3, cy - R * 60 / 90 - 3); g.fillText('60°', cx + 3, cy - R * 30 / 90 - 3);
    // yol: görünür kısım parlak ve kalın, Güneş'teki gündüz kısmı gri, gölgedeki kısım noktalı (yalnız renkle ayrılmaz)
    g.lineCap = 'round';
    for (let k = 1; k < p.path.length; k++) {
      const a = p.path[k - 1], b = p.path[k], A = XY(a.az, Math.max(0, a.el)), B = XY(b.az, Math.max(0, b.el));
      g.strokeStyle = b.vis && p.visible ? '#5ee7ff' : b.sunlit ? '#94a3b8' : '#7c8ba1'; g.lineWidth = b.vis && p.visible ? 2.5 : 1.75; g.setLineDash(b.sunlit ? [] : [0.01, 3.5]);
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    }
    g.setLineDash([]);
    const dotAt = (ms, lbl, col, r) => { const q = p.path.reduce((best, x) => (Math.abs(x.ms - ms) < Math.abs(best.ms - ms) ? x : best), p.path[0]); const [x, y] = XY(q.az, Math.max(0, q.el));
      g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); return { x, y, lbl, w: g.measureText(lbl).width }; };
    const uclar = p.onceden ? [] : [dotAt(p.rise.ms, hm(p.rise.ms), '#8591a3', 3)], bat = dotAt(p.set.ms, hm(p.set.ms), '#8591a3', 3), tepe = dotAt(p.max.ms, `${hm(p.max.ms)} · ${Math.round(p.max.el)}°`, '#5ee7ff', 4);
    const yazi = [0, 90, 180, 270].map((az) => { const q = XY(az, -8), b = g.measureText(compass16(az)).width; return [q[0] - b / 2, q[1] - 5, b, 10]; }).concat([60, 30].map((r) => [cx + 3, cy - (R * r) / 90 - 12, 20, 10]), p.path.map((q) => { const [x, y] = XY(q.az, Math.max(0, q.el)); return [x - 2, y - 2, 4, 4]; }));       // etiket yolun da üstüne binmesin
    g.fillStyle = '#e2e8f0'; g.textAlign = 'left';
    for (const e of etiketYerlestir([tepe, ...uclar, bat], w, h, yazi)) g.fillText(e.lbl, e.lx, e.ly);
  }
}
// Gökyüzü çiziminin saat etiketleri: her biri noktasının çevresindeki yerlerden, çizimin içinde kalan ve önce yerleşenlerle (yönler, yol, noktalar, öteki etiketler)
// en az çakışana konur. Sıra önceliktir: en yüksek nokta önce. e: { x, y, w } nokta ve yazı genişliği → lx, ly: yazının sol alt köşesi
const YAZI_Y = 11;
export function etiketYerlestir(L, w, h, dolu = []) {
  const kutular = [...dolu, ...L.map((e) => [e.x - 4, e.y - 4, 8, 8])], ort = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  return L.map((e) => {
    let en = null;
    for (const dy of [-6, 14, -18, 26, 4]) for (const sag of e.x > w / 2 ? [0, 1, 0.5] : [1, 0, 0.5]) {
      if (dy === 4 && sag === 0.5) continue;
      const x0 = sag === 0.5 ? e.x - e.w / 2 : sag ? e.x + 7 : e.x - 7 - e.w, lx = Math.max(2, Math.min(w - 2 - e.w, x0)), ly = Math.max(YAZI_Y, Math.min(h - 3, e.y + dy)), k = [lx - 1, ly - YAZI_Y + 1, e.w + 2, YAZI_Y + 2];
      const c = kutular.reduce((s, b) => s + ort(k, b), 0) + 0.2 * (Math.abs(lx - x0) + Math.abs(ly - e.y - dy)) + 0.01 * Math.abs(dy);
      if (!en || c < en.c) en = { c, k, lx, ly };
    }
    kutular.push(en.k); return { ...e, lx: en.lx, ly: en.ly };
  });
}
function fmtDelta(ms) {
  const s = Math.round(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} ${UNIT.d} ${h} ${UNIT.h}` : h ? `${h} ${UNIT.h} ${m} ${UNIT.min}` : m ? `${m} ${UNIT.min}` : `${s % 60} s`;
}
