// Asteroit saptırma paneli, 3. adım (DeflectUI'ye karıştırılır): yöntem, senaryo, itki zamanı ve araç alanları → hesabın parametreleri.
import { tractorForce } from './deflect.js';
import { fmt } from './format.js';
import { $, mk } from './uiutil.js';
import { sig, dateLong, etToISO, etFromISO, leadChoices, defaultLead, leadText, onceText } from './labtext.js';

const GUN = 86400;
const sayi = (id) => +$(id).value;
const itkiEt = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? etFromISO(v) : NaN);       // tarih alanı → ET; boş ya da eksikse NaN
const kartlar = (ad) => document.querySelectorAll(`input[name=${ad}]`).forEach((r) => r.closest('.mcard').classList.toggle('on', r.checked));

export class DeflectPush {
  method() { const r = document.querySelector('input[name=dfMethod]:checked'); return r ? r.value : 'kinetic'; }
  yontemSec(m) { const r = document.querySelector(`input[name=dfMethod][value=${m}]`); if (r) { r.checked = true; this.syncMethod(); } }
  hypo() { const r = document.querySelector('input[name=dfScn]:checked'); return !!r && r.value === 'hypo'; }
  setScenario(h) { const r = document.querySelector(`input[name=dfScn][value=${h ? 'hypo' : 'real'}]`); if (r) { r.checked = true; this.syncScenario(); } }
  syncMethod() {
    const m = this.method(), k = m === 'kinetic';
    $('#dfKin').hidden = !k; $('#dfThr').hidden = m !== 'thrust'; $('#dfGt').hidden = m !== 'tractor'; $('#dfIc').hidden = !k;
    // önleme yönü (çarpma hızının yönü) yalnız kinetik çarpmada anlamlı: başka yöntemde seçenek kapanır, seçiliyse yörünge boyuna döner
    $('#dfDir').querySelector('option[value=vec]').disabled = !k || !this.icDir;
    if (!k && $('#dfDir').value === 'vec') $('#dfDir').value = 'along';
    kartlar('dfMethod');
  }
  syncScenario() { kartlar('dfScn'); }

  // ---------------------------------------------------------------- itki zamanı
  // yakın geçiş seçilince itki zamanı seçeneklerini ve varsayılanı kur (kullanıcı seçimini aynı geçişte korur)
  prepareStep3() {
    const ca = this.cas[this.caSel]; if (!ca) return;
    const key = this.scanId + ':' + this.caSel; if (this.leadsFor === key) return;
    this.leadsFor = key; this.leads = leadChoices(ca.et, this.scanEt0);
    const d = defaultLead(this.leads), alan = $('#dfApply'); this.leadId = d ? d.id : null;
    alan.min = etToISO(this.scanEt0, false); alan.max = etToISO(ca.et - GUN, false);
    alan.value = etToISO(d ? d.et : Math.max(this.scanEt0, ca.et - 30 * GUN), false);
    this.renderLeads(); this.inputsChanged();
  }
  renderLeads() {
    const box = $('#dfLeads'); box.replaceChildren(...this.leads.filter((c) => c.ok).map((c) => this.zamanDugmesi(c)));
    if (!box.children.length && this.leads.length) box.appendChild(mk('span', 'k', 'Yakın geçişe çok az kaldı: itki tarihini "Gelişmiş" bölümünden seç.'));
    this.applyReadout();
  }
  zamanDugmesi(c) {
    const on = this.leadId === c.id, b = mk('button', 'chip' + (on ? ' on' : ''), onceText(c.label));
    b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.addEventListener('click', () => this.itkiZamani(c));
    return b;
  }
  applyReadout() {
    const ca = this.cas[this.caSel], el = $('#dfApplyTxt'), et = itkiEt($('#dfApply').value);
    const hata = ca ? this.tarihHatasi(ca, et) : '';
    el.className = 'k small'; if (hata) el.classList.add('err');
    if (!ca || Number.isNaN(et)) el.textContent = '';
    else el.textContent = hata || `İtki: ${dateLong(et)} · yakın geçişten ${leadText((ca.et - et) / GUN)} önce`;
  }
  tarihHatasi(ca, et) {
    if ((ca.et - et) / GUN < 1 / 24) return 'İtki tarihi yakın geçişten önce olmalı.';
    if (et < this.scanEt0) return `İtki tarihi tarama başlangıcından (${dateLong(this.scanEt0)}) önce olamaz.`;
    return '';
  }

  // ---------------------------------------------------------------- parametreler
  readParams() {
    const method = this.method(), dir = $('#dfDir').value;
    const ortak = { method, M: this.mass(), etApply: itkiEt($('#dfApply').value), dir, hypo: this.hypo(), m: sayi('#dfMass'), U: sayi('#dfU'), beta: sayi('#dfBeta') };
    if (method === 'tractor') return { ...ortak, ...this.traktor(ortak.M) };
    return { ...ortak, ...(dir === 'vec' && this.icDir ? { dirVec: this.icDir } : {}), F: sayi('#dfF'), days: sayi('#dfDays') };
  }
  // çekim traktörü: kuvvet fizikten (F = G·M·m/d², d = k·R)
  traktor(M) {
    const R = parseFloat($('#dfD').value) * 500, gm = sayi('#dfGtM'), gk = sayi('#dfGtK');
    return { gm, gk, R, days: sayi('#dfGtDays'), F: tractorForce(M, gm, gk * R) };
  }
  // alanlar değişince: özetleri yenile, hesaplanmış sonuç varsa "eski" işaretle
  inputsChanged() {
    this.girdiNo++;
    this.applyReadout(); this.setMsg('');
    if (this.method() === 'tractor') this.traktorOzeti();
    if (this.pcG) this.pencereMesaji();
    if (this.result) { this.stale = true; if (this.isci.kind !== 'deflect') $('#dfStale').hidden = false; }
    this.refresh();
  }
  traktorOzeti() {
    const q = this.readParams();
    $('#dfGtF').textContent = q.F > 0 ? `Çekim kuvveti F = G·M·m/d² ≈ ${sig(q.F, 3)} N (${fmt(q.gk * q.R, 0)} m uzaklıkta); asteroide verdiği ivme G·m/d² kütlesinden bağımsızdır.` : '';
  }
}
