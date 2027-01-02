// Saptırma brifinginin son adımı (DeflectBrief'e karıştırılır): seçimleri panele kurar, hesabı başlatır ve sonucu özetler.
import { esc } from './brifkabuk.js';
import { METHODS, dfTimeline } from './brifsaptirmatext.js';
import { kmText, dateLong, leadText, needText, sig, disruptionOf, not3b } from './labtext.js';
import { rocketOf } from './rockets.js';
import { fmt } from './format.js';
import { t as tr } from './i18n.js';

const notHtml = (yazi) => (yazi ? `<p class="brief-note">${yazi}</p>` : '');
// 'bad' ise yargı zaten parçalanmayı söyler; 'warn' ayrıca yazılır
function parcalanmaRiski(r, p) {
  const k = p.D > 0 ? disruptionOf(p.m, p.U, r.M, p.D, p.rho) : null;
  return k && k.kind === 'warn' ? `<b>${esc(tr('Parçalanma riski'))}</b> ${esc(tr(k.text))}` : '';
}
const satirHtml = ([k, x]) => `<div><dt>${esc(tr(k))}</dt><dd>${esc(tr(x))}</dd></div>`;
const olayHtml = (q, k) => `<li><span>${k ? esc(tr('{0} sonra', leadText(q.dt / 86400))) : 'T0'}</span><b>${esc(tr(q.k))}</b><em>${esc(dateLong(q.t))}</em></li>`;
const belirsizlikHtml = (u) => (u ? `<details class="brief-adv"><summary>${esc(tr(u.title))}</summary><p class="brief-note">${u.detail.map((q) => esc(tr(q))).join(' ')}</p></details>` : '');

export class SaptirmaOzeti {
  stepBrief(body) {
    if (this.sonuc()) { this.renderSummary(body); return; }
    if (this.hesapHatasi) { this.failBox(body, tr('Hesaplanamadı: {0}', tr(this.err)), 'Başka bir geçiş ya da yöntem dene.', () => this.tekrar()); return; }
    this.waitBox(body, 'LS19 saptırmayı hesaplıyor: itki anında asteroidin hızı değişir, yol yakın geçişe kadar yeniden tümlenir ve geçiş noktasının kayması ölçülür.', this.msg || 'Hesaplanıyor…');
    this.card.querySelector('.brief-nav').hidden = true;
    if (this.waiting) return;
    this.waiting = true; this.err = null; this.msg = '';
    this.hesapla(this.dui);
  }
  // seçimler deneyin paneline (D: DeflectUI) yazılır, hesap onunla yapılır
  hesapla(D) {
    const S = this.sel, kinetic = S.method === 'kinetic';
    D.setScenario(S.hypo);
    const b = kinetic && this.ic ? this.ic.bests[S.rocket] : null;
    D.setMethod(S.method);
    if (b) D.useIntercept(b, this.sel.rocket);
    if (!kinetic) D.pickLead(S.lead);
    D.compute();
  }
  renderSummary(body) {
    const { r, v, unc, p } = this.res, D = this.dui, ca = D.cas[this.sel.ca], kin = this.sel.method === 'kinetic', not = not3b(r, this.sel.hypo);
    body.innerHTML = `<div class="brief-verdict ${esc(v.kind)}" role="status"><b>${esc(tr(v.title))}</b><p>${esc(tr(v.detail))}</p></div>
      ${notHtml(kin ? parcalanmaRiski(r, p) : '')}
      <dl class="brief-sum">${this.ozetSatirlari(ca).map(satirHtml).join('')}</dl>
      <ol class="brief-tl" aria-label="${esc(tr('Görev çizelgesi'))}">${this.cizelge(ca).map(olayHtml).join('')}</ol>
      ${belirsizlikHtml(unc)}
      <p class="brief-note">${esc(tr(needText(r, p)))}</p>${notHtml(not && esc(not))}`;
    this.goButtons([{ go: '3d', t: '3B\'de yolu izle' }, { go: 'panel', t: 'Ayrıntılar panelde' }], 'Seçimleri değiştir', (how) => {
      this.close(how);
      if (how === '3d') D.show3d(); else document.querySelector('#labPanel').classList.add('open');
    });
  }
  // [ad, değer]
  ozetSatirlari(ca) {
    const { r, v, p } = this.res, S = this.sel;
    const arac = S.method === 'kinetic' ? [['Roket', rocketOf(S.rocket).name], ['Çarpıcı', tr('{0} kg · {1} km/s', fmt(p.m, 0), fmt(p.U, 1))]] : [['İtki zamanı', tr('{0} önce', tr(leadText(r.leadDays)))]];
    const kayma = v.parcalanir ? [] : [['Kayma', tr('{0} (gereken {1})', kmText(Math.hypot(r.dXi, r.dZeta)), kmText(r.b0.bE))]];
    return [['Hedef', this.dui.target.name], ['Yakın geçiş', `${dateLong(ca.et)} · ${kmText(ca.dist)}`], ['Senaryo', S.hypo ? 'Çarpacak olsaydı' : 'Gerçek yörünge'],
      ['Yöntem', METHODS[S.method].t], ...arac, ['Hız değişimi', tr('{0} mm/s', sig(r.dvMps * 1000, 3))], ...kayma];
  }
  cizelge(ca) {
    const { r, p } = this.res, kinetic = this.sel.method === 'kinetic', b = kinetic && this.ic ? this.ic.bests[this.sel.rocket] : null, etA = ca.et - r.leadDays * 86400;
    return dfTimeline({ etL: b ? b.etL : null, etA, etEnd: !kinetic && p.days ? etA + p.days * 86400 : null, caEt: ca.et, kinetic });
  }
}
