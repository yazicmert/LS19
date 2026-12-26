// Asteroit arayüzü: katalog sekmesi ve bilgi kartı satırları. Saptırma denemeleri Laboratuvar'dadır (deflectui.js); buradan yalnız oraya geçilir.
import { AU } from './deflect.js';
import { AST_GROUPS } from './asteroids.js';
import { fmt, fmtEksi, yasMetni, eskiMi } from './format.js';
import { jplTarih } from './gecissaati.js';
import { sig, LD, sizeText, kaynakAdi, distText as dist } from './labtext.js';
import { $, mk, aramaKutusu, listeKur } from './uiutil.js';
import { LOC, UNIT, t } from './i18n.js';

// katalog kümelerinin adları (sunucunun Türkçe "aciklama" alanı yerine: arayüz dilinde gösterilsin)
const SET_NAMES = { neo: "Dünya'ya yakın asteroitler (tümü)", mb: 'Ana kuşak (H < 13,5) + Jüpiter Truvalıları (H < 13)' };
export class AstUI {
  // openLab(i, opts): Laboratuvar çalışma alanında saptırma deneyini bu asteroitle açar (app.js)
  constructor({ world, asts, getT, focusOn, setCam, ui, openLab }) {
    Object.assign(this, { world, asts, getT, focusOn, setCam, ui });
    this.deflect = null; this.impact = null; this.openLabCb = openLab;    // deflect: DeflectUI, impact: ImpactUI (app.js kurar); katalog ya da Sentry değişince ikisine de bildirilir
    // katalog sekmesi
    $('#chkAst').addEventListener('change', (e) => { asts.enabled = e.target.checked; });
    this.kutu = aramaKutusu($('#astSearch'), $('#astResults'), (q) => this.search(q));
    asts.onChange = () => { this.renderCatalog(); if (this.deflect) this.deflect.onCatalog(); if (this.impact) this.impact.refreshAst(); if (this.ui.pick && this.ui.pick.kind === 'ast') this.ui.renderPick(this.getT()); };
    this.renderCatalog();
  }
  openLab(i, opts) { if (this.openLabCb) this.openLabCb(i, opts); }
  update(eye) {
    if (this.deflect) this.deflect.update(eye);
    // kamera bir asteroidi izlerken seçim değişti ya da kalktı: odak yeni seçime geçer, seçim yoksa Güneş sistemi görünümüne döner
    const A = this.asts, c = this.world.cam, f = c.mode === 'FOCUS' && c.focus;
    if (eye && f && f.kind === 'ast' && f.des && A.C && f.des !== A.C.des[A.sel]) { if (A.sel >= 0) this.follow(A.sel); else this.setCam('SOLAR'); }
  }              // 3B saptırma yolları (kare başına)

  // ---------------------------------------------------------------- katalog
  renderCatalog() {
    const A = this.asts, st = $('#astStatus'); st.replaceChildren();
    const line = (t, uyari) => st.appendChild(mk('div', uyari ? 'veri-eski' : null, t));
    // her küme kendi satırında: inmeyen küme adıyla söylenir, sayısı 0 yazılmaz
    const kumeSatiri = (k, ad, v, an) => { const x = A.kume(k);
      if (v) line(v, eskiMi(an, true)); else if (!x.hata) line(`${t(ad)}: alınıyor…`);
      if (x.hata) line(v ? `${t(ad)}: yenilenemedi; eldeki veri gösteriliyor, 10 dakikada bir yeniden denenir.` : `${t(ad)}: alınamadı; 10 dakikada bir yeniden denenir.`, true); };
    if (A.n > 0) {
      line(`${fmt(A.n, 0)} asteroit · kaynak: JPL SBDB${A.sentry.size ? ` · Sentry risk listesi ${fmt(A.sentry.size, 0)}` : ''}`);
      for (const k of ['neo', 'mb']) kumeSatiri(k, SET_NAMES[k], A.sets[k] && `${t(SET_NAMES[k])}: ${fmt(A.sets[k].n, 0)} (alındı ${new Date(A.sets[k].t).toLocaleString(LOC, { dateStyle: 'short', timeStyle: 'short' })})`, A.sets[k] && A.sets[k].t);
      if (!A.sentry.size || A.sentryHata || eskiMi(A.sentryT, true)) kumeSatiri('sentry', 'Sentry risk listesi', A.sentry.size ? `${t('Sentry risk listesi')}: ${fmt(A.sentry.size, 0)} (alındı ${new Date(A.sentryT).toLocaleString(LOC, { dateStyle: 'short', timeStyle: 'short' })})` : '', A.sentryT);
      if (A.nearCount != null && A.kume('neo').var) line(`Şu an Dünya'nın 0,05 AB (≈19 Ay uzaklığı) içinde: ${fmt(A.nearCount, 0)} asteroit. Güneş sistemi kamerası dışındaki görünümlerde yalnız bunlar çizilir.`);
      const b = mk('button', 'sm', 'Tümünü Güneş sistemi görünümünde göster');
      b.addEventListener('click', () => { this.setCam('SOLAR'); Object.assign(this.world.cam, { dist: 8.5e8, el: 1.05 }); });
      const row = mk('div', 'daterow'); row.appendChild(b); st.appendChild(row);
    } else line(A.info.status);
    const ul = $('#astGroups'); ul.replaceChildren();
    if (A.counts) AST_GROUPS.forEach((g, i) => {
      const li = mk('li'), cb = mk('input'); cb.type = 'checkbox'; cb.checked = !!A.mask[i]; cb.addEventListener('change', () => A.setMask(i, cb.checked));
      const sw = mk('span', 'sw'); sw.style.background = '#' + g.color.toString(16).padStart(6, '0');
      const et = mk('label'); et.append(cb, sw, mk('span', null, g.name)); const ek = A.grupEksik(i); li.append(et, mk('span', 'v', !ek ? fmt(A.counts[i], 0) : ek === 'hata' ? 'alınamadı' : '…')); ul.appendChild(li);
    });
    const sel = $('#astSel'); sel.replaceChildren();
    if (A.sel >= 0) {
      const b = mk('b', null, A.label(A.sel)); sel.appendChild(b);
      const bt = mk('div', 'daterow');
      const f = mk('button', 'sm', 'Kamerayla izle'); f.addEventListener('click', () => this.follow(A.sel));
      const d = mk('button', 'sm', 'Laboratuvarda dene'); d.addEventListener('click', () => this.openLab(A.sel));
      const x = mk('button', 'sm', 'Seçimi kaldır'); x.addEventListener('click', () => { A.select(-1); $('#astSearch').value = ''; });
      bt.append(f, d, x); sel.appendChild(bt);
    }
  }
  renderUpdater(U) { for (const id of ['#updStatus', '#updStatus2']) { const el = $(id); if (!el) continue; el.replaceChildren(...U.text().map((t) => mk('div', null, t))); } }
  // sonuçlar kalıcı adla (des) bağlanır: liste açıkken katalog yenilenirse sıra numaraları kayar
  search(q) {
    const A = this.asts, sira = (des) => (A.index ? A.index.get(des) : undefined);
    const L = q ? A.search(q) : [], eksik = !A.kume('neo').var || !A.kume('mb').var;
    listeKur($('#astResults'), [...L.map((i) => { const des = A.C.des[i];
      return { li: mk('li', null, `${A.label(i)} · ${A.C.cls[i]}${A.C.pha[i] ? ' · PHA' : ''}`), sec: () => { const k = sira(des); if (k != null) { A.select(k); this.kutu.bitti(A.label(k)); } } }; }), ...(q && (!L.length || eksik) ? [{ li: mk('li', 'dim', A.aramaNotu()) }] : [])]);
  }
  follow(i) {
    const A = this.asts; A.select(i);
    const R = (A.diam(i) || 0.1) / 2;
    this.focusOn({ kind: 'ast', des: A.C.des[i], fn: (t) => A.selPos(t), R }, Math.max(8 * R, 30));
    // Güneş'in aydınlattığı yandan bak (ekliptik tabanlı odak çerçevesi)
    const [r] = A.helio(i, this.getT()), n = Math.hypot(...r), d = r.map((x) => -x / n);
    const B1 = [0, 0.9174820621, 0.3977771559], B2 = [0, -0.3977771559, 0.9174820621];
    const az = Math.atan2(d[1] * B1[1] + d[2] * B1[2], d[0]), el = Math.asin(d[1] * B2[1] + d[2] * B2[2]);
    Object.assign(this.world.cam, { az: az + 0.7, el: Math.max(-1.2, Math.min(1.2, el + 0.25)) });
  }

  // ---------------------------------------------------------------- bilgi kartı
  card(d) {
    const rows = [];
    rows.push(['Grup', d.group], ['Sınıf', d.cls]);
    rows.push(['Mutlak parlaklık H', fmt(d.H, 2)], ['Çap', d.D > 0 ? d.Dmeas ? `${sig(d.D, 3)} km (ölçülmüş)` : `${sizeText(d.D)} ${d.alb ? '(H ve albedodan tahmini)' : '(H’den tahmini, albedo 0,14 varsayıldı)'}` : '—']);
    if (d.alb) rows.push(['Albedo', fmt(d.alb, 3)]);
    if (d.rot) rows.push(['Dönme periyodu', `${sig(d.rot, 4)} ${UNIT.h}`]);
    if (d.spec) rows.push(['Tayf türü', d.spec]);
    rows.push(['a / e / i', `${fmt(d.a, 4)} ${UNIT.au} / ${fmt(d.e, 4)} / ${fmt(d.inc, 2)}°`], ['Günberi / günöte', `${fmt(d.q, 4)} / ${fmt(d.Q, 4)} ${UNIT.au}`],
      ['Yörünge periyodu', d.P > 2 ? `${fmt(d.P, 2)} yıl` : `${fmt(d.P * 365.25, 1)} gün`],
      ['Dünya MOID', d.moid != null ? `${fmt(d.moid, 5)} ${UNIT.au} (${sig(d.moid * AU / LD, 3)} ${UNIT.ld})` : '—'],
      ["Güneş'e uzaklık", `${fmt(d.dSun, 4)} ${UNIT.au}`], ["Dünya'ya uzaklık", dist(d.dEarth)], ['Güneş merkezli hız', `${fmt(d.v, 2)} km/s`]);
    if (d.nextCa) rows.push(['Sonraki yakın geçiş (JPL)', `${jplTarih(d.nextCa.cd)} TDB · ${dist(d.nextCa.dist)}`]);
    if (d.sentry) rows.push(['Sentry çarpma olasılığı', `${sig(d.sentry.ip, 2)} (${d.sentry.range}, Palermo ${fmtEksi(d.sentry.ps, 2)})`]);
    if (d.discovery) rows.push(['Keşif', d.discovery]);
    const u = uRunout(d.cc);
    rows.push(['Yörünge belirsizliği (U)', u ? `${d.cc} (0 en iyi, 9 en kötü) · ortalama anomali belirsizliği ${u} / 10 yıl` : `${d.cc ?? '—'} (0 en iyi, 9 en kötü)`],
      ['Gözlem yayı', d.arc ? `${fmt(d.arc, 0)} gün` : '—'],
      ['Öğelerin yaşı', d.nbAgeDays != null ? `${fmt(d.epochAgeDays, 0)} gün (JPL dönemi ${fmt(d.nbAgeDays, 0)} gün önce; N-cisim tümlemesiyle taşındı)` : `${fmt(d.epochAgeDays, 0)} gün (JPL SBDB)`]);
    if (+d.cc >= 7) rows.push(['Konum uyarısı', 'Yörünge zayıf belirlenmiş (az gözlem ya da kayıp cisim): gösterilen konum JPL nominal yörüngesidir, gerçek konum gökyüzünde derecelerce farklı olabilir']);
    if (d.shape) {
      const sh = d.shape, yon = sh.yontem === 'uzay' ? ['Uzay aracı görüntüleme', 'Çok yüksek: yüzey ayrıntıları (krater, kaya) çözülmüş'] : sh.yontem === 'radar' && sh.req_km > 20 ? ['Radar ve uyarlamalı optik', 'Orta: kilometre ölçeğinde genel biçim (büyük çukurlar dahil)'] : sh.yontem === 'radar' ? ['Radar görüntüleme', 'Yüksek: onlarca metre ayrıntı, çukurlar dahil'] :
        ['Işık eğrisi tersine çevirme', sh.nonconvex ? 'Orta: dışbükey olmayan model, ince yüzey ayrıntısı yok' : 'Düşük: dışbükey şekil, çukur ve yüzey ayrıntısı yok (boyut, dönme ve genel biçim güvenilir)'];
      rows.push(['Şekil yöntemi', yon[0]], ['Şekil doğruluğu', yon[1]],
        ['3B şekil modeli', `gerçek şekil (${kaynakAdi(sh.kaynak)})${sh.damit ? ' · dönme ekseni ve fazı modelden' : sh.tex ? ' · renk ve normal dokulu' : ' · NASA PDS Küçük Cisimler Düğümü'} · hacim eşdeğeri yarıçap ${fmt(sh.req_km, sh.req_km < 1 ? 3 : 1)} km`]);
    }
    if (d.detailLoading) rows.push(['Ayrıntılar', 'JPL SBDB’den alınıyor…']);
    if (d.detailErr) rows.push(['Ayrıntılar', 'alınamadı; asteroidi bir dakika sonra yeniden seçince sorulur']);
    if (eskiMi(d.detailT)) rows.push(['Ayrıntılar', `JPL SBDB’den ${yasMetni(Date.now() - d.detailT)} önce alındı`]);
    const fn = (d.fullname || '').trim();
    return { title: d.name, sub: `${fn && fn !== d.name ? fn : 'JPL Small-Body Database'}${d.pha ? ' · potansiyel tehlikeli' : ''}`, rows };
  }
}
// MPC belirsizlik parametresi U: 10 yılda ortalama anomalideki belirsizlik ("runoff") sınırları, yay saniyesi
// (https://minorplanetcenter.net/iau/info/UValue.html; JPL SBDB condition_code aynı tanımı kullanır)
const U_RUNOFF = [0, 1.0, 4.4, 19.6, 86.5, 382, 1692, 7488, 33121, 146502];
const yay = (x) => (x >= 3600 ? `${sig(x / 3600, 2)}°` : x >= 60 ? `${sig(x / 60, 2)}′` : `${sig(x, 2)}″`);
export function uRunout(cc) {
  const u = cc === '' || cc == null ? NaN : +cc;
  if (!(u >= 0 && u <= 9) || !Number.isInteger(u)) return null;
  return u === 0 ? `< ${yay(U_RUNOFF[1])}` : u === 9 ? `> ${yay(U_RUNOFF[9])}` : `${yay(U_RUNOFF[u])}–${yay(U_RUNOFF[u + 1])}`;
}
