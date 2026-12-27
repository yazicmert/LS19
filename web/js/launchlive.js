// Fırlatmalar sekmesi: Yaklaşan görünümü ve canlı (LL2) kaydın satırı ile ayrıntısı (launchpanel.js'ten ayrıldı; LaunchPanel'e karıştırılır).
import { bekliyor } from './launchdata.js';
import { kesinKod } from './launchdb.js';
import { whenText, cdText, statusChip } from './launchcal.js';
import { fmt, HM } from './format.js';
import { mk } from './uiutil.js';
import { LOC, t } from './i18n.js';
import { noTr, dateLong, hmUtc, yearUtc, pct, place, orbitText, dots, linkli, extLink, dayTile, ddl, dd, launchRow } from './launchrow.js';

const TYPE = { Commercial: 'Ticari', Government: 'Devlet', Multinational: 'Çok uluslu', Educational: 'Eğitim', Private: 'Özel şirket' };
const LAND = { ASDS: 'gemi', RTLS: 'karaya dönüş', ATL: 'okyanus' };
const hm = (ms) => new Date(ms).toLocaleTimeString(LOC, HM);

function rocketText({ roket, d }) {
  const r = d && d.roket; if (!r || !r.toplam) return roket;
  const basari = r.basarili != null ? `başarı ${pct(r.basarili / Math.max(1, r.basarili + (r.basarisiz || 0)))}` : null;
  const parts = [r.toplam === 1 ? '1 fırlatma' : `${fmt(r.toplam, 0)} fırlatma`, basari, r.inis === 1 ? '1 iniş' : r.inis ? `${fmt(r.inis, 0)} iniş` : null];
  return dots(roket, ...parts.filter(Boolean).map((x) => t(x)));
}
// parça parça çevrilir: birleşik metinde "iniş başarılı" çoğul kalıba düşüyordu
function boosterText({ seri, ucus, inis: L }) {
  const parts = [seri, ucus ? `${ucus}. uçuş` : null];
  if (L) parts.push(`iniş: ${L.yer || '?'}`, L.tip ? t(LAND[L.tip] || L.tip) : null, L.mesafe ? `${fmt(L.mesafe, 0)} km` : null, L.basari === true ? 'iniş başarılı' : L.basari === false ? 'iniş başarısız' : null);
  return parts.filter(Boolean).map((x) => t(x)).join(' · ');
}
function weatherRow(dl, { olasilik, hava }) {
  if (olasilik != null) dd(dl, 'Hava', dots(`%${fmt(olasilik, 0)} uygun`, hava));
  else dd(dl, 'Hava', hava || null, true);
}
// yayın düğmeleri: ilki öne çıkar
function streams({ canli, d }) {
  const acts = mk('div', 'lp-acts');
  d.yayin.forEach((v, k) => {
    const a = extLink(k ? 'lp-link' : 'lp-btn', null, v.u); a.innerHTML = '<i data-icon="play"></i>';
    a.appendChild(mk('span', null, k ? 'Öteki yayın' : (canli ? 'Canlı yayında' : (v.resmi ? 'Resmî yayın' : 'Yayın'))));
    if (v.b) a.title = v.b;
    acts.appendChild(a);
  });
  return acts;
}

export class LaunchLive {
  renderUpcoming() {
    const L = this.launches, cat = L.cat, now = Date.now();
    if (!cat) { this.body.replaceChildren(mk('p', 'tk-empty', L.err || 'Fırlatma takvimi yükleniyor…')); this.setSrc(null); return; }
    const up = cat.yaklasan.filter((l) => bekliyor(l, now)), ul = mk('ul', 'tk-passes lp-list');
    if (!up.length) ul.appendChild(mk('li', 'tk-empty', 'Yaklaşan fırlatma bilgisi yok'));
    for (const l of up) ul.appendChild(this.liveItem(l, false, now));
    this.body.replaceChildren(ul); this.setSrc(cat);
  }
  // canlı (LL2) kaydın satırı ve açık ayrıntısı
  liveItem(l, past, now) {
    const key = 'l:' + l.id;
    // saat önde: uzun yer adı kırpılsa da görünür kalsın (geri sayım ayrıntıda büyük)
    const meta = [mk('span', null, past ? dateLong(l.net) : whenText(l, now)), noTr(mk('span', null, place(l)))];
    return launchRow({ on: this.open === key, ad: [l.roket, l.gorev], meta, sol: dayTile(l, past), sag: statusChip(l.durum), toggle: () => this.toggle(key), ayrinti: () => this.liveDetail(l, past, now) });
  }
  liveDetail(l, past, now) {
    const box = mk('div', 'tk-pdet lp-det'), d = l.d || {}, kod = past ? kesinKod(this.db, l) : '', cd = past ? null : cdText(l, now);
    if (cd) { const c = mk('div', 'lp-cd', cd); c._l = l; this.cdEl = c; box.appendChild(c); }
    if (d.son && !past) box.appendChild(linkli(noTr(mk('p', 'lp-update')), d.son.m));
    if (d.aciklama) box.appendChild(linkli(noTr(mk('p', 'lp-desc')), d.aciklama));
    box.appendChild(this.liveTable(l, d, past, now, kod));
    box.appendChild(this.pv.liveSection(l));                      // görev yükü: LL2 yükleri, görev adından aile ve ansiklopedi, kendi sayfası
    if (kod) box.appendChild(this.catalogRow(kod));
    if (d.yayin && d.yayin.length) box.appendChild(streams(l));
    return box;
  }
  liveTable(l, d, past, now, kod) {
    // LL2'nin sıra sayıları yaklaşan fırlatmada tahmini takvime göredir (takvim kaydıkça değişir): yalnız gerçekleşende yazılır
    const dl = ddl(), yil = yearUtc(l.net), sayac = (past && d.sayac) || {}, pencere = !past && l.pencere && l.pencere[1] - l.pencere[0] >= 60e3;
    dd(dl, 'Zaman', past ? `${dateLong(l.net)} ${hmUtc(l.net)}` : whenText(l, now));
    if (pencere) dd(dl, 'Pencere', `${hm(l.pencere[0])}–${hm(l.pencere[1])}`);
    dd(dl, 'Sağlayıcı', dots(l.saglayici, TYPE[d.tur] && t(TYPE[d.tur])));
    dd(dl, 'Roket', rocketText(l), true);
    for (const s of d.itici || []) dd(dl, 'İtici', boosterText(s), true);
    dd(dl, 'Yörünge', orbitText(l.yorunge));
    dd(dl, 'Müşteri', (d.musteri || []).join(', '), true);
    dd(dl, 'Program', (d.program || []).join(', '), true);
    dd(dl, 'Rampa', dots([l.rampa, place(l)].filter(Boolean).join(', '), sayac.rampaYil && `rampada ${yil} yılının ${fmt(sayac.rampaYil, 0)}. fırlatması`));
    weatherRow(dl, d);
    if (sayac.yil) dd(dl, 'Sıra', `${yil} yılının ${fmt(sayac.yil, 0)}. yörüngesel fırlatma denemesi`);
    dd(dl, 'Neden', d.hata || null, true);
    dd(dl, 'COSPAR', kod);
    return dl;
  }
}
